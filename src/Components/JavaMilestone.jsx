import { useState } from "react";
import { Link } from "react-router-dom";
import template from "../Imaige/certificate100.png";
import { request } from "./assessmentApi";

const formatDate = value => new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric",
}).format(new Date(value)).replaceAll("/", "-");

export async function downloadJavaCertificate(item) {
  const image = new Image();
  image.src = template;
  await image.decode();
  const canvas = document.createElement("canvas");
  const w = image.naturalWidth, h = image.naturalHeight;
  canvas.width = w;
  canvas.height = h + 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f9f3e6";
  ctx.fillRect(0, 0, w, canvas.height);
  ctx.drawImage(image, 0, 0);
  ctx.fillRect(w * .29, h * .32, w * .42, h * .08);
  ctx.fillRect(w * .11, h * .8, w * .24, h * .07);
  ctx.fillStyle = "#111";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 " + w * .038 + "px Georgia, serif";
  ctx.fillText(item.student, w * .5, h * .36, w * .4);
  ctx.font = "700 " + w * .028 + "px Georgia, serif";
  ctx.fillText(formatDate(item.completedAt), w * .22, h * .827, w * .22);
  ctx.font = "30px Georgia, serif";
  ctx.fillText("CodeSnipers · Certificate ID " + item.id, w / 2, h + 38, w * .94);
  ctx.fillText(window.location.origin + "/certificate/" + item.id, w / 2, h + 86, w * .94);
  const anchor = document.createElement("a");
  anchor.download = "CodeSnipers-Java-" + item.id + ".png";
  anchor.href = canvas.toDataURL("image/png");
  anchor.click();
}

export default function JavaMilestone({ item, progress, verified }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setBusy(true);
    setError("");
    try {
      const award = await request("/api/certificates/" + item.id);
      if (award.kind !== "java-100") throw new Error();
      await downloadJavaCertificate(award);
    } catch {
      setError("Could not verify or download this certificate. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return <article className={"account-card certificate-card java-certificate-card " + (item ? "unlocked" : "locked")}>
    <div className="certificate-preview">
      <img alt="Java 100 problems certificate" src={template} />
      {item ? <>
        <span className="certificate-overlay-name">{item.student}</span>
        <span className="certificate-overlay-date">{formatDate(item.completedAt)}</span>
      </> : <div className="certificate-lock">
        <span>Locked</span>
        <strong>{progress.required - progress.solved} more to solve</strong>
      </div>}
    </div>
    <div className="certificate-content">
      <span>{item ? verified ? "Verified certificate" : "Certificate unlocked" : "Certificate locked"}</span>
      <strong>Java 100 Problems Certificate</strong>
      {item ? <>
        <p>Awarded to {item.student} for solving 100 distinct problems in Java on {formatDate(item.completedAt)}.</p>
        <small style={{overflowWrap:"anywhere"}}>Certificate ID {item.id}</small>
        {!verified && <Link to={"/certificate/" + item.id}>View Certificate</Link>}
        <button className="primary-action certificate-download" type="button" disabled={busy} onClick={save}>
          {busy ? "Verifying..." : "Download Certificate"}
        </button>
        {error && <p role="alert">{error}</p>}
      </> : <>
        <p>Solve {progress.required} distinct problems in Java. Accepted solutions from the global and practice banks count. Quizzes and contests are excluded.</p>
        <div className="certificate-progress" aria-label="Java certificate progress">
          <div><span>Java solved</span><strong>{progress.solved}/{progress.required}</strong></div>
          <div className="certificate-progress-track">
            <span style={{ width: (100 * progress.solved / progress.required) + "%" }} />
          </div>
        </div>
      </>}
    </div>
  </article>;
}
