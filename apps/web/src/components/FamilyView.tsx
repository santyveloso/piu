import type { Contact } from '../types/canary';
import { Icon } from './Icon';
import { PersonRow } from './PersonRow';
import { PiuArt } from './PiuArt';
import { isFamily } from './piu';

interface FamilyViewProps {
  contacts: Contact[] | null;
  helpContactId: number | null;
  wantsInvite: boolean;
  onInvite: () => void;
}

export function FamilyView({ contacts, helpContactId, wantsInvite, onInvite }: FamilyViewProps) {
  const family = (contacts ?? []).filter(isFamily);

  return (
    <div className="pu-page">
      <h1 className="pu-title">A sua família</h1>
      <p className="pu-subtitle">Para falar com quem lhe é próximo.</p>

      {contacts === null ? (
        <p className="pu-empty">Um momento…</p>
      ) : family.length === 0 ? (
        <p className="pu-empty">Ainda não há ninguém aqui.</p>
      ) : (
        <div className="pu-card-list">
          {family.map((person) => (
            <PersonRow key={person.id} person={person} isHelper={person.id === helpContactId} />
          ))}
        </div>
      )}

      <button type="button" className="pu-btn pu-btn--soft pu-invite" onClick={onInvite}>
        <Icon name="userPlus" size={26} strokeWidth={2.2} />
        Convidar alguém da família
      </button>
      {wantsInvite && (
        <p className="pu-note">Já guardei que quer convidar alguém. Os convites ainda não estão prontos.</p>
      )}

      {family.length > 0 && (
        <section className="pu-peace">
          <PiuArt pose="standing" />
          <p>
            Também me pode pedir. Diga <strong>«Quero ligar»</strong> e o nome da pessoa.
          </p>
        </section>
      )}
    </div>
  );
}
