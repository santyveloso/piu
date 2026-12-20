import getpass
from pathlib import Path
import shutil

from pydantic_settings import BaseSettings, SettingsConfigDict


def _find_bin(name: str, fallback: str) -> str:
    return shutil.which(name) or fallback


def _default_database_url() -> str:
    user = getpass.getuser()
    return f"postgresql+psycopg://{user}@localhost:5432/piu"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = _default_database_url()
    family_pin: str = "1234"
    enable_scheduler: bool = True
    enable_tts_warmup: bool = True

    command_code_bin: str = _find_bin(
        "command-code", str(Path.home() / ".local" / "bin" / "command-code")
    )
    llm_model: str = "deepseek/deepseek-v4.1-flash-ultrafast"
    vision_model: str = "deepseek/deepseek-v4.1-flash"
    llm_timeout_seconds: int = 45

    whisper_bin: str = _find_bin("whisper-cli", "/opt/homebrew/bin/whisper-cli")
    whisper_model: str = str(Path.home() / ".cache" / "whisper" / "ggml-medium.bin")
    ffmpeg_bin: str = _find_bin("ffmpeg", "/opt/homebrew/bin/ffmpeg")

    tts_provider: str = "kokoro"
    tts_speed: float = 1.15
    tts_voice: str = "Joana"
    tts_rate: int = 168

    audio_dir: Path = Path(__file__).resolve().parent.parent / ".tmp_audio"


settings = Settings()
