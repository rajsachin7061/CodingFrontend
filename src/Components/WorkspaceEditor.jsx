import SampleResults from "./SampleResults";
import { useMemo, useState } from "react";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import WorkspaceSplit, { useDisplaySetting } from "./WorkspaceSplit";

const setup = { lineNumbers: true, foldGutter: true, highlightActiveLine: true };

export default function WorkspaceEditor({
  languages, language, config, code, stdin, samples = [], results, output, previewHtml, saveStatus,
  isRunning, isSubmitting, changeLanguage, updateCode, updateStdin, resetCode,
  runCode, stopRun, submitSolution, editorTheme, extensions, verification, supported, testCount, onOpenHint,
}) {
  const [size, setSize] = useDisplaySetting("font", 15, 12, 22);
  const [wrap, setWrap] = useDisplaySetting("wrap", 0, 0, 1);
  const [height, setHeight] = useDisplaySetting("height", 65, 35, 78);
  const [panel, setPanel] = useState("output");
  const [confirm, setConfirm] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const editorExtensions = useMemo(() => [
    ...extensions, ...(wrap ? [EditorView.lineWrapping] : []),
    EditorView.theme({ "&": { fontSize: size + "px" } }),
    EditorView.contentAttributes.of({ "aria-label": "Source code" }),
    EditorView.updateListener.of(update => {
      if (!update.selectionSet && !update.docChanged) return;
      const pos = update.state.selection.main.head;
      const line = update.state.doc.lineAt(pos);
      setCursor({ line: line.number, column: pos - line.from + 1 });
    }),
  ], [extensions, size, wrap]);

  const running = isRunning || isSubmitting;
  const sample = samples.find(item => String(item.input ?? "") === stdin);
  function execute(samplesOnly = false) {
    if (running || confirm) return;
    setPanel("output");
    runCode(samplesOnly);
  }
  function shortcut(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) execute();
    }
  }
  const hint = results.length > 1 && isRunning ? "Running public samples..." :
    !supported ? "Run only. Use Python, Java or C++ to submit." :
    !testCount ? "Run only. This problem has no verification tests." :
      "Use Run Code to check hidden tests before submitting.";

  return <section className="ws-editor" aria-label="Coding workspace" onKeyDownCapture={shortcut}>
    <div className="ws-toolbar">
      <select aria-label="Programming language" value={language} disabled={isSubmitting}
        onChange={event => {
          changeLanguage(event);
          setCursor({ line: 1, column: 1 });
          setConfirm(false);
          setPanel("output");
        }}>
        {Object.entries(languages).map(([key, item]) =>
          <option key={key} value={key}>{item.label}</option>)}
      </select>
      <div className="ws-font">
        <button type="button" aria-label="Decrease font size" disabled={size === 12} onClick={() => setSize(size - 1)}>−</button>
        <span>{size}px</span>
        <button type="button" aria-label="Increase font size" disabled={size === 22} onClick={() => setSize(size + 1)}>+</button>
      </div>
      <button type="button" aria-pressed={Boolean(wrap)} onClick={() => setWrap(1 - wrap)}>Wrap</button>
      <button type="button" disabled={running} onClick={() => setConfirm(true)}>Reset</button>
    </div>
    {confirm && <div className="ws-confirm" role="alert">
      Replace this language’s code and input with the starter values?
      <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
      <button type="button" onClick={() => { resetCode(); setConfirm(false); setPanel("output"); }}>Reset code</button>
    </div>}
    <div className="ws-stack" style={{ "--editor-size": height + "%" }}>
      <div className="ws-source">
        <CodeMirror key={language} className="ws-mirror" height="100%" theme={editorTheme}
          value={code} extensions={editorExtensions} basicSetup={setup}
          readOnly={isSubmitting} onChange={value => { setConfirm(false); updateCode(value); }} />
        <div className="ws-status">
          <span>Ln {cursor.line}, Col {cursor.column}</span>
          {saveStatus}
        </div>
      </div>
      <WorkspaceSplit horizontal label="Editor height" min={35} max={78} reset={65}
        value={height} change={setHeight} />
      <div className="ws-console">
        <div className="ws-console-bar">
          {config.showInput && <button type="button" aria-pressed={panel === "input"}
            onClick={() => setPanel("input")}>Input</button>}
          <button type="button" aria-pressed={panel === "output"} onClick={() => setPanel("output")}>
            {previewHtml ? "Preview" : results.length ? "Results" : "Output"}
          </button>
          {verification.total > 0 && <span role="status">
            {verification.status === "running" && verification.currentTest
              ? "Hidden " + verification.currentTest + " / " + verification.total
              : verification.passed + " / " + verification.total + " hidden passed"}
          </span>}
        </div>
        {panel === "input" && config.showInput ? <div className="ws-input">
          {samples.length > 0 && <div className="ws-samples">
            {samples.map((item, index) => <button key={index} type="button"
              aria-pressed={item === sample} onClick={() => updateStdin(String(item.input ?? ""))}>Sample {index + 1}</button>)}
          </div>}
          <div className="ws-input-fields">
            <textarea aria-label="Program input" placeholder="Enter custom input" value={stdin}
              onChange={event => updateStdin(event.target.value)} />
            {sample && <div><strong>Expected output</strong><pre>{sample.output}</pre></div>}
          </div>
        </div> : results.length ? <SampleResults results={results} samples={samples} />
          : previewHtml ? <iframe sandbox="" referrerPolicy="no-referrer" srcDoc={previewHtml}
          title="Code output preview" /> : <pre className="compiler-output" aria-label="Program output">{output}</pre>}
      </div>
    </div>
    <div className="ws-footer">
      <div role="status" data-status={verification.status}>
        {verification.message || hint}
        {onOpenHint && <button type="button" className="ws-get-hint" onClick={onOpenHint}>Get a hint</button>}
      </div>
      <div className="ws-actions">
        <small>Ctrl / ⌘ + Enter</small>
        {supported && samples.length > 0 && !isRunning &&
          <button type="button" disabled={isSubmitting || confirm} onClick={() => execute(true)}
            title="Run all public samples without submitting or checking hidden tests">Run samples</button>}
        {isRunning ? <button type="button" onClick={stopRun}>Stop</button> :
          <button type="button" disabled={isSubmitting || confirm} aria-keyshortcuts="Control+Enter Meta+Enter"
            onClick={() => execute()}>Run Code</button>}
        <button className="ws-submit" type="button" disabled={running || confirm || !verification.canSubmit}
          onClick={() => { setPanel("output"); submitSolution(); }}>
          {isSubmitting ? "Submitting…" : "Submit Solution"}
        </button>
      </div>
    </div>
  </section>;
}
