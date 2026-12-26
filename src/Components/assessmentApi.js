import { apiFetch } from "../api";

export async function request(path, body, options = {}) {
  const response = await apiFetch(path, {
    cache: "no-store", ...options,
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json();
  if (!response.ok) throw Object.assign(new Error(payload.message || "Request failed."), { status: response.status });
  return payload;
}
