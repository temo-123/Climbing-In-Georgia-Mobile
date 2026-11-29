// Map fields from the API (`articles.map`, `regions.map`, `mounts.map`,
// `events.map`) hold a pasted Google embed: `<iframe src="…">`. Two kinds
// are in use:
// - Google My Maps   — https://www.google.com/maps/d/(u/0/)embed?mid=<id>
// - Google Maps pin  — https://www.google.com/maps/embed?pb=…!2d<lng>!3d<lat>…
//
// Both carry coordinates, so the same field also feeds the OpenStreetMap
// view: a pb= link has its centre in the URL, a public My Map exports its
// pins / lines / areas as KML (`/maps/d/kml?mid=<id>&forcekml=1`).

function decodeEntities(s) {
  return String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function normalizeUrl(src) {
  let u = decodeEntities(src).trim();
  if (u.startsWith('//')) u = `https:${u}`;
  return u;
}

// First iframe / img src in the pasted HTML (or the value itself when it is
// already a bare URL).
export function mapSrc(html) {
  const v = String(html || '').trim();
  if (!v) return null;
  if (/^(https?:)?\/\//i.test(v)) return normalizeUrl(v);
  const m = v.match(/<(?:iframe|img)[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
  return m ? normalizeUrl(m[1]) : null;
}

export function isImageMap(html) {
  return /^\s*<img/i.test(String(html || '')) && !/<iframe/i.test(String(html || ''));
}

export function isGoogleMapUrl(url) {
  return /^https?:\/\/(www\.)?google\.[a-z.]+\/maps\b/i.test(String(url || ''))
    || /^https?:\/\/maps\.google\.[a-z.]+\//i.test(String(url || ''));
}

// My Maps id (`mid=`) of a Google My Maps embed.
export function myMapsId(url) {
  if (!/\/maps\/d\//.test(String(url || ''))) return null;
  const m = String(url).match(/[?&]mid=([^&#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

// Centre of a `maps/embed?pb=` link: `!2d<lng>!3d<lat>`.
export function pbPoint(url) {
  const m = String(url || '').match(/!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[2]);
  const lng = Number(m[1]);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

// Place name a pb= link sometimes carries (`!2s<name>`), for the popup.
function pbName(url) {
  const m = String(url || '').match(/!1s0x[0-9a-f]+:0x[0-9a-f]+!2s([^!]+)/i);
  if (!m) return '';
  try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch { return ''; }
}

// Link that opens the same map in the Google Maps app / site.
export function googleOpenUrl(url) {
  const mid = myMapsId(url);
  if (mid) return `https://www.google.com/maps/d/viewer?mid=${encodeURIComponent(mid)}`;
  const p = pbPoint(url);
  if (p) return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
  return isGoogleMapUrl(url) ? url : null;
}

// ---- KML (Google My Maps export) -------------------------------------------

// climbing.ge article links in pin descriptions ("https://climbing.ge/outdoor/<slug>")
// → { category, urlTitle } so a pin can open the article in the app.
const LINK_CATEGORIES = { outdoor: 'outdoor', ice: 'ice', indoor: 'indoor', mountaineering: 'mount_route' };

export function articleLinkOf(text) {
  const m = String(text || '').match(/climbing\.ge\/(outdoor|ice|indoor|mountaineering)\/([^\s"'<>?#]+)/i);
  if (!m) return null;
  // Slugs may end in ")" ("Climbing_In_Sveri(Chiatura)"), so only plain
  // sentence punctuation is trimmed.
  let slug = m[2].replace(/[.,;]+$/, '');
  try { slug = decodeURIComponent(slug); } catch { /* keep raw */ }
  return { category: LINK_CATEGORIES[m[1].toLowerCase()], urlTitle: slug };
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
}

function parseCoords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .map((tuple) => tuple.split(',').map(Number))
    .filter(([lng, lat]) => Number.isFinite(lat) && Number.isFinite(lng))
    .map(([lng, lat]) => [lat, lng]);
}

function colorOf(styleUrl) {
  const m = String(styleUrl || '').match(/-([0-9A-Fa-f]{6})(?:-|$)/);
  return m ? `#${m[1]}` : null;
}

function plainText(html) {
  return decodeEntities(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .trim();
}

// KML text → features: { kind: 'point' | 'line' | 'area', coords: [[lat, lng]…],
// title, note, color, link }.
export function parseKml(kml) {
  const features = [];
  const placemarks = String(kml || '').match(/<Placemark[\s\S]*?<\/Placemark>/gi) || [];
  for (const pm of placemarks) {
    const title = plainText(tag(pm, 'name'));
    const descRaw = decodeEntities(tag(pm, 'description'));
    const note = plainText(descRaw);
    const color = colorOf(tag(pm, 'styleUrl'));
    const link = articleLinkOf(descRaw);
    const base = { title, note: link ? note.replace(/https?:\/\/\S+/g, '').trim() : note, color, link };
    (pm.match(/<Point>[\s\S]*?<\/Point>/gi) || []).forEach((g) => {
      const c = parseCoords(tag(g, 'coordinates'));
      if (c.length) features.push({ ...base, kind: 'point', coords: [c[0]] });
    });
    (pm.match(/<LineString>[\s\S]*?<\/LineString>/gi) || []).forEach((g) => {
      const c = parseCoords(tag(g, 'coordinates'));
      if (c.length > 1) features.push({ ...base, kind: 'line', coords: c });
    });
    (pm.match(/<Polygon>[\s\S]*?<\/Polygon>/gi) || []).forEach((g) => {
      const c = parseCoords(tag(tag(g, 'outerBoundaryIs'), 'coordinates') || tag(g, 'coordinates'));
      if (c.length > 2) features.push({ ...base, kind: 'area', coords: c });
    });
  }
  return features;
}

const kmlCache = new Map(); // mid → Promise<features[]>

export function fetchMyMapFeatures(mid) {
  if (!mid) return Promise.resolve([]);
  if (kmlCache.has(mid)) return kmlCache.get(mid);
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 12000);
  const p = fetch(`https://www.google.com/maps/d/kml?mid=${encodeURIComponent(mid)}&forcekml=1`, { signal: controller?.signal })
    .then((r) => (r.ok ? r.text() : ''))
    .then((text) => parseKml(text))
    .catch(() => [])
    .finally(() => clearTimeout(timer));
  // Don't keep a failed (empty) answer: the next open retries.
  p.then((f) => { if (!f.length) kmlCache.delete(mid); });
  kmlCache.set(mid, p);
  return p;
}

// Features for the OpenStreetMap view of one map field (async: My Maps
// need the KML download).
export async function mapFieldFeatures(html) {
  const src = mapSrc(html);
  if (!src) return [];
  const mid = myMapsId(src);
  if (mid) return fetchMyMapFeatures(mid);
  const p = pbPoint(src);
  return p ? [{ kind: 'point', coords: [[p.lat, p.lng]], title: pbName(src), note: '', color: null, link: null }] : [];
}

// Summits ({ title, height, latitude, longitude, url_title }) → point features.
export function summitFeatures(summits) {
  return (summits || [])
    .filter((s) => {
      const lat = Number(s?.latitude);
      const lng = Number(s?.longitude);
      return s?.latitude != null && s?.longitude != null && Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
    })
    .map((s) => ({
      kind: 'point',
      coords: [[Number(s.latitude), Number(s.longitude)]],
      title: s.title,
      note: s.height ? `${s.height} m` : '',
      color: null,
      summit: s,
    }));
}
