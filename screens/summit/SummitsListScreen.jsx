import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, SectionList, TouchableOpacity, StyleSheet, RefreshControl,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import api, { corsUrl, API_BASE_URL } from '../../utils/api';
import { useLocale } from '../../utils/LocaleContext';
import { useNetwork } from '../../utils/NetworkContext';
import { loadOfflineData, saveOfflineData, OFFLINE_KEYS, saveSummitsByMountData, loadSummitsByMountData } from '../../utils/offlineStorage';
import OfflineBanner from '../../components/OfflineBanner';
import OfflineError from '../../components/OfflineError';
import PendingAscentsBanner from '../../components/PendingAscentsBanner';
import PageHead from '../../components/ui/PageHead';
import Button from '../../components/ui/Button';
import { SkeletonList } from '../../components/ui/Skeleton';
import PageFooter from '../../components/PageFooter';
import RegionGroupControls, { RegionSectionHeader } from '../../components/RegionGroupControls';
import RegionHeader from '../../components/guide/RegionHeader';
import MapModal from '../../components/map/MapModal';
import { regionOptionsFor, filterByRegion, regionSections } from '../../utils/regionSections';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faQrcode, faMountain, faWifi, faMapLocationDot } from '@fortawesome/free-solid-svg-icons';
import { COLORS, FONTS, RADII, SHADOWS } from '../../assets/styles/styles';

const API = `${API_BASE_URL}/summit`;

function SummitCard({ item, navigation, t, locale, massifName }) {
  // The API doesn't send a locale-specific response — it sends both `title`
  // and (when set) `ka_title` in the same payload — so which one leads is
  // purely a display choice that should follow the app's own language.
  const primaryTitle = (locale === 'ka' && item.ka_title) || item.title;
  const secondaryTitle = primaryTitle === item.title ? item.ka_title : item.title;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.iconCircle}>
          <FontAwesomeIcon icon={faMountain} size={20} color={HEAD_VIOLET} />
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.title} numberOfLines={2}>{primaryTitle}</Text>
          {!!secondaryTitle && <Text style={styles.kaTitle}>{secondaryTitle}</Text>}
          {!!massifName && <Text style={styles.region}>{massifName}</Text>}
        </View>
        {!!item.height && (
          <View style={styles.heightBadge}>
            <Text style={styles.heightText}>{item.height}</Text>
            <Text style={styles.heightUnit}>m</Text>
          </View>
        )}
      </View>

      {!!item.description && (
        <Text style={styles.description} numberOfLines={2}>{item.description}</Text>
      )}

      <View style={styles.actions}>
        <Button
          small
          variant="outline"
          title={t('summit.details')}
          style={styles.flex}
          onPress={() => navigation.navigate('summit_detail', { url_title: item.url_title, title: item.title })}
        />
        <Button
          small
          title={t('summit.record_ascent')}
          style={styles.flex}
          onPress={() => navigation.navigate('submit_ascent', { summit_id: item.id, url_title: item.url_title, title: item.title })}
        />
      </View>
    </View>
  );
}

// The website's SummitListPage: summits grouped by mountain massif
// (GET summit/list_by_mount/{lang} → [{ mount: { id, title,
// short_description, map } | null, summits: [...] }]), with the same massif
// chips, "By mountain / Flat" switch and massif headers (short description
// + Show Map: Google + the massif's summits on OpenStreetMap) as the
// mountaineering list, plus an "all summits" OpenStreetMap.
export default function SummitsListScreen({ navigation }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { isOffline: deviceOffline } = useNetwork();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [noCache, setNoCache] = useState(false);
  const [selectedMassif, setSelectedMassif] = useState(null);
  const [flat, setFlat] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);

  function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    setIsOffline(false);
    setNoCache(false);
    api.get(corsUrl(`${API}/list_by_mount/${locale}`))
      .then(res => {
        const data = Array.isArray(res.data) ? res.data : [];
        setGroups(data);
        saveSummitsByMountData(locale, data);
        // The flat list stays cached too: the offline flows read it.
        saveOfflineData(OFFLINE_KEYS.summits, data.flatMap((g) => g.summits || []));
      })
      .catch(async () => {
        // Grouped cache first; else the flat list (bulk offline download
        // before this version) as one ungrouped group.
        const grouped = await loadSummitsByMountData(locale);
        let cached = Array.isArray(grouped) && grouped.length ? grouped : null;
        if (!cached) {
          const flatList = await loadOfflineData(OFFLINE_KEYS.summits);
          if (Array.isArray(flatList) && flatList.length) cached = [{ mount: null, summits: flatList }];
        }
        if (cached) {
          setGroups(cached);
          setIsOffline(true);
        } else {
          setNoCache(true);
        }
      })
      .finally(() => { setLoading(false); setRefreshing(false); });
  }

  useEffect(() => { setSelectedMassif(null); load(); }, [locale]); // eslint-disable-line react-hooks/exhaustive-deps

  // This screen's own `isOffline` (cached-data banner) only gets set/cleared
  // inside load()'s then/catch, so once connectivity actually drops it stays
  // stuck showing cached data even after the device reconnects — nothing
  // otherwise re-runs load() to prove the server is reachable again. Refetch
  // the moment the app-wide connectivity flag flips back to online.
  const wasDeviceOffline = useRef(deviceOffline);
  useEffect(() => {
    if (wasDeviceOffline.current && !deviceOffline) load(true);
    wasDeviceOffline.current = deviceOffline;
  }, [deviceOffline]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every summit tagged with its massif id (null = no massif).
  const allSummits = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const g of groups) {
      for (const s of (g.summits || [])) {
        if (seen.has(s.id)) continue;
        seen.add(s.id);
        out.push({ ...s, _massifKey: g.mount?.id ?? null });
      }
    }
    return out;
  }, [groups]);

  // Massif names, header info and the API's order.
  const { massifs, massifOrder, massifInfo } = useMemo(() => {
    const names = {};
    const order = [];
    const info = {};
    for (const g of groups) {
      const m = g.mount;
      if (m?.id == null || !(g.summits || []).length) continue;
      names[m.id] = m.title || '—';
      order.push(m.id);
      info[m.id] = { text: m.short_description, map: m.map, mountId: m.id };
    }
    return { massifs: names, massifOrder: order, massifInfo: info };
  }, [groups]);

  const massifOf = (item) => item._massifKey;
  const otherLabel = t('filter.other_massif');
  const massifOptions = useMemo(
    () => regionOptionsFor(allSummits, massifOf, massifs, t('filter.all'), otherLabel, massifOrder),
    [allSummits, massifs, massifOrder, t, otherLabel],
  );
  const visible = useMemo(
    () => filterByRegion(allSummits, massifOf, selectedMassif),
    [allSummits, selectedMassif],
  );
  const grouped = selectedMassif == null && !flat && massifOptions.length > 2;
  const sections = useMemo(
    () => regionSections(visible, massifOf, massifs, grouped, otherLabel, massifOrder),
    [visible, grouped, massifs, otherLabel, massifOrder],
  );
  const infoOf = (id) => massifInfo[id];

  if (loading) return <SkeletonList count={4} />;
  if (noCache) return <OfflineError />;

  return (
    <View style={styles.container}>
      {isOffline && <OfflineBanner />}
      <PendingAscentsBanner />

      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => <RegionSectionHeader section={section} infoOf={infoOf} />}
        ListHeaderComponent={
          <View>
            <PageHead art="summit" title={t('nav.summits')}>
              <Button
                variant="hold"
                block={false}
                icon={faQrcode}
                title={t('summit.scan_qr')}
                onPress={() => navigation.navigate('qr_scanner')}
                style={styles.qrBtn}
              />
            </PageHead>
            <View style={styles.offlineHintBox}>
              <FontAwesomeIcon icon={faWifi} size={13} color={COLORS.primaryDark} />
              <Text style={styles.offlineHintText}>{t('summit.offline_hint')}</Text>
              <TouchableOpacity onPress={() => navigation.navigate('offline_mode')} activeOpacity={0.7}>
                <Text style={styles.offlineHintLink}>{t('summit.offline_hint_link')}</Text>
              </TouchableOpacity>
            </View>
            {allSummits.some((s) => s.latitude != null && s.longitude != null) && (
              <Button
                variant="outline"
                icon={faMapLocationDot}
                title={t('summit.all_on_map')}
                onPress={() => setMapOpen(true)}
                style={styles.mapBtn}
              />
            )}
            <RegionGroupControls
              options={massifOptions}
              region={selectedMassif}
              onRegion={setSelectedMassif}
              flat={flat}
              onFlat={setFlat}
              searching={false}
              groupLabel={t('site.guide.group.by_mountain')}
            />
            {selectedMassif != null && !!massifs[selectedMassif] && (
              <RegionHeader title={massifs[selectedMassif]} count={visible.length} info={massifInfo[selectedMassif]} />
            )}
          </View>
        }
        keyExtractor={item => String(item.id)}
        renderItem={({ item }) => (
          <SummitCard
            item={item}
            navigation={navigation}
            t={t}
            locale={locale}
            // Under a massif header the name would repeat; flat / filtered lists show it.
            massifName={grouped ? null : massifs[item._massifKey]}
          />
        )}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} colors={[COLORS.primary]} />}
        ListEmptyComponent={<View style={styles.center}><Text style={styles.emptyText}>{t('summit.no_summits')}</Text></View>}
        ListFooterComponent={<PageFooter />}
        ListFooterComponentStyle={styles.footer}
      />

      <MapModal
        visible={mapOpen}
        onClose={() => setMapOpen(false)}
        title={t('nav.summits')}
        summits={allSummits}
        initialKind="osm"
      />
    </View>
  );
}

const HEAD_VIOLET = '#6c45c4';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.chalk },
  flex: { flex: 1 },
  offlineHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADII.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
    gap: 8,
  },
  offlineHintText: { fontSize: 12, fontFamily: FONTS.bodyMedium, color: COLORS.primaryDark, flexShrink: 1 },
  offlineHintLink: { fontSize: 12, color: COLORS.primary, fontFamily: FONTS.bodyHeavy, textDecorationLine: 'underline' },
  list: { padding: 16, flexGrow: 1 },
  footer: { flexGrow: 1, justifyContent: 'flex-end' },
  mapBtn: { marginBottom: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  qrBtn: { marginTop: 16 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 14,
    marginBottom: 12,
    ...SHADOWS.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#efeafa',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardInfo: { flex: 1 },
  title: { fontSize: 22, lineHeight: 25, fontFamily: FONTS.displayBold, color: COLORS.ink },
  kaTitle: { fontSize: 13, fontFamily: FONTS.body, color: COLORS.stone, marginTop: 1 },
  region: { fontSize: 12, color: HEAD_VIOLET, fontFamily: FONTS.bodyBold, marginTop: 2 },
  heightBadge: {
    backgroundColor: COLORS.ink,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    minWidth: 56,
  },
  heightText: { fontSize: 20, lineHeight: 22, fontFamily: FONTS.displayBold, color: COLORS.hold },
  heightUnit: { fontSize: 10, color: 'rgba(255,255,255,0.75)', fontFamily: FONTS.bodyBold },
  description: { fontSize: 13, fontFamily: FONTS.body, color: COLORS.stone, lineHeight: 19, marginBottom: 12 },
  actions: { flexDirection: 'row', gap: 10 },
  emptyText: { color: COLORS.muted, fontSize: 15, fontFamily: FONTS.body },
});
