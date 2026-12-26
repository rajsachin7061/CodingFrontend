import test from "node:test";
import assert from "node:assert/strict";
import { checkoutIssue, historyLabels, paymentNotice } from "./src/features/premium/paymentMessages.js";

test("only a failed order produces a failure alert", () => {
  for (const status of [...Object.keys(historyLabels), "pending", "unpaid", undefined]) {
    const notice = paymentNotice("order_1", status);
    assert.equal(notice.orderId, "order_1");
    assert.equal(Boolean(notice.error), status === "failed");
    assert.equal(Boolean(notice.success), status === "captured");
  }
});

test("a fresh server status supersedes an older checkout message", () => {
  const failed = paymentNotice("order_1", "failed");
  for (const status of ["captured", "cancelled", "refunded", "refund_pending", "authorized"]) {
    assert.deepEqual(paymentNotice("order_1", status, failed), paymentNotice("order_1", status));
  }
});

test("checkout errors provide safe guidance without displaying diagnostics", () => {
  for (const [error, title] of [
    [{ status: 401 }, "Session expired"],
    [{ status: 429 }, "Please wait"],
    [{ code: "QUOTE_CHANGED" }, "Plan details changed"],
    [{ code: "ALREADY_OWNED" }, "Already active"],
    [{ code: "PAYMENT_PENDING" }, "Existing order"],
    [{ code: "SDK_LOAD" }, "Checkout unavailable"],
    [{ status: 502 }, "Checkout unavailable"],
  ]) {
    const notice = checkoutIssue({ ...error, message: "Internal diagnostic" });
    assert.equal(notice.title, title);
    assert.doesNotMatch(notice.message, /diagnostic|payment failed/i);
  }
});
