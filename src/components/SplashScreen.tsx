import { useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
}

export function SplashScreen({ onFinish, durationMs = 5000 }: SplashScreenProps) {
  const [isLeaving, setIsLeaving] = useState(false);
  const [logoVisible, setLogoVisible] = useState(false);

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const hasFinishedRef = useRef(false);
  const leaveTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const startFrame = window.requestAnimationFrame(() => {
      setLogoVisible(true);
    });

    const fadeOutMs = 400;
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
      role="dialog"
      aria-modal="true"
      aria-label="Tela de abertura HardCore Academia"
      className={`fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center px-6 overflow-hidden transition-opacity duration-400 ease-out ${
        isLeaving ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Full-screen background image */}
      <img
        src="/assets/aistudio/b6696157-f75d-4d99-9994-726bfad8e8f5_82dea700.png"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
      />

      {/* Contrast overlay so logo, bar and text remain sharp */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/55 via-black/45 to-black/80"
      />

      <div className="relative flex flex-col items-center text-center max-w-xs w-full">
        {/* PWA Logo Container */}
        <div
          className={`w-48 h-48 sm:w-56 sm:h-56 rounded-3xl bg-black overflow-hidden shadow-2xl shadow-black/90 ring-2 ring-red-500/50 flex items-center justify-center transition-all duration-500 ease-out ${
            logoVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
          }`}
        >
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-03_at_06.21.55_8286a817.jpeg"
            alt="HardCore Academia"
            className="w-full h-full object-cover"
          />
        </div>

        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white mt-6 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          Hard<span className="text-orange-500">Core</span>{' '}
          <span className="text-zinc-200 font-semibold">Academia</span>
        </h1>
        <p className="text-sm text-zinc-200 mt-1.5 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
          O seu aplicativo de treino
        </p>

        {/* Continuous keyframe progress bar that never resets on parent re-renders */}
        <div className="w-full max-w-[220px] h-1.5 bg-zinc-900/90 border border-white/10 rounded-full overflow-hidden mt-7 shadow-lg">
          <div
            className="h-full bg-orange-500 origin-left"
            style={{
              animation: `splash-progress ${durationMs}ms linear forwards`,
            }}
          />
        </div>

        <button
          type="button"
          onClick={handleSkip}
          className="mt-6 min-h-[44px] px-5 py-2 rounded-xl text-xs font-medium text-zinc-200 hover:text-white bg-black/55 hover:bg-black/75 border border-white/15 backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          Pular
        </button>
      </div>
    </div>
  );
}
