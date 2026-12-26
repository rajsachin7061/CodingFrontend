import test from "node:test";
import assert from "node:assert/strict";
import { purchaseIntent, resolveSelection } from "./src/features/premium/purchaseIntent.js";
import { planOffers } from "./src/features/premium/planOffers.js";

const plans = [
  { code: "DSA", modules: ["DSA"], amount: 59900 },
  { code: "PRACTICE", modules: ["PRACTICE"], amount: 49900 },
  { code: "COMPLETE", modules: ["DSA", "PRACTICE"], amount: 99900 },
];

test("only premium navigation context survives sign-in", () => {
  assert.equal(purchaseIntent({ returnTo: "https://example.org" }), null);
  const origin = { module: "DSA", path: "/problem/two-sum" };
  const state = { returnTo: "premium", plan: "DSA", focusModule: "DSA", origin };
  assert.deepEqual(purchaseIntent({ ...state, amount: 1, orderId: "old" }), state);
  assert.deepEqual(purchaseIntent({ returnTo: "premium", plan: "other", origin: { ...origin, path: "//example.org" } }),
    { returnTo: "premium", plan: null, focusModule: null, origin: null });
});

test("account access, pending orders and current offers determine where to continue", () => {
  const offers = planOffers(plans, ["DSA"]);
  assert.deepEqual(resolveSelection("DSA", ["DSA"], offers, []), { type: "owned" });
  assert.deepEqual(resolveSelection("PRACTICE", ["DSA"], offers, []), { type: "review", id: "plan-COMPLETE" });
  assert.deepEqual(resolveSelection("COMPLETE", ["DSA"], offers, [{ orderId: "existing", modules: ["PRACTICE"] }]),
    { type: "pending", id: "order-existing" });
  assert.deepEqual(resolveSelection("COMPLETE", [], [], []), { type: "unavailable" });
  assert.deepEqual(resolveSelection("COMPLETE", [], planOffers(plans, []), []), { type: "review", id: "plan-COMPLETE" });
});
