# Soufflé for Herdr

Local dictation for your agents, with [Soufflé](https://usesouffle.app), the free and open source dictation app for the Mac. A 34 px bar along the bottom of the window with one microphone button that names the agent you are in, and four numbers for the conversations you talk to most. Press and speak: your words are transcribed on the Mac by Soufflé and sent to that agent, even if you move to another tab meanwhile.

![Soufflé for Herdr](preview.png)

**Adding it for someone? Go to "Installing it for someone" first.** The bar does nothing without Soufflé, so check Soufflé before you copy a file.

## What you see

One row, 34 px high, 12 px side padding, 8 px gaps, 12 px text, `chrome` background, 1 px `border` line on top.

- **Agent focused:** a 14 px microphone in `accent` and "Dictate to api · Claude Code" (space name, then the pane's name, the tab's name or the program). Two equal names get their tab number or their address.
- **No agent focused:** the microphone and "Click an agent to dictate to it", both in `dim`.
- **At the right:** 1, 2, 3 and 4. `foreground` when tied, `dim` when free, `blocked` when its agent has quit. The tooltip names the conversation.
- **A number clicked:** "Shortcut 2 talks to web · Codex", then "Use api · Claude Code", "Free it" and "Close".
- **Starting:** a 13 px spinner, "Wait, Soufflé gets ready for api · Claude Code…" and "Cancel".
- **Recording:** an 8 px `blocked` dot pulsing from 0.4 to 1 opacity every 1.2 s, "Speaking to api · Claude Code", the last words heard in `muted`, then "Stop and send" and "Cancel".
- **Writing, sending:** the spinner and one line in `muted`.
- **Problem:** the microphone in `blocked`, one sentence that says what to do, and "Dismiss".
- **Text held:** the reason, the text in `muted`, then "Send", "Show agent", "Copy" and "Discard".

## How it behaves

- `souffle.toggle` and `souffle.slot1` to `slot4` start, then stop and send. `souffle.cancel` discards. All are in the command palette.
- The target is fixed when the dictation starts. Changing tabs does not change it.
- It shows recording only once Soufflé says so. Before that, the same key calls the start off. After "finalizing", it does nothing.
- One dictation at a time. The key of another conversation starts, stops and sends nothing.
- The agent is checked before the microphone opens and again before the text leaves: same terminal, same program, not blocked. Otherwise the text is held.
- A number whose agent is gone says so before the microphone opens. It never falls back to another agent.
- A new dictation never drops a held text.
- Only the dot and the spinner move.

## Built from

- One mod, `mods/souffle`, docked at the bottom, size 34: `main.js` (view), `desk.js` (one dictation and its deliveries), `logic.js` (pure rules), `souffle.js` (the programs it runs), `mic.svg`.
- From `herdr`: `agents terminals focused nextCommand checking exec home run theme`. Command: `agent.focus`. Icon: `mods/workspace-chrome/spinner.svg`.
- Programs: `/usr/libexec/PlistBuddy` for Soufflé's version, `souffle dictate start --json --app Herdr`, `souffle dictate stop`, and `hc get`, `send`, `label`.
- Labels on the tied terminal: `souffle.slot` (1 to 4) and `souffle.app`.
- `souffle dictate start --json` prints one JSON object per line: `dictation.state` (loading, recording, finalizing), `dictation.partial` (all the words so far), then the result or an error with a code: failed, not_running, too_old, not_allowed, busy, cancelled, nothing_heard, interrupted.

## Installing it for someone

You are the agent who installs it. Do not end with "it is installed" before Soufflé answers the check and the person has chosen the keys.

### 1. Check Soufflé, before you copy anything

Find the app and its version. The mod calls the program inside the app, so the `souffle` command does not have to be in the PATH.

```bash
for app in "/Applications/Soufflé.app" "$HOME/Applications/Soufflé.app"; do
  version=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$app/Contents/Info.plist" 2>/dev/null) && echo "$version $app"
done
```

- **Nothing printed:** Soufflé is not installed. Say that the mod needs it, and offer to run `brew install --cask damione1/tap/souffle`. Without Homebrew, the person downloads it from https://usesouffle.app. Install nothing without a yes.
- **Older than 0.24.0:** ask the person to update it from Soufflé itself. Go no further with that version: it would open its window instead of answering.
- **Just installed:** the person opens it and finishes its setup wizard, which asks for the microphone and downloads a speech model.

Then ask Soufflé if it is ready, with the path you found. This never opens the microphone. It would end a dictation that another program has in progress, so do not run it while the person dictates.

```bash
"/Applications/Soufflé.app/Contents/MacOS/souffle" dictate stop --json; echo "exit $?"
```

| Exit | Meaning | What to do |
| --- | --- | --- |
| 0 | Open, and the switch is on | Go on |
| 3 | Not open | Ask the person to open it |
| 4 | The Soufflé that is open is too old | Ask them to update it, then to open it again |
| 5 | The switch is off, as it is by default | Ask them to turn on "Let other programs start a dictation" in Soufflé: Settings, System, Command line |
| other | Something else | Show them the message |

Last, `souffle models list --json`, with the same path, must show a model with `"installed": true`. If none is, the person downloads one in Soufflé.

After each fix, check again. Never turn the switch on yourself, in the settings or in the files of Soufflé: it lets every program on the Mac start a dictation, so it is for the person to decide. If they prefer to do it later, go on, and end with what is still missing.

### 2. Add the mod and choose the keys

1. Copy `mods/souffle`, then compare `keys.json` with the keys the person already has.
2. Ask which keys they want, with your question tool if you have one. Offer the ones of `keys.json` first, then keys of their own, then no keys (the bar and the command palette still work):
   - dictate to the agent they are in: `Cmd+Alt+S`
   - dictate to conversations 1 to 4: `Cmd+Alt+1` to `Cmd+Alt+4`
   - cancel: `Cmd+Alt+Shift+S`
3. If a key is taken, by Herdr or by macOS, say what it does today and offer another one. Never replace it without a yes.
4. Write only the chosen keys in the `global` section of `~/.config/herdr-app/keys.json`. They work at once.
5. End with the chosen keys, where to change them, and whether Soufflé is ready. If it is not, say first what is left to do: the bar does not work until then.

Never start a dictation to test it: it opens the person's microphone.

## Watch out

- Check the version first. A Soufflé without `souffle dictate` opens its window and prints nothing.
- `exec` answers only when the program ends. For the live words, copy the output to a named pipe and read it one line per `exec`. A terminal of `hc` would write its screen, so the words, to the disk.
- `exec` lasts ten minutes at most. Stop the dictation before, and hold the text.
- `souffle dictate stop` ends the dictation of any program: send it only while yours records. To cancel, end your own `start` process.
- `hc send` always presses Enter. Never aim it at a shell.
- `hc send` can wait a minute for a draft. The agent can quit meanwhile and leave a shell. `--if idle` and `--if working` protect from that. For a done agent, watch it with `hc get` and end `hc send` if it goes.
- When `hc send` fails with a code other than 3, 9, 10 or 11, the text may have arrived: never resend without asking.
- Run `hc send` without `HC_TERMINAL_ID`, or the message is signed with the name of the agent that started Herdr's shell.
- `Cmd+Alt+D` hides the Dock in macOS. Do not use it.
- A command only reaches a copy that is shown, so the bar must be in the current layout, once.

## Done when

- `npm test` and `herdr-app check mods/souffle` pass.
- Dictating to one agent and switching tabs still delivers to the first one.
- Cancelling sends nothing.
- With a shell focused, nothing can be started.
- With Soufflé closed, or the setting off, the bar says so and nothing opens.
- A number still finds its agent after the agent restarts in the same terminal.
