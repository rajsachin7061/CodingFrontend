import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import developerPage, { profileHead } from "./netlify/edge-functions/developer-profile.js";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
test("social preview replaces landing metadata, escapes user text and sets one canonical URL", () => {
  const head = profileHead(html, "https://example.test", {
    handle: "demo", displayName: "Ada & Bob", headline: '"><script>oops</script>$&',
  });
  assert.equal(head.match(/rel="canonical"/g).length, 1);
  assert.equal(head.match(/property="og:title"/g).length, 1);
  assert.match(head, /Ada &amp; Bob/);
  assert.ok(head.includes('href="https://example.test/u/demo"'));
  assert.ok(!head.includes("<script>oops"));
  assert.ok(head.includes("&lt;script&gt;"));
});
test("private profiles do not return indexable or cacheable social previews", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 404 }));
  const page = await developerPage(new Request("https://example.test/u/demo"), {
    next: async () => new Response(html),
  });
  assert.equal(page.status, 404);
  assert.match(page.headers.get("cache-control"), /no-store/);
  const source = await page.text();
  assert.match(source, /noindex,nofollow/);
  assert.doesNotMatch(source, /rel="canonical"/);
});
