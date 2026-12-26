// Loaded as text inside a sandboxed, opaque-origin frame. Never import as a module.
self.onmessage = async ({ data: { code, limit } }) => {
  const reply = self.postMessage.bind(self);
  // Keep the output channel private and prevent spawning additional workers.
  for (const key of ["postMessage", "Worker", "SharedWorker", "BroadcastChannel"]) {
    Object.defineProperty(self, key, { value: undefined, configurable: false, writable: false });
  }

  let output = "";
  let truncated = false;
  const format = value => {
    if (typeof value === "string") return value;
    try { return JSON.stringify(value, null, 2) ?? String(value); }
    catch { return String(value); }
  };
  function print(...values) {
    if (truncated) return;
    let line = output ? "\n" : "";
    for (let i = 0; i < values.length; i++) {
      line += (i ? " " : "") + format(values[i]);
      if (output.length + line.length > limit) {
        const suffix = "\n[Output truncated]";
        output = (output + line).slice(0, limit - suffix.length) + suffix;
        truncated = true;
        return;
      }
    }
    output += line;
  }
  console.log = console.info = print;
  console.warn = (...args) => print("Warning:", ...args);
  console.error = (...args) => print("Error:", ...args);
  try {
    const result = await Function(code)();
    if (result !== undefined) print(result);
  } catch (error) {
    print("Error:", error?.message ?? String(error));
  }
  reply(output || "Code ran successfully with no output.");
};
