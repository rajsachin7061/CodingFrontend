import { purchaseName } from "./planOffers.js";

export function unlockedModules(access, orderId, orderedModules) {
  if (!access || !orderId) return [];
  const payment = access.payments.find(row => row.orderId === orderId);
  if (payment && payment.status !== "captured") return [];
  // Older recovered orders may fall outside the payment history window.
  const purchased = payment?.modules ?? orderedModules;
  return ["DSA", "PRACTICE"].filter(code => purchased?.includes(code) &&
    access.modules.some(row => row.module === code && row.active === true));
}

export function unlockedExercise(origin, modules) {
  if (!origin || !modules.includes(origin.module)) return null;
  return /^\/(problem|practice-question)\/[a-zA-Z0-9_-]+\/?$/.test(origin.path) ? origin.path : null;
}

export function expiryReminder(item, now = Date.now()) {
  if (!item.active || !item.expiresAt) return "";
  const remaining = Date.parse(item.expiresAt) - now;
  if (!Number.isFinite(remaining) || remaining <= 0 || remaining > 7 * 86400000) return "";
  const hours = Math.ceil(remaining / 3600000);
  if (hours <= 1) return "Expires within an hour";
  if (hours <= 24) return `Expires within ${hours} hours`;
  return `Expires within ${Math.ceil(hours / 24)} days`;
}

export function matchingOrders(payments, filter, search) {
  const term = search.trim().toLowerCase();
  return payments.filter(row => {
    if (filter === "pending" && !["created", "authorized"].includes(row.status)) return false;
    if (filter === "refunds" && !row.refundRequest && !["refund_pending", "refunded"].includes(row.status)) return false;
    if (!["all", "pending", "refunds"].includes(filter) && filter !== row.status) return false;
    return [row.orderId, row.paymentId, purchaseName(row.planCode, row.modules), ...row.modules]
      .some(value => value?.toLowerCase().includes(term));
  });
}
