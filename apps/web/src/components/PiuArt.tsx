import { useEffect, useRef, useState } from 'react';
import type { CanaryState } from '../types/canary';
import { AVATAR_ANIMATION, POSES, READING_AVATAR, STATE_IMAGE, type PiuPose } from './piu';

function wantsLessMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * A imagem parada fica à vista até o vídeo começar mesmo a andar. Se o vídeo não carregar, se o
 * telemóvel o bloquear (poupança de bateria) ou se a pessoa preferir menos movimento, fica ela.
 */
function Animated({ animation, still }: { animation: string; still: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    video.current?.play().catch(() => setIsPlaying(false));
  }, []);

  return (
    <>
      <img src={still} alt="" style={{ visibility: isPlaying ? 'hidden' : 'visible' }} />
      {!wantsLessMotion() && (
        <video
          ref={video}
          muted
          loop
          playsInline
          aria-hidden="true"
          style={{ visibility: isPlaying ? 'visible' : 'hidden' }}
          onPlaying={() => setIsPlaying(true)}
        >
          {/* O Safari só mostra transparência no .mov; os outros browsers saltam-no. */}
          <source src={`${animation}.mov`} type="video/quicktime" />
          <source src={`${animation}.webm`} type="video/webm" />
        </video>
      )}
    </>
  );
}

/** Piu de corpo inteiro. */
export function PiuArt({ pose, className = '' }: { pose: PiuPose; className?: string }) {
  const { animation, still } = POSES[pose];
  return (
    <span className={`pu-art ${className}`}>
      <Animated key={animation} animation={animation} still={still} />
    </span>
  );
}

/** Cabeça do Piu, para os círculos. A imagem parada é de corpo inteiro e o CSS recorta-a. */
export function PiuAvatar({ state, isReading = false }: { state: CanaryState; isReading?: boolean }) {
  const animation = isReading ? READING_AVATAR : AVATAR_ANIMATION[state];
  return <Animated key={animation} animation={animation} still={STATE_IMAGE[state]} />;
}
