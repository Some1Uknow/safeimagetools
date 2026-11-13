import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { IMAGE_LIMITS } from "./image-config.ts";

export interface StoredObjectInfo {
  bytes: number;
  contentType: string | null;
  lastModified: Date | null;
}

export interface ImageStorage {
  createUpload(key: string): Promise<{ url: string; fields: Record<string, string> }>;
  head(key: string): Promise<StoredObjectInfo | null>;
  get(key: string, maxBytes: number): Promise<Buffer>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  signDownload(key: string, contentType: string, filename: string): Promise<string>;
}

let testStorage: ImageStorage | undefined;
let client: S3Client | undefined;

type ImageStorageFailureKind =
  | "configuration_missing"
  | "configuration_invalid"
  | "object_not_found"
  | "access_denied"
  | "dns_error"
  | "network_error"
  | "provider_error"
  | "invalid_object"
  | "unknown_storage_error";

export class ImageStorageError extends Error {
  readonly storageFailureKind: ImageStorageFailureKind;

  constructor(storageFailureKind: ImageStorageFailureKind) {
    super("image_storage_unavailable");
    this.storageFailureKind = storageFailureKind;
  }
}

function classifyStorageFailure(error: unknown): ImageStorageFailureKind {
  const item = error && typeof error === "object" ? error as {
    name?: unknown;
    code?: unknown;
    Code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
    message?: unknown;
    cause?: { name?: unknown; code?: unknown };
  } : {};
  const codes = [item.name, item.code, item.Code, item.cause?.name, item.cause?.code]
    .filter((code): code is string => typeof code === "string")
    .map(code => code.toLowerCase());
  const status = item.$metadata?.httpStatusCode;
  if (codes.some(code => ["nosuchbucket", "invalidbucketname", "permanentredirect"].includes(code))) return "configuration_invalid";
  if (codes.some(code => ["nosuchkey", "notfound", "no_such_key"].includes(code)) || status === 404) return "object_not_found";
  if (codes.some(code => ["accessdenied", "invalidaccesskeyid", "signaturedoesnotmatch"].includes(code)) || status === 403) return "access_denied";
  if (codes.some(code => ["enotfound", "eai_again", "eai_fail"].includes(code))) return "dns_error";
  if (codes.some(code => [
    "econnreset", "etimedout", "timeout", "timeouterror", "networkingerror", "aborterror",
    "econnrefused", "ehostunreach", "enetunreach", "epipe", "econnaborted", "eproto",
    "und_err_connect_timeout",
  ].includes(code))) return "network_error";
  if (typeof status === "number" && status >= 500) return "provider_error";
  if (item.message === "image_object_empty" || item.message === "image_object_too_large") return "invalid_object";
  return "unknown_storage_error";
}

export function setImageStorageForTest(storage: ImageStorage | undefined): void {
  if (process.env.NODE_ENV !== "test" || process.env.PREMIUM_TEST_MODE !== "1") {
    throw new Error("test_storage_adapter_only");
  }
  testStorage = storage;
}

function configuredS3Client(): { client: S3Client; bucket: string } {
  const endpoint = process.env.IMAGE_STORAGE_ENDPOINT;
  const region = process.env.IMAGE_STORAGE_REGION;
  const bucket = process.env.IMAGE_STORAGE_BUCKET;
  const accessKeyId = process.env.IMAGE_STORAGE_ACCESS_KEY_ID;
  const secretAccessKey = process.env.IMAGE_STORAGE_SECRET_ACCESS_KEY;
  if (!endpoint || !region || !bucket || !accessKeyId || !secretAccessKey) {
    throw new ImageStorageError("configuration_missing");
  }
  let parsed: URL;
  try {
    parsed = new URL(endpoint);
    if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error();
    if ((process.env.NODE_ENV === "production" || process.env.VERCEL === "1") && parsed.protocol !== "https:") throw new Error();
  } catch {
    throw new ImageStorageError("configuration_invalid");
  }
  client ??= new S3Client({
    endpoint: parsed.origin,
    region,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
    requestHandler: undefined,
  });
  return { client, bucket };
}

async function readBounded(body: AsyncIterable<Uint8Array>, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of body) {
    const bytes = Buffer.from(chunk);
    size += bytes.byteLength;
    if (size > maxBytes) throw new Error("image_object_too_large");
    chunks.push(bytes);
  }
  if (size === 0) throw new Error("image_object_empty");
  return Buffer.concat(chunks, size);
}

export function createImageStorage(): ImageStorage {
  if (process.env.NODE_ENV === "test" && process.env.PREMIUM_TEST_MODE === "1" && testStorage) return testStorage;
  return {
    async createUpload(key) {
      const { client: s3, bucket } = configuredS3Client();
      return createPresignedPost(s3, {
        Bucket: bucket,
        Key: key,
        Expires: IMAGE_LIMITS.uploadPermitSeconds,
        Fields: { key },
        Conditions: [
          ["eq", "$key", key],
          ["starts-with", "$Content-Type", "image/"],
          ["content-length-range", 1, IMAGE_LIMITS.uploadBytes],
        ],
      });
    },
    async head(key) {
      const { client: s3, bucket } = configuredS3Client();
      try {
        const result = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        if (!Number.isSafeInteger(result.ContentLength) || (result.ContentLength ?? 0) < 1) return null;
        return { bytes: result.ContentLength!, contentType: result.ContentType ?? null, lastModified: result.LastModified ?? null };
      } catch (error) {
        const status = error && typeof error === "object" && "$metadata" in error
          ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
          : undefined;
        if (status === 404 || status === 403) return null;
        throw new ImageStorageError(classifyStorageFailure(error));
      }
    },
    async get(key, maxBytes) {
      const { client: s3, bucket } = configuredS3Client();
      try {
        const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!result.Body) throw new Error("image_object_empty");
        if (result.ContentLength !== undefined && result.ContentLength > maxBytes) throw new Error("image_object_too_large");
        return await readBounded(result.Body as AsyncIterable<Uint8Array>, maxBytes);
      } catch (error) {
        if (error instanceof Error && ["image_object_too_large", "image_object_empty"].includes(error.message)) throw error;
        throw new ImageStorageError(classifyStorageFailure(error));
      }
    },
    async put(key, body, contentType) {
      const { client: s3, bucket } = configuredS3Client();
      try {
        await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentLength: body.byteLength, ContentType: contentType }));
      } catch (error) {
        throw new ImageStorageError(classifyStorageFailure(error));
      }
    },
    async delete(key) {
      const { client: s3, bucket } = configuredS3Client();
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
    async signDownload(key, contentType, filename) {
      const { client: s3, bucket } = configuredS3Client();
      const safeFilename = filename.replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 80) || "image.png";
      return getSignedUrl(s3, new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ResponseContentType: contentType,
        ResponseContentDisposition: `attachment; filename="${safeFilename}"`,
        ResponseCacheControl: "private, no-store",
      }), { expiresIn: IMAGE_LIMITS.signedUrlSeconds });
    },
  };
}
