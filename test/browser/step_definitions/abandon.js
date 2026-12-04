import { Then, When, Given } from "@cucumber/cucumber";
import assert from "node:assert";
import { AbandonPage, RelyingPartyPage } from "../pages/index.js";
import { assertPagePath } from "../support/assertPagePath.js";

Given("they choose to abandon", async function () {
  const abandonPage = new AbandonPage(this.page);
  await abandonPage.selectAbandon();
});

Given("they choose to return to national insurance number", async function () {
  const abandonPage = new AbandonPage(this.page);
  await abandonPage.selectReturn();
});

When("they click continue from abandon", async function () {
  const abandonPage = new AbandonPage(this.page);
  await abandonPage.continue();
});

Then("they should see the abandon page", function () {
  const abandonPage = new AbandonPage(this.page);
  assertPagePath(abandonPage, this.page);
});

Then("they should see abandon validation messages", function () {
  const abandonPage = new AbandonPage(this.page);
  assertPagePath(abandonPage, this.page);
  assert.ok(abandonPage.hasErrorSummary());
});

Then("they should be redirected as access denied", function () {
  const rpPage = new RelyingPartyPage(this.page);

  assert.strictEqual(
    new URL(this.page.url()).origin,
    rpPage.relyingPartyURL.origin
  );
  const { searchParams } = new URL(rpPage.page.url());
  assert.strictEqual(searchParams.get("error"), "access_denied");
});

Then("they should be redirected as an error", function () {
  const rpPage = new RelyingPartyPage(this.page);

  assert.strictEqual(
    new URL(this.page.url()).origin,
    rpPage.relyingPartyURL.origin
  );
  const { searchParams } = new URL(rpPage.page.url());
  assert.strictEqual(searchParams.get("error"), "server_error");
});
