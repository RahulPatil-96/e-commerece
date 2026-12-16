import { useEffect, useRef, useState } from 'react';
import { Save, Plus, X, Upload, Loader2, ArrowUp, ArrowDown, Image as ImageIcon, Eye, EyeOff } from 'lucide-react';
import { apiClient } from '@/api/apiClient';
import { useToast } from '@/components/ui/use-toast';

const SECTIONS = [
  { key: 'home_banners', label: 'Hero Banner Slideshow', type: 'home_banners' },
  { key: 'home_collections', label: 'Home Collections', type: 'home_collections' },
  { key: 'seasonal_campaigns', label: 'Seasonal Campaigns', type: 'seasonal_campaigns' },
  { key: 'shop_material_options', label: 'Shop Material Options', type: 'material_options' },
  { key: 'shop_color_swatches', label: 'Shop Color Swatches', type: 'color_swatches' },
  { key: 'gift_occasions', label: 'Gift Occasions', type: 'string_list' },
  { key: 'gift_packaging', label: 'Gift Packaging', type: 'packaging' },
  { key: 'b2b_benefits', label: 'B2B Benefits', type: 'b2b_benefits' },
  { key: 'b2b_tiers', label: 'B2B Pricing Tiers', type: 'b2b_tiers' },
  { key: 'about_values', label: 'About Page Values', type: 'about_values' },
  { key: 'about_stats', label: 'About Page Stats', type: 'about_stats' },
];

const EMPTY_BANNER_SLIDE = () => ({
  id: `banner-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  badge: 'New Feature',
  subtitle: 'Archival Stationery Collection',
  title: 'Crafted for thoughtful work.',
  description: 'Explore handcrafted notebooks, weighted brass pens, and personalized gift sets.',
  ctaLabel: 'Shop Now',
  ctaLink: '/shop',
  secondaryCtaLabel: 'Gift Builder',
  secondaryCtaLink: '/gift-builder',
  mediaType: 'image',
  mediaUrl: '',
  audience: 'all',
  active: true,
});

const EMPTY_ITEM = {
  home_collections: { name: '', desc: '', img: '', path: '/shop', span: '' },
  seasonal_campaigns: { name: '', desc: '', img: '', path: '/shop' },
  material_options: { label: '', match: [] },
  color_swatches: { label: '', value: '#000000' },
  packaging: { id: '', label: '', price: 0, desc: '' },
  b2b_benefits: { icon: 'Tags', title: '', desc: '' },
  b2b_tiers: { qty: '', discount: '', desc: '' },
  about_values: { icon: 'Award', title: '', desc: '' },
  about_stats: { num: '', label: '' },
};

export default function SiteContentManager() {
  const { toast } = useToast();
  const [content, setContent] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState({});
  const [uploadingIndex, setUploadingIndex] = useState(null);
  const [activeSection, setActiveSection] = useState(SECTIONS[0].key);
  const fileInputRef = useRef(null);
  const uploadTargetIdxRef = useRef(0);

  useEffect(() => {
    loadAllContent();
  }, []);

  async function loadAllContent() {
    setLoading(true);
    try {
      const data = await apiClient.entities.SiteContent.getAll();
      setContent(data || {});
    } catch {
      toast({ title: 'Failed to load site content', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  const getValue = (key) => {
    const val = content[key];
    return Array.isArray(val) ? val : [];
  };

  const updateItem = (sectionKey, index, field, value) => {
    setContent(prev => {
      const arr = [...(Array.isArray(prev[sectionKey]) ? prev[sectionKey] : [])];
      if (!arr[index]) return prev;
      arr[index] = { ...arr[index], [field]: value };
      return { ...prev, [sectionKey]: arr };
    });
  };

  const addItem = (sectionKey) => {
    const section = SECTIONS.find(s => s.key === sectionKey);
    if (!section) return;
    const template = section.type === 'home_banners'
      ? EMPTY_BANNER_SLIDE()
      : { ...(EMPTY_ITEM[section.type] || {}) };
    setContent(prev => {
      const arr = [...(Array.isArray(prev[sectionKey]) ? prev[sectionKey] : [])];
      return { ...prev, [sectionKey]: [...arr, template] };
    });
  };

  const removeItem = (sectionKey, index) => {
    setContent(prev => {
      const arr = [...(Array.isArray(prev[sectionKey]) ? prev[sectionKey] : [])];
      arr.splice(index, 1);
      return { ...prev, [sectionKey]: arr };
    });
  };

  const moveItem = (sectionKey, index, direction) => {
    setContent(prev => {
      const arr = [...(Array.isArray(prev[sectionKey]) ? prev[sectionKey] : [])];
      const nextIdx = index + direction;
      if (nextIdx < 0 || nextIdx >= arr.length) return prev;
      const [moved] = arr.splice(index, 1);
      arr.splice(nextIdx, 0, moved);
      return { ...prev, [sectionKey]: arr };
    });
  };

  const handleSaveSection = async (key) => {
    setSaving(prev => ({ ...prev, [key]: true }));
    try {
      const value = getValue(key);
      await apiClient.entities.SiteContent.update(key, value);
      toast({ title: 'Saved successfully', description: `${key} updated.` });
    } catch (err) {
      toast({ title: 'Failed to save', description: err instanceof Error ? err.message : 'Error updating content', variant: 'destructive' });
    } finally {
      setSaving(prev => ({ ...prev, [key]: false }));
    }
  };

  const triggerSlideUpload = (idx) => {
    uploadTargetIdxRef.current = idx;
    fileInputRef.current?.click();
  };

  const handleBannerUpload = async (event) => {
    const file = event.target.files?.[0];
    const targetIdx = uploadTargetIdxRef.current;
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      toast({ title: 'Invalid file type', description: 'Choose an image or video file.', variant: 'destructive' });
      event.target.value = '';
      return;
    }

    setUploadingIndex(targetIdx);
    try {
      const result = await apiClient.upload.toImageKit(file, '/banners');
      updateItem('home_banners', targetIdx, 'mediaUrl', result.url);
      updateItem('home_banners', targetIdx, 'mediaType', file.type.startsWith('video/') ? 'video' : 'image');
      toast({ title: 'Banner uploaded', description: 'Click Save Changes to publish this slide.' });
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Could not upload banner media.',
        variant: 'destructive',
      });
    } finally {
      setUploadingIndex(null);
      event.target.value = '';
    }
  };

  if (loading) {
    return <div className="space-y-4">{[...Array(3)].map((_, i) => <div key={i} className="h-40 bg-secondary animate-pulse rounded-3xl" />)}</div>;
  }

  const currentSection = SECTIONS.find(s => s.key === activeSection) || SECTIONS[0];
  const currentItems = getValue(currentSection.key);

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleBannerUpload}
        className="hidden"
      />

      {/* Sub-navigation pills */}
      <div className="flex gap-2 p-1.5 rounded-2xl bg-secondary/60 border border-border/80 overflow-x-auto no-scrollbar shadow-soft">
        {SECTIONS.map((sec) => (
          <button
            key={sec.key}
            onClick={() => setActiveSection(sec.key)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              activeSection === sec.key ? 'bg-primary text-primary-foreground shadow-lift' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {sec.label}
          </button>
        ))}
      </div>

      {/* Content Editor Panel */}
      <div className="bg-card border border-border/80 rounded-3xl p-6 sm:p-8 shadow-soft space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/60 pb-4">
          <div>
            <h2 className="font-serif-display text-2xl font-bold text-foreground">{currentSection.label}</h2>
            <p className="text-xs text-muted-foreground">
              {currentSection.type === 'home_banners'
                ? `${currentItems.filter((s) => s.active !== false).length} active of ${currentItems.length} slides configured`
                : `${currentItems.length} items configured`}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => addItem(currentSection.key)}
              className="inline-flex items-center gap-2 border border-border/80 bg-secondary px-4 py-2 rounded-full text-xs font-semibold hover:bg-card transition-colors"
            >
              <Plus className="w-4 h-4" /> {currentSection.type === 'home_banners' ? 'Add Slide' : 'Add Item'}
            </button>
            <button
              onClick={() => handleSaveSection(currentSection.key)}
              disabled={saving[currentSection.key]}
              className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-6 py-2 rounded-full text-xs font-semibold uppercase tracking-wider hover:bg-accent/90 transition-all shadow-glow"
            >
              <Save className="w-4 h-4" /> {saving[currentSection.key] ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>

        {currentSection.type === 'home_banners' ? (
          <div className="space-y-5">
            <p className="text-xs text-muted-foreground">
              Manage the hero slideshow banners shown on the landing page. Drag order using the arrows, toggle visibility, or target specific buyer audiences (All, Retail, or Wholesale).
            </p>

            {currentItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
                <ImageIcon className="w-10 h-10 text-muted-foreground/40 mx-auto" />
                <p className="text-sm font-medium text-foreground">No hero slides configured</p>
                <p className="text-xs text-muted-foreground">Click "Add Slide" to create your first hero banner.</p>
              </div>
            ) : (
              <div className="space-y-5">
                {currentItems.map((slide, idx) => {
                  const isActive = slide.active !== false;
                  const isUploadingThis = uploadingIndex === idx;
                  const isVideo = slide.mediaType === 'video' || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(slide.mediaUrl || '');
                  return (
                    <div
                      key={slide.id || idx}
                      className={`p-5 rounded-2xl border space-y-4 transition-colors ${
                        isActive ? 'bg-secondary/35 border-border/80' : 'bg-secondary/15 border-border/40 opacity-75'
                      }`}
                    >
                      {/* Slide Header Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/50">
                        <div className="flex items-center gap-2.5">
                          <span className="px-2.5 py-1 rounded-lg bg-primary text-primary-foreground text-[11px] font-bold">
                            Slide #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateItem('home_banners', idx, 'active', !isActive)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                              isActive
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-secondary text-muted-foreground border-border'
                            }`}
                          >
                            {isActive ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            {isActive ? 'Visible' : 'Hidden'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => moveItem('home_banners', idx, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg border border-border bg-card hover:bg-secondary disabled:opacity-35"
                            title="Move slide up"
                            aria-label="Move slide up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem('home_banners', idx, 1)}
                            disabled={idx === currentItems.length - 1}
                            className="p-1.5 rounded-lg border border-border bg-card hover:bg-secondary disabled:opacity-35"
                            title="Move slide down"
                            aria-label="Move slide down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem('home_banners', idx)}
                            className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-destructive hover:border-destructive/40"
                            title="Delete slide"
                            aria-label="Delete slide"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Preview + Media Controls */}
                      <div className="grid lg:grid-cols-12 gap-5 items-start">
                        <div className="lg:col-span-5 space-y-2.5">
                          <div className="relative aspect-[16/9] rounded-xl overflow-hidden border border-border bg-[#141414]">
                            {slide.mediaUrl ? (
                              isVideo ? (
                                <video src={slide.mediaUrl} controls muted loop playsInline autoPlay className="w-full h-full object-cover" />
                              ) : (
                                <img src={slide.mediaUrl} alt={slide.title || 'Banner preview'} className="w-full h-full object-cover" />
                              )
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-white/40 text-xs gap-1.5">
                                <ImageIcon className="w-6 h-6" />
                                <span>No media selected</span>
                              </div>
                            )}
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent p-4 flex flex-col justify-end text-white">
                              {slide.badge && (
                                <span className="text-[9px] uppercase tracking-widest text-[#E8C878] font-semibold">
                                  {slide.badge}
                                </span>
                              )}
                              <p className="font-serif-display text-sm font-bold leading-snug line-clamp-2 mt-0.5">
                                {slide.title || 'Slide Headline'}
                              </p>
                            </div>
                          </div>

                          <div className="flex gap-2">
                            <input
                              type="url"
                              value={slide.mediaUrl || ''}
                              onChange={(e) => {
                                const url = e.target.value;
                                updateItem('home_banners', idx, 'mediaUrl', url);
                                if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(url)) {
                                  updateItem('home_banners', idx, 'mediaType', 'video');
                                }
                              }}
                              placeholder="Paste image or MP4/WebM video URL"
                              className="flex-1 px-3 py-2 rounded-xl bg-card border border-border/80 text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                            />
                            <button
                              type="button"
                              onClick={() => triggerSlideUpload(idx)}
                              disabled={isUploadingThis}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-accent hover:text-accent-foreground transition-colors disabled:opacity-60 shrink-0"
                            >
                              {isUploadingThis ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                              {isUploadingThis ? 'Uploading...' : 'Upload Image / Video'}
                            </button>
                          </div>
                          <p className="text-[10px] text-muted-foreground">
                            Supports JPG, PNG, WebP images and MP4, WebM videos.
                          </p>

                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Media Type</label>
                              <select
                                value={slide.mediaType || 'image'}
                                onChange={(e) => updateItem('home_banners', idx, 'mediaType', e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-card border border-border/80 text-xs"
                              >
                                <option value="image">Image</option>
                                <option value="video">Video</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Audience</label>
                              <select
                                value={slide.audience || 'all'}
                                onChange={(e) => updateItem('home_banners', idx, 'audience', e.target.value)}
                                className="w-full px-3 py-2 rounded-xl bg-card border border-border/80 text-xs"
                              >
                                <option value="all">All Users</option>
                                <option value="retail">Retail Only</option>
                                <option value="wholesale">Wholesale Only</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* Slide Copy & CTAs */}
                        <div className="lg:col-span-7 grid sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Badge Pill</label>
                            <input
                              value={slide.badge || ''}
                              onChange={(e) => updateItem('home_banners', idx, 'badge', e.target.value)}
                              placeholder="e.g. New Collection"
                              className="w-full px-3.5 py-2 rounded-xl bg-card border border-border/80"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Subtitle / Eyebrow</label>
                            <input
                              value={slide.subtitle || ''}
                              onChange={(e) => updateItem('home_banners', idx, 'subtitle', e.target.value)}
                              placeholder="e.g. Archival Notebooks"
                              className="w-full px-3.5 py-2 rounded-xl bg-card border border-border/80"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Headline Title *</label>
                            <input
                              value={slide.title || ''}
                              onChange={(e) => updateItem('home_banners', idx, 'title', e.target.value)}
                              placeholder="Main hero headline"
                              className="w-full px-3.5 py-2 rounded-xl bg-card border border-border/80 font-semibold"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Description</label>
                            <textarea
                              rows={2}
                              value={slide.description || ''}
                              onChange={(e) => updateItem('home_banners', idx, 'description', e.target.value)}
                              placeholder="Short editorial subcopy..."
                              className="w-full px-3.5 py-2 rounded-xl bg-card border border-border/80 resize-none"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Primary Button Label</label>
                            <input
                              value={slide.ctaLabel || ''}
                              onChange={(e) => updateItem('home_banners', idx, 'ctaLabel', e.target.value)}
                              placeholder="Explore Collection"
                              className="w-full px-3.5 py-2 rounded-xl bg-card border border-border/80"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Primary Button Link</label>
                            <input
                              value={slide.ctaLink || ''}
                              onChange={(e) => updateItem('home_banners', idx, 'ctaLink', e.target.value)}
                              placeholder="/shop"
                              className="w-full px-3.5 py-2 rounded-xl bg-card border border-border/80"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Secondary Button Label</label>
                            <input
                              value={slide.secondaryCtaLabel || ''}
                              onChange={(e) => updateItem('home_banners', idx, 'secondaryCtaLabel', e.target.value)}
                              placeholder="Build Custom Gift"
                              className="w-full px-3.5 py-2 rounded-xl bg-card border border-border/80"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Secondary Button Link</label>
                            <input
                              value={slide.secondaryCtaLink || ''}
                              onChange={(e) => updateItem('home_banners', idx, 'secondaryCtaLink', e.target.value)}
                              placeholder="/gift-builder"
                              className="w-full px-3.5 py-2 rounded-xl bg-card border border-border/80"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
        <div className="space-y-4">
          {currentItems.map((item, idx) => (
            <div key={idx} className="p-4 rounded-2xl bg-secondary/40 border border-border/40 space-y-3 relative group">
              <button
                onClick={() => removeItem(currentSection.key, idx)}
                className="absolute top-4 right-4 text-muted-foreground hover:text-destructive transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              {currentSection.type === 'string_list' ? (
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Occasion Label</label>
                  <input
                    value={typeof item === 'string' ? item : item?.label || ''}
                    onChange={(e) => {
                      setContent(prev => {
                        const arr = [...(Array.isArray(prev[currentSection.key]) ? prev[currentSection.key] : [])];
                        arr[idx] = e.target.value;
                        return { ...prev, [currentSection.key]: arr };
                      });
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-card border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  {Object.keys(item).map((field) => (
                    <div key={field}>
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">{field}</label>
                      <input
                        value={item[field] || ''}
                        onChange={(e) => updateItem(currentSection.key, idx, field, e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-card border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}
