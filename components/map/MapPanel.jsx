import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, useWindowDimensions, ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faExpand, faArrowUpRightFromSquare, faMap, faMapLocationDot } from '@fortawesome/free-solid-svg-icons';
import Segmented from '../ui/Segmented';
import GoogleMapEmbed from './GoogleMapEmbed';
import OsmMap from './OsmMap';
import MapModal from './MapModal';
import { useMapData, useOpenFeature } from './useMapData';
import { COLORS, FONTS, RADII, SHADOWS } from '../../assets/styles/styles';

// The map on article / event pages and the massif card: a tall map
// (≈ square on phones instead of the old 260 px strip) with the website's
// Google Map / OpenStreetMap switch, a full-screen button and "Open in
// Google Maps". `html` = the API's map field; `summits` (massif) add pins
// to the OpenStreetMap view.
export default function MapPanel({ html, summits, title, height, style }) {
  const { t } = useTranslation();
  const { width, height: screenH } = useWindowDimensions();
  const data = useMapData({ html, summits });
  const openFeature = useOpenFeature();
  const [kind, setKind] = useState(null);
  const [full, setFull] = useState(false);

  if (!data.google && !data.features.length) return null;

  const both = !!data.google && data.mayHaveOsm;
  const shown = !data.google ? 'osm' : (!data.mayHaveOsm ? 'google' : (kind || 'google'));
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
          ? <GoogleMapEmbed src={data.google} html={html} style={styles.fill} />
          : (data.features.length
            ? <OsmMap features={data.features} onOpen={openFeature} style={styles.fill} />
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
        onClose={() => setFull(false)}
        title={title}
        html={html}
        summits={summits}
        initialKind={shown}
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
