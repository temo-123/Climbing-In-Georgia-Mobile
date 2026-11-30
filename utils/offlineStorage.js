import AsyncStorage from '@react-native-async-storage/async-storage';
import api, { corsUrl, imgUri, API_BASE_URL, IMG_BASES } from './api';
import { downloadImages, clearImageCache } from './imageCache';
import { prefetchMapFeatures } from './mapSources';

export const OFFLINE_KEYS = {
  outdoor:      '@offline_outdoor',
  ice:          '@offline_ice',
  indoor:       '@offline_indoor',
  mount_route:  '@offline_mount_route',
  other:        '@offline_other',
  events:       '@offline_events',
  site_data:    '@offline_site_data',
  summits:      '@offline_summits',
  download_time:'@offline_download_time',
  // Newer blocks (see EXTRA_ENDPOINTS / per-article extras below).
  gym_hours:    '@offline_gym_hours',
  area_profiles:'@offline_area_profiles',
  social_links: '@offline_social_links',
  manifest:     '@offline_manifest',
};

// Per-article caches of the newer blocks (written online by the components
// too, read when the request fails).
export const commentsKey = (articleId) => `@offline_comments_${articleId}`;
export const areaReportsKey = (articleId) => `@offline_area_reports_${articleId}`;
export const regionsKey = (locale) => `@regions_${locale}`; // utils/useRegions.js
// Home / region OpenStreetMap data (map/site, map/regions — components/map/useMapData.js).
export const mapSiteKey = (locale) => `@offline_map_site_${locale}`;
export const mapRegionsKey = (locale) => `@offline_map_regions_${locale}`;

// Bump when the download gains new kinds of data: phones whose download is
// older are told new data is available (checkOfflineUpdates → 'new_kinds').
//   1 — lists, articles, sectors, summits, images (before versioning)
//   2 — + regions, gym hours, crag-picker profiles, social links, comments,
//         area conditions, summits by massif, map pins
//   3 — + home / region map data (map/site, map/regions: pins of every
//         article + summits, as on the website)
export const OFFLINE_DATA_VERSION = 3;

const GALLERY_BASE    = IMG_BASES.gallery;
const SECTOR_IMG_BASE = IMG_BASES.sector;
const LOCAL_IMG_BASE  = IMG_BASES.sectorLocal;
const ASCENT_PHOTO_BASE = IMG_BASES.summitAscent;
const ROUTE_DESC_IMG_BASE = IMG_BASES.mountRouteDescription;
const SPOT_ROCKS_IMG_BASE = IMG_BASES.spotRocks;

const HTML_IMG_SRC_RE = /<img[^>]+src=["']([^"']+)["']/gi;

// Pulls out <img src="..."> URLs embedded in rich-text HTML fields (article
// body, "how to get", massif description, etc.) so they get downloaded
// alongside the header/gallery images that already have dedicated fields —
// otherwise inline body images just never load once offline.
function extractHtmlImageUrls(...htmlStrings) {
  const urls = [];
  for (const html of htmlStrings) {
    if (!html || typeof html !== 'string') continue;
    for (const match of html.matchAll(HTML_IMG_SRC_RE)) {
      urls.push(match[1]);
    }
  }
  return urls;
}

// Backstop against a request that never settles. Racing a plain setTimeout
// against the request (as this used to do) only stops *our* code from
// waiting — it doesn't cancel the underlying connection, which stays open
// and can exhaust the device's connection pool for climbing.ge, causing
// *later* requests to queue forever even though each individual one "timed
// out" from our perspective. This actually aborts via AbortController, so
// the connection is genuinely released. requestFn receives the abort signal
// and must pass it through to axios's `signal` option.
async function withTimeout(requestFn, ms, label) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await requestFn(controller.signal);
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error(`Timed out after ${ms}ms: ${label}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// `part` = which area of the guidebook an endpoint belongs to — the names
// the update check reports ("Outdoor spots, Events changed").
function buildListEndpoints(locale) {
  return [
    { key: OFFLINE_KEYS.outdoor,     part: 'outdoor',     url: `${API_BASE_URL}/get_article/get_locale_articles/outdoor/${locale}`,     label: 'Outdoor Spots' },
    { key: OFFLINE_KEYS.ice,         part: 'ice',         url: `${API_BASE_URL}/get_article/get_locale_articles/ice/${locale}`,         label: 'Ice Climbing' },
    { key: OFFLINE_KEYS.indoor,      part: 'indoor',      url: `${API_BASE_URL}/get_article/get_locale_articles/indoor/${locale}`,      label: 'Indoor Gyms' },
    { key: OFFLINE_KEYS.mount_route, part: 'mount_route', url: `${API_BASE_URL}/get_article/get_locale_articles/mount_route/${locale}`, label: 'Mountain Routes' },
    { key: OFFLINE_KEYS.other,       part: 'other',       url: `${API_BASE_URL}/get_article/get_locale_articles/other/${locale}`,       label: 'Other Activities' },
    { key: OFFLINE_KEYS.events,      part: 'events',      url: `${API_BASE_URL}/get_event/get_event_on_site_list/${locale}`,            label: 'Events' },
    { key: OFFLINE_KEYS.site_data,   part: 'site',        url: `${API_BASE_URL}/get_site_data/get_site_locale_data_for_site/${locale}`, label: 'Site Data' },
    { key: OFFLINE_KEYS.summits,     part: 'summits',     url: `${API_BASE_URL}/summit/list`,                                           label: 'Summits' },
  ];
}

// Small site-wide data of the newer blocks.
function buildExtraEndpoints(locale) {
  return [
    { key: regionsKey(locale),         part: 'regions', url: `${API_BASE_URL}/get_region/get_local_regions/${locale}`,       label: 'Regions' },
    { key: OFFLINE_KEYS.gym_hours,     part: 'indoor',  url: `${API_BASE_URL}/get_gym_hours/all`,                            label: 'Gym hours' },
    { key: OFFLINE_KEYS.area_profiles, part: 'outdoor', url: `${API_BASE_URL}/get_outdoor/get_area_profiles`,                label: 'Crag picker' },
    { key: OFFLINE_KEYS.social_links,  part: 'site',    url: `${API_BASE_URL}/get_site_social_links/get_site_social_links`, label: 'Social links' },
    { key: mapSiteKey(locale),         part: 'site',    url: `${API_BASE_URL}/map/site/${locale}`,                         label: 'Home map' },
    { key: mapRegionsKey(locale),      part: 'regions', url: `${API_BASE_URL}/map/regions/${locale}`,                      label: 'Region maps' },
  ];
}

function buildArticleConfigs(locale) {
  return [
    {
      listKey:    OFFLINE_KEYS.outdoor,
      type:       'outdoor',
      imgBase:    IMG_BASES.outdoor,
      detailUrl:  (key) => `${API_BASE_URL}/get_article/get_locale_article_on_page/outdoor/${locale}/${key}`,
      getKey:     (item) => item.global_data?.url_title,
      getId:      (item) => item.global_data?.id,
      getImage:   (item) => item.global_data?.image,
      getImageVersion: (item) => item.global_data?.updated_at,
      hasSectors: true,
      hasSpotRocksImages: true,
    },
    {
      listKey:    OFFLINE_KEYS.ice,
      type:       'ice',
      imgBase:    IMG_BASES.ice,
      detailUrl:  (key) => `${API_BASE_URL}/get_article/get_locale_article_on_page/ice/${locale}/${key}`,
      getKey:     (item) => item.global_data?.url_title,
      getId:      (item) => item.global_data?.id,
      getImage:   (item) => item.global_data?.image,
      getImageVersion: (item) => item.global_data?.updated_at,
      hasSectors: true,
      hasSpotRocksImages: true,
    },
    {
      listKey:    OFFLINE_KEYS.indoor,
      type:       'indoor',
      imgBase:    IMG_BASES.indoor,
      detailUrl:  (key) => `${API_BASE_URL}/get_article/get_locale_article_on_page/indoor/${locale}/${key}`,
      getKey:     (item) => item.global_data?.url_title,
      getId:      (item) => null,
      getImage:   (item) => item.global_data?.image,
      getImageVersion: (item) => item.global_data?.updated_at,
      hasSectors: false,
    },
    {
      listKey:    OFFLINE_KEYS.mount_route,
      type:       'mount_route',
      imgBase:    IMG_BASES.mountRoute,
      detailUrl:  (key) => `${API_BASE_URL}/get_article/get_locale_article_on_page/mount_route/${locale}/${key}`,
      getKey:     (item) => item.global_data?.url_title,
      getId:      (item) => item.global_data?.id,
      getImage:   (item) => item.global_data?.image,
      getImageVersion: (item) => item.global_data?.updated_at,
      hasSectors: true,
      hasMassive: true,
    },
    {
      listKey:    OFFLINE_KEYS.other,
      type:       'other',
      imgBase:    IMG_BASES.other,
      detailUrl:  (key) => `${API_BASE_URL}/get_article/get_locale_article_on_page/other/${locale}/${key}`,
      getKey:     (item) => item.global_data?.url_title,
      getId:      (item) => null,
      getImage:   (item) => item.global_data?.image,
      getImageVersion: (item) => item.global_data?.updated_at,
      hasSectors: false,
    },
    {
      listKey:    OFFLINE_KEYS.events,
      type:       'event',
      imgBase:    IMG_BASES.event,
      detailUrl:  (key) => `${API_BASE_URL}/get_event/get_event_on_site_page/${locale}/${key}`,
      getKey:     (item) => item.global_event?.url_title,
      getId:      (item) => null,
      getImage:   (item) => item.global_event?.image,
      getImageVersion: (item) => item.global_event?.updated_at,
      hasSectors: false,
    },
  ];
}

// --- Remove the offline guidebook ---

// Every guidebook cache key (bulk download + pages cached while browsing).
// Account data (token, ascent queue, favourites, logbook caches, locale,
// recently viewed) is deliberately not in here.
const GUIDE_CACHE_PREFIXES = [
  '@offline_',  // incl. manifest, gym hours, comments, area reports… '@article_', '@sectors_', '@spot_rocks_images_', '@route_images_',
  '@massive_', '@outdoor_by_region_', '@mount_routes_by_massif_', '@summits_by_mount_', '@summit_', '@regions_',
  '@kml_',
];

// "Remove offline data" (OfflineDataStatus): the phone goes back to loading
// everything online; the account's download time is cleared separately.
export async function clearOfflineData() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const guideKeys = keys.filter((k) => GUIDE_CACHE_PREFIXES.some((p) => k.startsWith(p)));
    if (guideKeys.length) await AsyncStorage.multiRemove(guideKeys);
  } catch (_) {}
  await clearImageCache();
}

// --- Low-level helpers ---

export async function saveOfflineData(key, data) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(data));
  } catch (_) {}
}

export async function loadOfflineData(key) {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

// --- Article detail cache ---

export async function saveArticleData(type, urlKey, data) {
  await saveOfflineData(`@article_${type}_${urlKey}`, data);
}

export async function loadArticleData(type, urlKey) {
  return loadOfflineData(`@article_${type}_${urlKey}`);
}

// --- Sectors cache ---

export async function saveSectorsData(articleId, data) {
  await saveOfflineData(`@sectors_${articleId}`, data);
}

export async function loadSectorsData(articleId) {
  return loadOfflineData(`@sectors_${articleId}`);
}

// --- Combined "spot rocks" overview image cache ---
// The whole-crag overview photo (every sector's box/label/POI marker already
// baked in server-side), separate from each sub-area's local_images and from
// each sector's own topo image cached above.

export async function saveSpotRocksImagesData(articleId, data) {
  await saveOfflineData(`@spot_rocks_images_${articleId}`, data);
}

export async function loadSpotRocksImagesData(articleId) {
  return loadOfflineData(`@spot_rocks_images_${articleId}`);
}

// --- Mountain route description-photo list cache ---

export async function saveRouteImagesData(articleId, data) {
  await saveOfflineData(`@route_images_${articleId}`, data);
}

export async function loadRouteImagesData(articleId) {
  return loadOfflineData(`@route_images_${articleId}`);
}

// --- Mountain massif detail cache ---

export async function saveMassiveData(locale, articleId, data) {
  await saveOfflineData(`@massive_${locale}_${articleId}`, data);
}

export async function loadMassiveData(locale, articleId) {
  return loadOfflineData(`@massive_${locale}_${articleId}`);
}

// --- Region/massif-grouped list cache (region & massif filter UI) ---
// Separate from OFFLINE_KEYS.outdoor/mount_route (the flat lists used
// elsewhere) since this is the grouped shape the filter UI needs — same
// articles, reorganized by region/mountain massif, per locale.

export async function saveOutdoorByRegionData(locale, data) {
  await saveOfflineData(`@outdoor_by_region_${locale}`, data);
}

export async function loadOutdoorByRegionData(locale) {
  return loadOfflineData(`@outdoor_by_region_${locale}`);
}

export async function saveMountRoutesByMassifData(locale, data) {
  await saveOfflineData(`@mount_routes_by_massif_${locale}`, data);
}

export async function loadMountRoutesByMassifData(locale) {
  return loadOfflineData(`@mount_routes_by_massif_${locale}`);
}

// Summits grouped by massif (summit/list_by_mount/{lang}) — the summit
// list's massif grouping while offline.
export async function saveSummitsByMountData(locale, data) {
  await saveOfflineData(`@summits_by_mount_${locale}`, data);
}

export async function loadSummitsByMountData(locale) {
  return loadOfflineData(`@summits_by_mount_${locale}`);
}

// --- Summit detail/routes/ascents cache ---
// Summit list itself is cached under OFFLINE_KEYS.summits by the generic list
// download below — these are per-summit, cached separately since summits use
// their own API shape (no sectors/gallery/localized article endpoints).

export async function saveSummitData(url_title, data) {
  await saveOfflineData(`@summit_${url_title}`, data);
}

export async function loadSummitData(url_title) {
  return loadOfflineData(`@summit_${url_title}`);
}

// Route list for a summit (SubmitAscentScreen's route picker) — keyed by
// summit_id since that's what GET /summit/routes/{id} takes, not url_title.
export async function saveSummitRoutesData(summit_id, data) {
  await saveOfflineData(`@summit_routes_${summit_id}`, data);
}

export async function loadSummitRoutesData(summit_id) {
  return loadOfflineData(`@summit_routes_${summit_id}`);
}

// Ascent history for a summit (SummitDetailScreen) — inherently live/social
// data, so this is a best-effort "last seen" snapshot, not a source of truth.
export async function saveSummitAscentsData(url_title, data) {
  await saveOfflineData(`@summit_ascents_${url_title}`, data);
}

export async function loadSummitAscentsData(url_title) {
  return loadOfflineData(`@summit_ascents_${url_title}`);
}

// --- Download time ---

export async function getLastDownloadTime() {
  return loadOfflineData(OFFLINE_KEYS.download_time);
}

function collectSectorImageUrls(sectorsData) {
  const urls = [];
  for (const item of (sectorsData || [])) {
    if (item.local_images) {
      for (const li of item.local_images) {
        if (li.image) urls.push(imgUri(LOCAL_IMG_BASE, li.image, li.updated_at));
      }
      for (const sub of (item.sectors || [])) {
        for (const si of (sub.sector_imgs || [])) {
          if (si.image) urls.push(imgUri(SECTOR_IMG_BASE, si.image, si.updated_at));
        }
      }
    } else {
      for (const si of (item.sector_imgs || [])) {
        if (si.image) urls.push(imgUri(SECTOR_IMG_BASE, si.image, si.updated_at));
      }
    }
  }
  return urls;
}

// --- Bulk download (locale-aware) ---

// Every Google map field (`map: "<iframe …google…>"`) anywhere in these API
// answers — list items, region / massif groups, site data.
function collectMapFields(values) {
  const out = [];
  const walk = (v, depth) => {
    if (!v || depth > 6) return;
    if (Array.isArray(v)) { v.forEach((x) => walk(x, depth + 1)); return; }
    if (typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      if (k === 'map' && typeof x === 'string' && /google\./i.test(x)) out.push(x);
      else if (x && typeof x === 'object') walk(x, depth + 1);
    }
  };
  walk(values, 0);
  return out;
}

export async function downloadAllData(locale = 'en', onProgress) {
  let listCompleted = 0;
  let listFailed = 0;
  let articleCompleted = 0;
  let articleFailed = 0;
  let sectorsCompleted = 0;
  let sectorsFailed = 0;
  let spotRocksImagesCompleted = 0;
  let spotRocksImagesFailed = 0;
  let massiveCompleted = 0;
  let massiveFailed = 0;
  let routeImagesCompleted = 0;
  let routeImagesFailed = 0;
  let summitsCompleted = 0;
  let summitsFailed = 0;
  let imagesCompleted = 0;
  // Sub-parts of the summit phase. Each is independent — one failing (e.g. a
  // summit with no routes yet) doesn't block caching the others for the same
  // summit, so offline ascent submission degrades gracefully per-field rather
  // than all-or-nothing.
  let summitRoutesCompleted = 0;
  let summitRoutesFailed = 0;
  let summitAscentsCompleted = 0;
  let summitAscentsFailed = 0;
  let groupedListsCompleted = 0;
  let groupedListsFailed = 0;

  const LIST_ENDPOINTS = buildListEndpoints(locale);
  const ARTICLE_CONFIGS = buildArticleConfigs(locale);

  const cachedLists = {};
  const allImageUrls = [];
  // Fingerprints of what was saved, for the update check (checkOfflineUpdates).
  const hashes = {};
  let extrasCompleted = 0;
  let extrasFailed = 0;
  let commentsCompleted = 0;
  let commentsFailed = 0;
  let areaReportsCompleted = 0;
  let areaReportsFailed = 0;
  // Capture what actually failed, since the try/catch below would otherwise
  // silently discard the real error — surfaced via the result object and
  // shown on the offline download screen in dev builds only.
  const debugErrors = [];

  // Phase 1: Download category lists
  for (const ep of LIST_ENDPOINTS) {
    try {
      const { data } = await withTimeout(
        (signal) => api.get(corsUrl(ep.url), { signal }), 20000, ep.label,
      );
      await saveOfflineData(ep.key, data);
      cachedLists[ep.key] = data;
      hashes[ep.key] = fingerprint(data);
      listCompleted++;
    } catch (err) {
      listFailed++;
      debugErrors.push({
        phase: 'list', label: ep.label, url: ep.url,
        message: err?.message, status: err?.response?.status, data: err?.response?.data,
      });
    }
    if (onProgress) onProgress({ currentLabel: ep.label, phase: 'lists' });
  }

  // Phase 1.5: Region/massif-grouped lists — powers the filter UI on the
  // outdoor and mountain-route list screens while offline.
  const GROUPED_ENDPOINTS = [
    { id: 'outdoor_by_region', part: 'outdoor', label: 'Outdoor by Region', url: `${API_BASE_URL}/get_outdoor/get_spots_by_regions/${locale}`, save: saveOutdoorByRegionData },
    { id: 'mount_routes_by_massif', part: 'mount_route', label: 'Mount Routes by Massif', url: `${API_BASE_URL}/get_mount_route/get_mount_routes_by_maunt/${locale}`, save: saveMountRoutesByMassifData },
    { id: 'summits_by_mount', part: 'summits', label: 'Summits by Massif', url: `${API_BASE_URL}/summit/list_by_mount/${locale}`, save: saveSummitsByMountData },
  ];
  const groupedData = [];
  for (const ep of GROUPED_ENDPOINTS) {
    if (onProgress) onProgress({ currentLabel: ep.label, phase: 'grouped_lists' });
    try {
      const { data } = await withTimeout(
        (signal) => api.get(corsUrl(ep.url), { signal }), 20000, ep.label,
      );
      await ep.save(locale, data);
      groupedData.push(data);
      hashes[ep.id] = fingerprint(data);
      groupedListsCompleted++;
    } catch (err) {
      groupedListsFailed++;
      debugErrors.push({
        phase: 'grouped-list', label: ep.label, url: ep.url,
        message: err?.message, status: err?.response?.status, data: err?.response?.data,
      });
    }
  }

  // Phase 1.6: small site-wide data of the newer blocks — region headers
  // (ice / indoor lists), gym hours + open-now badges, the crag picker, the
  // About page's social links.
  const EXTRA_ENDPOINTS = buildExtraEndpoints(locale);
  for (const ep of EXTRA_ENDPOINTS) {
    if (onProgress) onProgress({ currentLabel: ep.label, phase: 'extras' });
    try {
      const { data } = await withTimeout(
        (signal) => api.get(corsUrl(ep.url), { signal }), 20000, ep.label,
      );
      if (typeof data === 'string') throw new Error('not JSON'); // SPA HTML shell
      await saveOfflineData(ep.key, data);
      cachedLists[ep.key] = data;
      hashes[ep.key] = fingerprint(data);
      extrasCompleted++;
    } catch (err) {
      extrasFailed++;
      debugErrors.push({ phase: 'extras', label: ep.label, url: ep.url, message: err?.message, status: err?.response?.status });
    }
  }

  // Collect card thumbnail images from all lists
  for (const config of ARTICLE_CONFIGS) {
    const list = cachedLists[config.listKey];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const filename = config.getImage(item);
      if (filename) allImageUrls.push(imgUri(config.imgBase, filename, config.getImageVersion?.(item)));
    }
  }

  // Phase 2: Download each article detail + its sectors
  for (const config of ARTICLE_CONFIGS) {
    const list = cachedLists[config.listKey];
    if (!Array.isArray(list)) continue;

    for (const item of list) {
      const urlKey = config.getKey(item);
      const articleId = config.getId(item);
      if (!urlKey) continue;

      if (onProgress) onProgress({ currentLabel: `Article: ${urlKey}`, phase: 'articles' });
      try {
        const { data } = await withTimeout(
          (signal) => api.get(corsUrl(config.detailUrl(urlKey)), { signal }), 20000, urlKey,
        );
        await saveArticleData(config.type, urlKey, data);
        articleCompleted++;

        const headerImg = data.global_data?.image || data.global_event?.image;
        const headerImgVersion = data.global_data?.updated_at || data.global_event?.updated_at;
        if (headerImg) allImageUrls.push(imgUri(config.imgBase, headerImg, headerImgVersion));

        for (const g of (data.gallery_images || [])) {
          if (g.image) allImageUrls.push(imgUri(GALLERY_BASE, g.image, g.updated_at));
        }

        const ld = data.locale_data || {};
        const gi = data.general_info || {};
        allImageUrls.push(...extractHtmlImageUrls(
          ld.text, ld.how_get, ld.best_time, ld.what_need, ld.info, ld.route, ld.routes,
          gi.best_time?.text, gi.what_need_info?.text, gi.info_block?.text, gi.routes_info?.text,
        ));
      } catch (_) {
        articleFailed++;
      }

      // Comments (every guide article) and area conditions (outdoor / ice):
      // read-only offline. They use the article's own id, also for indoor /
      // other articles whose config has no getId.
      const ownId = item.global_data?.id;
      if (ownId && config.type !== 'event') {
        try {
          const { data } = await withTimeout(
            (signal) => api.get(corsUrl(`${API_BASE_URL}/get_article/get_guide_comment/get_article_comments/${ownId}`), { signal }),
            20000, `comments:${urlKey}`,
          );
          if (Array.isArray(data)) { await saveOfflineData(commentsKey(ownId), data); commentsCompleted++; }
        } catch (_) {
          commentsFailed++;
        }
      }
      if (ownId && (config.type === 'outdoor' || config.type === 'ice')) {
        try {
          const { data } = await withTimeout(
            (signal) => api.get(corsUrl(`${API_BASE_URL}/get_area_report/get_area_reports/${ownId}`), { signal }),
            20000, `area_reports:${urlKey}`,
          );
          if (Array.isArray(data)) { await saveOfflineData(areaReportsKey(ownId), data); areaReportsCompleted++; }
        } catch (_) {
          areaReportsFailed++;
        }
      }

      if (config.type === 'mount_route' && articleId) {
        if (onProgress) onProgress({ currentLabel: `Route photos: ${urlKey}`, phase: 'route_images' });
        try {
          const { data } = await withTimeout(
            (signal) => api.get(corsUrl(
              `${API_BASE_URL}/get_mount_route/get_mount_routes_images/${articleId}`
            ), { signal }),
            20000, `route_images:${urlKey}`,
          );
          if (Array.isArray(data)) {
            await saveRouteImagesData(articleId, data);
            routeImagesCompleted++;
            for (const img of data) {
              if (img.image) allImageUrls.push(imgUri(ROUTE_DESC_IMG_BASE, img.image, img.updated_at));
            }
          }
        } catch (_) {
          routeImagesFailed++;
        }
      }

      if (config.hasSectors && articleId) {
        if (onProgress) onProgress({ currentLabel: `Sectors: ${urlKey}`, phase: 'sectors' });
        try {
          const { data } = await withTimeout(
            (signal) => api.get(corsUrl(
              `${API_BASE_URL}/get_sector/get_sector_and_routes/${articleId}`
            ), { signal }),
            20000, `sectors:${urlKey}`,
          );
          await saveSectorsData(articleId, data);
          sectorsCompleted++;
          allImageUrls.push(...collectSectorImageUrls(data));
        } catch (_) {
          sectorsFailed++;
        }
      }

      if (config.hasSpotRocksImages && articleId) {
        if (onProgress) onProgress({ currentLabel: `Spot overview: ${urlKey}`, phase: 'spot_rocks_images' });
        try {
          const { data } = await withTimeout(
            (signal) => api.get(corsUrl(
              `${API_BASE_URL}/get_sector/get_spot_rocks_images/${articleId}`
            ), { signal }),
            20000, `spot_rocks_images:${urlKey}`,
          );
          const list = Array.isArray(data) ? data : [];
          await saveSpotRocksImagesData(articleId, list);
          spotRocksImagesCompleted++;
          for (const img of list) {
            if (img.image) allImageUrls.push(imgUri(SPOT_ROCKS_IMG_BASE, img.image, img.updated_at));
          }
        } catch (_) {
          spotRocksImagesFailed++;
        }
      }

      if (config.hasMassive && articleId) {
        if (onProgress) onProgress({ currentLabel: `Massif: ${urlKey}`, phase: 'massive' });
        try {
          const { data } = await withTimeout(
            (signal) => api.get(corsUrl(
              `${API_BASE_URL}/get_mount/on_page/${locale}/${articleId}`
            ), { signal }),
            20000, `massive:${urlKey}`,
          );
          await saveMassiveData(locale, articleId, data);
          massiveCompleted++;

          const mld = data.locale_data || {};
          allImageUrls.push(...extractHtmlImageUrls(
            mld.description, mld.text, mld.best_time, mld.how_get,
          ));
        } catch (_) {
          massiveFailed++;
        }
      }
    }
  }

  // Phase 2.5: Download each summit's detail, routes, and ascent history (its
  // own API shape — no sectors, gallery or localized article endpoints, so it
  // doesn't fit ARTICLE_CONFIGS). This is what lets SummitsListScreen,
  // SummitDetailScreen and SubmitAscentScreen (route picker + GPS
  // verification against the summit's real coords) all work while offline —
  // without it, the ascent-queueing flow is unreachable or badly degraded.
  const summitList = cachedLists[OFFLINE_KEYS.summits];
  if (Array.isArray(summitList)) {
    for (const summit of summitList) {
      if (!summit.url_title) continue;
      if (onProgress) onProgress({ currentLabel: `Summit: ${summit.url_title}`, phase: 'summits' });
      try {
        const { data } = await withTimeout(
          (signal) => api.get(corsUrl(`${API_BASE_URL}/summit/show/${summit.url_title}`), { signal }),
          20000, summit.url_title,
        );
        await saveSummitData(summit.url_title, data);
        summitsCompleted++;
      } catch (err) {
        summitsFailed++;
        debugErrors.push({
          phase: 'summit-detail', label: summit.url_title,
          url: `${API_BASE_URL}/summit/show/${summit.url_title}`,
          message: err?.message, status: err?.response?.status, data: err?.response?.data,
        });
      }

      if (summit.id != null) {
        try {
          const { data } = await withTimeout(
            (signal) => api.get(corsUrl(`${API_BASE_URL}/summit/routes/${summit.id}`), { signal }),
            20000, `routes:${summit.url_title}`,
          );
          await saveSummitRoutesData(summit.id, data);
          summitRoutesCompleted++;
        } catch (err) {
          summitRoutesFailed++;
          debugErrors.push({
            phase: 'summit-routes', label: summit.url_title,
            url: `${API_BASE_URL}/summit/routes/${summit.id}`,
            message: err?.message, status: err?.response?.status, data: err?.response?.data,
          });
        }
      }

      try {
        const { data } = await withTimeout(
          (signal) => api.get(corsUrl(`${API_BASE_URL}/summit/ascents/${summit.url_title}`), { signal }),
          20000, `ascents:${summit.url_title}`,
        );
        await saveSummitAscentsData(summit.url_title, data);
        summitAscentsCompleted++;
        const ascentList = data?.ascents ?? data ?? [];
        for (const ascent of (Array.isArray(ascentList) ? ascentList : [])) {
          if (ascent.photo) allImageUrls.push(imgUri(ASCENT_PHOTO_BASE, ascent.photo, ascent.updated_at));
        }
      } catch (err) {
        summitAscentsFailed++;
        debugErrors.push({
          phase: 'summit-ascents', label: summit.url_title,
          url: `${API_BASE_URL}/summit/ascents/${summit.url_title}`,
          message: err?.message, status: err?.response?.status, data: err?.response?.data,
        });
      }
    }
  }

  // Phase 2.8: OpenStreetMap pins for offline maps — every `map` field
  // (articles, events, regions, massifs, the site's home map) whose Google
  // My Map pins get stored by utils/mapSources.js. Map tiles are NOT
  // downloaded (OpenStreetMap / Esri terms forbid bulk prefetching).
  let mapsCompleted = 0;
  try {
    if (onProgress) onProgress({ currentLabel: 'Map pins', phase: 'maps' });
    mapsCompleted = await prefetchMapFeatures(collectMapFields([...Object.values(cachedLists), ...groupedData]));
  } catch (err) {
    debugErrors.push({ phase: 'maps', label: 'Map pins', message: err?.message });
  }

  // Phase 3: Download images to device filesystem
  const uniqueUrls = [...new Set(allImageUrls.filter(Boolean))];
  if (uniqueUrls.length > 0) {
    await downloadImages(uniqueUrls, (done, total) => {
      imagesCompleted = done;
      if (onProgress) onProgress({
        currentLabel: `Images: ${done} / ${total}`,
        phase: 'images',
      });
    });
  }

  const totalCompleted = listCompleted + articleCompleted + sectorsCompleted
    + spotRocksImagesCompleted + massiveCompleted + routeImagesCompleted + groupedListsCompleted
    + summitsCompleted + summitRoutesCompleted + summitAscentsCompleted
    + extrasCompleted + commentsCompleted + areaReportsCompleted;
  if (totalCompleted > 0) {
    const at = new Date().toISOString();
    await saveOfflineData(OFFLINE_KEYS.download_time, at);
    // What this download contains, for checkOfflineUpdates. `partial` only
    // counts the lists: per-item misses (a summit without routes yet…) are
    // normal and shouldn't keep saying "incomplete".
    await saveOfflineData(OFFLINE_KEYS.manifest, {
      version: OFFLINE_DATA_VERSION,
      locale,
      at,
      hashes,
      partial: listFailed + groupedListsFailed + extrasFailed > 0,
    });
  }

  return {
    listCompleted, listFailed,
    articleCompleted, articleFailed,
    sectorsCompleted, sectorsFailed,
    spotRocksImagesCompleted, spotRocksImagesFailed,
    massiveCompleted, massiveFailed,
    routeImagesCompleted, routeImagesFailed,
    groupedListsCompleted, groupedListsFailed,
    summitsCompleted, summitsFailed,
    summitRoutesCompleted, summitRoutesFailed,
    summitAscentsCompleted, summitAscentsFailed,
    extrasCompleted, extrasFailed,
    commentsCompleted, commentsFailed,
    areaReportsCompleted, areaReportsFailed,
    imagesCompleted,
    mapsCompleted,
    completed: totalCompleted,
    failed: listFailed + articleFailed + sectorsFailed + spotRocksImagesFailed + massiveFailed
      + routeImagesFailed + groupedListsFailed + summitsFailed + summitRoutesFailed + summitAscentsFailed
      + extrasFailed,
    debugErrors,
  };
}

// --- Update check ---------------------------------------------------------

// Short, stable fingerprint of an API answer (djb2 over its JSON). The lists
// come back byte-identical while nothing changed, so a different
// fingerprint = something in that part of the guidebook was edited / added.
function fingerprint(data) {
  const str = JSON.stringify(data ?? null);
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return `${(h >>> 0).toString(36)}:${str.length}`;
}

// The answers the update check compares: every list, the region / massif
// groupings that carry route counts, and the small site-wide extras.
// Comments and area conditions aren't watched (they change all the time).
function buildWatchEndpoints(locale) {
  const grouped = [
    { id: 'outdoor_by_region', part: 'outdoor', url: `${API_BASE_URL}/get_outdoor/get_spots_by_regions/${locale}` },
    { id: 'summits_by_mount', part: 'summits', url: `${API_BASE_URL}/summit/list_by_mount/${locale}` },
  ];
  return [
    ...buildListEndpoints(locale).map((e) => ({ id: e.key, part: e.part, url: e.url })),
    ...grouped,
    ...buildExtraEndpoints(locale).map((e) => ({ id: e.key, part: e.part, url: e.url })),
  ];
}

// Is the phone's offline guidebook up to date?
// → { state, lastDownload, changed: [part…], locale }
//   'none'           nothing downloaded on this phone
//   'new_kinds'      downloaded by an older app version: newer blocks missing
//   'other_language' downloaded in another language (`locale`)
//   'incomplete'     some lists failed last time
//   'updates'        something changed on the site since (`changed` parts)
//   'up_to_date'     everything matches
//   'unknown'        couldn't reach the server to compare
export async function checkOfflineUpdates(locale) {
  const lastDownload = await getLastDownloadTime();
  if (!lastDownload) return { state: 'none', lastDownload: null, changed: [] };
  const manifest = await loadOfflineData(OFFLINE_KEYS.manifest);
  if (!manifest || !(manifest.version >= OFFLINE_DATA_VERSION)) {
    return { state: 'new_kinds', lastDownload, changed: [] };
  }
  if (manifest.locale && manifest.locale !== locale) {
    return { state: 'other_language', lastDownload, changed: [], locale: manifest.locale };
  }
  const eps = buildWatchEndpoints(locale);
  const now = await Promise.all(eps.map((ep) => withTimeout(
    (signal) => api.get(corsUrl(ep.url), { signal }), 20000, ep.id,
  ).then(({ data }) => (typeof data === 'string' ? null : fingerprint(data))).catch(() => null)));
  if (now.every((h) => h === null)) return { state: 'unknown', lastDownload, changed: [] };
  const changed = [];
  eps.forEach((ep, i) => {
    const was = manifest.hashes?.[ep.id];
    // An endpoint that failed during the download (no fingerprint) counts
    // as changed once it answers.
    if (now[i] !== null && now[i] !== was && !changed.includes(ep.part)) changed.push(ep.part);
  });
  if (changed.length) return { state: 'updates', lastDownload, changed };
  if (manifest.partial) return { state: 'incomplete', lastDownload, changed: [] };
  return { state: 'up_to_date', lastDownload, changed: [] };
}
