import type { IncomingMessage } from "node:http";

// Header presence alone never grants trust to a direct origin request.
const clients = new WeakMap<IncomingMessage, string | undefined>();
export function markTrustedProxyRequest(request: IncomingMessage, clientIp: string | undefined): void {
  clients.set(request, clientIp);
}
export function trustedProxyClientIp(request: IncomingMessage): string | undefined {
  return clients.get(request);
}
