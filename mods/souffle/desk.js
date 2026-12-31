import { dictationResult, onPress, readMessage, refusal, sendFailure } from "./logic.js";

// Below the ten minutes of exec, to leave Soufflé the time to write.
const LIMIT = 540_000;
const LIMIT_REACHED = "Nine minutes is the limit. Read the end of the text, then send it or not.";
const TOO_LONG = "The dictation lasted too long. The words are in Soufflé's history.";
const NOT_STOPPED = "Soufflé did not stop. Try again, or cancel: the words stay in its history.";

/** One dictation at a time, and the texts on their way. `programs` is souffle.js, or a stand-in for the tests. */
export class Desk {
  /** The dictation in progress: { key, target, state, words, notice, ended }. */
  current = null;
  /** Deliveries herdr-core has not confirmed yet: { target, text }. */
  sending = [];
  /** Texts that wait for a decision: { target, text, reason }. */
  held = [];
  /** Why the last dictation gave no text. */
  problem = null;

  constructor(programs, { limit = LIMIT, notice = 4_000 } = {}) {
    this.programs = programs;
    this.limit = limit;
    this.notice = notice;
  }

  /** `choice` is { target }, or { reason } when this key has nobody to talk to. */
  async press(key, choice, cx) {
    const action = onPress(this.current, key);
    if (action === "start") await this.start(key, choice, cx);
    if (action === "stop") await this.stop(cx);
    if (action === "cancel") await this.cancel(cx);
    if (action === "refuse") this.remind(cx);
  }

  async start(key, { target, reason }, cx) {
    this.problem = target ? null : reason;
    if (!target) return cx.notify();
    const d = { key, target, state: "starting", words: "", notice: null, ended: false };
    this.current = d;
    cx.notify();
    let outcome;
    try {
      outcome = await this.dictate(d, cx);
    } catch (error) {
      outcome = { reason: error.message };
    }
    this.current = null;
    if (d.ended || outcome.cancelled) return cx.notify();
    if (outcome.reason) this.problem = outcome.reason;
    else if (d.overdue) this.held.push({ target, text: outcome.text, reason: LIMIT_REACHED });
    else return this.deliver(target, outcome.text, cx);
    cx.notify();
  }

  async dictate(d, cx) {
    const refused = refusal(d.target, await this.programs.look(d.target.address));
    if (refused) return { reason: refused };
    d.souffle = await this.programs.findSouffle();
    if (d.ended) return { cancelled: true };
    const live = await this.programs.listen(d.souffle);
    this.follow(d, live, cx);
    const limit = cx.timer.after(this.limit, (cx) => this.expire(d, cx));
    try {
      return dictationResult(await live.result);
    } catch {
      if (d.pid) await this.programs.end(d.pid);
      return { reason: TOO_LONG };
    } finally {
      limit.cancel();
    }
  }

  /** What Soufflé says while it listens. The result does not depend on it. */
  async follow(d, live, cx) {
    for (let line = await live.next(); line !== null && this.current === d; line = await live.next()) {
      const { pid, state, words } = readMessage(line);
      if (pid) {
        d.pid = pid;
        if (d.ended) await this.programs.end(pid);
      }
      if (state === "recording") d.state = "recording";
      if (state === "finalizing") {
        d.state = "finishing";
        d.finalizing = true;
      }
      const shown = d.words;
      d.words = words ?? shown;
      if (state || d.words !== shown) cx.notify();
    }
  }

  async stop(cx) {
    const d = this.current;
    if (d?.state !== "recording") return;
    d.state = "finishing";
    d.notice = null;
    cx.notify();
    const stopped = await this.programs.stop(d.souffle);
    if (stopped || d.finalizing || d.ended || this.current !== d) return;
    d.state = "recording";
    d.notice = NOT_STOPPED;
    cx.notify();
  }

  async cancel(cx) {
    const d = this.current;
    if (!d) this.problem = null;
    else if (!d.ended) {
      d.ended = true;
      d.state = "finishing";
      if (d.pid) await this.programs.end(d.pid);
    }
    cx.notify();
  }

  async expire(d, cx) {
    if (this.current !== d) return;
    d.overdue = true;
    if (d.state === "starting") await this.cancel(cx);
    else await this.stop(cx);
  }

  remind(cx) {
    const d = this.current;
    const notice = "Finish this one first";
    d.notice = notice;
    cx.notify();
    cx.timer.after(this.notice, (cx) => {
      if (d.notice !== notice) return;
      d.notice = null;
      cx.notify();
    });
  }

  /** Sends once. Whatever is not confirmed is held, and only the person sends it again. */
  async deliver(target, text, cx) {
    const item = { target, text };
    this.sending.push(item);
    cx.notify();
    const reason = await this.send(target, text);
    this.sending.splice(this.sending.indexOf(item), 1);
    if (reason) this.held.push({ target, text, reason });
    cx.notify();
  }

  async send(target, text) {
    let seen;
    try {
      seen = await this.programs.look(target.address);
    } catch (error) {
      return error.message;
    }
    const refused = refusal(target, seen);
    if (refused) return refused;
    const code = await this.programs.send(target.address, seen.state, text).catch(() => null);
    return code === 0 ? null : sendFailure(target, code);
  }

  async resend(item, cx) {
    if (this.drop(item, cx)) await this.deliver(item.target, item.text, cx);
  }

  drop(item, cx) {
    const at = this.held.indexOf(item);
    if (at < 0) return false;
    this.held.splice(at, 1);
    cx.notify();
    return true;
  }

  /** The bar goes away: nobody could stop the microphone any more. */
  async close() {
    const d = this.current;
    if (!d) return;
    d.ended = true;
    if (d.pid) await this.programs.end(d.pid);
  }
}
