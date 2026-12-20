import type { Contact } from '../types/canary';
import { Icon } from './Icon';
import { avatarBackground, firstName, initials, telHref } from './piu';

interface PersonRowProps {
  person: Contact;
  /** A pessoa escolhida no primeiro dia para ligar numa aflição. */
  isHelper: boolean;
}

/** Alguém a quem ligar, sempre com o mesmo botão grande. Igual na Família e nos Contactos. */
export function PersonRow({ person, isHelper }: PersonRowProps) {
  return (
    <div className="pu-person">
      <span className="pu-photo" style={{ background: avatarBackground(person.id) }}>
        {initials(person.name)}
      </span>
      <span className="pu-person-text">
        <strong>{person.name}</strong>
        {person.relationship_label && <small>{person.relationship_label}</small>}
        {/* Num computador, Ligar pode não fazer nada: o número tem de se ver */}
        <small className="pu-wide">{person.phone}</small>
      </span>
      <a
        className="pu-btn pu-btn--primary pu-person-call"
        href={telHref(person.phone)}
        aria-label={`Ligar a ${firstName(person.name)}`}
      >
        <Icon name="phone" size={22} strokeWidth={2.2} />
        Ligar
      </a>
      {isHelper && (
        <small className="pu-helper">
          <Icon name="heart" size={18} strokeWidth={2.4} />
          É quem chamo numa aflição
        </small>
      )}
    </div>
  );
}
