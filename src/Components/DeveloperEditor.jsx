import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { request } from "./assessmentApi";
import { DeveloperProfile, platforms, ShareProfile } from "./DeveloperProfile";

const fields = [
  ["displayName", "Public display name", 80], ["headline", "Professional headline", 120],
  ["college", "College or university", 120], ["year", "Graduation year", 4],
  ["location", "Location", 100], ["interests", "Career interests", 200],
  ["skills", "Skills (comma separated)", 240], ["bio", "About me", 600],
];
const projectFields = [
  ["title", "Project title", 80], ["stack", "Technologies (comma separated)", 120],
  ["repository", "GitHub repository", 500], ["demo", "Live demo", 500],
  ["description", "Description", 300],
];

function ImageField({ label, value, change }) {
  const [error, setError] = useState("");
  async function pick(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5000000) throw new Error();
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 600 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      const data = canvas.toDataURL("image/jpeg", .78);
      if (data.length > 250000) throw new Error();
      change(data);
    } catch { setError("Choose a smaller PNG, JPEG or WebP image under 5 MB."); }
  }
  return <div className="dp-image">
    <label>{label}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} /></label>
    {value && <><img alt={label} src={value} /><button type="button" onClick={() => change("")}>Remove image</button></>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function Inputs({ schema, values, update }) {
  return schema.map(([key, label, max]) => {
    const Tag = key === "bio" || key === "description" ? "textarea" : "input";
    return <label key={key}>{label}
      <Tag maxLength={max} required={key === "title"} value={values[key] || ""}
        onChange={event => update(key, event.target.value)} />
    </label>;
  });
}

function Editor({ initial }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [availability, setAvailability] = useState("");
  const [awards, setAwards] = useState(null);
  const [failed, setFailed] = useState(false);
  const { fields: f, handle } = draft;
  const dirty = saved !== draft;
  const publishHint = !saved.published && (!saved.handle || dirty)
    ? !handle ? "Choose a public handle and save a draft to enable publishing." : "Save your draft to enable publishing."
    : "";
  const update = (key, value) => {
    setMessage("");
    setDraft(old => ({ ...old, fields: { ...old.fields, [key]: value } }));
  };
  useEffect(() => {
    setAvailability("");
    if (!handle || handle === saved.handle) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await request("/api/profile/username-availability?handle=" + encodeURIComponent(handle),
          null, { signal: controller.signal });
        if (!controller.signal.aborted) setAvailability(result.available ? "Handle available" : "Handle taken");
      } catch (error) { if (!controller.signal.aborted) setAvailability(error.message); }
    }, 400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [handle, saved.handle]);

  async function loadAwards() {
    setFailed(false);
    try { setAwards((await request("/api/certificates")).items); }
    catch { setFailed(true); }
  }
  async function submit(action) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (action === "preview") {
        setPreview(await request("/api/profile/preview", draft));
        window.scrollTo(0, 0);
        return;
      }
      const toggle = action !== "save";
      const body = toggle ? { account: saved.account, revision: saved.revision, published: action === "publish" } : draft;
      const result = await request("/api/profile/" + (toggle ? "public-settings" : "developer"), null, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      setSaved(result);
      setDraft(dirty && action === "unpublish" ? { ...result, fields: draft.fields } : result);
      setMessage(result.published ? "Profile published." : toggle ? "Profile unpublished." : "Private draft saved.");
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  if (preview) return <>
    <div className="dp-toolbar"><strong>Private preview</strong>
      <button onClick={() => setPreview(null)}>Back to editor</button></div>
    <DeveloperProfile profile={preview} preview />
  </>;
  return <form className="dp-editor" onSubmit={e => { e.preventDefault(); submit("save"); }}>
    <div className="dp-toolbar">
      <Link to="/profile">← My Profile</Link><strong>{saved.published ? "Published" : "Private"}</strong>
    </div>
    <fieldset disabled={busy}>
      <section className="dp-card">
        <h1>Public developer profile</h1>
        <p>Only the information you enter and select here will appear. Published pages can be shared and indexed by search engines.</p>
        <label>Public handle
          <input value={handle} maxLength={30} required readOnly={saved.published}
            onChange={e => { setDraft({ ...draft, handle: e.target.value.toLowerCase() }); setMessage(""); }} />
        </label>
        <small>{saved.published ? "Unpublish to change your handle." : "Start with a letter. Use 3–30 letters, numbers, underscores or hyphens."}</small>
        {saved.handle && !saved.published && saved.handle !== handle &&
          <p>Saving a different handle releases your old address for another student to claim.</p>}
        <p role="status">{availability}</p>
        {saved.published && <div className="dp-links">
          <Link to={"/u/" + saved.handle}>View public profile</Link>
          <ShareProfile handle={saved.handle} />
          <button type="button" onClick={() => submit("unpublish")}>Unpublish</button>
        </div>}
      </section>
      <section className="dp-card">
        <h2>Introduction</h2>
        <div className="dp-fields"><Inputs schema={fields} values={f} update={update} /></div>
        <ImageField label="Public photo" value={f.photo} change={value => update("photo", value)} />
        <label><input type="checkbox" checked={f.openToWork} onChange={e => update("openToWork", e.target.checked)} /> Open to work</label>
      </section>
      <section className="dp-card">
        <h2>Professional links</h2>
        <div className="dp-fields">{Object.entries(platforms).map(([key, name]) => <label key={key}>{name}
          <input type="url" maxLength={500} placeholder="https://" value={f.links[key]}
            onChange={e => update("links", { ...f.links, [key]: e.target.value })} />
        </label>)}</div>
      </section>
      <section className="dp-card">
        <h2>Featured projects</h2>
        {f.projects.map((project, index) => {
          const change = (key, value) => update("projects", f.projects.map((item, i) =>
            i === index ? { ...item, [key]: value } : item));
          return <div className="dp-project" key={index}>
            <div className="dp-fields"><Inputs schema={projectFields} values={project} update={change} /></div>
            <ImageField label="Project thumbnail" value={project.image} change={value => change("image", value)} />
            <button type="button" onClick={() => update("projects", f.projects.filter((_, i) => i !== index))}>Remove project</button>
          </div>;
        })}
        {f.projects.length < 3 && <button type="button" onClick={() => update("projects", [...f.projects, {}])}>Add project</button>}
      </section>
      <section className="dp-card">
        <h2>What visitors can see</h2>
        {Object.entries({ statistics: "Coding statistics, XP, level, badges, streak and language results",
          calendar: "Daily learning activity for the last 12 months", paths: "Completed learning paths" })
          .map(([key, label]) => <label key={key}>
            <input type="checkbox" checked={f[key]} onChange={e => update(key, e.target.checked)} /> {label}
          </label>)}
        <details onToggle={event => { if (event.currentTarget.open && !awards) loadAwards(); }}>
          <summary>Certificates ({f.certificates.length} selected)</summary>
          <p>Verification links reveal your registered name and award details. Select up to 30 certificates.</p>
          {failed ? <button type="button" onClick={loadAwards}>Retry certificates</button> :
            !awards ? <p>Loading certificates…</p> : !awards.length ? <p>No certificates yet.</p> :
            awards.map(item => <label key={item.id}>
              <input type="checkbox" checked={f.certificates.includes(item.id)}
                onChange={e => update("certificates", e.target.checked ? [...f.certificates, item.id]
                  : f.certificates.filter(id => id !== item.id))} /> {item.path} · {item.title}
            </label>)}
          {!!f.certificates.length && <button type="button" onClick={() => update("certificates", [])}>Clear selection</button>}
        </details>
      </section>
      <div className="dp-actions">
        <span role="status" id="dp-publish-status">{busy ? "Working…" : message || publishHint || (dirty ? "Unsaved changes" : "")}</span>
        <button type="button" onClick={() => submit("preview")}>Preview</button>
        <button className="dp-primary" disabled={!dirty} type="submit">{saved.published ? "Update live profile" : "Save draft"}</button>
        {!saved.published && <button type="button" className="dp-primary"
          disabled={!!publishHint} aria-describedby="dp-publish-status"
          onClick={() => submit("publish")}>Publish profile</button>}
      </div>
    </fieldset>
  </form>;
}

export default function DeveloperEditor({ account }) {
  const [state, set] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    request("/api/profile/developer", null, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) set(data.account === account ? { data } : { error: "Session changed. Reload to continue." });
    }).catch(error => { if (!controller.signal.aborted) set({ error: error.message }); });
    return () => controller.abort();
  }, [account]);
  return <main className="dp-page">{state.data ? <Editor initial={state.data} /> :
    <p className="dp-card" role="status">{state.error || "Loading profile settings…"}</p>}</main>;
}
