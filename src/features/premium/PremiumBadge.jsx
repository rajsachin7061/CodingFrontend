/* eslint-disable react/prop-types */
import { FiCode, FiLayers, FiShare2 } from "react-icons/fi";

export default function PremiumBadge({ code }) {
  const Icon = code === "DSA" ? FiShare2 : code === "PRACTICE" ? FiCode : FiLayers;
  return <span className={`premium-badge badge-${code}`} aria-hidden="true"><Icon /></span>;
}
