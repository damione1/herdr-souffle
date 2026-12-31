import { spawn } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

const fakes = join(import.meta.dirname, "fakes");
const stage = join(tmpdir(), `souffle-stage-${process.pid}`);

// Stands in for Herdr's module: one exec that answers when the program has ended.
globalThis.fakeHerdr = {
  home: () => join(stage, "home"),
  exec(program, args, { timeout = 30_000 } = {}) {
    // The real Soufflé would open a microphone.
    if ([program, ...args].some((arg) => arg.startsWith("/Applications/"))) return Promise.resolve({ code: 1, stdout: "", stderr: "" });
    const env = { ...process.env, STAGE: stage, TMPDIR: join(stage, "tmp"), HC_TERMINAL_ID: "t1", PATH: [fakes, dirname(process.execPath), process.env.PATH].join(delimiter) };
    return new Promise((resolve, reject) => {
      const child = spawn(program, args, { env, stdio: ["ignore", "pipe", "pipe"] });
      const limit = setTimeout(() => { child.kill(); reject(new Error("timed out")); }, timeout);
      let stdout = "";
      child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
      child.on("error", reject);
      child.on("close", (code) => { clearTimeout(limit); resolve({ code, stdout, stderr: "" }); });
    });
  },
};
registerHooks({
  resolve: (name, context, next) => (name === "herdr" ? { url: "fake:herdr", shortCircuit: true } : next(name, context)),
  load: (url, context, next) => (url === "fake:herdr"
    ? { format: "module", source: "export const { exec, home } = globalThis.fakeHerdr;", shortCircuit: true }
    : next(url, context)),
});

export function openStage({ version = "0.24.0", souffle = {}, terminals = {}, send = {} } = {}) {
  mkdirSync(join(stage, "tmp"), { recursive: true });
  if (version) {
    const app = join(stage, "home/Applications/Soufflé.app/Contents");
    mkdirSync(join(app, "MacOS"), { recursive: true });
    writeFileSync(join(app, "Info.plist"), `<plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>${version}</string></dict></plist>`);
    cpSync(join(fakes, "souffle"), join(app, "MacOS/souffle"));
    writeFileSync(join(app, "MacOS/package.json"), '{ "type": "module" }');
    chmodSync(join(app, "MacOS/souffle"), 0o755);
  }
  set("souffle", souffle);
  set("terminals", terminals);
  set("send", send);
}

export const closeStage = () => rmSync(stage, { recursive: true, force: true });
export const set = (name, value) => writeFileSync(join(stage, `${name}.json`), JSON.stringify(value));
export const temporaryFiles = () => readdirSync(join(stage, "tmp"));
/** What the fake Soufflé was asked, in order. */
export const calls = () => lines("calls").map((line) => line.replace(/^dictate /, ""));
export const sent = () => lines("sent").map((line) => JSON.parse(line));

function lines(name) {
  try {
    return readFileSync(join(stage, name), "utf8").trim().split("\n");
  } catch {
    return [];
  }
}

export const cx = {
  notify() {},
  timer: {
    after(ms, handler) {
      const timer = setTimeout(() => handler(cx), ms);
      return { cancel: () => clearTimeout(timer) };
    },
  },
};

export async function until(check) {
  for (let tries = 0; tries < 500; tries++) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`never happened: ${check}`);
}
