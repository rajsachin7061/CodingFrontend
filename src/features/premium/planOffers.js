export const moduleName = code => code === "PRACTICE" ? "Practice" : code;

export function purchaseName(code, modules, name) {
  if (code === "COMPLETE" && modules?.length === 1) return moduleName(modules[0]) + " upgrade";
  return name || (code === "COMPLETE" ? "Complete Premium" : moduleName(code) + " Premium");
}

// Keep the actual plan code and term for the server's quote check, even when
// the upgrade replaces a more expensive offer on the standalone module card.
export function planOffers(plans, owned) {
  const offers = plans.map(plan => ({
    plan, card: plan, amount: plan.amount,
    modules: plan.modules.filter(code => !owned.includes(code)),
  }));
  const bundle = offers.find(item => item.plan.code === "COMPLETE");
  if (!bundle) return offers;
  if (bundle.modules.length === 2) {
    const singles = bundle.modules.map(code => plans.find(p => p.code === code));
    if (singles.every(p => p && (p.validityDays ?? null) === (bundle.plan.validityDays ?? null))) {
      const difference = singles.reduce((total, p) => total + p.amount, 0) - bundle.amount;
      if (difference > 0) bundle.bundleSavings = difference;
    }
    return offers;
  }
  if (bundle.modules.length !== 1) return offers;

  const current = bundle.plan.modules.find(code => owned.includes(code));
  const credit = bundle.plan.modulePrices?.[current] ?? plans.find(plan => plan.code === current)?.amount;
  const standalone = offers.find(item => item.plan.code === bundle.modules[0]);
  const withoutBundle = offers.filter(item => item !== bundle);
  const amount = bundle.plan.amount - credit;
  if (!Number.isSafeInteger(credit) || credit <= 0 || !Number.isSafeInteger(amount) || amount <= 0) {
    return withoutBundle;
  }
  const upgrade = { ...bundle, amount, credit, current };
  if (!standalone || (standalone.plan.validityDays ?? null) !== (bundle.plan.validityDays ?? null)) {
    return offers.map(item => item === bundle ? upgrade : item);
  }
  if (amount >= standalone.amount) return withoutBundle;
  return withoutBundle.map(item => item === standalone
    ? { ...upgrade, card: standalone.plan, savings: standalone.amount - amount }
    : item);
}
