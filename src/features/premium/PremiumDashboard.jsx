/* eslint-disable react/prop-types */
import { Link } from "react-router-dom";
import { FiRefreshCw } from "react-icons/fi";
import { pageRoutes } from "../../pageRoutes";
import MyPremiumAccess, { PaymentHistory } from "./MyPremiumAccess";

export default function PremiumDashboard({ access, busy, onRefresh, onRefund }) {
  const active = access.modules.filter(item => item.active);
  if (!active.length) return null;
  const membership = active.length === 2 ? "Both modules active" : "One module active";
  return <div className="membership-home">
    <div className="membership-overview">
      <div>
        <strong>{membership}</strong>
        <p>Each module has its own validity. There’s no automatic renewal.</p>
        <p>Open the AI Mentor tab in an exercise for a code review, optimization coaching or a mock interview.</p>
      </div>
      <Link className="library-action" to={pageRoutes.premiumLibrary}>Open Premium Library →</Link>
      <Link className="library-action" to={pageRoutes.premiumRoadmaps}>Learning roadmaps →</Link>
      <Link className="library-action" to={pageRoutes.premiumInterview}>Interview preparation →</Link>
      <button disabled={busy} type="button" onClick={onRefresh}><FiRefreshCw aria-hidden="true" /> Refresh membership</button>
    </div>
    <MyPremiumAccess modules={access.modules} pending={access.pending} />
    <PaymentHistory payments={access.payments} onRefund={onRefund} />
    <footer>
      <Link to={pageRoutes.premium}>View plans and upgrades</Link>
      <a href="mailto:support@codingsnipers.com">Contact membership support</a>
    </footer>
  </div>;
}
