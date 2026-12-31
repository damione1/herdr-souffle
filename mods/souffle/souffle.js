import { exec, home } from "herdr";
import { APP_LABEL, INSTALL, SLOT_LABEL, supports } from "./logic.js";

const APPS = ["/Applications/Soufflé.app", `${home()}/Applications/Soufflé.app`];
// Herdr ends any exec after ten minutes.
const LONGEST = 600_000;

const sh = (script, args, options) => exec("/bin/sh", ["-c", script, "sh", ...args], options);

/** The Soufflé program to call. Throws a sentence for the person. */
export async function findSouffle() {
  let old = false;
  for (const app of APPS) {
    const r = await exec("/usr/libexec/PlistBuddy", ["-c", "Print :CFBundleShortVersionString", `${app}/Contents/Info.plist`]);
    if (r.code !== 0) continue;
    if (supports(r.stdout)) return `${app}/Contents/MacOS/souffle`;
    old = true;
  }
  throw new Error(old ? "This Soufflé is too old. Update it, then try again." : `Soufflé is not installed. Run: ${INSTALL}`);
}

const PIPE = 'dir=$(mktemp -d) && mkfifo -m 600 "$dir/messages" && printf %s "$dir/messages"';

// Descriptor 3 keeps the pipe open between two reads. The process number goes first, to end this
// dictation and no other. Only the last line, the result, reaches the output of exec.
const START = `
exec 3<>"$2"
/bin/sh -c 'echo $$ >&3; exec "$0" dictate start --json --app Herdr 3>&-' "$1" | tee "$2" | tail -n 1
rm -r "\${2%/*}"`;

const NEXT = 'IFS= read -r line < "$1" && printf %s "$line"';

/**
 * Starts a dictation. exec answers only when a program ends, so what Soufflé says meanwhile goes
 * through a named pipe, one line per read: dictated words never touch the disk.
 */
export async function listen(souffle) {
  const pipe = await sh(PIPE, []);
  if (pipe.code !== 0) throw new Error("The dictation could not start. Try again.");
  return {
    result: sh(START, [souffle, pipe.stdout], { timeout: LONGEST }).then((r) => r.stdout),
    /** The next line, or null once the dictation is over. */
    next: () => sh(NEXT, [pipe.stdout], { timeout: LONGEST }).then((r) => (r.code === 0 ? r.stdout : null), () => null),
  };
}

/** Ends the dictation in progress, whoever started it: only call it while ours records. */
export const stop = (souffle) => exec(souffle, ["dictate", "stop"]).then((r) => r.code === 0, () => false);

/** Ends our dictation and no other. Soufflé keeps its text in the history. */
export const end = (pid) => exec("/bin/kill", [String(pid)]);

/** What herdr-core says of the agent in a terminal: { app, state }, or null without an agent. */
export async function look(address) {
  const r = await exec("hc", ["get", "--json", address]);
  if (r.code === 3) return null;
  if (r.code !== 0) throw new Error("Herdr does not answer. Nothing was sent.");
  return JSON.parse(r.stdout).status;
}

// Inside an agent's terminal, hc would sign the message with the name of that agent.
const SEND = 'exec env -u HC_TERMINAL_ID hc send "$@"';

// hc holds a message for up to a minute while the person types there. The agent can quit meanwhile
// and leave a shell, which would run the text: ending hc before it types cancels the message.
const WATCHED_SEND = `
env -u HC_TERMINAL_ID hc send "$@" & send=$!
while kill -0 $send 2>/dev/null; do
  hc get --json "$1" | grep -q '"status":{' || { kill $send; exit 1; }
  sleep 0.2
done
wait $send`;

/** Pastes the text and presses Enter. Answers the exit code of hc. */
export async function send(address, state, text) {
  const options = { timeout: 90_000 };
  // hc checks these two states itself at the moment it types. It has no such check for the others.
  const r = state === "idle" || state === "working"
    ? await sh(SEND, ["--if", state, address, "--", text], options)
    : await sh(WATCHED_SEND, [address, "--", text], options);
  return r.code;
}

export async function tie(address, slot, app) {
  const r = await exec("hc", ["label", address, `${SLOT_LABEL}=${slot}`, `${APP_LABEL}=${app ?? ""}`]);
  if (r.code !== 0) throw new Error("Herdr could not keep this shortcut. Try again.");
}

export const untie = (address) => tie(address, "", "");
