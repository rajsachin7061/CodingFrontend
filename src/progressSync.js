import { apiFetch } from "./api";

const channelName = "leaders-learning-progress";

function openChannel() {
  try {
    return new BroadcastChannel(channelName);
  } catch {
    return null; // Polling still works when browser messaging is unavailable.
  }
}

export function notifyProgress() {
  const channel = openChannel();
  channel?.postMessage("refresh");
  channel?.close();
}

export class SessionChanged extends Error {
  constructor() {
    super("Your session changed. Reload the page to continue.");
  }
}

export async function readProgress(path, account, signal) {
  const response = await apiFetch(path, { signal, cache: "no-store" });
  if ([401, 403].includes(response.status)) throw new SessionChanged();
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Could not refresh progress.");
  if (data.account !== (account || null)) throw new SessionChanged();
  return data;
}

// Each watcher owns one request at a time. A solve during a read queues a fresh
// read so a slow response cannot silently consume the change notification.
export function watchProgress(load, enabled = true) {
  const controller = new AbortController();
  const { signal } = controller;
  let busy = false;
  let pending = false;
  let debounce;
  async function refresh() {
    if (signal.aborted) return;
    if (busy) {
      pending = true;
      return;
    }
    busy = true;
    try {
      await load(signal);
    } finally {
      busy = false;
      if (pending) {
        pending = false;
        schedule();
      }
    }
  }
  function schedule() {
    if (signal.aborted || document.hidden || navigator.onLine === false) return;
    clearTimeout(debounce);
    debounce = setTimeout(refresh, 150);
  }

  refresh();
  if (!enabled) return () => controller.abort();
  const channel = openChannel();
  if (channel) channel.onmessage = schedule;
  const interval = setInterval(schedule, 60000);
  const events = ["focus", "online", "pageshow"];
  events.forEach(event => window.addEventListener(event, schedule, { signal }));
  document.addEventListener("visibilitychange", schedule, { signal });
  return () => {
    controller.abort();
    clearTimeout(debounce);
    clearInterval(interval);
    channel?.close();
  };
}
