"""Environment defaults and local, user-selected provider settings."""
from __future__ import annotations

import json
import os
import tempfile
from functools import lru_cache
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]

try:
    from dotenv import load_dotenv

    load_dotenv(BASE / '.env')
except Exception:  # python-dotenv is optional
    pass


PROVIDER_FIELDS = {
    'LLM_PROVIDER', 'STT_PROVIDER', 'VISION_PROVIDER', 'GROQ_API_KEY',
    'GROQ_CHAT_MODEL', 'GROQ_TRANSCRIPTION_MODEL', 'GROQ_VISION_MODEL',
    'OLLAMA_MODEL', 'OLLAMA_NUM_CTX', 'OLLAMA_VISION_MODEL', 'WHISPER_MODEL',
}


@lru_cache(maxsize=1)
def _read_settings(directory: Path) -> dict[str, str]:
    try:
        values = json.loads((directory / 'sessionmind-settings.json').read_text(encoding='utf-8'))
    except FileNotFoundError:
        return {}
    if not isinstance(values, dict) or not all(isinstance(v, str) for v in values.values()):
        raise ValueError('Invalid SessionMind settings file')
    return {k: v for k, v in values.items() if k in PROVIDER_FIELDS}


def settings() -> dict[str, str]:
    return _read_settings(data_dir()).copy()


def save_settings(values: dict[str, str]) -> None:
    """Caller holds the provider lock. A partial write must never replace a working file."""
    directory = data_dir()
    directory.mkdir(parents=True, exist_ok=True)
    temp = tempfile.NamedTemporaryFile(dir=directory, prefix='.sessionmind-settings-', mode='w',
                                       encoding='utf-8', delete=False)
    path = Path(temp.name)
    try:
        with temp as f:
            json.dump(values, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(path, directory / 'sessionmind-settings.json')
    finally:
        path.unlink(missing_ok=True)
    _read_settings.cache_clear()


def env(name: str, default: str = '') -> str:
    v = _read_settings(data_dir()).get(name) if name in PROVIDER_FIELDS else None
    if v is None:
        v = os.getenv(name)
    return default if v is None or not v.strip() else v.strip()


def env_int(name: str, default: int) -> int:
    try:
        return int(env(name, str(default)))
    except ValueError:
        return default


def env_float(name: str, default: float) -> float:
    try:
        return float(env(name, str(default)))
    except ValueError:
        return default


def env_list(name: str) -> list[str]:
    return [x.strip() for x in env(name).split(',') if x.strip()]


def data_dir() -> Path:
    return Path(env('DATA_DIR', str(BASE / 'data'))).expanduser()


def media_dir() -> Path:
    return data_dir() / 'media'


def db_path() -> Path:
    return data_dir() / 'sessionmind.db'


def rel_to_base(p: Path) -> str:
    """Path stored in the DB: relative to the project when possible (keeps old databases valid)."""
    try:
        return str(Path(p).resolve().relative_to(BASE))
    except ValueError:
        return str(Path(p).resolve())
