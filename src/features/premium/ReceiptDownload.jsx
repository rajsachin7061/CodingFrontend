/* eslint-disable react/prop-types */
import { useState } from "react";
import { FiDownload } from "react-icons/fi";
import { apiFetch } from "../../api";

const emailStatus = {
  queued: "Receipt email queued",
  sent: "Receipt email sent",
  failed: "We couldn’t email your receipt. Download it here.",
};

export default function ReceiptDownload({ payment }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!payment?.receiptAvailable) return null;

  async function download() {
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch("/api/premium/receipts/" + encodeURIComponent(payment.orderId),
        { cache: "no-store" });
      if (response.status === 401) return setError("Sign in again to download this receipt.");
      if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) {
        throw new Error("Receipt unavailable");
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = "CodeSnipers-" + payment.orderId + ".pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setError("Could not download the receipt. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="receipt-download">
    {emailStatus[payment.confirmationStatus] && <small>{emailStatus[payment.confirmationStatus]}</small>}
    <button type="button" disabled={busy} onClick={download}>
      <FiDownload aria-hidden="true" />{busy ? "Preparing PDF…" : "Download receipt (PDF)"}
    </button>
    {error && <small role="alert">{error}</small>}
  </div>;
}
