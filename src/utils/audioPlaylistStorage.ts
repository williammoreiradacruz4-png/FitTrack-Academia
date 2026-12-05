const AUDIO_DB_NAME = 'hardcore_music_db';
const AUDIO_DB_VERSION = 3;
const AUDIO_STORE_NAME = 'playlist_tracks';
const SYSTEM_CACHE_STORE_NAME = 'system_tracks_cache';
const SYSTEM_MEDIA_CACHE_NAME = 'hardcore-system-media-v1';

export type PlaylistMediaKind = 'audio' | 'video';

export interface StoredAudioTrack {
  id: string;
  name: string;
  order: number;
  mediaType?: PlaylistMediaKind;
  subtitle?: string;
  file: Blob;
}

export interface SystemMediaItem {
  id: string;
  name: string;
  subtitle: string;
  mediaType: PlaylistMediaKind;
  url: string;
  source: 'system';
}

export const BUILT_IN_SYSTEM_PLAYLIST: SystemMediaItem[] = [
  {
    id: 'sys-phonk-drive',
    name: 'HardCore Phonk Drive',
    subtitle: 'Sistema · Música Offline (130 BPM)',
    mediaType: 'audio',
    url: '/media/hardcore-phonk-drive.mp3',
    source: 'system',
  },
  {
    id: 'sys-synthwave-power',
    name: 'Treino Pesado Synthwave',
    subtitle: 'Sistema · Música Offline (124 BPM)',
    mediaType: 'audio',
    url: '/media/hardcore-synthwave-power.mp3',
    source: 'system',
  },
  {
    id: 'sys-cardio-hiit',
    name: 'Cardio HIIT Energy',
    subtitle: 'Sistema · Música Offline (138 BPM)',
    mediaType: 'audio',
    url: '/media/hardcore-cardio-hiit.mp3',
    source: 'system',
  },
  {
    id: 'sys-video-foco',
    name: 'HardCore Modo Foco',
    subtitle: 'Sistema · Vídeo & Som Offline',
    mediaType: 'video',
    url: '/media/hardcore-treino-foco.mp4',
    source: 'system',
  },
  {
    id: 'sys-video-cardio',
    name: 'Cardio Visual Mix',
    subtitle: 'Sistema · Vídeo & Som Offline',
    mediaType: 'video',
    url: '/media/hardcore-cardio-mix.mp4',
    source: 'system',
  },
];

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = window.indexedDB.open(AUDIO_DB_NAME, AUDIO_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SYSTEM_CACHE_STORE_NAME)) {
        db.createObjectStore(SYSTEM_CACHE_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open audio DB'));
  });
}

export async function saveStoredAudioPlaylist(
  tracks: StoredAudioTrack[]
): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      store.clear();
      tracks.forEach((track) => {
        store.put(track);
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to save playlist'));
      };
    });
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}

export async function appendStoredPlaylistTracks(
  newTracks: StoredAudioTrack[]
): Promise<void> {
  if (newTracks.length === 0) return;
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      newTracks.forEach((track) => {
        store.put(track);
      });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to append playlist items'));
      };
    });
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}

export async function deleteStoredPlaylistTrack(trackId: string): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      store.delete(trackId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to delete playlist item'));
      };
    });
  } catch {
    // Ignore storage errors
  }
}

export async function loadStoredAudioPlaylist(): Promise<StoredAudioTrack[]> {
  try {
    const db = await openAudioDb();
    return await new Promise<StoredAudioTrack[]>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        db.close();
        const items = (req.result as StoredAudioTrack[]) ?? [];
        items.sort((a, b) => a.order - b.order);
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to load playlist'));
      };
    });
  } catch {
    return [];
  }
}

export async function clearStoredAudioPlaylist(): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      store.clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to clear playlist'));
      };
    });
  } catch {
    // Ignore storage errors
  }
}

export async function cacheSystemMediaAssetsOffline(): Promise<Set<string>> {
  const cachedIds = new Set<string>();
  if (typeof window === 'undefined' || !('caches' in window)) {
    return cachedIds;
  }

  try {
    const cache = await window.caches.open(SYSTEM_MEDIA_CACHE_NAME);
    await Promise.all(
      BUILT_IN_SYSTEM_PLAYLIST.map(async (item) => {
        try {
          const existing = await cache.match(item.url);
          if (existing) {
            cachedIds.add(item.id);
            return;
          }
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return;
          }
          const resp = await fetch(item.url);
          if (resp.ok) {
            await cache.put(item.url, resp.clone());
            cachedIds.add(item.id);
          }
        } catch {
          // Ignore single asset cache failures
        }
      })
    );
  } catch {
    // Ignore CacheStorage unavailable errors
  }

  return cachedIds;
}

export async function resolveCachedSystemMediaUrl(
  url: string
): Promise<{ objectUrl: string | null; fallbackUrl: string }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { objectUrl: null, fallbackUrl: url };
  }
  try {
    const cache = await window.caches.open(SYSTEM_MEDIA_CACHE_NAME);
    const match = await cache.match(url);
    if (match) {
      const blob = await match.blob();
      return { objectUrl: URL.createObjectURL(blob), fallbackUrl: url };
    }
  } catch {
    // Ignore cache read error
  }
  return { objectUrl: null, fallbackUrl: url };
}

export async function saveCachedSystemTrackBlob(
  trackId: string,
  file: Blob
): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SYSTEM_CACHE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SYSTEM_CACHE_STORE_NAME);
      store.put({ id: trackId, file });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to cache system track'));
      };
    });
  } catch {
    // Ignore storage quota errors
  }
}

export async function getCachedSystemTrackBlob(
  trackId: string
): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(SYSTEM_CACHE_STORE_NAME, 'readonly');
      const store = tx.objectStore(SYSTEM_CACHE_STORE_NAME);
      const req = store.get(trackId);
      req.onsuccess = () => {
        db.close();
        const record = req.result as { id: string; file: Blob } | undefined;
        resolve(record?.file ?? null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to read cached system track'));
      };
    });
  } catch {
    return null;
  }
}

export async function deleteCachedSystemTrackBlob(
  trackId: string
): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SYSTEM_CACHE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SYSTEM_CACHE_STORE_NAME);
      store.delete(trackId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to delete cached system track'));
      };
    });
  } catch {
    // Ignore storage errors
  }
}

export async function listCachedSystemTrackIds(): Promise<Set<string>> {
  try {
    const db = await openAudioDb();
    return await new Promise<Set<string>>((resolve, reject) => {
      const tx = db.transaction(SYSTEM_CACHE_STORE_NAME, 'readonly');
      const store = tx.objectStore(SYSTEM_CACHE_STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => {
        db.close();
        const keys = (req.result as string[]) ?? [];
        resolve(new Set(keys));
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Failed to list cached system tracks'));
      };
    });
  } catch {
    return new Set();
  }
}

