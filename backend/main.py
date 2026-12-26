"""Voice Memory backend.

Endpoints:
  GET    /health                    status server dan konfigurasi Fish Audio
  GET    /personas                  daftar persona dari dataset lokal
  POST   /personas                  unggah sample .wav (+ foto opsional PNG/JPEG/WebP)
  GET    /personas/{id}/avatar      foto persona
  DELETE /personas/{id}             hapus persona, sample, dan foto
  POST   /generate                  {text, persona, model} -> audio dari API TTS

Data disimpan di dataset/<id>/ (sample.wav, avatar.<ext>) dengan metadata di dataset/personas.json.
Lokasi dataset bisa diganti lewat env VM_DATA_DIR (dipakai tes).
"""

from __future__ import annotations

import io
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
DATASET_DIR = Path(os.environ.get("VM_DATA_DIR", BASE_DIR / "dataset"))
META_FILE = DATASET_DIR / "personas.json"
OUTPUT_DIR = BASE_DIR / "output"

MAX_AUDIO_BYTES = 50 * 1024 * 1024
MAX_AVATAR_BYTES = 5 * 1024 * 1024
MIN_SECONDS = 6.0
MAX_TEXT_CHARS = 1000
FISH_BASE_URL = os.environ.get("VM_FISH_BASE_URL", "").rstrip("/")
FISH_API_KEY = os.environ.get("VM_FISH_API_KEY", "")
FISH_VOICE = os.environ.get("VM_FISH_VOICE", "alloy")
FISH_MODELS = {
    "s3-pro": os.environ.get("VM_FISH_MODEL_S3_PRO", "fish-audio-s3-pro"),
    "s2.1-pro": os.environ.get("VM_FISH_MODEL_S2_1_PRO", "fish-audio-s2.1-pro"),
}
MAX_OUTPUT_BYTES = 50 * 1024 * 1024

# Signature file (magic bytes) -> ekstensi yang disimpan
IMAGE_SIGNATURES: list[tuple[bytes, str, str]] = [
    (b"\x89PNG\r\n\x1a\n", "png", "image/png"),
    (b"\xff\xd8\xff", "jpg", "image/jpeg"),
]

app = FastAPI(title="Voice Memory API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?",
    allow_methods=["*"],
    allow_headers=["*"],
)

_lock = threading.Lock()


# ---------- helpers ----------

def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "persona"


def _load_meta() -> list[dict]:
    if not META_FILE.exists():
        return []
    return json.loads(META_FILE.read_text(encoding="utf-8"))


def _save_meta(items: list[dict]) -> None:
    DATASET_DIR.mkdir(parents=True, exist_ok=True)
    META_FILE.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")


def _wav_duration(data: bytes) -> float:
    try:
        with wave.open(io.BytesIO(data), "rb") as w:
            rate = w.getframerate()
            return w.getnframes() / float(rate) if rate else 0.0
    except (wave.Error, EOFError) as exc:
        raise HTTPException(400, "File audio tidak bisa dibaca sebagai WAV PCM yang valid.") from exc


def _detect_image(data: bytes) -> tuple[str, str]:
    """Kembalikan (ekstensi, mime) berdasarkan isi file, bukan nama atau header klien."""
    for sig, ext, mime in IMAGE_SIGNATURES:
        if data.startswith(sig):
            return ext, mime
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp", "image/webp"
    raise HTTPException(400, "Foto harus berformat PNG, JPEG, atau WebP.")


def _find(items: list[dict], persona_id: str) -> dict:
    for item in items:
        if item["id"] == persona_id:
            return item
    raise HTTPException(404, "Persona tidak ditemukan.")


# ---------- schemas ----------

class GenerateRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT_CHARS)
    persona: str = Field(min_length=1)
    model: str = Field(pattern=r"^(s3-pro|s2\.1-pro)$")


# ---------- routes ----------

@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "providerConfigured": bool(FISH_BASE_URL and FISH_API_KEY),
        "models": ["s3-pro", "s2.1-pro"],
        "personas": len(_load_meta()),
    }


@app.get("/personas")
def list_personas() -> list[dict]:
    return _load_meta()


@app.post("/personas", status_code=201)
async def create_persona(
    name: str = Form(..., min_length=1, max_length=40),
    age: int = Form(..., ge=1, le=120),
    notes: str = Form("", max_length=200),
    file: UploadFile = File(...),
    avatar: UploadFile | None = File(None),
) -> dict:
    name = name.strip()
    if not name:
        raise HTTPException(422, "Nama persona wajib diisi.")
    if not (file.filename or "").lower().endswith(".wav"):
        raise HTTPException(400, "Sample suara harus .wav.")

    audio = await file.read(MAX_AUDIO_BYTES + 1)
    if len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Ukuran sample melebihi 50 MB.")
    duration = _wav_duration(audio)
    if duration < MIN_SECONDS:
        raise HTTPException(400, f"Durasi {duration:.1f} dtk terlalu pendek (minimal {MIN_SECONDS:.0f} dtk).")

    photo: bytes | None = None
    photo_ext = ""
    if avatar is not None and avatar.filename:
        photo = await avatar.read(MAX_AVATAR_BYTES + 1)
        if len(photo) > MAX_AVATAR_BYTES:
            raise HTTPException(413, "Ukuran foto melebihi 5 MB.")
        photo_ext, _ = _detect_image(photo)

    with _lock:
        items = _load_meta()
        base = _slugify(name)
        pid, n = base, 2
        existing = {i["id"] for i in items}
        while pid in existing:
            pid = f"{base}-{n}"
            n += 1

        folder = DATASET_DIR / pid
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "sample.wav").write_bytes(audio)
        avatar_path = None
        if photo is not None:
            (folder / f"avatar.{photo_ext}").write_bytes(photo)
            avatar_path = f"/personas/{pid}/avatar"

        record = {
            "id": pid,
            "name": name,
            "age": age,
            "notes": notes.strip(),
            "referenceSeconds": round(duration),
            "createdAt": int(time.time()),
            "avatar": avatar_path,
        }
        items.append(record)
        _save_meta(items)
    return record


@app.get("/personas/{persona_id}/avatar")
def get_avatar(persona_id: str) -> FileResponse:
    persona = _find(_load_meta(), persona_id)
    if not persona.get("avatar"):
        raise HTTPException(404, "Persona ini belum punya foto.")
    folder = DATASET_DIR / persona_id
    matches = sorted(folder.glob("avatar.*"))
    if not matches:
        raise HTTPException(404, "File foto hilang dari dataset.")
    mime = {".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp"}[matches[0].suffix]
    return FileResponse(matches[0], media_type=mime, headers={"Cache-Control": "no-cache"})


@app.delete("/personas/{persona_id}", status_code=204)
def delete_persona(persona_id: str) -> Response:
    with _lock:
        items = _load_meta()
        _find(items, persona_id)
        folder = DATASET_DIR / persona_id
        if folder.exists():
            for f in folder.iterdir():
                f.unlink()
            folder.rmdir()
        _save_meta([i for i in items if i["id"] != persona_id])
    return Response(status_code=204)


@app.post("/generate")
def generate(req: GenerateRequest) -> Response:
    persona = _find(_load_meta(), req.persona)
    if not FISH_BASE_URL or not FISH_API_KEY:
        raise HTTPException(503, "Fish Audio belum dikonfigurasi. Isi VM_FISH_BASE_URL dan VM_FISH_API_KEY di backend.")
    endpoint = FISH_BASE_URL if FISH_BASE_URL.endswith("/audio/speech") else f"{FISH_BASE_URL}/audio/speech"
    payload = json.dumps({
        "model": FISH_MODELS[req.model],
        "input": req.text,
        "voice": FISH_VOICE,
        "response_format": "wav",
    }).encode("utf-8")
    request = urllib.request.Request(
        endpoint,
        data=payload,
        headers={"Authorization": f"Bearer {FISH_API_KEY}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as result:
            data = result.read(MAX_OUTPUT_BYTES + 1)
            media_type = result.headers.get_content_type()
    except urllib.error.HTTPError as exc:
        if exc.code == 401:
            detail = "API key ditolak penyedia TTS. Periksa VM_FISH_API_KEY di backend/.env."
        elif exc.code == 403:
            detail = (
                f"Akses ditolak untuk model '{FISH_MODELS[req.model]}'. Periksa izin API key, akses model pada akun, "
                "dan endpoint provider. Tidak ada model lain yang dicoba."
            )
        elif exc.code == 404:
            detail = "Endpoint atau model TTS tidak ditemukan. Periksa VM_FISH_BASE_URL dan ID model di backend/.env."
        elif exc.code == 429:
            detail = "Penyedia TTS membatasi permintaan (HTTP 429). Tidak ada retry otomatis."
        else:
            detail = f"Penyedia TTS membalas HTTP {exc.code}."
        raise HTTPException(502, detail) from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise HTTPException(502, "Tidak dapat menghubungi penyedia TTS.") from exc
    if len(data) > MAX_OUTPUT_BYTES:
        raise HTTPException(502, "Audio dari penyedia melebihi batas 50 MB.")
    if not media_type.startswith("audio/"):
        raise HTTPException(502, "Penyedia TTS tidak mengembalikan data audio.")
    return Response(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{persona["id"]}.wav"'},
    )
