export type CanaryState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'reminder'
  | 'happy'
  | 'concerned'
  | 'sleeping';

export interface CanaryStateConfig {
  id: CanaryState;
  label: string;
  alt: string;
  imageSrc: string;
}

export interface ChatOption {
  id: string;
  label: string;
}

export interface CallAction {
  name: string;
  phone: string;
}

export interface ChatMessage {
  id: string;
  sender: 'canary' | 'user';
  title?: string | null;
  body: string;
  timestamp?: string;
  options?: ChatOption[];
  selectedOptionId?: string | null;
  audioUrl?: string | null;
  isEmergency?: boolean;
  callAction?: CallAction | null;
  reminderLogId?: number | null;
}

export interface DueReminder {
  log_id: number;
  reminder_id: number;
  title: string;
  time_hhmm: string;
  notes: string;
}

export interface Reminder {
  id: number;
  title: string;
  time_hhmm: string;
  notes: string;
  grace_minutes: number;
  is_active: boolean;
}

export interface Contact {
  id: number;
  name: string;
  relationship_label: string;
  phone: string;
  is_emergency: boolean;
}

export interface AgendaEvent {
  id: number;
  title: string;
  event_date: string;
  event_time: string | null;
  notes: string;
}

export interface ReminderLogItem {
  id: number;
  reminder_id: number;
  reminder_title: string;
  status: 'pending' | 'confirmed' | 'snoozed' | 'missed';
  scheduled_for: string;
  responded_at: string | null;
}

export interface FamilyAlert {
  id: number;
  kind: 'missed_reminder' | 'emergency';
  message: string;
  is_resolved: boolean;
  created_at: string;
}

export interface FamilyDashboard {
  user_name: string;
  reminders: Reminder[];
  contacts: Contact[];
  events: AgendaEvent[];
  logs: ReminderLogItem[];
  alerts: FamilyAlert[];
}

export const CANARY_STATES: readonly CanaryStateConfig[] = [
  {
    id: 'idle',
    label: 'À espera',
    alt: 'O Piu está tranquilo, à espera.',
    imageSrc: '/states/idle.webp',
  },
  {
    id: 'listening',
    label: 'A ouvir',
    alt: 'O Piu está a ouvir com atenção.',
    imageSrc: '/states/listening.webp',
  },
  {
    id: 'thinking',
    label: 'A pensar',
    alt: 'O Piu está a pensar na resposta.',
    imageSrc: '/states/thinking.webp',
  },
  {
    id: 'speaking',
    label: 'A falar',
    alt: 'O Piu está a falar.',
    imageSrc: '/states/speaking.webp',
  },
  {
    id: 'reminder',
    label: 'Lembrete',
    alt: 'O Piu segura a caixa de comprimidos para um lembrete.',
    imageSrc: '/states/reminder.webp',
  },
  {
    id: 'happy',
    label: 'Contente',
    alt: 'O Piu está contente, com as asas abertas.',
    imageSrc: '/states/happy.webp',
  },
  {
    id: 'concerned',
    label: 'Preocupado',
    alt: 'O Piu está ligeiramente preocupado.',
    imageSrc: '/states/concerned.webp',
  },
  {
    id: 'sleeping',
    label: 'A dormir',
    alt: 'O Piu está a dormir.',
    imageSrc: '/states/sleeping.webp',
  },
] as const;

export const CANARY_STATE_MAP: Record<CanaryState, CanaryStateConfig> =
  Object.fromEntries(CANARY_STATES.map((item) => [item.id, item])) as Record<
    CanaryState,
    CanaryStateConfig
  >;
