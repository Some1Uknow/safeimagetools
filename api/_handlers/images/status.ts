import type { IncomingMessage, ServerResponse } from "node:http";
import { getImageJobStatus } from "../../_lib/image-jobs.ts";
import { handleImageError, imageJson, ImageApiError, requireImageMethod, resolveImageOwner } from "../../_lib/image-http.ts";

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  try {
    requireImageMethod(request, "GET");
    const url = new URL(request.url ?? "/api/images/status", `http://${request.headers.host ?? "127.0.0.1"}`);
    const jobId = url.searchParams.get("jobId");
    const renderId = url.searchParams.get("renderId") ?? undefined;
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!jobId || !uuid.test(jobId) || (renderId && !uuid.test(renderId))) throw new ImageApiError(400, "invalid_job_id", "A valid image job ID is required.");
    const owner = await resolveImageOwner(request, response);
    const data = await getImageJobStatus({ owner, jobId: jobId.toLowerCase(), renderId: renderId?.toLowerCase() });
    imageJson(response, 200, { data });
  } catch (error) {
    handleImageError(response, error);
  }
}
