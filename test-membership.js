import test from "node:test";
import assert from "node:assert/strict";
import { expiryReminder, matchingOrders, unlockedModules, unlockedExercise } from "./src/features/premium/membership.js";

test("success actions match the confirmed order and current membership", () => {
  const modules = ["DSA","PRACTICE"].map(module => ({ module, active: true }));
  const payment = { orderId: "order_1", status: "captured", modules: ["DSA","PRACTICE"] };
  const access = { modules, payments: [payment] };
  assert.deepEqual(unlockedModules(access, "order_1"), ["DSA","PRACTICE"]);
  assert.deepEqual(unlockedModules(access, "order_2"), []);
  assert.deepEqual(unlockedModules(null, "order_1"), []);
  assert.deepEqual(unlockedModules(access, "old_order", ["DSA"]), ["DSA"]);
  payment.modules = ["PRACTICE"];
  assert.deepEqual(unlockedModules(access, "order_1"), ["PRACTICE"]);
  modules[1].active = false;
  assert.deepEqual(unlockedModules(access, "order_1"), []);
  modules[1].active = true;
  for (const status of ["created","authorized","failed","cancelled","refunded"]) {
    payment.status = status;
    assert.deepEqual(unlockedModules(access, "order_1", ["PRACTICE"]), []);
  }
});

test("return link only accepts local exercise routes for the purchased module", () => {
  const origin = { module: "DSA", path: "/problem/two-sum" };
  assert.equal(unlockedExercise(origin, ["DSA"]), origin.path);
  assert.equal(unlockedExercise(origin, ["PRACTICE"]), null);
  for (const path of ["/admin","//example.org","/problem/../admin","/practice"]) {
    assert.equal(unlockedExercise({ ...origin, path }, ["DSA"]), null);
  }
});

test("expiry reminders only appear in the last seven days of active access", () => {
  const now = Date.UTC(2026, 0, 1);
  const reminder = (hours, active = true) =>
    expiryReminder({ active, expiresAt: new Date(now + hours * 3600000).toISOString() }, now);
  assert.equal(expiryReminder({ active: true, expiresAt: null }, now), "");
  assert.equal(reminder(169), "");
  assert.equal(reminder(168), "Expires within 7 days");
  assert.equal(reminder(24), "Expires within 24 hours");
  assert.equal(reminder(.5), "Expires within an hour");
  assert.equal(reminder(0), "");
  assert.equal(reminder(12, false), "");
});

test("payment search combines status and module, order or payment reference", () => {
  const orders = ["captured","created","authorized","refund_pending","refunded","failed","cancelled"]
    .map((status, i) => ({ status, planCode: "COMPLETE", modules: ["PRACTICE"], orderId: "order_" + i, paymentId: "pay_" + i }));
  assert.deepEqual(matchingOrders(orders, "pending", "practice"), orders.slice(1, 3));
  assert.deepEqual(matchingOrders(orders, "refunds", "upgrade"), orders.slice(3, 5));
  assert.deepEqual(matchingOrders(orders, "captured", " PAY_0 "), [orders[0]]);
  assert.deepEqual(matchingOrders(orders, "all", "order_6"), [orders[6]]);
  assert.deepEqual(matchingOrders(orders, "failed", "order_6"), []);
});
