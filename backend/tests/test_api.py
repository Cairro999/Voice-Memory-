import io
import json
import struct
import wave

import pytest
from fastapi.testclient import TestClient

import main


def make_wav(seconds: float, rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"\x00\x00" * int(rate * seconds))
    return buf.getvalue()


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF" + struct.pack("<I", 20) + b"WEBPVP8 " + b"\x00" * 12


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DATASET_DIR", tmp_path / "dataset")
    monkeypatch.setattr(main, "META_FILE", tmp_path / "dataset" / "personas.json")
    monkeypatch.setattr(main, "OUTPUT_DIR", tmp_path / "output")
    return TestClient(main.app)


def upload(client, name="Ibu", age="48", seconds=8, avatar=None, avatar_name="foto.png", notes="Lembut"):
    files = {"file": ("sample.wav", make_wav(seconds), "audio/wav")}
    if avatar is not None:
        files["avatar"] = (avatar_name, avatar, "image/png")
    return client.post("/personas", data={"name": name, "age": age, "notes": notes}, files=files)


def test_health_reports_xtts_state(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["personas"] == 0
    assert body["models"] == ["s3-pro", "s2.1-pro"]
    assert "apiKey" not in body


def test_empty_list(client):
    assert client.get("/personas").json() == []


def test_create_persona_without_avatar(client):
    r = upload(client)
    assert r.status_code == 201
    body = r.json()
    assert body["id"] == "ibu"
    assert body["name"] == "Ibu"
    assert body["age"] == 48
    assert body["referenceSeconds"] == 8
    assert body["avatar"] is None
    assert client.get("/personas").json()[0]["id"] == "ibu"


def test_create_persona_with_png_avatar_and_serve_it(client):
    r = upload(client, avatar=PNG)
    assert r.status_code == 201
    assert r.json()["avatar"] == "/personas/ibu/avatar"
    img = client.get("/personas/ibu/avatar")
    assert img.status_code == 200
    assert img.headers["content-type"] == "image/png"
    assert img.content == PNG


@pytest.mark.parametrize("data,mime", [(JPEG, "image/jpeg"), (WEBP, "image/webp")])
def test_jpeg_and_webp_avatars(client, data, mime):
    r = upload(client, avatar=data, avatar_name="foto.bin")
    assert r.status_code == 201
    assert client.get("/personas/ibu/avatar").headers["content-type"] == mime


def test_avatar_must_match_image_signature_not_filename(client):
    r = upload(client, avatar=b"bukan gambar sama sekali", avatar_name="foto.png")
    assert r.status_code == 400
    assert "PNG, JPEG, atau WebP" in r.json()["detail"]
    assert client.get("/personas").json() == []


def test_avatar_too_large(client):
    big = PNG + b"\x00" * (main.MAX_AVATAR_BYTES)
    r = upload(client, avatar=big)
    assert r.status_code == 413


def test_audio_must_be_wav(client):
    r = client.post(
        "/personas",
        data={"name": "Ibu", "age": "48"},
        files={"file": ("sample.mp3", b"ID3", "audio/mpeg")},
    )
    assert r.status_code == 400


def test_audio_too_short(client):
    r = upload(client, seconds=2)
    assert r.status_code == 400
    assert "terlalu pendek" in r.json()["detail"]


def test_corrupt_wav_rejected(client):
    r = client.post(
        "/personas",
        data={"name": "Ibu", "age": "48"},
        files={"file": ("rusak.wav", b"RIFF0000WAVEjunk", "audio/wav")},
    )
    assert r.status_code == 400


def test_invalid_age_and_empty_name(client):
    assert upload(client, age="0").status_code == 422
    assert upload(client, name="   ").status_code == 422


def test_duplicate_names_get_unique_ids(client):
    assert upload(client).json()["id"] == "ibu"
    assert upload(client).json()["id"] == "ibu-2"


def test_avatar_404_when_persona_has_none(client):
    upload(client)
    assert client.get("/personas/ibu/avatar").status_code == 404
    assert client.get("/personas/tidak-ada/avatar").status_code == 404


def test_delete_removes_files_and_metadata(client):
    upload(client, avatar=PNG)
    folder = main.DATASET_DIR / "ibu"
    assert folder.exists()
    assert client.delete("/personas/ibu").status_code == 204
    assert not folder.exists()
    assert client.get("/personas").json() == []


def test_delete_unknown_persona_404(client):
    assert client.delete("/personas/tidak-ada").status_code == 404


def test_generate_unknown_persona_404(client):
    r = client.post("/generate", json={"text": "halo", "persona": "tidak-ada", "model": "s3-pro"})
    assert r.status_code == 404


def test_generate_rejects_empty_and_too_long_text(client):
    upload(client)
    assert client.post("/generate", json={"text": "", "persona": "ibu", "model": "s3-pro"}).status_code == 422
    too_long = "a" * (main.MAX_TEXT_CHARS + 1)
    assert client.post("/generate", json={"text": too_long, "persona": "ibu", "model": "s3-pro"}).status_code == 422


def test_generate_rejects_unknown_model(client):
    upload(client)
    r = client.post("/generate", json={"text": "halo", "persona": "ibu", "model": "another-model"})
    assert r.status_code == 422


def test_generate_without_config_never_calls_provider(client, monkeypatch):
    upload(client)
    monkeypatch.setattr(main, "FISH_BASE_URL", "")
    monkeypatch.setattr(main, "FISH_API_KEY", "")

    def should_not_call(*args, **kwargs):
        raise AssertionError("must not call provider without explicit credentials")

    monkeypatch.setattr(main.urllib.request, "urlopen", should_not_call)
    r = client.post("/generate", json={"text": "halo", "persona": "ibu", "model": "s3-pro"})
    assert r.status_code == 503
    assert "VM_FISH_BASE_URL" in r.json()["detail"]


def test_generate_calls_configured_provider_with_selected_model(client, monkeypatch):
    upload(client)
    monkeypatch.setattr(main, "FISH_BASE_URL", "https://tts.example/v1")
    monkeypatch.setattr(main, "FISH_API_KEY", "test-secret")
    calls = {}

    class Headers:
        def get_content_type(self):
            return "audio/wav"

    class Result:
        headers = Headers()

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self, size):
            return make_wav(1)

    def fake_urlopen(request, timeout):
        calls["url"] = request.full_url
        calls["headers"] = request.headers
        calls["payload"] = json.loads(request.data)
        calls["timeout"] = timeout
        return Result()

    monkeypatch.setattr(main.urllib.request, "urlopen", fake_urlopen)
    r = client.post("/generate", json={"text": "halo", "persona": "ibu", "model": "s2.1-pro"})
    assert r.status_code == 200
    assert r.headers["content-type"] == "audio/wav"
    assert calls["url"] == "https://tts.example/v1/audio/speech"
    assert calls["headers"]["Authorization"] == "Bearer test-secret"
    assert calls["payload"] == {
        "model": main.FISH_MODELS["s2.1-pro"],
        "input": "halo",
        "voice": main.FISH_VOICE,
        "response_format": "wav",
    }
    assert calls["timeout"] == 120


def test_generate_provider_error_does_not_expose_provider_body(client, monkeypatch):
    upload(client)
    monkeypatch.setattr(main, "FISH_BASE_URL", "https://tts.example/v1")
    monkeypatch.setattr(main, "FISH_API_KEY", "test-secret")

    def fail(*args, **kwargs):
        raise main.urllib.error.HTTPError("https://tts.example", 401, "Unauthorized", {}, io.BytesIO(b"secret details"))

    monkeypatch.setattr(main.urllib.request, "urlopen", fail)
    r = client.post("/generate", json={"text": "halo", "persona": "ibu", "model": "s3-pro"})
    assert r.status_code == 502
    assert "secret details" not in r.text


def test_generate_403_explains_access_denial_without_retrying_another_model(client, monkeypatch):
    upload(client)
    monkeypatch.setattr(main, "FISH_BASE_URL", "https://tts.example/v1")
    monkeypatch.setattr(main, "FISH_API_KEY", "test-secret")
    monkeypatch.setitem(main.FISH_MODELS, "s3-pro", "fish-audio/s3-pro:free")
    calls = []

    def forbidden(request, timeout):
        calls.append(request)
        raise main.urllib.error.HTTPError(request.full_url, 403, "Forbidden", {}, io.BytesIO(b"provider details"))

    monkeypatch.setattr(main.urllib.request, "urlopen", forbidden)
    r = client.post("/generate", json={"text": "halo", "persona": "ibu", "model": "s3-pro"})
    assert r.status_code == 502
    assert "fish-audio/s3-pro:free" in r.json()["detail"]
    assert "Tidak ada model lain yang dicoba" in r.json()["detail"]
    assert "provider details" not in r.text
    assert len(calls) == 1
