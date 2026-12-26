import { request } from "./assessmentApi";

// Use the same tab-scoped recovery namespace as practice. Logout clears it.
const keyFor = (account, path) => "leaders:unsaved:" + account + path;
export function clearAttemptCopy(account, path) {
  try { sessionStorage.removeItem(keyFor(account, path)); } catch { /* Storage disabled */ }
}

// Serialize saves and keep new edits queued until the preceding revision is acknowledged.
export function assessmentSaver(path, attempt, status, account) {
  let revision = attempt.revision;
  const key = keyFor(account, path);
  let pending, sent, running, timer;
  let responses = attempt.responses;
  let integrity = { hidden: 0, exits: 0, ...attempt.integrity };
  try {
    const copy = JSON.parse(sessionStorage.getItem(key));
    if (copy && (copy.revision === revision ||
      (copy.revision + 1 === revision && copy.saveId && copy.saveId === attempt.saveId)) &&
      Array.isArray(copy.responses) && copy.responses.length === attempt.items.length) {
      responses = copy.responses;
      integrity = copy.integrity || integrity;
      pending = responses;
    }
  } catch { /* The server copy remains available. */ }
  function remember() {
    try {
      sessionStorage.setItem(key, JSON.stringify({ revision, saveId: sent?.saveId, responses, integrity }));
    } catch { /* Continue saving remotely. */ }
  }
  let stopped = false;
  function schedule(delay) {
    if (!timer && !stopped) timer = setTimeout(() => flush().catch(() => {}), delay);
  }
  async function drain() {
    while (sent || pending) {
      if (!sent) {
        sent = { responses: pending, revision, saveId: crypto.randomUUID(), integrity };
        remember();
        pending = null;
      }
      const result = await request(path + "/save", sent, {timeoutMs: 8000,
        keepalive: document.hidden && new Blob([JSON.stringify(sent)]).size < 60000 });
      revision = result.revision;
      sent = null;
      if (pending) remember();
      else clearAttemptCopy(account, path);
    }
    status("Saved");
  }
  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!running) running = drain().catch(error => {
      if (error.status === 409) status("Save conflict. Reload to restore the server copy.");
      else if ([400, 413].includes(error.status)) {
        sent = null;
        status("Save failed. " + error.message);
        pending = responses;
      } else {
        status("Save failed. Retrying...");
        schedule(3000);
      }
      throw error;
    }).finally(() => { running = null; });
    return running;
  }
  return {
    initial: responses,
    change(next) {
      pending = responses = next;
      remember();
      status("Saving...");
      schedule(450);
    },
    record(name) {
      if (!attempt.recordActivity) return;
      integrity = { ...integrity, [name]: integrity[name] + 1 };
      pending = responses;
      remember();
      schedule(450);
    },
    flush,
    start() { stopped = false; if (pending) { status("Saving..."); schedule(450); } },
    stop() { stopped = true; clearTimeout(timer); timer = null; },
  };
}
