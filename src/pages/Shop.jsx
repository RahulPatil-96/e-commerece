import { useEffect, useState, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { SlidersHorizontal, X, Search, Check, ChevronLeft, ChevronRight, PackageSearch, Sparkles, AlertCircle, RefreshCw } from 'lucide-react';
import { apiClient } from '@/api/apiClient';
import { useCart } from '@/lib/cartContext';
import { useAuth } from '@/lib/AuthContext';
import ProductCard from '@/components/ProductCard';
import PageMeta from '@/components/PageMeta';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ALLOWED_LIMITS = [20, 50, 100];

export default function Shop() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const { mode, canSwitchMode } = useCart();
  const { user } = useAuth();

  // Derive all filter, sort, and pagination state from URL search params so refreshes/links preserve state
  const activeCategory = searchParams.get('category') || 'All';
  const search = searchParams.get('search') || '';
  const sort = searchParams.get('sort') || 'newest';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const selectedMaterials = useMemo(
    () => (searchParams.get('materials') || '').split(',').map((s) => s.trim()).filter(Boolean),
    [searchParams]
  );
  const selectedColors = useMemo(
    () => (searchParams.get('colors') || '').split(',').map((s) => s.trim()).filter(Boolean),
    [searchParams]
  );
  const currentPage = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const parsedLimit = parseInt(searchParams.get('limit') || '20', 10);
  const itemsPerPage = ALLOWED_LIMITS.includes(parsedLimit) ? parsedLimit : 20;

  // Local controlled inputs with debounce for smooth typing before updating URL params
  const [searchInput, setSearchInput] = useState(search);
  const [minPriceInput, setMinPriceInput] = useState(minPrice);
  const [maxPriceInput, setMaxPriceInput] = useState(maxPrice);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    setMinPriceInput(minPrice);
  }, [minPrice]);

  useEffect(() => {
    setMaxPriceInput(maxPrice);
  }, [maxPrice]);

  const updateParams = useCallback((/** @type {Record<string, string | null | undefined>} */ patch, resetPage = true) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(patch).forEach(([key, val]) => {
        if (val === null || val === undefined || val === '' || (key === 'category' && val === 'All') || (key === 'sort' && val === 'newest')) {
          next.delete(key);
        } else {
          next.set(key, String(val));
        }
      });
      if (resetPage && patch.page === undefined) {
        next.delete('page');
      }
      return next;
    });
  }, [setSearchParams]);

  // Debounce search text & price range updates (300ms)
  useEffect(() => {
    if (searchInput === search) return;
    const timer = setTimeout(() => {
      updateParams({ search: searchInput.trim() || null });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, search, updateParams]);

  useEffect(() => {
    if (minPriceInput === minPrice && maxPriceInput === maxPrice) return;
    const timer = setTimeout(() => {
      updateParams({
        minPrice: minPriceInput.trim() || null,
        maxPrice: maxPriceInput.trim() || null,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [minPriceInput, maxPriceInput, minPrice, maxPrice, updateParams]);

  // Cached metadata (categories, material filters, color swatches)
  const { data: shopMeta } = useQuery({
    queryKey: ['shop-meta'],
    queryFn: async () => {
      const [contentData, categoryList] = await Promise.all([
        apiClient.entities.SiteContent.getAll().catch(() => ({})),
        apiClient.entities.Category.list().catch(() => ([])),
      ]);
      const catNames = new Set(Array.isArray(contentData.shop_categories) ? contentData.shop_categories : []);
      if (Array.isArray(categoryList)) {
        categoryList.forEach((c) => {
          if (c.name) catNames.add(c.name);
        });
      }
      return {
        allCategories: [...catNames],
        materialOptions: Array.isArray(contentData.shop_material_options) ? contentData.shop_material_options : [],
        colorSwatches: contentData.shop_color_swatches || {},
      };
    },
    staleTime: 5 * 60 * 1000,
  });

  const allCategories = shopMeta?.allCategories || [];
  const materialOptions = shopMeta?.materialOptions || [];
  const colorSwatches = shopMeta?.colorSwatches || {};

  const LIGHT_COLORS = useMemo(() => {
    const light = ['White', 'Beige', 'Silver', 'Gold'];
    return Object.keys(colorSwatches).filter((c) => light.includes(c));
  }, [colorSwatches]);

  // Server-side filtered, sorted & paginated catalog query
  const audienceKey = canSwitchMode ? mode : (user?.role || 'retail');
  const {
    data: catalogData,
    isLoading,
    isFetching,
    error: queryError,
    refetch,
  } = useQuery({
    queryKey: [
      'shop-products',
      {
        category: activeCategory,
        audience: audienceKey,
        sort,
        search,
        minPrice,
        maxPrice,
        materials: selectedMaterials.join(','),
        colors: selectedColors.join(','),
        page: currentPage,
        limit: itemsPerPage,
      },
    ],
    queryFn: async () => {
      /** @type {Record<string, string>} */
      const params = {};
      if (activeCategory !== 'All') params.category = activeCategory;
      if (canSwitchMode) params.audience = mode;
      if (search.trim()) params.search = search.trim();
      if (minPrice) params.minPrice = minPrice;
      if (maxPrice) params.maxPrice = maxPrice;
      if (selectedMaterials.length > 0) params.materials = selectedMaterials.join(',');
      if (selectedColors.length > 0) params.colors = selectedColors.join(',');
      return apiClient.entities.Product.filterPaged(params, sort, currentPage, itemsPerPage);
    },
    placeholderData: keepPreviousData,
  });

  const products = catalogData?.products || [];
  const pagination = catalogData?.pagination || { page: currentPage, limit: itemsPerPage, total: 0, totalPages: 1, hasNext: false, hasPrev: false };
  const totalPages = Math.max(1, pagination.totalPages || 1);
  const loadError = queryError ? 'Products could not be loaded. Check your connection and try again.' : '';

  const availableMaterials = useMemo(() => {
    const configured = materialOptions.map((/** @type {{ label: string }} */ m) => m.label).filter(Boolean);
    if (configured.length > 0) return configured;
    const set = new Set();
    products.forEach((/** @type {any} */ p) => {
      if (p.material) set.add(p.material);
    });
    return [...set];
  }, [materialOptions, products]);

  const availableColors = useMemo(() => {
    const configured = Object.keys(colorSwatches);
    if (configured.length > 0) return configured;
    const set = new Set();
    products.forEach((/** @type {any} */ p) => {
      if (p.color) set.add(p.color);
    });
    return [...set];
  }, [colorSwatches, products]);

  const setCategory = (/** @type {string} */ cat) => {
    updateParams({ category: cat });
  };

  const toggleMaterial = (/** @type {string} */ label) => {
    const next = selectedMaterials.includes(label)
      ? selectedMaterials.filter((m) => m !== label)
      : [...selectedMaterials, label];
    updateParams({ materials: next.length > 0 ? next.join(',') : null });
  };

  const toggleColor = (/** @type {string} */ color) => {
    const next = selectedColors.includes(color)
      ? selectedColors.filter((c) => c !== color)
      : [...selectedColors, color];
    updateParams({ colors: next.length > 0 ? next.join(',') : null });
  };

  const clearAllFilters = () => {
    setMinPriceInput('');
    setMaxPriceInput('');
    updateParams({ minPrice: null, maxPrice: null, materials: null, colors: null });
  };

  const activeFilterCount = (minPrice ? 1 : 0) + (maxPrice ? 1 : 0) + selectedMaterials.length + selectedColors.length;

  const FilterPanel = () => (
    <div className="space-y-8">
      <div className="flex items-center justify-between pb-2 border-b border-border/60">
        <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-foreground">Filter Catalog</h3>
        {activeFilterCount > 0 && (
          <button type="button" onClick={clearAllFilters} className="text-xs text-accent font-semibold hover:underline">
            Clear all
          </button>
        )}
      </div>

      {/* Category */}
      <div>
        <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground mb-3">Categories</h4>
        <div className="space-y-1.5">
          {['All', ...allCategories].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`block w-full text-left px-4 py-2.5 rounded-2xl text-xs font-semibold transition-all ${
                activeCategory === cat
                  ? 'bg-primary text-primary-foreground shadow-soft'
                  : 'hover:bg-secondary text-foreground/80'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div>
        <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground mb-3">Price Range (₹)</h4>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="0"
            aria-label="Minimum price in INR"
            value={minPriceInput}
            onChange={(e) => setMinPriceInput(e.target.value)}
            placeholder="Min"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-secondary border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <span className="text-muted-foreground text-xs">—</span>
          <input
            type="number"
            min="0"
            aria-label="Maximum price in INR"
            value={maxPriceInput}
            onChange={(e) => setMaxPriceInput(e.target.value)}
            placeholder="Max"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-secondary border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
          />
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3">
          {[
            { label: 'Under ₹500', min: '', max: '500' },
            { label: '₹500–1000', min: '500', max: '1000' },
            { label: '₹1000+', min: '1000', max: '' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setMinPriceInput(preset.min);
                setMaxPriceInput(preset.max);
                updateParams({ minPrice: preset.min || null, maxPrice: preset.max || null });
              }}
              className="text-[11px] px-3 py-1 rounded-full border border-border/80 hover:border-accent hover:text-accent font-medium transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Material */}
      {availableMaterials.length > 0 && (
        <div>
          <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground mb-3">Material</h4>
          <div className="space-y-2">
            {availableMaterials.map((mat) => (
              <button
                key={mat}
                type="button"
                onClick={() => toggleMaterial(mat)}
                className="flex items-center gap-3 w-full text-left group"
              >
                <span className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all shrink-0 ${
                  selectedMaterials.includes(mat) ? 'bg-accent border-accent text-white' : 'border-border group-hover:border-accent'
                }`}>
                  {selectedMaterials.includes(mat) && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <span className="text-xs font-medium text-foreground/80 group-hover:text-foreground transition-colors">{mat}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Color */}
      {availableColors.length > 0 && (
        <div>
          <h4 className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground mb-3">Colors</h4>
          <div className="flex flex-wrap gap-2">
            {availableColors.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => toggleColor(color)}
                title={color}
                aria-label={`Filter by color ${color}`}
                aria-pressed={selectedColors.includes(color)}
                className={`relative w-8 h-8 rounded-full border-2 transition-all ${
                  selectedColors.includes(color) ? 'border-accent scale-110 ring-2 ring-accent/30' : 'border-border/80 hover:scale-105'
                }`}
                style={{ background: colorSwatches[color] || '#ccc' }}
              >
                {selectedColors.includes(color) && (
                  <Check className={`w-3.5 h-3.5 absolute inset-0 m-auto ${LIGHT_COLORS.includes(color) ? 'text-black' : 'text-white'}`} />
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-20">
      <PageMeta
        title={activeCategory === 'All' ? 'Shop Luxury Stationery' : `${activeCategory} Collection`}
        description="Explore Swipe4Gift handcrafted notebooks, fountain pens, executive gift kits, and desk accessories."
      />

      {/* Page Header */}
      <div className="mb-12 space-y-3">
        <span className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.25em] font-semibold text-accent bg-accent-soft px-4 py-1.5 rounded-full border border-accent/20">
          <Sparkles className="w-3.5 h-3.5" /> Luxury Catalog
        </span>
        <h1 className="font-serif-display text-4xl sm:text-6xl font-bold tracking-tight text-foreground">
          {activeCategory === 'All' ? 'Complete Collection' : activeCategory}
        </h1>
        <p className="text-muted-foreground font-light text-base sm:text-lg max-w-xl">
          Stationery designed with archival paper, precision binding, and luxury aesthetic finish.
        </p>

        {(canSwitchMode || mode === 'wholesale') && (
          <div className={`mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold ${
            mode === 'wholesale' ? 'bg-accent text-accent-foreground shadow-glow' : 'bg-secondary text-foreground'
          }`}>
            {canSwitchMode
              ? `Preview Mode: ${mode === 'wholesale' ? 'Wholesale (Tiered Bulk Rates)' : 'Standard Retail'}`
              : 'Wholesale Catalog · Bulk & Tiered Pricing'}
          </div>
        )}
      </div>

      {/* Horizontal Category Pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-4 -mx-4 px-4 lg:hidden">
        {['All', ...allCategories].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`shrink-0 px-5 py-2.5 rounded-full text-xs font-semibold transition-all ${
              activeCategory === cat ? 'bg-primary text-primary-foreground shadow-soft' : 'bg-card border border-border text-foreground/80'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="flex gap-10">
        {/* Desktop Sidebar Filter */}
        <aside className="hidden md:block w-64 shrink-0">
          <div className="sticky top-28">
            <div className="bg-card rounded-3xl border border-border/80 p-6 shadow-soft max-h-[calc(100vh-9rem)] overflow-y-auto thin-scrollbar">
              <FilterPanel />
            </div>
          </div>
        </aside>

        {/* Main Products Grid Area */}
        <div className="flex-1 min-w-0">
          {/* Top Control Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search catalog products"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search notebooks, pens, leather accessories..."
                className="w-full pl-11 pr-10 py-3 rounded-full bg-card border border-border/80 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent/40 shadow-soft"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchInput('');
                    updateParams({ search: null });
                  }}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 justify-between sm:justify-end">
              <button
                type="button"
                onClick={() => setShowFilters(true)}
                className="md:hidden inline-flex items-center gap-2 text-xs font-semibold border border-border px-4 py-2.5 rounded-full bg-card shadow-soft"
              >
                <SlidersHorizontal className="w-4 h-4 text-accent" /> Filter
                {activeFilterCount > 0 && (
                  <span className="bg-accent text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              <p className="text-xs font-semibold text-muted-foreground hidden sm:block">
                {pagination.total} {pagination.total === 1 ? 'Product' : 'Products'}
                {isFetching && !isLoading ? ' · Updating…' : ''}
              </p>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground hidden sm:inline">Sort:</span>
                <Select value={sort} onValueChange={(val) => updateParams({ sort: val })}>
                  <SelectTrigger aria-label="Sort products" className="w-auto min-w-[9rem] bg-card shadow-soft">
                    <SelectValue placeholder="Sort" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest Arrivals</SelectItem>
                    <SelectItem value="featured">Featured Collections</SelectItem>
                    <SelectItem value="price-low">Price: Low to High</SelectItem>
                    <SelectItem value="price-high">Price: High to Low</SelectItem>
                    <SelectItem value="rating">Client Rating</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Active Filter Chips */}
          {activeFilterCount > 0 && (
            <div className="flex flex-wrap gap-2 mb-6">
              {minPrice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-accent-soft text-accent px-3.5 py-1.5 rounded-full border border-accent/20">
                  Min ₹{minPrice}
                  <button
                    type="button"
                    aria-label="Remove minimum price filter"
                    onClick={() => {
                      setMinPriceInput('');
                      updateParams({ minPrice: null });
                    }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
              {maxPrice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-accent-soft text-accent px-3.5 py-1.5 rounded-full border border-accent/20">
                  Max ₹{maxPrice}
                  <button
                    type="button"
                    aria-label="Remove maximum price filter"
                    onClick={() => {
                      setMaxPriceInput('');
                      updateParams({ maxPrice: null });
                    }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              )}
              {selectedMaterials.map((m) => (
                <span key={m} className="inline-flex items-center gap-1.5 text-xs font-semibold bg-accent-soft text-accent px-3.5 py-1.5 rounded-full border border-accent/20">
                  {m}
                  <button type="button" aria-label={`Remove ${m} filter`} onClick={() => toggleMaterial(m)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
              {selectedColors.map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5 text-xs font-semibold bg-accent-soft text-accent px-3.5 py-1.5 rounded-full border border-accent/20">
                  {c}
                  <button type="button" aria-label={`Remove ${c} color filter`} onClick={() => toggleColor(c)}>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Products Grid */}
          {isLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="aspect-[4/5] bg-secondary animate-pulse rounded-3xl" />
              ))}
            </div>
          ) : loadError ? (
            <div role="alert" className="rounded-xl border border-border bg-card px-6 py-16 text-center">
              <AlertCircle className="mx-auto h-10 w-10 text-muted-foreground" />
              <h2 className="mt-4 text-lg font-semibold text-foreground">We couldn’t load the catalog</h2>
              <p className="mt-2 text-sm text-muted-foreground">{loadError}</p>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-5 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                <RefreshCw className="h-4 w-4" /> Try again
              </button>
            </div>
          ) : products.length === 0 ? (
            <div className="text-center py-24 bg-card rounded-3xl border border-border/80 shadow-soft p-8 space-y-4">
              <PackageSearch className="w-16 h-16 text-muted-foreground/40 mx-auto" />
              <h3 className="font-serif-display text-2xl font-bold">No Products Found</h3>
              <p className="text-muted-foreground text-sm font-light">
                {search ? `No products match "${search}".` : 'Try clearing filters to view available inventory.'}
              </p>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-block bg-primary text-primary-foreground px-6 py-2.5 rounded-full text-xs font-semibold shadow-soft hover:bg-accent transition-colors"
                >
                  Reset All Filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="mt-12 pt-8 border-t border-border/80 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
                    <span>Show:</span>
                    {ALLOWED_LIMITS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => updateParams({ limit: String(n), page: '1' }, false)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                          itemsPerPage === n ? 'bg-primary text-primary-foreground shadow-soft' : 'bg-secondary'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label="Previous page"
                      onClick={() => updateParams({ page: String(Math.max(1, currentPage - 1)) }, false)}
                      disabled={currentPage <= 1}
                      className="p-2.5 rounded-full border border-border/80 disabled:opacity-40 hover:bg-secondary transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-semibold text-foreground">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      aria-label="Next page"
                      onClick={() => updateParams({ page: String(Math.min(totalPages, currentPage + 1)) }, false)}
                      disabled={currentPage >= totalPages}
                      className="p-2.5 rounded-full border border-border/80 disabled:opacity-40 hover:bg-secondary transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {showFilters && (
        <div className="fixed inset-0 z-50 md:hidden bg-black/50 backdrop-blur-sm animate-fade-in" onClick={() => setShowFilters(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Catalog filters"
            className="absolute right-0 top-0 bottom-0 w-85 max-w-sm bg-card p-6 overflow-y-auto animate-slide-in-right border-l border-border/80"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6 pb-3 border-b border-border/60">
              <h3 className="font-serif-display text-xl font-bold">Catalog Filters</h3>
              <button type="button" aria-label="Close filters" onClick={() => setShowFilters(false)} className="p-2 rounded-full bg-secondary">
                <X className="w-5 h-5" />
              </button>
            </div>
            <FilterPanel />
          </div>
        </div>
      )}
    </div>
  );
}
