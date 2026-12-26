import { apiFetch } from "./api";

// Serialize a final save with a rapid reopen of the same editor in this tab.
const pending = new Map();
const writers = new Set();
let generation = 0;
const prefix = "leaders:unsaved:";
const recoveryKey = (account, path) => prefix + account + path;

// A logout invalidates the session and clears tab recovery. Give pending
// writes a chance to finish before sending the logout request.
export async function prepareDraftLogout(account) {
  const current = [...writers].filter(writer => writer.account === account);
  const writes = current.map(writer => writer.flush()).filter(Boolean);
  for (const [key, request] of pending) {
    if (key.startsWith(prefix + account + "/")) writes.push(request);
  }
  if (writes.length) {
    let timer;
    await Promise.race([
      Promise.allSettled(writes),
      new Promise(resolve => { timer = setTimeout(resolve, 3000); }),
    ]);
    clearTimeout(timer);
  }
  let unsaved = current.some(writer => writer.unsaved());
  try {
    unsaved ||= Object.keys(sessionStorage).some(key => key.startsWith(prefix + account + "/"));
  } catch { /* Check active writers even when storage is unavailable. */ }
  return !unsaved || window.confirm("Some code has not been saved. Signing out clears unsaved drafts in this tab. Sign out anyway?");
}

export function clearRecovery() {
  generation++;
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* Storage may be disabled. */ }
}

function matches(data, copy) {
  return copy.language === data.language && Object.entries(copy.changes).every(([name, draft]) =>
    draft.code === data.drafts[name]?.code && draft.stdin === data.drafts[name]?.stdin);
}

function recover(key, data) {
  try {
    const copy = JSON.parse(sessionStorage.getItem(key));
    if (!copy) return;
    if (Date.now() - copy.at > 3600000) {
      sessionStorage.removeItem(key);
      return;
    }
    const languages = ["python", "java", "cpp", "javascript", "html", "css"];
    if (!languages.includes(copy.language) ||
        !Object.entries(copy.changes).every(([name, draft]) => languages.includes(name) &&
          typeof draft.code === "string" && typeof draft.stdin === "string")) return;
    // The server may have committed a write just before the tab closed.
    if (matches(data, copy)) {
      sessionStorage.removeItem(key);
      return;
    }
    data.conflict = copy.revision !== data.revision;
    data.baseRevision = copy.revision;
    data.drafts = { ...data.drafts, ...copy.changes };
    data.language = copy.language;
    data.recovery = copy.changes;
  } catch { /* Use the server draft if tab storage is unavailable. */ }
}

async function readWorkspace(path, account, signal) {
  const response = await apiFetch(path, {
    method: "POST", signal, headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account }),
  });
  if (!response.ok) throw new Error("Could not restore your workspace.");
  return response.json();
}

export async function openWorkspace(path, account, signal) {
  const epoch = generation;
  await pending.get(recoveryKey(account, path));
  const data = await readWorkspace(path, account, signal);
  if (!signal?.aborted && epoch === generation) recover(recoveryKey(account, path), data);
  return data;
}

export function draftWriter(path, account, initial, notify) {
  const epoch = generation;
  const key = recoveryKey(account, path);
  let revision = initial.baseRevision ?? initial.revision;
  let language = initial.language;
  let changes = { ...initial.recovery };
  let conflict = Boolean(initial.conflict);
  let dirty = Boolean(initial.recovery);
  let active, timer, deadline, retry;
  let delay = 2000;
  let closed = false;

  function backup() {
    if (epoch !== generation) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), revision, language, changes }));
    } catch { /* The server can still save if tab storage is full. */ }
  }

  function forget() {
    if (epoch !== generation) return;
    try { sessionStorage.removeItem(key); } catch { /* Tab storage unavailable. */ }
  }

  function edit(name, draft) {
    if (closed || epoch !== generation) return;
    language = name;
    if (draft) changes[name] = draft;
    dirty = true;
    backup();
    if (conflict || retry) return;
    notify("pending");
    clearTimeout(timer);
    timer = setTimeout(() => flush(), 750);
    // Continuous typing must not postpone the first save indefinitely.
    deadline ??= setTimeout(() => flush(), 5000);
  }

  function cancelTimers() {
    clearTimeout(timer);
    clearTimeout(deadline);
    clearTimeout(retry);
    timer = deadline = retry = undefined;
  }

  async function send(keepalive) {
    while (dirty && !conflict && epoch === generation) {
      cancelTimers();
      dirty = false;
      const batch = { ...changes };
      const body = JSON.stringify({ account, revision, language, changes: batch });
      try {
        const response = await apiFetch(path, {
          method: "PUT", body, keepalive: keepalive && new Blob([body]).size < 60000,
          headers: { "Content-Type": "application/json" },
        });
        if (response.status === 409) {
          // Keep the local copy, including edits made during the request.
          const remote = await readWorkspace(path, account);
          if (!matches(remote, { language, changes })) {
            conflict = true;
            dirty = true;
            notify("conflict");
            return;
          }
          revision = remote.revision;
          dirty = false;
          changes = {};
        } else {
          if (!response.ok) {
            if (response.status >= 500 || [408, 429].includes(response.status)) throw new Error();
            dirty = true;
            notify("error");
            return;
          }
          const result = await response.json();
          if (result.revision !== revision + 1) throw new Error();
          revision = result.revision;
          // Drop only the exact snapshots acknowledged by this request.
          for (const [name, draft] of Object.entries(batch)) {
            if (changes[name] === draft) delete changes[name];
          }
        }
        delay = 2000;
        if (dirty) backup();
        else {
          forget();
          notify("saved");
        }
      } catch {
        dirty = true;
        cancelTimers();
        if (!closed && epoch === generation) {
          notify("retrying");
          retry = setTimeout(() => flush(), delay);
          delay = Math.min(30000, delay * 2);
        }
        return;
      }
    }
  }

  function flush(keepalive = false) {
    cancelTimers();
    if (!dirty || active || conflict || epoch !== generation) return active;
    notify("pending");
    active = send(keepalive).finally(() => {
      if (pending.get(key) === active) pending.delete(key);
      active = null;
    });
    pending.set(key, active);
    return active;
  }

  async function resolve(keepLocal, signal) {
    const remote = await readWorkspace(path, account, signal);
    if (signal.aborted || epoch !== generation) return;
    if (!window.confirm(keepLocal
      ? "Replace the saved drafts for languages you edited with the versions in this tab?"
      : "Discard all unsaved changes in this tab for this workspace and load the server drafts?")) return;
    if (keepLocal) {
      // Only replace explicitly edited languages. The next PUT still checks
      // the revision so a subsequent edit in another tab remains protected.
      remote.recovery = { ...changes };
      remote.drafts = { ...remote.drafts, ...changes };
      remote.language = language;
    } else forget();
    return remote;
  }

  if (dirty) backup();

  const entry = { account, flush, unsaved: () => dirty || Boolean(active) };
  writers.add(entry);

  function close() {
    writers.delete(entry);
    closed = true;
    flush(true);
  }
  return { edit, flush, resolve, close };
}
