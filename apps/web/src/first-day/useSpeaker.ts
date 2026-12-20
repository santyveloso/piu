import { useCallback, useEffect, useRef, useState } from 'react';
import { speakText } from '../services/api';
import type { CanaryState } from '../types/canary';
import type { VoiceStyle } from './profile';

/** Põe o Piu a ler um texto em voz alta e diz em que ponto vai. */
export function useSpeaker() {
  const [state, setState] = useState<CanaryState>('idle');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestRef = useRef(0);

  const stop = useCallback(() => {
    requestRef.current += 1; // ignora um áudio que ainda venha a caminho
    audioRef.current?.pause();
    setState('idle');
  }, []);

  const speak = useCallback(
    async (text: string, style?: VoiceStyle) => {
      stop();
      const request = requestRef.current;
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      setState('thinking');
      try {
        const url = await speakText(text, style);
        if (request !== requestRef.current) return;
        if (!url) throw new Error('Sem voz disponível.');
        audio.src = url;
        audio.onended = () => setState('idle');
        await audio.play();
        if (request === requestRef.current) setState('speaking');
      } catch {
        if (request === requestRef.current) setState('idle');
      }
    },
    [stop]
  );

  useEffect(() => stop, [stop]);

  return { state, speak, stop };
}
