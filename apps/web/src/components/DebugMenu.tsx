import { CANARY_STATES, type CanaryState } from '../types/canary';

interface DebugMenuProps {
  isOpen: boolean;
  currentState: CanaryState;
  isLocked: boolean;
  onSelectState: (state: CanaryState) => void;
  onResetAuto: () => void;
  onOpenFamily: () => void;
  onClose: () => void;
}

export function DebugMenu({
  isOpen,
  currentState,
  isLocked,
  onSelectState,
  onResetAuto,
  onOpenFamily,
  onClose,
}: DebugMenuProps) {
  if (!isOpen) return null;

  return (
    <aside
      className="debug-panel"
      role="dialog"
      aria-label="Menu de teste de estados"
    >
      <div className="debug-header">
        <span className="debug-title">
          Estados {isLocked ? '(fixo)' : '(automático)'}
        </span>
        <button type="button" className="debug-close" onClick={onClose}>
          Fechar
        </button>
      </div>

      <div className="debug-grid">
        {CANARY_STATES.map((item) => {
          const isActive = item.id === currentState;
          return (
            <button
              key={item.id}
              type="button"
              className={`debug-chip${isActive ? ' debug-chip--active' : ''}`}
              aria-pressed={isActive}
              onClick={() => onSelectState(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {isLocked && (
        <button type="button" className="debug-reset" onClick={onResetAuto}>
          Voltar ao automático
        </button>
      )}

      <button type="button" className="debug-family" onClick={onOpenFamily}>
        Abrir Painel da Família (/familia)
      </button>
    </aside>
  );
}
