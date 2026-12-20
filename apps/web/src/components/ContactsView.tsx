import type { Contact } from '../types/canary';
import { Icon } from './Icon';
import { PersonRow } from './PersonRow';

interface ContactsViewProps {
  contacts: Contact[] | null;
  helpContactId: number | null;
}

export function ContactsView({ contacts, helpContactId }: ContactsViewProps) {
  return (
    <div className="pu-page">
      <h1 className="pu-title">Contactos</h1>
      <p className="pu-subtitle">Todos os números, num só sítio.</p>

      {contacts === null ? (
        <p className="pu-empty">Um momento…</p>
      ) : contacts.length === 0 ? (
        <p className="pu-empty">Ainda não há contactos. A família pode juntá-los.</p>
      ) : (
        <div className="pu-card-list">
          {contacts.map((person) => (
            <PersonRow key={person.id} person={person} isHelper={person.id === helpContactId} />
          ))}
        </div>
      )}

      <section className="pu-sos">
        <div>
          <h2>É uma emergência?</h2>
          <p>O 112 atende a qualquer hora.</p>
        </div>
        <a className="pu-btn pu-btn--dark" href="tel:112">
          <Icon name="phone" size={22} strokeWidth={2.2} />
          Ligar 112
        </a>
      </section>
    </div>
  );
}
