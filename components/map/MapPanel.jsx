import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, useWindowDimensions, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faExpand, faArrowUpRightFromSquare, faMap, faMapLocationDot, faHandPointer, faLocationCrosshairs } from '@fortawesome/free-solid-svg-icons';
import Segmented from '../ui/Segmented';
import GoogleMapEmbed from './GoogleMapEmbed';
import OsmMap from './OsmMap';
import MapModal from './MapModal';
import { useMapData, useOpenFeature } from './useMapData';
import { useNetwork } from '../../utils/NetworkContext';
import { COLORS, FONTS, RADII, SHADOWS } from '../../assets/styles/styles';

// The map on article / event pages and the massif card: a tall map
// (≈ square on phones instead of the old 260 px strip) with the website's
// Google Map / OpenStreetMap switch, a full-screen button and "Open in
// Google Maps". `html` = the API's map field; `summits` (massif) add pins
// to the OpenStreetMap view; `self` = { title, image, urlTitle } puts the
// page's own card on its pin.
// `serverFeatures` / `center`: the record's API map_features / [lat, lng] (preferred, see useMapData).
export default function MapPanel({ html, summits, self, serverFeatures, center, title, height, style }) {
  const { t } = useTranslation();
  const { isOffline } = useNetwork();
  const { width, height: screenH } = useWindowDimensions();
  const data = useMapData({ html, summits, self, serverFeatures, center });
  const openFeature = useOpenFeature();
  const [kind, setKind] = useState(null);
  const [full, setFull] = useState(false);
  const [locateOnOpen, setLocateOnOpen] = useState(false);

  if (!data.google && !data.features.length) return null;

  const both = !!data.google && data.mayHaveOsm;
  // Offline the Google tab can't load: open on OpenStreetMap (pins are cached).
  const shown = !data.google ? 'osm' : (!data.mayHaveOsm ? 'google' : (kind || (isOffline ? 'osm' : 'google')));
  const h = height || Math.round(Math.min(screenH * 0.55, Math.max(300, width * 0.95)));

  return (
    <View style={style}>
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
      <View style={[styles.box, { height: h }]}>
        {shown === 'google'
          ? <GoogleMapEmbed src={data.google} html={html} style={styles.fill} onUseOsm={data.mayHaveOsm ? () => setKind('osm') : undefined} />
          : (data.features.length
            ? (
              // Inline the page's scroll fights the map's pinch / drag on
              // Android, so here it's a still preview: a tap opens the full-
              // screen map, where every gesture goes to the map.
              <>
                <OsmMap features={data.features} onOpen={openFeature} style={styles.fill} interactive={false} />
                <TouchableOpacity style={styles.explore} activeOpacity={0.9} onPress={() => setFull(true)}>
                  <View style={styles.explorePill}>
                    <FontAwesomeIcon icon={faHandPointer} size={13} color={COLORS.ink} />
                    <Text style={styles.exploreText}>{t('map.tap_to_explore')}</Text>
                  </View>
                </TouchableOpacity>
                {/* My location from the preview: open full screen and find you there. */}
                <TouchableOpacity
                  style={styles.previewLocate}
                  activeOpacity={0.85}
                  onPress={() => { setKind('osm'); setLocateOnOpen(true); setFull(true); }}
                  accessibilityLabel={t('map.my_location')}
                >
                  <FontAwesomeIcon icon={faLocationCrosshairs} size={17} color={COLORS.primaryDark} />
                </TouchableOpacity>
              </>
            )
            : <View style={[styles.fill, styles.center]}><ActivityIndicator color={COLORS.primary} /></View>)}
        <TouchableOpacity
          style={styles.expand}
          activeOpacity={0.85}
          onPress={() => setFull(true)}
          hitSlop={8}
          accessibilityLabel={t('map.full_screen')}
        >
          <FontAwesomeIcon icon={faExpand} size={15} color={COLORS.ink} />
        </TouchableOpacity>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity style={styles.action} activeOpacity={0.8} onPress={() => setFull(true)}>
          <FontAwesomeIcon icon={faExpand} size={12} color={COLORS.primaryDark} />
          <Text style={styles.actionText}>{t('map.full_screen')}</Text>
        </TouchableOpacity>
        {!!data.openUrl && (
          <TouchableOpacity style={styles.action} activeOpacity={0.8} onPress={() => Linking.openURL(data.openUrl).catch(() => {})}>
            <FontAwesomeIcon icon={faArrowUpRightFromSquare} size={12} color={COLORS.primaryDark} />
            <Text style={styles.actionText}>{t('map.open_google')}</Text>
          </TouchableOpacity>
        )}
      </View>
      <MapModal
        visible={full}
        onClose={() => { setFull(false); setLocateOnOpen(false); }}
        title={title}
        html={html}
        summits={summits}
        self={self}
        serverFeatures={serverFeatures}
        center={center}
        initialKind={locateOnOpen ? 'osm' : shown}
        autoLocate={locateOnOpen}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { marginBottom: 10 },
  box: {
    borderRadius: RADII.md, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.line,
    backgroundColor: COLORS.chalk2,
  },
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  previewLocate: {
    position: 'absolute', left: 10, bottom: 10, width: 40, height: 40, borderRadius: 20,
    backgroundColor: COLORS.surface, alignItems: 'center', justifyContent: 'center', ...SHADOWS.sm,
  },
  explore: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 18 },
  explorePill: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.hold, borderRadius: RADII.pill, paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 3, borderBottomColor: 'rgba(0,0,0,0.14)', ...SHADOWS.sm,
  },
  exploreText: { fontFamily: FONTS.bodyHeavy, fontSize: 13.5, color: COLORS.ink },
  expand: {
    position: 'absolute', right: 10, bottom: 10, width: 40, height: 40, borderRadius: 20,
    backgroundColor: COLORS.hold, alignItems: 'center', justifyContent: 'center', ...SHADOWS.sm,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  action: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.primarySoft, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 8,
  },
  actionText: { fontFamily: FONTS.bodyBold, fontSize: 13, color: COLORS.primaryDark },
});
