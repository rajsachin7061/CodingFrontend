/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { pageRoutes } from "../../pageRoutes";
import { historyLabels } from "./paymentMessages";
import ReceiptDownload from "./ReceiptDownload";
import { moduleName, purchaseName } from "./planOffers";
import { expiryReminder, matchingOrders } from "./membership";
const formatDate = (value) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(
        new Date(value),
      ) + " IST"
    : "No expiry";

const formatAmount = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);

function AccessCard({ item, pending, offers, now }) {
  const name = moduleName(item.module);
  const order = pending.find(row => row.modules.includes(item.module));
  const plans = offers?.filter(offer => offer.modules.includes(item.module));
  const reminder = expiryReminder(item, now);
  return <article className="premium-access-item">
    <strong>{name}</strong>
    <span className={item.active ? "premium-status-active" : "premium-status-free"}>
      {item.active ? "Premium active" : item.expired ? "Expired" : "Free access"}
    </span>
    {(item.active || item.expired) && <small>
      {item.purchaseDate && <>Purchased {formatDate(item.purchaseDate)}<br /></>}
      {item.expiresAt ? `${item.expired ? "Expired" : "Expires"} ${formatDate(item.expiresAt)}` : "Lifetime access"}
    </small>}
    {reminder && <small className="membership-reminder">{reminder}. Renew after expiry to continue.</small>}
    {item.active
      ? <Link to={item.module === "DSA" ? pageRoutes.problemsheet : pageRoutes.Practice}>Open {name} →</Link>
      : order
        ? <a href={`#order-${order.orderId}`}>Review pending order ↑</a>
        : !plans
          ? <Link to={pageRoutes.premium} state={{ focusModule: item.module }}>{item.expired ? "Choose a plan to renew" : "Explore " + name + " plans"} →</Link>
        : plans.length
          ? <a href={`#plan-${plans[0].plan.code}`}>{item.expired ? "Choose a plan to renew" : "View plans"} ↓</a>
          : <small>No plan available</small>}
  </article>;
}

export default function MyPremiumAccess({ modules, pending, offers }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!modules.some(item => item.active && item.expiresAt)) return;
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [modules]);
  return (
    <section className="premium-dashboard" aria-labelledby="premium-access-title">
      <div className="premium-section-heading">
        <div>
          <h2 id="premium-access-title">My premium access</h2>
        </div>
      </div>
      <div className="premium-access-grid">
        {modules.map(item => <AccessCard key={item.module} item={item} pending={pending} offers={offers} now={now} />)}
      </div>
    </section>
  );
}

function RefundRequest({ payment, onRefund }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = payment.refundRequest;
  if (request) return <details className="refund-details">
    <summary>{payment.status === "refunded" ? "Refund completed" :
      payment.status === "refund_pending" ? "Refund processing" :
      request.declinedAt ? "Refund declined" : "Refund under review"}</summary>
    <p>Requested {formatDate(request.requestedAt)}</p>
    <p>{request.reason}</p>
    {request.declinedAt && <><strong>Admin reply · {formatDate(request.declinedAt)}</strong><p>{request.reply}</p></>}
    {payment.status === "captured" && !request.declinedAt && <p>Your access stays unchanged during review.</p>}
    <a href={"mailto:support@codingsnipers.com?subject=" + encodeURIComponent("Refund help for " + payment.orderId)}>Contact support</a>
  </details>;
  if (payment.status !== "captured" || !payment.paymentId) return null;
  async function submit(event) {
    event.preventDefault();
    const reason = event.currentTarget.elements.reason.value.trim();
    if (!reason) return setError("Enter a reason for your request.");
    setBusy(true);
    setError("");
    try {
      await onRefund(payment.orderId, reason);
    } catch (err) {
      setError(err.status === 409 ? "This order has changed. Refresh payment history to check its status."
        : err.status === 401 ? "Please sign in again to request a refund."
        : "Couldn’t confirm your request. Check payment history before retrying.");
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" className="refund-open" onClick={() => dialog.current.showModal()}>Request refund</button>
    <dialog className="refund-dialog" ref={dialog} aria-label="Request refund">
      <form onSubmit={submit}>
        <h3>Request refund</h3>
        <strong>{purchaseName(payment.planCode, payment.modules)} · {formatAmount(payment.amount - payment.amountRefunded)}</strong>
        <p>Order {payment.orderId}</p>
        <p>An admin will review your request. Your access stays unchanged until a full refund is confirmed.</p>
        <label>Reason for refund
          <textarea name="reason" maxLength={500} required rows={4} placeholder="Describe what happened. Leave out bank and card details." />
        </label>
        <small>One request per payment · Up to 500 characters</small>
        {error && <p role="alert">{error}</p>}
        <div><button type="button" disabled={busy} onClick={() => dialog.current.close()}>Cancel</button>
          <button disabled={busy}>{busy ? "Sending…" : "Submit request"}</button></div>
      </form>
    </dialog>
  </>;
}

export function PaymentHistory({ payments, onRefund }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const rows = matchingOrders(payments, filter, search);
  return (
    <section className="premium-dashboard premium-payment-history" aria-labelledby="payment-history-title">
        <h2 id="payment-history-title">Payment history</h2>
        {!!payments.length && <div className="membership-filters">
          <input type="search" placeholder="Search plan, order or payment ID" aria-label="Search payments"
            value={search} onChange={e => setSearch(e.target.value)} />
          <select aria-label="Payment status" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="captured">Confirmed</option>
            <option value="pending">Open or pending</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="refunds">Refunds</option>
          </select>
          <small role="status">{rows.length} of {payments.length} orders</small>
        </div>}
        {rows.length ? (
          <div className="premium-table-wrap">
            <table className="premium-table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Ordered</th>
                  <th>Order reference</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((payment) => (
                  <tr key={payment.id}>
                    <td>{purchaseName(payment.planCode, payment.modules)}</td>
                    <td>{formatDate(payment.createdAt)}</td>
                    <td><details className="membership-order">
                      <summary>{payment.orderId}</summary>
                      {payment.coupon && <div>Coupon {payment.coupon.code} · {formatAmount(payment.coupon.discount)} off {formatAmount(payment.coupon.originalAmount)}</div>}
                      <div>Modules · {payment.modules.map(moduleName).join(" + ")}</div>
                      <div>Original term · {payment.validityDays == null ? "Lifetime" : payment.validityDays === 1 ? "1 day" : payment.validityDays + " days"}</div>
                      {payment.paymentId && <div>Payment ID · {payment.paymentId}</div>}
                      {payment.paidAt && <div>Paid · {formatDate(payment.paidAt)}</div>}
                      {payment.refundedAt && <div>Refunded · {formatDate(payment.refundedAt)}</div>}
                      <a href={`mailto:support@codingsnipers.com?subject=${encodeURIComponent("Order help for " + payment.orderId)}`}>Contact support</a>
                    </details></td>
                    <td>{formatAmount(payment.amount)}</td>
                    <td>
                      <span className={`premium-payment-status status-${payment.status}`}>
                        {historyLabels[payment.status] || "Status unavailable"}
                      </span>
                      <ReceiptDownload payment={payment} />
                      <RefundRequest payment={payment} onRefund={onRefund} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="premium-empty">{payments.length ? "No matching orders. Try a different search or status." : "Your completed and attempted payments will appear here."}</p>
        )}
    </section>
  );
}
