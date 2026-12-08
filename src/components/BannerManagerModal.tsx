import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  ImagePlus,
  Loader2,
  Megaphone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AcademyBanner, AcademyBannerTag } from '../types/workout';
import { compressBannerFile } from '../utils/imageCompression';
import { deleteAcademyBanner, saveAcademyBanner } from '../utils/fittrackStore';
import { getSafeBannerHref } from './PromoBannerCarousel';

interface BannerManagerModalProps {
  isOpen: boolean;
  academyCode: string;
  academyName?: string;
  banners: AcademyBanner[];
  onClose: () => void;
}

const BANNER_TAGS: AcademyBannerTag[] = [
  'Promoção',
  'Aviso Importante',
  'Evento / Aulão',
  'Novidade',
];

export function BannerManagerModal({
  isOpen,
  academyCode,
  academyName,
  banners,
  onClose,
}: BannerManagerModalProps) {
  const [tag, setTag] = useState<AcademyBannerTag>('Promoção');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [imageOnly, setImageOnly] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [isProcessingImg, setIsProcessingImg] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setSuccessMsg('');
  }, [isOpen]);

  if (!isOpen) return null;

  const handleImageChange = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsProcessingImg(true);
    try {
      const compressed = await compressBannerFile(file);
      setImagePreviewUrl(compressed);
    } catch {
      setErrorMsg('Não foi possível processar a imagem selecionada.');
    } finally {
      setIsProcessingImg(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanTitle = title.trim();
    if (!imagePreviewUrl) {
      setErrorMsg('Selecione uma imagem horizontal para o banner.');
      return;
    }

    const trimmedLink = linkUrl.trim();
    let safeLink: string | undefined;
    if (trimmedLink) {
      const validated = getSafeBannerHref(trimmedLink);
      if (!validated) {
        setErrorMsg(
          'Link inválido. Use um endereço válido começando com https:// ou http://.'
        );
        return;
      }
      safeLink = validated;
    }

    setIsSaving(true);
    try {
      const newBanner: AcademyBanner = {
        id: `banner-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        gymCode: academyCode,
        tag,
        title: cleanTitle,
        description: description.trim() || undefined,
        imageUrl: imagePreviewUrl,
        linkUrl: safeLink,
        imageOnly: Boolean(imageOnly),
        createdAt: new Date().toISOString(),
      };

      const res = await saveAcademyBanner(academyCode, newBanner);
      if (!res.syncedToCloud) {
        setErrorMsg(
          'Não foi possível publicar o banner no Firebase. Verifique sua conexão.'
        );
        return;
      }

      setTitle('');
      setDescription('');
      setLinkUrl('');
      setImageOnly(false);
      setImagePreviewUrl('');
      setTag('Promoção');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setSuccessMsg('Banner publicado! Já está visível no topo do app dos alunos.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteBanner = async (bannerId: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    setDeletingId(bannerId);
    try {
      const res = await deleteAcademyBanner(academyCode, bannerId);
      if (!res.syncedToCloud) {
        setErrorMsg('Não foi possível remover o banner. Verifique sua conexão.');
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="banner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#14161a] border border-zinc-800 shadow-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#22c55e] shrink-0" aria-hidden="true" />
              <h2
                id="banner-modal-title"
                className="font-display text-lg sm:text-xl font-bold text-zinc-100"
              >
                Promoções & Avisos da Academia
              </h2>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              Cadastre banners com imagem para aparecerem no topo do aplicativo dos alunos
              {academyName ? ` da ${academyName}` : ''}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de banners"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-zinc-800 bg-[#0b0c0e] text-zinc-400 hover:text-zinc-100 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div>
            <label
              htmlFor="banner-image-file"
              className="block text-xs font-semibold text-zinc-300 mb-1.5"
            >
              Imagem do Banner (1200x400px recomendada) *
            </label>
            <input
              ref={fileInputRef}
              id="banner-image-file"
              type="file"
              accept="image/*"
              onChange={(e) => void handleImageChange(e.target.files?.[0])}
              className="block w-full text-xs text-zinc-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-zinc-700 file:bg-[#0b0c0e] file:text-xs file:font-semibold file:text-zinc-100 hover:file:bg-zinc-800 file:cursor-pointer cursor-pointer rounded-xl border border-zinc-800 bg-[#0b0c0e] p-2"
            />
            {isProcessingImg && (
              <div className="mt-2 flex items-center gap-2 text-xs text-zinc-400">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Otimizando imagem do banner...</span>
              </div>
            )}
            {imagePreviewUrl && (
              <div className="mt-2.5 relative w-full aspect-[3/1] rounded-xl overflow-hidden border border-slate-700 bg-[#0f172a]">
                <img
                  src={imagePreviewUrl}
                  alt={title.trim() || 'Prévia do banner'}
                  className="w-full h-full object-contain block"
                />
                {!imageOnly && (title.trim() || description.trim()) && (
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/25 to-transparent flex flex-col justify-end p-3">
                    <span className="inline-block w-fit bg-[#22c55e] text-[#052e16] text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full mb-1">
                      {tag}
                    </span>
                    {title.trim() && (
                      <p className="text-sm font-extrabold text-white truncate">
                        {title.trim()}
                      </p>
                    )}
                    {description.trim() && (
                      <p className="text-[11px] text-slate-300 truncate">
                        {description.trim()}
                      </p>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setImagePreviewUrl('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remover imagem selecionada"
                  className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-black/70 text-zinc-200 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            {!imagePreviewUrl && !isProcessingImg && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2 w-full py-3 rounded-xl border border-dashed border-zinc-700 hover:border-[#22c55e]/60 bg-[#0b0c0e]/70 text-xs text-zinc-400 hover:text-zinc-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#22c55e]" aria-hidden="true" />
                <span>Toque para escolher uma imagem do dispositivo</span>
              </button>
            )}
          </div>

          <label className="flex items-center gap-2.5 rounded-xl bg-[#0b0c0e] border border-zinc-800 px-3.5 py-2.5 cursor-pointer hover:border-zinc-700 transition-colors">
            <input
              type="checkbox"
              checked={imageOnly}
              onChange={(e) => setImageOnly(e.target.checked)}
              className="w-4 h-4 accent-[#22c55e] rounded cursor-pointer shrink-0"
            />
            <span className="text-xs font-medium text-zinc-200 select-none">
              🖼️ Banner Só Imagem (Arte pronta — não exibir texto nem sombra por cima)
            </span>
          </label>

          <div
            className={`space-y-3.5 transition-opacity ${
              imageOnly ? 'opacity-50' : ''
            }`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="banner-tag-select"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Etiqueta (Tag)
                </label>
                <select
                  id="banner-tag-select"
                  value={tag}
                  onChange={(e) => setTag(e.target.value as AcademyBannerTag)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0b0c0e] border border-zinc-800 text-sm text-zinc-100 focus:outline-none focus:border-[#22c55e]"
                >
                  {BANNER_TAGS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="banner-title-input"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  Título em Destaque (Opcional)
                </label>
                <input
                  id="banner-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Plano Anual 25% OFF"
                  maxLength={80}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0b0c0e] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#22c55e]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="banner-desc-input"
                className="block text-xs font-semibold text-zinc-300 mb-1.5"
              >
                Texto curto / Subtítulo (Opcional)
              </label>
              <input
                id="banner-desc-input"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Válido até sexta-feira na recepção!"
                maxLength={140}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0b0c0e] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#22c55e]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="banner-link-input"
              className="block text-xs font-semibold text-zinc-300 mb-1.5"
            >
              Link de Ação (Ex: WhatsApp da Academia - Opcional)
            </label>
            <input
              id="banner-link-input"
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://wa.me/55..."
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0b0c0e] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#22c55e]"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3.5 py-2.5 text-xs text-emerald-200"
            >
              {successMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving || isProcessingImg}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#22c55e] hover:bg-[#16a34a] disabled:opacity-50 text-[#052e16] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Publicando banner...</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                <span>Publicar Banner no App</span>
              </>
            )}
          </button>
        </form>

        <div className="border-t border-zinc-800 pt-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <strong className="text-xs font-bold text-[#22c55e]">
              Banners Ativos na Academia ({banners.length})
            </strong>
          </div>

          {banners.length === 0 ? (
            <p className="text-xs text-zinc-400 bg-[#0b0c0e] border border-zinc-800 rounded-xl px-3.5 py-3">
              Nenhum banner cadastrado ainda. O carrossel aparece automaticamente para os alunos assim que você publicar o primeiro banner.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
              {banners.map((banner) => {
                const safeHref = getSafeBannerHref(banner.linkUrl);
                return (
                  <div
                    key={banner.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#0b0c0e] border border-zinc-800 p-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={banner.imageUrl}
                        alt={banner.title || 'Banner da academia'}
                        className="w-24 aspect-[3/1] rounded-lg object-contain bg-[#0f172a] shrink-0 border border-zinc-700"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {banner.imageOnly || (!banner.title.trim() && !banner.description?.trim()) ? (
                            <span className="inline-block bg-zinc-800 text-zinc-200 border border-zinc-700 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full">
                              Só Imagem
                            </span>
                          ) : (
                            <span className="inline-block bg-[#22c55e]/20 text-[#22c55e] border border-[#22c55e]/35 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full">
                              {banner.tag}
                            </span>
                          )}
                          {safeHref && (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-[10px] text-sky-400 hover:underline"
                            >
                              <span>Link</span>
                              <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                        <p className="text-xs font-bold text-zinc-100 truncate mt-0.5">
                          {banner.title.trim() ||
                            (!banner.imageOnly && banner.description?.trim()) ||
                            'Banner Só Imagem (arte pronta)'}
                        </p>
                        {!banner.imageOnly && banner.title.trim() && banner.description && (
                          <p className="text-[11px] text-zinc-400 truncate">
                            {banner.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={deletingId === banner.id}
                      onClick={() => void handleDeleteBanner(banner.id)}
                      aria-label={`Excluir banner ${banner.title}`}
                      className="min-w-[38px] min-h-[38px] rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {deletingId === banner.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-700 text-xs font-semibold text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
