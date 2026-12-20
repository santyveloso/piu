import type { CanaryState } from '../types/canary';
import type { InputMode } from '../first-day/profile';
import { Icon, type IconName } from './Icon';

interface Turn {
  text: string;
  /** Cor: a vez da pessoa, o Piu a ouvir, ou o Piu ocupado. */
  tone: 'yours' | 'listening' | 'busy' | 'quiet';
  sign: IconName | 'waves' | 'dots' | null;
}

const TURNS: Partial<Record<CanaryState, Turn>> = {
  listening: { text: 'Estou a ouvir', tone: 'listening', sign: 'waves' },
  thinking: { text: 'Estou a pensar', tone: 'busy', sign: 'dots' },
  speaking: { text: 'Estou a falar', tone: 'busy', sign: 'speaker' },
  reminder: { text: 'Tem um lembrete', tone: 'listening', sign: 'clock' },
};

const READING: Turn = { text: 'Estou a ler', tone: 'busy', sign: 'dots' };
const QUIET: Turn = { text: 'Estou aqui', tone: 'quiet', sign: null };
const YOURS: Record<InputMode, Turn> = {
  voice: { text: 'Pode falar', tone: 'yours', sign: 'mic' },
  text: { text: 'Pode escrever', tone: 'yours', sign: 'pencil' },
};

interface TurnPillProps {
  state: CanaryState;
  isReading?: boolean;
  /** Na conversa, quando o Piu não está ocupado, é a vez da pessoa: de falar ou de escrever. */
  yourTurn?: InputMode;
}

/** Diz sempre de quem é a vez: por palavras, por cor e por um sinal que mexe. */
export function TurnPill({ state, isReading = false, yourTurn }: TurnPillProps) {
  const { text, tone, sign } = isReading ? READING : (TURNS[state] ?? (yourTurn ? YOURS[yourTurn] : QUIET));
  return (
    <span className={`pu-turn pu-turn--${tone}`} role="status">
      {sign === 'waves' || sign === 'dots' ? (
        <span className={`pu-turn-${sign}`} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : (
        sign && <Icon name={sign} size={18} strokeWidth={2.4} />
      )}
      {text}
    </span>
  );
}
