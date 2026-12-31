import { View, div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, checking, focused, nextCommand, run, terminals, theme } from "herdr";
import { Desk } from "./desk.js";
import { SLOTS, focusedAgent, slotAgent, tiedTo } from "./logic.js";
import * as souffle from "./souffle.js";

const FOCUSED = "focused";

export default class Souffle extends View {
  init(_props, cx) {
    this.desk = new Desk(souffle);
    // The shortcut being set from the bar.
    this.slot = null;
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        const slot = SLOTS.find((n) => command === `slot${n}`);
        if (command === "toggle") this.press(FOCUSED, cx);
        if (command === "cancel") cx.spawn((cx) => this.desk.cancel(cx));
        if (slot) this.press(slot, cx);
      }
    });
  }

  async close() {
    await this.desk.close();
  }

  press(key, cx) {
    this.slot = null;
    const choice = this.choice(key);
    cx.spawn((cx) => this.desk.press(key, choice, cx));
  }

  choice(key) {
    if (key !== FOCUSED) {
      return slotAgent(key, terminals(), agents()) ?? { reason: `Shortcut ${key} has no conversation. Go to an agent, then click ${key} here.` };
    }
    const target = focusedAgent(focused(), agents());
    return target ? { target } : { reason: "Click an agent first, then dictate." };
  }

  /** Ties a shortcut to one agent, or frees it without a target. */
  set(slot, target, cx) {
    const before = tiedTo(slot, terminals());
    this.slot = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        for (const terminal of before) await souffle.untie(terminal.address);
        if (target) await souffle.tie(target.address, slot, target.app);
      } catch (error) {
        this.desk.problem = error.message;
      }
      cx.notify();
    });
  }

  render() {
    const t = theme();
    const { current, held, problem, sending } = this.desk;
    const bar = h_flex().id("souffle").size_full().px(12).gap(8).items_center().bg(t.chrome).border_t(1).border_color(t.border).text_size(12);
    if (current) return this.dictation(bar, current, t);
    if (problem) return this.problem(bar, problem, t);
    if (held.length) return this.held(bar, held, t);
    if (this.slot) return this.shortcut(bar, this.slot, t);
    return this.idle(bar, sending.at(-1), t);
  }

  dictation(bar, { state, target, words, notice, ended }, t) {
    const cancel = button("cancel", "Cancel", t.muted, t, (_e, cx) => cx.spawn((cx) => this.desk.cancel(cx)));
    if (state !== "recording") {
      const text = ended ? "Cancelling…" : state === "starting" ? `Wait, Soufflé gets ready for ${target.name}…` : `Writing for ${target.name}…`;
      return bar.child(spinner(t)).child(line(text, t.muted)).when(!ended, (el) => el.child(cancel));
    }
    return bar
      .child(div().size(8).flex_none().rounded(4).bg(t.blocked).loop("opacity", { from: 0.4, to: 1, period: 1200 }))
      .child(name(`Speaking to ${target.name}`, t.foreground))
      .child(line(notice ?? words, notice ? t.blocked : t.muted))
      .child(button("stop", "Stop and send", t.foreground, t, (_e, cx) => cx.spawn((cx) => this.desk.stop(cx))))
      .child(cancel);
  }

  problem(bar, reason, t) {
    return bar.child(mic(t.blocked)).child(line(reason, t.foreground))
      .child(button("dismiss", "Dismiss", t.muted, t, (_e, cx) => cx.spawn((cx) => this.desk.cancel(cx))));
  }

  held(bar, held, t) {
    const [item] = held;
    const { target, text, reason } = item;
    return bar.child(mic(t.blocked))
      .child(name(held.length > 1 ? `${reason} (1 of ${held.length})` : reason, t.foreground))
      .child(line(text.replace(/\s+/g, " "), t.muted))
      .child(button("send", "Send", t.foreground, t, (_e, cx) => cx.spawn((cx) => this.desk.resend(item, cx))))
      .child(button("show", "Show agent", t.muted, t, () => run("agent.focus", { terminal: target.address })))
      .child(button("copy", "Copy", t.muted, t, (_e, cx) => cx.write_to_clipboard(text)))
      .child(button("discard", "Discard", t.muted, t, (_e, cx) => this.desk.drop(item, cx)));
  }

  shortcut(bar, slot, t) {
    const tied = slotAgent(slot, terminals(), agents());
    const here = focusedAgent(focused(), agents());
    const text = tied?.reason ?? (tied ? `Shortcut ${slot} talks to ${tied.target.name}` : `Shortcut ${slot} is free`);
    return bar.child(mic(tied?.reason ? t.blocked : t.muted)).child(line(text, t.foreground))
      .when(Boolean(here) && here?.address !== tied?.target?.address, (el) =>
        el.child(button("use", `Use ${here.name}`, t.accent, t, (_e, cx) => this.set(slot, here, cx))))
      .when(!here && !tied, (el) => el.child(name("Click an agent to choose it", t.muted)))
      .when(Boolean(tied), (el) => el.child(button("free", "Free it", t.muted, t, (_e, cx) => this.set(slot, null, cx))))
      .child(button("close", "Close", t.muted, t, (_e, cx) => { this.slot = null; cx.notify(); }));
  }

  idle(bar, delivery, t) {
    const here = focusedAgent(focused(), agents());
    if (delivery) bar = bar.child(spinner(t)).child(line(`Sending to ${delivery.target.name}…`, t.muted));
    else if (!here) bar = bar.child(mic(t.dim)).child(line("Click an agent to dictate to it", t.dim));
    else {
      bar = bar.child(h_flex().flex_1().min_w(0)
        .child(h_flex().id("dictate").h(24).px(8).gap(7).min_w(0).items_center().rounded(6).cursor_pointer().hover((el) => el.bg(t.hover))
          .on_click((_e, cx) => this.press(FOCUSED, cx))
          .child(mic(t.accent)).child(name(`Dictate to ${here.name}`, t.foreground))));
    }
    return bar.children(SLOTS.map((slot) => {
      const tied = slotAgent(slot, terminals(), agents());
      const tip = tied?.reason ?? (tied ? `Shortcut ${slot}: ${tied.target.name}` : `Shortcut ${slot} is free`);
      return button(`slot-${slot}`, String(slot), !tied ? t.dim : tied.reason ? t.blocked : t.foreground, t, (_e, cx) => { this.slot = slot; cx.notify(); })
        .tooltip(tip).accessibility_label(tip);
    }));
  }
}

const mic = (color) => svg("mods/souffle/mic.svg").size(14).flex_none().text_color(color);
const spinner = (t) => svg("mods/workspace-chrome/spinner.svg").size(13).flex_none().text_color(t.muted).spin(900);
const name = (text, color) => div().min_w(0).truncate().text_color(color).child(text);
const line = (text, color) => name(text, color).flex_1();
const button = (id, label, color, t, onClick) =>
  h_flex().id(id).h(22).px(8).flex_none().items_center().rounded(6).cursor_pointer().text_color(color)
    .hover((el) => el.bg(t.hover)).on_click(onClick).child(label);
