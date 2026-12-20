import type {
  AgendaEvent,
  CallAction,
  CanaryState,
  ChatMessage,
  ChatOption,
  Contact,
  DueReminder,
  FamilyDashboard,
  Reminder,
} from '../types/canary';
import type { Answers, Profile, VoiceStyle } from '../first-day/profile';

export interface ElderOverview {
  reminders: Reminder[];
  due_reminder: DueReminder | null;
  contacts: Contact[];
  events: AgendaEvent[];
}

export interface ChatApiResponse {
  reply: string;
  title?: string | null;
  state: CanaryState;
  options: ChatOption[];
  audio_url?: string | null;
  is_emergency?: boolean;
  call_action?: CallAction | null;
  user_message_id?: string | null;
  canary_message_id?: string | null;
  reminder_log_id?: number | null;
}

export interface VoiceApiResponse extends ChatApiResponse {
  transcript: string;
}

function serializeHistory(messages: ChatMessage[]) {
  return messages.slice(-10).map((msg) => ({
    sender: msg.sender,
    body: msg.body,
  }));
}

export async function fetchMessages(): Promise<ChatMessage[]> {
  const res = await fetch('/api/messages');
  if (!res.ok) throw new Error('Erro ao carregar mensagens.');
  const data = (await res.json()) as { messages: ChatMessage[] };
  return data.messages;
}

export async function fetchElderOverview(): Promise<ElderOverview> {
  const res = await fetch('/api/elder/overview');
  if (!res.ok) throw new Error('Erro ao carregar dados.');
  return (await res.json()) as ElderOverview;
}

export async function markOptionSelected(
  messageId: string,
  optionId: string
): Promise<void> {
  if (!/^\d+$/.test(messageId)) return;
  await fetch(`/api/messages/${messageId}/select`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ option_id: optionId }),
  }).catch(() => {});
}

export async function fetchElderStatus(): Promise<{
  due_reminder: DueReminder | null;
  has_missed_alert: boolean;
  open_alerts_count?: number;
}> {
  const res = await fetch('/api/status');
  if (!res.ok) return { due_reminder: null, has_missed_alert: false, open_alerts_count: 0 };
  return (await res.json()) as {
    due_reminder: DueReminder | null;
    has_missed_alert: boolean;
    open_alerts_count?: number;
  };
}

export async function sendChatMessage(
  message: string,
  history: ChatMessage[]
): Promise<ChatApiResponse> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      history: serializeHistory(history),
    }),
  });
  if (!response.ok) throw new Error('Erro ao falar com o servidor.');
  return (await response.json()) as ChatApiResponse;
}

export async function sendVoiceMessage(
  audioBlob: Blob,
  history: ChatMessage[]
): Promise<VoiceApiResponse> {
  const extension = audioBlob.type.includes('mp4')
    ? 'm4a'
    : audioBlob.type.includes('ogg')
      ? 'ogg'
      : 'webm';

  const formData = new FormData();
  formData.append('audio', audioBlob, `voice.${extension}`);
  formData.append('history', JSON.stringify(serializeHistory(history)));

  const response = await fetch('/api/voice', {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) throw new Error('Erro ao enviar o áudio.');
  return (await response.json()) as VoiceApiResponse;
}

export async function sendImageMessage(file: File): Promise<ChatApiResponse> {
  const formData = new FormData();
  formData.append('image', file, file.name || 'photo.jpg');
  const response = await fetch('/api/image', {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) throw new Error('Erro ao ler a imagem.');
  return (await response.json()) as ChatApiResponse;
}

export async function transcribeAudio(audioBlob: Blob): Promise<string> {
  const extension = audioBlob.type.includes('mp4')
    ? 'm4a'
    : audioBlob.type.includes('ogg')
      ? 'ogg'
      : 'webm';

  const formData = new FormData();
  formData.append('audio', audioBlob, `chunk.${extension}`);

  const response = await fetch('/api/transcribe', {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) return '';
  const data = (await response.json()) as { transcript?: string };
  return (data.transcript || '').trim();
}

export async function confirmReminderLog(
  logId: number
): Promise<ChatApiResponse> {
  const res = await fetch(`/api/reminder-logs/${logId}/confirm`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Erro ao confirmar lembrete.');
  return (await res.json()) as ChatApiResponse;
}

export async function snoozeReminderLog(
  logId: number,
  minutes = 15
): Promise<ChatApiResponse> {
  const res = await fetch(
    `/api/reminder-logs/${logId}/snooze?minutes=${minutes}`,
    { method: 'POST' }
  );
  if (!res.ok) throw new Error('Erro ao adiar lembrete.');
  return (await res.json()) as ChatApiResponse;
}

// --- Perfil (primeiro dia e preferências) ---

async function profileRequest(path: string, method: string, body?: unknown): Promise<Profile> {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error('Não foi possível tratar das preferências.');
  return (await res.json()) as Profile;
}

export function fetchProfile(): Promise<Profile> {
  return profileRequest('/api/profile', 'GET');
}

export function patchProfile(
  changes: Partial<Answers> & { consent?: true; onboarded?: true }
): Promise<Profile> {
  return profileRequest('/api/profile', 'PATCH', changes);
}

export function deleteProfile(): Promise<Profile> {
  return profileRequest('/api/profile', 'DELETE');
}

export function addHelpContact(contact: { name: string; phone: string }): Promise<Profile> {
  return profileRequest('/api/profile/help-contact', 'POST', contact);
}

/** Pede à API para ler um texto em voz alta. Sem `style`, usa a voz que a pessoa escolheu. */
export async function speakText(text: string, style?: VoiceStyle): Promise<string | null> {
  const res = await fetch('/api/speak', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice_style: style }),
  });
  if (!res.ok) return null;
  return ((await res.json()) as { audio_url: string | null }).audio_url;
}

// --- Family panel API ---

function familyHeaders(pin: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'X-Family-Pin': pin,
  };
}

export async function verifyFamilyPin(pin: string): Promise<boolean> {
  const res = await fetch('/api/family/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  return res.ok;
}

export async function fetchFamilyDashboard(
  pin: string
): Promise<FamilyDashboard> {
  const res = await fetch('/api/family/dashboard', {
    headers: { 'X-Family-Pin': pin },
  });
  if (!res.ok) throw new Error('PIN inválido ou erro ao carregar.');
  return (await res.json()) as FamilyDashboard;
}

export async function createReminder(
  pin: string,
  payload: { title: string; time_hhmm: string; notes: string; grace_minutes: number }
): Promise<void> {
  const res = await fetch('/api/family/reminders', {
    method: 'POST',
    headers: familyHeaders(pin),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Erro ao criar lembrete.');
}

export async function deleteReminder(pin: string, id: number): Promise<void> {
  await fetch(`/api/family/reminders/${id}`, {
    method: 'DELETE',
    headers: { 'X-Family-Pin': pin },
  });
}

export async function triggerReminder(pin: string, id: number): Promise<void> {
  await fetch(`/api/family/reminders/${id}/trigger`, {
    method: 'POST',
    headers: { 'X-Family-Pin': pin },
  });
}

export async function createContact(
  pin: string,
  payload: { name: string; relationship_label: string; phone: string; is_emergency: boolean }
): Promise<void> {
  const res = await fetch('/api/family/contacts', {
    method: 'POST',
    headers: familyHeaders(pin),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Erro ao criar contacto.');
}

export async function deleteContact(pin: string, id: number): Promise<void> {
  await fetch(`/api/family/contacts/${id}`, {
    method: 'DELETE',
    headers: { 'X-Family-Pin': pin },
  });
}

export async function createEvent(
  pin: string,
  payload: { title: string; event_date: string; event_time?: string | null; notes: string }
): Promise<void> {
  const res = await fetch('/api/family/events', {
    method: 'POST',
    headers: familyHeaders(pin),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Erro ao criar evento.');
}

export async function deleteEvent(pin: string, id: number): Promise<void> {
  await fetch(`/api/family/events/${id}`, {
    method: 'DELETE',
    headers: { 'X-Family-Pin': pin },
  });
}

export async function resolveAlert(pin: string, id: number): Promise<void> {
  await fetch(`/api/family/alerts/${id}/resolve`, {
    method: 'POST',
    headers: { 'X-Family-Pin': pin },
  });
}
