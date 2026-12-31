import assert from "node:assert/strict";
import { test } from "node:test";
import { delivery, dictationResult, focusedAgent, supports } from "../mods/souffle/logic.js";

const claude = { address: "t7", app: "claude-code", status: "idle", space_name: "api", pane_name: null, program: { name: "Claude Code" } };
const target = { address: "t7", app: "claude-code", name: "api · Claude Code" };

test("a finished dictation gives its text", () => {
  assert.deepEqual(dictationResult({ code: 0, stdout: "Fix the login.\n" }), { kind: "text", text: "Fix the login." });
});

test("an empty dictation is never sent", () => {
  assert.equal(dictationResult({ code: 0, stdout: " \n" }).kind, "failed");
});

test("a cancelled dictation is not a failure", () => {
  assert.deepEqual(dictationResult({ code: 7, stdout: "" }), { kind: "cancelled" });
});

test("each refusal has its own sentence, and an unknown code still has one", () => {
  const reasons = [1, 3, 4, 5, 6, 8, 9].map((code) => dictationResult({ code, stdout: "" }).reason);
  assert.equal(new Set(reasons).size, reasons.length);
  assert.ok(dictationResult({ code: 42, stdout: "" }).reason);
});

test("only releases with the dictate commands are called", () => {
  assert.equal(supports("0.23.1"), false);
  assert.equal(supports("0.24.0\n"), true);
  assert.equal(supports("1.0.0"), true);
  assert.equal(supports("0.0.0"), false);
  assert.equal(supports("unknown"), false);
});

test("a shell is never a target", () => {
  assert.equal(focusedAgent({ terminal: "t9" }, [claude]), null);
  assert.equal(focusedAgent(null, [claude]), null);
  assert.deepEqual(focusedAgent({ terminal: "t7" }, [claude]), target);
});

test("text is held when the agent left, changed or waits for an answer", () => {
  assert.equal(delivery(target, [claude]).ok, true);
  assert.equal(delivery(target, []).ok, false);
  assert.equal(delivery(target, [{ ...claude, app: "codex" }]).ok, false);
  assert.equal(delivery(target, [{ ...claude, status: "blocked" }]).ok, false);
});
