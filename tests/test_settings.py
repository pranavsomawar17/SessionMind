import pytest
from fastapi.testclient import TestClient

from app import config, providers
from app.main import app
from app.providers import groq, ollama


@pytest.fixture
def client():
    with TestClient(app, base_url='http://127.0.0.1', client=('127.0.0.1', 50123)) as c:
        yield c


def test_key_is_write_only_persistent_and_removable(client, monkeypatch):
    monkeypatch.setenv('GROQ_API_KEY', 'environment-value')
    original = providers.get_llm()
    assert client.get('/api/settings').json()['has_key']
    reply = client.patch('/api/settings', json={'groq_api_key': 'local-test-value', 'groq_chat_model': 'vendor/custom'})
    assert reply.status_code == 200 and reply.json()['has_saved_key']
    assert 'local-test-value' not in reply.text
    assert 'environment-value' not in reply.text
    assert (config.data_dir() / 'sessionmind-settings.json').stat().st_mode & 0o077 == 0
    assert providers.get_llm() is not original
    assert providers.get_llm()._model_for('test') == 'vendor/custom'
    config._read_settings.cache_clear()
    providers.reset()
    assert groq.api_keys() == ['local-test-value']
    assert providers.get_llm().model == 'vendor/custom'
    assert 'local-test-value' not in client.get('/api/status').text
    assert 'local-test-value' not in client.get('/api/settings').text
    client.patch('/api/settings', json={'groq_api_key': '', 'groq_transcription_model': 'new-speech'})
    assert groq.api_keys() == ['local-test-value']
    assert providers.get_stt().model == 'new-speech'
    client.patch('/api/settings', json={'remove_saved_key': True})
    assert groq.api_keys() == ['environment-value']


def test_local_settings_update_all_engines_without_a_key(client, monkeypatch):
    monkeypatch.setattr(ollama, 'installed_models', lambda: ['local:7b'])
    assert client.get('/api/settings/ollama-models').json()['models'] == ['local:7b']
    result = client.patch('/api/settings', json={
        'llm_provider': 'ollama', 'ollama_model': 'local:7b', 'ollama_num_ctx': '4096',
        'stt_provider': 'faster_whisper', 'whisper_model': 'tiny', 'vision_provider': 'auto',
    })
    assert result.status_code == 200 and not result.json()['has_key']
    assert providers.get_llm().model == 'local:7b' and providers.get_llm().num_ctx == 4096
    assert providers.get_stt().name == 'faster_whisper' and providers.get_stt().model == 'tiny'
    assert client.get('/api/status').json()['local']
    client.patch('/api/settings', json={'vision_provider': 'groq'})
    assert not client.get('/api/status').json()['local']


def test_invalid_settings_are_atomic_and_never_echo_secrets(client):
    for invalid in ({'llm_provider': 'other'}, {'ollama_model': '../bad'}, {'ollama_num_ctx': 20},
                    {'ollama_url': 'https://example.com'}, {'groq_chat_model': ''}):
        reply = client.patch('/api/settings', json={**invalid, 'groq_api_key': 'test-secret'})
        assert reply.status_code == 422 and 'test-secret' not in reply.text
    assert not config.settings()
    reply = client.patch('/api/settings', json={'groq_api_key': 'a\nb'})
    assert reply.status_code == 422


def test_cross_site_settings_write_rejected(client):
    for headers in ({'origin': 'https://example.org'}, {'host': 'example.org'}):
        assert client.patch('/api/settings', headers=headers, json={'llm_provider': 'ollama'}).status_code == 403
    assert not config.settings()
