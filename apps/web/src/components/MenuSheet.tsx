import { Icon } from './Icon';
import { CANARY_NAME, STATE_IMAGE } from './piu';
import { useEscape } from './useEscape';

interface MenuSheetProps {
  onClose: () => void;
  onOpenPreferences: () => void;
  onOpenProfile: () => void;
  onOpenFamilyPanel: () => void;
  onOpenDebug: () => void;
}

export function MenuSheet({ onClose, onOpenPreferences, onOpenProfile, onOpenFamilyPanel, onOpenDebug }: MenuSheetProps) {
  useEscape(onClose);
  return (
    <div className="pu-sheet-backdrop" role="presentation" onClick={onClose}>
      <div
        className="pu-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        onClick={(event) => event.stopPropagation()}
      >
        <span className="pu-sheet-grab" />
        <button type="button" className="pu-sheet-item" onClick={onOpenPreferences}>
          <span className="pu-tile pu-tile--honey">
            <Icon name="sliders" size={24} />
          </span>
          As minhas preferências
        </button>
        <button type="button" className="pu-sheet-item" onClick={onOpenProfile}>
          <span className="pu-sheet-avatar">
            <img src={STATE_IMAGE.idle} alt="" />
          </span>
          Sobre o {CANARY_NAME}
        </button>
        <button type="button" className="pu-sheet-item" onClick={onOpenFamilyPanel}>
          <span className="pu-tile pu-tile--sage">
            <Icon name="people" size={24} />
          </span>
          Área da família
        </button>
        {/* Ferramenta de quem constrói: não aparece na app publicada */}
        {import.meta.env.DEV && (
          <button type="button" className="pu-sheet-item pu-sheet-item--quiet" onClick={onOpenDebug}>
            <span className="pu-tile">
              <Icon name="sparkle" size={24} />
            </span>
            Testar estados (demo)
          </button>
        )}
        <button type="button" className="pu-btn pu-btn--quiet" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
}
