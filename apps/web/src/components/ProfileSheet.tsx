import { Icon } from './Icon';
import { PiuArt } from './PiuArt';
import { CANARY_NAME } from './piu';
import { useEscape } from './useEscape';

interface ProfileSheetProps {
  onClose: () => void;
  onTalk: () => void;
  onReadLetter: () => void;
  onReminder: () => void;
}

export function ProfileSheet({ onClose, onTalk, onReadLetter, onReminder }: ProfileSheetProps) {
  useEscape(onClose);
  return (
    <div className="pu-overlay pu-profile" role="dialog" aria-modal="true" aria-label={`Perfil do ${CANARY_NAME}`}>
      <div className="pu-profile-top">
        <button type="button" className="pu-icon-btn" aria-label="Voltar" onClick={onClose}>
          <Icon name="back" size={26} strokeWidth={2.4} />
        </button>
      </div>

      <div className="pu-profile-avatar">
        <PiuArt pose="greeting" />
      </div>
      <h1 className="pu-profile-name">{CANARY_NAME}</h1>
      <p className="pu-profile-sub">Está aqui para ajudar.</p>

      <div className="pu-quick">
        <button type="button" onClick={onTalk}>
          <Icon name="chat" size={28} />
          Conversar
        </button>
        <button type="button" onClick={onReadLetter}>
          <Icon name="camera" size={28} />
          Ler carta
        </button>
        <button type="button" onClick={onReminder}>
          <Icon name="clock" size={28} />
          Lembrete
        </button>
      </div>

      <h2 className="pu-section-title">O {CANARY_NAME} trata de</h2>
      <div className="pu-card-list">
        <div className="pu-line">
          <span className="pu-tile pu-tile--honey">
            <Icon name="calendar" size={24} />
          </span>
          <span className="pu-line-text">
            <strong>Dizer o que tem hoje</strong>
            <small>Consultas, visitas e chamadas</small>
          </span>
        </div>
        <div className="pu-line">
          <span className="pu-tile pu-tile--sage">
            <Icon name="pill" size={24} />
          </span>
          <span className="pu-line-text">
            <strong>Lembrar a medicação</strong>
            <small>À hora que a família marcou</small>
          </span>
        </div>
        <div className="pu-line">
          <span className="pu-tile pu-tile--blue">
            <Icon name="mail" size={24} />
          </span>
          <span className="pu-line-text">
            <strong>Ler cartas e contas</strong>
            <small>Por palavras simples</small>
          </span>
        </div>
      </div>
    </div>
  );
}
