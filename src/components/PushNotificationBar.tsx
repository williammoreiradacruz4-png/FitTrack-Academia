import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Volume2, X } from 'lucide-react';
import {
  getNotificationPermissionState,
  isPushNotificationEnabled,
  requestPushNotificationsWithSound,
} from '../utils/pushNotifications';

interface PushNotificationBarProps {
  onActivated?: () => void;
}

export function PushNotificationBar({ onActivated }: PushNotificationBarProps) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionState()
  );
  const [pushEnabled, setPushEnabled] = useState<boolean>(() =>
    isPushNotificationEnabled()
  );
  const [dismissed, setDismissed] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [justActivated, setJustActivated] = useState(false);

  useEffect(() => {
    const syncState = () => {
      setPermission(getNotificationPermissionState());
      setPushEnabled(isPushNotificationEnabled());
    };
    syncState();
    document.addEventListener('visibilitychange', syncState);
    window.addEventListener('focus', syncState);
    return () => {
      document.removeEventListener('visibilitychange', syncState);
      window.removeEventListener('focus', syncState);
    };
  }, []);

  if (permission === 'unsupported') return null;
  if (pushEnabled && !justActivated) return null;
  if (dismissed && !justActivated) return null;

  if (justActivated) {
    return (
      <div className="max-w-[760px] mx-auto px-3 sm:px-4 pt-2.5">
        <div
          role="status"
          className="rounded-xl bg-emerald-500/15 border border-emerald-500/45 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-emerald-200"
        >
          <CheckCircle2 className="w-4 h-4 text-[#22c55e] shrink-0" aria-hidden="true" />
          <span>
            Notificações push ativadas com som! Você será avisado sobre novidades mesmo com a tela desligada.
          </span>
        </div>
      </div>
    );
  }

  const handleActivate = async () => {
    setIsActivating(true);
    try {
      const res = await requestPushNotificationsWithSound();
      setPermission(res.status);
      if (res.status === 'granted') {
        setPushEnabled(true);
        setJustActivated(true);
        onActivated?.();
        window.setTimeout(() => setJustActivated(false), 3800);
      }
    } finally {
      setIsActivating(false);
    }
  };

  if (permission === 'denied') {
    return (
      <div className="max-w-[760px] mx-auto px-3 sm:px-4 pt-2.5">
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <BellRing className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-[11px] sm:text-xs text-amber-200 leading-snug">
              Notificações bloqueadas no navegador. Libere nas configurações do site (ícone de cadeado na barra) para ouvir avisos e promoções.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Fechar aviso de notificações"
            className="p-1.5 text-amber-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[760px] mx-auto px-3 sm:px-4 pt-2.5">
      <div className="rounded-xl bg-[#14161a] border border-emerald-500/35 px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-[#22c55e]/15 border border-[#22c55e]/35 flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4 text-[#22c55e]" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-zinc-100 leading-tight">
              Ative as notificações push para não perder as novidades
            </p>
            <p className="text-[11px] text-zinc-400 leading-tight mt-0.5">
              Alerta com som real mesmo com a tela do celular desligada
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end shrink-0">
          <button
            type="button"
            disabled={isActivating}
            onClick={() => void handleActivate()}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-60 text-[#052e16] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isActivating ? 'Ativando...' : 'Ativar com Som'}</span>
          </button>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Agora não"
            className="min-w-[34px] min-h-[34px] rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
