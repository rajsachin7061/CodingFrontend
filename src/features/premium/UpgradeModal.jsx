/* eslint-disable react/prop-types */
import { Link, useLocation } from "react-router-dom";
import { pageRoutes } from "../../pageRoutes";
import PremiumPreview from "./PremiumPreview";

export default function UpgradeModal({ module = "Premium", onClose }) {
  const { pathname } = useLocation();
  return (
    <div
      className="premium-modal-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <section
        aria-labelledby="premium-upgrade-title"
        aria-modal="true"
        className="premium-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <button
          aria-label="Close upgrade dialog"
          className="premium-modal-close"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
        <span className="premium-kicker">Unlock more practice</span>
        <h2 id="premium-upgrade-title">{module} Premium is locked</h2>
        <p>
          Get advanced questions, detailed explanations, and premium learning
          resources with module-based access.
        </p>
        <PremiumPreview modules={["DSA", "PRACTICE"].includes(module) ? [module] : ["DSA", "PRACTICE"]} />
        <Link className="premium-checkout" onClick={onClose} to={pageRoutes.premium}
          state={{ focusModule: module, origin: { module, path: pathname } }}>
          See premium plans
        </Link>
      </section>
    </div>
  );
}
