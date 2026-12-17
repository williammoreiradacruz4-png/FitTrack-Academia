import { useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
}

const SPLASH_STATUS_MESSAGES = [
  'Aquecendo os motores...',
  'Carregando ficha de treino...',
  'Sincronizando cargas e séries...',
  'Preparando seu treino HardCore...',
];

const SPLASH_VIDEO_SRC = '/assets/aistudio/Walk_Profile_Black_aba0ded6.mp4';
const SPLASH_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-12-03_at_06.21.55_8286a817.jpeg';

export function SplashScreen({ onFinish, durationMs = 5000 }: SplashScreenProps) {
  const [isLeaving, setIsLeaving] = useState(false);
  const [logoVisible, setLogoVisible] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [statusIndex, setStatusIndex] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const hasFinishedRef = useRef(false);
  const leaveTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const startFrame = window.requestAnimationFrame(() => {
      setLogoVisible(true);
    });

    if (videoRef.current) {
      videoRef.current.play().catch(() => {
        // Ignora bloqueios de autoplay caso o navegador restrinja
      });
    }

    const stepIntervalMs = Math.max(
      900,
      Math.floor(durationMs / SPLASH_STATUS_MESSAGES.length)
    );
    const statusInterval = window.setInterval(() => {
      setStatusIndex((prev) =>
        prev < SPLASH_STATUS_MESSAGES.length - 1 ? prev + 1 : prev
      );
    }, stepIntervalMs);

    const fadeOutMs = 600;
    leaveTimerRef.current = window.setTimeout(() => {
      setIsLeaving(true);
    }, Math.max(0, durationMs - fadeOutMs));

    doneTimerRef.current = window.setTimeout(() => {
      if (hasFinishedRef.current) return;
      hasFinishedRef.current = true;
      onFinishRef.current();
    }, durationMs);

    return () => {
      window.cancelAnimationFrame(startFrame);
      window.clearInterval(statusInterval);
      if (leaveTimerRef.current !== null) {
        window.clearTimeout(leaveTimerRef.current);
      }
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current);
      }
    };
  }, [durationMs]);

  const handleSkip = () => {
    if (hasFinishedRef.current) return;
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
    }
    if (doneTimerRef.current !== null) {
      window.clearTimeout(doneTimerRef.current);
    }
    setIsLeaving(true);
    doneTimerRef.current = window.setTimeout(() => {
      if (hasFinishedRef.current) return;
      hasFinishedRef.current = true;
      onFinishRef.current();
    }, 220);
  };

  return (
    <div
      id="splash-screen"
      role="dialog"
      aria-modal="true"
      aria-label="Tela de abertura HardCore Academia"
      className={`fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center p-6 overflow-hidden transition-opacity duration-700 ease-out ${
        isLeaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Fundo sutil para manter o contraste preto puro ideal para mix-blend-screen */}
      <img
        src="/assets/aistudio/b6696157-f75d-4d99-9994-726bfad8e8f5_82dea700.png"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-20 pointer-events-none select-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/80 via-black/85 to-black"
      />

      <div className="relative text-center max-w-sm w-full space-y-6">
        {/* Logotipo Oficial HardCore Academia */}
        <div className="flex flex-col items-center">
          {!logoError ? (
            <div
              className={`w-44 h-44 sm:w-48 sm:h-48 rounded-3xl bg-black overflow-hidden shadow-2xl shadow-black/90 ring-2 ring-orange-500/50 flex items-center justify-center transition-all duration-500 ease-out ${
                logoVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
              }`}
            >
              <img
                src={SPLASH_LOGO_SRC}
                alt="HardCore Academia - O seu aplicativo de treino."
                onError={() => setLogoError(true)}
                className="w-full h-full object-cover"
              />
            </div>
          ) : null}

          <div className="mt-4">
            <h1 className="font-display text-4xl font-extrabold text-white tracking-wider">
              HARD<span className="text-orange-500">CORE</span>
            </h1>
            <p className="text-sm font-semibold text-amber-400 mt-0.5">
              O seu aplicativo de treino.
            </p>
          </div>
        </div>

        {/* Barra de Carregamento de 5 Segundos com o Mascote Caminhando */}
        <div className="space-y-2.5 pt-36 relative">
          {!videoError && (
            <div
              className="absolute top-1 left-0 w-24 h-36 pointer-events-none"
              style={{
                animation: `splash-walker-track ${durationMs}ms linear forwards`,
              }}
            >
              <video
                ref={videoRef}
                src={SPLASH_VIDEO_SRC}
                autoPlay
                loop
                muted
                playsInline
                preload="auto"
                onError={() => setVideoError(true)}
                className="w-full h-full object-contain mix-blend-screen splash-video-mask"
              />
            </div>
          )}

          {/* Trilha da Barra */}
          <div className="w-full bg-zinc-900 h-2.5 rounded-full overflow-hidden border border-zinc-800 p-0.5 shadow-inner">
            <div
              className="bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 h-full rounded-full origin-left"
              style={{
                animation: `splash-progress ${durationMs}ms linear forwards`,
              }}
            />
          </div>

          {/* Textos de Status */}
          <div className="flex justify-between items-center text-[11px] text-zinc-400 font-medium tracking-wide">
            <span id="splash-status-text">
              {SPLASH_STATUS_MESSAGES[statusIndex]}
            </span>
            <span className="text-amber-400 font-bold">HardCore</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="mt-2 min-h-[44px] px-5 py-2 rounded-xl text-xs font-medium text-zinc-300 hover:text-white bg-zinc-900/75 hover:bg-zinc-800/90 border border-white/15 backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          Pular
        </button>
      </div>
    </div>
  );
}
