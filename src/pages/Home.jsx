import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, Truck, ShieldCheck, Recycle, Pen, Star, Layers } from 'lucide-react';
import { apiClient } from '@/api/apiClient';
import { useCart } from '@/lib/cartContext';
import { useAuth } from '@/lib/AuthContext';
import ProductCard from '@/components/ProductCard';
import HeroSlideshow from '@/components/HeroSlideshow';
import Reveal from '@/components/Reveal';
import PageMeta from '@/components/PageMeta';
import { Image } from '@/components/ui/image';
import EnterpriseTrust from '@/components/EnterpriseTrust';
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '@/components/ui/accordion';

const MARQUEE_ICON_MAP = /** @type {Record<string, React.ElementType>} */ ({ Truck, ShieldCheck, Recycle, Sparkles, Pen });

export default function Home() {
  const { mode, canSwitchMode } = useCart();
  const { user } = useAuth();
  const [products, setProducts] = useState(/** @type {any[]} */([]));
  const [newArrivals, setNewArrivals] = useState(/** @type {any[]} */([]));
  const [categories, setCategories] = useState(/** @type {any[]} */([]));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = canSwitchMode ? { audience: mode } : {};
    apiClient.entities.Product.filter(params, '-created_date', 50)
      .then(data => {
        const allow = mode === 'wholesale' ? ['wholesale', 'both'] : ['retail', 'both'];
        const roleFiltered = (data || []).filter(/** @param {any} p */ (p) => allow.includes(p.audience || 'both'));
        const featured = roleFiltered.filter(/** @param {any} p */ (p) => p.featured);
        setProducts(featured.length >= 4 ? featured : roleFiltered.slice(0, 8));
        setNewArrivals(roleFiltered.slice(0, 4));
      })
      .catch(() => {
        setProducts([]);
        setNewArrivals([]);
      })
      .finally(() => setLoading(false));
  }, [mode, canSwitchMode, user?.role]);

  const [collections, setCollections] = useState(/** @type {any[]} */([]));
  const [marqueeItems, setMarqueeItems] = useState(/** @type {any[]} */([]));
  const [stats, setStats] = useState(/** @type {any[]} */([]));
  const [testimonials, setTestimonials] = useState(/** @type {any[]} */([]));
  const [homeBanners, setHomeBanners] = useState(/** @type {any[]} */([]));
  const [homeBanner, setHomeBanner] = useState(/** @type {{ type?: string, url?: string } | null} */(null));
  const [contentLoading, setContentLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiClient.entities.SiteContent.getAll().catch(() => ({})),
      apiClient.entities.Category.list().catch(() => ([])),
    ])
      .then(([data, catList]) => {
        if (data.home_collections) setCollections(data.home_collections);
        if (data.home_marquee_items) {
          setMarqueeItems(data.home_marquee_items.map((/** @type {{ icon?: string, text?: string }} */ item) => ({
            ...item,
            icon: MARQUEE_ICON_MAP[item.icon || ''] || Sparkles,
          })));
        }
        if (data.home_stats) setStats(data.home_stats);
        if (data.home_testimonials) setTestimonials(data.home_testimonials);
        if (Array.isArray(data.home_banners)) setHomeBanners(data.home_banners);
        if (data.home_banner?.url) setHomeBanner(data.home_banner);
        if (Array.isArray(catList)) setCategories(catList);
      })
      .finally(() => setContentLoading(false));
  }, []);

  const faqItems = [
    {
      q: 'What is the minimum order quantity (MOQ) for corporate branding?',
      a: 'Our standard MOQ for custom foil stamping and logo debossing starts at just 25 units. For custom gift box sets, MOQs begin at 10 boxes.'
    },
    {
      q: 'Can we send custom welcome kits directly to remote employee addresses?',
      a: 'Yes! We offer nationwide multi-location fulfillment. Upload your shipping roster and we handle individual packaging, personalized gift cards, and tracking.'
    },
    {
      q: 'What customization methods are available?',
      a: 'We offer Blind Debossing, Foil Stamping (Gold, Silver, Rose Gold, Matte White/Black), Precision Laser Engraving, UV Full-Color Printing, and Custom Belly Bands.'
    },
    {
      q: 'How fast can bulk orders be delivered?',
      a: 'In-stock branded stationery can be dispatched within 48 to 72 hours. Custom manufactured gift box collections typically take 5-7 business days.'
    }
  ];

  const heroMetrics = stats.length >= 4
    ? stats.slice(0, 4)
    : [
        { num: 'Custom branding', label: 'For teams and events' },
        { num: 'Pune studio', label: 'Designed and finished locally' },
        { num: 'Retail + B2B', label: 'Flexible order sizes' },
        { num: 'Pan-India', label: 'Delivery available' },
      ];
  const brandingProduct = products.find((product) => product.image_url);

  return (
    <div className="overflow-hidden bg-background text-foreground">
      <PageMeta title="Swipe 4 Gift · Archival Notebooks & Corporate Gifting" description="Archival notebooks, fine writing instruments, and bespoke corporate gifting crafted for modern teams." />

      {/* 1. HERO BANNER SLIDESHOW */}
      <HeroSlideshow
        slides={homeBanners}
        legacyBanner={homeBanner}
        metrics={heroMetrics}
        mode={mode}
        canSwitchMode={canSwitchMode}
        loading={contentLoading}
      />

      {/* 1.5 QUICK CATEGORY BROWSE STRIP */}
      {categories.length > 0 && (
        <section className="border-b border-border bg-secondary/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-3 overflow-x-auto no-scrollbar">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground shrink-0 pr-2 border-r border-border">
              <Layers className="w-3.5 h-3.5 text-accent" /> Quick Browse
            </span>
            <Link
              to="/shop"
              className="shrink-0 px-4 py-1.5 rounded-full text-xs font-semibold bg-primary text-primary-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
            >
              All Items
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.id || cat.slug || cat.name}
                to={`/shop?category=${encodeURIComponent(cat.name)}`}
                className="shrink-0 px-4 py-1.5 rounded-full text-xs font-medium bg-card border border-border text-foreground hover:border-accent hover:text-accent transition-colors"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 2. CAPABILITIES STRIP */}
      {marqueeItems.length > 0 && (
        <section className="bg-[#161616] text-white py-4 overflow-hidden border-b border-white/10">
          <div className="flex animate-marquee gap-12 whitespace-nowrap items-center">
            {[...marqueeItems, ...marqueeItems, ...marqueeItems].map((item, i) => (
              <div key={i} className="flex items-center gap-2.5 shrink-0 opacity-85">
                <item.icon className="w-3.5 h-3.5 text-accent" />
                <span className="text-xs font-medium uppercase tracking-widest">{item.text}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. FEATURED COLLECTIONS (Bento Grid) */}
      {(contentLoading || collections.length > 0) && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-24">
        <Reveal className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              Curated Catalog
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight">Shop by Collection</h2>
          </div>
          <p className="text-muted-foreground text-sm max-w-md">
            Designed for executive desks, enterprise onboarding, and personal creative rituals.
          </p>
        </Reveal>

        {contentLoading && collections.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 auto-rows-[230px] md:auto-rows-[260px] gap-5">
            {[...Array(5)].map((_, i) => (
              <div key={i} className={`rounded-2xl bg-secondary animate-pulse ${i === 0 ? 'lg:col-span-2 lg:row-span-2' : ''}`} />
            ))}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 auto-rows-[230px] md:auto-rows-[260px] gap-5">
          {collections.map((c, i) => (
            <Reveal key={i} delay={i * 60} className={c.span || ''}>
              <Link
                to={c.path}
                className="group relative h-full block rounded-2xl overflow-hidden bg-secondary border border-border hover:border-accent/60 transition-colors"
              >
                <Image
                  src={c.img}
                  alt={c.name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  fittingType="fill"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6 text-white space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-accent">Collection</span>
                  <h3 className="font-serif-display text-xl font-bold tracking-tight group-hover:text-accent transition-colors">{c.name}</h3>
                  <p className="text-xs text-white/75 line-clamp-2">{c.desc}</p>
                  <div className="pt-1.5 flex items-center gap-1 text-xs font-medium text-accent">
                    Explore <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
        )}
      </section>
      )}

      {/* 4. PERSONALIZED & CORPORATE GIFTING */}
      <section className="bg-secondary/50 py-16 md:py-20 border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
            <div className="space-y-8">
              <div className="space-y-3 max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
                  Personal & Corporate Gifting
                </p>
                <h2 className="font-serif-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground text-balance">
                  Thoughtful gifts, made personal.
                </h2>
                <p className="text-muted-foreground text-sm sm:text-base leading-relaxed">
                  Start with a notebook, pen, or gift set. Tell us what you have in mind, and we’ll help you find the right fit for one person or your whole team.
                </p>
              </div>

              <ol className="grid sm:grid-cols-3 gap-3">
                {[
                  { title: 'Choose a gift', description: 'Explore stationery and gift sets from our collection.' },
                  { title: 'Share your idea', description: 'Tell us about the personal touch or branding you need.' },
                  { title: 'Let’s make it yours', description: 'We’ll help you find the right option for your order.' },
                ].map((step, index) => (
                  <li key={step.title} className="rounded-xl border border-border bg-card/80 p-4">
                    <span className="mb-3 flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      {index + 1}
                    </span>
                    <h3 className="text-sm font-semibold text-foreground">{step.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{step.description}</p>
                  </li>
                ))}
              </ol>

              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  to="/b2b"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  Request a corporate quote <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/gift-builder"
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:border-accent hover:text-accent"
                >
                  Build a personal gift
                </Link>
              </div>
            </div>

            <div className="relative">
              <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-border bg-card shadow-card">
                <Image
                  src={brandingProduct?.image_url || 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=1000&q=85'}
                  alt={brandingProduct?.name || 'Notebook and stationery from the collection'}
                  className="h-full w-full object-cover"
                  fittingType="fill"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 text-white">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/75">
                    Made for everyday moments
                  </p>
                  <p className="mt-2 max-w-sm font-serif-display text-2xl sm:text-3xl font-semibold leading-tight">
                    A gift they’ll be glad to keep close.
                  </p>
                </div>
              </div>
              <div className="absolute -bottom-4 right-4 sm:right-8 rounded-xl border border-border bg-card px-4 py-3 shadow-card">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">A personal touch</p>
                <p className="mt-1 text-sm font-semibold text-foreground">Made to feel like theirs</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. BESTSELLERS */}
      {(loading || products.length > 0) && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-24">
        <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between mb-12 gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent mb-2">
              {mode === 'wholesale' ? 'Wholesale Catalog' : 'Most Requested'}
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight">
              {mode === 'wholesale' ? 'Wholesale Bestsellers' : 'Curated Bestsellers'}
            </h2>
          </div>
          <Link to="/shop" className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-foreground hover:text-accent transition-colors">
            View Complete Catalog <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Reveal>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => <div key={i} className="aspect-[4/5] bg-secondary animate-pulse rounded-3xl" />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {products.slice(0, 4).map((p, i) => (
              <Reveal key={p.id} delay={i * 80}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        )}
      </section>
      )}

      {/* 6. CRAFTSMANSHIP PARALLAX */}
      <section className="relative h-[65vh] min-h-[500px] overflow-hidden flex items-center justify-center text-center">
        <Image
          src="https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=1600&q=80"
          alt="Craftsmanship"
          className="absolute inset-0 w-full h-full object-cover"
          fittingType="fill"
        />
        <div className="absolute inset-0 bg-black/65" />
        <Reveal className="relative z-10 max-w-3xl px-4 text-white space-y-6">
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-accent bg-white/10 border border-white/20 px-5 py-2 rounded-full backdrop-blur-md inline-block">
            Archival Heritage
          </span>
          <h2 className="font-serif-display text-4xl sm:text-6xl font-bold tracking-tight text-balance">
            Every Detail, Obsessively Considered.
          </h2>
          <p className="text-lg text-white/80 font-light max-w-xl mx-auto leading-relaxed">
            120gsm fountain-pen friendly Swedish paper, hand-stitched lay-flat binding, and vegetable-tanned Italian leather.
          </p>
        </Reveal>
      </section>

      {/* 7. NEW ARRIVALS */}
      {(loading || newArrivals.length > 0) && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 md:py-32">
        <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between mb-16 gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.25em] text-accent bg-accent-soft px-4 py-1.5 rounded-full inline-block mb-3">
              Fresh Editions
            </span>
            <h2 className="font-serif-display text-4xl sm:text-5xl font-bold tracking-tight">New Arrivals</h2>
          </div>
          <Link to="/shop" className="inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline group">
            Explore All New Releases <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </Reveal>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => <div key={i} className="aspect-[4/5] bg-secondary animate-pulse rounded-3xl" />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {newArrivals.map((p, i) => (
              <Reveal key={p.id} delay={i * 80}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        )}
      </section>
      )}

      {/* 8. CUSTOMER STORIES (Editorial Review Cards) */}
      {testimonials.length > 0 && (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-24">
        <Reveal className="text-center max-w-2xl mx-auto mb-12 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Client Feedback
          </p>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight">Trusted by Operations & Brand Teams</h2>
        </Reveal>

        <div className="grid md:grid-cols-3 gap-6 items-stretch">
          {testimonials.map((t, idx) => (
            <Reveal key={idx} delay={idx * 70}>
              <div className="p-7 rounded-xl border border-border bg-card flex flex-col justify-between h-full space-y-5">
                <div className="space-y-3.5">
                  <div className="flex gap-1 text-accent">
                    {[...Array(5)].map((_, j) => <Star key={j} className="w-3.5 h-3.5 fill-accent" />)}
                  </div>
                  <p className="font-serif-display text-base text-foreground leading-relaxed">"{t.text}"</p>
                </div>

                <div className="flex items-center gap-3 pt-4 border-t border-border">
                  <div className="w-9 h-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center font-semibold text-xs">
                    {(t.name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{t.name}</p>
                    <p className="text-xs text-muted-foreground">{t.role}</p>
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
      )}

      {/* 8.5 ENTERPRISE TRUST & CREDIBILITY */}
      <EnterpriseTrust />

      {/* 9. FAQ ACCORDION */}
      <section className="bg-background py-20 border-b border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center max-w-xl mx-auto mb-12 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
              Frequently Asked
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight">Questions & Answers</h2>
          </Reveal>

          <Reveal delay={100}>
            <Accordion type="single" collapsible className="space-y-3">
              {faqItems.map((item, idx) => (
                <AccordionItem key={idx} value={`faq-${idx}`} className="bg-card border border-border rounded-xl px-5 py-1">
                  <AccordionTrigger className="font-serif-display text-base font-semibold text-foreground hover:text-accent transition-colors text-left">
                    {item.q}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground leading-relaxed pt-1 pb-4">
                    {item.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Reveal>
        </div>
      </section>

      {/* 10. ENDING CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <Reveal>
          <div className="rounded-2xl bg-[#161616] text-white p-10 sm:p-16 text-center border border-white/10">
            <div className="max-w-2xl mx-auto space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-accent">
                {mode === 'wholesale' ? 'Wholesale Partner Portal' : 'Curated Stationery & Gifting'}
              </p>
              <h2 className="font-serif-display text-3xl sm:text-5xl font-bold tracking-tight leading-tight text-balance">
                {mode === 'wholesale'
                  ? 'Outfit your team with stationery built to last.'
                  : 'Crafted paper goods for thoughtful work and gifting.'}
              </h2>
              <p className="text-white/75 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
                {mode === 'wholesale'
                  ? 'Request a physical sample kit or order bulk notebooks, pens, and desk accessories at wholesale rates.'
                  : 'Browse ready-to-ship notebooks, brass pens, and personalized gift boxes crafted in our Pune studio.'}
              </p>
              <div className="flex flex-wrap gap-3 justify-center pt-3">
                {mode === 'wholesale' || canSwitchMode ? (
                  <Link
                    to="/b2b"
                    className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-7 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-accent/90 transition-colors"
                  >
                    Start a B2B Order <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <Link
                    to="/gift-builder"
                    className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-7 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-accent/90 transition-colors"
                  >
                    Build Custom Gift <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-2 border border-white/25 text-white px-7 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-white/10 transition-colors"
                >
                  Browse Catalog
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
