import { useEffect, useState } from "react";
import { jsonRequest } from "../api/adminApi";

export const defaults = { minutes: 60, passing: 70, maxAttempts: 0, status: "draft",
  requirePrevious: true, shuffleQuestions: false, shuffleOptions: false, certify: true, recordActivity: false, items: [] };
const field = "w-full rounded-lg border border-slate-300 p-2 text-sm";
const key = item => item.kind + item.id;
const label = { mcq: "MCQ", coding: "Problem", practice: "Practice" };
const base = "/api/admin/assessments/";

function useRows(path) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let live = true;
    setError("");
    jsonRequest(base + path).then(data => { if (live) setItems(data.items); })
      .catch(e => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [path, refresh]);
  return { items, error, setError, reload: () => setRefresh(n => n + 1) };
}

export function AssessmentFields({ value, onChange }) {
  const { items: bank, error, reload } = useRows("bank");
  const [filters, setFilters] = useState({});
  const set = patch => onChange({ ...value, ...patch });
  const { items } = value;
  const byKey = new Map(bank.map(row => [key(row), row]));
  const selected = new Set(items.map(key));
  const filter = (name, newValue) => setFilters({ ...filters, [name]: newValue });
  const visible = bank.filter(row => (!filters.search || row.title.toLowerCase().includes(filters.search.toLowerCase()))
    && (!filters.topic || row.topics.includes(filters.topic))
    && ["kind", "language", "difficulty"].every(name => !filters[name] || filters[name] === row[name]));
  function toggle(row) {
    set({ items: selected.has(key(row)) ? items.filter(item => key(item) !== key(row)) :
      [...items, { kind: row.kind, id: row.id, marks: 1 }] });
  }
  function move(i, j) {
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    set({ items: next });
  }
  return <div className="grid min-w-0 gap-3 text-sm">
    <div className="grid gap-2 sm:grid-cols-2">
      {[["minutes","Duration (minutes)",1,480], ["passing","Passing percentage",1,100],
        ["maxAttempts","Maximum attempts (0 for unlimited)",0,1000]].map(([name,text,min,max]) =>
        <label key={name}>{text}<input type="number" className={field} min={min} max={max} required
          value={value[name]} onChange={e => set({ [name]: e.target.value === "" ? "" : Number(e.target.value) })} /></label>)}
      <label>Publication<select className={field} value={value.status} onChange={e => set({status:e.target.value})}>
        <option value="draft">Draft</option><option value="published">Published</option>
      </select></label>
      {[["requirePrevious","Require previous modules"],["shuffleQuestions","Randomize questions"],
        ["shuffleOptions","Randomize MCQ options"],["certify","Automatically issue certificate"],
        ["recordActivity","Record tab hides and full-screen exits (informational only)"]].map(([name,text]) =>
        <label key={name}><input type="checkbox" checked={value[name]} onChange={e => set({[name]:e.target.checked})}/> {text}</label>)}
    </div>
    <strong>Select existing questions</strong>
    <p>Only published coding problems with hidden tests appear. Premium questions require student access. MCQs use their category and have no difficulty field.</p>
    {error && <p role="alert">{error} <button type="button" onClick={reload}>Retry</button></p>}
    <input className={field} type="search" placeholder="Search questions" aria-label="Search questions"
      onChange={e => filter("search",e.target.value)} />
    <div className="grid grid-cols-2 gap-2">
      {["kind","topic","language","difficulty"].map(name =>
        <select key={name} className={field} aria-label={"Filter by " + name} onChange={e => filter(name,e.target.value)}>
          <option value="">All {name === "kind" ? "banks" : name}</option>
          {[...new Set(bank.flatMap(row => name === "topic" ? row.topics : [row[name]]).filter(Boolean))].sort().map(v =>
            <option key={v} value={v}>{name === "kind" ? label[v] : v}</option>)}
        </select>)}
    </div>
    <div className="max-h-56 overflow-auto rounded-lg border border-slate-200">
      {visible.map(row => <label key={key(row)} className="block border-b border-slate-100 p-2">
        <input type="checkbox" checked={selected.has(key(row))} onChange={() => toggle(row)} />{" "}
        {label[row.kind]} {row.premium} · {row.title}
      </label>)}
      {!visible.length && <p>No matching questions</p>}
    </div>
    <strong>{items.length} selected · {items.reduce((sum,i) => sum + Number(i.marks),0)} marks</strong>
    {items.map((item,i) => <div key={key(item)} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2">
      <span className="min-w-0 flex-1 break-words">{i+1}. {byKey.get(key(item))?.title || "Unavailable question"}</span>
      <label>Marks <input type="number" className="w-16 border p-1" value={item.marks} min="1" max="1000" required
        onChange={e => set({items: items.map((v,j) => j === i ? {...v, marks: e.target.value === "" ? "" : Number(e.target.value)} : v)})}/></label>
      <button type="button" aria-label="Move up" disabled={!i} onClick={() => move(i,i-1)}>↑</button>
      <button type="button" aria-label="Move down" disabled={i === items.length-1} onClick={() => move(i,i+1)}>↓</button>
      <button type="button" onClick={() => toggle(item)}>Remove</button>
    </div>)}
  </div>;
}

export function AssessmentReport({ id }) {
  const { items, error, setError, reload } = useRows(id);
  const done = items.filter(i => !i.active);
  const passed = done.filter(i => i.result?.passed);
  async function revoke(row) {
    if (!window.confirm(row.revoked ? "Restore this certificate?" : "Revoke this certificate?")) return;
    try {
      await jsonRequest(base + row._id + "/certificate", { method:"PUT", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ revoked: !row.revoked }) });
      reload();
    } catch (e) { setError(e.message); }
  }
  return <div className="grid gap-3 text-sm">
    <h2 className="font-bold">Assessment attempts</h2>
    <p>{done.length} of {items.length} completed · {passed.length} passed · {done.length-passed.length} failed</p>
    <button type="button" onClick={reload}>Refresh results</button>
    {error && <p role="alert">{error}</p>}
    {items.map(row => <div key={row._id} className="rounded-lg border border-slate-200 p-3">
      <strong>{row.student} · Attempt {row.number}</strong>
      <p>{new Date(row.startedAt).toLocaleString()}</p>
      {row.active ? "In progress" : <p>{row.result.passed ? "Passed" : "Failed"} · {row.result.earned}/{row.result.total} ({row.result.percentage}%)</p>}
      {typeof row.integrity?.hidden === "number" && <p>
        Tab hides {row.integrity.hidden} / Full-screen exits {row.integrity.exits}. These counts cannot establish cheating.
      </p>}
      {row.certificateId && <div className="flex flex-wrap justify-between">
        {row.revoked ? "Revoked" : <a href={"/certificate/" + row.certificateId} target="_blank" rel="noreferrer">View certificate</a>}
        <button type="button" onClick={() => revoke(row)}>{row.revoked ? "Restore" : "Revoke"}</button>
      </div>}
    </div>)}
  </div>;
}
