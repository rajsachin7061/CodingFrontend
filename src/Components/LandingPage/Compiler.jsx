/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { previewDocument, runJavaScript } from "../../browserCompiler";
import CodeMirror from "@uiw/react-codemirror";
import { languageConfigs, serverLanguages, previewLanguages, getCssPreview } from "../../compilerLanguages";
import { executeCode, formatOutput } from "../../serverCompiler";
import { oneDark } from "@codemirror/theme-one-dark";
import { Link } from "react-router-dom";
import { pageRoutes } from "../../pageRoutes";
import UserMenu from "../UserMenu";


function Compiler({ onLogout, onToggleTheme, theme, user }) {
  const [language, setLanguage] = useState("javascript");
  const [codeByLanguage, setCodeByLanguage] = useState(() =>
    Object.fromEntries(Object.entries(languageConfigs).map(([key, config]) => [key, config.starter])),
  );
  const [stdinByLanguage, setStdinByLanguage] = useState(() =>
    Object.fromEntries(Object.entries(languageConfigs).map(([key, config]) => [key, config.stdin || ""])),
  );
  const [output, setOutput] = useState("Choose a language, write code, then click Run Code.");
  const [previewHtml, setPreviewHtml] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const runRef = useRef(null);

  const config = languageConfigs[language];
  const code = codeByLanguage[language];
  const stdin = stdinByLanguage[language] || "";
  const editorTheme = theme === "dark" ? oneDark : "light";
  const extensions = useMemo(() => [config.extension], [config]);

  const clearRun = () => {
    runRef.current?.abort();
    runRef.current = null;
  };

  useEffect(() => clearRun, []);

  const updateCode = (nextCode) => {
    setCodeByLanguage((current) => ({ ...current, [language]: nextCode }));
  };

  const updateStdin = (event) => {
    setStdinByLanguage((current) => ({ ...current, [language]: event.target.value }));
  };

  const changeLanguage = (event) => {
    const nextLanguage = event.target.value;
    clearRun();
    setIsRunning(false);
    setLanguage(nextLanguage);
    setPreviewHtml("");
    setOutput(`Ready to run ${languageConfigs[nextLanguage].label}.`);
  };

  const runPreview = () => {
    const nextPreview = language === "css" ? getCssPreview(code) : code;
    setPreviewHtml(previewDocument(nextPreview));
    return "Preview updated.";
  };

  const runCode = async () => {
    clearRun();
    const controller = new AbortController();
    runRef.current = controller;
    const { signal } = controller;
    setIsRunning(true);
    setOutput("Running...");
    setPreviewHtml("");

    try {
      const nextOutput = previewLanguages.has(language)
        ? runPreview()
        : serverLanguages.has(language)
          ? formatOutput(await executeCode(language, code, stdin, signal))
          : await runJavaScript(code, signal);
      if (signal.aborted) return;

      setOutput(nextOutput);
    } catch (error) {
      if (!signal.aborted) setOutput(error?.message || "Could not run this code.");
    } finally {
      if (runRef.current === controller) {
        runRef.current = null;
        setIsRunning(false);
      }
    }
  };

  const resetCode = () => {
    clearRun();
    setIsRunning(false);
    updateCode(config.starter);
    setStdinByLanguage((current) => ({ ...current, [language]: config.stdin || "" }));
    setPreviewHtml("");
    setOutput(`Reset ${config.label} starter code.`);
  };

  return (
    <main className={`quiz-shell compiler-shell ${theme}-theme`}>
      <header className="user-bar" aria-label="Compiler navigation">
        <span>Code Compiler</span>
        <div className="user-actions">
          <Link className="secondary-action" to={pageRoutes.quiz}>Quiz</Link>
          <button className="secondary-action" onClick={onToggleTheme} type="button">
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </button>
          <UserMenu user={user} onLogout={onLogout} />
        </div>
      </header>

      <section className="compiler-panel">
        <div className="compiler-heading">
          <div>
            <p className="eyebrow">{config.eyebrow}</p>
            <h1>Code Compiler</h1>
          </div>
          <div className="compiler-actions">
            <label className="compiler-select">
              Language
              <select onChange={changeLanguage} value={language}>
                {Object.entries(languageConfigs).map(([key, item]) => (
                  <option key={key} value={key}>{item.label}</option>
                ))}
              </select>
            </label>
            <button className="secondary-action" onClick={resetCode} type="button">Reset</button>
            <button className="primary-action" disabled={isRunning} onClick={runCode} type="button">
              {isRunning ? "Running..." : "Run Code"}
            </button>
          </div>
        </div>

        {config.showInput && (
          <label className="compiler-input">
            Input
            <textarea onChange={updateStdin} placeholder="Program input / stdin" rows={3} value={stdin} />
          </label>
        )}

        <div className="compiler-grid">
          <div className="compiler-card">
            <div className="compiler-card-header">
              <strong>Editor</strong>
              <span>{config.label}</span>
            </div>
            <CodeMirror
              basicSetup={{ lineNumbers: true, foldGutter: true }}
              className="compiler-editor"
              extensions={extensions}
              height="420px"
              onChange={updateCode}
              theme={editorTheme}
              value={code}
            />
          </div>

          <div className="compiler-card output-card">
            <div className="compiler-card-header">
              <strong>{previewLanguages.has(language) ? "Preview" : "Output"}</strong>
              <span>{previewLanguages.has(language) ? "HTML/CSS only" : "Console"}</span>
            </div>
            {previewHtml ? (
              <iframe className="compiler-preview" sandbox="" referrerPolicy="no-referrer" srcDoc={previewHtml} title="Code output preview" />
            ) : (
              <pre className="compiler-output">{output}</pre>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

export default Compiler;
