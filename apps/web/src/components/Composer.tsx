import { useState, type RefObject } from 'react';
import type { InputMode } from '../first-day/profile';
import { Icon } from './Icon';
import { CANARY_NAME } from './piu';
import { TalkButton } from './TalkButton';

interface ComposerProps {
  /** O que a pessoa escolheu: o botão de falar ou a caixa de escrita em primeiro lugar. */
  inputMode: InputMode;
  inputRef: RefObject<HTMLInputElement | null>;
  draft: string;
  isListening: boolean;
  isBusy: boolean;
  onDraftChange: (text: string) => void;
  onSend: () => void;
  onTalkStart: () => void;
  onTalkStop: () => void;
  onReadLetter: () => void;
}

export function Composer({
  inputMode,
  inputRef,
  draft,
  isListening,
  isBusy,
  onDraftChange,
  onSend,
  onTalkStart,
  onTalkStop,
  onReadLetter,
}: ComposerProps) {
  const [mode, setMode] = useState(inputMode);

  const talk = (size: 'big' | 'small') => (
    <TalkButton
      size={size}
      isListening={isListening}
      isDisabled={isBusy}
      onStart={onTalkStart}
      onStop={onTalkStop}
    />
  );

  const letter = (
    <button
      type="button"
      className="pu-side-btn"
      aria-label="Ler uma carta com a câmara"
      disabled={isBusy || isListening}
      onClick={onReadLetter}
    >
      <Icon name="camera" size={26} />
      Carta
    </button>
  );

  if (mode === 'voice') {
    return (
      <footer className="pu-composer">
        {isListening && draft && <p className="pu-heard">{draft}</p>}
        <div className="pu-voice-row">
          {letter}
          {talk('big')}
          <button
            type="button"
            className="pu-side-btn"
            disabled={isBusy || isListening}
            onClick={() => {
              setMode('text');
              window.setTimeout(() => inputRef.current?.focus(), 50);
            }}
          >
            <Icon name="pencil" size={26} />
            Escrever
          </button>
        </div>
      </footer>
    );
  }

  const hasText = draft.trim().length > 0;

  return (
    <footer className="pu-composer">
      <div className="pu-text-row">
        {letter}
        <div className={`pu-field${isListening ? ' pu-field--listening' : ''}`}>
          <input
            ref={inputRef}
            type="text"
            value={draft}
            placeholder={isListening ? 'Estou a ouvir…' : `Escrever ao ${CANARY_NAME}…`}
            aria-label="Escrever mensagem"
            disabled={isBusy}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onSend();
              }
            }}
          />
          {hasText && !isListening ? (
            <button type="button" className="pu-talk pu-talk--small" aria-label="Enviar mensagem" onClick={onSend}>
              <Icon name="arrowUp" size={24} strokeWidth={2.6} />
            </button>
          ) : (
            talk('small')
          )}
        </div>
      </div>
    </footer>
  );
}
