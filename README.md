# Cluely Killer

A small Windows interview practice companion. Type a question, listen to an English practice round or attach one screen. Answers stream silently in a floating panel. **Sketch** draws a short path through the explanation.

Quick is always on. The app uses Haiku at low effort through the user's own Claude Code sign-in. It doesn't include a shared account, server or API key.

## Run on Windows

1. Install Node.js 22 or newer and [Claude Code](https://claude.com/claude-code). Open a terminal, run `claude` and sign in with your own account. The app looks for the native executable in your standard local install, npm install or PATH.
2. Download the repository ZIP, extract it into a writable folder and double-click **Start.cmd**. The first launch installs dependencies and downloads Electron. You can also run `npm ci` and `npm start` from the project folder.
3. Select **Try this question** to check a live answer and diagram. It uses your Claude allowance. The initial example is static.

## Controls

| Control | What it does |
| --- | --- |
| Enter / Shift + Enter | Ask or add a new line |
| Sketch | Include a two-to-six-step drawing on the next answer |
| Listen | Choose microphone or all computer audio, then start. Stop with the same button. |
| Answer after a pause | Send recognized speech automatically. Off by default. Short pauses may still split a question. |
| Screen icon | Preview one capture of the display containing the panel. Send within 60 seconds or discard it. |
| Clear | Clear the answer and the last two exchanges from app memory. Stop listening. |
| Ctrl + Shift + Space | Hide or restore the panel if the shortcut is available. Hiding stops listening. |
| Escape | Stop the current answer, then stop listening, then hide the panel on subsequent presses. |

Drag the top bar to move the panel. Resize it from the edges. The app doesn't speak, type answers into other apps or submit anything on your behalf.

For a quiet start, run `npm start -- --start-hidden`. Bring the panel back with Ctrl + Shift + Space. If the shortcut is already taken, the hidden launch exits. Starting normally still opens the panel.

## Privacy

Use this only for practice or where assistance is allowed. Get permission before processing other people's speech or screens. **Windows capture protection is best effort.** Check the sharing preview in the software you use. A capture method, recording or external camera may still show the panel.

Speech runs locally with Whisper tiny.en. First use downloads model files to the ignored `.models` folder. Computer audio includes every app on the device. The video track required for Windows audio capture is stopped immediately. No audio recording is saved by the app.

Submitting sends the question, up to two prior exchanges and an optional screenshot to Claude through your signed-in Claude Code installation. Avoid confidential material. Local screen previews expire after one minute. The application requests no saved Claude sessions, disables agent tools, and uses a separate temporary working directory. Your provider's policies still apply.

## Checks

- `npm test` runs offline tests for the Quick profile, streaming, stopping, voice pauses, diagram parsing and layout.
- `npm run test:app` starts a hidden desktop test with a simulated reply. It checks the panel, capture flag, controls and drawing without opening a mic or capturing a screen.
- `npm run test:app -- --live-question` sends one sample question using your Claude account. It checks the real diagram and reports elapsed times.

See [NOTICE.md](NOTICE.md) for credits.
