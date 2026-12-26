/* eslint-disable react/prop-types */
import { Link } from "react-router-dom";
import { useEffect, useRef } from "react";
import { pageRoutes } from "../../pageRoutes";
import { unlockedExercise } from "./membership";
import ReceiptDownload from "./ReceiptDownload";

export default function PaymentSuccess({ message, modules = [], origin, showDashboard, payment }) {
  const exercise = unlockedExercise(origin, modules);
  const panel = useRef(null);
  const ready = modules.length > 0;
  useEffect(() => {
    panel.current?.scrollIntoView({ block: "nearest" });
  }, [ready]);
  return (
    <div className="premium-notice premium-notice-success" ref={panel}>
      <div role="status">
        <strong>Payment confirmed</strong>
        <p>{ready ? "Your new Premium access is ready." : message}</p>
      </div>
      {(ready || showDashboard) && <nav aria-label="After payment">
        {exercise && <Link to={exercise}>Return to your problem →</Link>}
        {modules.includes("DSA") && <Link to={pageRoutes.problemsheet}>Start DSA →</Link>}
        {modules.includes("PRACTICE") && <Link to={pageRoutes.Practice}>Start Practice →</Link>}
        {ready && <Link className="payment-dashboard-link" to={pageRoutes.premiumLibrary}>Premium Library →</Link>}
        {showDashboard && <Link className="payment-dashboard-link" to={pageRoutes.premiumDashboard}>Open Premium Dashboard →</Link>}
      </nav>}
      <ReceiptDownload key={payment?.orderId} payment={payment} />
    </div>
  );
}
