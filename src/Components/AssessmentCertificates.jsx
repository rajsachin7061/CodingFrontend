import JavaMilestone, { downloadJavaCertificate } from "./JavaMilestone";
import { FiAward, FiDownload, FiLink, FiArrowRight } from "react-icons/fi";
import { pageRoutes } from "../pageRoutes";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { request } from "./assessmentApi";
import "./Assessment.css";
import "./CertificateShowcase.css";

function useCertificates(path) {
  const [state, set] = useState({});
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    request(path).then(data => { if (live) set({ path, revision, data }); })
      .catch(e => { if (live) set({ path, revision, error: e.message }); });
    return () => { live = false; };
  }, [path, revision]);
  return state.path === path && state.revision === revision
    ? { ...state, retry: () => refresh(value => value + 1) } : {};
}

function download(item, url) {
  const canvas = document.createElement("canvas");
  canvas.width = 1800;
  canvas.height = 1200;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fafbff";
  ctx.fillRect(0,0,1800,1200);
  ctx.strokeStyle = "#203a71";
  ctx.lineWidth = 12;
  ctx.strokeRect(40,40,1720,1120);
  ctx.strokeStyle = "#c09b49";
  ctx.lineWidth = 3;
  ctx.strokeRect(62,62,1676,1076);
  ctx.textAlign = "center";
  function line(text,y,size,color = "#172d57") {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + "px Georgia, serif";
    ctx.fillText(text,900,y,1500);
  }
  line("CodeSnipers",190,62);
  line("CERTIFICATE OF ACHIEVEMENT",310,51,"#8b6721");
  line(item.student,485,90);
  line("Successfully completed " + item.path,620,58);
  line(item.title + "   ·   " + item.percentage + "%",725,46);
  line(new Date(item.completedAt).toLocaleDateString(),825,38);
  line("Certificate ID   " + item.id,975,32);
  line(url,1045,29);
  const anchor = document.createElement("a");
  anchor.href = canvas.toDataURL("image/png");
  anchor.download = "CodeSnipers-" + item.id + ".png";
  anchor.click();
}

const awardDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric",
});

function ShowcaseCard({ item, reload }) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [manualCopy, setManualCopy] = useState(false);
  const path = "/certificate/" + item.id;
  const url = window.location.origin + path;
  const milestone = item.kind === "java-100";

  async function useAward(action) {
    setBusy(true);
    setNotice("");
    setManualCopy(false);
    try {
      const award = await request("/api/certificates/" + item.id);
      if (action === "copy") {
        try {
          await navigator.clipboard.writeText(url);
          setNotice("Verification link copied.");
        } catch {
          setManualCopy(true);
          setNotice("Select and copy the verification link below.");
        }
      } else if (award.kind === "java-100") {
        await downloadJavaCertificate(award);
      } else {
        download(award, url);
      }
    } catch (error) {
      if (error.status === 404) reload();
      else setNotice("Could not verify or open this certificate. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <article className="showcase-card">
    <div className="showcase-type">
      <FiAward aria-hidden="true" />
      {milestone ? "Coding milestone" : item.path + " · Final assessment"}
    </div>
    <h3>{item.title}</h3>
    <p><time dateTime={item.completedAt}>{awardDate.format(new Date(item.completedAt))}</time>
      {!milestone && <> · {item.percentage}%</>}</p>
    <div className="showcase-actions">
      <Link to={path} aria-label={"View " + item.title}>View certificate</Link>
      <button type="button" disabled={busy} onClick={() => useAward("download")}
        aria-label={"Download " + item.title} title="Download PNG"><FiDownload aria-hidden="true" /></button>
      <button type="button" disabled={busy} onClick={() => useAward("copy")}
        aria-label={"Copy public verification link for " + item.title} title="Copy public verification link">
        <FiLink aria-hidden="true" />
      </button>
    </div>
    {notice && <small role="status">{notice}</small>}
    {manualCopy && <input readOnly aria-label="Public verification link" value={url}
      onFocus={event => event.target.select()} />}
  </article>;
}

export function CertificateShowcase() {
  const { data, error, retry } = useCertificates("/api/certificates");
  const awards = data && [...data.items].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
  return <section className="profile-overview-card certificate-showcase" aria-labelledby="showcase-title">
    <div className="showcase-heading">
      <h2 id="showcase-title">Certificates{awards && " (" + awards.length + ")"}</h2>
      <Link to={pageRoutes.certificate}>View all <FiArrowRight aria-hidden="true" /></Link>
    </div>
    {error ? <p role="alert">Could not load certificates. <button type="button" onClick={retry}>Retry</button></p>
      : !awards ? <p role="status">Checking certificates...</p>
      : !awards.length ? <p>Earn your first certificate by passing an eligible final assessment or solving 100 distinct Java problems.</p>
      : <div className="showcase-list">
        {awards.slice(0, 3).map(item => <ShowcaseCard key={item.id} item={item} reload={retry} />)}
      </div>}
  </section>;
}

function Award({ item, verified }) {
  if (item.kind === "java-100") return <JavaMilestone item={item} verified={verified} />;
  const path = "/certificate/" + item.id;
  const url = window.location.origin + path;
  return <article className="exam-award">
    <b>CodeSnipers</b>
    <p>{verified ? "Verified certificate" : "Certificate of achievement"}</p>
    <h2>{item.student}</h2>
    <h3>{item.path} · {item.title}</h3>
    <p>{item.percentage}% · {new Date(item.completedAt).toLocaleDateString()}</p>
    <small>Certificate ID {item.id}</small>
    <div className="exam-actions">
      <Link to={path}>{verified ? url : "View Certificate"}</Link>
      <button type="button" onClick={() => download(item, url)}>Download Certificate</button>
    </div>
  </article>;
}

export function EarnedCertificates() {
  const { data, error } = useCertificates("/api/certificates");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Checking certificates...</p>;
  return <>
    {data.items.map(item => <Award key={item.id} item={item} />)}
    {data.java && !data.items.some(item => item.kind === "java-100") &&
      <JavaMilestone progress={data.java} />}
  </>;
}

export function CertificatePage() {
  const { certificateId } = useParams();
  const { data, error } = useCertificates("/api/certificates/" + certificateId);
  return <main className="exam-shell exam-center">
    {data ? <Award item={data} verified /> : <p role="status">{error || "Verifying certificate..."}</p>}
  </main>;
}
