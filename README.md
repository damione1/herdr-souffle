# Soufflé for Herdr

**Dictate to the agent you choose. On your Mac, with no API key and no account.**

Click an agent, press a key and speak. The text goes to that agent, even if you switch to another tab while you talk.

[Soufflé](https://usesouffle.app) does the listening and the transcription. Your dictionary, snippets and rewriting styles apply as usual, and Herdr does not need access to the microphone.

## Requirements

- Herdr for macOS, on Apple Silicon
- Soufflé 0.24.0 or later: `brew install --cask damione1/tap/souffle`
- In Soufflé, Settings, System: allow other apps to start a dictation. It is off by default.

## Install

Ask an agent in Herdr to add this mod from its GitHub address, or do it by hand:

1. Copy `mods/souffle` to `~/.config/herdr-app/mods/souffle`.
2. Merge `keys.json` into `~/.config/herdr-app/keys.json`.

## Use

| Key | What it does |
| --- | --- |
| `Cmd+Alt+D` | Dictate to the agent you are in. Press it again to stop and send. |
| `Cmd+Alt+Shift+D` | Cancel. Nothing is sent. |

Your Soufflé shortcut also stops the dictation.

## Good to know

- The message is submitted with Enter as soon as it is ready. You do not review it first.
- It only talks to agents. A shell would run your words as a command.
- If the agent has quit or is waiting for an answer, the text is held and you decide.
- A dictation can last ten minutes. After that, look for the text in Soufflé's history.

## What it runs

The mod reads Soufflé's version, then runs `souffle --dictate`, `--dictate-stop` or `--dictate-cancel`, and `hc send`. It makes no network request and stores nothing.

## Development

```bash
npm test
herdr-app check mods/souffle
```
