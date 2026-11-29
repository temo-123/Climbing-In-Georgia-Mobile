import { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import api, { API_BASE_URL, corsUrl } from '../../utils/api';
import { mapSrc, googleOpenUrl, mapFieldFeatures, summitFeatures, myMapsId, pbPoint } from '../../utils/mapSources';
import { openArticle } from '../../utils/articleRoutes';
import { articleCards, findCard, slugKey, CARD_CATEGORIES } from '../../utils/articleCards';
import { useLocale } from '../../utils/LocaleContext';
import { loadSummitsByMountData } from '../../utils/offlineStorage';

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
export function useMapData({ html, summits, mountId, self, matchTitles = false, enabled = true }) {
  const { locale } = useLocale();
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
    if (!enabled || !htmlKey) { setFieldFeatures([]); return undefined; }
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
  }, [htmlKey, enabled]);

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
  const linkCats = useMemo(() => {
    if (!fieldFeatures.length) return '';
    if (matchTitles) return CARD_CATEGORIES.join(',');
    return [...new Set(fieldFeatures.map((f) => f.link?.category).filter(Boolean))].sort().join(',');
  }, [fieldFeatures, matchTitles]);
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

  const allSummits = useMemo(() => summits || loadedSummits || [], [summits, loadedSummits]);
  const features = useMemo(() => {
    const s = summitFeatures(allSummits);
    // With summits on the map, an untitled pb= centre pin is just noise.
    let f = s.length ? fieldFeatures.filter((x) => x.title) : fieldFeatures;
    f = f.map((x) => {
      if (x.kind !== 'point' && !x.link) return x;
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
  }, [allSummits, fieldFeatures, cards, matchTitles, selfImage, selfTitle, selfSlug, selfCategory]);

  return {
    google,
    openUrl: googleOpenUrl(google),
    features,
    summits: allSummits,
    loading,
    mayHaveOsm: features.length > 0 || (loading && anyCoords),
  };
}

// Opens what an OSM pin points to: a summit page or an app article.
export function useOpenFeature(after) {
  const navigation = useNavigation();
  return useCallback((f) => {
    if (f?.summit) {
      after?.();
      navigation.navigate('summit_detail', { url_title: f.summit.url_title, title: f.summit.title });
    } else if (f?.link) {
      after?.();
      openArticle(navigation, f.link.category, f.link.urlTitle);
    }
  }, [navigation, after]);
}
