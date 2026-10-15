import type { IncomingMessage, ServerResponse } from "node:http";
import { signImageDownload } from "../../_lib/image-jobs.ts";
import { handleImageError, imageJson, imageJsonBody, ImageApiError, requireExactImageOrigin, requireImageMethod, resolveImageOwner } from "../../_lib/image-http.ts";

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  try {
    requireImageMethod(request, "POST");
    requireExactImageOrigin(request);
    const body = await imageJsonBody(request);
    const allowed = new Set(["jobId", "kind", "renderId"]);
    if (Object.keys(body).some((key) => !allowed.has(key)) || typeof body.jobId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.jobId) || !["preview", "hd"].includes(String(body.kind)) || (body.renderId !== undefined && (typeof body.renderId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.renderId)))) {
      throw new ImageApiError(400, "invalid_download", "A valid image download request is required.");
    }
    const owner = await resolveImageOwner(request, response);
    const data = await signImageDownload({ owner, jobId: body.jobId.toLowerCase(), kind: body.kind as "preview" | "hd", renderId: typeof body.renderId === "string" ? body.renderId.toLowerCase() : undefined });
    imageJson(response, 200, { data });
  } catch (error) {
    handleImageError(response, error);
  }
}
