import { useEffect, useState } from "react";
import { apiFetch } from "./api";

export async function attemptRequest(path, body = {}) {
  const response = await apiFetch("/api/learning/attempts" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Could not save this attempt.");
  return result;
}

export function useLeaderboard(published, name, admin = false) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let cancelled = false;
    setRows([]);
    if (!published) return;
    apiFetch(admin ? "/api/admin/learning/leaderboard" : "/api/learning/leaderboard")
      .then(response => response.ok ? response.json() : { items: [] })
      .then(data => { if (!cancelled) setRows(data.items); })
      .catch(() => { if (!cancelled) setRows([]); });
    return () => { cancelled = true; };
  }, [published, name, admin]);
  return rows;
}
