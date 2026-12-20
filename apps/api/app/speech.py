import subprocess
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from .config import settings

# Como a pessoa pediu para o Piu falar: (multiplicador da velocidade, mais alto?)
VOICE_STYLES: dict[str, tuple[float, bool]] = {
    "normal": (1.0, False),
    "slow": (0.8, False),
    "loud": (1.0, True),
    "slow_loud": (0.8, True),
}
# Sobe o volume e trava os picos, para ficar mais alto sem distorcer.
LOUDER_FILTER = "volume=7dB,alimiter=limit=0.95:level=false"

_kokoro_lock = threading.Lock()
_kokoro_tts: Any | None = None
_kokoro_failed = False


def is_stt_available() -> bool:
    return (
        Path(settings.whisper_bin).exists()
        and Path(settings.whisper_model).exists()
        and Path(settings.ffmpeg_bin).exists()
    )


def _load_kokoro() -> Any | None:
    global _kokoro_tts, _kokoro_failed
    if _kokoro_tts is not None:
        return _kokoro_tts
    if _kokoro_failed:
        return None
    with _kokoro_lock:
        if _kokoro_tts is not None:
            return _kokoro_tts
        if _kokoro_failed:
            return None
        try:
            try:
                from loguru import logger

                logger.disable("tts_eu_pt")
            except Exception:
                pass
            from tts_eu_pt import TTS

            instance = TTS()
            # Trigger first-run G2P/PyTorch init during warmup instead of the first user turn.
            instance.say("Olá.", speed=settings.tts_speed)
            _kokoro_tts = instance
            return _kokoro_tts
        except Exception:
            _kokoro_failed = True
            return None


def warmup_tts() -> None:
    """Preload Kokoro PT-PT weights in the background so the first reply is fast."""
    if settings.tts_provider.lower() != "kokoro":
        return
    threading.Thread(target=_load_kokoro, daemon=True).start()


def active_tts_engine() -> str:
    provider = settings.tts_provider.lower()
    if provider == "none":
        return "none"
    if provider == "kokoro" and not _kokoro_failed:
        try:
            import tts_eu_pt  # noqa: F401

            return "kokoro_eu_pt"
        except ImportError:
            pass
    if Path("/usr/bin/say").exists() and Path(settings.ffmpeg_bin).exists():
        return f"macos_say:{settings.tts_voice}"
    return "none"


def is_tts_available() -> bool:
    return active_tts_engine() != "none"


def transcribe_audio(audio_bytes: bytes, suffix: str = ".webm") -> str:
    if not is_stt_available():
        raise RuntimeError("Transcrição local indisponível (whisper-cli/ffmpeg em falta).")

    with tempfile.TemporaryDirectory(prefix="piu-stt-") as tmp_dir:
        tmp = Path(tmp_dir)
        input_path = tmp / f"input{suffix or '.webm'}"
        wav_path = tmp / "audio.wav"
        input_path.write_bytes(audio_bytes)

        # Convert browser audio (webm/mp4/ogg) to 16kHz mono WAV for whisper.cpp.
        ff = subprocess.run(
            [
                settings.ffmpeg_bin,
                "-y",
                "-i",
                str(input_path),
                "-ar",
                "16000",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                str(wav_path),
            ],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        if ff.returncode != 0 or not wav_path.exists():
            raise RuntimeError("Não foi possível converter o áudio recebido.")

        wh = subprocess.run(
            [
                settings.whisper_bin,
                "-m",
                settings.whisper_model,
                "-l",
                "pt",
                "--no-timestamps",
                "--no-prints",
                "-f",
                str(wav_path),
            ],
            capture_output=True,
            text=True,
            timeout=60,
            check=False,
        )
        if wh.returncode != 0:
            raise RuntimeError("Não foi possível transcrever o áudio.")

        text = " ".join(wh.stdout.strip().split())
        if text in {"[BLANK_AUDIO]", "(música)", "[música]", "..."}:
            return ""
        return text


def _cleanup_old_audio(max_age_seconds: int = 600) -> None:
    if not settings.audio_dir.exists():
        return
    now = time.time()
    for item in settings.audio_dir.glob("*.mp3"):
        try:
            if now - item.stat().st_mtime > max_age_seconds:
                item.unlink()
        except OSError:
            pass


def _convert_to_mp3(source_path: Path, mp3_path: Path, louder: bool) -> bool:
    ff = subprocess.run(
        [
            settings.ffmpeg_bin,
            "-y",
            "-i",
            str(source_path),
            *(["-filter:a", LOUDER_FILTER] if louder else []),
            "-codec:a",
            "libmp3lame",
            "-qscale:a",
            "4",
            str(mp3_path),
        ],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    return ff.returncode == 0 and mp3_path.exists()


def _synthesize_kokoro(text: str, mp3_path: Path, pace: float, louder: bool) -> bool:
    tts = _load_kokoro()
    if tts is None:
        return False
    with tempfile.TemporaryDirectory(prefix="piu-tts-") as tmp_dir:
        wav_path = Path(tmp_dir) / "reply.wav"
        try:
            tts.save(str(wav_path), text, speed=settings.tts_speed * pace)
        except Exception:
            return False
        if not wav_path.exists():
            return False
        return _convert_to_mp3(wav_path, mp3_path, louder)


def _synthesize_macos_say(text: str, mp3_path: Path, pace: float, louder: bool) -> bool:
    if not Path("/usr/bin/say").exists():
        return False
    with tempfile.TemporaryDirectory(prefix="piu-tts-") as tmp_dir:
        aiff_path = Path(tmp_dir) / "reply.aiff"
        say = subprocess.run(
            [
                "/usr/bin/say",
                "-v",
                settings.tts_voice,
                "-r",
                str(round(settings.tts_rate * pace)),
                "-o",
                str(aiff_path),
                text,
            ],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        if say.returncode != 0 or not aiff_path.exists():
            return False
        return _convert_to_mp3(aiff_path, mp3_path, louder)


def synthesize_speech(text: str, voice_style: str | None = None) -> str | None:
    """Generate an MP3 file in PT-PT and return its audio_id, or None if unavailable."""
    pace, louder = VOICE_STYLES[voice_style or "normal"]
    cleaned = text.strip()
    if not cleaned or settings.tts_provider.lower() == "none":
        return None
    if not Path(settings.ffmpeg_bin).exists():
        return None

    settings.audio_dir.mkdir(parents=True, exist_ok=True)
    _cleanup_old_audio()

    audio_id = uuid.uuid4().hex
    mp3_path = settings.audio_dir / f"{audio_id}.mp3"

    if settings.tts_provider.lower() == "kokoro":
        if _synthesize_kokoro(cleaned, mp3_path, pace, louder):
            return audio_id

    if _synthesize_macos_say(cleaned, mp3_path, pace, louder):
        return audio_id

    return None


def get_audio_path(audio_id: str) -> Path | None:
    if not audio_id.isalnum():
        return None
    path = settings.audio_dir / f"{audio_id}.mp3"
    return path if path.exists() else None
