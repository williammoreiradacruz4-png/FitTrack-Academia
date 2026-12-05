import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  Link2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  SystemPlaylistMediaKind,
  SystemPlaylistTrack,
} from '../types/workout';
import {
  BUILT_IN_SYSTEM_PLAYLIST,
  resolveCachedSystemMediaUrl,
} from '../utils/audioPlaylistStorage';
import {
  MAX_SYSTEM_MEDIA_FILE_BYTES,
  deleteSystemPlaylistTrack,
  hideBuiltInSystemTrack,
  resolveSystemPlaylistTrackPlayableSource,
  restoreBuiltInSystemTracks,
  saveSystemPlaylistFileTrack,
  saveSystemPlaylistUrlTrack,
  subscribeSystemPlaylist,
} from '../utils/fittrackStore';

interface SystemPlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function detectMediaKindFromFile(file: File): SystemPlaylistMediaKind | null {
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

function formatFileSizeMb(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SystemPlaylistModal({
  isOpen,
  onClose,
}: SystemPlaylistModalProps) {
  const [cloudTracks, setCloudTracks] = useState<SystemPlaylistTrack[]>([]);
  const [hiddenBuiltInIds, setHiddenBuiltInIds] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [uploadPercent, setUploadPercent] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Optional direct URL form
  const [urlName, setUrlName] = useState('');
  const [urlValue, setUrlValue] = useState('');
  const [urlMediaType, setUrlMediaType] =
    useState<SystemPlaylistMediaKind>('audio');

  // Preview playback inside modal
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<SystemPlaylistMediaKind>('audio');
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const audioPreviewRef = useRef<HTMLAudioElement>(null);
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const previewObjectUrlsRef = useRef<string[]>([]);

  const stopPreview = () => {
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current.removeAttribute('src');
      audioPreviewRef.current.load();
    }
    if (videoPreviewRef.current) {
      videoPreviewRef.current.pause();
      videoPreviewRef.current.removeAttribute('src');
      videoPreviewRef.current.load();
    }
    setPreviewId(null);
    setIsPreviewPlaying(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopPreview();
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setUploadStatusText('');
    setUploadPercent(0);

    const unsub = subscribeSystemPlaylist(({ tracks, hiddenBuiltInIds: hidden }) => {
      setCloudTracks(tracks);
      setHiddenBuiltInIds(hidden);
    });

    return () => {
      unsub();
      stopPreview();
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      previewObjectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isUploading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isUploading, onClose]);

  if (!isOpen) return null;

  const visibleBuiltIn = BUILT_IN_SYSTEM_PLAYLIST.filter(
    (item) => !hiddenBuiltInIds.includes(item.id)
  );

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const valid: { file: File; kind: SystemPlaylistMediaKind }[] = [];
    Array.from(fileList).forEach((file) => {
      const kind = detectMediaKindFromFile(file);
      if (kind) valid.push({ file, kind });
    });

    if (valid.length === 0) {
      setErrorMsg(
        'Selecione arquivos de música (MP3, M4A, WAV, OGG) ou vídeo (MP4, WEBM, MOV).'
      );
      return;
    }

    const oversized = valid.filter(
      ({ file }) => file.size > MAX_SYSTEM_MEDIA_FILE_BYTES
    );
    if (oversized.length > 0 && valid.length === oversized.length) {
      setErrorMsg(
        `O arquivo ultrapassa o limite de 100 MB por envio (${oversized[0].file.name}). Comprima o arquivo ou adicione por link direto abaixo.`
      );
      return;
    }

    setIsUploading(true);
    setErrorMsg('');
    setSuccessMsg('');
    let uploadedCount = 0;
    const skippedMessages: string[] = [];

    try {
      for (let i = 0; i < valid.length; i++) {
        const { file, kind } = valid[i];
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        setUploadStatusText(
          `Enviando ${i + 1} de ${valid.length}: ${cleanName}...`
        );
        setUploadPercent(5);

        const res = await saveSystemPlaylistFileTrack(
          file,
          cleanName,
          kind,
          (pct) => setUploadPercent(pct)
        );
        if (res.syncedToCloud) {
          uploadedCount++;
        } else if (res.error) {
          skippedMessages.push(`${cleanName}: ${res.error}`);
        }
      }

      if (uploadedCount > 0) {
        setSuccessMsg(
          `${uploadedCount} ${
            uploadedCount === 1 ? 'arquivo publicado' : 'arquivos publicados'
          } na Play do Sistema para todos os alunos.`
        );
      }
      if (skippedMessages.length > 0) {
        setErrorMsg(skippedMessages[0]);
      }
    } finally {
      setIsUploading(false);
      setUploadStatusText('');
      setUploadPercent(0);
    }
  };

  const handleAddDirectUrl = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanName = urlName.trim();
    const cleanUrl = urlValue.trim();
    if (!cleanName || !cleanUrl) {
      setErrorMsg('Preencha o título e o link direto do áudio ou vídeo.');
      return;
    }
    try {
      new URL(cleanUrl);
    } catch {
      setErrorMsg('Informe um link válido (https://...).');
      return;
    }

    setIsUploading(true);
    try {
      const res = await saveSystemPlaylistUrlTrack(
        cleanName,
        urlMediaType,
        cleanUrl
      );
      if (res.syncedToCloud) {
        setUrlName('');
        setUrlValue('');
        setSuccessMsg(
          `"${cleanName}" publicado na Play do Sistema para todos os alunos.`
        );
      } else {
        setErrorMsg(
          'Não foi possível salvar no Firebase. Verifique sua conexão.'
        );
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handlePreviewBuiltIn = async (
    id: string,
    url: string,
    kind: SystemPlaylistMediaKind
  ) => {
    if (previewId === id && isPreviewPlaying) {
      stopPreview();
      return;
    }
    stopPreview();
    setPreviewId(id);
    setPreviewKind(kind);

    const { objectUrl, fallbackUrl } = await resolveCachedSystemMediaUrl(url);
    const src = objectUrl ?? fallbackUrl;
    if (objectUrl) previewObjectUrlsRef.current.push(objectUrl);

    const el = kind === 'video' ? videoPreviewRef.current : audioPreviewRef.current;
    if (!el) return;
    el.src = src;
    el.load();
    void el
      .play()
      .then(() => setIsPreviewPlaying(true))
      .catch(() => setIsPreviewPlaying(false));
  };

  const handlePreviewCloud = async (track: SystemPlaylistTrack) => {
    if (previewId === track.id && isPreviewPlaying) {
      stopPreview();
      return;
    }
    stopPreview();
    setPreviewId(track.id);
    setPreviewKind(track.mediaType);

    const { objectUrl, fallbackUrl } =
      await resolveSystemPlaylistTrackPlayableSource(track);
    const src = objectUrl ?? fallbackUrl;
    if (!src) {
      setErrorMsg('Não foi possível carregar este arquivo para pré-visualizar.');
      setPreviewId(null);
      return;
    }
    if (objectUrl) previewObjectUrlsRef.current.push(objectUrl);

    const el =
      track.mediaType === 'video'
        ? videoPreviewRef.current
        : audioPreviewRef.current;
    if (!el) return;
    el.src = src;
    el.load();
    void el
      .play()
      .then(() => setIsPreviewPlaying(true))
      .catch(() => setIsPreviewPlaying(false));
  };

  const handleDeleteCloud = async (track: SystemPlaylistTrack) => {
    if (previewId === track.id) stopPreview();
    const res = await deleteSystemPlaylistTrack(track);
    if (!res.syncedToCloud) {
      setErrorMsg('Não foi possível excluir do Firebase. Verifique sua conexão.');
    }
  };

  const handleDeleteBuiltIn = async (builtInId: string) => {
    if (previewId === builtInId) stopPreview();
    const res = await hideBuiltInSystemTrack(builtInId);
    if (!res.syncedToCloud) {
      setErrorMsg('Não foi possível remover do Firebase. Verifique sua conexão.');
    }
  };

  const handleRestoreDefaults = async () => {
    const res = await restoreBuiltInSystemTracks(hiddenBuiltInIds);
    if (res.syncedToCloud) {
      setSuccessMsg('Faixas padrão do sistema restauradas.');
    } else {
      setErrorMsg('Não foi possível restaurar no Firebase.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="system-playlist-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isUploading) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl bg-[#14161a] border border-zinc-800 rounded-t-3xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-400">
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Exclusivo Modo Criador</span>
            </div>
            <h2
              id="system-playlist-modal-title"
              className="font-display text-xl font-bold text-zinc-50 mt-0.5"
            >
              Play do Sistema (Músicas & Vídeos Offline)
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className="rounded-xl bg-orange-500/10 border border-orange-500/35 px-3.5 py-2.5 text-xs text-zinc-200 leading-relaxed">
            <strong className="text-orange-300">Controle Global do Sistema:</strong>{' '}
            somente você pode adicionar ou excluir músicas e vídeos da{' '}
            <strong>Play do Sistema</strong>. Todos os alunos recebem automaticamente no app e salvam offline no aparelho.
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3.5 py-2.5"
            >
              {errorMsg}
            </p>
          )}

          {successMsg && (
            <p
              role="status"
              className="text-xs font-medium text-emerald-300 bg-emerald-500/10 border border-emerald-500/35 rounded-xl px-3.5 py-2.5 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{successMsg}</span>
            </p>
          )}

          {/* Upload Dropzone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (!isUploading) void handleUploadFiles(e.dataTransfer.files);
            }}
            className={`block rounded-2xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-orange-400 bg-orange-500/15'
                : 'border-zinc-700 hover:border-orange-500/60 bg-[#0b0c0e]'
            }`}
          >
            <input
              type="file"
              accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.mp4,.webm,.mov,.m4v"
              multiple
              disabled={isUploading}
              onChange={(e) => {
                if (e.target.files) void handleUploadFiles(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
            <div className="w-11 h-11 rounded-2xl bg-orange-500/15 border border-orange-500/40 flex items-center justify-center mx-auto mb-2.5 text-orange-400">
              <FolderOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-bold text-zinc-100">
              {isUploading
                ? uploadStatusText || 'Publicando na Play do Sistema...'
                : 'Selecionar Músicas e Vídeos do PC'}
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              MP3, M4A, WAV, OGG, MP4, WEBM ou MOV (até 100 MB por arquivo)
            </p>
            {isUploading && uploadPercent > 0 && (
              <div className="mt-3 w-full max-w-xs mx-auto h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-orange-500 transition-all duration-200"
                  style={{ width: `${uploadPercent}%` }}
                />
              </div>
            )}
            {!isUploading && (
              <span className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 text-zinc-950 text-xs font-bold">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Escolher Arquivos</span>
              </span>
            )}
          </label>

          {/* Optional Direct URL Form */}
          <form
            onSubmit={handleAddDirectUrl}
            className="rounded-xl bg-[#0b0c0e] border border-zinc-800 p-3.5 space-y-2.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-200">
              <Link2 className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
              <span>Ou adicionar por link direto (MP3 / MP4)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                placeholder="Nome da música ou vídeo"
                value={urlName}
                onChange={(e) => setUrlName(e.target.value)}
                disabled={isUploading}
                className="sm:col-span-4 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#14161a] border border-zinc-700 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
              />
              <input
                type="url"
                placeholder="https://.../arquivo.mp3 ou .mp4"
                value={urlValue}
                onChange={(e) => setUrlValue(e.target.value)}
                disabled={isUploading}
                className="sm:col-span-5 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#14161a] border border-zinc-700 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
              />
              <select
                value={urlMediaType}
                onChange={(e) =>
                  setUrlMediaType(e.target.value as SystemPlaylistMediaKind)
                }
                aria-label="Tipo de mídia"
                disabled={isUploading}
                className="sm:col-span-3 min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#14161a] border border-zinc-700 text-xs text-zinc-100 focus:outline-none focus:border-orange-500"
              >
                <option value="audio">Música</option>
                <option value="video">Vídeo</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={isUploading}
              className="min-h-[38px] px-4 py-1.5 rounded-xl border border-orange-500/45 bg-orange-500/15 hover:bg-orange-500 hover:text-zinc-950 text-xs font-bold text-orange-300 transition-colors cursor-pointer"
            >
              Publicar link na Play do Sistema
            </button>
          </form>

          {/* Video preview area (visible only while previewing a video) */}
          <div
            className={
              previewId && previewKind === 'video'
                ? 'rounded-xl border border-zinc-800 bg-black overflow-hidden'
                : 'hidden'
            }
          >
            <video
              ref={videoPreviewRef}
              playsInline
              controls
              onEnded={() => setIsPreviewPlaying(false)}
              onPause={() => setIsPreviewPlaying(false)}
              onPlay={() => setIsPreviewPlaying(true)}
              className="w-full max-h-[190px] bg-black object-contain"
            />
          </div>
          <audio
            ref={audioPreviewRef}
            onEnded={() => setIsPreviewPlaying(false)}
            onPause={() => setIsPreviewPlaying(false)}
            onPlay={() => setIsPreviewPlaying(true)}
          />

          {/* Published System Tracks List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-zinc-300 uppercase tracking-wider">
                Faixas ativas para os alunos (
                {cloudTracks.length + visibleBuiltIn.length})
              </h3>
              {hiddenBuiltInIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleRestoreDefaults()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-400 hover:text-orange-300 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restaurar faixas padrão</span>
                </button>
              )}
            </div>

            {/* Creator-uploaded Cloud Tracks */}
            {cloudTracks.map((track) => {
              const isThisPlaying = previewId === track.id && isPreviewPlaying;
              return (
                <div
                  key={track.id}
                  className="px-3 py-2.5 rounded-xl bg-[#0b0c0e] border border-orange-500/35 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-lg bg-orange-500/15 border border-orange-500/40 flex items-center justify-center text-orange-400 shrink-0">
                      {track.mediaType === 'video' ? (
                        <Video className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Music2 className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-zinc-100 truncate">
                        {track.name}
                      </p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        Criador ·{' '}
                        {track.mediaType === 'video' ? 'Vídeo' : 'Música'}
                        {track.sizeBytes
                          ? ` · ${formatFileSizeMb(track.sizeBytes)}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handlePreviewCloud(track)}
                      aria-label={isThisPlaying ? 'Pausar prévia' : 'Ouvir prévia'}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 hover:border-orange-500 cursor-pointer"
                    >
                      {isThisPlaying ? (
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCloud(track)}
                      aria-label={`Excluir ${track.name}`}
                      title="Excluir da Play do Sistema"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Built-in Offline Tracks */}
            {visibleBuiltIn.map((item) => {
              const isThisPlaying = previewId === item.id && isPreviewPlaying;
              return (
                <div
                  key={item.id}
                  className="px-3 py-2.5 rounded-xl bg-[#0b0c0e] border border-zinc-800 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-700 flex items-center justify-center text-emerald-400 shrink-0">
                      {item.mediaType === 'video' ? (
                        <Video className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Music2 className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-zinc-100 truncate">
                        {item.name}
                      </p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void handlePreviewBuiltIn(
                          item.id,
                          item.url,
                          item.mediaType
                        )
                      }
                      aria-label={isThisPlaying ? 'Pausar prévia' : 'Ouvir prévia'}
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 hover:border-emerald-500 cursor-pointer"
                    >
                      {isThisPlaying ? (
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBuiltIn(item.id)}
                      aria-label={`Excluir ${item.name}`}
                      title="Excluir da Play do Sistema"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
