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
<a href="#demo">Demo</a> ·
<a href="examples/demo_report.md">Sample report</a> ·
<a href="#configuration">Configuration</a>
</p>

</div>

---

## Demo

<p align="center">
<a href="./demo.mp4">
<img src="./examples/demo_thumbnail.png" alt="SessionMind demo video preview" width="880" />
</a>
</p>

<p align="center">
<a href="./demo.mp4">Watch / download <code>demo.mp4</code></a> ·
<a href="./examples/demo_report.md">View sample generated report (<code>demo_report.md</code>)</a>
</p>

---

## What it does

- **Capture live meetings.** Share a browser tab or window with system audio in Chrome/Chromium. Audio chunks are transcribed in real time, and screenshots are captured every 30s (with optional vision OCR for captions/slides).
- **Surface live insights.** Every 20s, incoming transcript lines are scanned for **action items**, **decisions**, **open questions**, and the **current topic** — with one-click **Confirm** and **Dismiss** triage.
- **Process recordings and slides.** Upload a recorded audio/video file (optionally replacing the live transcript) and/or a PowerPoint `.pptx` deck before generating the final report.
- **Generate evidence-backed reports.** Produce an executive summary, decisions, action items, open questions, risks, and a visual **mind map** — viewable in-app or exported to **Word (`.docx`)** and **HTML (`.html`)**.
- **Track project history.** Group meetings by project in SQLite to carry context into *"Changes From Previous Meeting"* and search across past transcripts.
- **Run cloud or local.** Configure `LLM_PROVIDER`, `STT_PROVIDER`, and `VISION_PROVIDER` independently in `.env` — use **Groq**, **Ollama + Whisper**, or mix both.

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

### Option A: Cloud (Groq — default)

Add your API key to `.env` (comma-separated keys are rotated automatically on rate limits):

```env
LLM_PROVIDER=groq
STT_PROVIDER=groq
VISION_PROVIDER=auto
GROQ_API_KEY=gsk_your_key_here
```

### Option B: Fully Local (Ollama + Whisper)

1. Install [Ollama](https://ollama.com), start it (`ollama serve`), and pull a model:
   ```bash
   ollama pull qwen2.5:7b-instruct
   ```
2. Install local Whisper packages:
   ```bash
   ./run.sh --local
   ```
3. Update `.env` and restart `./run.sh`:
   ```env
   LLM_PROVIDER=ollama
   STT_PROVIDER=whisper          # or faster_whisper
   VISION_PROVIDER=auto          # off locally unless OLLAMA_VISION_MODEL is set
   WHISPER_MODEL=small
   WHISPER_LANGUAGE=en
   ```

---

## Using SessionMind

1. **Select or create a Project** (links related meetings for *"Changes From Previous Meeting"* and transcript search).
2. Enter a **Meeting title** and optional **Speaker label**, then click **Start AI Meeting**.
3. Click **Share Meeting Screen + Audio**, pick your meeting window/tab, and enable **Share audio**.
4. Watch the live **Transcript** and triage **Live insights** (**Confirm** / **Dismiss**).
5. Optionally attach a **Recorded video/audio** file or **Slides (`.pptx`)**, then click **End & Generate Report** to view or export `.docx` / `.html`.

---

## Configuration

All settings are documented in [`.env.example`](./.env.example).

| Variable | Values / Default | Purpose |
|---|---|---|
| `LLM_PROVIDER` | `groq` *(default)*, `ollama` | Transcript analysis and report writing |
| `STT_PROVIDER` | `groq` *(default)*, `whisper`, `faster_whisper` | Speech-to-text engine |
| `VISION_PROVIDER` | `auto` *(default)*, `groq`, `ollama`, `none` | Optional screenshot caption/slide reader |
| `GROQ_API_KEY` | — | Groq API key(s), comma-separated |
| `OLLAMA_MODEL` | `qwen2.5:7b-instruct` | Local Ollama LLM (`OLLAMA_NUM_CTX=16384`) |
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
