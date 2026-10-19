import { next } from "@vercel/functions";
import { stagingAccess } from "./api/_lib/staging-access.ts";
export { stagingAccess };

export const config = { runtime: "nodejs", matcher: "/:path*" };

export default function middleware(request: Request): Response {
  return stagingAccess(request, process.env) ?? next();
}
