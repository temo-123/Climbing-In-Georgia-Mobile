// Map fields from the API (`articles.map`, `regions.map`, `mounts.map`,
// `events.map`) hold a pasted Google embed: `<iframe src="…">`. Two kinds
// are in use:
// - Google My Maps   — https://www.google.com/maps/d/(u/0/)embed?mid=<id>
// - Google Maps pin  — https://www.google.com/maps/embed?pb=…!2d<lng>!3d<lat>…
//
// Both carry coordinates, so the same field also feeds the OpenStreetMap
// view: a pb= link has its centre in the URL, a public My Map exports its
// pins / lines / areas as KML (`/maps/d/kml?mid=<id>&forcekml=1`).
//
// Parsed My Maps are kept on the device (`@kml_<mid>`) so the OpenStreetMap
// view still has its pins offline; the offline download fills that cache
// for every map field (prefetchMapFeatures).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { imgUri, IMG_BASES } from './api';
import { articleImageBase } from './articleRoutes';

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
  // Unwrap CDATA first: `<![CDATA[…]]>` would otherwise be stripped as a tag.
  const raw = String(html || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeEntities(raw.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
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
    // A photo added to the pin in Google My Maps: ExtendedData
    // gx_media_links (space-separated URLs) or an <img> in the description.
    const media = decodeEntities((pm.match(/<Data name="gx_media_links">\s*<value>([\s\S]*?)<\/value>/i) || [])[1] || '')
      .split(/\s+/).find((u) => /^https?:\/\//i.test(u));
    const descImg = (descRaw.match(/<img[^>]+src=["']([^"']+)["']/i) || [])[1];
    const photo = media || (descImg && /^https?:\/\//i.test(descImg) ? descImg : null);
    const base = { title, note: link ? note.replace(/https?:\/\/\S+/g, '').trim() : note, color, link, photo };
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
const KML_PREFIX = '@kml_';

async function loadStoredKml(mid) {
  try {
    const raw = await AsyncStorage.getItem(KML_PREFIX + mid);
    const f = raw ? JSON.parse(raw) : null;
    return Array.isArray(f) ? f : [];
  } catch {
    return [];
  }
}

// Network first (pins edited in My Maps show up), the stored copy when the
// download fails (offline, timeout).
export function fetchMyMapFeatures(mid) {
  if (!mid) return Promise.resolve([]);
  if (kmlCache.has(mid)) return kmlCache.get(mid);
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), 12000);
  const p = fetch(`https://www.google.com/maps/d/kml?mid=${encodeURIComponent(mid)}&forcekml=1`, { signal: controller?.signal })
    .then((r) => (r.ok ? r.text() : ''))
    .then((text) => parseKml(text))
    .catch(() => [])
    .finally(() => clearTimeout(timer))
    .then(async (f) => {
      if (f.length) {
        AsyncStorage.setItem(KML_PREFIX + mid, JSON.stringify(f)).catch(() => {});
        return f;
      }
      return loadStoredKml(mid);
    });
  // Don't keep a failed (empty) answer in memory: the next open retries.
  p.then((f) => { if (!f.length) kmlCache.delete(mid); });
  kmlCache.set(mid, p);
  return p;
}

// Offline download: fetch + store the pins of every My Map among these map
// fields (pb= links need nothing, their pin is in the URL). → count stored.
export async function prefetchMapFeatures(htmls) {
  const mids = [...new Set((htmls || []).map((h) => myMapsId(mapSrc(h))).filter(Boolean))];
  let stored = 0;
  for (const mid of mids) {
    kmlCache.delete(mid); // force a fresh download
    const f = await fetchMyMapFeatures(mid); // eslint-disable-line no-await-in-loop
    if (f.length) stored++;
  }
  return stored;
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

// ---- Map data from our own API ---------------------------------------------
// The backend now stores the map geometry (docs/BACKEND_PROMPT_MAPS.md):
// records carry `latitude` / `longitude` and `map_features`. Those win over
// everything derived from the Google link above; the KML / pb= derivation
// stays as the fallback for records without them.

// API `map_features` → our features. The card photo is built here with
// imgUri(category base, link.image, link.updated_at) rather than taken from
// `link.image_url`: that URL currently points at test-guide.climbing.ge
// (302 → HTML), and our own URL is the one the offline image cache knows.
export function apiFeatures(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((f) => f && ['point', 'line', 'area'].includes(f.kind) && Array.isArray(f.coords) && f.coords.length)
    .map((f) => {
      const coords = f.coords
        .map((c) => [Number(c?.[0]), Number(c?.[1])])
        .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
      const link = f.link?.url_title ? { category: f.link.category, urlTitle: f.link.url_title } : null;
      return {
        kind: f.kind,
        coords,
        title: f.title || '',
        note: f.note || '',
        color: f.color || null,
        type: f.type || null,
        sign: f.sign || null,
        link,
        image: f.link?.image ? imgUri(articleImageBase(f.link.category), f.link.image, f.link.updated_at) : null,
        cardTitle: f.link?.title || '',
        photo: /^https?:\/\//i.test(f.photo_url || '') && !/test-guide\./i.test(f.photo_url) ? f.photo_url : null,
        fromApi: true,
      };
    })
    .filter((f) => f.coords.length);
}

// ---- Home / region maps: the website's ClimbingMapComponent -----------------
// GET map/site/{lang} → { map, map_features, articles, summits } (home) and
// GET map/regions/{lang} → { regions: [{ id, map, map_features… }], articles }.
// The map's own features + one pin per article (an article already linked by
// a pin isn't added twice; an unlinked climbing pin within 300 m of an
// article becomes that article's pin), on the home map summits come from
// the summits table instead of the map's own summit pins.

// metres between two [lat, lng] (equirectangular — fine for "same spot" checks)
export function distanceM(a, b) {
  const rad = Math.PI / 180;
  const x = (b[1] - a[1]) * rad * Math.cos(((a[0] + b[0]) / 2) * rad);
  const y = (b[0] - a[0]) * rad;
  return Math.sqrt(x * x + y * y) * 6371000;
}

const SAME_SPOT_M = 300;
const SAME_SPOT_TYPES = ['crag', 'sector', 'other', null];

// API features + articles → API features (raw shape, for apiFeatures()).
export function mergeArticlePins(features, articles) {
  const out = (features || []).map((f) => ({ ...f }));
  const key = (a) => `${a.category}/${a.url_title}`;
  const linked = new Set(out.filter((f) => f.link).map((f) => key(f.link)));
  (articles || []).forEach((a) => {
    if (!a?.url_title || a.latitude == null || a.longitude == null || linked.has(key(a))) return;
    const here = [Number(a.latitude), Number(a.longitude)];
    const card = { category: a.category, url_title: a.url_title, title: a.title, image: a.image, updated_at: a.updated_at };
    const near = out.find((f) => f.kind === 'point' && !f.link && SAME_SPOT_TYPES.includes(f.type || null)
      && Array.isArray(f.coords?.[0]) && distanceM(f.coords[0], here) <= SAME_SPOT_M);
    if (near) near.link = card;
    else out.push({ id: `a${a.id}`, kind: 'point', type: 'crag', title: a.title, note: '', coords: [here], color: null, link: card });
    linked.add(key(a));
  });
  return out;
}

// Home map: the summit pins come from the summits table (summitFeatures), so
// the map's own summit / mountaineering pins are left out.
export function withoutSummitPins(features) {
  return (features || []).filter((f) => f.type !== 'summit' && !(f.link && f.link.category === 'mount_route'));
}

// A record's main pin (`latitude` / `longitude`) as a feature, for records
// with coordinates but no features.
export function centerFeature(lat, lng, title = '') {
  const a = Number(lat);
  const b = Number(lng);
  if (lat == null || lng == null || !Number.isFinite(a) || !Number.isFinite(b) || (a === 0 && b === 0)) return null;
  return { kind: 'point', coords: [[a, b]], title, note: '', color: null, link: null, fromApi: true };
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
      note: '',
      color: null,
      summit: s,
      // summit photo (summit_img/, once the backend sends it — section 3d)
      image: s.image ? imgUri(IMG_BASES.summit, s.image, s.updated_at) : null,
    }));
}
