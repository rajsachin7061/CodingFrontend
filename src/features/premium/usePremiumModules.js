import { useEffect, useState } from "react";
import { useLearningData } from "../../useLearningData";

export function usePremiumModules(account) {
  const [{ data, error, sessionError }, refresh] = useLearningData(account ? "/api/premium/profile-badge" : null, account);
  const [expired, setExpired] = useState(null);
  useEffect(() => {
    if (!Number.isFinite(data?.recheckAfterMs)) return;
    const timer = setTimeout(() => {
      setExpired(data);
      refresh();
    }, Math.min(data.recheckAfterMs, 2147483647));
    return () => clearTimeout(timer);
  }, [data, refresh]);

  if (error || sessionError || expired === data || !Array.isArray(data?.modules)) return [];
  return data.modules.filter(module => module === "DSA" || module === "PRACTICE");
}
