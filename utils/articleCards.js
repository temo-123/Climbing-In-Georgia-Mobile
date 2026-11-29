// Article card data (title + card image) for map pins (utils/mapSources.js
// features). Loads each category's list endpoint once per session and
// language (the same lists the list screens use).
//
// Matching a pin to an article (findCard), in order:
// 1. the pin's climbing.ge link slug, exactly (case-insensitive);
// 2. the same slug with punctuation removed — old My Maps pins still link
//    renamed slugs like `climbing_in_katskhi_chiatura` for today's
//    `Climbing_In_Katskhi_(Chiatura)` — or one containing the other, when
//    that fits exactly one article of the category;
// 3. (optional, `title`) the pin's name against article titles / slugs:
//    exact, else the only article that starts with it ("Climbing in
//    Kutaisi" → "Climbing In Kutaisi(Choma)").
import api, { API_BASE_URL, corsUrl, imgUri } from './api';
import { articleImageBase } from './articleRoutes';
import { loadOfflineData, OFFLINE_KEYS, loadMountRoutesByMassifData } from './offlineStorage';

const cache = new Map(); // `${category}/${locale}` → Promise<card[]>

function itemsOf(category, data) {
  if (!Array.isArray(data)) return [];
  if (category === 'mount_route') return data.flatMap((g) => g?.mount_route || []);
  return data;
}

const ENDPOINT = {
  outdoor: (l) => `get_article/get_locale_articles/outdoor/${l}`,
  ice: (l) => `get_article/get_locale_articles/ice/${l}`,
  indoor: (l) => `get_article/get_locale_articles/indoor/${l}`,
  // get_locale_articles/mountain_routes answers [] — the massif-grouped list has them.
  mount_route: (l) => `get_mount_route/get_mount_routes_by_maunt/${l}`,
};

export const CARD_CATEGORIES = Object.keys(ENDPOINT);

export const slugKey = (s) => String(s || '').trim().toLowerCase();
// Latin + Georgian letters and digits only (explicit ranges: Hermes'
// support for \p{…} regex classes isn't guaranteed).
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\u10a0-\u10ff\u1c90-\u1cbf]+/g, '');

// → [{ category, urlTitle, title, image, k, n, nt }]
export function articleCards(category, locale) {
  const path = ENDPOINT[category];
  if (!path) return Promise.resolve([]);
  const key = `${category}/${locale}`;
  if (cache.has(key)) return cache.get(key);
  // Offline: the same lists from the offline download / list screen caches.
  const offline = () => (category === 'mount_route'
    ? loadMountRoutesByMassifData(locale)
    : loadOfflineData(OFFLINE_KEYS[category]));
  const p = api.get(corsUrl(`${API_BASE_URL}/${path(locale)}`))
    .then(({ data }) => data)
    .catch(async () => {
      cache.delete(key); // try the network again next time
      return (await offline()) || [];
    })
    .then((data) => itemsOf(category, data)
      .filter((item) => item?.global_data?.url_title)
      .map((item) => {
        const g = item.global_data;
        const title = item.locale_data?.title || '';
        return {
          category,
          urlTitle: g.url_title,
          title,
          image: imgUri(articleImageBase(category), g.image, g.updated_at),
          k: slugKey(g.url_title),
          n: norm(g.url_title),
          nt: norm(title),
        };
      }))
    .catch(() => []);
  cache.set(key, p);
  return p;
}

export function findCard(cards, link, title) {
  if (!cards?.length) return null;
  if (link?.urlTitle) {
    const pool = cards.filter((c) => c.category === link.category);
    const k = slugKey(link.urlTitle);
    const n = norm(link.urlTitle);
    const hit = pool.find((c) => c.k === k) || (n && pool.find((c) => c.n === n));
    if (hit) return hit;
    // one slug containing the other (`climbing_in_s.k.lucky` ↔ `S.K.Lucky`),
    // only when exactly one article of that category fits
    if (n.length >= 6) {
      const near = pool.filter((c) => c.n.length >= 6 && (n.includes(c.n) || c.n.includes(n)));
      if (near.length === 1) return near[0];
    }
  }
  const t = norm(title);
  if (t.length >= 8) {
    const exact = cards.filter((c) => c.nt === t || c.n === t);
    if (exact.length === 1) return exact[0];
    const starts = cards.filter((c) => c.nt.startsWith(t) || c.n.startsWith(t));
    if (starts.length === 1) return starts[0];
  }
  return null;
}
