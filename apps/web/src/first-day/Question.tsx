import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { PiuAvatar } from '../components/PiuArt';
import { avatarBackground, initials } from '../components/piu';
import { TurnPill } from '../components/TurnPill';
import type { Contact } from '../types/canary';
import {
  INPUT_CHOICES,
  INVITE_CHOICES,
  QUESTIONS,
  TEXT_CHOICES,
  VOICE_CHOICES,
  applyTextSize,
  type Choice,
  type Draft,
  type Profile,
  type QuestionId,
} from './profile';
import { useSpeaker } from './useSpeaker';

interface QuestionProps {
  id: QuestionId;
  profile: Profile;
  contacts: Contact[];
  draft: Draft;
  onChange: (draft: Draft) => void;
}

const VOICE_SAMPLE = 'Olá, sou o Piu. É assim que vou falar consigo.';

/** Uma pergunta. Serve o primeiro dia e, mais tarde, mudar uma resposta. */
export function Question({ id, profile, contacts, draft, onChange }: QuestionProps) {
  const speaker = useSpeaker();
  const { title, hint } = QUESTIONS.find((question) => question.id === id)!;
  const answer = { ...profile, ...draft };

  // Se sair sem guardar, a letra volta à que estava.
  useEffect(() => () => applyTextSize(profile.text_size), [profile.text_size]);

  return (
    <section className="fd-question">
      <div className="fd-piu">
        <span className="pu-avatar">
          <PiuAvatar state={speaker.state} isReading={false} />
        </span>
        {speaker.state === 'idle' ? (
          <button type="button" className="fd-listen" onClick={() => void speaker.speak(`${title} ${hint}`)}>
            <Icon name="speaker" size={22} />
            Ouvir
          </button>
        ) : (
          <TurnPill state={speaker.state} />
        )}
      </div>

      <h1>{title}</h1>
      <p className="fd-hint">{hint}</p>

      {id === 'name' && (
        <input
          className="fd-input"
          value={answer.preferred_name ?? ''}
          maxLength={40}
          autoComplete="given-name"
          autoCapitalize="words"
          aria-label={title}
          placeholder="O seu nome"
          onChange={(event) => onChange({ preferred_name: event.target.value })}
        />
      )}

      {id === 'voice' && (
        <Choices
          label={title}
          choices={VOICE_CHOICES}
          value={answer.voice_style}
          onSelect={(voice_style) => {
            onChange({ voice_style });
            void speaker.speak(VOICE_SAMPLE, voice_style);
          }}
        />
      )}

      {id === 'text' && (
        <Choices
          label={title}
          choices={TEXT_CHOICES}
          value={answer.text_size}
          onSelect={(text_size) => {
            onChange({ text_size });
            applyTextSize(text_size);
          }}
        />
      )}

      {id === 'input' && (
        <Choices
          label={title}
          choices={INPUT_CHOICES}
          value={answer.input_mode}
          onSelect={(input_mode) => onChange({ input_mode })}
        />
      )}

      {id === 'help' && <HelpContact answer={answer} draft={draft} contacts={contacts} onChange={onChange} />}

      {id === 'invite' && (
        <Choices
          label={title}
          choices={INVITE_CHOICES}
          value={answer.wants_invite}
          onSelect={(wants_invite) => onChange({ wants_invite })}
        />
      )}
    </section>
  );
}

interface ChoicesProps<T> {
  label: string;
  choices: Choice<T>[];
  value: T | null;
  onSelect: (value: T) => void;
}

function Choices<T extends string | boolean>({ label, choices, value, onSelect }: ChoicesProps<T>) {
  return (
    <div className="fd-choices" role="group" aria-label={label}>
      {choices.map((choice) => {
        const isSelected = choice.value === value;
        return (
          <button
            key={choice.label}
            type="button"
            className={`fd-choice${isSelected ? ' fd-choice--on' : ''}`}
            aria-pressed={isSelected}
            onClick={(event) => {
              onSelect(choice.value);
              // Com letra maior a lista cresce: a escolha tem de continuar à vista.
              const button = event.currentTarget;
              requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }));
            }}
          >
            <span className="fd-choice-text">
              <strong>{choice.label}</strong>
              {choice.hint && <small>{choice.hint}</small>}
            </span>
            <Tick isOn={isSelected} />
          </button>
        );
      })}
    </div>
  );
}

function Tick({ isOn }: { isOn: boolean }) {
  return <span className="fd-tick">{isOn && <Icon name="check" size={20} strokeWidth={3} />}</span>;
}

interface HelpContactProps {
  answer: Profile & Draft;
  draft: Draft;
  contacts: Contact[];
  onChange: (draft: Draft) => void;
}

function HelpContact({ answer, draft, contacts, onChange }: HelpContactProps) {
  const [isAdding, setIsAdding] = useState(contacts.length === 0);
  const newContact = draft.newContact ?? { name: '', phone: '' };

  return (
    <div className="fd-choices">
      {contacts.map((contact) => {
        const isSelected = !isAdding && contact.id === answer.help_contact_id;
        return (
          <button
            key={contact.id}
            type="button"
            className={`fd-choice${isSelected ? ' fd-choice--on' : ''}`}
            aria-pressed={isSelected}
            onClick={() => {
              setIsAdding(false);
              onChange({ help_contact_id: contact.id });
            }}
          >
            <span className="pu-photo" style={{ background: avatarBackground(contact.id) }}>
              {initials(contact.name)}
            </span>
            <span className="fd-choice-text">
              <strong>{contact.name}</strong>
              {contact.relationship_label && <small>{contact.relationship_label}</small>}
            </span>
            <Tick isOn={isSelected} />
          </button>
        );
      })}

      {isAdding ? (
        <div className="fd-new-contact">
          <label>
            Nome
            <input
              className="fd-input"
              value={newContact.name}
              maxLength={120}
              onChange={(event) => onChange({ newContact: { ...newContact, name: event.target.value } })}
            />
          </label>
          <label>
            Número de telefone
            <input
              className="fd-input"
              type="tel"
              inputMode="tel"
              value={newContact.phone}
              maxLength={20}
              onChange={(event) =>
                onChange({ newContact: { ...newContact, phone: event.target.value.replace(/[^\d+ ]/g, '') } })
              }
            />
          </label>
        </div>
      ) : (
        <button
          type="button"
          className="fd-choice"
          onClick={() => {
            setIsAdding(true);
            onChange({});
          }}
        >
          <span className="pu-photo pu-photo--empty">
            <Icon name="plus" size={24} />
          </span>
          <span className="fd-choice-text">
            <strong>Outra pessoa</strong>
          </span>
        </button>
      )}
    </div>
  );
}
