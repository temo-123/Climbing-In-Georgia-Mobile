import { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import api, { API_BASE_URL, corsUrl } from '../../utils/api';
import { mapSrc, googleOpenUrl, mapFieldFeatures, summitFeatures, myMapsId, pbPoint, apiFeatures, centerFeature, mergeArticlePins, withoutSummitPins } from '../../utils/mapSources';
import { openArticle } from '../../utils/articleRoutes';
import { articleCards, findCard, slugKey, CARD_CATEGORIES } from '../../utils/articleCards';
import { useLocale } from '../../utils/LocaleContext';
import { loadSummitsByMountData, loadOfflineData, saveOfflineData, mapSiteKey, mapRegionsKey } from '../../utils/offlineStorage';

// map/site and map/regions answers, once per session + language (several
// region headers share one request).
const sourceCache = new Map();
function loadSource(kind, locale) {
  const k = `${kind}/${locale}`;
  if (sourceCache.has(k)) return sourceCache.get(k);
  const storeKey = kind === 'site' ? mapSiteKey(locale) : mapRegionsKey(locale);
  const p = api.get(corsUrl(`${API_BASE_URL}/map/${kind}/${locale}`))
    .then(({ data }) => {
      if (!data || typeof data !== 'object') throw new Error('not JSON');
      saveOfflineData(storeKey, data);
      return data;
    })
    .catch(async () => {
      sourceCache.delete(k); // try the network again next time
      return loadOfflineData(storeKey);
    });
  sourceCache.set(k, p);
  return p;
}

// Everything a map view needs from one map field (+ optional summits):
// - google:   the embed src (Google tab), or null
// - openUrl:  same map in the Google Maps app / site
// - features: OpenStreetMap features (My Maps KML, pb= pin, summits)
// - mayHaveOsm: an OSM view is possible before the KML has arrived
// `mountId` loads that massif's summits (GET summit/list_filtered/{id}, as
// the website's MountSummitsMapModal) — only while `enabled`.
// Pins get an article card (photo + title) in their OSM popup: pins that
// link to an article take that article's card (utils/articleCards.js);
// on an article / event page `self` = { title, image, urlTitle, category } goes on the
// page's own pin (the one linking to it, else the first point).
// Renamed slugs in old pins still match (articleCards.findCard), and the
// link is rewritten to the current slug. `matchTitles` (the site-wide home
// map, whose pins often have no link) also matches pins by their name
// against outdoor / ice / indoor / mountaineering article titles.
// `html` may also be an array of map fields: the OSM view merges all of
// them, the Google tab shows the first.
//
// Our own map data wins: `serverFeatures` = the record's API `map_features`
// (pins with type and article card, stored by the backend) and `center` =
// its [latitude, longitude]. Only records without server features fall back
// to reading the Google link (KML / pb=); a record with coordinates but no
// pins at all gets its main pin.
//
// `source` = 'site' (home map) or { region: id } (a region's map): like the
// website's ClimbingMapComponent, loads map/site or map/regions and shows
// the map's own pins + a pin for every article there (+ the summits table on
// the home map). Falls back to `serverFeatures` / the Google link.
export function useMapData({ html, summits, mountId, self, matchTitles = false, serverFeatures, center, source, enabled = true }) {
  const { locale } = useLocale();
  const sourceKind = source === 'site' ? 'site' : (source?.region != null ? 'regions' : null);
  const sourceRegion = source?.region ?? null;
  const [sourceData, setSourceData] = useState(null);
  useEffect(() => {
    if (!enabled || !sourceKind) return undefined;
    let alive = true;
    loadSource(sourceKind, locale).then((d) => { if (alive) setSourceData(d || null); });
    return () => { alive = false; };
  }, [enabled, sourceKind, locale]);

  // map/site / map/regions → raw features (+ summits) like the website.
  const sourced = useMemo(() => {
    if (!sourceData) return null;
    if (sourceKind === 'site') {
      return {
        features: mergeArticlePins(withoutSummitPins(sourceData.map_features), sourceData.articles),
        summits: Array.isArray(sourceData.summits) ? sourceData.summits : null,
      };
    }
    const r = (sourceData.regions || []).find((x) => String(x.id) === String(sourceRegion));
    if (!r) return null;
    const articles = (sourceData.articles || []).filter((a) => String(a.region_id) === String(sourceRegion));
    return { features: mergeArticlePins(r.map_features, articles), summits: null };
  }, [sourceData, sourceKind, sourceRegion]);

  const serverList = useMemo(() => apiFeatures(sourced?.features || serverFeatures), [sourced, serverFeatures]);
  const useServer = serverList.length > 0;
  const centerLat = Array.isArray(center) ? center[0] : null;
  const centerLng = Array.isArray(center) ? center[1] : null;
  const htmlKey = Array.isArray(html) ? html.filter(Boolean).join('\n\u0000') : (html || '');
  const google = useMemo(() => mapSrc(htmlKey.split('\n\u0000')[0]), [htmlKey]);
  const anyCoords = useMemo(
    () => htmlKey.split('\n\u0000').some((h) => { const u = mapSrc(h); return !!(myMapsId(u) || pbPoint(u)); }),
    [htmlKey],
  );
  const [cards, setCards] = useState([]);
  const [fieldFeatures, setFieldFeatures] = useState([]);
  const [loadedSummits, setLoadedSummits] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Server pins present: no need to read the Google link.
    if (!enabled || !htmlKey || useServer) { setFieldFeatures([]); setLoading(false); return undefined; }
    let alive = true;
    setLoading(true);
    Promise.all(htmlKey.split('\n\u0000').map((h) => mapFieldFeatures(h)))
      .then((lists) => {
        // The same pin can sit on several region maps: keep it once.
        const seen = new Set();
        const merged = lists.flat().filter((f) => {
          const k = `${f.kind}|${f.title}|${f.coords.map((c) => c.map((n) => n.toFixed(5)).join(',')).join(';')}`;
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        if (alive) setFieldFeatures(merged);
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [htmlKey, enabled, useServer]);

  useEffect(() => {
    if (!enabled || mountId == null || summits) return undefined;
    let alive = true;
    api.get(corsUrl(`${API_BASE_URL}/summit/list_filtered/${mountId}`))
      .then(({ data }) => { if (alive) setLoadedSummits(Array.isArray(data) ? data : []); })
      // Offline: that massif's summits from the summits-by-massif copy.
      .catch(async () => {
        const groups = await loadSummitsByMountData(locale);
        const g = Array.isArray(groups) ? groups.find((x) => String(x?.mount?.id) === String(mountId)) : null;
        if (alive) setLoadedSummits(g?.summits || []);
      });
    return () => { alive = false; };
  }, [mountId, summits, enabled, locale]);

  // Card lookups for every article category the pins link to (all of them
  // with matchTitles).
  // Server pins already carry their card; only pins without a photo look one up.
  const base = useServer ? serverList : fieldFeatures;
  const linkCats = useMemo(() => {
    const need = base.filter((f) => !f.image);
    if (!need.length) return '';
    if (matchTitles) return CARD_CATEGORIES.join(',');
    return [...new Set(need.map((f) => f.link?.category).filter(Boolean))].sort().join(',');
  }, [base, matchTitles]);
  useEffect(() => {
    if (!enabled || !linkCats) return undefined;
    let alive = true;
    Promise.all(linkCats.split(',').map((c) => articleCards(c, locale)))
      .then((lists) => { if (alive) setCards(lists.flat()); });
    return () => { alive = false; };
  }, [linkCats, locale, enabled]);

  const selfImage = self?.image || null;
  const selfTitle = self?.title || '';
  const selfSlug = slugKey(self?.urlTitle);
  const selfCategory = self?.category || null;

  const allSummits = useMemo(() => summits || sourced?.summits || loadedSummits || [], [summits, sourced, loadedSummits]);
  const features = useMemo(() => {
    const s = summitFeatures(allSummits);
    // With summits on the map, an untitled pb= centre pin is just noise.
    let f = s.length ? base.filter((x) => x.title) : base;
    if (!f.length && !s.length && !loading) {
      const c = centerFeature(centerLat, centerLng);
      if (c) f = [c];
    }
    f = f.map((x) => {
      if (x.image || (x.kind !== 'point' && !x.link)) return x;
      const card = findCard(cards, x.link, matchTitles && x.kind === 'point' ? x.title : null);
      return card
        ? { ...x, image: card.image, cardTitle: card.title, link: { category: card.category, urlTitle: card.urlTitle } }
        : x;
    });
    if (selfImage || selfTitle) {
      let i = selfSlug ? f.findIndex((x) => x.link && slugKey(x.link.urlTitle) === selfSlug) : -1;
      if (i < 0) i = f.findIndex((x) => x.kind === 'point');
      if (i >= 0) {
        // Its own page is already open: no "Open" button on this pin.
        f = f.map((x, j) => (j === i ? { ...x, image: selfImage || x.image, cardTitle: selfTitle || x.cardTitle, link: null, category: selfCategory || x.link?.category || null } : x));
      }
    }
    return [...s, ...f];
  }, [allSummits, base, loading, centerLat, centerLng, cards, matchTitles, selfImage, selfTitle, selfSlug, selfCategory]);

  return {
    google,
    openUrl: googleOpenUrl(google),
    features,
    summits: allSummits,
    loading,
    mayHaveOsm: features.length > 0 || useServer || (loading && anyCoords),
  };
}

// Opens what an OSM pin points to: a summit page or an app article.
export function useOpenFeature(after) {
  const navigation = useNavigation();
  return useCallback((f) => {
    if (f?.summit && f.ascent) {
      // the summit card's "Log ascent"
      after?.();
      navigation.navigate('submit_ascent', { summit_id: f.summit.id, url_title: f.summit.url_title, title: f.summit.title });
    } else if (f?.summit) {
      after?.();
      navigation.navigate('summit_detail', { url_title: f.summit.url_title, title: f.summit.title });
    } else if (f?.link) {
      after?.();
      openArticle(navigation, f.link.category, f.link.urlTitle);
    }
  }, [navigation, after]);
}
