/* eslint-disable react/prop-types */
import { FaCrown } from "react-icons/fa";
import { Link } from "react-router-dom";
import { pageRoutes } from "../../pageRoutes";
import { usePremiumModules } from "./usePremiumModules";

export default function ProfilePremiumBadge({ account }) {
  const modules = usePremiumModules(account);
  const dsa = modules.includes("DSA");
  const practice = modules.includes("PRACTICE");
  if (!dsa && !practice) return null;
  const label = dsa && practice ? "Complete Premium" : dsa ? "DSA Premium" : "Practice Premium";
  return <Link className="profile-premium-badge" to={pageRoutes.premiumDashboard}
    title="Open Premium Dashboard" aria-label={label + " · Open Premium Dashboard"}>
    <FaCrown aria-hidden="true" />{label}
  </Link>;
}
