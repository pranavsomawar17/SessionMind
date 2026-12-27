<div align="center">

# SessionMind

<p><strong>AI meeting intelligence that listens, transcribes, and writes evidence-backed reports.</strong></p>

<p>
Capture live browser meetings or uploaded recordings and slides —<br />
in the cloud (<strong>Groq</strong>) or 100% locally (<strong>Ollama + Whisper</strong>).
</p>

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

<p>
<a href="#quickstart">Get started</a> ·
<a href="#chrome-extension">Chrome extension</a> ·
<a href="#demo">Demo</a> ·
<a href="examples/demo_report.md">Sample report</a> ·
<a href="#configuration">Configuration</a>
</p>

</div>

---

## Demo

https://github.com/user-attachments/assets/4eacaf5f-87ac-4dce-ae32-9856b7213a12

<p align="center">
<a href="./examples/demo_report.md">View sample generated report (<code>demo_report.md</code>)</a>
</p>

---

## What it does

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

Requires **Python 3.10+**, **FFmpeg** (`sudo dnf install ffmpeg` · `sudo apt install ffmpeg` · `brew install ffmpeg`), and **Chrome/Chromium**.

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

Local clients can use `GET /api/settings`, `PATCH /api/settings` and `GET /api/settings/ollama-models`. See `/docs` for the field names. Browser settings changes use the local app's own origin. The Chrome extension opens that page for setup and keeps credentials on the backend.

## Chrome extension

The [Manifest V3 extension](extension/) captures a single meeting tab in Chrome 116 or newer. The local SessionMind app handles transcription, project history, report generation and credentials for both cloud and local setups.

1. Start the app with `./run.sh` and keep it running at `http://127.0.0.1:8000`. For local speech recognition, use `./run.sh --local` with **Whisper** or install **Faster Whisper** using `venv/bin/python -m pip install faster-whisper`.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select the repository’s `extension/` folder. Pin SessionMind in Chrome. The folder is ready to load directly.
3. Click **AI settings** in the extension. For cloud processing, select **Groq**, enter your own key and model IDs, then save. For key-free local processing, select **Ollama**, choose an installed model, choose your local speech engine and set screenshot text to **Off** or a local vision model.
4. Return to the meeting tab. Open SessionMind, choose a project and meeting title, then click **Start recording**. Tab sound continues playing. You can close the popup and switch tabs while the **REC** badge is visible.
5. Reopen SessionMind to check the latest transcript and click **Stop & generate report**. Closing the captured tab also ends recording. Keep Chrome open through processing. When the checkmark appears, open the report or download the Word file. Past reports are in **Project history**.

**Capture options** default to tab audio only. To include your own voice, enable **Include my microphone**, grant access on the setup page if prompted, and enable it on the meeting tab. You can label your voice by name. Microphone capture runs independently of the meeting site's mute button. Optional snapshots save an image of the captured tab every 30 seconds. Record with the participants’ permission.

**Recovery.** If an audio upload fails, the extension keeps the unsent segments in memory for retry after recording stops. Fix the connection or key and click **Retry audio uploads** before closing Chrome. Retried segments have unique IDs to prevent duplicate transcript lines. The extension keeps the last project selection in local storage and the current meeting preview in browser session storage.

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
