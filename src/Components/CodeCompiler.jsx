import { debuggingHint } from "../hints";
import { sampleResult, verificationMessage } from "../testCases";
import WorkspaceEditor from "./WorkspaceEditor";
/* eslint-disable react/prop-types */
import { useEffect, useMemo, useRef, useState } from "react";
import { previewDocument, runJavaScript } from "../browserCompiler";
import { draftWriter, openWorkspace } from "../workspace";
import CodeMirror from "@uiw/react-codemirror";
import { cpp } from "@codemirror/lang-cpp";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { oneDark } from "@codemirror/theme-one-dark";
import { Link } from "react-router-dom";
import { pageRoutes } from "../pageRoutes";
import { apiFetch } from "../api";
import UserMenu from "./UserMenu";

const languageConfigs = {
  javascript: {
    label: "JavaScript",
    eyebrow: "Browser Runner",
    extension: javascript({ jsx: true }),
    showInput: false,
    starter: `function greet(name) {
  return \`Hello, \${name}!\`;
}

console.log(greet("Coder"));
console.log(2 + 2);`,
  },
  python: {
    label: "Python",
    eyebrow: "Server Runner",
    extension: python(),
    showInput: true,
    starter: `name = input() or "Coder"
print(f"Hello, {name}!")
print(2 + 2)`,
    stdin: "Coder",
  },
  java: {
    label: "Java",
    eyebrow: "Server Runner",
    extension: java(),
    showInput: true,
    starter: `import java.util.Scanner;

public class Main {
  public static void main(String[] args) {
    
  }
}`,
    stdin: "Coder",
  },
  cpp: {
    label: "C++",
    eyebrow: "Server Runner",
    extension: cpp(),
    showInput: true,
    starter: `#include <iostream>
using namespace std;

int main() {
 //Write a code


  return 0;
}`,
    stdin: "Coder",
  },
  html: {
    label: "HTML",
    eyebrow: "Live Preview",
    extension: html(),
    showInput: false,
    starter: `<!doctype html>
<html>
  <head>
    <style>
      body {
        font-family: Arial, sans-serif;
        padding: 24px;
      }
      h1 {
        color: #0f766e;
      }
    </style>
  </head>
  <body>
    <h1>Hello, Coder!</h1>
    <details>
      <summary>Click me</summary>
      <p>HTML and CSS preview runs here. Use the JavaScript editor for scripts.</p>
    </details>
  </body>
</html>`,
  },
  css: {
    label: "CSS",
    eyebrow: "Style Preview",
    extension: css(),
    showInput: false,
    starter: `body {
  background: #f8fafc;
  color: #14213d;
  font-family: Arial, sans-serif;
  padding: 24px;
}

.card {
  border: 2px solid #14b8a6;
  border-radius: 8px;
  padding: 20px;
}

h1 {
  color: #0f766e;
}`,
  },
};

const serverLanguages = new Set(["python", "java", "cpp"]);
const previewLanguages = new Set(["html", "css"]);

const normalizeLanguageKey = (value) => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase();

  if (["java", "javac", "jvm"].includes(normalized)) {
    return "java";
  }

  if (["c++", "cpp", "c/c++", "c"].includes(normalized)) {
    return "cpp";
  }

  if (["python", "py"].includes(normalized)) {
    return "python";
  }

  if (["javascript", "js"].includes(normalized)) {
    return "javascript";
  }

  return normalized;
};

const readProgressiveVerification = async (response, signal, onEvent) => {
  if (!response.body) {
    throw new Error(
      "Progressive verification is not supported by this browser.",
    );
  }

  const reader = response.body.getReader();
  const cancel = () => reader.cancel().catch(() => {});
  signal.addEventListener("abort", cancel, { once: true });
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult = null;

  const processLine = (line) => {
    if (!line.trim()) {
      return;
    }

    const event = JSON.parse(line);
    if (!event.type && Object.hasOwn(event, "passedCount")) {
      finalResult = event;
      return;
    }

    onEvent(event);
    if (event.type === "complete") {
      finalResult = event;
    }
  };

  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      lines.forEach(processLine);

      if (done) {
        break;
      }
    }
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }

  processLine(buffer);
  if (!finalResult) {
    throw new Error(
      "Verification ended before all test results were received.",
    );
  }

  return finalResult;
};

const updateVerificationProgress = (event, updateState) => {
  if (event.type === "test-started") {
    updateState({ currentTest: Number(event.testIndex) || 0 });
  } else if (event.type === "test-completed") {
    updateState((current) => ({
      passed: event.passed ? current.passed + 1 : current.passed,
      currentTest: 0,
    }));
  }
};

const getCssPreview = (code) => `<!doctype html>
<html>
  <head>
    <style>${code}</style>
  </head>
  <body>
    <main class="card">
      <h1>CSS Preview</h1>
      <p>Edit the CSS and run again to see the style output.</p>
      <button>Sample Button</button>
    </main>
  </body>
</html>`;

const emptyStarterCode = {};

function CodeCompiler(props) {
  const account = props.user?.id;
  if (!account || !props.workspace) return <Editor {...props} />;
  const path = "/api/learning/workspace/" + props.workspace;
  return <SavedEditor key={account + path} account={account} path={path} editorProps={props} />;
}

function SavedEditor({ account, path, editorProps }) {
  const [saved, setSaved] = useState(null);
  const [status, setStatus] = useState("loading");
  const [retry, setRetry] = useState(0);
  const writer = useRef(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState(false);
  const session = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const notify = value => { if (!signal.aborted) setStatus(value); };
    function restore(data) {
      if (signal.aborted || !data) return;
      writer.current = draftWriter(path, account, data, notify);
      setSaved(data);
      if (data.conflict) notify("conflict");
      else if (data.recovery) writer.current.flush();
      else notify(data.revision ? "restored" : "ready");
    }
    session.current = { signal, restore };
    openWorkspace(path, account, signal).then(restore).catch(() => notify("unavailable"));
    const flush = () => writer.current?.flush();
    const finish = () => writer.current?.flush(true);
    const onVisibility = () => { if (document.hidden) finish(); };
    const shortcut = event => {
      if (writer.current && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        flush();
      }
    };
    window.addEventListener("online", flush, { signal });
    window.addEventListener("keydown", shortcut, { signal });
    window.addEventListener("pagehide", finish, { signal });
    document.addEventListener("visibilitychange", onVisibility, { signal });
    return () => {
      controller.abort();
      writer.current?.close();
      writer.current = null;
    };
  }, [account, path, retry]);

  useEffect(() => {
    if (saved || status !== "unavailable") return;
    const reconnect = () => {
      setStatus("loading");
      setRetry(value => value + 1);
    };
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [saved, status]);

  async function resolve(keepLocal) {
    const { signal, restore } = session.current;
    setResolving(true);
    setResolveError(false);
    try {
      const data = await writer.current.resolve(keepLocal, signal);
      if (!data || signal.aborted) return;
      writer.current.close();
      setEditorVersion(value => value + 1);
      restore(data);
    } catch {
      if (!signal.aborted) setResolveError(true);
    } finally {
      if (!signal.aborted) setResolving(false);
    }
  }

  useEffect(() => {
    if (!["error", "conflict", "retrying"].includes(status)) return;
    const warn = event => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  if (!saved) return <div className="compiler-loading" role="status">
    {status === "unavailable" ? <>Could not restore your draft.{" "}
      <button type="button" onClick={() => { setStatus("loading"); setRetry(n => n + 1); }}>Retry</button>{" "}
      <button type="button" onClick={() => setSaved({})}>Continue without saving</button>
    </> : "Restoring editor..."}
  </div>;

  const messages = {
    ready: "Autosave on", restored: "Draft restored", pending: "Saving...", saved: "Saved",
    unavailable: "Autosave off", error: "Not saved. Check your connection or draft size.",
    retrying: "Not saved yet. Retrying automatically.",
    conflict: "Another session saved a different draft. Autosave paused.",
  };
  return <Editor key={editorVersion} {...editorProps} saveBlocked={resolving || ["conflict", "unavailable", "retrying", "error"].includes(status)} drafts={saved.drafts} writer={writer.current}
    preferredLanguage={saved.language || editorProps.preferredLanguage}
    saveStatus={<small role="status" title="Save now with Ctrl+S or Command+S">{messages[status]}{" "}
      {["error", "retrying"].includes(status) &&
        <button type="button" onClick={() => writer.current.flush()}>Retry save</button>}
      {status === "conflict" && <>
        <button type="button" disabled={resolving} onClick={() => resolve(true)}>Keep my edits</button>{" "}
        <button type="button" disabled={resolving} onClick={() => resolve(false)}>Load saved draft</button>
        {resolveError && " Could not check the server draft. Try again."}
      </>}
    </small>} />;
}

function Editor({
  drafts = emptyStarterCode,
  writer,
  saveStatus,
  onLogout,
  onToggleTheme,
  theme,
  user,
  preferredLanguage,
  problemId,
  questionSource = "problem",
  contestAttemptId,
  assessment,
  sampleInput,
  starterCode = emptyStarterCode,
  hiddenTestCases = [],
  hiddenTestCaseCount,
  samples,
  onSolutionSubmitted,
  restoreRef,
  mentorRef,
  onMentorLanguage,
  onHintChange,
  onOpenHint,
  saveBlocked,
}) {
  const [language, setLanguage] = useState(() => {
    const preferred = normalizeLanguageKey(preferredLanguage);
    return Object.hasOwn(languageConfigs, preferred) ? preferred : problemId ? "python" : "javascript";
  });
  const [codeByLanguage, setCodeByLanguage] = useState(() =>
    Object.fromEntries(
      Object.entries(languageConfigs).map(([key, config]) => [
        key,
        drafts[key]?.code ?? (starterCode[key] || config.starter),
      ]),
    ),
  );
  const [stdinByLanguage, setStdinByLanguage] = useState(() =>
    Object.fromEntries(
      Object.entries(languageConfigs).map(([key, config]) => [
        key,
        drafts[key]?.stdin ?? (sampleInput !== undefined ? sampleInput : config.stdin || ""),
      ]),
    ),
  );
  const [output, setOutput] = useState(
    "Choose a language, write code, then click Run Code.",
  );
  const [results, setResults] = useState([]);
  const [runError, setRunError] = useState(null);
  const [previewHtml, setPreviewHtml] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verificationState, setVerificationState] = useState({
    status: "idle",
    passed: 0,
    total: 0,
    currentTest: 0,
    message: "",
    canSubmit: false,
  });
  const runRef = useRef(null);
  const onRunning = assessment?.onRunning;
  useEffect(() => {
    onRunning?.(isRunning);
    return () => onRunning?.(false);
  }, [isRunning, onRunning]);
  const guidance = isRunning || isSubmitting ? "" : debuggingHint(results, runError,
    verificationState.status === "failed" && verificationState.hiddenFailed, language);
  useEffect(() => { onHintChange?.(guidance); }, [guidance, onHintChange]);

  const config = languageConfigs[language];
  const code = codeByLanguage[language];
  useEffect(() => {
    onMentorLanguage?.(config.label);
  }, [config.label, onMentorLanguage]);

  useEffect(() => {
    if (!mentorRef) return;
    const failure = results.find(row => row.status === "failed" || row.status === "error");
    let run;
    if (!isRunning && !isSubmitting) {
      if (failure?.status === "failed") {
        run = { kind: "wrong-answer", sample: failure.index + 1, line: failure.line,
          actual: failure.actual?.slice(0, 400) };
      } else if (failure?.errorType || runError) {
        run = { kind: failure?.errorType || runError };
      } else if (verificationState.hiddenFailed) {
        run = { kind: "hidden-failure" };
      } else if (verificationState.status === "passed") {
        run = { kind: "passed" };
      }
    }
    mentorRef.current = { language, code, run };
    return () => { mentorRef.current = null; };
  }, [mentorRef, language, code, results, runError, verificationState, isRunning, isSubmitting]);

  const stdin = stdinByLanguage[language] || "";
  const editorTheme = theme === "dark" ? oneDark : "light";
  const extensions = useMemo(() => [config.extension], [config]);

  const clearRun = () => {
    runRef.current?.abort();
    runRef.current = null;
  };

  useEffect(() => {
    setIsRunning(false);
    setPreviewHtml("");
    return clearRun;
  }, [problemId]);

  useEffect(() => {
    const nextLanguage = normalizeLanguageKey(preferredLanguage);

    if (!Object.hasOwn(languageConfigs, nextLanguage)) {
      return;
    }

    clearRun();
    setIsRunning(false);
    setLanguage(nextLanguage);
    setPreviewHtml("");
    setOutput(`Ready to run ${languageConfigs[nextLanguage].label}.`);
  }, [preferredLanguage]);

  useEffect(() => {
    if (sampleInput === undefined) {
      return;
    }

    setStdinByLanguage((current) =>
      Object.fromEntries(
        Object.keys(languageConfigs).map((key) => [key, drafts[key]?.stdin ?? sampleInput]),
      ),
    );
  }, [problemId, sampleInput, drafts]);

  useEffect(() => {
    setCodeByLanguage(
      Object.fromEntries(
        Object.entries(languageConfigs).map(([key, config]) => [
          key,
          drafts[key]?.code ?? (starterCode[key] || config.starter),
        ]),
      ),
    );
  }, [problemId, starterCode, drafts]);

  const updateVerificationState = (nextState) => {
    setVerificationState((current) => {
      const nextValue = {
        ...current,
        hiddenFailed: false,
        ...(typeof nextState === "function" ? nextState(current) : nextState),
      };
      return nextValue;
    });
  };

  const stopRun = () => {
    setResults([]);
    setRunError(null);
    clearRun();
    setIsRunning(false);
    setOutput("Run stopped.");
    updateVerificationState({ status: "idle", passed: 0, total: 0, message: "", canSubmit: false });
  };

  function clearResults() {
    setResults([]);
    setRunError(null);
    if (problemId && !contestAttemptId) {
      setOutput("Run code to see the new output.");
      setPreviewHtml("");
    }
  }

  const updateCode = (nextCode, nextInput = stdin) => {
    clearResults();
    if (runRef.current) stopRun();
    writer?.edit(language, { code: nextCode, stdin: nextInput });
    setCodeByLanguage((current) => ({ ...current, [language]: nextCode }));
    updateVerificationState({
      status: "idle",
      passed: 0,
      total: 0,
      message: "",
      canSubmit: false,
    });
  };

  const updateStdin = (value) => {
    clearResults();
    if (runRef.current) stopRun();
    writer?.edit(language, { code, stdin: value });
    setStdinByLanguage((current) => ({
      ...current,
      [language]: value,
    }));
  };

  const changeLanguage = (event) => {
    setResults([]);
    setRunError(null);
    const nextLanguage = event.target.value;
    writer?.edit(nextLanguage);
    clearRun();
    setIsRunning(false);
    setLanguage(nextLanguage);
    setPreviewHtml("");
    setOutput(`Ready to run ${languageConfigs[nextLanguage].label}.`);
    updateVerificationState({
      status: "idle",
      passed: 0,
      total: 0,
      message: "",
      canSubmit: false,
    });
  };

  useEffect(() => {
    if (!restoreRef) return;
    restoreRef.current = (name, source) => {
      const target = normalizeLanguageKey(name);
      if (!Object.hasOwn(languageConfigs, target)) return "This language is unavailable.";
      if (isRunning || isSubmitting) return "Wait for execution to finish.";
      if (!writer || saveBlocked) return "Resolve draft saving before loading code.";
      if (!window.confirm("Replace your " + languageConfigs[target].label +
          " draft with this submission? The change will autosave.")) return "";
      setLanguage(target);
      setCodeByLanguage(current => ({ ...current, [target]: source }));
      writer.edit(target, { code: source, stdin: stdinByLanguage[target] || "" });
      setPreviewHtml("");
      setResults([]);
      setRunError(null);
      setOutput("Submission loaded. Run code to verify it again.");
      updateVerificationState({ status: "idle", canSubmit: false, passed: 0, total: 0, message: "" });
      return "Loaded in editor.";
    };
    return () => { restoreRef.current = null; };
  }, [restoreRef, writer, saveBlocked, isRunning, isSubmitting, stdinByLanguage]);

  const runServerCode = async (signal, input = stdin) => {
    const response = await apiFetch("/api/compile", {
      signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language, code, stdin: input }),
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.message || "Could not run this code.");
    }

    return payload;
  };

  async function runSamples(signal) {
    const rows = samples.map((_, index) => ({ index, status: "pending", label: "Waiting" }));
    const publish = () => setResults([...rows]);
    for (let i = 0; i < samples.length; i++) {
      if (signal.aborted) return;
      rows[i] = { index: i, status: "running", label: "Running" };
      publish();
      let stop = false;
      try {
        const response = await runServerCode(signal, String(samples[i].input ?? ""));
        if (signal.aborted) return;
        rows[i] = { index: i, ...sampleResult(samples[i], response) };
        stop = response.errorType === "compile-time";
      } catch (error) {
        if (signal.aborted) return;
        rows[i] = { index: i, status: "error", label: "Run unavailable", diagnostic: error.message };
        stop = true;
      }
      if (stop) {
        for (let j = i + 1; j < rows.length; j++) {
          rows[j] = { index: j, status: "skipped", label: "Skipped" };
        }
      }
      publish();
      if (stop) return;
    }
  }

  const runPreview = () => {
    const nextPreview = language === "css" ? getCssPreview(code) : code;
    setPreviewHtml(previewDocument(nextPreview));
    return "Preview updated.";
  };

  const runVerification = async (signal) => {
    const totalCases =
      typeof hiddenTestCaseCount === "number"
        ? hiddenTestCaseCount
        : Array.isArray(hiddenTestCases)
          ? hiddenTestCases.length
          : 0;

    if (!problemId || totalCases === 0 || !serverLanguages.has(language)) {
      updateVerificationState({
        status: "idle",
        passed: 0,
        total: 0,
        message: "",
        canSubmit: false,
      });
      return;
    }

    updateVerificationState({
      status: "running",
      passed: 0,
      total: totalCases,
      currentTest: 0,
      message: "Verifying against hidden test cases...",
      canSubmit: false,
    });

    try {
      const response = await apiFetch(
        assessment ? assessment.path + '/verify-solution' :
        `/api/${questionSource === "practice" ? "practice-question-data" : "problems"}/${encodeURIComponent(problemId)}/verify-solution`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          ...(assessment && { timeoutMs: 120000 }),
          body: JSON.stringify({ language, code, progressive: !assessment, index: assessment?.index }),
        },
      );

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.message || "Could not verify this solution.");
      }

      const finalResult = assessment ? await response.json() : await readProgressiveVerification(response, signal, (event) =>
        !signal.aborted && updateVerificationProgress(event, updateVerificationState),
      );

      if (signal.aborted) return;
      if (finalResult.error) throw new Error(finalResult.error);
      const passed = Number(finalResult.passedCount || 0);
      const total = Number(finalResult.totalCount || 0);
      const allPassed = Boolean(
        total > 0 && finalResult.allPassed && passed === total,
      );
      const nextMessage = verificationMessage(passed, total, allPassed);

      updateVerificationState({
        status: allPassed ? "passed" : "failed",
        hiddenFailed: !allPassed && total > 0 && passed < total,
        passed,
        total,
        currentTest: 0,
        message: nextMessage,
        canSubmit: allPassed,
      });
    } catch (error) {
      if (signal.aborted) return;
      updateVerificationState({
        status: "failed",
        total: totalCases,
        currentTest: 0,
        message: "Verification interrupted. " + (error?.message || "Please try again later."),
        canSubmit: false,
      });
    }
  };

  const submitSolution = async () => {
    if (!problemId) {
      updateVerificationState({
        status: "failed",
        message: "Problem context is missing. Cannot submit.",
      });
      return;
    }

    if (isRunning || isSubmitting) return;
    if (!verificationState.canSubmit) {
      updateVerificationState({
        status: "failed",
        message: "You must pass verification before submitting.",
      });
      return;
    }

    setIsSubmitting(true);
    assessment?.busy(true);
    updateVerificationState({
      status: "running",
      message: "Submitting...",
      canSubmit: false,
    });

    try {
      const response = await apiFetch(
        assessment ? assessment.path + "/submit-solution" :
        `/api/${questionSource === "practice" ? "practice-question-data" : "problems"}/${encodeURIComponent(problemId)}/submit-solution`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            language,
            code,
            contestAttemptId,
            index: assessment?.index,
          }),
        },
      );
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (payload.submission?.status === "Failed") {
          updateVerificationState({ passed: payload.passedCount, total: payload.totalCount });
          if (!contestAttemptId) onSolutionSubmitted?.();
        }
        throw new Error(payload.message || "Could not submit this solution.");
      }

      updateVerificationState({
        status: "passed",
        message: "✅ Solution submitted and accepted.",
      });
      setResults([]);
      setRunError(null);
      setOutput(payload.message || "Solution accepted.");
      await onSolutionSubmitted?.();
    } catch (error) {
      updateVerificationState({
        status: "failed",
        message: error?.message || "Solution submission failed.",
      });
    } finally {
      setIsSubmitting(false);
      assessment?.busy(false);
    }
  };

  const runCode = async (samplesOnly = false) => {
    if (isSubmitting || runRef.current) return;
    updateVerificationState({ status: "idle", passed: 0, total: 0, message: "", canSubmit: false });
    const controller = new AbortController();
    runRef.current = controller;
    const { signal } = controller;
    setIsRunning(true);
    setResults([]);
    setRunError(null);
    setOutput("Running...");
    setPreviewHtml("");

    try {
      if (samplesOnly === true) {
        await runSamples(signal);
        return;
      }
      if (serverLanguages.has(language)) {
        const result = await runServerCode(signal);
        if (signal.aborted) return;
        setRunError(result.errorType || null);
        const index = samples?.findIndex(sample => String(sample.input ?? "") === stdin) ?? -1;
        if (index >= 0) {
          setResults([{ index, ...sampleResult(samples[index], result) }]);
        }
        setOutput(result.output + (result.runtime ? "\n\nRuntime: " + result.runtime : ""));
        if (result.errorType === "compile-time") {
          updateVerificationState({ status: "failed", message: "Fix compilation errors before verification." });
          return;
        }
      } else {
        const nextOutput = previewLanguages.has(language) ? runPreview() : await runJavaScript(code, signal);
        if (signal.aborted) return;
        setOutput(nextOutput);
      }
      await runVerification(signal);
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
    if (isSubmitting) return;
    clearRun();
    setIsRunning(false);
    updateCode(starterCode[language] || config.starter, sampleInput ?? (config.stdin || ""));
    setStdinByLanguage((current) => ({
      ...current,
      [language]: sampleInput !== undefined ? sampleInput : config.stdin || "",
    }));
    setPreviewHtml("");
    setOutput(`Reset ${config.label} starter code.`);
  };

  if (problemId && !contestAttemptId) {
    return <WorkspaceEditor
      {...{ language, config, code, stdin, samples, results, output, previewHtml, saveStatus,
        isRunning, isSubmitting, changeLanguage, updateCode, updateStdin, resetCode,
        runCode, stopRun, submitSolution, editorTheme, extensions }}
      onOpenHint={guidance ? onOpenHint : undefined}
      languages={assessment ? Object.fromEntries([...serverLanguages].map(key => [key, languageConfigs[key]])) : languageConfigs} verification={verificationState}
      supported={serverLanguages.has(language)} testCount={hiddenTestCaseCount}
    />;
  }

  return (
    <main className={`quiz-shell compiler-shell ${theme}-theme`}>
      <header className="user-bar" aria-label="Compiler navigation">
        <span>Code Compiler</span>
        <div className="user-actions">
          <Link className="secondary-action" to={pageRoutes.quiz}>
            Quiz
          </Link>
          <button
            className="secondary-action"
            onClick={onToggleTheme}
            type="button"
          >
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
            {saveStatus}
          </div>
          <div className="compiler-actions">
            <label className="compiler-select">
              Language
              <select disabled={isSubmitting} onChange={changeLanguage} value={language}>
                {Object.entries(languageConfigs).map(([key, item]) => (
                  <option key={key} value={key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="secondary-action"
              onClick={resetCode}
              type="button"
            >
              Reset
            </button>
            <button
              className="primary-action"
              disabled={isRunning || isSubmitting}
              onClick={() => runCode()}
              type="button"
            >
              {isRunning ? "Running..." : "Run Code"}
            </button>
            <button
              className="primary-action"
              disabled={
                !verificationState.canSubmit || isRunning || isSubmitting || !problemId
              }
              onClick={submitSolution}
              type="button"
            >
              {isSubmitting ? "Submitting..." : "Submit Solution"}
            </button>
          </div>
        </div>

        {config.showInput && (
          <label className="compiler-input">
            Input
            <textarea
              onChange={event => updateStdin(event.target.value)}
              placeholder="Program input / stdin"
              rows={3}
              value={stdin}
            />
          </label>
        )}

        {(verificationState.total > 0 ||
          verificationState.status !== "idle") && (
          <div
            className="compiler-verification-card"
            style={{
              background:
                verificationState.status === "passed"
                  ? "#ecfdf3"
                  : verificationState.status === "running"
                    ? "#eff6ff"
                    : "#fef2f2",
              border: "1px solid #cbd5e1",
              borderRadius: "10px",
              padding: "12px 14px",
              display: "grid",
              gap: "6px",
            }}
          >
            <strong
              style={{
                color:
                  verificationState.status === "passed"
                    ? "#166534"
                    : verificationState.status === "running"
                      ? "#1d4ed8"
                      : "#991b1b",
              }}
            >
              {verificationState.message || "Verification status"}
            </strong>
            <span style={{ color: "#334155", fontSize: "0.95rem" }}>
              {verificationState.total > 0
                ? `Passed: ${verificationState.passed} / ${verificationState.total} test cases`
                : "Verification pending."}
            </span>
            {verificationState.status === "running" &&
              verificationState.currentTest > 0 && (
                <span style={{ color: "#334155", fontSize: "0.95rem" }}>
                  Testing: {verificationState.currentTest} /{" "}
                  {verificationState.total}
                </span>
              )}
          </div>
        )}

        <div className="compiler-grid">
          <div className="compiler-card">
            <div className="compiler-card-header">
              <strong>Editor</strong>
              <span>{config.label}</span>
            </div>
            <CodeMirror
              readOnly={isSubmitting}
              basicSetup={{ lineNumbers: true, foldGutter: true }}
              className="compiler-editor"
              extensions={extensions}
              height="420px"
              onChange={value => updateCode(value)}
              theme={editorTheme}
              value={code}
            />
          </div>

          <div className="compiler-card output-card">
            <div className="compiler-card-header">
              <strong>
                {previewLanguages.has(language) ? "Preview" : "Output"}
              </strong>
              <span>
                {previewLanguages.has(language) ? "HTML/CSS only" : "Console"}
              </span>
            </div>
            {previewHtml ? (
              <iframe
                className="compiler-preview"
                sandbox="" referrerPolicy="no-referrer"
                srcDoc={previewHtml}
                title="Code output preview"
              />
            ) : (
              <pre className="compiler-output">{output}</pre>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

export default CodeCompiler;
