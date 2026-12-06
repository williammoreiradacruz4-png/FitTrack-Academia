export const PUSH_ENABLED_STORAGE_KEY = 'hardcore_push_enabled_v1';

const NOTIFICATION_SOUND_URL = '/media/hardcore-notify.mp3';

let sharedAudioEl: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;

function getAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return null;
  }
  if (!sharedAudioEl) {
    const audio = new Audio(NOTIFICATION_SOUND_URL);
    audio.preload = 'auto';
    audio.volume = 0.95;
    sharedAudioEl = audio;
  }
  return sharedAudioEl;
}

function playWebAudioChimeFallback(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: 0, dur: 0.28 },
      { freq: 1318.51, start: 0.13, dur: 0.52 },
    ];

    notes.forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.linearRampToValueAtTime(0.22, now + n.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur);
    });
  } catch {
    // Ignore audio context errors when restricted
  }
}

export async function unlockAndPlayNotificationSound(): Promise<void> {
  const audio = getAudioElement();
  if (audio) {
    try {
      audio.currentTime = 0;
      await audio.play();
      return;
    } catch {
      // Fallback to Web Audio API chime if MP3 playback is blocked
    }
  }
  playWebAudioChimeFallback();
}

export function isPushNotificationEnabled(): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (window.Notification.permission !== 'granted') {
    return false;
  }
  try {
    return window.localStorage.getItem(PUSH_ENABLED_STORAGE_KEY) === 'true';
  } catch {
    return true;
  }
}

export function getNotificationPermissionState():
  | NotificationPermission
  | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function showAppPushNotification(
  title: string,
  body: string,
  options?: {
    tag?: string;
    url?: string;
    playAudio?: boolean;
  }
): Promise<void> {
  if (options?.playAudio !== false) {
    void unlockAndPlayNotificationSound();
  }

  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;

  const notifTag = options?.tag || `hardcore-${Date.now()}`;
  const swOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
  } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: notifTag,
    renotify: true,
    silent: false,
    vibrate: [220, 100, 220, 100, 260],
    data: {
      url: options?.url || '/',
    },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration()) ||
        (await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<undefined>((resolve) =>
            window.setTimeout(() => resolve(undefined), 1500)
          ),
        ]));
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, swOptions);
        return;
      }
    }
    new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: notifTag,
      silent: false,
    });
  } catch {
    // Fallback silently to in-app UI
  }
}

export async function requestPushNotificationsWithSound(): Promise<{
  status: NotificationPermission | 'unsupported';
}> {
  // Play real chime immediately inside user gesture and unlock audio element
  void unlockAndPlayNotificationSound();

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { status: 'unsupported' };
  }

  try {
    let result = window.Notification.permission;
    if (result === 'default') {
      result = await window.Notification.requestPermission();
    }

    if (result === 'granted') {
      try {
        window.localStorage.setItem(PUSH_ENABLED_STORAGE_KEY, 'true');
      } catch {
        // Ignore storage quota errors
      }
      await showAppPushNotification(
        'Notificações ativadas — HardCore',
        'Você receberá promoções, avisos e lembretes com som mesmo com a tela desligada.',
        {
          tag: 'hardcore-push-activated',
          playAudio: false,
        }
      );
    }

    return { status: result };
  } catch {
    return { status: getNotificationPermissionState() };
  }
}
