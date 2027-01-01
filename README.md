<div align="center">
  <img src="store/mark.png" width="184" height="184" alt="SessionMind logo" />
  <h1>SessionMind</h1>
  <p><strong>Record a meeting. Find decisions, open questions and who owns the next step.</strong></p>
  <p>Capture meetings in your browser or upload recordings and slides to the web app.<br />
  Use your own API keys or run locally with Whisper and Ollama.</p>
  <p>
    <strong><a href="https://addons.mozilla.org/en-US/firefox/addon/sessionmind/">Install SessionMind for Firefox</a></strong>
    · <a href="#chrome-extension">Chrome</a>
    · <a href="#microsoft-edge-extension">Edge</a>
    · <a href="#quickstart">Web app setup</a>
  </p>
  <p>
    <a href="#firefox-extension">Firefox guide</a>
    · <a href="#demo">Demo</a>
    · <a href="examples/demo_report.md">Sample report</a>
    · <a href="#configuration">Configuration</a>
  </p>
</div>

## Inside the Firefox extension

Open the pinned extension on your meeting tab. Choose a project and audio sources, then click **Record**. Keep the recorder tab open and use the toolbar from any tab to check progress, take a screenshot or end the meeting.

<table>
  <tr>
    <th width="50%">Choose a project and sources</th>
    <th width="50%">Start and manage a recording</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="store/firefox/setup.png" width="396" alt="Project picker, microphone, system audio and screen sharing set to ten-second screenshots" />
    </td>
    <td align="center" valign="top">
      <img src="store/firefox/start.png" width="396" alt="SessionMind toolbar popup with Start recording" />
      <br /><br />
      <img src="store/firefox/live.png" width="396" alt="Live timer, transcript, audio toggles, screenshot shortcut and end meeting button" />
    </td>
  </tr>
</table>

These Firefox 2.4.1 previews use a sample meeting. [View the recorder tab](store/firefox/recorder.png) · [View a report](store/firefox/report.png) · [Download a sample Word report](examples/extension-example.docx)

## Demo

https://github.com/user-attachments/assets/4eacaf5f-87ac-4dce-ae32-9856b7213a12

<p align="center">
<a href="./examples/demo_report.md">View sample generated report (<code>demo_report.md</code>)</a>
</p>

---

The browser extensions work independently of the Python web app. [Install for Firefox](https://addons.mozilla.org/en-US/firefox/addon/sessionmind/) or follow the [Chrome setup guide](#chrome-extension).

## What the web app does

<p>
<img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
<img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
<img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript" />
<img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
<img src="https://img.shields.io/badge/Groq-F55036?style=for-the-badge" alt="Groq" />
<img src="https://img.shields.io/badge/Ollama-000000?style=for-the-badge&logo=ollama&logoColor=white" alt="Ollama" />
<img src="https://img.shields.io/badge/Whisper-412991?style=for-the-badge&logo=openai&logoColor=white" alt="Whisper" />
<img src="https://img.shields.io/badge/FFmpeg-007808?style=for-the-badge&logo=ffmpeg&logoColor=white" alt="FFmpeg" />
</p>

- **Capture live meetings.** Share a browser tab or window with system audio in Chrome/Chromium. Audio chunks are transcribed in real time, and screenshots are captured every 30s (with optional vision OCR for captions/slides).
- **Surface live insights.** Every 20s, incoming transcript lines are scanned for **action items**, **decisions**, **open questions**, and the **current topic** — with one-click **Confirm** and **Dismiss** triage.
- **Process recordings and slides.** Upload a recorded audio/video file (optionally replacing the live transcript) and/or a PowerPoint `.pptx` deck before generating the final report.
- **Generate evidence-backed reports.** Produce an executive summary, decisions, action items, open questions, risks, and a visual **mind map** — viewable in-app or exported to **Word (`.docx`)** and **HTML (`.html`)**.
- **Track project history.** Group meetings by project in SQLite to carry context into *"Changes From Previous Meeting"* and search across past transcripts.
- **Review follow-ups.** The report checks later transcript lines for answers and assignments, compares up to three earlier reports in the same project, and shows timestamped evidence. “Revisited” pairs a related discussion with the prior item when the outcome is unclear.
- **Choose your engines in Settings.** Enter your own Groq API key and model names or run locally with Ollama and Whisper. You can mix providers for reports, audio and screenshots.

---

<h2 align="center">How It Works</h2>

```mermaid
flowchart LR
    A["Screen + System Audio<br/>or Recording / .pptx"] --> B["FFmpeg + Speech-to-Text<br/>(Groq / Local Whisper)"]
    A -.->|"Every 30s (optional)"| V["Vision OCR<br/>(Groq / Ollama)"]
    B --> C["Live Transcript & Insights<br/>(Tasks · Decisions · Questions)"]
    V -.-> C
    C --> D["Report Generator<br/>(Summary · Mind Map · .docx · .html)"]
```

---

## Quickstart

For the web app, install **Python 3.10+**, **FFmpeg** (`sudo dnf install ffmpeg` · `sudo apt install ffmpeg` · `brew install ffmpeg`), and **Chrome/Chromium**.

```bash
./run.sh
```

This creates `venv`, installs dependencies, copies `.env.example` to `.env`, and starts the app at `http://127.0.0.1:8000`. The status chip in the header shows when everything is ready.

### Choose your AI engines

Open **Settings** in the header. Saving applies the changes immediately to new requests.

- **Local, no API key required.** Start Ollama, install a model such as `ollama pull qwen2.5:7b`, and run `./run.sh --local` to install the speech packages. In Settings choose **Ollama**, select an installed model, and use **Faster Whisper** or **Whisper**. Leave the vision model blank to skip screenshot text extraction. With a smaller machine, start at 4,096 context tokens.
- **Groq cloud.** Choose **Groq**, enter your own API key and the model IDs for analysis and transcription, then save. Your Groq account's limits and pricing apply. A blank key preserves your current key. To replace it enter a new value, or use **Remove saved key** to restore the environment default.
- **Mixed setup.** Choose the report engine first, then adjust transcription and screenshot text separately. The dialog shows which meeting data goes to Groq.

This is a single-user, local app. Settings override `.env` and apply to clients of the same server. The server stores the key in plaintext in `DATA_DIR/sessionmind-settings.json` with owner-only file permissions on Unix. Git ignores this file. The settings API returns key presence only. The `OLLAMA_URL` environment variable sets the Ollama server address.

Local clients can use `GET /api/settings`, `PATCH /api/settings` and `GET /api/settings/ollama-models`. See `/docs` for the field names. Browser settings changes use the local app's own origin.

## Chrome extension

Use the [standalone extension](extension/) in Chrome 116 or newer. It includes the speech model and runs without the SessionMind server, Python, FFmpeg or a build step.

1. Download and extract the repository or the extension ZIP. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select the folder containing `manifest.json` (the repository’s `extension/` directory). Pin SessionMind. When upgrading, reload the extension from the same directory.
2. Open **AI settings**, choose a provider and spoken language, then save.
   - **Groq** handles transcription, reports and optional screenshot text directly. Enter a primary key and optional backups authorized for the same data. **Use free-plan models** selects Whisper Large V3 Turbo, GPT-OSS 120B and optional Qwen vision. Edit the IDs as needed. Keys are tried in order on authentication errors, throttling or server errors. [Groq limits](https://console.groq.com/docs/rate-limits) apply per organization. Paid accounts can incur charges.
   - **OpenAI, Google Gemini or OpenRouter** use a separate key list and report model ID for each provider. OpenRouter starts with [`openrouter/free`](https://openrouter.ai/docs/guides/routing/routers/free-models-router). Availability, routing, pricing and limits depend on the service. Saving asks Chrome for access to the selected host. These providers check credentials and models on first use.
   - **Custom** supports HTTPS APIs with Bearer keys and OpenAI-style `POST /chat/completions`. Enter the base URL (for example `https://provider.example/v1`), model ID and keys. Changing the URL clears the key fields. Saving replaces the previous custom profile.
   - **Ollama** uses bundled Whisper Base in Chrome and sends text to a local chat model. Run Ollama on `127.0.0.1:11434`, install a model such as `ollama pull qwen2.5:7b`, refresh the model list and select it. If Ollama rejects Chrome, expand **Connect Ollama to Chrome**. Add the exact `chrome-extension://…` origin shown there to the Ollama server’s `OLLAMA_ORIGINS` environment variable and restart Ollama. Save again to verify access. No API key is required.
3. On the meeting tab, choose a project, enter a meeting title and confirm you have permission before clicking **Start recording**. The **REC** badge stays visible after you close the popup. Tab audio continues playing.
4. Reopen the popup to see the latest transcript or click **End meeting & generate report**. Closing the captured tab also stops recording. Keep Chrome open through processing. View the report, print it or download Word. Open **Meeting history** to review or delete a meeting.

**Costs and transcription.** SessionMind is free. Use local Whisper and Ollama to avoid API fees. OpenAI, Gemini, OpenRouter and custom profiles default to Whisper in Chrome. Enter a speech model only if you want to send audio to the provider and it accepts WebM at `/audio/transcriptions`. For OCR, choose a vision model that accepts images in chat completions.

**Capture options** default to tab audio only. Turn on **Microphone** to record your voice separately. After granting permission, return to the meeting tab and enable the switch again. Microphone capture is independent of the site’s mute control. Everyone on the tab shares one speaker label. Check names and commitments against the transcript. Set screenshot timing in **AI settings** to manual or every 10, 30, 60, 120 or 300 seconds. Enable capture for the meeting and use **Take screenshot** or **Alt+Shift+M** for an extra frame. Timed capture begins with the first frame. Similar previews are compared locally. Optional OCR can help identify repeated slides when small areas change. Clear the provider’s OCR model field or select **Off** for local OCR to hide the per-meeting OCR toggle. Enabling OCR sends full screenshots to the chosen provider.

[Sample Word export](examples/extension-example.docx) · [Extension privacy policy](PRIVACY.md) · [Chrome Web Store submission materials](store/README.md)

The synthetic example shows the Word layout, including native action and question tables, a topic tree, screenshot captions and transcript timestamps. Review AI output against the source before relying on it.

**Data and recovery.** Settings, keys, transcripts, screenshots and reports are encrypted in the extension’s IndexedDB using a key stored in the same profile. They are separate from web app data. Remove keys and save for each provider separately. Removing the extension deletes its history. Project context uses up to three prior reports from the same project and provider. Custom API context also requires the same base URL. Retries require the original provider, custom URL and transcription mode. Audio is processed in memory. If transcription fails, correct the problem and retry before closing Chrome. Saved transcripts remain available in history if report generation fails.

**Development.** Run `node tests/extension.test.mjs` with Node 22. To verify the packaged assets, run `cd scripts/extension && sha256sum -c assets.sha256`. To rebuild them from that directory, run `npm ci --ignore-scripts` and `bash vendor.sh`. See [bundled dependencies](extension/NOTICE.md) for sources and licenses. To test and package a committed build, run `bash scripts/extension/package.sh`.

### Chrome and Edge recording controls

Click the pinned SessionMind button on a meeting tab. Open **AI settings** in the widget, then save to return to your draft. The privacy notice is acknowledged once per browser profile. Always get permission from participants. Choose System, Microphone or both. Under **Advanced**, allow access to list your available inputs and choose your headset or laptop microphone. System audio on Chrome and Edge comes from the original tab.

Enable **Screen share** for screenshots. The current meeting tab is the default. You can change the visual source before starting. When choosing a different source in Chrome or Edge, keep the small recording window open. Click the toolbar button during recording to see time, transcript and screenshot counts and to end the meeting. **Alt+Shift+M** takes a screenshot while capture is enabled. If the shortcut conflicts with another app, reassign it in your browser’s extension shortcuts.

## Microsoft Edge extension

The desktop Edge build shares Chrome’s tab recorder, local Whisper, AI providers and report history features. Your keys and meetings stay in the browser profile where you saved them. To build from a clean checkout, run `bash scripts/extension/package.sh` and then `python3 scripts/extension/edge.py`. The second step creates `SessionMind-Edge.zip` using the verified Chromium package. For development, extract it and load that folder from `edge://extensions` with Developer mode enabled.

## Firefox extension

[Install SessionMind from Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/sessionmind/) for desktop Firefox 142 or newer. The steps below describe the 2.4.1 build in this repository. The store may offer an earlier version. [Build and submission details](store/FIREFOX.md) · [Privacy policy](PRIVACY.md)

1. Open SessionMind on the meeting tab. In **AI settings**, choose local Ollama or an API provider. Firefox requests permission before you can use a cloud provider.
2. Click **Start recording**, choose **New project** or **Old project**, enter the meeting title and select audio sources. **Microphone** records the selected input, even if the call is muted. **System** captures supported audio and video players in the original tab, including live media streams. For other apps or calls that use unsupported players, choose a monitor or loopback input under **Advanced · Audio devices** if your system provides one. The Firefox screen picker is used only for pictures.
3. Enable **Screen share** for timed screenshots, optional OCR or a different capture source. Click **Record**. A dedicated recorder tab opens. For a window or display, click **Choose screen & record** there and select a surface in Firefox. Everything visible on that surface may be captured.
4. For selected-tab screenshots, use **Allow background screenshots** in the recorder if you want to switch tabs. Firefox requires optional access to all websites for that feature. Declining pauses screenshots while the meeting tab is inactive. Audio continues independently. Navigation or closing the meeting page can disconnect tab audio and screenshots.
5. Keep the recorder tab open. From any tab, click SessionMind to check elapsed time, turn either audio source on or off, take a screenshot (**Alt+Shift+M**) or end the meeting. Turning both inputs off pauses audio while the meeting timer and any scheduled screenshots continue.

### Screenshot shortcut

Press **Alt+Shift+M** during a recording, or click **Take screenshot**. With **Screen share** off, a manual capture saves one image of the original meeting tab locally. The timer and OCR stay off. With sharing on, the shortcut uses the selected source.

| Toolbar badge | What happened |
| --- | --- |
| ✓ | SessionMind saved the screenshot. |
| DUP | The image matches an earlier screenshot. SessionMind kept one copy. |
| ! | Capture failed. Open the popup for details. For background capture, allow access in the recorder or return to the original tab. |

If another app uses the key combination, click **Change shortcut** in the live controls. The screenshot button shows your current Firefox shortcut.

For temporary development testing, build with `python3 scripts/extension/firefox.py` and select `SessionMind-Firefox.zip` under **Load Temporary Add-on** at `about:debugging#/runtime/this-firefox`. This unsigned build is for testing only.

## Using SessionMind

1. **Select or create a Project** (links related meetings for *"Changes From Previous Meeting"* and transcript search).
2. Enter a **Meeting title** and optional **Speaker label** for the current audio. Use a name only when you know the speaker. SessionMind can use names in requests and replies, and marks uncertain assignments as **Needs owner**. Click **Start AI Meeting**.
3. Click **Share Meeting Screen + Audio**, pick your meeting window/tab, and enable **Share audio**.
4. Watch the live **Transcript** and triage **Live insights** (**Confirm** / **Dismiss**).
5. Optionally attach a **Recorded video/audio** file or **Slides (`.pptx`)**, then click **End & Generate Report** to view or export `.docx` / `.html`.

---

## Configuration

Environment defaults and advanced options are documented in [`.env.example`](./.env.example).

| Variable | Values / Default | Purpose |
|---|---|---|
| `LLM_PROVIDER` | `groq` *(default)*, `ollama` | Transcript analysis and report writing |
| `STT_PROVIDER` | `groq` *(default)*, `whisper`, `faster_whisper` | Speech-to-text engine |
| `VISION_PROVIDER` | `auto` *(default)*, `groq`, `ollama`, `none` | Optional screenshot caption/slide reader |
| `GROQ_API_KEY` | — | Groq API key(s), comma-separated |
| `OLLAMA_MODEL` | `qwen2.5:7b-instruct` | Local Ollama LLM (`OLLAMA_NUM_CTX=4096`) |
| `OLLAMA_VISION_MODEL` | *(unset)* | Optional local vision model (e.g., `llama3.2-vision`) |
| `WHISPER_MODEL` | `small` | `tiny`/`base`/`small` for CPU; `medium`/`large-v3`/`turbo` for GPU |
| `WHISPER_LANGUAGE` | *(auto)* | Spoken language code (e.g., `en`, `hi`) for better accuracy |
| `WHISPER_PROMPT` | *(empty)* | Participant names and terms to guide recognition |
| `CHUNK_SECONDS` | `10` (Groq) / `20` (local) | Audio upload interval in seconds |

---

## Troubleshooting

- **Empty transcript or repeated *"thanks for watching"* text**: Enable **Share audio** in the browser's screen-share dialog; use `faster_whisper` locally to skip silence.
- **"Cannot reach Ollama" / missing model**: Run `ollama serve` and `ollama pull <model>`.
- **`pip install openai-whisper` fails**: Use Python 3.11/3.12 for the venv or set `STT_PROVIDER=faster_whisper`.
- **Report failed or shows `⚠`**: Your transcript is preserved — rebuild via `curl -X POST http://127.0.0.1:8000/api/meetings/<id>/end`.
- **Groq rate limits**: Add multiple comma-separated keys to `GROQ_API_KEY`.
