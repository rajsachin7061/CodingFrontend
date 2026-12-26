/* eslint-disable react/prop-types */
import PremiumBadge from "./PremiumBadge";
import { useState } from "react";
import PremiumCheckout from "./PremiumCheckout";
import PremiumPreview from "./PremiumPreview";
import { FiCheck, FiClock } from "react-icons/fi";
import { moduleName, purchaseName } from "./planOffers";

export const formatPrice = (paise) =>
  new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(paise / 100);

export const validity = days => days == null ? "Lifetime access" : days + (days === 1 ? " day" : " days") + " from activation";

export default function PremiumCard({
  offer,
  guest,
  selected,
  loading = false,
  disabled = false,
  onPurchase,
  onQuote,
}) {
  const { plan, card, modules, current, credit, savings } = offer;
  const [quote, setQuote] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const amount = quote?.amount ?? offer.amount;
  const coupon = quote?.coupon;
  async function apply(event) {
    event.preventDefault();
    const code = event.currentTarget.elements.coupon.value.trim();
    if (!code || checking || disabled) return;
    setChecking(true);
    setError("");
    try {
      setQuote(await onQuote(offer, code));
    } catch (err) {
      setError(err.code === "COUPON_UNAVAILABLE" ? "This code is invalid, expired, exhausted or unavailable for this plan."
        : err.code === "QUOTE_CHANGED" ? "The plan changed. Refresh to see the current price."
        : err.status === 401 ? "Sign in again to apply a coupon."
        : err.status === 429 ? "Too many attempts. Try again later." : "Couldn’t check the coupon. Try again.");
    } finally { setChecking(false); }
  }
  const active = modules.length === 0;
  const highlighted = plan.code === "COMPLETE";
  const upgrade = !!current;
  const added = moduleName(modules[0]);
  const title = purchaseName(plan.code, modules, plan.name);

  return (
    <article
      id={`plan-${plan.code}`} tabIndex={-1}
      className={`premium-card${highlighted ? " premium-card-highlighted" : ""}${selected ? " premium-selected" : ""}`}
    >
      <div className="premium-card-top">
        <PremiumBadge code={plan.code} />
        {highlighted && !active && <span className="premium-best-value">{upgrade ? "Upgrade" : offer.bundleSavings
          ? `Save ₹${formatPrice(offer.bundleSavings)}` : "Both modules"}</span>}
      </div>
      <h2>{title}</h2>
      {selected && <p className="premium-selection" role="status">Your selection · Review price and validity before checkout.</p>}
      <p className="premium-card-summary">
        {upgrade ? `Add ${added} and keep your existing ${moduleName(current)} access unchanged.` : highlighted
          ? "Get the full DSA and coding practice collections together."
          : plan.code === "DSA" ? "Build a stronger foundation in data structures and algorithms."
          : "Put your skills to work with topic-based coding challenges."}
      </p>
      {upgrade && <dl className="premium-breakdown">
        <div><dt>Complete Premium</dt><dd>₹{formatPrice(plan.amount)}</dd></div>
        <div><dt>Active {moduleName(current)} credit</dt><dd>−₹{formatPrice(credit)}</dd></div>
        {coupon && <div><dt>Coupon</dt><dd>−₹{formatPrice(coupon.discount)}</dd></div>}
        <div><dt>Pay today</dt><dd>₹{formatPrice(amount)}</dd></div>
      </dl>}
      {savings > 0 && <p className="premium-savings">Save ₹{formatPrice(card.amount - amount)} compared with ₹{formatPrice(card.amount)} for {added} alone.</p>}
      {!active && !upgrade && <div className="premium-price">
        {coupon && <del>₹{formatPrice(offer.amount)}</del>}
        <span aria-label={`${formatPrice(amount)} rupees`}>₹{formatPrice(amount)}</span>
        <small>one-time</small>
      </div>}
      {!active && <strong className="premium-term"><FiClock aria-hidden="true" />{upgrade && added + " · "}{validity(plan.validityDays)}</strong>}
      {(!upgrade || card !== plan) && <ul className="premium-feature-list">
        {card.features.map((feature) => (
          <li key={feature}>
            <FiCheck aria-hidden="true" />
            {feature}
          </li>
        ))}
      </ul>}
      {!active && <PremiumPreview modules={modules} />}
      {!guest && !active && !disabled && <div className="coupon-entry">
        {coupon ? <div role="status">
          <strong>{coupon.code} applied · Save ₹{formatPrice(coupon.discount)}</strong>
          <button type="button" onClick={() => setQuote(null)}>Remove</button>
        </div> : <details>
          <summary>Have a coupon?</summary>
          <form onSubmit={apply}>
            <input aria-label="Coupon code" name="coupon" required maxLength={32} autoComplete="off"
              disabled={checking} placeholder="Coupon code" onChange={() => setError("")} />
            <button disabled={checking}>{checking ? "Checking…" : "Apply"}</button>
          </form>
          {error && <p role="alert">{error}</p>}
        </details>}
      </div>}
      {active ? (
        <div className="premium-active-label" role="status">
          Active · Purchased
        </div>
      ) : (
        <PremiumCheckout
          label={guest ? "Log in to choose " + (highlighted ? "Complete" : added) : `${upgrade ? "Add " + added : "Unlock " + title} – ₹${formatPrice(amount)}`}
          loading={loading}
          disabled={disabled || checking}
          onClick={() => onPurchase({ ...offer, amount, couponCode: coupon?.code })}
        />
      )}
    </article>
  );
}
