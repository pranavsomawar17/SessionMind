# SessionMind

AI meeting intelligence that captures live browser meetings or uploaded recordings and builds structured, evidence-backed reports — in the cloud (**Groq**) or 100% locally (**Ollama + Whisper**).

![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-F55036?style=for-the-badge)
![Ollama](https://img.shields.io/badge/Ollama-000000?style=for-the-badge&logo=ollama&logoColor=white)
![Whisper](https://img.shields.io/badge/Whisper-412991?style=for-the-badge&logo=openai&logoColor=white)
![FFmpeg](https://img.shields.io/badge/FFmpeg-007808?style=for-the-badge&logo=ffmpeg&logoColor=white)

---

## Demo

[![SessionMind Demo Preview](./examples/demo_preview.gif)](./demo.mp4)

> **Full demo video:** [Watch or download `demo.mp4`](./demo.mp4)
>
> **Sample generated report:** [Read on GitHub (`demo_report.md`)](./examples/demo_report.md) · [HTML export (`demo_report.html`)](./examples/demo_report.html) · [Word export (`demo_report.docx`)](./examples/demo_report.docx)

---

## How It Works

```mermaid
flowchart LR
    A["Screen + System Audio<br/>or Recording / .pptx"] --> B["FFmpeg + Speech-to-Text<br/>(Groq / Local Whisper)"]
    A -.->|"Every 30s (optional)"| V["Vision OCR<br/>(Groq / Ollama)"]
    B --> C["Live Transcript & Insights<br/>(Tasks · Decisions · Questions)"]
    V -.-> C
    C --> D["Report Generator<br/>(Summary · Mind Map · .docx · .html)"]
```

- **Live capture**: Shares a meeting tab/window with system audio in Chrome/Chromium, transcribes audio chunks in real time, and captures screenshots every 30s (with optional vision OCR for captions/slides).
- **Live insights**: Detects action items, decisions, open questions, and the current topic every 20s with **Confirm** / **Dismiss** controls.
- **Post-meeting uploads**: Attach a recorded audio/video file (optionally replacing the live transcript) and/or a PowerPoint `.pptx` deck before generating the report.
- **Reports & history**: Generates an in-app report with a mind map, plus downloadable **Word (`.docx`)** and **HTML (`.html`)** files, stored in SQLite with cross-meeting context and transcript search.

---

## Quick Start

**Requirements:** Python 3.10+, FFmpeg (`sudo dnf install ffmpeg` · `sudo apt install ffmpeg` · `brew install ffmpeg`), and Chrome/Chromium.

```bash
./run.sh
```

This creates `venv`, installs dependencies, copies `.env.example` to `.env`, and opens the app at **http://127.0.0.1:8000**. Check the header status chip to verify your setup.

### Option A: Cloud (Groq — default)

Add your key to `.env` (supports comma-separated keys for automatic rate-limit rotation):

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
3. Configure `.env` and restart `./run.sh`:
   ```env
   LLM_PROVIDER=ollama
   STT_PROVIDER=whisper          # or faster_whisper
   VISION_PROVIDER=auto          # off locally unless OLLAMA_VISION_MODEL is set
   WHISPER_MODEL=small
   WHISPER_LANGUAGE=en
   ```

You can also mix modes (e.g., `STT_PROVIDER=faster_whisper` locally with `LLM_PROVIDER=groq`).

---

## Using SessionMind

1. **Select or create a Project** (links related meetings for *"Changes From Previous Meeting"* and search).
2. Enter a **Meeting title** and optional **Speaker label**, then click **Start AI Meeting**.
3. Click **Share Meeting Screen + Audio**, pick your meeting window/tab, and enable **Share audio**.
4. Watch the live **Transcript** and triage **Live insights** (**Confirm** / **Dismiss**).
5. Optionally attach a **Recorded video/audio** file or **Slides (`.pptx`)**, then click **End & Generate Report** to view or download `.docx` / `.html`.

---

## Key Configuration (`.env`)

All options are documented in [`.env.example`](./.env.example).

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
- **Report failed or shows `⚠`**: Keep your transcript safe and regenerate via `curl -X POST http://127.0.0.1:8000/api/meetings/<id>/end`.
- **Groq rate limits**: Add multiple comma-separated keys to `GROQ_API_KEY`.
