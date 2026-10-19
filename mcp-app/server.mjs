import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { OUTPUT_ROUTE, createOutputStore } from "./lib/output-store.mjs";
import { createRequestGuard } from "./lib/request-guard.mjs";
import { toolRegistry } from "./tools/index.mjs";
import { RESULT_WIDGET_URI, RESULT_WIDGET_MIME, resultWidgetResource } from "./lib/result-widget.mjs";

const MCP_PATH = "/mcp";
const MODERN_PROTOCOL_VERSION = "2026-07-28";
const STANDARD_PROTOCOL_VERSION = "2025-06-18";
const STANDARD_PROTOCOL_VERSIONS = new Set(["2025-06-18", "2024-11-05"]);

const SERVER_INFO = {
  // Stable protocol identity: preserve installed-client and health-monitor compatibility.
  name: "iloveimg-image-transform",
  version: "0.3.0",
};
const SERVER_INSTRUCTIONS =
  "Use an image tool only when the user has attached an image file and requested a transformation. If no attached file object is present, ask the user to attach an image first; do not call a tool without a file. Treat a successful result with status ready as complete; do not rerun the tool unless the user asks for a new transformation or attaches a new file. Pass the file object exactly as received, including download_url and file_id; never replace it with a path, string, or prior response reference.";

const isProduction = process.env.NODE_ENV === "production";
const maxRequestBodyBytes = Number(process.env.MAX_REQUEST_BODY_BYTES ?? 1024 * 1024);
if (!Number.isSafeInteger(maxRequestBodyBytes) || maxRequestBodyBytes <= 0) {
  throw new Error("MAX_REQUEST_BODY_BYTES must be a positive integer.");
}

const configuredPublicBaseUrl = process.env.PUBLIC_BASE_URL?.trim() ?? "";
if (isProduction && !configuredPublicBaseUrl) {
  throw new Error("PUBLIC_BASE_URL is required in production.");
}
if (configuredPublicBaseUrl) {
  const parsedPublicBaseUrl = new URL(configuredPublicBaseUrl);
  if (!["http:", "https:"].includes(parsedPublicBaseUrl.protocol)) {
    throw new Error("PUBLIC_BASE_URL must use http or https.");
  }
  if (isProduction && parsedPublicBaseUrl.protocol !== "https:") {
    throw new Error("PUBLIC_BASE_URL must use HTTPS in production.");
  }
}

// The OpenAI submission portal supplies this token when it asks us to verify
// ownership of the MCP domain. Keep the route disabled until the token is
// configured so we never publish a misleading or empty challenge response.
const openaiAppsChallengeToken = process.env.OPENAI_APPS_CHALLENGE_TOKEN?.trim() ?? "";

const outputStore = createOutputStore();
const requestGuard = createRequestGuard();

function getPublicBaseUrl(request) {
  if (configuredPublicBaseUrl) return configuredPublicBaseUrl.replace(/\/+$/, "");

  const forwardedHost = request.headers["x-forwarded-host"];
  const hostHeader = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost ?? request.headers.host;
  if (!hostHeader) return "";

  const forwardedProto = request.headers["x-forwarded-proto"];
  const protocol = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)
    ?? (request.socket.encrypted ? "https" : "http");
  return `${protocol}://${hostHeader}`.replace(/\/+$/, "");
}

function jsonRpcError(id, code, message, data) {
  return {
    jsonrpc: "2.0",
    id: id ?? null,
    error: {
      code,
      message,
      ...(data ? { data } : {}),
    },
  };
}

function fileArgumentShape(args, tool) {
  const fileParam = tool?.definition._meta?.["openai/fileParams"]?.[0];
  if (!fileParam) return "none";
  const value = args?.[fileParam];
  if (value === undefined) return "missing";
  if (typeof value === "string") return value.startsWith("/") ? "path" : "string";
  const files = Array.isArray(value) ? value : [value];
  if (files.some((file) => !file || typeof file !== "object" || Array.isArray(file))) return "invalid";
  return files.every((file) => typeof file.download_url === "string" && typeof file.file_id === "string")
    ? "registered"
    : "incomplete";
}

function toolError(error) {
  if (error instanceof ZodError) {
    const invalidFile = error.issues.some((issue) => issue.path[0] === "file" || issue.path[0] === "files");
    return invalidFile
      ? { code: "INVALID_FILE_REFERENCE", message: "Please attach an image in ChatGPT and retry. A local sandbox path is not a registered file reference." }
      : { code: "INVALID_ARGUMENTS", message: "The image options are invalid. Check the requested dimensions, format, and values." };
  }
  return { code: "IMAGE_PROCESSING_FAILED", message: error instanceof Error ? error.message : "Image processing failed." };
}

async function handleToolProtocolRequest(message, request, requestId) {
  const id = message.id ?? null;
  const publicBaseUrl = request ? getPublicBaseUrl(request) : "";

  if (message.method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: { tools: toolRegistry.list() },
    };
  }

  if (message.method === "resources/read") {
    const resourceUri = message.params?.uri;
    if (resourceUri === RESULT_WIDGET_URI) {
      return { jsonrpc: "2.0", id, result: { contents: [resultWidgetResource(publicBaseUrl)] } };
    }
    const staged = outputStore.readByUri(resourceUri);

    if (staged) {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          contents: [
            {
              uri: resourceUri,
              mimeType: staged.mimeType,
              blob: staged.buffer.toString("base64"),
            },
          ],
        },
      };
    }

    return jsonRpcError(id, -32602, `Resource ${resourceUri ?? "(missing)"} not found`);
  }

  if (message.method === "resources/list") {
    return { jsonrpc: "2.0", id, result: { resources: [{ uri: RESULT_WIDGET_URI, name: "Image results", mimeType: RESULT_WIDGET_MIME }] } };
  }

  if (message.method === "resources/templates/list") {
    return { jsonrpc: "2.0", id, result: { resourceTemplates: [] } };
  }

  if (message.method === "prompts/list") {
    return { jsonrpc: "2.0", id, result: { prompts: [] } };
  }

  if (message.method === "tools/call") {
    const toolName = message.params?.name;
    const tool = toolRegistry.get(toolName);
    if (!tool) return jsonRpcError(id, -32602, `Tool ${toolName ?? "(missing)"} not found`);

    try {
      const args = tool.inputSchema.parse(message.params?.arguments ?? {});
      return {
        jsonrpc: "2.0",
        id,
        result: await tool.execute(args, { publicBaseUrl, outputStore }),
      };
    } catch (error) {
      const { code, message: errorMessage } = toolError(error);
      console.warn(JSON.stringify({
        level: "warn",
        message: "mcp_tool_failed",
        requestId,
        toolName,
        errorCode: code,
        errorName: error instanceof Error ? error.name : typeof error,
      }));
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: errorMessage }],
          isError: true,
        },
      };
    }
  }

  if (message.method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  return undefined;
}

async function handleModernRequest(message, request, requestId) {
  const id = message.id ?? null;

  if (message.method === "server/discover") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        resultType: "complete",
        supportedVersions: [MODERN_PROTOCOL_VERSION],
        capabilities: {
          tools: {},
          resources: {},
        },
        _meta: {
          "io.modelcontextprotocol/serverInfo": SERVER_INFO,
        },
        instructions: SERVER_INSTRUCTIONS,
        ttlMs: 0,
        cacheScope: "public",
      },
    };
  }

  const common = await handleToolProtocolRequest(message, request, requestId);
  // MCP 2.0 completes/cache-controls results explicitly. Keep the legacy
  // initialize transport unchanged rather than mixing protocol envelopes.
  if (common?.result && message.method !== "ping") {
    common.result.resultType = "complete";
    if (message.method !== "tools/call") {
      const isWidget = message.method === "resources/read" && message.params?.uri === RESULT_WIDGET_URI;
      common.result.ttlMs = isWidget ? 3_600_000 : 0;
      common.result.cacheScope = message.method === "resources/read" && !isWidget ? "private" : "public";
    }
  }
  return common ?? jsonRpcError(id, -32601, `Method not found: ${message.method ?? "(missing)"}`);
}

async function handleStandardRequest(message, request, requestId) {
  const id = message.id ?? null;

  if (message.method === "initialize") {
    const requestedVersion = message.params?.protocolVersion;
    const protocolVersion = STANDARD_PROTOCOL_VERSIONS.has(requestedVersion)
      ? requestedVersion
      : STANDARD_PROTOCOL_VERSION;

    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: SERVER_INFO,
        instructions: SERVER_INSTRUCTIONS,
      },
    };
  }

  const common = await handleToolProtocolRequest(message, request, requestId);
  return common ?? jsonRpcError(id, -32601, `Method not found: ${message.method ?? "(missing)"}`);
}

function writeJson(response, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    ...extraHeaders,
  });
  response.end(body);
}

function setCorsHeaders(response) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "POST, GET, DELETE, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "content-type, mcp-session-id, mcp-protocol-version, mcp-method");
  response.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
}

async function readJsonBody(request) {
  const contentLength = Number(request.headers["content-length"] ?? 0);
  if (contentLength > maxRequestBodyBytes) {
    const error = new Error("MCP request body is too large.");
    error.statusCode = 413;
    throw error;
  }

  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    totalBytes += chunk.byteLength;
    if (totalBytes > maxRequestBodyBytes) {
      const error = new Error("MCP request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  return body ? JSON.parse(body) : {};
}

async function handleMcpPost(request, response, protocolHandler) {
  const requestId = randomUUID();
  response.setHeader("x-request-id", requestId);
  const receivedAt = Date.now();
  let method = "unknown";
  let toolName = null;
  response.once("finish", () => console.log(JSON.stringify({
    level: "info",
    message: "mcp_response_sent",
    requestId,
    method,
    toolName,
    statusCode: response.statusCode,
    responseBytes: Number(response.getHeader("content-length") ?? 0),
    durationMs: Date.now() - receivedAt,
  })));
  response.once("close", () => {
    if (!response.writableFinished) console.warn(JSON.stringify({
      level: "warn",
      message: "mcp_response_aborted",
      requestId,
      method,
      toolName,
    }));
  });

  let message;
  try {
    message = await readJsonBody(request);
  } catch (error) {
    const statusCode = error?.statusCode ?? 400;
    console.error(JSON.stringify({
      level: "error",
      message: "mcp_request_parse_failed",
      requestId,
      statusCode,
      error: error instanceof Error ? error.message : String(error),
    }));
    writeJson(response, statusCode, jsonRpcError(null, -32600, statusCode === 413 ? "Request body too large" : "Invalid MCP request"));
    return;
  }

  if (!message || typeof message !== "object" || Array.isArray(message)) {
    console.error(JSON.stringify({
      level: "error",
      message: "mcp_request_shape_failed",
      requestId,
    }));
    writeJson(response, 400, jsonRpcError(null, -32600, "Invalid MCP request"));
    return;
  }

  const startedAt = Date.now();
  method = message.method ?? "unknown";
  toolName = message.params?.name ?? null;
  if (method === "tools/call") console.log(JSON.stringify({
    level: "info",
    message: "mcp_tool_received",
    requestId,
    toolName,
    fileShape: fileArgumentShape(message.params?.arguments, toolRegistry.get(toolName)),
  }));

  // MCP notifications intentionally have no response body. A 202 keeps the
  // Streamable HTTP transport happy while preserving the JSON-RPC contract.
  if (message.id === undefined && typeof method === "string" && method.startsWith("notifications/")) {
    response.writeHead(202, { "content-length": "0" });
    response.end();
    console.log(JSON.stringify({
      level: "info",
      message: "mcp_notification_accepted",
      requestId,
      method,
    }));
    return;
  }

  const lease = method === "tools/call" ? requestGuard.acquire(request) : null;
  if (lease && !lease.ok) {
    const retryAfter = String(lease.retryAfterSeconds);
    console.warn(JSON.stringify({
      level: "warn",
      message: "mcp_request_rejected",
      requestId,
      method,
      toolName,
      reason: lease.reason,
    }));
    writeJson(response, 429, jsonRpcError(message.id ?? null, -32029, "The image service is busy. Please retry shortly."), {
      "retry-after": retryAfter,
    });
    return;
  }

  try {
    const result = await protocolHandler(message, request, requestId);
    writeJson(response, 200, result);
    console.log(JSON.stringify({
      level: "info",
      message: "mcp_request_completed",
      requestId,
      method,
      toolName,
      durationMs: Date.now() - startedAt,
      isError: result?.result?.isError === true,
      resultStatus: result?.result?.structuredContent?.status ?? null,
      outputFormat: result?.result?.structuredContent?.output_format ?? null,
      outputBytes: result?.result?.structuredContent?.bytes ?? null,
      contentTypes: result?.result?.content?.map((item) => item.type) ?? null,
    }));
  } catch (error) {
    console.error(JSON.stringify({
      level: "error",
      message: "mcp_request_failed",
      requestId,
      method,
      toolName,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
    }));
    writeJson(response, 500, jsonRpcError(message.id ?? null, -32603, "Internal MCP server error"));
  } finally {
    lease?.release();
  }
}

const port = Number(process.env.PORT ?? 8787);

const httpServer = createServer(async (request, response) => {
  if (!request.url) {
    response.writeHead(400).end("Missing URL");
    return;
  }

  const url = new URL(request.url, `http://${request.headers.host ?? "localhost"}`);

  if (request.method === "OPTIONS" && url.pathname === MCP_PATH) {
    setCorsHeaders(response);
    response.writeHead(204).end();
    return;
  }

  if (request.method === "GET" && url.pathname === "/") {
    response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    response.end("SafeImageTools ChatGPT MCP image transform server");
    return;
  }

  if (
    request.method === "GET" &&
    url.pathname === "/.well-known/openai-apps-challenge" &&
    openaiAppsChallengeToken
  ) {
    response.writeHead(200, {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    });
    response.end(openaiAppsChallengeToken);
    return;
  }

  if (["GET", "HEAD"].includes(request.method ?? "") && url.pathname === "/health") {
    writeJson(response, 200, {
      status: "ok",
      service: SERVER_INFO.name,
      version: SERVER_INFO.version,
    });
    return;
  }

  if (["GET", "HEAD"].includes(request.method ?? "") && url.pathname.startsWith(`${OUTPUT_ROUTE}/`)) {
    const outputPath = url.pathname.slice(`${OUTPUT_ROUTE}/`.length);
    const downloadSuffix = "/download";
    const isDownload = outputPath.endsWith(downloadSuffix);
    const outputId = isDownload ? outputPath.slice(0, -downloadSuffix.length) : outputPath;
    const staged = outputStore.readById(outputId);

    if (!staged) {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("This transformed image has expired or does not exist.");
      return;
    }

    const safeFileName = staged.fileName.replace(/["\r\n]/g, "_");
    response.writeHead(200, {
      "content-type": staged.mimeType,
      "content-disposition": `${isDownload ? "attachment" : "inline"}; filename="${safeFileName}"`,
      "access-control-allow-origin": "*",
      "cache-control": "private, no-store",
      "content-length": staged.buffer.byteLength,
      "x-content-type-options": "nosniff",
    });
    if (request.method === "HEAD") {
      response.end();
    } else {
      response.end(staged.buffer);
    }
    return;
  }

  if (url.pathname === MCP_PATH && ["POST", "GET", "DELETE"].includes(request.method ?? "")) {
    setCorsHeaders(response);

    // ChatGPT uses the modern 2026-07-28 MCP envelope for this app.
    if (request.method === "POST" && request.headers["mcp-method"] === "server/discover") {
      await handleMcpPost(request, response, handleModernRequest);
      return;
    }

    if (request.method === "POST" && request.headers["mcp-protocol-version"] === MODERN_PROTOCOL_VERSION) {
      await handleMcpPost(request, response, handleModernRequest);
      return;
    }

    // Standard Streamable HTTP MCP clients (including the MCP Inspector) use
    // initialize/tools/list/tools/call and negotiate through the request body.
    // The modern ChatGPT envelope is handled above and remains unchanged.
    if (request.method === "POST") {
      await handleMcpPost(request, response, handleStandardRequest);
      return;
    }

    if (request.method === "GET" || request.method === "DELETE") {
      response.writeHead(405, {
        allow: "POST",
        "content-type": "application/json; charset=utf-8",
      });
      response.end(JSON.stringify(jsonRpcError(null, -32600, "This stateless MCP endpoint accepts POST requests only")));
      return;
    }

    response.writeHead(400, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(jsonRpcError(null, -32600, "Modern MCP protocol headers required")));
    return;
  }

  response.writeHead(404).end("Not Found");
});

httpServer.listen(port, () => {
  console.log(`SafeImageTools MCP server listening on http://localhost:${port}${MCP_PATH}`);
});

function shutdown(signal) {
  console.log(JSON.stringify({ level: "info", message: "mcp_server_shutdown", signal }));
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref?.();
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
