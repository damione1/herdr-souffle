# Soufflé for Herdr

A 34 px bar along the bottom of the window with one microphone button that names the agent you are in. Press it and speak: your words are transcribed on the Mac by Soufflé and sent to that agent, even if you move to another tab meanwhile.

![Soufflé for Herdr](preview.png)

## What you see

One row, 34 px high, 12 px side padding, 8 px gaps, 12 px text, `chrome` background, 1 px `border` line on top.

- **Agent focused:** a 14 px microphone in `accent` and "Dictate to api · Claude Code" (space name, then the pane's name or the program).
- **No agent focused:** the microphone and "Click an agent to dictate to it", both in `dim`.
- **Recording:** an 8 px `blocked` dot pulsing from 0.4 to 1 opacity every 1.2 s, "Speaking to api · Claude Code", then "Stop and send" and "Cancel".
- **Starting, writing, sending:** a 13 px spinner and one line in `muted`.
- **Problem:** the microphone in `blocked`, one sentence, then "Send again" if a text is held, "Show agent" if one was chosen, and "Dismiss".

## How it behaves

- `souffle.toggle` starts, then stops and sends. `souffle.cancel` discards. Both are in the command palette.
- The target is fixed when the dictation starts. Changing tabs does not change it.
- Working, idle and done agents receive the text. A blocked agent does not: the text is held with a reason.
- If the terminal no longer runs the same agent, the text is held too.
- Only the dot and the spinner move.

## Built from

- One mod, `mods/souffle`, docked at the bottom, size 34: `main.js` (view and states), `logic.js` (pure rules, tested with Node), `souffle.js` (the programs it runs), `mic.svg`.
- From `herdr`: `agents focused nextCommand checking exec home run theme`. Command: `agent.focus`. Icon: `mods/workspace-chrome/spinner.svg`.
- Programs: `/usr/libexec/PlistBuddy` for Soufflé's version, `souffle dictate start`, `stop` and `cancel`, and `hc send`.
- `souffle dictate start` prints the text and exits with 0. Other codes: 1 failed, 3 not running, 4 too old, 5 not allowed, 6 busy (recording, or transcribing a file), 7 cancelled, 8 nothing heard, 9 interrupted by sleep.

## Watch out

- Check the version first. A Soufflé without `souffle dictate` opens its window and prints nothing.
- `hc send` always presses Enter. Never aim it at a shell.
- `hc send` can wait a minute for a draft, so its `exec` needs a longer timeout than the default 30 s. When it fails, the text may have arrived: never resend without asking.
- `exec` answers only when the program ends, and at most after ten minutes. There is no live text in the bar. Soufflé's own pill shows it.
- `souffle.toggle` only reaches a copy that is shown, so the bar must be in the current layout.

## Done when

- `npm test` and `herdr-app check mods/souffle` pass.
- Dictating to one agent and switching tabs still delivers to the first one.
- Cancelling sends nothing.
- With a shell focused, nothing can be started.
- With Soufflé closed, or the setting off, the bar says so and nothing opens.
