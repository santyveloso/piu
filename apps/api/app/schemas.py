from typing import Literal
from pydantic import BaseModel, Field

CanaryState = Literal[
    "idle",
    "listening",
    "thinking",
    "speaking",
    "reminder",
    "happy",
    "concerned",
    "sleeping",
]


class HistoryItem(BaseModel):
    sender: Literal["user", "canary"]
    body: str


class ChatOption(BaseModel):
    id: str
    label: str


class CallAction(BaseModel):
    name: str
    phone: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[HistoryItem] = Field(default_factory=list)


class ChatResponse(BaseModel):
    reply: str
    title: str | None = None
    state: CanaryState = "idle"
    options: list[ChatOption] = Field(default_factory=list)
    audio_url: str | None = None
    is_emergency: bool = False
    call_action: CallAction | None = None
    user_message_id: str | None = None
    canary_message_id: str | None = None
    reminder_log_id: int | None = None


class VoiceResponse(ChatResponse):
    transcript: str


class ReminderCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    time_hhmm: str = Field(pattern=r"^\d{2}:\d{2}$")
    notes: str = ""
    grace_minutes: int = Field(default=30, ge=1, le=240)
    is_active: bool = True


class ReminderUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    time_hhmm: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    notes: str | None = None
    grace_minutes: int | None = Field(default=None, ge=1, le=240)
    is_active: bool | None = None


class ContactCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=3, max_length=40)
    relationship_label: str = ""
    is_emergency: bool = False


class ContactUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    relationship_label: str | None = None
    is_emergency: bool | None = None


class EventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    event_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    event_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    notes: str = ""


VoiceStyle = Literal["normal", "slow", "loud", "slow_loud"]
TextSize = Literal["normal", "large", "xlarge"]
InputMode = Literal["voice", "text"]


class ProfileUpdate(BaseModel):
    """Só muda os campos enviados. `null` apaga a resposta."""

    consent: bool | None = None
    onboarded: bool | None = None
    preferred_name: str | None = Field(default=None, max_length=40)
    voice_style: VoiceStyle | None = None
    text_size: TextSize | None = None
    input_mode: InputMode | None = None
    help_contact_id: int | None = None
    wants_invite: bool | None = None


class ProfileResponse(BaseModel):
    has_consent: bool
    onboarded: bool
    preferred_name: str | None
    voice_style: VoiceStyle | None
    text_size: TextSize | None
    input_mode: InputMode | None
    help_contact_id: int | None
    wants_invite: bool | None


class HelpContactCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(pattern=r"^\+?[\d ]{9,20}$")


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=400)
    voice_style: VoiceStyle | None = None


class PinCheckRequest(BaseModel):
    pin: str = Field(min_length=1, max_length=32)


class OptionSelectRequest(BaseModel):
    option_id: str = Field(min_length=1, max_length=80)
