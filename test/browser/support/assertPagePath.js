import assert from "node:assert";

export function assertPagePath(expectedPage, currentPage) {
  const path = new URL(currentPage.url()).pathname;
  assert.strictEqual(path, expectedPage.path);
}
