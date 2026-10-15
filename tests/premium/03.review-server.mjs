import { prepareImagePremiumTest } from "../support/image-premium-test.mjs";

const test = await prepareImagePremiumTest({ port: 4345 });
let closing = false;

async function stop(signal) {
  if (closing) return;
  closing = true;
  console.log(`Closing local image-review runtime after ${signal}.`);
  await test.close();
}

process.once("SIGINT", () => void stop("SIGINT").finally(() => process.exit(0)));
process.once("SIGTERM", () => void stop("SIGTERM").finally(() => process.exit(0)));
console.log(`Test-only image review runtime ready at ${test.baseURL}/__test/image-review.html.`);
await new Promise(() => {});
