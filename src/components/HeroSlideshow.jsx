import { useEffect, useState, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, Sparkles, Wand2 } from 'lucide-react';

const AUTOPLAY_MS = 6000;
const isVideoUrl = (/** @type {string | undefined} */ url) => (
  Boolean(url && /\.(mp4|webm|ogg|mov)(\?|$)/i.test(url))
);

const FALLBACK_SLIDES = [
  {
    id: 'fallback-1',
    badge: 'Pune Studio · Flagship Edition',
    subtitle: 'Archival Notebooks & Fine Instruments',
    title: 'Stationery built for daily work and lasting teams.',
    description: 'Lay-flat 120 GSM Swedish paper, weighted brass pens, and custom-debossed gift kits crafted in small batches.',
    ctaLabel: 'Explore Collection',
    ctaLink: '/shop',
    secondaryCtaLabel: 'Build Custom Gift',
    secondaryCtaLink: '/gift-builder',
    mediaType: 'image',
    mediaUrl: 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=1600&q=85',
    audience: 'all',
    active: true,
  },
];

/**
 * @typedef {Object} HeroSlide
 * @property {string} [id]
 * @property {string} [badge]
 * @property {string} [subtitle]
 * @property {string} [title]
 * @property {string} [description]
 * @property {string} [ctaLabel]
 * @property {string} [ctaLink]
 * @property {string} [secondaryCtaLabel]
 * @property {string} [secondaryCtaLink]
 * @property {'image' | 'video'} [mediaType]
 * @property {string} [mediaUrl]
 * @property {'all' | 'retail' | 'wholesale'} [audience]
 * @property {boolean} [active]
 */

/**
 * @param {{
 *   slides?: HeroSlide[],
 *   legacyBanner?: { type?: string, url?: string } | null,
 *   metrics?: Array<{ num?: string, value?: string, label: string }>,
 *   mode?: 'retail' | 'wholesale',
 *   canSwitchMode?: boolean,
 *   loading?: boolean,
 * }} props
 */
export default function HeroSlideshow({
  slides = [],
  legacyBanner = null,
  metrics = [],
  mode = 'retail',
  canSwitchMode = false,
  loading = false,
}) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const touchStartX = useRef(/** @type {number | null} */ (null));

  // Resolve active slides filtered by role/mode with graceful fallbacks
  const resolvedSlides = (() => {
    const activeSlides = (Array.isArray(slides) ? slides : []).filter(
      (s) => s && s.active !== false && (s.mediaUrl || s.title)
    );

    if (activeSlides.length > 0) {
      const roleFiltered = canSwitchMode
        ? activeSlides
        : activeSlides.filter((s) => !s.audience || s.audience === 'all' || s.audience === mode);
      return roleFiltered.length > 0 ? roleFiltered : activeSlides;
    }

    if (legacyBanner?.url) {
      return [
        {
          ...FALLBACK_SLIDES[0],
          mediaType: legacyBanner.type === 'video' ? 'video' : 'image',
          mediaUrl: legacyBanner.url,
        },
      ];
    }

    return FALLBACK_SLIDES;
  })();

  const total = resolvedSlides.length;
  const safeIndex = current >= total ? 0 : current;
  const activeSlide = resolvedSlides[safeIndex] || FALLBACK_SLIDES[0];

  const goTo = useCallback((/** @type {number} */ idx) => {
    setCurrent(((idx % total) + total) % total);
  }, [total]);

  const goNext = useCallback(() => goTo(safeIndex + 1), [goTo, safeIndex]);
  const goPrev = useCallback(() => goTo(safeIndex - 1), [goTo, safeIndex]);

  useEffect(() => {
    setCurrent(0);
  }, [total, mode]);

  useEffect(() => {
    if (total <= 1 || paused || hovered) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % total);
    }, AUTOPLAY_MS);
    return () => clearInterval(timer);
  }, [total, paused, hovered]);

  const handleKeyDown = (/** @type {React.KeyboardEvent} */ e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  const handleTouchStart = (/** @type {React.TouchEvent} */ e) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (/** @type {React.TouchEvent} */ e) => {
    if (touchStartX.current === null || total <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (Math.abs(diff) > 45) {
      if (diff > 0) goNext();
      else goPrev();
    }
    touchStartX.current = null;
  };

  // Ensure retail users aren't routed to B2B wholesale links from generic slides
  const resolveSecondaryCta = (/** @type {HeroSlide} */ slide) => {
    const label = slide.secondaryCtaLabel;
    const link = slide.secondaryCtaLink;
    if (!label || !link) return null;
    if (mode === 'retail' && !canSwitchMode && link === '/b2b') {
      return { label: 'Build Gift Box', link: '/gift-builder' };
    }
    return { label, link };
  };

  const secondaryCta = resolveSecondaryCta(activeSlide);

  return (
    <section
      className="relative bg-background border-b border-border"
      aria-roledescription="carousel"
      aria-label="Featured Storefront Banners"
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Main Slideshow Stage */}
      <div className="relative min-h-[540px] sm:min-h-[600px] lg:min-h-[650px] overflow-hidden bg-[#141414] text-white flex items-center">
        {/* Background Slides */}
        {resolvedSlides.map((slide, idx) => {
          const isCurrent = idx === safeIndex;
          const isVideo = slide.mediaType === 'video' || isVideoUrl(slide.mediaUrl);
          return (
            <div
              key={slide.id || idx}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-all duration-1000 ease-out ${
                isCurrent ? 'opacity-100 scale-100 z-0' : 'opacity-0 scale-105 pointer-events-none -z-10'
              }`}
            >
              {slide.mediaUrl ? (
                isVideo ? (
                  <video
                    src={slide.mediaUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={slide.mediaUrl}
                    alt={slide.title || 'Swipe4Gift featured banner'}
                    className="w-full h-full object-cover"
                    loading={idx === 0 ? 'eager' : 'lazy'}
                  />
                )
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#173D32] via-[#141414] to-[#1f1a14]" />
              )}
              {/* Luxury editorial scrim for guaranteed text legibility */}
              <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/30" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
            </div>
          );
        })}

        {/* Slide Content */}
        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24 pb-28 sm:pb-32">
          <div className="max-w-2xl space-y-5">
            {loading && slides.length === 0 ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-6 w-52 rounded-full bg-white/15" />
                <div className="h-14 w-full rounded-xl bg-white/15" />
                <div className="h-14 w-3/4 rounded-xl bg-white/15" />
                <div className="h-10 w-64 rounded-lg bg-white/15" />
              </div>
            ) : (
              <div key={activeSlide.id || safeIndex} className="space-y-5 animate-fade-up">
                <div className="flex flex-wrap items-center gap-2.5">
                  {activeSlide.badge && (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E8C878]">
                      <Sparkles className="w-3 h-3" />
                      {activeSlide.badge}
                    </span>
                  )}
                  {mode === 'wholesale' && (
                    <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-accent text-accent-foreground text-[10px] font-bold uppercase tracking-widest">
                      Wholesale Portal
                    </span>
                  )}
                </div>

                {activeSlide.subtitle && (
                  <p className="text-xs sm:text-sm uppercase tracking-[0.22em] text-white/75 font-medium">
                    {activeSlide.subtitle}
                  </p>
                )}

                <h1 className="font-serif-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.06] text-balance">
                  {activeSlide.title}
                </h1>

                {activeSlide.description && (
                  <p className="text-sm sm:text-base md:text-lg text-white/80 max-w-xl leading-relaxed font-light">
                    {activeSlide.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    to={activeSlide.ctaLink || '/shop'}
                    className="inline-flex items-center gap-2.5 bg-accent text-accent-foreground px-7 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-accent/90 transition-all shadow-glow"
                  >
                    {activeSlide.ctaLabel || 'Explore Collection'}
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  {secondaryCta && (
                    <Link
                      to={secondaryCta.link}
                      className="inline-flex items-center gap-2 border border-white/30 bg-white/10 backdrop-blur-md text-white px-7 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-white/20 transition-all"
                    >
                      <Wand2 className="w-4 h-4 text-[#E8C878]" />
                      {secondaryCta.label}
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Left / Right Arrow Controls */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous banner slide"
              className="hidden sm:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md border border-white/20 text-white items-center justify-center transition-all hover:scale-105"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next banner slide"
              className="hidden sm:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md border border-white/20 text-white items-center justify-center transition-all hover:scale-105"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Bottom Slide Controls: Indicators + Counter + Play/Pause */}
        {total > 1 && (
          <div className="absolute bottom-14 sm:bottom-16 left-0 right-0 z-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2" role="tablist" aria-label="Choose a banner slide">
                {resolvedSlides.map((s, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={s.id || idx}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Go to slide ${idx + 1}`}
                      onClick={() => goTo(idx)}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        isActive ? 'w-10 bg-accent' : 'w-4 bg-white/35 hover:bg-white/60'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-mono text-white/75 tabular-nums">
                  {String(safeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
                  className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/65 border border-white/20 flex items-center justify-center text-white/85 transition-colors"
                >
                  {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Floating Studio Metrics Strip */}
      {metrics.length > 0 && (
        <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 sm:-mt-10 pb-8">
          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border rounded-2xl bg-card border border-border shadow-card">
            {metrics.map((metric, i) => (
              <div key={i} className="text-center px-4 py-5">
                <p className="font-serif-display text-lg sm:text-xl font-semibold text-foreground">
                  {metric.num || metric.value}
                </p>
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium mt-1">
                  {metric.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
