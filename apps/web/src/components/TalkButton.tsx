import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon } from './Icon';

/** Abaixo disto foi um toque: continua a ouvir até voltar a tocar. Acima, carregou e largou. */
const HOLD_MS = 500;

interface TalkButtonProps {
  isListening: boolean;
  isDisabled?: boolean;
  /** Grande e com texto, ou só o ícone dentro da caixa de escrita. */
  size: 'big' | 'small';
  onStart: () => void;
  onStop: () => void;
}

/** Tocar para falar e tocar outra vez para acabar. Carregar e manter também funciona. */
export function TalkButton({ isListening, isDisabled, size, onStart, onStop }: TalkButtonProps) {
  const pressedAt = useRef<number | null>(null);

  function press() {
    if (isListening) {
      pressedAt.current = null;
      onStop();
    } else {
      pressedAt.current = Date.now();
      onStart();
    }
  }

  function release() {
    const wasHeld = pressedAt.current !== null && Date.now() - pressedAt.current > HOLD_MS;
    pressedAt.current = null;
    if (wasHeld && isListening) onStop();
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    press();
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return;
    event.preventDefault();
    if (event.type === 'keydown') press();
    else release();
  }

  const label = isListening ? 'Já acabei' : 'Falar';

  return (
    <button
      type="button"
      className={`pu-talk pu-talk--${size}${isListening ? ' pu-talk--on' : ''}`}
      disabled={isDisabled}
      aria-label={size === 'small' ? label : undefined}
      onPointerDown={handlePointerDown}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={handleKey}
      onKeyUp={handleKey}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Icon name={isListening ? 'check' : 'mic'} size={size === 'big' ? 28 : 24} strokeWidth={2.4} />
      {size === 'big' && label}
    </button>
  );
}
