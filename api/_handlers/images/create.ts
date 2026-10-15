import type { IncomingMessage, ServerResponse } from "node:http";
import { createImageJob } from "../../_lib/image-jobs.ts";
import { isStagingImageTester } from "../../_lib/image-config.ts";
import { handleImageError, imageIdempotencyKey, imageJson, imageJsonBody, ImageApiError, requireExactImageOrigin, requireImageMethod, resolveImageOwner, trustedImageClientIp } from "../../_lib/image-http.ts";

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  try {
    requireImageMethod(request, "POST");
    requireExactImageOrigin(request);
    const idempotencyKey = imageIdempotencyKey(request);
    const body = await imageJsonBody(request);
    if (Object.keys(body).length !== 1 || !["remove-background", "blur-background"].includes(String(body.action))) {
      throw new ImageApiError(400, "invalid_action", "Choose background removal or background blur.");
    }
    const owner = await resolveImageOwner(request, response, { createGuest: true });
    if (!isStagingImageTester(owner.userId, owner.emailVerified)) {
      throw new ImageApiError(403, "staging_tester_required", "Sign in with an approved test account to try this tool.");
    }
    const data = await createImageJob({ owner, action: body.action as "remove-background" | "blur-background", idempotencyKey, trustedClientIp: trustedImageClientIp(request) });
    imageJson(response, 201, { data });
  } catch (error) {
    handleImageError(response, error);
  }
}
