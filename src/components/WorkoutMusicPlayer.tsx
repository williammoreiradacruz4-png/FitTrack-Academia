import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Headphones,
  ListMusic,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';

const PLAYER_MINIMIZED_STORAGE_KEY = 'hardcore_player_minimized_v1';

function loadInitialMinimized(): boolean {
  try {
    return window.localStorage.getItem(PLAYER_MINIMIZED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface LocalTrack {
  id: string;
  name: string;
  url: string;
}

interface ExternalEmbed {
  provider: 'spotify' | 'youtube';
  src: string;
  label: string;
}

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

export function WorkoutMusicPlayer() {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState<boolean>(loadInitialMinimized);
  const [localTracks, setLocalTracks] = useState<LocalTrack[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [streamUrlInput, setStreamUrlInput] = useState('');
  const [externalEmbed, setExternalEmbed] = useState<ExternalEmbed | null>(null);
  const [streamError, setStreamError] = useState('');

  const audioRef = useRef<HTMLAudioElement>(null);
  const tracksRef = useRef<LocalTrack[]>([]);
  tracksRef.current = localTracks;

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

  // Cleanup blob object URLs on unmount
  useEffect(() => {
    return () => {
      tracksRef.current.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, []);

  const playTrackAt = (index: number, list: LocalTrack[] = localTracks) => {
    const audioEl = audioRef.current;
    if (!audioEl || list.length === 0) return;

    const safeIndex = ((index % list.length) + list.length) % list.length;
    const track = list[safeIndex];
    setCurrentIndex(safeIndex);
    setExternalEmbed(null);
    setStreamError('');

    audioEl.src = track.url;
    void audioEl
      .play()
      .then(() => {
        setIsPlaying(true);
      })
      .catch(() => {
        setIsPlaying(false);
      });
  };

  const handleSelectAudioFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const audioFiles = Array.from(files).filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(f.name)
    );
    if (audioFiles.length === 0) {
      setStreamError('Selecione arquivos de áudio válidos (MP3, M4A, WAV, OGG).');
      return;
    }

    localTracks.forEach((t) => URL.revokeObjectURL(t.url));

    const now = Date.now();
    const nextTracks: LocalTrack[] = audioFiles.map((file, idx) => ({
      id: `track-${now}-${idx}`,
      name: file.name.replace(/\.[^/.]+$/, ''),
      url: URL.createObjectURL(file),
    }));

    setLocalTracks(nextTracks);
    setStreamError('');
    playTrackAt(0, nextTracks);
  };

  const handleTogglePlayPause = () => {
    const audioEl = audioRef.current;
    if (!audioEl || localTracks.length === 0) {
      setIsDrawerOpen((prev) => !prev);
      return;
    }

    if (!audioEl.src) {
      playTrackAt(currentIndex);
      return;
    }

    if (audioEl.paused) {
      void audioEl
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      audioEl.pause();
      setIsPlaying(false);
    }
  };

  const handlePrevTrack = () => {
    if (localTracks.length === 0) {
      setIsDrawerOpen(true);
      return;
    }
    playTrackAt(currentIndex - 1);
  };

  const handleNextTrack = () => {
    if (localTracks.length === 0) {
      setIsDrawerOpen(true);
      return;
    }
    playTrackAt(currentIndex + 1);
  };

  const handleLoadExternalStream = () => {
    const parsed = parseMusicStreamUrl(streamUrlInput);
    if (!parsed) {
      setStreamError('Cole um link válido do Spotify ou YouTube.');
      return;
    }

    const audioEl = audioRef.current;
    if (audioEl && !audioEl.paused) {
      audioEl.pause();
      setIsPlaying(false);
    }

    setStreamError('');
    setExternalEmbed(parsed);
  };

  const handleClearLocalTracks = () => {
    const audioEl = audioRef.current;
    if (audioEl) {
      audioEl.pause();
      audioEl.removeAttribute('src');
    }
    localTracks.forEach((t) => URL.revokeObjectURL(t.url));
    setLocalTracks([]);
    setCurrentIndex(0);
    setIsPlaying(false);
  };

  const activeTrack = localTracks[currentIndex] ?? null;

  const barTitle = externalEmbed
    ? externalEmbed.label
    : activeTrack
      ? activeTrack.name
      : 'Toque para escolher suas músicas';

  const barSubtitle = externalEmbed
    ? externalEmbed.provider === 'spotify'
      ? 'Player Spotify incorporado no App'
      : 'Player YouTube incorporado no App'
    : activeTrack
      ? `Faixa ${currentIndex + 1} de ${localTracks.length} · ${
          isPlaying ? 'Tocando no App' : 'Pausada'
        }`
      : 'MP3 Offline ou Spotify / YouTube';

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
      {/* Expandable Playlist Drawer (kept mounted offscreen while an external embed is active so playback isn't interrupted when minimized) */}
      {(isDrawerVisible || Boolean(externalEmbed)) && (
        <section
          aria-label="Player de Treino HardCore"
          aria-hidden={!isDrawerVisible}
          className={
            isDrawerVisible
              ? 'fixed bottom-16 left-0 right-0 z-40 bg-[#14161a]/98 backdrop-blur-md border-t border-zinc-800 shadow-2xl shadow-black/80'
              : 'fixed -left-[9999px] bottom-0 w-[320px] h-[170px] opacity-0 pointer-events-none overflow-hidden'
          }
        >
          <div className="max-w-4xl mx-auto p-4 sm:p-5 max-h-[62vh] overflow-y-auto space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <Headphones className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-zinc-100">
                    Player de Treino HardCore
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Ouça MP3 do aparelho offline ou conecte Spotify / YouTube
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleMinimize}
                  aria-label="Minimizar player de música"
                  title="Minimizar player"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 cursor-pointer"
                >
                  <Minimize2 className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label="Fechar player de música"
                  title="Fechar gaveta"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {streamError && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3 py-2"
              >
                {streamError}
              </p>
            )}

            {/* Local Audio Picker (MP3 / Offline) */}
            <label className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-dashed border-emerald-500/50 hover:bg-emerald-500/15 text-xs font-bold text-emerald-300 flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <input
                type="file"
                accept="audio/*"
                multiple
                onChange={(e) => {
                  handleSelectAudioFiles(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
              <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Selecionar Músicas do Celular / PC (MP3 / Offline)</span>
            </label>

            {/* Spotify / YouTube Link Input */}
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

            {/* External Embed Player */}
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
                    Fechar embed
                  </button>
                </div>
                <iframe
                  src={externalEmbed.src}
                  title={externalEmbed.label}
                  width="100%"
                  height={externalEmbed.provider === 'spotify' ? 152 : 170}
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  className="w-full rounded-xl border border-zinc-800 bg-black"
                />
              </div>
            )}

            {/* Local Playlist Tracks */}
            {localTracks.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>
                    Playlist local ({localTracks.length} faixa
                    {localTracks.length === 1 ? '' : 's'})
                  </span>
                  <button
                    type="button"
                    onClick={handleClearLocalTracks}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Limpar</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {localTracks.map((track, idx) => {
                    const isActive = idx === currentIndex && !externalEmbed;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => playTrackAt(idx)}
                        className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300 font-bold'
                            : 'bg-[#0b0c0e] border-zinc-800 text-zinc-200 hover:border-zinc-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0 truncate">
                          <Music2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{track.name}</span>
                        </span>
                        <span className="text-[11px] shrink-0">
                          {isActive ? (isPlaying ? 'Tocando' : 'Pausada') : '▶'}
                        </span>
                      </button>
                    );
                  })}
                </div>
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
          {localTracks.length > 0 && (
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
                  className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 animate-pulse"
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
                <Music2 className="w-4 h-4" aria-hidden="true" />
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
                aria-label="Música anterior"
                title="Anterior"
                className="w-9 h-9 rounded-full bg-[#0b0c0e] border border-zinc-700 hover:border-zinc-500 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <SkipBack className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlayPause}
                aria-label={isPlaying ? 'Pausar música' : 'Tocar música'}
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
                aria-label="Próxima música"
                title="Próxima"
                className="w-9 h-9 rounded-full bg-[#0b0c0e] border border-zinc-700 hover:border-zinc-500 text-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsDrawerOpen((prev) => !prev)}
                aria-label={isDrawerOpen ? 'Fechar playlist' : 'Abrir playlist'}
                title="Abrir Playlist"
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
        onEnded={handleNextTrack}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />
    </div>
  );
}
