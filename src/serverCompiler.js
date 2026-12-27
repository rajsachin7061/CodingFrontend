import { apiFetch } from "./api";

export async function executeCode(language, code, stdin, signal) {
  const response = await apiFetch("/api/compile", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language, code, stdin }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.message || "Could not run this code.");
  }
  if (typeof result?.output !== "string" || typeof result.stdout !== "string" ||
      !Number.isInteger(result.code)) {
    throw new Error("The compiler returned an invalid response. Please try again.");
  }
  return result;
}

export function formatOutput({ output, runtime, errorType }) {
  const label = {
    timeout: "Time limit exceeded",
    "output-limit": "Output limit exceeded",
    "compile-time": "Compilation error",
    "run-time": "Runtime error",
  }[errorType];
  return [label, output, runtime && "Runtime: " + runtime].filter(Boolean).join("\n\n");
}
