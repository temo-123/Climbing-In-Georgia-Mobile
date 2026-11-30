import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api, { API_BASE_URL, corsUrl } from './api';
import { useLocale } from './LocaleContext';

// Regions (shared by outdoor, indoor and ice articles via `outdoor_region`):
// GET get_region/get_local_regions/{lang} → [{ id, name, text, map }].
// Cached on the device so region filters keep their names offline.
function useRegionList() {
  const { locale } = useLocale();
  const [list, setList] = useState([]);
  useEffect(() => {
    const key = `@regions_${locale}`;
    let alive = true;
    const ok = (v) => (Array.isArray(v) ? v : []);
    AsyncStorage.getItem(key).then((v) => { if (alive && v) setList(ok(JSON.parse(v))); }).catch(() => {});
    api.get(corsUrl(`${API_BASE_URL}/get_region/get_local_regions/${locale}`))
      .then(({ data }) => {
        if (!alive) return;
        setList(ok(data));
        AsyncStorage.setItem(key, JSON.stringify(data)).catch(() => {});
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [locale]);
  return list;
}

// { id: name }
export function useRegions() {
  const list = useRegionList();
  return useMemo(() => Object.fromEntries(list.map((r) => [r.id, r.name])), [list]);
}

// [{ id: name }, { id: { text, map } }] — names plus the region header's
// description and map (RegionHeader / RegionSectionHeader `infoOf`), from
// one request.
export function useRegionsWithInfo() {
  const list = useRegionList();
  return useMemo(() => [
    Object.fromEntries(list.map((r) => [r.id, r.name])),
    Object.fromEntries(list.map((r) => [r.id, {
      regionId: r.id,
      text: r.text,
      map: r.map,
      // the backend's stored pins / centre for the region map
      features: Array.isArray(r.map_features) ? r.map_features : null,
      center: r.latitude != null ? [r.latitude, r.longitude] : null,
    }])),
  ], [list]);
}

export function regionIdsOf(item) {
  return (item?.global_data?.outdoor_region || []).map((r) => r.id);
}
