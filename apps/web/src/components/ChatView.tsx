import type { RefObject } from 'react';
import type { CanaryState, ChatMessage, ChatOption } from '../types/canary';
import { Icon } from './Icon';
import { PiuArt } from './PiuArt';
import { CANARY_NAME, firstName, telHref } from './piu';

interface ChatViewProps {
  personName: string | null;
  messages: ChatMessage[];
  /** Evita mostrar as boas-vindas por um instante enquanto a conversa carrega. */
  hasLoaded: boolean;
  state: CanaryState;
  isBusy: boolean;
  isReading: boolean;
  endRef: RefObject<HTMLDivElement | null>;
  onSelectOption: (messageId: string, option: ChatOption) => void;
  onReplayAudio: (audioUrl: string) => void;
  onAsk: (text: string) => void;
  onReadLetter: () => void;
}

function hourOf(timestamp?: string): string | null {
  if (!timestamp) return null;
  return timestamp.split(':')[0] ?? null;
}

export function ChatView({
  personName,
  messages,
  hasLoaded,
  state,
  isBusy,
  isReading,
  endRef,
  onSelectOption,
  onReplayAudio,
  onAsk,
  onReadLetter,
}: ChatViewProps) {
  return (
    <div className="pu-chat">
      {hasLoaded && messages.length === 0 && (
        <Welcome personName={personName} onAsk={onAsk} onReadLetter={onReadLetter} />
      )}

      {messages.map((message, index) => {
        const prev = messages[index - 1];
        const showTime =
          Boolean(message.timestamp) &&
          (index === 0 || hourOf(prev?.timestamp) !== hourOf(message.timestamp));

        return (
          <div key={message.id} className="pu-chat-block">
            {showTime && <div className="pu-time">{message.timestamp}</div>}

            {message.sender === 'user' ? (
              <div className="pu-bubble pu-bubble--me">{message.body}</div>
            ) : (
              <CanaryMessage
                message={message}
                isLast={index === messages.length - 1}
                isBusy={isBusy}
                onSelectOption={onSelectOption}
                onReplayAudio={onReplayAudio}
              />
            )}
          </div>
        );
      })}

      {isReading && (
        <div className="pu-reading" role="status">
          <PiuArt pose="reading" />
          <p>Estou a ler com atenção. É só um momento.</p>
        </div>
      )}

      {state === 'thinking' && !isReading && (
        <div className="pu-chat-block">
          <div className="pu-bubble pu-bubble--bot pu-typing" aria-label="A pensar">
            <i />
            <i />
            <i />
          </div>
        </div>
      )}

      <div ref={endRef} className="pu-chat-end" />
    </div>
  );
}

const FIRST_QUESTIONS = [
  { icon: 'calendar', text: 'O que tenho hoje?' },
  { icon: 'pill', text: 'Os meus lembretes' },
] as const;

function Welcome({
  personName,
  onAsk,
  onReadLetter,
}: Pick<ChatViewProps, 'personName' | 'onAsk' | 'onReadLetter'>) {
  return (
    <section className="pu-welcome">
      <PiuArt pose="greeting" />
      <h1>{personName ? `Olá, ${personName}` : `Olá, sou o ${CANARY_NAME}`}</h1>
      <p>Em que posso ajudar?</p>
      <div className="pu-welcome-options">
        {FIRST_QUESTIONS.map(({ icon, text }) => (
          <button key={text} type="button" onClick={() => onAsk(text)}>
            <span className="pu-tile pu-tile--sage">
              <Icon name={icon} size={24} />
            </span>
            {text}
          </button>
        ))}
        <button type="button" onClick={onReadLetter}>
          <span className="pu-tile pu-tile--sage">
            <Icon name="camera" size={24} />
          </span>
          Ler uma carta
        </button>
      </div>
    </section>
  );
}

interface CanaryMessageProps {
  message: ChatMessage;
  isLast: boolean;
  isBusy: boolean;
  onSelectOption: (messageId: string, option: ChatOption) => void;
  onReplayAudio: (audioUrl: string) => void;
}

function CanaryMessage({ message, isLast, isBusy, onSelectOption, onReplayAudio }: CanaryMessageProps) {
  // Depois de escolher, a escolha já aparece como mensagem da pessoa: os botões saem. Também saem
  // das mensagens antigas, menos dos lembretes, que esperam sempre por resposta.
  const isWaiting = !message.selectedOptionId && (isLast || message.reminderLogId != null);
  const options = isWaiting ? (message.options ?? []) : [];

  return (
    <>
      <div className="pu-bubble pu-bubble--bot">
        {message.title && <strong className="pu-bubble-title">{message.title}</strong>}
        <p>{message.body}</p>
      </div>

      {/* A API só guarda o áudio uns minutos, por isso só a última resposta se pode repetir */}
      {isLast && message.audioUrl && (
        <button
          type="button"
          className="pu-listen"
          onClick={() => onReplayAudio(message.audioUrl!)}
        >
          <Icon name="speaker" size={22} />
          Ouvir
        </button>
      )}

      {options.length > 0 && (
        <div className="pu-options">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              className="pu-option"
              disabled={isBusy}
              onClick={() => onSelectOption(message.id, option)}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}

      {message.callAction && (
        <a className="pu-btn pu-btn--primary pu-call" href={telHref(message.callAction.phone)}>
          <Icon name="phone" size={22} strokeWidth={2.2} />
          Ligar a {firstName(message.callAction.name)}
        </a>
      )}

      {message.isEmergency && (
        <div className="pu-help">
          <p>Deixei um aviso na Área da família. Se for urgente, ligue já para o 112.</p>
          <a className="pu-btn pu-btn--dark" href="tel:112">
            <Icon name="phone" size={22} strokeWidth={2.2} />
            Ligar 112
          </a>
        </div>
      )}
    </>
  );
}
