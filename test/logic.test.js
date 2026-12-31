import assert from "node:assert/strict";
import { test } from "node:test";
import { agentName, dictationResult, focusedAgent, lastWords, onPress, readMessage, sendFailure, slotAgent, supports } from "../mods/souffle/logic.js";

const claude = { address: "t7", app: "claude-code", status: "idle", space_name: "api", tab: "b1", tab_index: 1, tab_name: "1", pane_name: null, program: { name: "Claude Code" } };
const target = { address: "t7", app: "claude-code", name: "api · Claude Code" };
const tied = { address: "t7", state: "live", labels: { "souffle.slot": "2", "souffle.app": "claude-code" } };

test("the last line gives the text, and an empty one is never sent", () => {
  assert.deepEqual(dictationResult('{"id":1,"result":{"text":" Fix the login.\\n"}}\n'), { text: "Fix the login." });
  assert.ok(dictationResult('{"id":1,"result":{"text":" "}}').reason);
});

test("a dictation that ends without a result still has a sentence", () => {
  for (const line of ["", "oops", '{"method":"dictation.state","params":{"state":"recording"}}', '{"id":1,"error":{}}']) {
    assert.ok(dictationResult(line).reason);
  }
});

test("live messages give the process, the state and the last words", () => {
  assert.deepEqual(readMessage("412"), { pid: 412 });
  assert.deepEqual(readMessage('{"method":"dictation.state","params":{"state":"recording"}}'), { state: "recording" });
  assert.deepEqual(readMessage('{"method":"dictation.partial","params":{"confirmed":"Fix","provisional":"the"}}'), { words: "Fix the" });
  assert.deepEqual(readMessage("oops"), {});
});

test("long speech shows its end, from a whole word", () => {
  const words = lastWords({ confirmed: "one ".repeat(100), provisional: "last" });
  assert.match(words, /^…one .*one last$/);
  assert.ok(words.length <= 81);
});

test("only releases with the dictate commands are called", () => {
  assert.deepEqual(["0.23.1", "0.24.0\n", "1.0.0", "0.0.0", "unknown"].map(supports), [false, true, true, false, false]);
});

test("only the key that started a dictation ends it", () => {
  assert.equal(onPress(null, 1), "start");
  assert.equal(onPress({ key: 1, state: "recording" }, 1), "stop");
  assert.equal(onPress({ key: 1, state: "starting" }, 1), "cancel");
  assert.equal(onPress({ key: 1, state: "finishing" }, 1), "wait");
  for (const state of ["starting", "recording", "finishing"]) assert.equal(onPress({ key: 1, state }, 2), "refuse");
});

test("a shell is never a target", () => {
  assert.equal(focusedAgent({ terminal: "t9" }, [claude]), null);
  assert.equal(focusedAgent(null, [claude]), null);
  assert.deepEqual(focusedAgent({ terminal: "t7" }, [claude]), target);
});

test("two agents never share a name", () => {
  const sameTab = { ...claude, address: "t8" };
  const otherTab = { ...claude, address: "t9", tab: "b2", tab_index: 2, tab_name: "2" };
  assert.equal(agentName(claude, [claude, sameTab]), "api · Claude Code (t7)");
  assert.equal(agentName(claude, [claude, otherTab]), "api · Claude Code (tab 1)");
  assert.equal(agentName({ ...claude, tab_name: "login" }, [claude]), "api · login");
});

test("a shortcut finds its conversation, or says why not", () => {
  assert.equal(slotAgent(1, [tied], [claude]), null);
  assert.deepEqual(slotAgent(2, [tied], [claude]), { target });
  assert.ok(slotAgent(2, [tied], []).reason);
  assert.ok(slotAgent(2, [tied], [{ ...claude, app: "codex" }]).reason);
  assert.ok(slotAgent(2, [tied, { ...tied, address: "t8" }], [claude]).reason);
  assert.equal(slotAgent(2, [{ ...tied, state: "finished" }], [claude]), null);
});

test("only a certain refusal says that nothing was sent", () => {
  for (const code of [3, 10, 11, 126, 127]) assert.match(sendFailure(target, code), /Nothing was sent/);
  for (const code of [1, 124, null]) assert.match(sendFailure(target, code), /Look before/);
});
