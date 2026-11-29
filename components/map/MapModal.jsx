import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet, Linking, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faXmark, faArrowUpRightFromSquare, faMountain, faMap, faMapLocationDot } from '@fortawesome/free-solid-svg-icons';
import Segmented from '../ui/Segmented';
import GoogleMapEmbed from './GoogleMapEmbed';
import OsmMap from './OsmMap';
import { useMapData, useOpenFeature } from './useMapData';
import { COLORS, FONTS, RADII } from '../../assets/styles/styles';

// Full-screen map: the website's region / massif map modal (StackModal
// with the Google embed, plus the Google Map / OpenStreetMap switch of
// MountSummitsMapModal). Takes the same props as MapPanel; `initialKind`
// picks the tab it opens on. Massifs list their summits under the map.
export default function MapModal({ visible, onClose, title, html, summits, mountId, initialKind }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const data = useMapData({ html, summits, mountId, enabled: !!visible });
  const openFeature = useOpenFeature(onClose);
  const both = !!data.google && data.mayHaveOsm;
  const [kind, setKind] = useState(initialKind || 'google');
  useEffect(() => { if (visible) setKind(initialKind || (data.google ? 'google' : 'osm')); }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = !data.google ? 'osm' : (!data.mayHaveOsm ? 'google' : kind);
  const pinnedSummits = data.summits;

  return (
    <Modal visible={!!visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <View style={styles.headIcon}><FontAwesomeIcon icon={faMapLocationDot} size={15} color={COLORS.ink} /></View>
          <View style={styles.flex}>
            <Text style={styles.eyebrow}>{t('site.guide.massif.tab_map')}</Text>
            {!!title && <Text style={styles.title} numberOfLines={1}>{title}</Text>}
          </View>
          <TouchableOpacity onPress={onClose} style={styles.close} hitSlop={10} accessibilityLabel={t('map.close')}>
            <FontAwesomeIcon icon={faXmark} size={18} color={COLORS.ink2} />
          </TouchableOpacity>
        </View>

        {both && (
          <Segmented
            style={styles.switch}
            options={[
              { key: 'google', label: t('site.guide.massif.map_google'), icon: faMap },
              { key: 'osm', label: t('site.guide.massif.map_osm'), icon: faMapLocationDot },
            ]}
            value={shown}
            onChange={setKind}
          />
        )}

        <View style={styles.mapBox}>
          {visible && shown === 'google' && <GoogleMapEmbed src={data.google} html={html} style={styles.fill} />}
          {visible && shown === 'osm' && (data.features.length
            ? <OsmMap features={data.features} onOpen={openFeature} style={styles.fill} />
            : <View style={[styles.fill, styles.center]}><ActivityIndicator color={COLORS.primary} /></View>)}
        </View>

        {pinnedSummits.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.summits} contentContainerStyle={styles.summitsRow}>
            {pinnedSummits.map((s) => (
              <TouchableOpacity
                key={s.id ?? s.url_title}
                style={styles.summit}
                activeOpacity={0.8}
                onPress={() => openFeature({ summit: s })}
              >
                <FontAwesomeIcon icon={faMountain} size={11} color={COLORS.primaryDark} />
                <Text style={styles.summitText} numberOfLines={1}>
                  {s.title}{s.height ? <Text style={styles.summitH}>{`  ${s.height} m`}</Text> : null}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {!!data.openUrl && (
          <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}>
            <TouchableOpacity style={styles.openBtn} activeOpacity={0.85} onPress={() => Linking.openURL(data.openUrl).catch(() => {})}>
              <FontAwesomeIcon icon={faArrowUpRightFromSquare} size={13} color="#fff" />
              <Text style={styles.openText}>{t('map.open_google')}</Text>
            </TouchableOpacity>
          </View>
        )}
        {!data.openUrl && <View style={{ height: insets.bottom }} />}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.chalk },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  headIcon: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.hold,
    alignItems: 'center', justifyContent: 'center',
  },
  eyebrow: { fontFamily: FONTS.bodyHeavy, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', color: COLORS.primary },
  title: { fontFamily: FONTS.displayBold, fontSize: 22, color: COLORS.ink },
  close: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.surface,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.line,
  },
  switch: { marginHorizontal: 16, marginBottom: 10 },
  mapBox: {
    flex: 1, marginHorizontal: 10, borderRadius: RADII.md, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.chalk2,
  },
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  summits: { flexGrow: 0, marginTop: 10 },
  summitsRow: { paddingHorizontal: 12, gap: 8 },
  summit: {
    flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 220,
    backgroundColor: COLORS.primarySoft, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7,
  },
  summitText: { fontFamily: FONTS.bodyBold, fontSize: 13, color: COLORS.primaryDark, flexShrink: 1 },
  summitH: { fontFamily: FONTS.bodyMedium, color: COLORS.stone },
  footer: { paddingHorizontal: 16, paddingTop: 10 },
  openBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: COLORS.primary, borderRadius: RADII.pill, paddingVertical: 12,
  },
  openText: { fontFamily: FONTS.bodyBold, fontSize: 14, color: '#fff' },
});
