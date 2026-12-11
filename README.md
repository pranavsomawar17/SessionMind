# SessionMind

**AI meeting intelligence that captures, transcribes, analyzes, and documents your meetings — in the cloud or 100% locally.**

SessionMind listens to a live meeting via browser screen/tab capture (with system audio) or processes uploaded recordings and PowerPoint decks afterwards. It produces structured, evidence-backed reports—including an executive summary, **decisions**, **action items**, **open questions**, **risks**, and a **visual mind map**—viewable in the web UI or exported to **Word (`.docx`)** and **HTML (`.html`)**.

Choose **Groq** (cloud, zero local setup), **Ollama + Whisper** (fully private, nothing leaves your machine), or **mix and match** both in `.env`.

---

## Contents

- [Demo](#demo)
- [Features](#features)
- [How It Works](#how-it-works)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Using SessionMind](#using-sessionmind)
- [Configuration](#configuration)
- [Extraction & Grounding Pipeline](#extraction--grounding-pipeline)
- [API Overview](#api-overview)
- [Evaluating Models & Running Tests](#evaluating-models--running-tests)
- [Project Structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [Known Limitations & Security](#known-limitations--security)

---

## Demo

<video src="./demo.mp4" controls width="100%"></video>

> **Demo video:** [Watch or download `demo.mp4`](./demo.mp4)

---

## Features

- **Live Browser Screen + System Audio Capture**: Uses `getDisplayMedia` in Chrome/Chromium to capture a meeting window or browser tab along with its audio stream in periodic chunks.
- **Periodic Screenshot & Caption/Slide OCR (Optional)**: Captures screen frames every 30 seconds and optionally reads visible live captions or slide text using a vision model.
- **Real-Time Insights & Triage**: Continuously analyzes incoming transcript lines (every ~20 seconds) to surface the **current topic**, **action items**, **decisions**, and **open questions**, with one-click **Confirm** and **Dismiss** controls.
- **Post-Meeting Recordings & Slides**:
  - Upload a recorded audio/video file (split automatically into 8-minute segments via FFmpeg, with an option to replace live-captured lines and extract up to 40 evenly spaced stills).
  - Attach a PowerPoint deck (`.pptx`) so slide titles, text, tables, and speaker notes inform the report.
- **Evidence-Backed Reports & Exports**: Generates an in-app report modal, a downloadable **Word (`.docx`)** document, and a standalone **HTML (`.html`)** report with timestamps, verbatim quotes, screenshots, and a hierarchical **mind map**.
- **Project History & Transcript Search**: Groups meetings by project in SQLite (passing context from up to 3 prior ended meetings for *"Changes From Previous Meeting"*) and provides full-text search across transcripts.
- **Pluggable Cloud / Local AI Backends**: Independently configure speech-to-text (`groq`, `whisper`, `faster_whisper`), LLM analysis (`groq`, `ollama`), and vision (`auto`, `groq`, `ollama`, `none`).

---

## How It Works

```mermaid
flowchart LR
    A["Live Screen + Audio<br/>or Uploaded Recording / .pptx"] --> B["FFmpeg Audio Decode<br/>(16 kHz mono WAV)"]
    B --> C["Speech-to-Text<br/>Groq Whisper / Local Whisper"]
    A -.->|"Every 30s (optional)"| V["Vision OCR<br/>Groq / Ollama Vision"]
    C --> D["SQLite Transcript Store"]
    V -.-> D
    D --> E["Live Insights Loop<br/>Confirm / Dismiss"]
    D --> F["Windowed Extraction<br/>Grounding + Deduplication"]
    E --> F
    F --> G["Narrative & Mind Map<br/>Synthesis"]
    G --> H["Web Report · .docx · .html"]
```

---

## Prerequisites

- **Python 3.10+** *(If installing `openai-whisper` / PyTorch fails on Python 3.13+, use Python 3.11 or 3.12 for the virtual environment, or switch to `faster_whisper`.)*
- **FFmpeg** (required to decode browser audio chunks and process uploaded recordings):
  - **Fedora / RHEL**: `sudo dnf install ffmpeg`
  - **Ubuntu / Debian**: `sudo apt install ffmpeg`
  - **macOS**: `brew install ffmpeg`
- **Chrome or Chromium** on `localhost` / `127.0.0.1` (for browser screen + system audio capture via `getDisplayMedia`).
- **Ollama** *(only if running the LLM locally)*: install from [ollama.com](https://ollama.com).

---

## Quick Start

Start the application using the helper script, which creates a `venv`, installs dependencies, generates `.env` from `.env.example`, and launches FastAPI on `http://127.0.0.1:8000`:

```bash
./run.sh
```

Next, configure your preferred AI mode in `.env` and restart the app if you change providers. The status chip in the top-right corner of the UI tells you when everything is ready.

### Option A: Cloud via Groq (Easiest)

Groq is the default for speech-to-text, analysis, and vision. Add your API key to `.env`:

```env
LLM_PROVIDER=groq
STT_PROVIDER=groq
VISION_PROVIDER=auto
GROQ_API_KEY=gsk_your_key_here
```

> **Tip:** You can provide multiple comma-separated keys in `GROQ_API_KEY`—SessionMind rotates through them automatically if a key hits rate limits.

### Option B: Fully Local (Nothing Leaves Your Machine)

1. Install [Ollama](https://ollama.com), start it (`ollama serve` or open the app), and pull a model:
   ```bash
   ollama pull qwen2.5:7b-instruct
   ```
2. Install local Whisper dependencies:
   ```bash
   ./run.sh --local
   # or inside an active venv:
   pip install -r requirements-local.txt
   ```
3. Update `.env`:
   ```env
   LLM_PROVIDER=ollama
   STT_PROVIDER=whisper          # or faster_whisper (recommended for speed & lighter install)
   VISION_PROVIDER=auto          # stays off locally until OLLAMA_VISION_MODEL is set
   WHISPER_MODEL=small
   WHISPER_LANGUAGE=en           # setting your language improves accuracy vs auto-detect
   ```
4. Restart with `./run.sh`. The header chip will display **Ready · fully local**.

### Option C: Hybrid

Each engine (`LLM_PROVIDER`, `STT_PROVIDER`, `VISION_PROVIDER`) is independent. For example, you can transcribe locally with `STT_PROVIDER=faster_whisper` and run analysis in the cloud with `LLM_PROVIDER=groq`.

---

## Using SessionMind

1. **Select or Create a Project**: Projects group related meetings so new reports can summarize **Changes From Previous Meeting** and scope transcript search.
2. **Name the Meeting & Set a Speaker Label**: Enter a meeting title and an optional speaker label (e.g., `Alex`) to tag captured transcript lines.
3. **Start Capture**:
   - Click **Start AI Meeting**.
   - Click **Share Meeting Screen + Audio**, select the meeting browser tab or window, and make sure **Share audio** is enabled in the browser prompt.
4. **Follow Live Transcript & Insights**:
   - Audio chunks upload automatically (default every 10s for Groq, 20s for local Whisper) and appear in the **Transcript** panel.
   - Screenshots capture every 30s.
   - **Live insights** poll every 20s for new tasks, decisions, open questions, and the current topic. Use **Confirm** or **Dismiss** to curate items before the final report.
5. **Attach Optional Materials (Before Ending)**:
   - **Recorded video or audio**: Upload a meeting file after or instead of live capture. Leave *"Replace the live transcript with the recording's transcript"* checked if you want a clean full-recording pass.
   - **Slides (`.pptx`)**: Upload PowerPoint slides to provide slide text, tables, and speaker notes as report context. (Export Google Slides or Keynote as `.pptx` first.)
6. **End & Generate Report**:
   - Click **End & Generate Report**.
   - Inspect the generated report in the modal (including the mind map), or download the **Word (`.docx`)** / **HTML (`.html`)** file.
   - Reopen any past report or search across project transcripts from the **Project history** card.

---

## Configuration

Every option is documented in [`.env.example`](./.env.example).

### AI Engine Selection

| Variable | Valid Values | Default | Purpose |
|---|---|---|---|
| `LLM_PROVIDER` | `groq`, `ollama` | `groq` | Transcript analysis, extraction, and report narrative |
| `STT_PROVIDER` | `groq`, `whisper`, `faster_whisper` | `groq` | Speech-to-text (`faster_whisper` uses the same models as `whisper`, usually faster with a built-in VAD silence filter) |
| `VISION_PROVIDER` | `auto`, `groq`, `ollama`, `none` | `auto` | Reads visible captions/slides from screenshots (`auto` follows `LLM_PROVIDER`; with Ollama it stays off unless `OLLAMA_VISION_MODEL` is set) |

### Groq Settings (`groq`)

| Variable | Default | Notes |
|---|---|---|
| `GROQ_API_KEY` | — | Required for Groq; supports comma-separated keys for automatic rotation (`GROQ_API_KEYS` also supported) |
| `GROQ_CHAT_MODEL` | `llama-3.3-70b-versatile` | Chat model used for extraction and narrative |
| `GROQ_TRANSCRIPTION_MODEL` | `whisper-large-v3-turbo` | Speech-to-text model |
| `GROQ_VISION_MODEL` | *(auto)* | Optional; automatically selects an available vision model if unset |

### Ollama & Local Whisper Settings (`ollama`, `whisper`, `faster_whisper`)

| Variable | Default | Notes |
|---|---|---|
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Local Ollama server address |
| `OLLAMA_MODEL` | `qwen2.5:7b-instruct` | Local LLM model tag |
| `OLLAMA_NUM_CTX` | `16384` | Context window sent on every request (prevents Ollama's small default from silently truncating prompts) |
| `OLLAMA_VISION_MODEL` | *(unset)* | Optional local vision model (e.g., `llama3.2-vision`) |
| `OLLAMA_TIMEOUT` | `600` | Request timeout in seconds |
| `OLLAMA_KEEP_ALIVE` | `30m` | Keeps the model loaded between calls |
| `LLM_CONCURRENCY` | `1` | Parallel LLM requests (keep at `1` on a single GPU/CPU) |
| `WHISPER_MODEL` | `small` | `tiny` / `base` / `small` for CPU; `medium` / `large-v3` / `turbo` for GPU |
| `WHISPER_LANGUAGE` | *(auto-detect)* | ISO language code (e.g., `en`, `hi`, `mr`) |
| `WHISPER_PROMPT` | *(empty)* | Participant names and domain jargon to guide recognition |
| `WHISPER_DEVICE` | `auto` | `auto`, `cpu`, or `cuda` |
| `WHISPER_COMPUTE_TYPE` | *(auto)* | `faster_whisper` only (`float16` on GPU, `int8` on CPU) |

### Pipeline & Storage Tuning

| Variable | Default | Notes |
|---|---|---|
| `CHUNK_SECONDS` | `10` (Groq) / `20` (local) | Browser audio upload interval in seconds |
| `SCAN_WINDOW_CHARS` | `6000` (Groq) / `4000` (Ollama) | Transcript characters analyzed per extraction slice |
| `LLM_MAX_INPUT_CHARS` | Derived from model/context | Max transcript budget for narrative generation |
| `LIVE_MAX_WINDOWS` | `2` | Maximum slices analyzed per live polling cycle |
| `DATA_DIR` | `./data` | Directory for SQLite DB (`sessionmind.db`), media, and exported reports |
| `LOG_LEVEL` | `INFO` | Logging verbosity |

### Practical Tips for Local Models

- **Keep Whisper ahead of real-time**: If transcribing a 20-second chunk takes longer than 20 seconds, a backlog will build up during live capture. Use `tiny`/`base`/`small` on CPU, switch to `faster_whisper`, enable CUDA, or upload a recording post-meeting instead.
- **Larger LLMs extract more reliably**: 7B–8B models are a good starting point; 14B+ models are noticeably stronger at assigning owners and avoiding false positives. Measure with [`scripts/eval_extraction.py`](./scripts/eval_extraction.py) before changing defaults.
- **Mind GPU/RAM contention**: Running Whisper and an Ollama LLM concurrently shares VRAM/RAM—if things slow down, increase `CHUNK_SECONDS` or use `faster_whisper` on CPU alongside GPU-accelerated Ollama.

---

## Extraction & Grounding Pipeline

To prevent missed items, context loss, and hallucinations on long transcripts, [`app/services/extraction.py`](./app/services/extraction.py) and [`app/services/report.py`](./app/services/report.py) separate item extraction from narrative writing:

1. **Overlapping Context Windows**: Transcripts are sliced into small windows (`SCAN_WINDOW_CHARS`) with up to 4 preceding lines (tying *"Sure, I'll handle that"* back to the request) and 3 trailing lines (avoiding false open questions when an answer arrives immediately after).
2. **Cue Flagging**: Lines matching task or question patterns are tagged (`⚑T`, `⚑Q`) as hints for the model—especially helpful for smaller local models.
3. **Line-Level Grounding**: Every extracted item must map to a real transcript line; timestamps and evidence quotes are anchored to that line, and ungrounded items are discarded.
4. **No Silent Failures**: If the LLM fails on a slice, a keyword fallback captures obvious questions and requests marked *Unverified* and adds a visible warning to the report.
5. **Code-Level Merging & Deduplication**: Findings from all transcript windows and live-panel events (prioritizing user-confirmed wording) are merged and deduplicated in Python, separating distinct owners while collapsing rephrased duplicates.
6. **Resilient Report Synthesis**: The narrative model writes only the summary, discussion points, risks, topics, and mind map—never re-typing extracted items. If a meeting exceeds `LLM_MAX_INPUT_CHARS`, section summaries are passed instead of truncating the start; if the narrative call fails, the report still renders with all extracted items.

Item statuses:
- **Action items**: `Assigned`, `Needs owner` (when owner is `Unknown`), or `Unverified`
- **Open questions**: `Unanswered`, `Partially answered`, `Deferred`, or `Unverified`

---

## API Overview

Interactive Swagger docs are also available at `http://127.0.0.1:8000/docs` while the server is running.

| Method & Path | Description |
|---|---|
| `GET /api/status` | System readiness check (FFmpeg, STT, LLM, Vision provider status) |
| `GET /api/projects` · `POST /api/projects` | List or create projects |
| `GET /api/projects/{pid}/meetings` | List meetings in a project |
| `POST /api/meetings` · `GET /api/meetings/{mid}` | Create a meeting or fetch meeting details, transcript, screenshots, and report |
| `POST /api/meetings/{mid}/audio` | Upload and transcribe an audio chunk |
| `POST /api/meetings/{mid}/screenshot` | Store a screen frame and run optional vision OCR |
| `POST /api/meetings/{mid}/analyze` | Run incremental live analysis on new transcript lines |
| `GET /api/meetings/{mid}/events` · `PATCH /api/meetings/{mid}/events/{eid}` | List or update live event status (`detected`, `confirmed`, `dismissed`) |
| `POST /api/meetings/{mid}/materials` | Upload post-meeting `recording` or `.pptx` `slides` |
| `POST /api/meetings/{mid}/end` | End the meeting, run full extraction, and generate HTML/DOCX reports |
| `GET /api/reports/{mid}/docx` · `GET /api/reports/{mid}/html` | Download Word or view standalone HTML report |
| `GET /api/search?q=...&project_id=...` | Search transcript text and speaker labels |

---

## Evaluating Models & Running Tests

### Evaluate Extraction Quality

Test how well your configured `.env` LLM extracts decisions, action items, and open questions against a labelled transcript:

```bash
python scripts/eval_extraction.py                    # built-in sample (tests/data/sample_meeting.json)
python scripts/eval_extraction.py my_meeting.json -v # your own labelled transcript (verbose extras)
```

See [`tests/data/sample_meeting.json`](./tests/data/sample_meeting.json) for the expected JSON schema.

### Run the Automated Test Suite

The test suite uses scripted stand-ins and a local fake Ollama server, so it runs offline with no API keys, models, or GPU required:

```bash
pip install -r requirements-dev.txt
pytest
```

---

## Project Structure

```text
SessionMind/
├── app/
│   ├── main.py                 # FastAPI wiring, static/media mounts, /api/status
│   ├── config.py               # .env settings and data/media paths
│   ├── db.py                   # SQLite schema, WAL mode, one-time migrations
│   ├── report_render.py        # Normalization, deduplication, mind map, DOCX & HTML rendering
│   ├── providers/
│   │   ├── base.py             # Provider interfaces, JSON extraction, Whisper hallucination filter
│   │   ├── groq.py             # Groq cloud LLM, STT, and Vision
│   │   ├── ollama.py           # Local Ollama LLM and Vision
│   │   └── stt_local.py        # Local openai-whisper and faster-whisper
│   ├── services/
│   │   ├── audio.py            # FFmpeg/FFprobe decoding helpers
│   │   ├── extraction.py       # Windowed scan, cue flags, grounding, heuristic fallback
│   │   ├── live.py             # Incremental live analysis by transcript row cursor
│   │   ├── materials.py        # Post-meeting recording segmentation & .pptx slide parsing
│   │   ├── report.py           # Final report assembly & cross-meeting project context
│   │   ├── screenshots.py      # Screenshot storage & best-effort vision OCR
│   │   └── transcripts.py      # Audio chunk ingestion into SQLite
│   └── routes/
│       ├── meetings.py         # Project, meeting, capture, and live-event endpoints
│       ├── materials.py        # Recording and slide upload endpoint
│       └── reports.py          # DOCX/HTML download and transcript search endpoints
├── static/
│   ├── index.html              # Web UI layout
│   ├── app.js                  # Screen/audio capture, live polling, report modal
│   └── style.css               # UI styles
├── scripts/
│   └── eval_extraction.py      # Recall benchmark for extraction models
├── tests/                      # Offline pipeline, provider, merge, and API tests
├── demo.mp4                    # Product walkthrough video
├── .env.example                # Documented configuration template
├── requirements.txt            # Core runtime dependencies
├── requirements-local.txt      # Optional local Whisper dependencies
├── requirements-dev.txt        # Test dependencies (pytest, httpx)
└── run.sh                      # Setup & launch script
```

To add a new AI engine (such as LM Studio or `whisper.cpp`), implement `LLMProvider`, `STTProvider`, or `VisionProvider` in [`app/providers/base.py`](./app/providers/base.py) and register it in [`app/providers/__init__.py`](./app/providers/__init__.py).

---

## Troubleshooting

- **"Cannot reach Ollama"**: Start Ollama (`ollama serve` or launch the desktop app) and verify `OLLAMA_URL` in `.env`.
- **"Model is not installed"**: Run the `ollama pull <model>` command printed in the error message.
- **`pip install openai-whisper` fails**: `openai-whisper` requires PyTorch wheels for your Python version; create the venv with Python 3.11/3.12 or switch to `faster_whisper`.
- **Empty transcript or repeated *"thanks for watching"* text**: No audio reached SessionMind—ensure **Share audio** is toggled on in your browser's screen-share dialog. Whisper-family models invent stock phrases on silence; common hallucinations are filtered automatically, and `faster_whisper` adds VAD silence skipping.
- **Wrong language or garbled participant names**: Set `WHISPER_LANGUAGE` (e.g., `en`) and list names/jargon in `WHISPER_PROMPT`.
- **Report shows a `⚠` warning**: One or more extraction windows or the narrative call failed (rate limit, timeout, or offline provider). The transcript is preserved in SQLite—fix the underlying issue and regenerate the report without losing data:
  ```bash
  # Find meeting IDs (the default first project is ID 1)
  curl http://127.0.0.1:8000/api/projects/1/meetings

  # Rebuild the report for meeting <id>
  curl -X POST http://127.0.0.1:8000/api/meetings/<id>/end
  ```
- **Groq rate limits (`429`)**: Requests automatically retry with exponential backoff and rotate across comma-separated keys in `GROQ_API_KEY`.

---

## Known Limitations & Security

### Known Limitations

- **Windowed open-question scope**: Open questions are evaluated within their slice plus a few trailing lines; a question asked early and answered much later in the meeting can still appear as open.
- **Single-stream speaker attribution**: Browser audio arrives as a single mixed stream, so action-item owners are inferred from spoken names (or the configured speaker label) rather than voice diarization.
- **Chunk boundary clipping**: Chunked live audio uploads can occasionally clip a word at a chunk boundary; uploading a full recording post-meeting avoids this.
- **Model quality varies by hardware/model**: Automated tests cover pipeline behavior using stand-ins; real extraction quality depends on your chosen model and can be measured with `scripts/eval_extraction.py`.

### Security

- Keep `.env` private—it stores your API keys and is excluded by [`.gitignore`](./.gitignore).
- Never zip, commit, or share the project directory with `.env` inside. If a key is accidentally exposed, rotate it immediately in the Groq console.
