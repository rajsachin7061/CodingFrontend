/* eslint-disable react/prop-types */
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../api";
import { purchaseName } from "./planOffers";
import "./premium.css";

const parseResponse = async (response) => {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || "The administrator request failed.");
  }
  return payload;
};

const formatCurrency = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);

const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(
        new Date(value),
      )
    : "—";

function CouponPanel({ coupons, reload }) {
  const [kind, setKind] = useState("percent");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function save(body, form) {
    setSaving(true);
    setMessage("");
    try {
      const { coupon } = await parseResponse(await apiFetch("/api/premium/admin/coupons", {
        method: form ? "POST" : "PATCH", authRole: "admin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      }));
      if (form) { form.reset(); setKind("percent"); }
      setMessage(coupon.code + (form ? " created." : coupon.active ? " enabled." : " paused."));
      await reload();
    } catch (err) { setMessage(err.message); }
    finally { setSaving(false); }
  }
  function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    save({
      code: fields.code, kind, plan: fields.plan,
      value: kind === "fixed" ? Math.round(Number(fields.value) * 100) : Number(fields.value),
      expiresAt: new Date(fields.expiry + "+05:30").toISOString(),
      maxOrders: fields.limit ? Number(fields.limit) : null,
    }, form);
  }
  return <section className="premium-admin-panel">
    <h2>Coupons and discounts</h2>
    <p>One code per order, applied after upgrade credit. The final price must be at least ₹1.</p>
    <form className="premium-admin-form coupon-create" onSubmit={create}>
      <label>Coupon code<input name="code" required pattern="[A-Za-z0-9_\-]{3,32}" maxLength={32}
        placeholder="WELCOME10" title="3–32 letters, numbers, underscores or hyphens" /></label>
      <label>Discount type<select value={kind} onChange={e => setKind(e.target.value)}>
        <option value="percent">Percentage</option><option value="fixed">Fixed amount</option>
      </select></label>
      <label>{kind === "percent" ? "Discount (%)" : "Discount (₹)"}
        <input key={kind} name="value" type="number" required min={kind === "percent" ? 1 : 0.01}
          max={kind === "percent" ? 99 : 1000000} step={kind === "percent" ? 1 : 0.01} /></label>
      <label>Eligible plan<select name="plan">
        <option value="ALL">All plans</option><option value="DSA">DSA</option>
        <option value="PRACTICE">Practice</option><option value="COMPLETE">Complete and upgrades</option>
      </select></label>
      <label>Coupon expiry (IST)<input name="expiry" type="datetime-local" required /></label>
      <label>Order limit<input name="limit" type="number" min="1" placeholder="Unlimited" /></label>
      <button disabled={saving}>Create coupon</button>
    </form>
    <p>Issued orders keep their discount and count toward the limit, including unpaid or cancelled orders.</p>
    {message && <p role="status">{message}</p>}
    {coupons?.length > 0 && <div className="premium-table-wrap"><table className="premium-table">
      <thead><tr><th>Code</th><th>Discount</th><th>Plan</th><th>Orders</th><th>Expires (IST)</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{coupons.map(c => {
        const ended = Date.parse(c.expiresAt) <= Date.now() ? "Expired"
          : c.maxOrders && c.orders >= c.maxOrders ? "Limit reached" : "";
        return <tr key={c.code}><td>{c.code}</td><td>{c.kind === "fixed" ? formatCurrency(c.value) : c.value + "%"}</td>
          <td>{c.plan}</td><td>{c.orders} / {c.maxOrders ?? "Unlimited"}</td><td>{formatDate(c.expiresAt)}</td>
          <td>{ended || (c.active ? "Active" : "Paused")}</td>
          <td>{!ended && <button className="premium-admin-action" type="button" disabled={saving}
            onClick={() => save({ code: c.code, active: !c.active })}>{c.active ? "Pause" : "Enable"}</button>}</td>
        </tr>;
      })}</tbody>
    </table></div>}
  </section>;
}

function TrialPanel({ trial, reload }) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setMessage("");
    try {
      await parseResponse(await apiFetch("/api/premium/admin/trial", {
        method: "PATCH", authRole: "admin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: fields.has("enabled"), days: Number(fields.get("days")) }),
      }));
      await reload();
      setMessage("Trial settings saved.");
    } catch (error) { setMessage(error.message); }
    finally { setSaving(false); }
  }
  return <section className="premium-admin-panel">
    <h2>Free Premium trial</h2>
    <p>One trial per account before the first purchase. Includes DSA and Practice. Changes only affect new trials.</p>
    <p>Active trials · {trial.activeTrials}</p>
    <form className="trial-settings" onSubmit={save} key={String(trial.enabled) + trial.days}>
      <label><input type="checkbox" name="enabled" defaultChecked={trial.enabled} /> Enable free trials</label>
      <label>Trial days <input type="number" name="days" required min="1" max="30" defaultValue={trial.days} /></label>
      <button className="premium-admin-action" disabled={saving}>Save trial settings</button>
    </form>
    {message && <p role="status">{message}</p>}
  </section>;
}

function ValidityInput({ plan }) {
  const [timed, setTimed] = useState(plan.validityDays != null);
  return <>
    <label>Validity
      <select value={timed ? "days" : "lifetime"} onChange={e => setTimed(e.target.value === "days")}>
        <option value="lifetime">Lifetime</option>
        <option value="days">Fixed number of days</option>
      </select>
    </label>
    {timed && <label>Validity in days
      <input name="validityDays" type="number" defaultValue={plan.validityDays ?? 30} min="1" max="36500" required />
    </label>}
  </>;
}

function SubscriberAccess({ item, user, onSave, loading }) {
  const [lifetime, setLifetime] = useState(!item.expiresAt);
  const local = item.expiresAt && new Date(Date.parse(item.expiresAt) + 330 * 60000).toISOString().slice(0, 16);
  return <details className="premium-expiry">
    <summary>{item.module} · {item.status} · {item.expiresAt ? formatDate(item.expiresAt) + " IST" : "Lifetime"}</summary>
    {["active", "expired"].includes(item.status) && <form className="premium-admin-form" onSubmit={e => {
      e.preventDefault();
      const date = lifetime ? null : new Date(e.currentTarget.elements.expiry.value + "+05:30").toISOString();
      if (window.confirm("Change " + user.email + " " + item.module + " access to " +
        (date ? formatDate(date) + " IST" : "lifetime") + "?")) {
        onSave({ userId: user.id, module: item.module, purchaseId: item.purchaseId, previous: item.expiresAt ?? null, expiresAt: date });
      }
    }}>
      <label><input type="checkbox" checked={lifetime} onChange={e => setLifetime(e.target.checked)} /> Lifetime access</label>
      {!lifetime && <label>Expires at (India time)
        <input name="expiry" required type="datetime-local" defaultValue={local || ""} />
      </label>}
      <button disabled={loading}>Save expiry</button>
    </form>}
  </details>;
}

export default function PremiumManagementPanel() {
  const [overview, setOverview] = useState(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadOverview = useCallback(async (term = "") => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (term.trim()) params.set("search", term.trim());
      const suffix = params.size ? `?${params}` : "";
      const payload = await parseResponse(
        await apiFetch(`/api/premium/admin/overview${suffix}`, {
          authRole: "admin",
        }),
      );
      setOverview(payload);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview(query);
  }, [loadOverview, query]);

  const updatePlan = async (event, plan) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const amount = Number(formData.get("amount"));
    const features = String(formData.get("features") || "")
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);

    setLoading(true);
    setError("");
    setNotice("");
    try {
      await parseResponse(
        await apiFetch(
          `/api/premium/admin/plans/${encodeURIComponent(plan.code)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              amount: Math.round(amount * 100),
              validityDays: formData.has("validityDays") ? Number(formData.get("validityDays")) : null,
              features,
            }),
            authRole: "admin",
          },
        ),
      );
      setNotice(`${plan.name} was updated.`);
      await loadOverview(query);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const saveExpiry = async body => {
    setLoading(true);
    setNotice("");
    setError("");
    try {
      await parseResponse(await apiFetch("/api/premium/admin/expiry", {
        method: "PATCH", authRole: "admin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      }));
      setNotice("Membership expiry updated.");
      await loadOverview(query);
    } catch (error) { setError(error.message); }
    finally { setLoading(false); }
  };

  const refundPayment = async (payment, reply = null) => {
    const declining = reply !== null;
    const amount = formatCurrency(payment.amount - payment.amountRefunded);
    if (!window.confirm(declining ? "Decline the request for " + payment.orderId + " and send this reply?"
      : "Refund " + amount + " for " + payment.orderId + " via Razorpay?")) {
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    const id = encodeURIComponent(payment.paymentId);
    const route = payment.refundRequest ? "refund-requests/" + id + (declining ? "/decline" : "/approve")
      : "payments/" + id + "/refund";
    try {
      await parseResponse(await apiFetch("/api/premium/admin/" + route, {
        method: "POST", authRole: "admin",
        ...(declining && { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reply }) }),
      }));
      setNotice(declining ? "Request declined. The student can see your reply in payment history."
        : "Refund request sent. Status updates after Razorpay confirmation.");
      await loadOverview(query);
    } catch (requestError) {
      await loadOverview(query);
      setError(requestError.message);
    } finally { setLoading(false); }
  };

  return (
    <section className="premium-admin-page premium-admin-embedded">
      <h1>Premium management</h1>
      <p>
        Manage package pricing, subscribers, payment records, refunds, and
        revenue.
      </p>

      {error && <p className="premium-admin-error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}

      <div className="premium-admin-panel">
        <div className="premium-section-heading">
          <h2>Overview</h2>
        </div>
        {loading && <p role="status">Loading premium records…</p>}
        {overview && (
          <div className="premium-admin-grid">
            {[
              ["DSA subscribers", overview.summary.dsaSubscribers],
              ["Practice subscribers", overview.summary.practiceSubscribers],
              ["Complete subscribers", overview.summary.completeSubscribers],
              ["Successful payments", overview.summary.successfulPayments],
              ["Failed payments", overview.summary.failedPayments],
              ["Refunded payments", overview.summary.refundedPayments],
              ["Net revenue", formatCurrency(overview.summary.revenue)],
            ].map(([label, value]) => (
              <div className="premium-admin-stat" key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <section className="premium-admin-panel">
        <div className="premium-section-heading">
          <h2>Student refund requests</h2>
          <button type="button" className="premium-admin-action" disabled={loading} onClick={() => loadOverview(query)}>Refresh requests</button>
        </div>
        {overview?.refundRequests?.length === 0 && <p>No requests awaiting review.</p>}
        {overview?.refundRequests?.length === 50 && <p>Showing the 50 oldest requests first.</p>}
        {overview?.refundRequests?.map(payment => <article className="refund-review" key={payment.id}>
          <strong>{payment.user} · {purchaseName(payment.planCode, payment.modules)} · {formatCurrency(payment.amount - payment.amountRefunded)}</strong>
          <p>{payment.orderId} · {payment.paymentId} · Paid {formatDate(payment.paidAt)} IST</p>
          <p>Requested {formatDate(payment.refundRequest.requestedAt)} IST</p>
          <blockquote>{payment.refundRequest.reason}</blockquote>
          <button className="premium-admin-action" type="button" disabled={loading}
            onClick={() => refundPayment(payment)}>Approve refund</button>
          <details>
            <summary>Decline request</summary>
            <form className="premium-admin-form" onSubmit={event => {
              event.preventDefault();
              const reply = event.currentTarget.elements.reply.value.trim();
              if (reply) refundPayment(payment, reply);
              else setError("Enter a reason for declining.");
            }}>
              <label>Reason shown to student<textarea required maxLength={500} rows={3} name="reply" /></label>
              <button disabled={loading}>Confirm decline</button>
            </form>
          </details>
        </article>)}
      </section>
      <section className="premium-admin-panel">
        <h2>Premium plans</h2>
        <p>Validity applies to new orders only. Fixed terms start at activation. Bundle upgrades cover only newly purchased modules.</p>
        <div className="premium-admin-grid">
          {(overview?.plans || []).map((plan) => (
            <form
              className="premium-admin-form"
              key={plan.code + ":" + plan.validityDays}
              onSubmit={(event) => updatePlan(event, plan)}
            >
              <h3>{plan.name}</h3>
              <label>
                Price (INR)
                <input
                  defaultValue={plan.amount / 100}
                  min="1"
                  name="amount"
                  required
                  step="0.01"
                  type="number"
                />
              </label>
              <ValidityInput plan={plan} />
              <label>
                Features (one per line)
                <textarea
                  defaultValue={plan.features.join("\n")}
                  name="features"
                  rows="5"
                />
              </label>
              <button disabled={loading} type="submit">
                Save plan
              </button>
            </form>
          ))}
        </div>
      </section>

      {overview?.trial && <TrialPanel trial={overview.trial} reload={() => loadOverview(query)} />}
      <CouponPanel coupons={overview?.coupons} reload={() => loadOverview(query)} />
      <section className="premium-admin-panel">
        <h2>Subscribers</h2>
        <form
          className="premium-admin-form"
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(search);
          }}
        >
          <label>
            Search users
            <input
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name or email"
              value={search}
            />
          </label>
          <button type="submit">Search</button>
        </form>
        <div className="premium-table-wrap">
          <table className="premium-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Email</th>
                  <th>Modules and expiry (click to edit)</th>
                <th>Purchase date</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.users || []).map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email}</td>
                  <td>
                    {user.entitlements.length ? user.entitlements.map(item =>
                      <SubscriberAccess key={item.purchaseId + item.module + item.expiresAt}
                        item={item} user={user} onSave={saveExpiry} loading={loading} />) : "Free"}
                  </td>
                  <td>{formatDate(user.entitlements[0]?.purchaseDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="premium-admin-panel">
        <h2>Payments and refunds</h2>
        <div className="premium-table-wrap">
          <table className="premium-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Payment ID</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(overview?.payments || []).map((payment) => (
                <tr key={payment.id}>
                  <td>{payment.user || "—"}</td>
                  <td>{payment.planCode}{payment.coupon && <div>{payment.coupon.code} · {formatCurrency(payment.coupon.discount)} off</div>}</td>
                  <td>{formatCurrency(payment.amount)}</td>
                  <td>{payment.status.replaceAll("_", " ")}</td>
                  <td>{payment.paymentId || "—"}</td>
                  <td>{formatDate(payment.createdAt)}</td>
                  <td>
                    {payment.refundRequest && <details className="refund-details">
                      <summary>{payment.refundRequest.declinedAt ? "Declined" : payment.status === "captured" ? "Awaiting review" : "View request"}</summary>
                      <p>{payment.refundRequest.reason}</p>
                      {payment.refundRequest.reply && <p>Reply · {payment.refundRequest.reply}</p>}
                    </details>}
                    {payment.status === "captured" && !payment.refundRequest && (
                      <button
                        disabled={loading}
                        className="premium-admin-action"
                        onClick={() => refundPayment(payment)}
                        type="button"
                      >
                        Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
