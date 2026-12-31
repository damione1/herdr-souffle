import { exec, home } from "herdr";
import { INSTALL, supports } from "./logic.js";

const APPS = ["/Applications/Soufflé.app", `${home()}/Applications/Soufflé.app`];
// Herdr caps exec at ten minutes.
const LONGEST_DICTATION = 600_000;

/** The Soufflé program to call. Throws a sentence for the person. */
export async function findSouffle() {
  let old = false;
  for (const app of APPS) {
    const r = await exec("/usr/libexec/PlistBuddy", ["-c", "Print :CFBundleShortVersionString", `${app}/Contents/Info.plist`]);
    if (r.code !== 0) continue;
    if (supports(r.stdout)) return `${app}/Contents/MacOS/souffle`;
    old = true;
  }
  throw new Error(old ? "This Soufflé is too old. Update it to dictate from Herdr." : `Soufflé is not installed. Run: ${INSTALL}`);
}

export const dictate = (souffle) => exec(souffle, ["dictate", "start"], { timeout: LONGEST_DICTATION });
export const stop = (souffle) => exec(souffle, ["dictate", "stop"]);
export const cancel = (souffle) => exec(souffle, ["dictate", "cancel"]);

/** hc waits up to a minute for a draft the person is typing. */
export const send = (address, text) => exec("hc", ["send", address, "--", text], { timeout: 90_000 });
