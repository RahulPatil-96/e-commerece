import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Globe, MapPin, Plus, Minus, LocateFixed, Layers } from 'lucide-react';
import { resolveOrderCoordinates } from '@/utils/orderLocations';

const TILE_LAYERS = {
  clean: {
    label: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> &copy; OSM France',
  },
  street: {
    label: 'Humanitarian Map',
    url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> &copy; <a href="https://www.hotosm.org/">Humanitarian OpenStreetMap Team</a>',
  },
};

const WORLD_CENTER = /** @type {[number, number]} */ ([22, 20]);
const WORLD_ZOOM = 2;
const INDIA_CENTER = /** @type {[number, number]} */ ([22.5, 79.0]);
const INDIA_ZOOM = 5;

/**
 * Syncs Leaflet zoom events and exposes imperative map instance controls.
 */
function MapBridge({ mapRef, onZoomChange }) {
  const map = useMap();

  useEffect(() => {
    mapRef.current = map;
    onZoomChange(map.getZoom());
    return () => {
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [map, mapRef, onZoomChange]);

  useMapEvents({
    zoomend: () => onZoomChange(map.getZoom()),
  });

  return null;
}

/**
 * @typedef {{
 *   city: string,
 *   state?: string,
 *   orderCount: number,
 *   paidCount: number,
 *   revenue: number,
 * }} LocationStat
 */

/**
 * @param {{ locations: LocationStat[] }} props
 */
export default function WorldOrdersMap({ locations = [] }) {
  const mapRef = useRef(/** @type {any} */ (null));
  const [zoomLevel, setZoomLevel] = useState(WORLD_ZOOM);
  const [tileStyle, setTileStyle] = useState(/** @type {'clean' | 'street'} */ ('street'));
  const [selectedKey, setSelectedKey] = useState(/** @type {string | null} */ (null));

  const { plottedMarkers, totalOrders, unmappedCount } = useMemo(() => {
    /** @type {Map<string, LocationStat & { lat: number, lon: number, key: string }>} */
    const grouped = new Map();
    let total = 0;
    let unmapped = 0;

    for (const loc of locations) {
      const count = Number(loc.orderCount || 0);
      total += count;
      const coords = resolveOrderCoordinates(loc.city, loc.state);
      if (!coords) {
        unmapped += count;
        continue;
      }

      const labelCity = loc.city && loc.city !== 'Unknown' ? loc.city : (loc.state || 'Unknown');
      const key = `${labelCity.toLowerCase()}|${(loc.state || '').toLowerCase()}`;

      const existing = grouped.get(key);
      if (existing) {
        existing.orderCount += count;
        existing.paidCount += Number(loc.paidCount || 0);
        existing.revenue += Number(loc.revenue || 0);
      } else {
        grouped.set(key, {
          key,
          city: labelCity,
          state: loc.state || '',
          orderCount: count,
          paidCount: Number(loc.paidCount || 0),
          revenue: Number(loc.revenue || 0),
          lat: coords.lat,
          lon: coords.lon,
        });
      }
    }

    const list = Array.from(grouped.values()).sort((a, b) => b.orderCount - a.orderCount || b.revenue - a.revenue);
    return { plottedMarkers: list, totalOrders: total, unmappedCount: unmapped };
  }, [locations]);

  const maxOrders = useMemo(
    () => Math.max(1, ...plottedMarkers.map((m) => m.orderCount)),
    [plottedMarkers]
  );

  const activeMarker = useMemo(
    () => plottedMarkers.find((m) => m.key === selectedKey) || plottedMarkers[0] || null,
    [plottedMarkers, selectedKey]
  );

  const handleZoomIn = useCallback(() => {
    if (mapRef.current) mapRef.current.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    if (mapRef.current) mapRef.current.zoomOut();
  }, []);

  const handleGlobalView = useCallback(() => {
    if (mapRef.current) mapRef.current.setView(WORLD_CENTER, WORLD_ZOOM, { animate: true });
  }, []);

  const handleIndiaView = useCallback(() => {
    if (mapRef.current) mapRef.current.setView(INDIA_CENTER, INDIA_ZOOM, { animate: true });
  }, []);

  const handleFitMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map || plottedMarkers.length === 0) {
      handleGlobalView();
      return;
    }
    if (plottedMarkers.length === 1) {
      map.flyTo([plottedMarkers[0].lat, plottedMarkers[0].lon], 7, { duration: 0.7 });
      return;
    }
    const bounds = plottedMarkers.map((m) => /** @type {[number, number]} */ ([m.lat, m.lon]));
    map.fitBounds(bounds, { padding: [45, 45], maxZoom: 8 });
  }, [plottedMarkers, handleGlobalView]);

  const focusCity = useCallback((marker) => {
    setSelectedKey(marker.key);
    if (mapRef.current) {
      mapRef.current.flyTo([marker.lat, marker.lon], 8, { duration: 0.75 });
    }
  }, []);

  const activeLayer = TILE_LAYERS[tileStyle];

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground tracking-tight font-body">
              Order Geography
            </h3>
            <span className="text-[11px] text-muted-foreground tabular-nums px-2 py-0.5 rounded-md bg-secondary border border-border">
              Zoom {zoomLevel}x
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Interactive world map showing where orders are placed ({plottedMarkers.length} active {plottedMarkers.length === 1 ? 'hub' : 'hubs'})
          </p>
        </div>

        {/* Map Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-secondary border border-border">
            <button
              type="button"
              onClick={handleGlobalView}
              className="px-2.5 py-1 rounded-md text-xs font-medium text-foreground hover:bg-card transition-colors"
            >
              Global
            </button>
            <button
              type="button"
              onClick={handleIndiaView}
              className="px-2.5 py-1 rounded-md text-xs font-medium text-foreground hover:bg-card transition-colors"
            >
              India
            </button>
            <button
              type="button"
              onClick={handleFitMarkers}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-foreground hover:bg-card transition-colors"
              title="Fit map to all order locations"
            >
              <LocateFixed className="w-3 h-3" /> Fit Orders
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTileStyle((prev) => (prev === 'street' ? 'clean' : 'street'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-secondary text-xs font-medium text-foreground transition-colors"
            title="Switch map layer style"
          >
            <Layers className="w-3.5 h-3.5 text-muted-foreground" />
            {TILE_LAYERS[tileStyle].label}
          </button>

          <div className="inline-flex items-center rounded-lg border border-border bg-card overflow-hidden">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomLevel <= 2}
              className="px-2.5 py-1.5 hover:bg-secondary text-foreground disabled:opacity-40 transition-colors border-r border-border"
              aria-label="Zoom out"
              title="Zoom out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomLevel >= 16}
              className="px-2.5 py-1.5 hover:bg-secondary text-foreground disabled:opacity-40 transition-colors"
              aria-label="Zoom in"
              title="Zoom in"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Map + Top Regions Grid */}
      <div className="grid lg:grid-cols-12">
        {/* Realistic Leaflet Map Canvas */}
        <div className="lg:col-span-8 relative border-b lg:border-b-0 lg:border-r border-border isolate z-0">
          <div className="relative w-full h-[380px] sm:h-[420px] bg-[#E8EEF2]">
            <MapContainer
              center={WORLD_CENTER}
              zoom={WORLD_ZOOM}
              minZoom={2}
              maxZoom={16}
              scrollWheelZoom={true}
              zoomControl={false}
              worldCopyJump={true}
              className="w-full h-full z-0"
            >
              <TileLayer
                key={tileStyle}
                url={activeLayer.url}
                attribution={activeLayer.attribution}
              />
              <MapBridge mapRef={mapRef} onZoomChange={setZoomLevel} />

              {plottedMarkers.map((m) => {
                const ratio = m.orderCount / maxOrders;
                const radius = 6 + ratio * 12;
                const isSelected = activeMarker?.key === m.key;

                return (
                  <CircleMarker
                    key={m.key}
                    center={[m.lat, m.lon]}
                    radius={radius}
                    pathOptions={{
                      color: '#FFFFFF',
                      weight: 2,
                      fillColor: isSelected ? '#C7A451' : '#284B3D',
                      fillOpacity: isSelected ? 0.95 : 0.85,
                    }}
                    eventHandlers={{
                      click: () => setSelectedKey(m.key),
                    }}
                  >
                    <Tooltip direction="top" offset={[0, -6]} opacity={0.95}>
                      <div className="text-xs font-sans">
                        <span className="font-semibold">{m.city}</span>
                        {m.state ? `, ${m.state}` : ''} · {m.orderCount} {m.orderCount === 1 ? 'order' : 'orders'}
                      </div>
                    </Tooltip>
                    <Popup>
                      <div className="text-xs space-y-1 min-w-[150px] font-sans">
                        <p className="font-semibold text-neutral-900">
                          {m.city}{m.state ? `, ${m.state}` : ''}
                        </p>
                        <p className="text-neutral-600 tabular-nums">
                          Orders: <strong className="text-neutral-900">{m.orderCount}</strong> ({m.paidCount} paid)
                        </p>
                        <p className="text-neutral-600 tabular-nums">
                          Revenue: <strong className="text-neutral-900">₹{m.revenue.toLocaleString('en-IN')}</strong>
                        </p>
                      </div>
                    </Popup>
                  </CircleMarker>
                );
              })}
            </MapContainer>

            {/* Floating On-Map Zoom Controls */}
            <div className="absolute top-3 right-3 z-[400] flex flex-col rounded-lg border border-border bg-card/95 backdrop-blur-sm shadow-md overflow-hidden">
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoomLevel >= 16}
                className="p-2 hover:bg-secondary text-foreground disabled:opacity-40 transition-colors border-b border-border"
                aria-label="Zoom in map"
                title="Zoom in"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoomLevel <= 2}
                className="p-2 hover:bg-secondary text-foreground disabled:opacity-40 transition-colors"
                aria-label="Zoom out map"
                title="Zoom out"
              >
                <Minus className="w-4 h-4" />
              </button>
            </div>

            {/* Selected Hub Summary Overlay */}
            {activeMarker && (
              <div className="absolute bottom-3 left-3 z-[400] bg-card/95 backdrop-blur-sm border border-border rounded-lg px-3.5 py-2.5 shadow-md text-xs max-w-[260px]">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <MapPin className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="truncate">
                    {activeMarker.city}
                    {activeMarker.state && activeMarker.state.toLowerCase() !== activeMarker.city.toLowerCase()
                      ? `, ${activeMarker.state}`
                      : ''}
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-3 text-[11px] tabular-nums">
                  <div>
                    <span className="text-muted-foreground block">Orders</span>
                    <span className="font-semibold text-foreground">{activeMarker.orderCount}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Paid</span>
                    <span className="font-semibold text-emerald-600">{activeMarker.paidCount}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Value</span>
                    <span className="font-semibold text-foreground">₹{activeMarker.revenue.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Regional Breakdown Table */}
        <div className="lg:col-span-4 p-5 flex flex-col justify-between bg-card">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground font-body">
                Top Ordering Cities
              </h4>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {totalOrders} total
              </span>
            </div>

            {plottedMarkers.length === 0 ? (
              <p className="text-xs text-muted-foreground py-12 text-center">
                Orders with shipping city/state will appear on the map.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                {plottedMarkers.slice(0, 10).map((loc) => {
                  const pct = totalOrders > 0 ? Math.round((loc.orderCount / totalOrders) * 100) : 0;
                  const isSelected = activeMarker?.key === loc.key;
                  return (
                    <button
                      key={loc.key}
                      type="button"
                      onClick={() => focusCity(loc)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                        isSelected
                          ? 'bg-secondary border-accent/70'
                          : 'bg-background border-border/70 hover:bg-secondary/60'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-medium text-foreground truncate">
                          {loc.city}
                          {loc.state && loc.state.toLowerCase() !== loc.city.toLowerCase() ? (
                            <span className="text-muted-foreground font-normal">, {loc.state}</span>
                          ) : null}
                        </span>
                        <span className="font-semibold text-foreground tabular-nums shrink-0">
                          {loc.orderCount} ({pct}%)
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-secondary overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#284B3D] transition-all"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                        <span>{loc.paidCount} paid</span>
                        <span>₹{loc.revenue.toLocaleString('en-IN')}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {unmappedCount > 0 && (
            <p className="mt-3 pt-3 border-t border-border text-[11px] text-muted-foreground tabular-nums">
              {unmappedCount} {unmappedCount === 1 ? 'order has' : 'orders have'} an unrecognized or missing city/state.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
