import test from "node:test";
import assert from "node:assert/strict";
import { sampleResult, verificationMessage } from "./src/testCases.js";

const check = (output, stdout, extra) =>
  sampleResult({ output }, { stdout, output: "compiler diagnostics", code: 0, ...extra });

test("sample results compare stdout with judge whitespace rules, including empty and zero outputs", () => {
  assert.equal(check("a\nb", " \r\na\r\nb  ").status, "passed");
  assert.equal(check("", "").status, "passed");
  assert.equal(check(0, "0\n").status, "passed");
  assert.equal(check("a b", "a  b").line, 1);
  assert.equal(check("a\nb", "a").line, 2);
  assert.equal(check("a", "a\nb").line, 2);
  assert.equal(check("a", "").line, 1);
});

test("matching output alone cannot hide a failed run or malformed response", () => {
  for (const errorType of ["timeout", "output-limit", "compile-time", "run-time"]) {
    const result = check("x", "x", { errorType });
    assert.equal(result.status, "error");
    assert.equal(result.diagnostic, "compiler diagnostics");
  }
  assert.equal(check("x", "x", { code: 1 }).status, "error");
  assert.equal(check("x", "x", { signal: "SIGKILL" }).status, "error");
  assert.equal(check("", undefined).status, "error");
});

test("hidden test summary distinguishes first failure, final failure and missing tests", () => {
  assert.match(verificationMessage(0, 4, false), /1 of 4 failed. 3 skipped/);
  assert.match(verificationMessage(3, 4, false), /4 of 4 failed/);
  assert.doesNotMatch(verificationMessage(3, 4, false), /skipped/);
  assert.match(verificationMessage(0, 0, false), /No hidden tests/);
  assert.match(verificationMessage(4, 4, true), /can submit/);
});
