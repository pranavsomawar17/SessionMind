"""Single-user settings API for the local app and future browser clients."""
from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, SecretStr, ValidationError

from .. import config, providers
from ..providers import groq, ollama
from ..providers.base import ProviderError


def require_local(request: Request):
    hosts = {'127.0.0.1', '::1', 'localhost'}
    origin = request.headers.get('origin')
    if not request.client or request.client.host not in hosts or request.url.hostname not in hosts:
        raise HTTPException(403, 'Manage AI settings on the local SessionMind server.')
    if origin and origin != str(request.base_url).rstrip('/'):
        raise HTTPException(403, 'Open Settings in SessionMind.')


router = APIRouter(prefix='/api/settings', dependencies=[Depends(require_local)])
ModelName = Annotated[str, Field(min_length=1, max_length=160, pattern=r'^[a-zA-Z0-9][a-zA-Z0-9_./:+-]*$')]


class SettingsUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)

    llm_provider: Literal['groq', 'ollama'] | None = None
    stt_provider: Literal['groq', 'whisper', 'faster_whisper'] | None = None
    vision_provider: Literal['auto', 'none', 'groq', 'ollama'] | None = None
    groq_chat_model: ModelName | None = None
    groq_transcription_model: ModelName | None = None
    groq_vision_model: ModelName | Literal[''] | None = None
    ollama_model: ModelName | None = None
    ollama_num_ctx: int | None = Field(None, ge=4096, le=131072)
    ollama_vision_model: ModelName | Literal[''] | None = None
    whisper_model: ModelName | None = None
    groq_api_key: SecretStr | None = None
    remove_saved_key: bool = False


@router.get('')
def current():
    return {
        'llm_provider': providers.llm_choice(),
        'stt_provider': providers.stt_choice(),
        'vision_provider': 'auto' if config.env('VISION_PROVIDER', 'auto').lower() == 'auto'
                           else providers.vision_choice(),
        'groq_chat_model': config.env('GROQ_CHAT_MODEL', 'llama-3.3-70b-versatile'),
        'groq_transcription_model': config.env('GROQ_TRANSCRIPTION_MODEL', 'whisper-large-v3-turbo'),
        'groq_vision_model': config.env('GROQ_VISION_MODEL'),
        'ollama_model': config.env('OLLAMA_MODEL', 'qwen2.5:7b-instruct'),
        'ollama_num_ctx': config.env_int('OLLAMA_NUM_CTX', 4096),
        'ollama_vision_model': config.env('OLLAMA_VISION_MODEL'),
        'whisper_model': config.env('WHISPER_MODEL', 'small'),
        'has_key': bool(groq.api_keys()),
        'has_saved_key': 'GROQ_API_KEY' in config.settings(),
    }


@router.get('/ollama-models')
def local_models():
    try:
        return {'models': ollama.installed_models()}
    except ProviderError as exc:
        raise HTTPException(503, str(exc)) from exc


@router.patch('', openapi_extra={
    'requestBody': {'required': True, 'content': {'application/json': {'schema': SettingsUpdate.model_json_schema()}}},
})
async def update(request: Request):
    # FastAPI's default validation response can contain the raw input, including a key.
    try:
        data = SettingsUpdate.model_validate_json(await request.body())
    except ValidationError:
        raise HTTPException(422, 'Check the provider and model names in Settings.') from None
    changes = {k.upper(): str(v) if v is not None else None for k, v in data.model_dump(
        exclude_unset=True, exclude={'groq_api_key', 'remove_saved_key'}).items()}
    key = data.groq_api_key.get_secret_value().strip() if data.groq_api_key else ''
    if key:
        if data.remove_saved_key or len(key) > 4096 or not key.isascii() or not key.isprintable() or ' ' in key:
            raise HTTPException(422, 'Enter a valid Groq API key.')
        changes['GROQ_API_KEY'] = key
    elif data.remove_saved_key:
        changes['GROQ_API_KEY'] = None
    if changes:
        try:
            providers.configure(changes)
        except OSError:
            raise HTTPException(500, 'Could not save settings. Check the data directory permissions.') from None
    return current()
