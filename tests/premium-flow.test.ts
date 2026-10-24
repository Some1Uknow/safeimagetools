import assert from "node:assert/strict";
import test from "node:test";
import { validateAuthReturn } from "../lib/auth-return.ts";
import { parsePremiumFlow, validatedCheckoutUrl, FLOW_TTL_MS } from "../lib/premium-flow.ts";
const id = "12345678-1234-4234-8234-123456789abc";
const origin = "https://safeimagetools.com";
test("auth callbacks preserve only approved paths and exact checkout state", () => {
  for (const path of ["/pricing", "/batch-convert", `/subscribe?flow=${id}`, `/billing/success?attemptId=${id}`]) assert.equal(validateAuthReturn(path,origin),path);
  for (const path of ["https://evil.test", "//evil.test", "/\\evil.test", "/%2f/evil.test", "/subscribe", `/subscribe?flow=${id}&flow=${id}`, `/subscribe?flow=${id}&redirect=https://evil.test`, "/account#bad", "/account?next=bad", "/account/../pricing", "/subscribe?flow=bad"]) assert.equal(validateAuthReturn(path,origin),"/account",path);
});
test("checkout intent expires and strips unknown properties", () => {
  const now = Date.now();
  const flow = {id,plan:"monthly",createdAt:now,source:"batch_heic",toolId:"batch-convert",email:"do-not-store@example.test"};
  const parsed = parsePremiumFlow(JSON.stringify(flow),now)!;
  assert.equal("email" in parsed,false);
  for (const invalid of [{...flow,createdAt:now-FLOW_TTL_MS-1},{...flow,createdAt:now+60000},{...flow,plan:"free"},{...flow,id:"bad"},{...flow,source:"unknown"}]) assert.equal(parsePremiumFlow(JSON.stringify(invalid),now),null);
});
test("only HTTPS Dodo hosted checkout URLs are accepted", () => {
  assert.equal(validatedCheckoutUrl("https://checkout.dodopayments.com/session"),"https://checkout.dodopayments.com/session");
  for (const url of ["http://checkout.dodopayments.com/x", "https://checkout.dodopayments.com.evil.test", "javascript:alert(1)","https://user@checkout.dodopayments.com", "https://checkout.dodopayments.com:8443/x", null]) assert.throws(()=>validatedCheckoutUrl(url));
});
