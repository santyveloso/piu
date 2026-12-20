import type { CanaryState, Contact } from '../types/canary';

/** Nome provisório da personagem. Muda-se aqui e em mais lado nenhum. */
export const CANARY_NAME = 'Piu';

export const STATE_IMAGE: Record<CanaryState, string> = {
  idle: '/states/idle.webp',
  listening: '/states/listening.webp',
  thinking: '/states/thinking.webp',
  speaking: '/states/speaking.webp',
  reminder: '/states/reminder.webp',
  happy: '/states/happy.webp',
  concerned: '/states/concerned.webp',
  sleeping: '/states/sleeping.webp',
};

/** Animações feitas com scripts/animar.py a partir dos MP4, sem extensão (.mov e .webm).
 * Corpo inteiro: */
export type PiuPose = 'standing' | 'greeting' | 'allDone' | 'reminder' | 'reading';

export const POSES: Record<PiuPose, { animation: string; still: string }> = {
  standing: { animation: '/anim/listening', still: STATE_IMAGE.idle },
  greeting: { animation: '/anim/greeting', still: STATE_IMAGE.happy },
  allDone: { animation: '/anim/all_done', still: STATE_IMAGE.happy },
  reminder: { animation: '/anim/reminder', still: STATE_IMAGE.reminder },
  reading: { animation: '/anim/reading_letter', still: STATE_IMAGE.thinking },
};

/** Só a cabeça, para o círculo do cabeçalho: */
export const AVATAR_ANIMATION: Record<CanaryState, string> = {
  idle: '/anim/avatar/idle',
  listening: '/anim/avatar/listening',
  thinking: '/anim/avatar/thinking',
  speaking: '/anim/avatar/speaking',
  reminder: '/anim/avatar/reminder',
  happy: '/anim/avatar/all_done',
  concerned: '/anim/avatar/concerned',
  sleeping: '/anim/avatar/sleeping',
};

export const READING_AVATAR = '/anim/avatar/reading_letter';

const FAMILY_WORDS = /(filh|net|irm|mari|espos|sobrinh|genro|nora|m[ãa]e|pai|av[óô]|prim|tia|tio|cunhad)/i;

export function isFamily(contact: Contact): boolean {
  return FAMILY_WORDS.test(contact.relationship_label || '');
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export function initials(name: string): string {
  return firstName(name).charAt(0).toUpperCase();
}

const AVATAR_GRADIENTS = [
  'linear-gradient(160deg,#D99273,#B86A4C)',
  'linear-gradient(160deg,#7A9BD6,#4F72B3)',
  'linear-gradient(160deg,#A68BCB,#7D61A8)',
  'linear-gradient(160deg,#7FB59A,#4E8C6D)',
  'linear-gradient(160deg,#E0A95E,#C1843A)',
];

export function avatarBackground(id: number): string {
  return AVATAR_GRADIENTS[Math.abs(id) % AVATAR_GRADIENTS.length];
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/\s+/g, '')}`;
}

/** Tira marcas internas tipo "(demo)" do que a pessoa vê. */
export function cleanTitle(title: string): string {
  return title.replace(/\s*\(demo\)\s*/gi, ' ').trim();
}
