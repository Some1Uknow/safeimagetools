import { createHash } from "node:crypto";

export class ImageApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds?: number;

  constructor(status: number, code: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.name = "ImageApiError";
  }
}

export interface ImageOwner {
  ownerKey: string;
  userId: string | null;
  guestOwnerHash: string | null;
  guestProofHash: string | null;
  emailVerified: boolean;
}

export function imageBodyHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
