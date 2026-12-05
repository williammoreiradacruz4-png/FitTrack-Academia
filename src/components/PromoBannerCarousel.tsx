import { useEffect, useRef, useState } from 'react';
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
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (banners.length === 0) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex((prev) => (prev >= banners.length ? 0 : prev));
  }, [banners.length]);

  useEffect(() => {
    if (banners.length <= 1 || isPaused) return;

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [banners.length, isPaused]);

  if (banners.length === 0) {
    return null;
  }

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % banners.length);
  };

  return (
    <section
      aria-label="Promoções e avisos da academia"
      className="max-w-[760px] mx-auto px-4 pt-3"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div
        className="relative w-full h-[155px] sm:h-[168px] rounded-[14px] overflow-hidden border border-slate-700 shadow-[0_8px_20px_rgba(0,0,0,0.4)] bg-[#1e293b] group"
        onTouchStart={(e) => {
          setIsPaused(true);
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          touchStartXRef.current = null;
          setIsPaused(false);
          if (startX === null || banners.length <= 1) return;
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
          className="flex h-full transition-transform duration-[450ms] ease-[cubic-bezier(0.25,0.8,0.25,1)]"
          style={{ transform: `translateX(-${activeIndex * 100}%)` }}
        >
          {banners.map((banner) => {
            const safeHref = getSafeBannerHref(banner.linkUrl);
            const slideContent = (
              <>
                <img
                  src={banner.imageUrl}
                  alt={banner.title}
                  className="w-full h-full object-cover block"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/95 via-slate-900/35 to-slate-900/15 flex flex-col justify-end px-4 py-3.5">
                  {safeHref && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/70 border border-white/15 text-[10px] font-semibold text-slate-200 backdrop-blur-sm"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="w-3 h-3" />
                    </span>
                  )}

                  <span className="inline-block w-fit bg-[#22c55e] text-[#052e16] text-[10px] font-extrabold uppercase tracking-wide px-2 py-0.5 rounded-full mb-1">
                    {banner.tag}
                  </span>
                  <h3 className="text-base font-extrabold text-white leading-tight pr-14 line-clamp-2">
                    {banner.title}
                  </h3>
                  {banner.description && (
                    <p className="text-xs text-slate-300 mt-0.5 truncate pr-14">
                      {banner.description}
                    </p>
                  )}
                </div>
              </>
            );

            if (safeHref) {
              return (
                <a
                  key={banner.id}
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
                key={banner.id}
                className="min-w-full h-full relative bg-[#1e293b]"
              >
                {slideContent}
              </div>
            );
          })}
        </div>

        {banners.length > 1 && (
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
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={banner.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Ir para banner ${idx + 1}: ${banner.title}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveIndex(idx);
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
