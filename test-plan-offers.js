import test from "node:test";
import assert from "node:assert/strict";
import { planOffers, purchaseName } from "./src/features/premium/planOffers.js";

const dsa = { code: "DSA", modules: ["DSA"], amount: 59900 };
const practice = { code: "PRACTICE", modules: ["PRACTICE"], amount: 49900 };
const complete = { code: "COMPLETE", modules: ["DSA", "PRACTICE"], amount: 99900 };
const plans = [dsa, practice, complete];
const available = offers => offers.filter(offer => offer.modules.length);

test("bundle savings require matching terms and two available standalone plans", () => {
  const savings = items => planOffers(items, []).find(o => o.plan.code === "COMPLETE").bundleSavings;
  assert.equal(savings(plans), 9900);
  assert.equal(savings([dsa, practice, { ...complete, validityDays: 30 }]), undefined);
  assert.equal(savings([practice, complete]), undefined);
  assert.equal(savings([dsa, practice, { ...complete, amount: 120000 }]), undefined);
});

test("free members see full prices and owning both modules leaves no purchase", () => {
  assert.deepEqual(planOffers(plans, []).map(x => x.amount), [59900, 49900, 99900]);
  assert.deepEqual(available(planOffers(plans, complete.modules)), []);
});

test("same-term upgrade retains the bundle quote and includes only the new module", () => {
  for (const [owned, added, amount] of [[dsa, practice, 40000], [practice, dsa, 50000]]) {
    const offers = available(planOffers(plans, owned.modules));
    assert.equal(offers.length, 1);
    const [offer] = offers;
    assert.equal(offer.amount, amount);
    assert.equal(offer.plan.code, "COMPLETE");
    assert.equal(offer.savings, 9900);
    assert.deepEqual(offer.modules, added.modules);
    assert.match(purchaseName(offer.plan.code, offer.modules), /upgrade/);
  }
});

test("different terms remain distinct without a misleading savings comparison", () => {
  const offers = available(planOffers([dsa, practice, { ...complete, validityDays: 30 }], dsa.modules));
  assert.deepEqual(offers.map(x => x.amount), [49900, 40000]);
  assert.ok(offers.every(x => !x.savings));
});

test("equal, higher or nonpositive upgrade quotes leave the standalone purchase", () => {
  for (const amount of [109800, 120000, 59900, 50000]) {
    const offers = available(planOffers([dsa, practice, { ...complete, amount }], dsa.modules));
    assert.deepEqual(offers.map(x => x.plan.code), ["PRACTICE"]);
  }
});

test("server credit handles hidden plans and exact paise", () => {
  const [offer] = available(planOffers([practice, { ...complete, modulePrices: { DSA: 59925 } }], dsa.modules));
  assert.equal(offer.amount, 39975);
  assert.equal(offer.savings, 9925);
});
