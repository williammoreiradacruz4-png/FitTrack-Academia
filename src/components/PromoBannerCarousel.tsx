import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { AcademyBanner } from '../types/workout';

interface PromoBannerCarouselProps {
  banners: AcademyBanner[];
}

export function getSafeBannerHref(rawUrl?: string): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  const candidate =
    /^https?:\/\//i.test(trimmed) || trimmed.startsWith('//')
      ? trimmed
      : /^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)
        ? `https://${trimmed}`
        : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function PromoBannerCarousel({ banners }: PromoBannerCarouselProps) {
  const count = banners.length;
  const hasLoop = count > 1;

  const [trackIndex, setTrackIndex] = useState<number>(() => (hasLoop ? 1 : 0));
  const [isTransitionEnabled, setIsTransitionEnabled] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const rafIdsRef = useRef<number[]>([]);

  const clearPendingRafs = useCallback(() => {
    rafIdsRef.current.forEach((id) => window.cancelAnimationFrame(id));
    rafIdsRef.current = [];
  }, []);

  const reenableTransitionNextFrame = useCallback(() => {
    clearPendingRafs();
    const id1 = window.requestAnimationFrame(() => {
      const id2 = window.requestAnimationFrame(() => {
        setIsTransitionEnabled(true);
      });
      rafIdsRef.current.push(id2);
    });
    rafIdsRef.current.push(id1);
  }, [clearPendingRafs]);

  useEffect(() => {
    return () => clearPendingRafs();
  }, [clearPendingRafs]);

  // Reset track safely whenever banner count changes
  useEffect(() => {
    setIsTransitionEnabled(false);
    setTrackIndex(count > 1 ? 1 : 0);
    reenableTransitionNextFrame();
  }, [count, reenableTransitionNextFrame]);

  const extendedSlides = useMemo(() => {
    if (count === 0) return [];
    if (count === 1) return [{ banner: banners[0], key: banners[0].id }];
    return [
      { banner: banners[count - 1], key: `clone-prev-${banners[count - 1].id}` },
      ...banners.map((banner) => ({ banner, key: banner.id })),
      { banner: banners[0], key: `clone-next-${banners[0].id}` },
    ];
  }, [banners, count]);

  const activeDotIndex = useMemo(() => {
    if (!hasLoop) return 0;
    if (trackIndex === 0) return count - 1;
    if (trackIndex === count + 1) return 0;
    return Math.max(0, Math.min(count - 1, trackIndex - 1));
  }, [hasLoop, trackIndex, count]);

  const snapIfOnClone = useCallback(() => {
    if (!hasLoop) return;
    if (trackIndex === 0) {
      setIsTransitionEnabled(false);
      setTrackIndex(count);
      reenableTransitionNextFrame();
    } else if (trackIndex === count + 1) {
      setIsTransitionEnabled(false);
      setTrackIndex(1);
      reenableTransitionNextFrame();
    }
  }, [hasLoop, trackIndex, count, reenableTransitionNextFrame]);

  // Safety fallback if transitionend is skipped (e.g., background tab)
  useEffect(() => {
    if (!hasLoop) return;
    if (trackIndex !== 0 && trackIndex !== count + 1) return;
    const timeout = window.setTimeout(snapIfOnClone, 520);
    return () => window.clearTimeout(timeout);
  }, [hasLoop, trackIndex, count, snapIfOnClone]);

  const goNext = useCallback(() => {
    if (!hasLoop) return;
    setIsTransitionEnabled(true);
    setTrackIndex((prev) => {
      if (prev >= count + 1) return count + 1;
      return prev + 1;
    });
  }, [hasLoop, count]);

  const goPrev = useCallback(() => {
    if (!hasLoop) return;
    setIsTransitionEnabled(true);
    setTrackIndex((prev) => {
      if (prev <= 0) return 0;
      return prev - 1;
    });
  }, [hasLoop]);

  useEffect(() => {
    if (!hasLoop || isPaused) return;

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      goNext();
    }, 5000);

    return () => window.clearInterval(timer);
  }, [hasLoop, isPaused, goNext]);

  if (count === 0) {
    return null;
  }

  return (
    <section
      aria-label="Promoções e avisos da academia"
      className="w-full max-w-[760px] mx-auto px-3 sm:px-4 pt-3"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div
        className="relative w-full aspect-[3/1] rounded-[14px] overflow-hidden border border-slate-700 shadow-[0_8px_20px_rgba(0,0,0,0.4)] bg-[#0f172a] group"
        onTouchStart={(e) => {
          setIsPaused(true);
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          touchStartXRef.current = null;
          setIsPaused(false);
          if (startX === null || !hasLoop) return;
          const endX = e.changedTouches[0]?.clientX;
          if (typeof endX !== 'number') return;
          const deltaX = endX - startX;
          if (deltaX <= -40) {
            goNext();
          } else if (deltaX >= 40) {
            goPrev();
          }
        }}
      >
        <div
          onTransitionEnd={(e) => {
            if (e.target !== e.currentTarget || e.propertyName !== 'transform') {
              return;
            }
            snapIfOnClone();
          }}
          className={`flex h-full ${
            isTransitionEnabled
              ? 'transition-transform duration-[450ms] ease-[cubic-bezier(0.25,0.8,0.25,1)]'
              : ''
          }`}
          style={{ transform: `translateX(-${trackIndex * 100}%)` }}
        >
          {extendedSlides.map(({ banner, key }) => {
            const safeHref = getSafeBannerHref(banner.linkUrl);
            const hasTitle = Boolean(banner.title?.trim());
            const hasDescription = Boolean(banner.description?.trim());
            const showOverlay = !banner.imageOnly && (hasTitle || hasDescription);
            const slideContent = (
              <>
                <img
                  src={banner.imageUrl}
                  alt={banner.title || banner.description || 'Banner promocional da academia'}
                  decoding="async"
                  className="w-full h-full object-contain block select-none"
                />
                {showOverlay && (
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/90 via-slate-900/20 to-transparent flex flex-col justify-end px-3 py-2 sm:px-4 sm:py-3.5">
                    {safeHref && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/70 border border-white/15 text-[10px] font-semibold text-slate-200 backdrop-blur-sm"
                      >
                        <span>Abrir</span>
                        <ExternalLink className="w-3 h-3" />
                      </span>
                    )}

                    <span className="inline-block w-fit bg-[#22c55e] text-[#052e16] text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-full mb-0.5 sm:mb-1">
                      {banner.tag}
                    </span>
                    {hasTitle && (
                      <h3 className="text-sm sm:text-base font-extrabold text-white leading-tight pr-14 truncate">
                        {banner.title}
                      </h3>
                    )}
                    {hasDescription && (
                      <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 truncate pr-14">
                        {banner.description}
                      </p>
                    )}
                  </div>
                )}
              </>
            );

            if (safeHref) {
              return (
                <a
                  key={key}
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-full h-full relative block bg-[#1e293b] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#22c55e]"
                >
                  {slideContent}
                </a>
              );
            }

            return (
              <div
                key={key}
                className="min-w-full h-full relative bg-[#1e293b]"
              >
                {slideContent}
              </div>
            );
          })}
        </div>

        {hasLoop && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Banner anterior"
              className="hidden sm:flex opacity-0 group-hover:opacity-100 focus-visible:opacity-100 absolute left-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-slate-950/70 hover:bg-slate-950/90 border border-white/15 text-white items-center justify-center transition-opacity cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                goNext();
              }}
              aria-label="Próximo banner"
              className="hidden sm:flex opacity-0 group-hover:opacity-100 focus-visible:opacity-100 absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-slate-950/70 hover:bg-slate-950/90 border border-white/15 text-white items-center justify-center transition-opacity cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <div
              className="absolute bottom-2.5 right-3 z-10 flex items-center gap-1.5"
              role="tablist"
              aria-label="Navegar entre banners"
            >
              {banners.map((banner, idx) => {
                const isActive = idx === activeDotIndex;
                return (
                  <button
                    key={banner.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Ir para banner ${idx + 1}: ${banner.title || 'arte pronta'}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsTransitionEnabled(true);
                      setTrackIndex(idx + 1);
                    }}
                    className={`h-[7px] rounded-full transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'w-[18px] bg-[#22c55e]'
                        : 'w-[7px] bg-white/35 hover:bg-white/60'
                    }`}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
