import { useState } from 'react';
import { Icon } from '../components/Icon';
import { useEscape } from '../components/useEscape';
import type { Contact } from '../types/canary';
import { ConsentNote } from './ConsentNote';
import { QUESTIONS, describeAnswer, isReady, type Draft, type QuestionId } from './profile';
import { Question } from './Question';
import type { ProfileActions } from './useProfile';

interface PreferencesProps {
  actions: ProfileActions;
  contacts: Contact[];
  /** Abre logo nesta pergunta (por exemplo, a partir de «Convidar alguém»). */
  startAt?: QuestionId;
  onClose: () => void;
}

/** A pessoa vê, muda e apaga tudo o que respondeu. */
export function Preferences({ actions, contacts, startAt, onClose }: PreferencesProps) {
  const [editing, setEditing] = useState<QuestionId | null>(startAt ?? null);
  const [draft, setDraft] = useState<Draft>({});
  const [isSure, setIsSure] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [couldNotSave, setCouldNotSave] = useState(false);

  function closeQuestion() {
    setDraft({});
    setCouldNotSave(false);
    if (startAt) onClose();
    else setEditing(null);
  }

  const goBack = editing ? closeQuestion : onClose;
  useEscape(goBack);

  const { profile } = actions;
  const question = QUESTIONS.find((q) => q.id === editing);

  async function run(save: () => Promise<void>, after?: () => void) {
    setIsSaving(true);
    setCouldNotSave(false);
    try {
      await save();
      after?.();
    } catch {
      setCouldNotSave(true);
    } finally {
      setIsSaving(false);
    }
  }

  const problem = couldNotSave && (
    <p className="fd-problem" role="status">
      Não consegui guardar. Veja se tem internet e tente outra vez.
    </p>
  );

  return (
    <div className="pu-overlay fd" role="dialog" aria-modal="true" aria-label="As minhas preferências">
      <header className="fd-top">
        <button type="button" className="pu-icon-btn" aria-label="Voltar atrás" onClick={goBack}>
          <Icon name="back" size={26} strokeWidth={2.4} />
        </button>
        <span className="fd-progress">{question?.label ?? ''}</span>
      </header>

      {!profile ? (
        <div className="fd-body">
          <h1>As minhas preferências</h1>
          <p className="fd-hint">Agora não consigo ir buscá-las. Veja se tem internet e volte daqui a pouco.</p>
        </div>
      ) : !profile.has_consent ? (
        <>
          <div className="fd-body">
            <h1>As minhas preferências</h1>
            <p className="fd-hint">Ainda não respondeu a nada. A letra e a voz estão no normal.</p>
            <ConsentNote />
          </div>
          <footer className="fd-actions">
            {problem}
            <button
              type="button"
              className="pu-btn pu-btn--primary"
              disabled={isSaving}
              onClick={() => void run(actions.giveConsent)}
            >
              Sim, pode guardar
            </button>
          </footer>
        </>
      ) : question ? (
        <>
          <div className="fd-body">
            <Question id={question.id} profile={profile} contacts={contacts} draft={draft} onChange={setDraft} />
          </div>
          <footer className="fd-actions">
            {problem}
            <button
              type="button"
              className="pu-btn pu-btn--primary"
              disabled={isSaving || !isReady(draft)}
              onClick={() => void run(() => actions.saveAnswer(draft), closeQuestion)}
            >
              Guardar
            </button>
            {profile[question.field] !== null && (
              <button
                type="button"
                className="pu-btn pu-btn--plain"
                disabled={isSaving}
                onClick={() => void run(() => actions.saveAnswer({ [question.field]: null }), closeQuestion)}
              >
                Apagar esta resposta
              </button>
            )}
          </footer>
        </>
      ) : (
        <div className="fd-body">
          <h1>As minhas preferências</h1>
          <p className="fd-hint">Isto é tudo o que guardei sobre si. Toque para mudar.</p>
          <div className="pu-card-list">
            {QUESTIONS.map((q) => (
              <button key={q.id} type="button" className="pu-line" onClick={() => setEditing(q.id)}>
                <span className="pu-line-text">
                  <small>{q.label}</small>
                  <strong>{describeAnswer(q.id, profile, contacts) ?? 'Por responder'}</strong>
                </span>
                <Icon name="chevron" size={22} className="pu-line-chev" />
              </button>
            ))}
          </div>

          <div className="fd-forget">
            {isSure && <p>Apago tudo e volto a perguntar, como no primeiro dia. Os contactos ficam.</p>}
            {problem}
            <button
              type="button"
              className={`pu-btn ${isSure ? 'pu-btn--dark' : 'pu-btn--plain'}`}
              disabled={isSaving}
              onClick={() => (isSure ? void run(actions.forgetEverything, onClose) : setIsSure(true))}
            >
              {isSure ? 'Sim, apagar tudo' : 'Apagar as minhas respostas'}
            </button>
            {isSure && (
              <button type="button" className="pu-btn pu-btn--plain" onClick={() => setIsSure(false)}>
                Não, deixar estar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
