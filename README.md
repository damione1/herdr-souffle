# Soufflé for Herdr

![The Soufflé bar at the bottom of a Herdr window, speaking to one agent while another tab is open](preview.png)

**Local dictation for your agents. With [Soufflé](https://usesouffle.app), on your Mac, with no API key and no account.**

Click an agent, press a key and speak. The text goes to that agent, even if you switch to another tab while you talk.

Soufflé is a free and open source dictation app for the Mac. It does the listening and the transcription, on your Mac. Your dictionary, snippets and rewriting styles apply as usual, and Herdr does not need access to the microphone.

## Requirements

- Herdr for macOS, on Apple Silicon
- Soufflé 0.24.0 or later: `brew install --cask damione1/tap/souffle`
- In Soufflé, Settings, System, Command line: turn on "Let other programs start a dictation". It is off by default.

## Install

Ask an agent in Herdr to add this mod from its GitHub address. It checks that Soufflé is installed, open and allowed to take dictations, copies the mod, then asks which shortcuts you want. The steps for the agent are in `RECIPE.md`, "Installing it for someone".

Or do it by hand:

1. Copy `mods/souffle` to `~/.config/herdr-app/mods/souffle`.
2. Merge `keys.json` into `~/.config/herdr-app/keys.json`, with the keys you prefer. To change one later, edit the same file: it applies at once.

Keep one copy of the bar in a layout. A key reaches every copy that is shown.

## Use

| Key | What it does |
| --- | --- |
| `Cmd+Alt+S` | Dictate to the agent you are in. Press it again to stop and send. |
| `Cmd+Alt+1` to `4` | Dictate to the conversation tied to that number, from anywhere in Herdr. Press it again to stop and send. |
| `Cmd+Alt+Shift+S` | Cancel. Nothing is sent. |

Wait for the red dot before you speak. The same key pressed before the dot calls the start off.

To tie a number, go to the agent, click the number at the right of the bar, then "Use". The same place frees it. The number stays with that terminal: it survives a restart of the agent there, and ends when the terminal is closed.

Your Soufflé shortcut also stops the dictation.

## Good to know

- The message is submitted with Enter as soon as it is ready. You do not review it first.
- It only talks to agents. A shell would run your words as a command.
- If the agent has quit, changed or is waiting for an answer, the text is held in the bar and you decide. It is never sent again on its own.
- Only the key that started a dictation ends it. The key of another conversation does nothing meanwhile.
- After a cancel, the words stay in Soufflé's history.
- After nine minutes the dictation stops by itself and the text waits for your decision.
- Held texts live in memory. If you close the window, look for them in Soufflé's history.

## What it runs

The mod reads Soufflé's version, then runs `souffle dictate start` and `stop`, and `hc get`, `send` and `label`. It makes no network request. Live words pass through a named pipe and never touch the disk. The only thing it stores is the number and the kind of agent, as two labels on the terminal.

## Development

```bash
npm test
herdr-app check mods/souffle
```

The tests use a fake Soufflé and a fake `hc` from `test/fakes`. They never open a microphone.

Do not save a file of the installed mod during a dictation: Herdr reloads the bar, which then forgets the dictation. Stop it with your Soufflé shortcut.

## License

[MIT](LICENSE). Soufflé is a separate app with its own license.
