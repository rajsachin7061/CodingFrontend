import { unlockedExercise } from "./membership.js";

// Only carry the student's selection across authentication. Checkout terms
// and ownership are read again from the signed-in account.
export function purchaseIntent(state) {
  if (state?.returnTo !== "premium") return null;
  const modules = ["DSA", "PRACTICE"];
  const plan = [...modules, "COMPLETE"].includes(state.plan) ? state.plan : null;
  const focusModule = modules.includes(state.focusModule) ? state.focusModule : null;
  const path = unlockedExercise(state.origin, modules);
  const origin = path ? { module: state.origin.module, path } : null;
  return { returnTo: "premium", plan, focusModule, origin };
}

export function resolveSelection(code, owned, offers, pending) {
  if (!code) return null;
  const wanted = code === "COMPLETE" ? ["DSA", "PRACTICE"] : [code];
  const missing = wanted.filter(module => !owned.includes(module));
  if (!missing.length) return { type: "owned" };
  const order = pending.find(row => row.modules.some(module => missing.includes(module)));
  if (order) return { type: "pending", id: "order-" + order.orderId };
  const matches = offer => offer.modules.length === missing.length && missing.every(module => offer.modules.includes(module));
  const choice = offers.find(offer => offer.plan.code === code && matches(offer)) || offers.find(matches);
  return choice ? { type: "review", id: "plan-" + choice.plan.code } : { type: "unavailable" };
}
