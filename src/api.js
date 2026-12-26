const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || ""
).replace(/\/+$/, "");

const apiUrl = (path) => {
  if (!path.startsWith("/api/")) throw new Error("Expected an API path.");
  return API_BASE_URL + path;
};

const CONNECTION_ERROR_MESSAGE =
  "Unable to connect to server. Please try again.";
const REQUEST_TIMEOUT_MS = 30000;
const isAdminRequest = (path, method) => {
  const parsedUrl = new URL(path, window.location.origin);
  const pathname = parsedUrl.pathname;
  const requestMethod = method.toUpperCase();

  if (/^\/api\/(problems|practice-question-data)\/[^/]+\/(verify-solution|submit-solution|unlock-solution)$/.test(pathname)) {
    return false;
  }

  if (
    pathname.startsWith("/api/premium/admin/") ||
    pathname.startsWith("/api/admin/")
  ) {
    return true;
  }

  if (pathname === "/api/users" && requestMethod === "GET") {
    return true;
  }

  if (
    requestMethod === "GET" &&
    ["/api/problems", "/api/practice-question-data"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    ) &&
    parsedUrl.searchParams.get("includeHidden") === "1"
  ) {
    return true;
  }

  return (
    requestMethod !== "GET" &&
    [
      "/api/questions",
      "/api/problems",
      "/api/problem-sheet",
      "/api/practice-question-data",
      "/api/languages",
      "/api/modules",
      "/api/practice-questions",
      "/api/contest-settings",
    ].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
};

export const apiFetch = async (path, options = {}) => {
  const {
    timeoutMs = REQUEST_TIMEOUT_MS,
    authRole,
    ...fetchOptions
  } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = fetchOptions.signal;
  const headers = new Headers(fetchOptions.headers || {});
  const role =
    authRole ||
    (isAdminRequest(path, fetchOptions.method || "GET") ? "admin" : "user");
  headers.set("X-Session-Role", role);
  headers.set("X-CSRF-Protection", "1");
  const abortFromExternalSignal = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", abortFromExternalSignal, {
        once: true,
      });
    }
  }

  try {
    return await fetch(apiUrl(path), {
      ...fetchOptions,
      credentials: "include",
      redirect: "error",
      headers,
      signal: controller.signal,
    });
  } catch (error) {
    if (externalSignal?.aborted) {
      throw error;
    }

    throw new Error(CONNECTION_ERROR_MESSAGE, { cause: error });
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener("abort", abortFromExternalSignal);
  }
};

export async function readSession(signal) {
  const response = await apiFetch("/api/auth/session", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Could not check your session. Please try again.");
  return response.json();
}
