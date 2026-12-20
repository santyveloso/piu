import { useEffect, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { PiuArt } from '../components/PiuArt';
import { CANARY_NAME } from '../components/piu';
import type { Contact } from '../types/canary';
import { ConsentNote } from './ConsentNote';
import { QUESTIONS, isReady, type Draft } from './profile';
import { Question } from './Question';
import type { ProfileActions } from './useProfile';

interface FirstDayProps {
  actions: ProfileActions;
  contacts: Contact[];
}

const WELCOME = -1;

/** Primeiro dia: boas-vindas, uma pergunta por ecrã e o fim. Tudo se pode saltar. */
export function FirstDay({ actions, contacts }: FirstDayProps) {
  const [step, setStep] = useState(WELCOME);
  const [draft, setDraft] = useState<Draft>({});
  const [isSaving, setIsSaving] = useState(false);
  const [couldNotSave, setCouldNotSave] = useState(false);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const profile = actions.profile!;
  const question = QUESTIONS[step];

  useEffect(() => {
    bodyRef.current?.scrollTo(0, 0);
  }, [step]);

  function goTo(next: number) {
    setDraft({});
    setCouldNotSave(false);
    setStep(next);
  }

  /** Guarda primeiro; só avança se ficou mesmo guardado. */
  async function saveAndGo(save: () => Promise<void>, next: number) {
    setIsSaving(true);
    setCouldNotSave(false);
    try {
      await save();
      goTo(next);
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

  if (step === WELCOME) {
    return (
      <div className="pu fd">
        <div className="fd-body fd-body--center" ref={bodyRef}>
          <PiuArt pose="greeting" />
          <h1>Olá, sou o {CANARY_NAME}</h1>
          <p className="fd-hint">
            Tenho {QUESTIONS.length} perguntas curtas, para falar e escrever da maneira que lhe dá mais jeito. Pode
            saltar as que quiser.
          </p>
          <ConsentNote />
        </div>
        <footer className="fd-actions">
          {problem}
          <button
            type="button"
            className="pu-btn pu-btn--primary"
            disabled={isSaving}
            onClick={() => void saveAndGo(actions.giveConsent, 0)}
          >
            Sim, pode guardar
          </button>
          <button
            type="button"
            className="pu-btn pu-btn--plain"
            disabled={isSaving}
            onClick={() => void saveAndGo(actions.finishFirstDay, WELCOME)}
          >
            Agora não
          </button>
        </footer>
      </div>
    );
  }

  if (!question) {
    return (
      <div className="pu fd">
        <div className="fd-body fd-body--center" ref={bodyRef}>
          <PiuArt pose="allDone" />
          <h1>{profile.preferred_name ? `Está pronto, ${profile.preferred_name}` : 'Está pronto'}</h1>
          <p className="fd-hint">
            Pode mudar ou apagar estas respostas quando quiser. Toque no menu e depois em «As minhas preferências».
          </p>
        </div>
        <footer className="fd-actions">
          {problem}
          <button
            type="button"
            className="pu-btn pu-btn--primary"
            disabled={isSaving}
            onClick={() => void saveAndGo(actions.finishFirstDay, step)}
          >
            Começar
          </button>
        </footer>
      </div>
    );
  }

  const isAnswered = profile[question.field] !== null;
  const hasNewAnswer = isReady(draft);

  return (
    <div className="pu fd">
      <header className="fd-top">
        <button type="button" className="pu-icon-btn" aria-label="Voltar atrás" onClick={() => goTo(step - 1)}>
          <Icon name="back" size={26} strokeWidth={2.4} />
        </button>
        <span className="fd-progress">
          Pergunta {step + 1} de {QUESTIONS.length}
        </span>
        <span className="fd-bar" aria-hidden="true">
          <i style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} />
        </span>
      </header>

      <div className="fd-body" ref={bodyRef}>
        <Question
          key={question.id}
          id={question.id}
          profile={profile}
          contacts={contacts}
          draft={draft}
          onChange={setDraft}
        />
      </div>

      <footer className="fd-actions">
        {problem}
        <button
          type="button"
          className="pu-btn pu-btn--primary"
          disabled={isSaving || (!hasNewAnswer && !isAnswered)}
          onClick={() => {
            if (hasNewAnswer) void saveAndGo(() => actions.saveAnswer(draft), step + 1);
            else goTo(step + 1);
          }}
        >
          Continuar
        </button>
        <button type="button" className="pu-btn pu-btn--plain" disabled={isSaving} onClick={() => goTo(step + 1)}>
          Saltar
        </button>
      </footer>
    </div>
  );
}
