/* eslint-disable react/prop-types */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { FiArrowLeft, FiCheckCircle, FiCrosshair, FiLock, FiMoon, FiPlus, FiSun, FiZap } from "react-icons/fi";
import { apiFetch } from "../../api";
import { pageRoutes } from "../../pageRoutes";
import MyPremiumAccess, { PaymentHistory } from "./MyPremiumAccess";
import PremiumDashboard from "./PremiumDashboard";
import { unlockedExercise, unlockedModules } from "./membership";
import { purchaseIntent, resolveSelection } from "./purchaseIntent";
import PaymentFailed from "./PaymentFailed";
import PaymentSuccess from "./PaymentSuccess";
import { checkoutIssue, paymentNotice, waiting } from "./paymentMessages";
import { moduleName, planOffers, purchaseName } from "./planOffers";
import PremiumCard, { validity, formatPrice } from "./PremiumCard";
import "./premium.css";

async function api(route, body) {
  const response = await apiFetch("/api/premium/" + route, {
    cache: "no-store",
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw Object.assign(new Error("Request failed."), { code: data?.code, status: response.status });
  return data;
}

let loadingScript;
function loadCheckout() {
  if (typeof window.Razorpay === "function") return Promise.resolve();
  if (!loadingScript) loadingScript = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    function failed() {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      script.remove();
      reject(Object.assign(new Error("Checkout unavailable"), { code: "SDK_LOAD" }));
    }
    const timer = setTimeout(failed, 15000);
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      if (typeof window.Razorpay === "function") resolve();
      else failed();
    };
    script.onerror = failed;
    document.body.appendChild(script);
  }).finally(() => { loadingScript = null; });
  return loadingScript;
}

const empty = { modules: [], payments: [], pending: [] };
const checkDelays = [1500, 6000, 15000, 30000];

function hasMembershipData(account) {
  return Array.isArray(account?.modules) && Array.isArray(account.payments) && Array.isArray(account.pending)
    && ["DSA", "PRACTICE"].every(name => {
      const rows = account.modules.filter(row => row?.module === name);
      return rows.length === 1 && typeof rows[0].active === "boolean";
    });
}

function PendingOrder({ row, state, busy, recover }) {
  const checking = busy === row.orderId;
  const unpaid = state?.status === "unpaid";
  const paused = state?.checks >= checkDelays.length;
  const subject = encodeURIComponent("Premium payment help for " + row.orderId);
  const body = encodeURIComponent(`Please check my ${row.planCode} order ${row.orderId} (INR ${formatPrice(row.amount)}).`);
  return <article className="premium-recovery" id={`order-${row.orderId}`} tabIndex={-1}>
    <h2>{purchaseName(row.planCode, row.modules)} · ₹{formatPrice(row.amount)}</h2>
    <p>{row.modules.map(moduleName).join(" + ")} · {validity(row.validityDays)}</p>
    <small>Order {row.orderId}</small>
    {row.coupon && <p>Coupon {row.coupon.code} · ₹{formatPrice(row.coupon.discount)} off</p>}
    <p role="status">{checking ? "Checking order…"
      : unpaid ? "No payment attempt found. Resume checkout or close this order."
      : state?.message || "Awaiting confirmation. Check this order before paying again."}</p>
    {!checking && !unpaid && <p>{paused
      ? "Automatic checks have paused. Check again manually or email support with your order reference."
      : "We’ll check again automatically while this page is open."}</p>}
    <div>
      <button disabled={!!busy} onClick={() => recover(row)}>Check payment status</button>
      {unpaid && !checking && <>
        <button disabled={!!busy} onClick={() => recover(row, "resume")}>Resume checkout</button>
        <button disabled={!!busy} onClick={() => recover(row, "cancel")}>Cancel unpaid order</button>
      </>}
      <a href={`mailto:support@codingsnipers.com?subject=${subject}&body=${body}`}>Email support</a>
    </div>
  </article>;
}

const questions = [
  ["How do Premium learning roadmaps work?", "Each module includes five guided lessons. Pass the knowledge checks and solve the assigned exercises to complete your path. Your progress is saved to your account."],
  ["Can I practice for interviews?", "Yes. Open Interview preparation in the Premium Library for timed coding rounds, mock interviews and guided questions on fundamentals, system design and workplace scenarios."],
  ["What does the Premium AI Mentor include?", "Open AI Mentor in any exercise you can access. Every paid plan and active trial includes focused code reviews, optimization coaching, mock interviews and a higher daily reply limit. You choose when to share your editor code."],
  ["When does my membership start?", "Access starts when we verify your payment. Fixed terms run from activation. You can see each module’s expiry in My premium access."],
  ["Will I be charged again?", "Each purchase is a one-time payment. If your access expires, you can choose a new plan whenever you’re ready."],
  ["How does an upgrade work?", "We subtract the current price of your active module from the Complete Premium price. Only the new module receives the upgrade term. Your existing access stays unchanged."],
  ["What if I paid but my access hasn’t updated?", "Check the order status on this page before paying again. If confirmation is still pending, email support with your order reference."],
];

function PricingHelp() {
  return <section className="premium-help" id="premium-help" aria-labelledby="premium-help-heading">
    <h2 id="premium-help-heading">Frequently asked questions</h2>
    {questions.map(([question, answer]) => <details key={question}>
      <summary>{question}<FiPlus aria-hidden="true" /></summary>
      <p>{answer}</p>
    </details>)}
    <p>Still have questions? <a href="mailto:support@codingsnipers.com">Contact support</a></p>
  </section>;
}

export default function PremiumPricing({ user, onLogin, onToggleTheme, dashboard = false, theme = "light" }) {
  const location = useLocation();
  const intent = purchaseIntent(location.state);
  const [selection, setSelection] = useState(intent?.plan || location.state?.focusModule);
  const focused = useRef(false);
  const [plans, setPlans] = useState(dashboard ? [] : null);
  const [access, setAccess] = useState(user ? null : empty);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState("");
  const [checks, setChecks] = useState({});
  const [retry, setRetry] = useState(false);
  const lock = useRef(false);
  const live = useRef(false);
  const activeCheckout = useRef(null);
  const refreshId = useRef(0);

  async function requestRefund(orderId, reason) {
    const { payment } = await api("refund-requests/" + encodeURIComponent(orderId), { reason });
    setAccess(current => current && ({
      ...current, payments: current.payments.map(row => row.id === payment.id ? payment : row),
    }));
  }

  const refresh = useCallback(async (result = null, reloadPlans = false) => {
    const fetchPlans = reloadPlans && !dashboard;
    const id = ++refreshId.current;
    setAccess(null);
    setRetry(false);
    try {
      const [account, catalogue] = await Promise.all([
        user ? api("my-access") : empty, fetchPlans ? api("plans") : null,
      ]);
      if (!live.current || refreshId.current !== id) return;
      if ((user && !hasMembershipData(account)) || (fetchPlans && !Array.isArray(catalogue?.items))) {
        throw new Error("Incomplete membership response");
      }
      setAccess(account);
      if (catalogue) setPlans(catalogue.items);
      const status = result?.orderId && account.payments.find(p => p.orderId === result.orderId)?.status;
      const next = result?.orderId ? paymentNotice(result.orderId, status, result) : result;
      setNotice(next?.success ? { ...next, modules: unlockedModules(account, next.orderId, result.orderedModules) } : next);
    } catch (error) {
      if (!live.current || refreshId.current !== id) return;
      setAccess(null);
      setRetry(true);
      if (error.status === 401) setNotice({ ...result, loginRequired: true, title: "Session expired",
        message: result?.success ? "Payment received. Sign in to check access. Do not pay again." : "Sign in again to review your orders before paying." });
      else if (result?.success) setNotice({ ...result, modules: [], message: "Payment received. Access could not refresh. Do not pay again." });
      else if (result?.error) setNotice({ ...result, message: "We couldn’t refresh your plans. Refresh access before retrying. If money was deducted, contact support first." });
      else setNotice({ orderId: result?.orderId, title: "Could not refresh membership",
        message: "Refresh access to check your orders before paying again." });
    }
  }, [user, dashboard]);

  useEffect(() => {
    live.current = true;
    refresh(null, true);
    return () => { live.current = false; };
  }, [refresh]);

  useEffect(() => () => {
    const session = activeCheckout.current;
    activeCheckout.current = null;
    session?.close();
  }, []);

  const ready = !!plans && !!access && !retry;
  const ownedModules = access?.modules.filter(row => row.active === true && ["DSA", "PRACTICE"].includes(row.module))
    .map(row => row.module) || [];
  const member = ready && ownedModules.length > 0;
  const pending = access?.pending || [];
  const offers = ready ? planOffers(plans, ownedModules) : [];
  const target = ready && !dashboard ? resolveSelection(selection, ownedModules, offers, pending) : null;
  const previousExercise = unlockedExercise(intent?.origin, ownedModules);
  const hasPending = modules => pending.some(row => row.modules.some(name => modules.includes(name)));

  useEffect(() => {
    if (focused.current || !target?.id) return;
    focused.current = true;
    document.getElementById(target.id)?.focus();
  }, [target?.id]);

  function finish() {
    lock.current = false;
    setBusy("");
  }

  async function startTrial() {
    if (lock.current || access?.trial?.status !== "eligible") return;
    lock.current = true;
    setBusy("trial");
    setNotice(null);
    try {
      await api("trial", { days: access.trial.days });
      await refresh();
    } catch (error) {
      await refresh({ title: "Check your trial status", message: error.status === 409
        ? "Trial availability changed. Review your updated access below."
        : "We couldn’t confirm activation. Please check your access before trying again." });
    } finally { finish(); }
  }

  async function openCheckout(order) {
    await loadCheckout();
    if (!live.current) return;
    let checkout;
    const session = {
      close() {
        try { checkout?.close?.(); } catch { /* Continue with server reconciliation. */ }
      },
    };
    // A failed attempt can also trigger dismissal. Only the first callback owns the lock.
    function claim() {
      if (activeCheckout.current !== session) return false;
      activeCheckout.current = null;
      setNotice(waiting);
      return true;
    }
    async function reconcile(title, close = true) {
      if (!claim()) return;
      if (close) session.close();
      try {
        await refresh({ orderId: order.orderId, title, message: "Check your order below before paying again." });
      } finally { finish(); }
    }
    const options = {
      key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
      retry: { enabled: false },
      name: "CodeSnipers", description: purchaseName(order.plan.code, order.modulesToGrant, order.plan.name)
        + " · " + validity(order.plan.validityDays),
      prefill: { email: user.email || "" }, theme: { color: "#2563eb" },
      handler: async result => {
        if (!claim()) return;
        try {
          const data = await api("verify-payment", result);
          const verified = !data.code && (Array.isArray(data.access) || data.accessPending === true);
          await refresh({ ...paymentNotice(order.orderId, verified ? "captured" : "pending"),
            orderedModules: order.modulesToGrant });
        } catch {
          await refresh({ orderId: order.orderId, title: "Payment not yet verified",
            message: "We couldn’t confirm the payment. Check this order before paying again." });
        } finally { finish(); }
      },
      modal: { ondismiss: () => reconcile("Checkout closed", false) },
    };
    activeCheckout.current = session;
    try {
      checkout = new window.Razorpay(options);
      checkout.on("payment.failed", () => reconcile("Checking payment"));
      setNotice({
        title: "Opening secure checkout",
        message: "If checkout doesn’t respond, return to your order to check its status.",
        onReturn: () => reconcile("Checkout closed"),
      });
      const opened = checkout.open();
      opened?.catch?.(() => reconcile("Checkout unavailable"));
    } catch {
      await reconcile("Checkout unavailable");
    }
  }

  function quoteCoupon({ plan, amount, modules }, couponCode) {
    return api("quote-coupon", { planCode: plan.code, amount, modules, couponCode,
      validityDays: plan.validityDays ?? null });
  }

  async function purchasePlan({ plan, amount, modules, couponCode }) {
    if (!ready || lock.current) return;
    if (!user) return onLogin?.(plan.code);
    if (!modules.length || hasPending(modules)) return;
    lock.current = true;
    setBusy(plan.code);
    setNotice(null);
    let order;
    try {
      order = await api("create-order", { planCode: plan.code, amount, couponCode,
        modules, validityDays: plan.validityDays ?? null });
      setSelection(null);
      await openCheckout(order);
    } catch (error) {
      if (error.status === 401) setSelection(plan.code);
      await refresh({ ...checkoutIssue(error), orderId: order?.orderId }, true);
      finish();
    }
  }

  async function recover(row, action = "check") {
    if (lock.current) return;
    lock.current = true;
    setBusy(row.orderId);
    const update = (status, message) => setChecks(previous => ({
      ...previous,
      [row.orderId]: {
        status, message,
        checks: status === "checkout" ? 0 : (previous[row.orderId]?.checks || 0) + Number(action === "auto"),
      },
    }));
    setNotice(current => action === "resume" || current?.orderId === row.orderId ? null : current);
    try {
      const result = await api(action === "cancel" ? "cancel-order" : "check-order",
        { orderId: row.orderId, resume: action === "resume" });
      if (result.checkout) {
        update("checkout");
        setNotice(null);
        await openCheckout(result.checkout);
        return;
      }
      if (["unpaid", "pending", "created", "authorized"].includes(result.status)) {
        update(result.status, "Payment confirmation is pending. Do not pay again.");
      } else {
        await refresh({ ...paymentNotice(row.orderId, result.status), orderedModules: row.modules });
      }
    } catch (error) {
      if (error.status === 401) {
        setSelection(row.planCode);
        setAccess(null);
        setRetry(true);
        setNotice({ ...checkoutIssue(error), loginRequired: true });
        finish();
        return;
      }
      const issue = error.code === "SDK_LOAD" || error.status === 429;
      update("unknown", issue ? checkoutIssue(error).message : error.status === 409
        ? "Access changed. Check the order again and review your active plans."
        : "Order check incomplete. We couldn’t confirm the payment. Check again before paying.");
    }
    finish();
  }

  // Bound automatic checks per order. Manual recovery remains available afterwards.
  // Give every order a first check before retrying a slow one.
  const attempts = row => checks[row.orderId]?.checks || 0;
  const automatic = pending.filter(row => checks[row.orderId]?.status !== "unpaid" && attempts(row) < checkDelays.length)
    .sort((a, b) => attempts(a) - attempts(b))[0];
  const delay = automatic && checkDelays[attempts(automatic)];
  useEffect(() => {
    if (!automatic || busy || retry) return;
    const timer = setTimeout(() => recover(automatic, "auto"), delay);
    return () => clearTimeout(timer);
  }, [automatic, busy, retry, delay]);

  useEffect(() => {
    if (!access || busy || retry) return;
    const expiry = Math.min(...access.modules.filter(m => m.active && m.expiresAt).map(m => Date.parse(m.expiresAt)));
    const trialDelay = access.trial?.status === "active" ? access.trial.remainingMs : Infinity;
    const delay = Math.min(trialDelay, Math.max(5000, expiry - Date.now()));
    if (!Number.isFinite(delay)) return;
    const timer = setTimeout(() => refresh(), Math.min(2147483647, delay + 500));
    return () => clearTimeout(timer);
  }, [access, busy, retry, refresh]);

  if (dashboard && ready && !member) return <Navigate to={pageRoutes.premium} replace />;

  return (
    <main className={`premium-page ${theme === "dark" ? "premium-page-dark" : ""}`}>
      <div className="premium-page-inner">
        <nav className="premium-nav" aria-label="Premium navigation">
          <Link className="premium-brand" to={user ? pageRoutes.quiz : pageRoutes.landing}>
            <FiCrosshair aria-hidden="true" />CodeSnipers
          </Link>
          {dashboard ? <Link to={pageRoutes.premium}>Plans</Link> : <a href="#premium-help">FAQ</a>}
          <button type="button" aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"} onClick={onToggleTheme}>
            {theme === "dark" ? <FiSun /> : <FiMoon />}
          </button>
          {user ? <Link className="premium-nav-action" to={pageRoutes.quiz}><FiArrowLeft aria-hidden="true" /> Dashboard</Link>
            : <button className="premium-nav-action" onClick={() => onLogin(selection)} type="button">Log in</button>}
        </nav>
        <header className="premium-hero">
          {dashboard ? member && <h1><span>Premium</span> Dashboard</h1> : <>
            <h1>Choose your <span>Premium</span> plan</h1>
            <p>{member && !notice?.success ? <Link to={pageRoutes.premiumDashboard}>Open Premium Dashboard →</Link>
              : "Focus on DSA, sharpen your coding skills, or get both in one plan."}</p>
          </>}
        </header>

        {notice && <div className="premium-messages">
          {notice.success ? <PaymentSuccess message={notice.message} modules={ready ? notice.modules : []}
            payment={ready && access.payments.find(p => p.orderId === notice.orderId)}
            origin={location.state?.origin} showDashboard={member && !dashboard} />
            : notice.error ? <PaymentFailed title={notice.title} message={notice.message} orderId={notice.orderId} />
            : <div className="premium-notice premium-notice-pending" role="status">
              <strong>{notice.title}</strong><span>{notice.message}</span>
              {notice.onReturn && <button type="button" onClick={notice.onReturn}>Return to order</button>}
            </div>}
          {notice.loginRequired && <button className="premium-checkout" type="button" onClick={() => onLogin(selection)}>Log in again</button>}
          {retry && !notice.loginRequired && <button className="premium-checkout" type="button" disabled={!!busy}
            onClick={() => refresh(notice.orderId ? { ...paymentNotice(notice.orderId, notice.success ? "captured" : "pending"),
              orderedModules: notice.orderedModules } : null, true)}>Refresh access</button>}
        </div>}

        {!notice && user && target?.type === "owned" && <div className="premium-messages">
          <div className="premium-notice premium-notice-success" role="status">
            <strong>You already have access to this selection.</strong>
            {previousExercise && <Link to={previousExercise}>Return to your problem →</Link>}
          </div>
        </div>}
        {!notice && target?.type === "unavailable" && <p role="status" className="premium-empty">
          Your selection is unavailable. Review the current plans below.
        </p>}

        {!retry && pending.map(row => <PendingOrder key={row.orderId} row={row}
          state={checks[row.orderId]} busy={busy} recover={recover} />)}

        {!ready && !retry && <p className="premium-loading" role="status">
          {dashboard ? "Checking your membership…" : user ? "Checking your membership and available plans…" : "Loading plans…"}
        </p>}
        {ready && access.trial && ownedModules.length < 2 && (access.trial.status !== "expired" || !member) &&
          <section className="premium-trial" aria-label="Free Premium trial">
            {access.trial.status === "eligible" ? <>
              <div>
                <h2>Try Premium free for {access.trial.days} {access.trial.days === 1 ? "day" : "days"}</h2>
                <p>Explore DSA and Practice once per account. No card required. No automatic charges.</p>
              </div>
              <button type="button" disabled={!!busy} onClick={startTrial}>{busy === "trial" ? "Starting…" : "Start free trial"}</button>
            </> : access.trial.status === "active" ? <>
              <div role="status">
                <h2>Free trial active</h2>
                <p>DSA and Practice included until {new Date(access.trial.expiresAt).toLocaleString("en-IN",
                  { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST.</p>
                <p>No automatic charges. Paid plans start at purchase and have their own expiry.</p>
              </div>
              {!dashboard && <Link to={pageRoutes.premiumLibrary}>Explore Premium Library →</Link>}
            </> : <div><h2>Your free trial has ended</h2>
              <p>The trial ended without an automatic charge. Choose a plan below to continue with Premium exercises.</p></div>}
          </section>}
        {member && dashboard && <PremiumDashboard access={access} busy={!!busy} onRefresh={() => refresh()} onRefund={requestRefund} />}
        {ready && !dashboard && <>
          {(member || access.modules.some(row => row.expired)) && <MyPremiumAccess modules={access.modules} offers={offers} pending={pending} />}
          <section aria-label="Premium pricing plans" className="premium-card-grid">
            {offers.map(offer => <PremiumCard
              key={offer.plan.code} offer={offer}
              selected={!!intent && !!user && target?.id === "plan-" + offer.plan.code}
              guest={!user}
              loading={busy === offer.plan.code}
              disabled={!!busy || hasPending(offer.modules)}
              onQuote={quoteCoupon} onPurchase={purchasePlan} />)}
          </section>
          {!offers.length && <p className="premium-empty">No plans are available right now. Please contact support.</p>}
          <ul className="premium-assurances">
            <li><FiLock aria-hidden="true" />Secure Razorpay checkout</li>
            <li><FiZap aria-hidden="true" />Access after verification</li>
            <li><FiCheckCircle aria-hidden="true" />No automatic renewal</li>
          </ul>
          {(member || access.payments.length > 0) && <PaymentHistory payments={access.payments} onRefund={requestRefund} />}
        </>}
        {!dashboard && <PricingHelp />}
      </div>
    </main>
  );
}
