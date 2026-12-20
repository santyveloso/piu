import type { Contact } from '../types/canary';

/** O que a pessoa respondeu no primeiro dia. `null` = não respondeu. */
export type VoiceStyle = 'normal' | 'slow' | 'loud' | 'slow_loud';
export type TextSize = 'normal' | 'large' | 'xlarge';
export type InputMode = 'voice' | 'text';

export interface Answers {
  preferred_name: string | null;
  voice_style: VoiceStyle | null;
  text_size: TextSize | null;
  input_mode: InputMode | null;
  help_contact_id: number | null;
  wants_invite: boolean | null;
}

export interface Profile extends Answers {
  has_consent: boolean;
  onboarded: boolean;
}

/** Resposta ainda por guardar. `newContact` é alguém que ainda não está nos contactos. */
export type Draft = Partial<Answers> & { newContact?: { name: string; phone: string } };

export type QuestionId = 'name' | 'voice' | 'text' | 'input' | 'help' | 'invite';

interface QuestionInfo {
  id: QuestionId;
  /** Campo do perfil que esta pergunta preenche. */
  field: keyof Answers;
  /** Nome curto, para a lista de preferências. */
  label: string;
  title: string;
  hint: string;
}

export const QUESTIONS: QuestionInfo[] = [
  {
    id: 'name',
    field: 'preferred_name',
    label: 'O seu nome',
    title: 'Como quer que lhe chame?',
    hint: 'Por exemplo: Maria, ou Sr. António.',
  },
  {
    id: 'voice',
    field: 'voice_style',
    label: 'A minha voz',
    title: 'Como prefere ouvir-me?',
    hint: 'Toque numa opção para ouvir como fica.',
  },
  {
    id: 'text',
    field: 'text_size',
    label: 'Tamanho da letra',
    title: 'Que letra lê melhor?',
    hint: 'A letra muda logo, para ver como fica.',
  },
  {
    id: 'input',
    field: 'input_mode',
    label: 'Falar ou escrever',
    title: 'Prefere falar ou escrever?',
    hint: 'Pode sempre fazer as duas coisas.',
  },
  {
    id: 'help',
    field: 'help_contact_id',
    label: 'Se precisar de ajuda',
    title: 'Quem quer chamar se precisar de ajuda?',
    hint: 'Numa aflição, mostro logo o botão para ligar a esta pessoa.',
  },
  {
    id: 'invite',
    field: 'wants_invite',
    label: 'Convidar alguém',
    title: 'Quer convidar alguém de confiança?',
    hint: 'Os convites ainda não estão prontos. Por agora, só guardo a sua vontade.',
  },
];

export interface Choice<T> {
  value: T;
  label: string;
  hint?: string;
}

export const VOICE_CHOICES: Choice<VoiceStyle>[] = [
  { value: 'normal', label: 'Assim está bem' },
  { value: 'slow', label: 'Mais devagar' },
  { value: 'loud', label: 'Mais alto' },
  { value: 'slow_loud', label: 'Mais devagar e mais alto' },
];

export const TEXT_CHOICES: Choice<TextSize>[] = [
  { value: 'normal', label: 'Assim está bem' },
  { value: 'large', label: 'Maior' },
  { value: 'xlarge', label: 'Ainda maior' },
];

export const INPUT_CHOICES: Choice<InputMode>[] = [
  { value: 'voice', label: 'Falar', hint: 'Carrego num botão grande e falo. O Piu responde em voz alta.' },
  { value: 'text', label: 'Escrever', hint: 'Escrevo e leio as respostas. Só ouço se quiser.' },
];

export const INVITE_CHOICES: Choice<boolean>[] = [
  { value: true, label: 'Sim, quero' },
  { value: false, label: 'Agora não' },
];

function labelOf<T>(choices: Choice<T>[], value: T | null): string | null {
  return choices.find((choice) => choice.value === value)?.label ?? null;
}

/** A resposta guardada, por palavras, ou `null` se não respondeu. */
export function describeAnswer(id: QuestionId, profile: Profile, contacts: Contact[]): string | null {
  switch (id) {
    case 'name':
      return profile.preferred_name;
    case 'voice':
      return profile.voice_style === 'normal' ? 'Normal' : labelOf(VOICE_CHOICES, profile.voice_style);
    case 'text':
      return profile.text_size === 'normal' ? 'Normal' : labelOf(TEXT_CHOICES, profile.text_size);
    case 'input':
      return labelOf(INPUT_CHOICES, profile.input_mode);
    case 'help':
      return contacts.find((c) => c.id === profile.help_contact_id)?.name ?? null;
    case 'invite':
      return labelOf(INVITE_CHOICES, profile.wants_invite);
  }
}

/** Há uma resposta completa para guardar? */
export function isReady(draft: Draft): boolean {
  if (draft.newContact) {
    const digits = draft.newContact.phone.replace(/\D/g, '');
    return draft.newContact.name.trim() !== '' && digits.length >= 9 && digits.length <= 15;
  }
  if (typeof draft.preferred_name === 'string') return draft.preferred_name.trim() !== '';
  return Object.keys(draft).length > 0;
}

/** Muda a letra de toda a app: os tamanhos no CSS estão em `rem`. */
export function applyTextSize(size: TextSize | null | undefined) {
  document.documentElement.dataset.text = size ?? 'normal';
}
