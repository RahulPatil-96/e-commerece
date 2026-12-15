import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, Wand2, Truck, ShieldCheck, Recycle, Pen, Star } from 'lucide-react';
import { apiClient } from '@/api/apiClient';
import ProductCard from '@/components/ProductCard';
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
  const [products, setProducts] = useState(/** @type {any[]} */([]));
  const [newArrivals, setNewArrivals] = useState(/** @type {any[]} */([]));
  const [loading, setLoading] = useState(true);

  // Active step for AI preview interactive workflow
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    apiClient.entities.Product.list('-created_date', 50)
      .then(data => {
        const featured = (data || []).filter(/** @param {any} p */ (p) => p.featured);
        setProducts(featured.length >= 4 ? featured : (data || []).slice(0, 8));
        setNewArrivals((data || []).slice(0, 4));
      })
      .catch(() => {
        setProducts([]);
        setNewArrivals([]);
      })
      .finally(() => setLoading(false));
  }, []);

  const [collections, setCollections] = useState(/** @type {any[]} */([]));
  const [marqueeItems, setMarqueeItems] = useState(/** @type {any[]} */([]));
  const [stats, setStats] = useState(/** @type {any[]} */([]));
  const [testimonials, setTestimonials] = useState(/** @type {any[]} */([]));
  const [homeBanner, setHomeBanner] = useState(/** @type {{ type?: string, url?: string } | null} */(null));
  const [contentLoading, setContentLoading] = useState(true);

  useEffect(() => {
    apiClient.entities.SiteContent.getAll()
      .then(data => {
        if (data.home_collections) setCollections(data.home_collections);
        if (data.home_marquee_items) {
          setMarqueeItems(data.home_marquee_items.map((/** @type {{ icon?: string, text?: string }} */ item) => ({
            ...item,
            icon: MARQUEE_ICON_MAP[item.icon || ''] || Sparkles,
          })));
        }
        if (data.home_stats) setStats(data.home_stats);
        if (data.home_testimonials) setTestimonials(data.home_testimonials);
        if (data.home_banner?.url) setHomeBanner(data.home_banner);
      })
      .catch(() => {
        // Fallbacks handled gracefully
      })
      .finally(() => setContentLoading(false));
  }, []);

  const workflowSteps = [
    {
      title: 'Upload Brand Mark',
      desc: 'Provide vector SVG or high-resolution PNG artwork for blind debossing or metallic foil stamping.',
      specLabel: 'Artwork Input',
      specValue: 'SVG / PDF / 300 DPI PNG',
      swatch: '#1a1612',
      finish: 'Matte Black Blind Deboss',
    },
    {
      title: 'Select Paper & Binding',
      desc: 'Choose 120–160 GSM fountain-pen friendly Swedish paper with lay-flat Smyth-sewn binding.',
      specLabel: 'Paper Stock',
      specValue: '120 GSM Archival Ivory',
      swatch: '#284B3D',
      finish: 'Forest Linen Hardcover',
    },
    {
      title: 'Foil & Edge Finishing',
      desc: 'Pair gold, silver, or tone-on-tone foil embossing with custom ribbon markers and belly bands.',
      specLabel: 'Foil & Trim',
      specValue: '24K Gold Leaf Foil · Dual Ribbon',
      swatch: '#C7A451',
      finish: 'Archival Gold Foil Stamp',
    },
    {
      title: 'Physical Sample Proof',
      desc: 'Approve your pre-production sample kit before full batch manufacturing begins.',
      specLabel: 'Turnaround',
      specValue: '48h Dispatch · Sample Included',
      swatch: '#1e3a5f',
      finish: 'Navy Executive Leatherette',
    },
    {
      title: 'Batch Production & Delivery',
      desc: 'Hand-finished in our Bengaluru studio with GST invoicing and pan-India multi-address dispatch.',
      specLabel: 'Fulfillment',
      specValue: 'Pan-India & Multi-Desk Roster',
      swatch: '#7a2e3a',
      finish: 'Burgundy Collector Edition',
    },
  ];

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
        { num: 'Bengaluru studio', label: 'Designed and finished locally' },
        { num: 'Retail + B2B', label: 'Flexible order sizes' },
        { num: 'Pan-India', label: 'Delivery available' },
      ];

  return (
    <div className="overflow-hidden bg-background text-foreground">
      <PageMeta title="Swipe Stationery · Archival Notebooks & Corporate Gifting" description="Archival notebooks, fine writing instruments, and bespoke corporate gifting crafted for modern teams." />

      {/* 1. EDITORIAL HERO SECTION */}
      <section className="relative border-b border-border py-16 md:py-24 px-4 overflow-hidden bg-background">
        {homeBanner?.url && (
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            {homeBanner.type === 'video' ? (
              <video
                src={homeBanner.url}
                autoPlay
                muted
                loop
                playsInline
                className="w-full h-full object-cover opacity-20"
              />
            ) : (
              <img src={homeBanner.url} alt="" className="w-full h-full object-cover opacity-20" />
            )}
            <div className="absolute inset-0 bg-background/60" />
          </div>
        )}

        <div className="relative z-10 max-w-5xl mx-auto text-center space-y-6">
          <Reveal>
            <p className="text-xs uppercase tracking-[0.22em] font-semibold text-accent">
              Bengaluru Studio · Retail & Corporate Gifting
            </p>
          </Reveal>

          <Reveal delay={80}>
            <h1 className="font-serif-display text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-foreground leading-[1.05] text-balance">
              Stationery built for daily work and lasting teams.
            </h1>
          </Reveal>

          <Reveal delay={160}>
            <p className="text-base md:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed text-balance">
              Lay-flat 120 GSM notebooks, brass writing instruments, and custom-debossed onboarding kits delivered across India.
            </p>
          </Reveal>

          <Reveal delay={220}>
            <div className="flex flex-wrap gap-3 justify-center items-center pt-2">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2.5 bg-primary text-primary-foreground px-7 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-accent hover:text-accent-foreground transition-colors"
              >
                Explore Collection <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/gift-builder"
                className="inline-flex items-center gap-2.5 border border-border bg-card text-foreground px-7 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-secondary transition-colors"
              >
                <Wand2 className="w-4 h-4 text-accent" /> Build Corporate Kit
              </Link>
            </div>
          </Reveal>
        </div>

        {/* Studio Metrics Strip */}
        <Reveal delay={280} className="relative z-10 w-full max-w-5xl mx-auto mt-14">
          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border rounded-xl bg-card border border-border">
            {heroMetrics.map((metric, i) => (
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
        </Reveal>
      </section>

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
      </section>

      {/* 4. BESPOKE BRANDING & MATERIAL SPEC STUDIO */}
      <section className="bg-secondary/50 py-20 md:py-24 border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-10 items-center">

            {/* Left Interactive Step List */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
                  Custom Branding Studio
                </p>
                <h2 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                  From Vector Mark to Hand-Bound Kit
                </h2>
                <p className="text-muted-foreground text-sm leading-relaxed">
                  Every corporate order goes through material specification, foil stamping calibration, and sample approval before batch production.
                </p>
              </div>

              <div className="space-y-2.5">
                {workflowSteps.map((step, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 ${
                      activeStep === idx
                        ? 'bg-card border-accent'
                        : 'bg-background/70 border-border hover:bg-card'
                    }`}
                  >
                    <span className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-semibold tabular-nums shrink-0 ${
                      activeStep === idx ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
                    }`}>
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{step.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{step.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Right Tactile Spec & Sample Preview */}
            <div className="lg:col-span-6">
              <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider font-semibold text-muted-foreground">
                      Production Specification
                    </p>
                    <p className="text-sm font-semibold text-foreground mt-0.5">
                      Step {activeStep + 1} of {workflowSteps.length} · {workflowSteps[activeStep].title}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-secondary border border-border text-[11px] font-medium text-foreground tabular-nums">
                    MOQ 25+
                  </span>
                </div>

                {/* Physical Notebook Finish Preview */}
                <div className="relative aspect-[16/10] rounded-xl overflow-hidden border border-border bg-[#161616] flex items-center justify-center p-6">
                  <Image
                    src="https://images.unsplash.com/photo-1544816155-12df9643f363?w=800&q=80"
                    alt="Custom stationery finish"
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                    fittingType="fill"
                  />
                  <div className="relative z-10 w-full max-w-xs bg-black/65 backdrop-blur-md border border-white/15 rounded-xl p-5 text-white space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-widest text-white/65">Finish Preview</span>
                      <span
                        className="w-4 h-4 rounded-full border border-white/40"
                        style={{ backgroundColor: workflowSteps[activeStep].swatch }}
                      />
                    </div>
                    <p className="font-serif-display text-lg font-bold tracking-tight">
                      {workflowSteps[activeStep].finish}
                    </p>
                    <p className="text-xs text-white/75 leading-relaxed">
                      {workflowSteps[activeStep].desc}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-3.5 rounded-xl bg-secondary/60 border border-border">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                      {workflowSteps[activeStep].specLabel}
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-1">
                      {workflowSteps[activeStep].specValue}
                    </p>
                  </div>
                  <Link
                    to="/gift-builder"
                    className="p-3.5 rounded-xl bg-primary text-primary-foreground hover:bg-accent hover:text-accent-foreground transition-colors flex items-center justify-between"
                  >
                    <div>
                      <p className="text-[10px] uppercase tracking-wider opacity-75">Configure</p>
                      <p className="text-xs font-semibold mt-0.5">Open Gift Builder</p>
                    </div>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 5. BESTSELLERS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-24">
        <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between mb-12 gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent mb-2">
              Most Requested
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight">Enterprise Bestsellers</h2>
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

      {/* 8. CORPORATE PROCESS TIMELINE */}
      <section className="bg-primary text-primary-foreground py-24 md:py-32">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center max-w-2xl mx-auto mb-16 space-y-3">
            <span className="text-xs font-semibold uppercase tracking-[0.25em] text-accent">Seamless Execution</span>
            <h2 className="font-serif-display text-4xl sm:text-5xl font-bold">The 6-Step Corporate Process</h2>
            <p className="text-primary-foreground/70 font-light text-base sm:text-lg">From initial brief to nationwide multi-desk delivery.</p>
          </Reveal>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { step: '01', title: 'Requirement Brief', desc: 'Share quantity, product preferences, branding guidelines, and budget parameters.' },
              { step: '02', title: 'Digital Artwork Proof', desc: 'Receive calibrated foil debossing and layout proofs within 4 business hours.' },
              { step: '03', title: 'Physical Prototype Box', desc: 'Review pre-production physical samples before greenlighting bulk manufacturing.' },
              { step: '04', title: 'Approval & Invoice', desc: 'Instant B2B GST tax invoices, credit terms approval, and schedule confirmation.' },
              { step: '05', title: 'Precision Production', desc: 'Artisanal hand-binding, laser engraving, and multi-point quality assurance.' },
              { step: '06', title: 'Multi-Desk Fulfillment', desc: 'Direct shipping to office hubs or individual employee home addresses across India.' },
            ].map((p, idx) => (
              <Reveal key={idx} delay={idx * 60}>
                <div className="p-6 rounded-xl bg-white/5 border border-white/10 hover:border-accent/60 transition-colors space-y-2.5 h-full">
                  <span className="font-serif-display text-2xl font-bold text-accent tabular-nums">{p.step}</span>
                  <h3 className="font-serif-display text-lg font-bold text-white">{p.title}</h3>
                  <p className="text-xs text-primary-foreground/70 leading-relaxed">{p.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* 9. CUSTOMER STORIES (Editorial Review Cards) */}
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

      {/* 9.5 ENTERPRISE TRUST & CREDIBILITY */}
      <EnterpriseTrust />

      {/* 10. FAQ ACCORDION */}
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

      {/* 11. ENDING CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <Reveal>
          <div className="rounded-2xl bg-[#161616] text-white p-10 sm:p-16 text-center border border-white/10">
            <div className="max-w-2xl mx-auto space-y-5">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-accent">
                Corporate & Retail Orders
              </p>
              <h2 className="font-serif-display text-3xl sm:text-5xl font-bold tracking-tight leading-tight text-balance">
                Outfit your team with stationery built to last.
              </h2>
              <p className="text-white/75 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
                Request a physical sample kit or browse ready-to-ship notebooks, pens, and desk accessories.
              </p>
              <div className="flex flex-wrap gap-3 justify-center pt-3">
                <Link
                  to="/b2b"
                  className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-7 py-3.5 rounded-lg text-xs font-semibold uppercase tracking-wider hover:bg-accent/90 transition-colors"
                >
                  Start a B2B Order <ArrowRight className="w-4 h-4" />
                </Link>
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
