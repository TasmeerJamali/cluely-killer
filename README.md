# Cluely Killer

Practice interview questions on Windows. Type a question, say it out loud or attach a screenshot. The floating panel shows a silent answer as it arrives. Turn on **Sketch** to add a diagram. **Quick** is always on.

**[Download the Windows project ZIP](https://github.com/TasmeerJamali/cluely-killer/archive/refs/heads/main.zip)** · [First question](#try-your-first-question) · [Voice](#practice-by-voice) · [Troubleshooting](#troubleshooting)

You'll need an internet connection and your own account with Claude Code access. Live answers use your Claude allowance. You don't need a GitHub account, an API key from the author or a separate HeyNeo installation.

## Set up on Windows

1. **Install [Node.js](https://nodejs.org/en/download).** Choose the Windows installer for an LTS version, 22 or newer. Keep the default options, including npm.
2. **Install [Claude Code](https://code.claude.com/docs/en/quickstart).** Press the Windows key, type **Command Prompt** and open it. Run this command. If Windows can't find `winget`, use the Windows instructions in the linked guide.

   ```bat
   winget install Anthropic.ClaudeCode
   ```

3. **Sign in once.** Close Command Prompt and open a new one. Run the following commands one at a time. The first should print a version such as `v24.x.x`. The second opens Claude Code. Follow its sign-in prompts with your own account. Once signed in, you can close that window.

   ```bat
   node --version
   claude
   ```

4. **Extract the ZIP.** Right-click the [downloaded ZIP](https://github.com/TasmeerJamali/cluely-killer/archive/refs/heads/main.zip), choose **Extract All**, then open the extracted `cluely-killer-main` folder. Look for `Start.cmd` beside `README.md`. Windows may display it as **Start**.
5. **Double-click `Start.cmd`.** Keep the command window open. The first launch downloads the app's dependencies and can take several minutes. When you see **What did they ask?**, you're ready.

**Next time**, just double-click `Start.cmd` in the same extracted folder.

**Updating an existing install?** Extract the new ZIP into a fresh folder and use its launcher. If you pulled the changes with Git, quit the app and run `npm ci` once to install the new speech engine.

## Quick answers

Short questions get a concise, silent reply by default. Ask for more detail when you need it. Claude Code starts getting ready as the panel opens. No question is sent during warm-up. Hiding the panel or clearing the conversation stops the idle process. After 90 seconds of inactivity it can take longer to start again.

**First text** measures when words first appear. **Done** measures the completed response. For typing the clock starts on submission. For automatic answers it starts at the estimated end of speech, including the pause and transcription. Two seconds is the target for short, warmed-up answers. Startup, network conditions, longer responses and diagrams can take longer.

## Try your first question

1. Click **Try this question** on the example card. The example is built in. Clicking the button sends “How does a cache miss work?” to Claude and requests a fresh answer and diagram.
2. Once the answer arrives, click **Make it shorter** or type **What if the database is down?** and press **Enter**. The app includes up to two previous exchanges for follow-ups.
3. Click **Clear** for a new topic. Type **How does a browser find a website using DNS?**, click **Sketch**, then press **Enter**. Sketch applies to one question. You can also click **Sketch this answer** after a reply.

## Practice by voice

Only use assistance where it's allowed. Get everyone's permission before processing their speech or screen.

1. Click **Listen**. Select **Microphone** to practice out loud or **Computer audio** to transcribe audio playing on your PC. Computer audio picks up sounds from all apps.
2. Leave **Answer after a pause** off for your first try. Click **Start listening**. The first time, wait for the English speech model to download and the **Listening…** message to appear.
3. Ask “What makes a database index useful?” and pause. Once the words appear, click **Stop mic** or **Stop PC**, correct any mistakes, then press **Enter**.
4. For hands-free practice, click the arrow beside **Listen**, enable **Answer after a pause**, then click **Start listening**. Local transcription starts during a pause. Continuing within the pause discards that draft. After about 0.63 seconds of silence, the final transcript goes to Claude automatically. Turn this option off if you need longer pauses.

### Using computer audio with a practice call

Join the call on the same Windows PC and open the app separately. You never need to paste a meeting link. Confirm that everyone agrees to AI assistance and to sending the recognized text to Claude before starting.

1. Choose your usual speaker or headphones in the call app. Bluetooth is optional. For a first check, use the same output as your Windows default and pause unrelated videos or music.
2. In Cluely Killer choose **Listen → Computer audio → Answer after a pause → Start listening**. Wait for **Listening…**. When a practice partner asks a question, the reply appears as text automatically. Keep the panel open. Hiding it stops listening.
3. Your call app still controls your microphone. Computer audio listens to PC playback, including sounds from other apps. It does not open your mic or distinguish individual speakers. If your own voice is played back through the PC, the app can hear it too. Headphones can help with echo.
4. Click **Stop PC** to stop listening. If the panel says computer sound is unavailable, check that you have the updated build. Test once with a partner before relying on it.

## Ask about a screenshot

Move the panel onto the display you want to capture. Close anything private. Click the **monitor icon** beside Listen to preview that entire display. This stops listening. Type a question such as “Explain the time complexity of this code” and press **Enter** within 60 seconds. Click the **× beside the preview** to discard it.

## Controls

| Control | What it does |
| --- | --- |
| Enter / Shift + Enter | Ask or add a new line |
| Sketch | Request a two-to-six-step drawing on the next answer |
| Square stop button | Stop the answer currently being generated |
| Clear | Clear the answer and the last two exchanges from app memory. Stop listening. |
| Ctrl + Shift + Space | Hide or restore the panel if the shortcut is available. Hiding stops listening. |
| Escape | Stop the current answer, then stop listening, then hide the panel on subsequent presses. |
| × in the top-right corner | Quit the app |

Drag the top bar to move the panel. Resize it from the edges. The app doesn't speak, type answers into other apps or submit anything on your behalf.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| `node` or `claude` isn't recognized | Open a fresh Command Prompt. Run `node --version` and `claude --version`. Reinstall the missing program using the links above. The app needs the Claude Code command-line tool. |
| The example appears but live answers fail | Run `claude` in Command Prompt and check your sign-in. Check your connection and Claude usage limit, then reopen the app. |
| The panel disappeared | Press **Ctrl + Shift + Space** once. If another app owns the shortcut, double-click `Start.cmd` again to bring the panel back. |
| Voice input stays blank | Check Windows microphone permissions and the selected source. Wait for **Listening…** before speaking. Use English for speech input. |
| An answer arrived without a diagram | Click **Sketch this answer**. Try asking for a simple sequence of steps. |
| The first launch stopped with an installation error | Quit the app. In the extracted folder, click the File Explorer address bar, type `cmd` and press **Enter**. Run `npm ci`. If it finishes successfully, run `npm start`. |

## Privacy

**Windows capture protection is best effort.** Check the sharing preview in the software you use. A capture method, recording or external camera may still show the panel.

Speech runs locally with Whisper tiny.en. First use downloads about 104 MB of verified model files to the ignored `.models` folder. If the native runtime or model is unavailable, the app can use its slower Transformers.js fallback, which may download a separate model. Computer audio includes every app on the device. The video track required for Windows audio capture is stopped immediately. No audio recording is saved by the app.

Submitting sends the question, up to two prior exchanges and an optional screenshot to Claude through your signed-in Claude Code installation. Avoid confidential material. Local screen previews expire after one minute. The application requests no saved Claude sessions, disables agent tools, and uses a separate temporary working directory. Your provider's policies still apply.

## Developer notes

Quick uses Haiku at low effort. From the project folder, run `npm ci` and then `npm start`. For a quiet start, run `npm start -- --start-hidden`. Bring the panel back with Ctrl + Shift + Space. If the shortcut is already taken, the hidden launch exits.

### Checks

- `npm test` runs offline tests for the Quick profile, streaming, stopping, voice pauses, diagram parsing and layout.
- `npm run test:app` starts a hidden desktop test with a simulated reply. It checks the panel, capture flag, controls and drawing without opening a mic or capturing a screen.
- `npm run test:app -- --check-computer-audio` checks the actual Windows playback permission and immediately closes the tracks. It sends no question and opens no microphone.
- `npm run test:app -- --live-question` sends one sample question using your Claude account. It checks the real diagram and reports elapsed times.

See [NOTICE.md](NOTICE.md) for credits.
