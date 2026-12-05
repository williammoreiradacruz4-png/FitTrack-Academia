import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Film,
  FolderPlus,
  Headphones,
  Link2,
  ListMusic,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  BUILT_IN_SYSTEM_PLAYLIST,
  PlaylistMediaKind,
  StoredAudioTrack,
  appendStoredPlaylistTracks,
  cacheSystemMediaAssetsOffline,
  clearStoredAudioPlaylist,
  deleteStoredPlaylistTrack,
  loadStoredAudioPlaylist,
  resolveCachedSystemMediaUrl,
} from '../utils/audioPlaylistStorage';

const PLAYER_MINIMIZED_STORAGE_KEY = 'hardcore_player_minimized_v1';
const PLAYER_INDEX_STORAGE_KEY = 'hardcore_player_index_v1';
const HIDDEN_SYSTEM_TRACKS_STORAGE_KEY = 'hardcore_hidden_system_tracks_v1';

function loadInitialHiddenSystemIds(): string[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_SYSTEM_TRACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function loadInitialMinimized(): boolean {
  try {
    return window.localStorage.getItem(PLAYER_MINIMIZED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadInitialTrackIndex(): number {
  try {
    const raw = window.localStorage.getItem(PLAYER_INDEX_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

interface PlaylistTrack {
  id: string;
  name: string;
  subtitle: string;
  mediaType: PlaylistMediaKind;
  url: string;
  source: 'system' | 'custom';
}

interface ExternalEmbed {
  provider: 'spotify' | 'youtube';
  src: string;
  label: string;
}

type DrawerTab = 'system' | 'link';
type MediaFilter = 'all' | 'audio' | 'video';

function parseMusicStreamUrl(raw: string): ExternalEmbed | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    // Spotify (playlist, album, track, artist, episode, show)
    if (host.includes('spotify.com')) {
      const segments = parsed.pathname.split('/').filter(Boolean);
      const filtered = segments[0]?.startsWith('intl-')
        ? segments.slice(1)
        : segments;

      if (filtered[0] === 'embed' && filtered[1] && filtered[2]) {
        return {
          provider: 'spotify',
          src: `https://open.spotify.com/embed/${filtered[1]}/${filtered[2]}?utm_source=generator&theme=0`,
          label: 'Playlist Spotify Conectada',
        };
      }

      const validKinds = new Set([
        'playlist',
        'album',
        'track',
        'artist',
        'episode',
        'show',
      ]);
      if (filtered[0] && validKinds.has(filtered[0]) && filtered[1]) {
        return {
          provider: 'spotify',
          src: `https://open.spotify.com/embed/${filtered[0]}/${filtered[1]}?utm_source=generator&theme=0`,
          label: 'Playlist Spotify Conectada',
        };
      }
    }

    // YouTube (watch, youtu.be, shorts, playlist, embed)
    if (host.includes('youtube.com') || host === 'youtu.be') {
      const listId = parsed.searchParams.get('list');
      let videoId = '';

      if (host === 'youtu.be') {
        videoId = parsed.pathname.replace(/^\//, '').split('/')[0] ?? '';
      } else if (parsed.pathname.startsWith('/shorts/')) {
        videoId = parsed.pathname.split('/')[2] ?? '';
      } else if (parsed.pathname.startsWith('/embed/')) {
        videoId = parsed.pathname.split('/')[2] ?? '';
      } else {
        videoId = parsed.searchParams.get('v') ?? '';
      }

      if (videoId) {
        return {
          provider: 'youtube',
          src: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1`,
          label: 'Mix YouTube Conectado',
        };
      }

      if (listId) {
        return {
          provider: 'youtube',
          src: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&autoplay=1`,
          label: 'Playlist YouTube Conectada',
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

function detectMediaTypeFromFile(file: File): PlaylistMediaKind | null {
  if (
    file.type.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name)
  ) {
    return 'video';
  }
  if (
    file.type.startsWith('audio/') ||
    /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(file.name)
  ) {
    return 'audio';
  }
  return null;
}

const INITIAL_SYSTEM_TRACKS: PlaylistTrack[] = BUILT_IN_SYSTEM_PLAYLIST.map(
  (item) => ({
    id: item.id,
    name: item.name,
    subtitle: item.subtitle,
    mediaType: item.mediaType,
    url: item.url,
    source: 'system',
  })
);

export function WorkoutMusicPlayer() {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(loadInitialMinimized);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('system');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [customTracks, setCustomTracks] = useState<PlaylistTrack[]>([]);
  const [hiddenSystemIds, setHiddenSystemIds] = useState<string[]>(
    loadInitialHiddenSystemIds
  );
  const [cachedSystemIds, setCachedSystemIds] = useState<Set<string>>(
    () => new Set()
  );
  const [currentIndex, setCurrentIndex] = useState<number>(loadInitialTrackIndex);
  const [isPlaying, setIsPlaying] = useState(false);
  const [repeatOne, setRepeatOne] = useState(false);
  const [videoAudioOnly, setVideoAudioOnly] = useState(false);
  const [streamUrlInput, setStreamUrlInput] = useState('');
  const [externalEmbed, setExternalEmbed] = useState<ExternalEmbed | null>(null);
  const [streamError, setStreamError] = useState('');

  const visibleSystemTracks = useMemo<PlaylistTrack[]>(
    () =>
      INITIAL_SYSTEM_TRACKS.filter(
        (track) => !hiddenSystemIds.includes(track.id)
      ),
    [hiddenSystemIds]
  );

  const allTracks = useMemo<PlaylistTrack[]>(
    () => [...visibleSystemTracks, ...customTracks],
    [visibleSystemTracks, customTracks]
  );

  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const tracksRef = useRef<PlaylistTrack[]>(allTracks);
  const currentIndexRef = useRef<number>(currentIndex);
  const repeatOneRef = useRef<boolean>(repeatOne);
  const customUrlsRef = useRef<string[]>([]);
  const cachedBlobUrlsRef = useRef<string[]>([]);
  const playRequestIdRef = useRef<number>(0);

  tracksRef.current = allTracks;
  currentIndexRef.current = currentIndex;
  repeatOneRef.current = repeatOne;

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PLAYER_MINIMIZED_STORAGE_KEY,
        isMinimized ? 'true' : 'false'
      );
    } catch {
      // Ignore storage errors
    }
  }, [isMinimized]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PLAYER_INDEX_STORAGE_KEY,
        String(currentIndex)
      );
    } catch {
      // Ignore storage errors
    }
  }, [currentIndex]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        HIDDEN_SYSTEM_TRACKS_STORAGE_KEY,
        JSON.stringify(hiddenSystemIds)
      );
    } catch {
      // Ignore storage errors
    }
  }, [hiddenSystemIds]);

  // Hydrate user-saved offline audio & video files from IndexedDB + warm-cache built-in system media
  useEffect(() => {
    let active = true;

    void cacheSystemMediaAssetsOffline().then((ids) => {
      if (active) {
        setCachedSystemIds(ids);
      }
    });

    void loadStoredAudioPlaylist().then((stored) => {
      if (!active) return;
      const hydrated: PlaylistTrack[] = stored.map((item) => {
        const mediaType: PlaylistMediaKind =
          item.mediaType === 'video' ? 'video' : 'audio';
        const objectUrl = URL.createObjectURL(item.file);
        customUrlsRef.current.push(objectUrl);
        return {
          id: item.id,
          name: item.name,
          subtitle:
            item.subtitle ??
            (mediaType === 'video'
              ? 'Salvo offline · Vídeo & Som'
              : 'Salvo offline · Música'),
          mediaType,
          url: objectUrl,
          source: 'custom',
        };
      });

      const merged = [
        ...INITIAL_SYSTEM_TRACKS.filter(
          (t) => !loadInitialHiddenSystemIds().includes(t.id)
        ),
        ...hydrated,
      ];
      const savedIdx = loadInitialTrackIndex();
      const safeIdx = savedIdx >= 0 && savedIdx < merged.length ? savedIdx : 0;

      setCustomTracks(hydrated);
      setCurrentIndex(safeIdx);
      currentIndexRef.current = safeIdx;
    });

    return () => {
      active = false;
    };
  }, []);

  // Cleanup blob object URLs and media session on unmount
  useEffect(() => {
    return () => {
      customUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      cachedBlobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.metadata = null;
          navigator.mediaSession.playbackState = 'none';
        } catch {
          // Ignore MediaSession cleanup errors
        }
      }
    };
  }, []);

  const activeTrack = allTracks[currentIndex] ?? allTracks[0] ?? null;

  const getMediaElementForTrack = useCallback(
    (track: PlaylistTrack | null): HTMLMediaElement | null => {
      if (!track) return audioRef.current;
      return track.mediaType === 'video' ? videoRef.current : audioRef.current;
    },
    []
  );

  const pauseOtherMediaElement = useCallback((activeKind: PlaylistMediaKind) => {
    const other = activeKind === 'video' ? audioRef.current : videoRef.current;
    if (other && !other.paused) {
      other.pause();
    }
  }, []);

  const syncPositionState = useCallback(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    const list = tracksRef.current;
    const current = list[currentIndexRef.current] ?? null;
    const mediaEl = getMediaElementForTrack(current);
    if (
      !mediaEl ||
      !Number.isFinite(mediaEl.duration) ||
      mediaEl.duration <= 0 ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    try {
      navigator.mediaSession.setPositionState({
        duration: mediaEl.duration,
        playbackRate: mediaEl.playbackRate || 1,
        position: Math.min(Math.max(0, mediaEl.currentTime || 0), mediaEl.duration),
      });
    } catch {
      // Ignore invalid position state on unsupported browsers
    }
  }, [getMediaElementForTrack]);

  const playTrackAt = useCallback(
    (index: number, customList?: PlaylistTrack[]) => {
      const list = customList ?? tracksRef.current;
      if (list.length === 0) return;

      const safeIndex = ((index % list.length) + list.length) % list.length;
      const track = list[safeIndex];
      const mediaEl = getMediaElementForTrack(track);
      if (!mediaEl) return;

      const requestId = ++playRequestIdRef.current;
      currentIndexRef.current = safeIndex;
      setCurrentIndex(safeIndex);
      setExternalEmbed(null);
      setStreamError('');
      pauseOtherMediaElement(track.mediaType);

      const startPlayback = (srcUrl: string) => {
        if (playRequestIdRef.current !== requestId) return;
        mediaEl.src = srcUrl;
        mediaEl.load();
        void mediaEl
          .play()
          .then(() => {
            if (playRequestIdRef.current !== requestId) return;
            setIsPlaying(true);
            syncPositionState();
          })
          .catch(() => {
            if (playRequestIdRef.current !== requestId) return;
            setIsPlaying(false);
          });
      };

      if (track.source === 'system') {
        void resolveCachedSystemMediaUrl(track.url).then(
          ({ objectUrl, fallbackUrl }) => {
            if (objectUrl) {
              cachedBlobUrlsRef.current.push(objectUrl);
              startPlayback(objectUrl);
            } else {
              startPlayback(fallbackUrl);
            }
          }
        );
      } else {
        startPlayback(track.url);
      }
    },
    [getMediaElementForTrack, pauseOtherMediaElement, syncPositionState]
  );

  const handleTogglePlayPause = useCallback(() => {
    const list = tracksRef.current;
    if (list.length === 0) {
      setIsDrawerOpen((prev) => !prev);
      return;
    }
    const track = list[currentIndexRef.current] ?? list[0];
    const mediaEl = getMediaElementForTrack(track);
    if (!mediaEl) return;

    if (!mediaEl.src) {
      playTrackAt(currentIndexRef.current, list);
      return;
    }

    if (mediaEl.paused) {
      setExternalEmbed(null);
      pauseOtherMediaElement(track.mediaType);
      void mediaEl
        .play()
        .then(() => {
          setIsPlaying(true);
          syncPositionState();
        })
        .catch(() => setIsPlaying(false));
    } else {
      mediaEl.pause();
      setIsPlaying(false);
      syncPositionState();
    }
  }, [
    getMediaElementForTrack,
    pauseOtherMediaElement,
    playTrackAt,
    syncPositionState,
  ]);

  const handlePrevTrack = useCallback(() => {
    const list = tracksRef.current;
    if (list.length === 0) {
      setIsDrawerOpen(true);
      return;
    }
    playTrackAt(currentIndexRef.current - 1, list);
  }, [playTrackAt]);

  const handleNextTrack = useCallback(() => {
    const list = tracksRef.current;
    if (list.length === 0) {
      setIsDrawerOpen(true);
      return;
    }
    playTrackAt(currentIndexRef.current + 1, list);
  }, [playTrackAt]);

  const handleMediaEnded = useCallback(() => {
    const list = tracksRef.current;
    const track = list[currentIndexRef.current] ?? null;
    if (repeatOneRef.current && track) {
      const mediaEl = getMediaElementForTrack(track);
      if (mediaEl) {
        mediaEl.currentTime = 0;
        void mediaEl
          .play()
          .then(() => {
            setIsPlaying(true);
            syncPositionState();
          })
          .catch(() => setIsPlaying(false));
        return;
      }
    }
    handleNextTrack();
  }, [getMediaElementForTrack, handleNextTrack, syncPositionState]);

  // Register Media Session API metadata & lock-screen / Bluetooth controls for background playback with screen off
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;

    if (!activeTrack || externalEmbed) {
      try {
        ms.metadata = null;
        ms.playbackState = 'none';
      } catch {
        // Ignore
      }
      return;
    }

    if (typeof window !== 'undefined' && 'MediaMetadata' in window) {
      try {
        ms.metadata = new window.MediaMetadata({
          title: activeTrack.name,
          artist: 'HardCore Academia',
          album: `${
            activeTrack.mediaType === 'video' ? 'Vídeo & Som' : 'Play do Sistema'
          } · Faixa ${currentIndex + 1} de ${allTracks.length}`,
          artwork: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: '/assets/aistudio/WhatsApp_Image_2026-12-03_at_06.21.55_8286a817.jpeg',
              sizes: '512x512',
              type: 'image/jpeg',
            },
          ],
        });
      } catch {
        // Ignore metadata errors
      }
    }

    try {
      ms.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // Ignore playbackState errors
    }
  }, [activeTrack, currentIndex, allTracks.length, isPlaying, externalEmbed]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    const ms = navigator.mediaSession;
    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Action not supported by this browser
      }
    };

    safeSetHandler('play', () => {
      const list = tracksRef.current;
      const track = list[currentIndexRef.current] ?? list[0];
      const mediaEl = getMediaElementForTrack(track ?? null);
      if (!mediaEl || !track) return;
      if (!mediaEl.src) {
        playTrackAt(currentIndexRef.current, list);
        return;
      }
      void mediaEl
        .play()
        .then(() => {
          setIsPlaying(true);
          syncPositionState();
        })
        .catch(() => setIsPlaying(false));
    });

    safeSetHandler('pause', () => {
      const list = tracksRef.current;
      const track = list[currentIndexRef.current] ?? list[0] ?? null;
      const mediaEl = getMediaElementForTrack(track);
      if (!mediaEl) return;
      mediaEl.pause();
      setIsPlaying(false);
      syncPositionState();
    });

    safeSetHandler('previoustrack', () => {
      handlePrevTrack();
    });

    safeSetHandler('nexttrack', () => {
      handleNextTrack();
    });

    safeSetHandler('seekbackward', (details) => {
      const list = tracksRef.current;
      const track = list[currentIndexRef.current] ?? list[0] ?? null;
      const mediaEl = getMediaElementForTrack(track);
      if (!mediaEl) return;
      const offset = details.seekOffset ?? 10;
      mediaEl.currentTime = Math.max(0, mediaEl.currentTime - offset);
      syncPositionState();
    });

    safeSetHandler('seekforward', (details) => {
      const list = tracksRef.current;
      const track = list[currentIndexRef.current] ?? list[0] ?? null;
      const mediaEl = getMediaElementForTrack(track);
      if (!mediaEl || !Number.isFinite(mediaEl.duration)) return;
      const offset = details.seekOffset ?? 10;
      mediaEl.currentTime = Math.min(mediaEl.duration, mediaEl.currentTime + offset);
      syncPositionState();
    });

    safeSetHandler('seekto', (details) => {
      const list = tracksRef.current;
      const track = list[currentIndexRef.current] ?? list[0] ?? null;
      const mediaEl = getMediaElementForTrack(track);
      if (!mediaEl || typeof details.seekTime !== 'number') return;
      if (details.fastSeek && 'fastSeek' in mediaEl) {
        mediaEl.fastSeek(details.seekTime);
      } else {
        mediaEl.currentTime = details.seekTime;
      }
      syncPositionState();
    });

    safeSetHandler('stop', () => {
      const list = tracksRef.current;
      const track = list[currentIndexRef.current] ?? list[0] ?? null;
      const mediaEl = getMediaElementForTrack(track);
      if (!mediaEl) return;
      mediaEl.pause();
      mediaEl.currentTime = 0;
      setIsPlaying(false);
      syncPositionState();
    });

    return () => {
      const actions: MediaSessionAction[] = [
        'play',
        'pause',
        'previoustrack',
        'nexttrack',
        'seekbackward',
        'seekforward',
        'seekto',
        'stop',
      ];
      actions.forEach((action) => safeSetHandler(action, null));
    };
  }, [
    getMediaElementForTrack,
    handleNextTrack,
    handlePrevTrack,
    playTrackAt,
    syncPositionState,
  ]);

  const handleSelectOfflineFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const validEntries: { file: File; mediaType: PlaylistMediaKind }[] = [];
    Array.from(files).forEach((file) => {
      const kind = detectMediaTypeFromFile(file);
      if (kind) {
        validEntries.push({ file, mediaType: kind });
      }
    });

    if (validEntries.length === 0) {
      setStreamError(
        'Selecione arquivos válidos de música (MP3, M4A, WAV, OGG) ou vídeo (MP4, WEBM, MOV).'
      );
      return;
    }

    const now = Date.now();
    const baseOrder = customTracks.length;
    const storedRecords: StoredAudioTrack[] = validEntries.map((entry, idx) => ({
      id: `custom-${now}-${idx}`,
      name: entry.file.name.replace(/\.[^/.]+$/, ''),
      order: baseOrder + idx,
      mediaType: entry.mediaType,
      subtitle:
        entry.mediaType === 'video'
          ? 'Salvo offline · Vídeo & Som'
          : 'Salvo offline · Música',
      file: entry.file,
    }));

    const appendedTracks: PlaylistTrack[] = storedRecords.map((rec) => {
      const url = URL.createObjectURL(rec.file);
      customUrlsRef.current.push(url);
      return {
        id: rec.id,
        name: rec.name,
        subtitle: rec.subtitle ?? 'Salvo offline',
        mediaType: rec.mediaType ?? 'audio',
        url,
        source: 'custom',
      };
    });

    const nextCustom = [...customTracks, ...appendedTracks];
    const nextAll = [...visibleSystemTracks, ...nextCustom];
    const firstNewIdx = visibleSystemTracks.length + customTracks.length;

    setCustomTracks(nextCustom);
    tracksRef.current = nextAll;
    setStreamError('');
    setDrawerTab('system');
    void appendStoredPlaylistTracks(storedRecords);
    playTrackAt(firstNewIdx, nextAll);
  };

  const handleDeleteTrack = (track: PlaylistTrack) => {
    const idxInAll = allTracks.findIndex((t) => t.id === track.id);
    const wasPlayingTarget = activeTrack?.id === track.id;

    if (wasPlayingTarget) {
      const el = getMediaElementForTrack(track);
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
      setIsPlaying(false);
    }

    let nextSystem = visibleSystemTracks;
    let nextCustom = customTracks;

    if (track.source === 'custom') {
      URL.revokeObjectURL(track.url);
      nextCustom = customTracks.filter((t) => t.id !== track.id);
      setCustomTracks(nextCustom);
      void deleteStoredPlaylistTrack(track.id);
    } else {
      const nextHidden = hiddenSystemIds.includes(track.id)
        ? hiddenSystemIds
        : [...hiddenSystemIds, track.id];
      setHiddenSystemIds(nextHidden);
      nextSystem = INITIAL_SYSTEM_TRACKS.filter(
        (t) => !nextHidden.includes(t.id)
      );
    }

    const nextAll = [...nextSystem, ...nextCustom];
    tracksRef.current = nextAll;

    if (nextAll.length === 0) {
      setCurrentIndex(0);
      currentIndexRef.current = 0;
    } else if (wasPlayingTarget) {
      const nextIdx = Math.min(idxInAll >= 0 ? idxInAll : 0, nextAll.length - 1);
      setCurrentIndex(nextIdx);
      currentIndexRef.current = nextIdx;
    } else if (idxInAll >= 0 && idxInAll < currentIndex) {
      const shiftedIdx = Math.max(0, currentIndex - 1);
      setCurrentIndex(shiftedIdx);
      currentIndexRef.current = shiftedIdx;
    } else if (currentIndex >= nextAll.length) {
      const clampedIdx = nextAll.length - 1;
      setCurrentIndex(clampedIdx);
      currentIndexRef.current = clampedIdx;
    }
  };

  const handleRestoreSystemTracks = () => {
    setHiddenSystemIds([]);
    tracksRef.current = [...INITIAL_SYSTEM_TRACKS, ...customTracks];
  };

  const handleClearCustomTracks = () => {
    if (activeTrack?.source === 'custom') {
      const el = getMediaElementForTrack(activeTrack);
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
      setIsPlaying(false);
      setCurrentIndex(0);
      currentIndexRef.current = 0;
    }
    customTracks.forEach((t) => URL.revokeObjectURL(t.url));
    setCustomTracks([]);
    tracksRef.current = [...visibleSystemTracks];
    void clearStoredAudioPlaylist();
  };

  const handleLoadExternalStream = () => {
    const parsed = parseMusicStreamUrl(streamUrlInput);
    if (!parsed) {
      setStreamError('Cole um link válido do Spotify ou YouTube.');
      return;
    }

    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    setIsPlaying(false);
    setStreamError('');
    setExternalEmbed(parsed);
  };

  const filteredTracks = useMemo(() => {
    return allTracks
      .map((track, globalIndex) => ({ track, globalIndex }))
      .filter(({ track }) =>
        mediaFilter === 'all' ? true : track.mediaType === mediaFilter
      );
  }, [allTracks, mediaFilter]);

  const audioCount = useMemo(
    () => allTracks.filter((t) => t.mediaType === 'audio').length,
    [allTracks]
  );
  const videoCount = useMemo(
    () => allTracks.filter((t) => t.mediaType === 'video').length,
    [allTracks]
  );

  const barTitle = externalEmbed
    ? externalEmbed.label
    : activeTrack
      ? activeTrack.name
      : 'Play do Sistema HardCore';

  const barSubtitle = externalEmbed
    ? externalEmbed.provider === 'spotify'
      ? 'Link Spotify conectado · Toque para ver'
      : 'Link YouTube conectado · Toque para ver'
    : activeTrack
      ? `${activeTrack.mediaType === 'video' ? 'Vídeo Offline' : 'Música Offline'} · ${
          isPlaying ? '2º plano ativo (tela desligada)' : 'Toque ▶ para ouvir'
        }`
      : 'Vídeos e músicas offline ou seu link';

  const handleMinimize = () => {
    setIsDrawerOpen(false);
    setIsMinimized(true);
  };

  const handleRestore = () => {
    setIsMinimized(false);
  };

  const isDrawerVisible = isDrawerOpen && !isMinimized;

  return (
    <div className="no-print">
      {/* Expandable Playlist Drawer (kept mounted offscreen while external embed OR video playback is active so playback never stops when minimized) */}
      {(isDrawerVisible || Boolean(externalEmbed) || activeTrack?.mediaType === 'video') && (
        <section
          aria-label="Play do Sistema HardCore"
          aria-hidden={!isDrawerVisible}
          className={
            isDrawerVisible
              ? 'fixed bottom-16 left-0 right-0 z-40 bg-[#14161a]/98 backdrop-blur-md border-t border-zinc-800 shadow-2xl shadow-black/80'
              : 'fixed -left-[9999px] bottom-0 w-[340px] h-[220px] opacity-0 pointer-events-none overflow-hidden'
          }
        >
          <div className="max-w-4xl mx-auto p-4 sm:p-5 max-h-[68vh] overflow-y-auto space-y-3.5">
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                  <Headphones className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-zinc-100 truncate">
                    Play do Sistema HardCore
                  </h3>
                  <p className="text-[11px] text-zinc-400 truncate">
                    Vídeos e músicas offline ou seu próprio link
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setRepeatOne((prev) => !prev)}
                  aria-pressed={repeatOne}
                  aria-label={repeatOne ? 'Desativar repetir faixa' : 'Repetir faixa atual'}
                  title={repeatOne ? 'Repetindo faixa atual' : 'Repetir faixa'}
                  className={`min-w-[38px] min-h-[38px] px-2 flex items-center justify-center gap-1 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                    repeatOne
                      ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                      : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Repetir</span>
                </button>
                <button
                  type="button"
                  onClick={handleMinimize}
                  aria-label="Minimizar player de música"
                  title="Minimizar player"
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Fechar player de música"
                  title="Fechar gaveta"
                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Mode Switcher: System Offline Play vs Personal Link */}
            <div
              role="tablist"
              aria-label="Origem da reprodução"
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0b0c0e] border border-zinc-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'system'}
                onClick={() => setDrawerTab('system')}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  drawerTab === 'system'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Music2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Play do Sistema ({allTracks.length})</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'link'}
                onClick={() => setDrawerTab('link')}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  drawerTab === 'link'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Meu Link (Spotify / YouTube)</span>
              </button>
            </div>

            {streamError && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2"
              >
                {streamError}
              </p>
            )}

            {/* Video Player Container (kept mounted here; hidden visually when audio-only or audio track active so <video> never remounts) */}
            <div
              className={
                drawerTab === 'system' &&
                !externalEmbed &&
                activeTrack?.mediaType === 'video'
                  ? 'rounded-xl border border-zinc-800 bg-black/80 overflow-hidden'
                  : 'fixed -left-[9999px] w-px h-px opacity-0 pointer-events-none overflow-hidden'
              }
            >
              {drawerTab === 'system' &&
                !externalEmbed &&
                activeTrack?.mediaType === 'video' && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-zinc-900/90 border-b border-zinc-800 text-[11px]">
                    <span className="flex items-center gap-1.5 font-semibold text-emerald-300 truncate">
                      <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{activeTrack.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setVideoAudioOnly((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0b0c0e] border border-zinc-700 hover:border-emerald-500/60 text-zinc-200 font-medium shrink-0 cursor-pointer"
                    >
                      {videoAudioOnly ? (
                        <>
                          <Eye className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                          <span>Mostrar vídeo</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3 text-amber-300" aria-hidden="true" />
                          <span>Só áudio (economizar)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

              <video
                ref={videoRef}
                playsInline
                preload="auto"
                controls={!videoAudioOnly}
                onLoadedMetadata={syncPositionState}
                onSeeked={syncPositionState}
                onEnded={handleMediaEnded}
                onPlay={() => {
                  setIsPlaying(true);
                  syncPositionState();
                }}
                onPause={() => {
                  setIsPlaying(false);
                  syncPositionState();
                }}
                className={
                  videoAudioOnly
                    ? 'fixed -left-[9999px] w-px h-px opacity-0 pointer-events-none'
                    : 'w-full max-h-[200px] bg-black object-contain'
                }
              />
            </div>

            {drawerTab === 'system' ? (
              <div className="space-y-3">
                {/* Background & Battery-Saver Info */}
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 flex items-start gap-2 text-[11px] text-emerald-200 leading-relaxed">
                  <BatteryCharging
                    className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-emerald-300">
                      Play Offline & Tela Desligada:
                    </strong>{' '}
                    os vídeos e músicas do sistema funcionam sem internet, continuam em 2º plano com economia de bateria e você pode salvar seus próprios arquivos offline abaixo.
                  </span>
                </div>

                {/* Add Offline Videos & Music Picker */}
                <label className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-dashed border-emerald-500/50 hover:bg-emerald-500/15 text-xs font-bold text-emerald-300 flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <input
                    type="file"
                    accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.mp4,.webm,.mov,.m4v"
                    multiple
                    onChange={(e) => {
                      handleSelectOfflineFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                  <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Salvar Vídeos ou Músicas Offline do Aparelho</span>
                </label>

                {/* Filter + Clear Custom Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Filtrar mídia offline"
                    className="flex items-center gap-1.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mediaFilter === 'all'}
                      onClick={() => setMediaFilter('all')}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        mediaFilter === 'all'
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                          : 'bg-[#0b0c0e] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Tudo ({allTracks.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mediaFilter === 'audio'}
                      onClick={() => setMediaFilter('audio')}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        mediaFilter === 'audio'
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                          : 'bg-[#0b0c0e] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Músicas ({audioCount})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mediaFilter === 'video'}
                      onClick={() => setMediaFilter('video')}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                        mediaFilter === 'video'
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                          : 'bg-[#0b0c0e] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Vídeos ({videoCount})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {hiddenSystemIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRestoreSystemTracks}
                        className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Restaurar sistema</span>
                      </button>
                    )}
                    {customTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearCustomTracks}
                        className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Limpar meus salvos</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* System + Custom Offline Tracks List */}
                {filteredTracks.length > 0 ? (
                  <div className="space-y-1.5">
                    {filteredTracks.map(({ track, globalIndex }) => {
                      const isActive =
                        globalIndex === currentIndex && !externalEmbed;
                      const isCachedOffline =
                        track.source === 'custom' || cachedSystemIds.has(track.id);
                      return (
                        <div
                          key={track.id}
                          className={`w-full min-h-[46px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                            isActive
                              ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200'
                              : 'bg-[#0b0c0e] border-zinc-800 text-zinc-200 hover:border-zinc-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => playTrackAt(globalIndex)}
                            className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                          >
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-emerald-500 text-zinc-950'
                                  : 'bg-zinc-900 border border-zinc-700 text-emerald-400'
                              }`}
                            >
                              {track.mediaType === 'video' ? (
                                <Video className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Music2 className="w-4 h-4" aria-hidden="true" />
                              )}
                            </span>

                            <span className="min-w-0 flex-1">
                              <span
                                className={`block text-xs truncate ${
                                  isActive ? 'font-bold text-emerald-300' : 'font-semibold text-zinc-100'
                                }`}
                              >
                                {track.name}
                              </span>
                              <span className="flex items-center gap-1.5 text-[10px] text-zinc-400 truncate">
                                <span className="truncate">{track.subtitle}</span>
                                {isCachedOffline && (
                                  <span className="inline-flex items-center gap-0.5 text-emerald-400 shrink-0">
                                    <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
                                    <span>Offline</span>
                                  </span>
                                )}
                              </span>
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] font-semibold text-emerald-400">
                              {isActive ? (isPlaying ? 'Tocando' : 'Pausada') : '▶'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteTrack(track)}
                              aria-label={`Excluir ${track.name}`}
                              title="Excluir da playlist"
                              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#0b0c0e] border border-zinc-800 px-4 py-5 text-center space-y-2">
                    <p className="text-xs text-zinc-400">
                      Nenhuma música ou vídeo nesta lista no momento.
                    </p>
                    {hiddenSystemIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleRestoreSystemTracks}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Restaurar Play do Sistema</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* External Link Tab (Spotify / YouTube) */
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={streamUrlInput}
                      onChange={(e) => setStreamUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleLoadExternalStream();
                        }
                      }}
                      placeholder="Cole link de playlist Spotify ou YouTube..."
                      aria-label="Link do Spotify ou YouTube"
                      className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0b0c0e] border border-zinc-700 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={handleLoadExternalStream}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                    >
                      Tocar
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Prefere ouvir suas próprias músicas? Cole um link do Spotify ou YouTube. Para economizar bateria e tocar com a tela apagada, use a aba <strong>Play do Sistema</strong>.
                  </p>
                </div>

                {externalEmbed && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="font-semibold text-emerald-400">
                        {externalEmbed.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExternalEmbed(null)}
                        className="text-zinc-400 hover:text-rose-300 cursor-pointer"
                      >
                        Voltar ao Play do Sistema
                      </button>
                    </div>
                    <iframe
                      src={externalEmbed.src}
                      title={externalEmbed.label}
                      width="100%"
                      height={externalEmbed.provider === 'spotify' ? 152 : 180}
                      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                      className="w-full rounded-xl border border-zinc-800 bg-black"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Compact Floating Dock (Minimized Mode) OR Fixed Bottom Mini-Player Bar */}
      {isMinimized ? (
        <div
          role="region"
          aria-label="Mini-player minimizado"
          className="fixed bottom-4 right-4 z-40 flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#14161a]/95 backdrop-blur-md border border-emerald-500/55 shadow-2xl shadow-black/80"
        >
          {!externalEmbed && allTracks.length > 0 && (
            <button
              type="button"
              onClick={handleTogglePlayPause}
              aria-label={isPlaying ? 'Pausar música' : 'Tocar música'}
              title={isPlaying ? 'Pausar' : 'Tocar'}
              className="w-9 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleRestore}
            aria-label="Restaurar player de música"
            title="Expandir player de música"
            className="h-9 px-3 rounded-xl bg-[#0b0c0e] hover:bg-zinc-900 border border-zinc-700/80 text-zinc-100 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <span className="relative flex items-center justify-center">
              <Headphones className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              {(isPlaying || Boolean(externalEmbed)) && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400"
                />
              )}
            </span>
            <span>Música</span>
            <Maximize2 className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div
          role="region"
          aria-label="Mini-player de treino"
          className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#14161a]/95 backdrop-blur-md border-t-2 border-emerald-500/80 shadow-[0_-6px_20px_rgba(0,0,0,0.55)]"
        >
          <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsDrawerOpen((prev) => !prev)}
              className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer py-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                {!externalEmbed && activeTrack?.mediaType === 'video' ? (
                  <Video className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Music2 className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs sm:text-sm font-bold text-zinc-100 truncate">
                  {barTitle}
                </span>
                <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-400 truncate">
                  <span className="truncate">{barSubtitle}</span>
                  {isDrawerOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                </span>
              </span>
            </button>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handlePrevTrack}
                aria-label="Faixa anterior"
                title="Anterior"
                className="w-9 h-9 rounded-full bg-[#0b0c0e] border border-zinc-700 hover:border-zinc-500 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <SkipBack className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlayPause}
                aria-label={isPlaying ? 'Pausar reprodução' : 'Tocar reprodução'}
                title={isPlaying ? 'Pausar' : 'Tocar'}
                className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 flex items-center justify-center transition-colors cursor-pointer shadow-sm"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleNextTrack}
                aria-label="Próxima faixa"
                title="Próxima"
                className="w-9 h-9 rounded-full bg-[#0b0c0e] border border-zinc-700 hover:border-zinc-500 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsDrawerOpen((prev) => !prev)}
                aria-label={isDrawerOpen ? 'Fechar playlist' : 'Abrir playlist'}
                title="Abrir Play do Sistema"
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  isDrawerOpen
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                    : 'bg-[#0b0c0e] border-zinc-700 hover:border-zinc-500 text-zinc-200'
                }`}
              >
                <ListMusic className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleMinimize}
                aria-label="Minimizar player"
                title="Minimizar player"
                className="w-9 h-9 rounded-full bg-[#0b0c0e] border border-zinc-700 hover:border-zinc-500 text-zinc-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      <audio
        ref={audioRef}
        preload="auto"
        onLoadedMetadata={syncPositionState}
        onSeeked={syncPositionState}
        onEnded={handleMediaEnded}
        onPlay={() => {
          setIsPlaying(true);
          syncPositionState();
        }}
        onPause={() => {
          setIsPlaying(false);
          syncPositionState();
        }}
      />
    </div>
  );
}
