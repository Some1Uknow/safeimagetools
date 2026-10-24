import { test, expect } from '@playwright/test';
import { startSessionHttpFixture } from '../support/session-http-fixture';

for (const sessionDelayMs of [0, 100]) {
  test(`sign-out remains anonymous after navigation (${sessionDelayMs}ms session response)`, async ({ page }, info) => {
    const errors: string[] = [];
    const user = {id:'signout-fixture',name:'Fixture',email:'fixture@example.test',emailVerified:true,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
    const runtime=await startSessionHttpFixture({user,sessionDelayMs});
    page.on('pageerror',error=>errors.push(error.message));
    try {
      await page.goto(`${runtime.origin}/account`);
      await page.getByRole('button',{name:'Sign out',exact:true}).filter({visible:true}).click();
      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();
      expect(runtime.signedOut).toBe(true);
      expect(await page.request.get(`${runtime.origin}/api/auth/get-session`).then(response=>response.json())).toBeNull();
      expect(errors).toEqual([]);
    } finally {
      await info.attach('session-http-results',{body:JSON.stringify({sessionDelayMs,apiResponses:runtime.apiResponses,errors},null,2),contentType:'application/json'});
      await page.close();await runtime.close();
    }
  });
}
