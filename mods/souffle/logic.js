// First Soufflé release that has `souffle dictate`. Older ones open their window instead.
export const MIN_VERSION = "0.24.0";
export const INSTALL = "brew install --cask damione1/tap/souffle";

const REASONS = {
  1: "Soufflé could not finish this dictation.",
  3: "Soufflé is not running. Open it and try again.",
  4: "This Soufflé is too old. Update it to dictate from Herdr.",
  5: "Soufflé does not let other apps start a dictation. Allow it in Settings, System.",
  6: "Soufflé is already recording, or transcribing a file.",
  8: "Nothing was heard.",
  9: "The Mac went to sleep. The text is in Soufflé's history.",
};
const CANCELLED = 7;

/** What a finished `souffle dictate start` means. */
export function dictationResult({ code, stdout }) {
  if (code === CANCELLED) return { kind: "cancelled" };
  if (code !== 0) return { kind: "failed", reason: REASONS[code] ?? REASONS[1] };
  const text = stdout.trim();
  return text ? { kind: "text", text } : { kind: "failed", reason: REASONS[8] };
}

export function supports(version) {
  const parse = (v) => /^(\d+)\.(\d+)\.(\d+)/.exec(v.trim())?.slice(1).map(Number);
  const have = parse(version);
  if (!have) return false;
  const need = parse(MIN_VERSION);
  for (let i = 0; i < 3; i++) if (have[i] !== need[i]) return have[i] > need[i];
  return true;
}

/** The agent the keyboard is in, or null: a shell would run dictated text as a command. */
export function focusedAgent(focused, agents) {
  const agent = agents.find((a) => a.address === focused?.terminal);
  return agent ? { address: agent.address, app: agent.app, name: agentName(agent) } : null;
}

export function agentName(agent) {
  return [agent.space_name, agent.pane_name || agent.program.name].filter(Boolean).join(" · ");
}

/** Whether the target still runs the agent that was chosen, and can take a message. */
export function delivery(target, agents) {
  const now = agents.find((a) => a.address === target.address);
  if (!now || now.app !== target.app) return { ok: false, reason: `${target.name} is no longer running.` };
  if (now.status === "blocked") return { ok: false, reason: `${target.name} is waiting for an answer. Reply to it first.` };
  return { ok: true };
}
