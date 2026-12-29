import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, checking, focused, nextCommand, run, theme } from "herdr";
import { delivery, dictationResult, focusedAgent } from "./logic.js";
import { cancel, dictate, findSouffle, send, stop } from "./souffle.js";

const IDLE = { kind: "idle" };

export default class Souffle extends View {
  init(_props, cx) {
    // idle | starting | recording | finishing | sending | failed
    this.state = IDLE;
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "toggle") this.toggle(cx);
        if (command === "cancel") this.cancel(cx);
      }
    });
  }

  set(state, cx) {
    this.state = state;
    cx.notify();
  }

  toggle(cx) {
    if (this.state.kind === "recording") this.finish(cx);
    else if (this.state.kind === "idle" || this.state.kind === "failed") this.start(cx);
  }

  start(cx) {
    const target = focusedAgent(focused(), agents());
    if (!target) {
      this.set({ kind: "failed", reason: "Click an agent first, then dictate." }, cx);
      return;
    }
    this.set({ kind: "starting", target }, cx);
    cx.spawn(async (cx) => {
      try {
        const souffle = await findSouffle();
        this.set({ kind: "recording", target, souffle }, cx);
        const result = dictationResult(await dictate(souffle));
        if (result.kind === "text") await this.deliver(target, result.text, cx);
        else if (result.kind === "cancelled") this.set(IDLE, cx);
        else this.set({ kind: "failed", reason: result.reason }, cx);
      } catch (error) {
        this.set({ kind: "failed", reason: error.message }, cx);
      }
    });
  }

  finish(cx) {
    const { target, souffle } = this.state;
    this.set({ kind: "finishing", target, souffle }, cx);
    this.control(stop, souffle, cx);
  }

  cancel(cx) {
    const { kind, souffle } = this.state;
    if (kind === "failed") this.set(IDLE, cx);
    if (kind === "recording" || kind === "finishing") this.control(cancel, souffle, cx);
  }

  control(command, souffle, cx) {
    const before = this.state;
    cx.spawn(async (cx) => {
      const done = await command(souffle).then((r) => r.code === 0, () => false);
      // The dictation is still running: let the person try again.
      if (!done && this.state === before) this.set({ ...before, kind: "recording" }, cx);
    });
  }

  async deliver(target, text, cx) {
    const check = delivery(target, agents());
    if (!check.ok) {
      this.set({ kind: "failed", reason: check.reason, target, text }, cx);
      return;
    }
    this.set({ kind: "sending", target }, cx);
    const r = await send(target.address, text);
    // hc may have pasted before it failed, so nothing here sends twice on its own.
    if (r.code === 0) this.set(IDLE, cx);
    else this.set({ kind: "failed", reason: `Not confirmed by ${target.name}. Check it before sending again.`, target, text }, cx);
  }

  resend(cx) {
    const { target, text } = this.state;
    cx.spawn(async (cx) => {
      try {
        await this.deliver(target, text, cx);
      } catch (error) {
        this.set({ kind: "failed", reason: error.message, target, text }, cx);
      }
    });
  }

  render() {
    const t = theme();
    const s = this.state;
    const button = (id, label, color, onClick) =>
      h_flex().id(id).h(22).px(8).items_center().rounded(6).cursor_pointer().text_color(color).hover((el) => el.bg(t.hover)).on_click(onClick).child(label);
    const label = (text, color) => div().flex_1().min_w(0).truncate().text_color(color).child(text);
    const mic = (color) => svg("mods/souffle/mic.svg").size(14).text_color(color);
    const bar = h_flex().id("souffle").size_full().px(12).gap(8).items_center().bg(t.chrome).border_t(1).border_color(t.border).text_size(12);

    if (s.kind === "idle") {
      const target = focusedAgent(focused(), agents());
      if (!target) return bar.child(mic(t.dim)).child(label("Click an agent to dictate to it", t.dim));
      return bar
        .child(h_flex().id("dictate").h(24).px(8).gap(7).min_w(0).items_center().rounded(6).cursor_pointer().hover((el) => el.bg(t.hover)).on_click((_e, cx) => this.start(cx))
          .child(mic(t.accent)).child(div().min_w(0).truncate().text_color(t.foreground).child(`Dictate to ${target.name}`)));
    }
    if (s.kind === "failed") {
      return bar
        .child(mic(t.blocked))
        .child(label(s.reason, t.foreground))
        .when(Boolean(s.text), (el) => el.child(button("resend", "Send again", t.foreground, (_e, cx) => this.resend(cx))))
        .when(Boolean(s.target), (el) => el.child(button("show", "Show agent", t.muted, () => run("agent.focus", { terminal: s.target.address }))))
        .child(button("dismiss", "Dismiss", t.muted, (_e, cx) => this.set(IDLE, cx)));
    }
    if (s.kind === "recording") {
      return bar
        .child(div().size(8).rounded(4).bg(t.blocked).loop("opacity", { from: 0.4, to: 1, period: 1200 }))
        .child(label(`Speaking to ${s.target.name}`, t.foreground))
        .child(button("send", "Stop and send", t.foreground, (_e, cx) => this.finish(cx)))
        .child(button("cancel", "Cancel", t.muted, (_e, cx) => this.cancel(cx)));
    }
    const text = { starting: "Starting Soufflé…", finishing: `Writing for ${s.target.name}…`, sending: `Sending to ${s.target.name}…` }[s.kind];
    return bar.child(svg("mods/workspace-chrome/spinner.svg").size(13).text_color(t.muted).spin(900)).child(label(text, t.muted));
  }
}
