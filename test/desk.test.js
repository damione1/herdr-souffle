import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { calls, closeStage, cx, openStage, sent, set, temporaryFiles, until } from "./stage.js";
import { Desk } from "../mods/souffle/desk.js";

const programs = await import("../mods/souffle/souffle.js");
const api = { target: { address: "t7", app: "claude-code", name: "api" } };
const web = { target: { address: "t8", app: "codex", name: "web" } };
const idle = { t7: { app: "claude-code", state: "idle" }, t8: { app: "codex", state: "idle" } };
const START = "start --json --app Herdr";
const TRICKY = "--force \"quoted\" 'single' `touch x` $(touch x) $HOME \\n é « ça » 🎤\n\n- second line  end";

let desk;
const open = (scene, options) => {
  openStage({ terminals: idle, ...scene });
  desk = new Desk(programs, options);
};
const recording = () => until(() => desk.current?.state === "recording");
const quiet = () => until(() => !desk.current && !desk.sending.length);
afterEach(async () => {
  await desk.close();
  await quiet();
  closeStage();
});

test("the bar says recording only once Soufflé does, shows the words, and the text arrives unchanged", async () => {
  open({ souffle: { loading: 200, words: [["Fix", "the"], ["Fix the", "login"]], text: TRICKY } });
  desk.press("focused", api, cx);
  assert.equal(desk.current.state, "starting");
  await until(() => calls().length === 1);
  assert.equal(desk.current.state, "starting");
  await until(() => desk.current.words === "Fix the login");
  assert.equal(desk.current.state, "recording");
  desk.press("focused", web, cx);
  await until(() => sent().length === 1);
  await quiet();
  assert.deepEqual(sent(), [{ to: "t7", condition: "idle", text: [TRICKY], signed: null }]);
  assert.deepEqual(calls(), [START, "stop"]);
  assert.deepEqual(temporaryFiles(), []);
  assert.deepEqual([desk.held, desk.problem], [[], null]);
});

test("the same key before recording calls the start off, without a stop", async () => {
  open({ souffle: { loading: 60_000, text: "no" } });
  desk.press(1, api, cx);
  await until(() => desk.current.pid && calls().length === 1);
  desk.press(1, api, cx);
  await quiet();
  assert.deepEqual(calls(), [START]);
  assert.deepEqual([sent(), desk.held, desk.problem], [[], [], null]);
});

test("a start called off at once ends too", async () => {
  open({ souffle: { loading: 60_000, text: "no" } });
  desk.press(1, api, cx);
  desk.press(1, api, cx);
  await quiet();
  assert.deepEqual([sent(), desk.problem], [[], null]);
});

test("no stop is sent once Soufflé finishes on its own", async () => {
  open({ souffle: { endsItself: true, finalizing: 300, text: "Done." } });
  desk.press(1, api, cx);
  await until(() => desk.current.state === "finishing");
  desk.press(1, api, cx);
  await until(() => sent().length === 1);
  await quiet();
  desk.stop(cx);
  assert.deepEqual(calls(), [START]);
});

test("the key of another conversation changes nothing", async () => {
  open({ souffle: { text: "For api." } }, { notice: 50 });
  desk.press(1, api, cx);
  await recording();
  desk.press(2, web, cx);
  assert.equal(desk.current.target.address, "t7");
  assert.equal(desk.current.state, "recording");
  assert.ok(desk.current.notice);
  await until(() => !desk.current.notice);
  assert.deepEqual([calls(), sent()], [[START], []]);
  desk.press(1, api, cx);
  await until(() => sent().length === 1);
  assert.equal(sent()[0].to, "t7");
});

test("cancel ends our own process and asks Soufflé for nothing", async () => {
  open({ souffle: { text: "no" } });
  desk.press(1, api, cx);
  await recording();
  desk.cancel(cx);
  await quiet();
  assert.deepEqual(calls(), [START]);
  assert.deepEqual([sent(), desk.held, desk.problem], [[], [], null]);
});

test("the bar going away ends the dictation", async () => {
  open({ souffle: { text: "no" } });
  desk.press(1, api, cx);
  await recording();
  await desk.close();
  await quiet();
  assert.deepEqual(sent(), []);
});

test("a stop that fails leaves the dictation recording", async () => {
  open({ souffle: { stopFails: true, text: "Later." } });
  desk.press(1, api, cx);
  await recording();
  await desk.stop(cx);
  assert.equal(desk.current.state, "recording");
  assert.ok(desk.current.notice);
  set("souffle", { text: "Later." });
  await desk.stop(cx);
  await until(() => sent().length === 1);
});

for (const [code, words] of [
  ["failed", "The speech model is not downloaded."], ["busy", "Soufflé is transcribing an audio file."],
  ["not_running", "Open it"], ["too_old", "Update it"], ["not_allowed", "Let other programs start a dictation"],
  ["nothing_heard", "Nothing was heard"], ["interrupted", "sleep"],
]) {
  test(`${code}: says what to do and sends nothing`, async () => {
    open({ souffle: { error: [code, words] } });
    await desk.press(1, api, cx);
    assert.ok(desk.problem.includes(words), desk.problem);
    assert.deepEqual([sent(), desk.held, temporaryFiles()], [[], [], []]);
  });
}

test("a dictation cancelled in Soufflé is not a problem", async () => {
  open({ souffle: { error: ["cancelled", "Cancelled."] } });
  await desk.press(1, api, cx);
  assert.deepEqual([desk.problem, sent()], [null, []]);
});

for (const [what, version, words] of [["an old", "0.23.1", "too old"], ["no", null, "not installed"]]) {
  test(`${what} Soufflé is never called`, async () => {
    open({ version });
    await desk.press(1, api, cx);
    assert.ok(desk.problem.includes(words));
    assert.deepEqual(calls(), []);
  });
}

for (const [what, terminals] of [
  ["is a shell", { t7: null }], ["is gone", {}], ["runs another agent", { t7: { app: "codex", state: "idle" } }],
  ["is blocked", { t7: { app: "claude-code", state: "blocked" } }],
]) {
  test(`the microphone stays closed when the terminal ${what}`, async () => {
    open({ terminals });
    await desk.press(1, api, cx);
    assert.ok(desk.problem.startsWith("api "));
    assert.deepEqual(calls(), []);
  });

  test(`the text is held when the terminal ${what} at the end`, async () => {
    open({ souffle: { text: "Keep me." } });
    desk.press(1, api, cx);
    await recording();
    set("terminals", terminals);
    desk.press(1, api, cx);
    await until(() => desk.held.length === 1);
    assert.equal(desk.held[0].text, "Keep me.");
    assert.deepEqual(sent(), []);
  });
}

test("a key without a conversation starts nothing", async () => {
  open();
  await desk.press(2, { reason: "Shortcut 2 has no conversation." }, cx);
  assert.equal(desk.problem, "Shortcut 2 has no conversation.");
  assert.deepEqual(calls(), []);
});

for (const [code, words] of [[9, "waits for an answer"], [10, "Nothing was sent"], [3, "Nothing was sent"], [1, "may have the text"]]) {
  test(`hc send exit ${code}: held, and sent again only by the person`, async () => {
    open({ souffle: { endsItself: true, text: "Once." }, send: { code } });
    await desk.press(1, api, cx);
    assert.equal(sent().length, 1);
    assert.ok(desk.held[0].reason.includes(words), desk.held[0].reason);
    set("send", {});
    await desk.resend(desk.held[0], cx);
    assert.equal(sent().length, 2);
    assert.deepEqual(desk.held, []);
  });
}

test("a new dictation keeps the held text and can start while the last one is on its way", async () => {
  open({ souffle: { endsItself: true, text: "One." }, send: { code: 9 } });
  await desk.press(1, api, cx);
  set("send", { wait: 600 });
  desk.press(2, web, cx);
  await until(() => desk.sending.length === 1);
  assert.equal(desk.current, null);
  set("souffle", { text: "Three." });
  desk.press(1, api, cx);
  await recording();
  assert.deepEqual(desk.held.map((item) => item.text), ["One."]);
  desk.press(1, api, cx);
  await until(() => sent().length === 3);
  assert.deepEqual(sent().map((item) => item.to), ["t7", "t8", "t7"]);
});

test("a done agent that quits before the text is typed gets nothing", async () => {
  open({ souffle: { endsItself: true, text: "rm -r x" }, terminals: { t7: { app: "claude-code", state: "done" } }, send: { wait: 3_000 } });
  desk.press(1, api, cx);
  await until(() => desk.sending.length === 1);
  await new Promise((resolve) => setTimeout(resolve, 600));
  set("terminals", { t7: null });
  await until(() => desk.held.length === 1);
  assert.deepEqual(sent(), []);
});

test("at the limit the text is held, not sent", async () => {
  open({ souffle: { text: "Long." } }, { limit: 1_500 });
  await desk.press(1, api, cx);
  assert.equal(desk.held[0].text, "Long.");
  assert.deepEqual([calls(), sent()], [[START, "stop"], []]);
});
