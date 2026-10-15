import type { IncomingMessage, ServerResponse } from "node:http";
import { submitImageJob } from "../../_lib/image-jobs.ts";
import { handleImageError, imageIdempotencyKey, imageJson, imageJsonBody, ImageApiError, requireExactImageOrigin, requireImageMethod, resolveImageOwner } from "../../_lib/image-http.ts";

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  try {
    requireImageMethod(request, "POST");
    requireExactImageOrigin(request);
    const key = imageIdempotencyKey(request);
    const body = await imageJsonBody(request);
    if (Object.keys(body).length !== 1 || typeof body.jobId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.jobId)) {
      throw new ImageApiError(400, "invalid_job_id", "A valid image job ID is required.");
    }
    const owner = await resolveImageOwner(request, response);
    const data = await submitImageJob({ owner, jobId: body.jobId.toLowerCase(), idempotencyKey: key });
    imageJson(response, 200, { data });
  } catch (error) {
    handleImageError(response, error);
  }
}
