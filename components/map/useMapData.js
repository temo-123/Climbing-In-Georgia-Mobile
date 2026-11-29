import { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import api, { API_BASE_URL, corsUrl } from '../../utils/api';
import { mapSrc, googleOpenUrl, mapFieldFeatures, summitFeatures, myMapsId, pbPoint } from '../../utils/mapSources';
import { openArticle } from '../../utils/articleRoutes';

// Everything a map view needs from one map field (+ optional summits):
// - google:   the embed src (Google tab), or null
// - openUrl:  same map in the Google Maps app / site
// - features: OpenStreetMap features (My Maps KML, pb= pin, summits)
// - mayHaveOsm: an OSM view is possible before the KML has arrived
// `mountId` loads that massif's summits (GET summit/list_filtered/{id}, as
// the website's MountSummitsMapModal) — only while `enabled`.
export function useMapData({ html, summits, mountId, enabled = true }) {
  const google = useMemo(() => mapSrc(html), [html]);
  const [fieldFeatures, setFieldFeatures] = useState([]);
  const [loadedSummits, setLoadedSummits] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !html) { setFieldFeatures([]); return undefined; }
    let alive = true;
    setLoading(true);
    mapFieldFeatures(html)
      .then((f) => { if (alive) setFieldFeatures(f); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [html, enabled]);

  useEffect(() => {
    if (!enabled || mountId == null || summits) return undefined;
    let alive = true;
    api.get(corsUrl(`${API_BASE_URL}/summit/list_filtered/${mountId}`))
      .then(({ data }) => { if (alive) setLoadedSummits(Array.isArray(data) ? data : []); })
      .catch(() => { if (alive) setLoadedSummits([]); });
    return () => { alive = false; };
  }, [mountId, summits, enabled]);

  const allSummits = useMemo(() => summits || loadedSummits || [], [summits, loadedSummits]);
  const features = useMemo(() => {
    const s = summitFeatures(allSummits);
    // With summits on the map, an untitled pb= centre pin is just noise.
    const f = s.length ? fieldFeatures.filter((x) => x.title) : fieldFeatures;
    return [...s, ...f];
  }, [allSummits, fieldFeatures]);

  return {
    google,
    openUrl: googleOpenUrl(google),
    features,
    summits: allSummits,
    loading,
    mayHaveOsm: features.length > 0 || (loading && !!(myMapsId(google) || pbPoint(google))),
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
