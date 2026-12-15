/**
 * Geographic lookup and projection utilities for plotting order origins
 * on the Admin Overview World & India Map.
 */

/** @type {Record<string, { lat: number, lon: number, region: string }>} */
const CITY_COORDS = {
  // India — Metro & Tier-1/2/3 Hubs
  bengaluru: { lat: 12.9716, lon: 77.5946, region: 'Karnataka, IN' },
  bangalore: { lat: 12.9716, lon: 77.5946, region: 'Karnataka, IN' },
  mumbai: { lat: 19.076, lon: 72.8777, region: 'Maharashtra, IN' },
  delhi: { lat: 28.6139, lon: 77.209, region: 'Delhi, IN' },
  'new delhi': { lat: 28.6139, lon: 77.209, region: 'Delhi, IN' },
  gurugram: { lat: 28.4595, lon: 77.0266, region: 'Haryana, IN' },
  gurgaon: { lat: 28.4595, lon: 77.0266, region: 'Haryana, IN' },
  noida: { lat: 28.5355, lon: 77.391, region: 'Uttar Pradesh, IN' },
  faridabad: { lat: 28.4089, lon: 77.3178, region: 'Haryana, IN' },
  ghaziabad: { lat: 28.6692, lon: 77.4538, region: 'Uttar Pradesh, IN' },
  hyderabad: { lat: 17.385, lon: 78.4867, region: 'Telangana, IN' },
  chennai: { lat: 13.0827, lon: 80.2707, region: 'Tamil Nadu, IN' },
  kolkata: { lat: 22.5726, lon: 88.3639, region: 'West Bengal, IN' },
  pune: { lat: 18.5204, lon: 73.8567, region: 'Maharashtra, IN' },
  ahmedabad: { lat: 23.0225, lon: 72.5714, region: 'Gujarat, IN' },
  surat: { lat: 21.1702, lon: 72.8311, region: 'Gujarat, IN' },
  vadodara: { lat: 22.3072, lon: 73.1812, region: 'Gujarat, IN' },
  rajkot: { lat: 22.3039, lon: 70.8022, region: 'Gujarat, IN' },
  jaipur: { lat: 26.9124, lon: 75.7873, region: 'Rajasthan, IN' },
  udaipur: { lat: 24.5854, lon: 73.7125, region: 'Rajasthan, IN' },
  jodhpur: { lat: 26.2389, lon: 73.0243, region: 'Rajasthan, IN' },
  lucknow: { lat: 26.8467, lon: 80.9462, region: 'Uttar Pradesh, IN' },
  kanpur: { lat: 26.4499, lon: 80.3319, region: 'Uttar Pradesh, IN' },
  varanasi: { lat: 25.3176, lon: 82.9739, region: 'Uttar Pradesh, IN' },
  agra: { lat: 27.1767, lon: 78.0081, region: 'Uttar Pradesh, IN' },
  nagpur: { lat: 21.1458, lon: 79.0882, region: 'Maharashtra, IN' },
  nashik: { lat: 19.9975, lon: 73.7898, region: 'Maharashtra, IN' },
  indore: { lat: 22.7196, lon: 75.8577, region: 'Madhya Pradesh, IN' },
  bhopal: { lat: 23.2599, lon: 77.4126, region: 'Madhya Pradesh, IN' },
  patna: { lat: 25.5941, lon: 85.1376, region: 'Bihar, IN' },
  kochi: { lat: 9.9312, lon: 76.2673, region: 'Kerala, IN' },
  cochin: { lat: 9.9312, lon: 76.2673, region: 'Kerala, IN' },
  thiruvananthapuram: { lat: 8.5241, lon: 76.9366, region: 'Kerala, IN' },
  trivandrum: { lat: 8.5241, lon: 76.9366, region: 'Kerala, IN' },
  kozhikode: { lat: 11.2588, lon: 75.7804, region: 'Kerala, IN' },
  coimbatore: { lat: 11.0168, lon: 76.9558, region: 'Tamil Nadu, IN' },
  madurai: { lat: 9.9252, lon: 78.1198, region: 'Tamil Nadu, IN' },
  visakhapatnam: { lat: 17.6868, lon: 83.2185, region: 'Andhra Pradesh, IN' },
  vijayawada: { lat: 16.5062, lon: 80.648, region: 'Andhra Pradesh, IN' },
  chandigarh: { lat: 30.7333, lon: 76.7794, region: 'Chandigarh, IN' },
  ludhiana: { lat: 30.901, lon: 75.8573, region: 'Punjab, IN' },
  amritsar: { lat: 31.634, lon: 74.8723, region: 'Punjab, IN' },
  guwahati: { lat: 26.1445, lon: 91.7362, region: 'Assam, IN' },
  bhubaneswar: { lat: 20.2961, lon: 85.8245, region: 'Odisha, IN' },
  ranchi: { lat: 23.3441, lon: 85.3096, region: 'Jharkhand, IN' },
  raipur: { lat: 21.2514, lon: 81.6296, region: 'Chhattisgarh, IN' },
  dehradun: { lat: 30.3165, lon: 78.0322, region: 'Uttarakhand, IN' },
  mysuru: { lat: 12.2958, lon: 76.6394, region: 'Karnataka, IN' },
  mysore: { lat: 12.2958, lon: 76.6394, region: 'Karnataka, IN' },
  mangaluru: { lat: 12.9141, lon: 74.856, region: 'Karnataka, IN' },
  mangalore: { lat: 12.9141, lon: 74.856, region: 'Karnataka, IN' },
  panaji: { lat: 15.4909, lon: 73.8278, region: 'Goa, IN' },
  shimla: { lat: 31.1048, lon: 77.1734, region: 'Himachal Pradesh, IN' },
  srinagar: { lat: 34.0837, lon: 74.7973, region: 'Jammu & Kashmir, IN' },

  // Global Cities
  london: { lat: 51.5074, lon: -0.1278, region: 'United Kingdom' },
  manchester: { lat: 53.4808, lon: -2.2426, region: 'United Kingdom' },
  'new york': { lat: 40.7128, lon: -74.006, region: 'United States' },
  'san francisco': { lat: 37.7749, lon: -122.4194, region: 'United States' },
  chicago: { lat: 41.8781, lon: -87.6298, region: 'United States' },
  austin: { lat: 30.2672, lon: -97.7431, region: 'United States' },
  seattle: { lat: 47.6062, lon: -122.3321, region: 'United States' },
  toronto: { lat: 43.6532, lon: -79.3832, region: 'Canada' },
  vancouver: { lat: 49.2827, lon: -123.1207, region: 'Canada' },
  dubai: { lat: 25.2048, lon: 55.2708, region: 'UAE' },
  'abu dhabi': { lat: 24.4539, lon: 54.3773, region: 'UAE' },
  riyadh: { lat: 24.7136, lon: 46.6753, region: 'Saudi Arabia' },
  singapore: { lat: 1.3521, lon: 103.8198, region: 'Singapore' },
  tokyo: { lat: 35.6762, lon: 139.6503, region: 'Japan' },
  seoul: { lat: 37.5665, lon: 126.978, region: 'South Korea' },
  sydney: { lat: -33.8688, lon: 151.2093, region: 'Australia' },
  melbourne: { lat: -37.8136, lon: 144.9631, region: 'Australia' },
  berlin: { lat: 52.52, lon: 13.405, region: 'Germany' },
  frankfurt: { lat: 50.1109, lon: 8.6821, region: 'Germany' },
  paris: { lat: 48.8566, lon: 2.3522, region: 'France' },
  amsterdam: { lat: 52.3676, lon: 4.9041, region: 'Netherlands' },
  zurich: { lat: 47.3769, lon: 8.5417, region: 'Switzerland' },
  bangkok: { lat: 13.7563, lon: 100.5018, region: 'Thailand' },
  'kuala lumpur': { lat: 3.139, lon: 101.6869, region: 'Malaysia' },
  doha: { lat: 25.2854, lon: 51.531, region: 'Qatar' },
};

/** @type {Record<string, { lat: number, lon: number }>} */
const STATE_COORDS = {
  karnataka: { lat: 15.3173, lon: 75.7139 },
  maharashtra: { lat: 19.7515, lon: 75.7139 },
  delhi: { lat: 28.6139, lon: 77.209 },
  'tamil nadu': { lat: 11.1271, lon: 78.6569 },
  telangana: { lat: 18.1124, lon: 79.0193 },
  'andhra pradesh': { lat: 15.9129, lon: 79.74 },
  gujarat: { lat: 22.2587, lon: 71.1924 },
  rajasthan: { lat: 27.0238, lon: 74.2179 },
  'uttar pradesh': { lat: 26.8467, lon: 80.9462 },
  'west bengal': { lat: 22.9868, lon: 87.855 },
  kerala: { lat: 10.8505, lon: 76.2711 },
  haryana: { lat: 29.0588, lon: 76.0856 },
  punjab: { lat: 31.1471, lon: 75.3412 },
  'madhya pradesh': { lat: 22.9734, lon: 78.6569 },
  bihar: { lat: 25.0961, lon: 85.3131 },
  odisha: { lat: 20.9517, lon: 85.0985 },
  jharkhand: { lat: 23.6102, lon: 85.2799 },
  chhattisgarh: { lat: 21.2787, lon: 81.8661 },
  assam: { lat: 26.2006, lon: 92.9376 },
  uttarakhand: { lat: 30.0668, lon: 79.0193 },
  'himachal pradesh': { lat: 31.1048, lon: 77.1734 },
  goa: { lat: 15.2993, lon: 74.124 },
  chandigarh: { lat: 30.7333, lon: 76.7794 },
  'jammu and kashmir': { lat: 33.7782, lon: 76.5762 },
  'jammu & kashmir': { lat: 33.7782, lon: 76.5762 },
  tripura: { lat: 23.9408, lon: 91.9882 },
  meghalaya: { lat: 25.467, lon: 91.3662 },
  manipur: { lat: 24.6637, lon: 93.9063 },
  nagaland: { lat: 26.1584, lon: 94.5624 },
  sikkim: { lat: 27.533, lon: 88.5122 },
  puducherry: { lat: 11.9416, lon: 79.8083 },
  india: { lat: 21.1458, lon: 79.0882 },
  usa: { lat: 39.8283, lon: -98.5795 },
  'united states': { lat: 39.8283, lon: -98.5795 },
  uk: { lat: 55.3781, lon: -3.436 },
  'united kingdom': { lat: 55.3781, lon: -3.436 },
  uae: { lat: 23.4241, lon: 53.8478 },
  australia: { lat: -25.2744, lon: 133.7751 },
  canada: { lat: 56.1304, lon: -106.3468 },
  germany: { lat: 51.1657, lon: 10.4515 },
  france: { lat: 46.2276, lon: 2.2137 },
  japan: { lat: 36.2048, lon: 138.2529 },
  singapore: { lat: 1.3521, lon: 103.8198 },
};

/**
 * Resolve a city / state pair to approximate geographic coordinates.
 * @param {string} [city]
 * @param {string} [state]
 * @returns {{ lat: number, lon: number, matchedBy: 'city' | 'state' } | null}
 */
export function resolveOrderCoordinates(city = '', state = '') {
  const c = String(city || '').trim().toLowerCase();
  const s = String(state || '').trim().toLowerCase();

  if (c && CITY_COORDS[c]) {
    return { lat: CITY_COORDS[c].lat, lon: CITY_COORDS[c].lon, matchedBy: 'city' };
  }

  if (c) {
    const partialKey = Object.keys(CITY_COORDS).find((k) => c.includes(k) || k.includes(c));
    if (partialKey) {
      return { lat: CITY_COORDS[partialKey].lat, lon: CITY_COORDS[partialKey].lon, matchedBy: 'city' };
    }
  }

  if (s && STATE_COORDS[s]) {
    return { lat: STATE_COORDS[s].lat, lon: STATE_COORDS[s].lon, matchedBy: 'state' };
  }

  if (s) {
    const partialState = Object.keys(STATE_COORDS).find((k) => s.includes(k) || k.includes(s));
    if (partialState) {
      return { lat: STATE_COORDS[partialState].lat, lon: STATE_COORDS[partialState].lon, matchedBy: 'state' };
    }
  }

  return null;
}

/**
 * Project (lat, lon) onto an equirectangular SVG canvas (default 1000x500).
 * @param {number} lat
 * @param {number} lon
 * @param {number} [width=1000]
 * @param {number} [height=500]
 */
export function projectEquirectangular(lat, lon, width = 1000, height = 500) {
  return {
    x: ((lon + 180) / 360) * width,
    y: ((90 - lat) / 180) * height,
  };
}
