// First Soufflé release that has `souffle dictate`. Older ones open their window instead.
export const MIN_VERSION = "0.24.0";
export const INSTALL = "brew install --cask damione1/tap/souffle";
export const SLOTS = [1, 2, 3, 4];
/** Labels on the terminal, so a shortcut follows it and ends with it. */
export const SLOT_LABEL = "souffle.slot";
export const APP_LABEL = "souffle.app";

const SETTING = 'Settings, System, Command line, "Let other programs start a dictation"';
const REASONS = {
  not_running: "Soufflé is not open. Open it, then try again.",
  too_old: "This Soufflé is too old. Update it, then try again.",
  not_allowed: `Soufflé needs your permission. Turn it on in Soufflé: ${SETTING}.`,
  nothing_heard: "Nothing was heard. Try again.",
  interrupted: "The Mac went to sleep. The words are in Soufflé's history.",
};
const NO_ANSWER = "The dictation ended without a text. Look in Soufflé's history.";

export function supports(version) {
  const parse = (v) => /^(\d+)\.(\d+)\.(\d+)/.exec(v.trim())?.slice(1).map(Number);
  const have = parse(version);
  if (!have) return false;
  const need = parse(MIN_VERSION);
  for (let i = 0; i < 3; i++) if (have[i] !== need[i]) return have[i] > need[i];
  return true;
}

/** One line of the live messages: the number of the process first, then what Soufflé says. */
export function readMessage(line) {
  const message = parse(line);
  if (Number.isInteger(message)) return { pid: message };
  if (message?.method === "dictation.state") return { state: message.params.state };
  if (message?.method === "dictation.partial") return { words: lastWords(message.params) };
  return {};
}

const SHOWN = 80;

/** The end of what was heard, short enough for the bar. */
export function lastWords({ confirmed, provisional }) {
  const heard = `${confirmed} ${provisional}`.replace(/\s+/g, " ").trim();
  if (heard.length <= SHOWN) return heard;
  return `…${heard.slice(-SHOWN).replace(/^\S*\s/, "")}`;
}

/** What the last line of `souffle dictate start --json` means. */
export function dictationResult(line) {
  const { result, error } = parse(line) ?? {};
  if (result) {
    const text = result.text.trim();
    return text ? { text } : { reason: REASONS.nothing_heard };
  }
  const code = error?.data?.code;
  if (code === "cancelled") return { cancelled: true };
  // For the rest, Soufflé says it better: which model is missing, what it is busy with.
  return { reason: REASONS[code] ?? error?.message ?? NO_ANSWER };
}

function parse(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

/** What a key does, given the dictation in progress and the key that started it. */
export function onPress(current, key) {
  if (!current) return "start";
  if (current.key !== key) return "refuse";
  if (current.state === "recording") return "stop";
  // Soufflé does not listen yet: there is nothing to send.
  return current.state === "starting" ? "cancel" : "wait";
}

export function agentName(agent, agents) {
  const base = (a) => {
    const tab = a.tab_name === String(a.tab_index) ? null : a.tab_name;
    return [a.space_name, a.pane_name || tab || a.program.name].filter(Boolean).join(" · ");
  };
  const name = base(agent);
  const twins = agents.filter((a) => a.address !== agent.address && base(a) === name);
  if (!twins.length) return name;
  return twins.some((a) => a.tab === agent.tab) ? `${name} (${agent.address})` : `${name} (tab ${agent.tab_index})`;
}

// An agent may report a status without its name.
const sameApp = (a, b) => (a || null) === (b || null);

function target(agent, agents) {
  return { address: agent.address, app: agent.app, name: agentName(agent, agents) };
}

/** The agent the keyboard is in, or null: a shell would run dictated text as a command. */
export function focusedAgent(focused, agents) {
  const agent = agents.find((a) => a.address === focused?.terminal);
  return agent ? target(agent, agents) : null;
}

/** The terminals tied to a shortcut. */
export const tiedTo = (slot, terminals) => terminals.filter((t) => t.state === "live" && t.labels?.[SLOT_LABEL] === String(slot));

/** The conversation tied to a shortcut: { target }, { reason } when it cannot be used, or null when it is free. */
export function slotAgent(slot, terminals, agents) {
  const tied = tiedTo(slot, terminals);
  if (!tied.length) return null;
  if (tied.length > 1) return { reason: `Shortcut ${slot} is tied to two conversations. Choose one again.` };
  const agent = agents.find((a) => a.address === tied[0].address);
  if (!agent) return { reason: `The agent of shortcut ${slot} has quit. Start it again there, or choose another one.` };
  const found = target(agent, agents);
  if (!sameApp(agent.app, tied[0].labels[APP_LABEL])) {
    return { reason: `Another agent now runs in ${found.name}. Choose the conversation of shortcut ${slot} again.` };
  }
  return { target: found };
}

/** Why the target cannot take a message now, or null. `seen` is what herdr-core says of its terminal. */
export function refusal(target, seen) {
  if (!seen || !sameApp(seen.app, target.app)) return `${target.name} has quit. Nothing was sent.`;
  if (seen.state === "blocked") return `${target.name} waits for an answer. Reply to it first.`;
  return null;
}

/** What an `hc send` that failed means. Only these codes say that nothing was typed. */
export function sendFailure(target, code) {
  if (code === 9) return refusal(target, { app: target.app, state: "blocked" });
  if (code === 3 || code === 11) return refusal(target, null);
  if (code === 126 || code === 127) return "The hc command of Herdr was not found. Nothing was sent.";
  if (code === 10) return `${target.name} changed at the last moment. Nothing was sent.`;
  return `${target.name} may have the text already. Look before you send it again.`;
}
