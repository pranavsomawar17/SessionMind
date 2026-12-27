"""Turning uploaded audio chunks into transcript rows."""
from __future__ import annotations

import time
import uuid
from pathlib import Path

from .. import config, db
from ..providers import get_stt
from .audio import extract_wav

LIVE_SOURCE = 'live'
GENERIC_SPEAKER = 'Meeting Speaker'


def parse_ts(v, fallback=0.0) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return fallback


def save_transcript(mid: int, text: str, ts: float, speaker: str = GENERIC_SPEAKER, source: str = LIVE_SOURCE):
    text = (text or '').strip()
    if not text:
        return None
    with db.session() as c:
        return _insert_line(c, mid, text, ts, speaker, source)


def _insert_line(c, mid, text, ts, speaker, source):
    cur = c.execute('INSERT INTO transcript(meeting_id,speaker,text,timestamp,source) VALUES(?,?,?,?,?)',
                    (mid, speaker, text, ts, source))
    return dict(c.execute('SELECT * FROM transcript WHERE id=?', (cur.lastrowid,)).fetchone())


def ingest_audio_chunk(mid: int, data: bytes, filename: str | None, started_at: float | None,
                       speaker: str | None, chunk_id: str | None = None) -> dict:
    """Decode one browser audio chunk, transcribe it and store the lines."""
    duplicate = {'ok': True, 'duplicate': True, 'segments': []}
    if chunk_id:
        with db.session() as c:
            if c.execute('SELECT 1 FROM audio_chunks WHERE meeting_id=? AND chunk_id=?', (mid, chunk_id)).fetchone():
                return duplicate
    ext = Path(filename or 'capture.webm').suffix.lower() or '.webm'
    media = config.media_dir()
    media.mkdir(parents=True, exist_ok=True)
    src = media / f'{mid}_{int(time.time() * 1000)}_{uuid.uuid4().hex[:6]}{ext}'
    src.write_bytes(data)
    wav = None
    try:
        wav = extract_wav(src)
        result = get_stt().transcribe(wav)
        base = started_at or time.time() - float(result.get('duration') or 0)
        label = (speaker or '').strip() or GENERIC_SPEAKER
        created = []
        segments = result.get('segments') or [{'text': result.get('text')}]
        with db.session() as c:
            # Commit the receipt and every segment together, including concurrent retries.
            if chunk_id:
                receipt = c.execute('INSERT OR IGNORE INTO audio_chunks(meeting_id, chunk_id) VALUES(?,?)', (mid, chunk_id))
                if not receipt.rowcount:
                    return duplicate
            for segment in segments:
                text = (segment.get('text') or '').strip()
                if text:
                    ts = base + parse_ts(segment.get('start'))
                    created.append(_insert_line(c, mid, text, ts, label, LIVE_SOURCE))
        return {'ok': True, 'text': result.get('text', ''), 'segments': created}
    finally:
        for p in (src, wav):
            if p:
                p.unlink(missing_ok=True)
