import type { CanaryState } from '../types/canary';
import type { InputMode } from '../first-day/profile';
import { Icon } from './Icon';
import { PiuAvatar } from './PiuArt';
import { CANARY_NAME } from './piu';
import { TurnPill } from './TurnPill';

interface AppHeaderProps {
  state: CanaryState;
  isReading: boolean;
  yourTurn?: InputMode;
  onOpenMenu: () => void;
  onOpenProfile: () => void;
}

export function AppHeader({ state, isReading, yourTurn, onOpenMenu, onOpenProfile }: AppHeaderProps) {
  const isActive = isReading || state === 'listening' || state === 'thinking' || state === 'speaking';
  return (
    <header className="pu-header">
      <button type="button" className="pu-icon-btn" aria-label="Abrir menu" onClick={onOpenMenu}>
        <Icon name="menu" size={28} strokeWidth={2.2} />
      </button>

      <button
        type="button"
        className="pu-who"
        aria-label={`Ver o perfil do ${CANARY_NAME}`}
        onClick={onOpenProfile}
      >
        <span className={`pu-avatar${isActive ? ' pu-avatar--active' : ''}`}>
          <PiuAvatar state={state} isReading={isReading} />
        </span>
        <span className="pu-who-text">
          <span className="pu-who-name">{CANARY_NAME}</span>
          <TurnPill state={state} isReading={isReading} yourTurn={yourTurn} />
        </span>
      </button>
    </header>
  );
}
