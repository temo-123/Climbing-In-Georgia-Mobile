import React, { useState, useEffect, useRef, useMemo } from 'react';
import { StyleSheet, View, SectionList } from 'react-native';
import { useTranslation } from 'react-i18next';
import api, { corsUrl, API_BASE_URL } from '../../utils/api';
import { useSiteDescription } from '../../utils/useSiteData';
import { useLocale } from '../../utils/LocaleContext';
import { useNetwork } from '../../utils/NetworkContext';
import { loadOfflineData, saveOfflineData, OFFLINE_KEYS } from '../../utils/offlineStorage';
import { useRegionsWithInfo, regionIdsOf } from '../../utils/useRegions';
import { searchItems } from '../../utils/listSearch';
import { regionOptionsFor, filterByRegion, regionSections } from '../../utils/regionSections';

import IceCard from "../../components/cards/ice_card_component";
import Article_list_header_text from "../../components/article_list_header_text_component";
import IceRoutesQuantityText from "../../components/Routes_and_sectors/Ice_sectors/ice_routes_quantyti_text_component";
import EmptyState from "../../components/EmptyState";
import Preloader from "../../components/Preloader";
import OfflineBanner from "../../components/OfflineBanner";
import OfflineError from "../../components/OfflineError";
import PageFooter from "../../components/PageFooter";
import FavoritesStrip from "../../components/guide/FavoritesStrip";
import RecentlyViewed from "../../components/guide/RecentlyViewed";
import ListSearchBar from "../../components/ListSearchBar";
import RegionGroupControls, { RegionSectionHeader } from "../../components/RegionGroupControls";
import RegionHeader from "../../components/guide/RegionHeader";

export default function App() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { isOffline: deviceOffline } = useNetwork();
  const [ice_data, setData] = useState([]);
  const [isLoading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [noCache, setNoCache] = useState(false);
  const description = useSiteDescription('ice');
  const [regions, regionInfo] = useRegionsWithInfo();
  const infoOf = (id) => regionInfo[id];
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState(null);
  const [flat, setFlat] = useState(false);

  // The website's IceListComponent: region filter (regions with a spot
  // only), search, and while all regions are shown a By region / Flat toggle
  // — shared with the outdoor and indoor lists (utils/regionSections.js).
  const regionOf = (i) => regionIdsOf(i).find((r) => regions[r]) ?? null;
  const otherLabel = t('site.guide.article.indoor_filter.other_region');
  const items = useMemo(() => (ice_data || []).filter((i) => i?.global_data), [ice_data]);
  const regionOptions = useMemo(
    () => regionOptionsFor(items, regionOf, regions, t('filter.all'), otherLabel),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, regions, t],
  );
  const visible = useMemo(
    () => searchItems(filterByRegion(items, regionOf, region), query),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, region, query, regions],
  );
  const grouped = region == null && !flat && !query.trim() && regionOptions.length > 2;
  const sections = useMemo(
    () => regionSections(visible, regionOf, regions, grouped, otherLabel),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visible, grouped, regions, otherLabel],
  );

  function load() {
    setLoading(true);
    setIsOffline(false);
    setNoCache(false);
    api.get(corsUrl(`${API_BASE_URL}/get_article/get_locale_articles/ice/${locale}`))
      .then(({ data }) => {
        setData(data);
        saveOfflineData(OFFLINE_KEYS.ice, data);
        setLoading(false);
      })
      .catch(async () => {
        const cached = await loadOfflineData(OFFLINE_KEYS.ice);
        if (cached && cached.length > 0) {
          setData(cached);
          setIsOffline(true);
        } else {
          setNoCache(true);
        }
        setLoading(false);
      });
  }

  useEffect(() => { load(); }, [locale]);

  // Refetch the moment the device reconnects, so a stale "showing cached
  // data" banner doesn't linger after connectivity actually comes back.
  const wasDeviceOffline = useRef(deviceOffline);
  useEffect(() => {
    if (wasDeviceOffline.current && !deviceOffline) load();
    wasDeviceOffline.current = deviceOffline;
  }, [deviceOffline]);

  if (isLoading) return <Preloader />;
  if (noCache) return <OfflineError />;

  return (
    <View style={styles.wrapper}>
      {isOffline && <OfflineBanner />}
      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => <RegionSectionHeader section={section} infoOf={infoOf} />}
        keyExtractor={(item) => item.global_data.id.toString()}
        ListHeaderComponent={
          <View>
            <Article_list_header_text
              art="iceaxe"
              title={t('list.ice_title')}
              description={description}
            />
            <FavoritesStrip category="ice" />
            <RecentlyViewed category="ice" />
            <IceRoutesQuantityText />
            <ListSearchBar value={query} onChange={setQuery} found={visible.length} placeholder={t('site.guide.list_search.ice')} />
            <RegionGroupControls
              options={regionOptions}
              region={region}
              onRegion={setRegion}
              flat={flat}
              onFlat={setFlat}
              searching={!!query.trim()}
            />
            {region != null && !!regions[region] && (
              <RegionHeader title={regions[region]} count={visible.length} info={infoOf(region)} />
            )}
          </View>
        }
        renderItem={({ item }) => <IceCard cardData={item} />}
        ListEmptyComponent={<EmptyState message={t('empty.ice')} />}
        ListFooterComponent={<PageFooter />}
        ListFooterComponentStyle={styles.footer}
        contentContainerStyle={styles.container}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  container: { padding: 16, flexGrow: 1 },
  footer: { flexGrow: 1, justifyContent: 'flex-end' },
});
