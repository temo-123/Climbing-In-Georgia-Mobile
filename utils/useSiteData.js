import { useState, useEffect } from 'react';
import api, { corsUrl, API_BASE_URL } from './api';
import { loadOfflineData, saveOfflineData, OFFLINE_KEYS } from './offlineStorage';
import { useLocale } from './LocaleContext';

// Per-locale module-level cache
const _caches = {};
const _promises = {};

function getSiteData(locale) {
  if (_caches[locale]) return Promise.resolve(_caches[locale]);
  if (!_promises[locale]) {
    _promises[locale] = api
      .get(corsUrl(`${API_BASE_URL}/get_site_data/get_site_locale_data_for_site/${locale}`))
      .then(({ data }) => {
        _caches[locale] = data;
        saveOfflineData(OFFLINE_KEYS.site_data, data);
        return data;
      })
      .catch(async () => {
        const cached = await loadOfflineData(OFFLINE_KEYS.site_data);
        if (cached) { _caches[locale] = cached; return cached; }
        return null;
      });
  }
  return _promises[locale];
}

const DESCRIPTION_KEYS = {
  outdoor:      'outdoor_description',
  ice:          'ice_description',
  indoor:       'indoor_description',
  mount_route:  'mount_description',
  other:        'other_activity_description',
  events:       'event_description',
};

export function useSiteDescription(pageType) {
  const { locale } = useLocale();
  const [description, setDescription] = useState('');

  useEffect(() => {
    getSiteData(locale).then(data => {
      if (!data) return;
      const key = DESCRIPTION_KEYS[pageType];
      setDescription((key && data.locale_data?.[key]) || '');
    });
  }, [pageType, locale]);

  return description;
}

// The website home page's "Topo" map: site settings `global_data.map` (a
// Google My Map of all of Georgia — crags, gyms, ice, summits, camps…, not
// the region maps) + `locale_data.topo_description`.
export function useSiteMap() {
  const { locale } = useLocale();
  const [value, setValue] = useState({ map: '', description: '', features: null, center: null });

  useEffect(() => {
    let alive = true;
    getSiteData(locale).then((data) => {
      if (!alive || !data) return;
      const map = data.global_data?.map;
      setValue({
        // The website guards against a stringified function in this field.
        map: typeof map === 'string' && !/^function /.test(map) ? map : '',
        description: data.locale_data?.topo_description || '',
        // The backend's stored pins + centre of the same map (preferred by useMapData).
        features: Array.isArray(data.global_data?.map_features) ? data.global_data.map_features : null,
        center: data.global_data?.latitude != null ? [data.global_data.latitude, data.global_data.longitude] : null,
      });
    });
    return () => { alive = false; };
  }, [locale]);

  return value;
}
