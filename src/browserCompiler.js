import workerSource from "./compilerWorker.js?raw";

const maxSource = 128 * 1024;
const maxOutput = 32 * 1024;
const timeout = 3000;
const unavailable = "JavaScript sandbox unavailable.";
const timeoutMessage = "Execution stopped: code took too long to finish.";

// The parent sends source as structured data, never as markup. Only this fixed
// bridge runs in the frame. Its blob worker inherits the restrictive frame CSP.
const bridge = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<script>
  function start(event) {
    if (event.source !== parent || event.ports.length !== 1) return;
    removeEventListener("message", start);
    const port = event.ports[0];
    const { source, code, limit, timeout, timeoutMessage, unavailable } = event.data;
    let worker, timer;
    function stop() {
      clearTimeout(timer);
      worker?.terminate();
    }
    function finish(output) {
      stop();
      port.postMessage(output);
      port.close();
    }
    addEventListener("pagehide", stop, { once: true });
    port.onmessage = stop;
    try {
      const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      try { worker = new Worker(url); }
      finally { URL.revokeObjectURL(url); }
      timer = setTimeout(() => finish(timeoutMessage), timeout);
      worker.onerror = () => finish(unavailable);
      worker.onmessage = ({ data }) => finish(
        typeof data === "string" && data.length <= limit ? data : unavailable
      );
      worker.postMessage({ code, limit });
    } catch {
      finish(unavailable);
    }
  }
  addEventListener("message", start);
</script>`;

export function runJavaScript(code, signal) {
  if (signal.aborted) return Promise.resolve(null);
  if (code.length > maxSource) return Promise.resolve("Program exceeds 131072 characters.");
  return new Promise(resolve => {
    const frame = document.createElement("iframe");
    const { port1, port2 } = new MessageChannel();
    const cancel = () => finish(null);
    const timer = setTimeout(() => finish(timeoutMessage), timeout + 1000);
    function finish(result) {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      port1.postMessage("stop");
      port1.close();
      frame.remove();
      resolve(result);
    }
    signal.addEventListener("abort", cancel, { once: true });
    port1.onmessage = ({ data }) => finish(
      typeof data === "string" && data.length <= maxOutput ? data : unavailable
    );
    frame.hidden = true;
    frame.sandbox = "allow-scripts";
    frame.referrerPolicy = "no-referrer";
    frame.onload = () => {
      frame.onload = null;
      try {
        // An opaque sandbox requires '*'. Only its transferred port can reply.
        frame.contentWindow.postMessage({
          source: workerSource, code, limit: maxOutput, timeout, timeoutMessage, unavailable,
        }, "*", [port2]);
      } catch { finish(unavailable); }
    };
    try {
      frame.srcdoc = bridge;
      document.body.appendChild(frame);
    } catch { finish(unavailable); }
  });
}

export function previewDocument(markup) {
  if (markup.length > maxSource) throw new Error("Preview exceeds 131072 characters.");
  return `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
` + markup;
}
