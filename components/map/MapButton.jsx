import React, { useState } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faLocationDot } from '@fortawesome/free-solid-svg-icons';
import MapModal from './MapModal';
import { mapSrc } from '../../utils/mapSources';
import { COLORS, FONTS, RADII } from '../../assets/styles/styles';

// "Show Map" pill of the website's RegionMapModal / MountSummitsMapModal:
// opens the full-screen map (Google + OpenStreetMap), on the OpenStreetMap
// tab first. Hidden without a map.
// `regionId`: a region's map — the website's region map (its pins + every article there).
export default function MapButton({ html, title, mountId, serverFeatures, center, regionId, style }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // A Google map, or server pins to draw on OpenStreetMap.
  if (!mapSrc(html) && !(Array.isArray(serverFeatures) && serverFeatures.length) && regionId == null) return null;
  return (
    <>
      <TouchableOpacity style={[styles.btn, style]} activeOpacity={0.85} onPress={() => setOpen(true)}>
        <FontAwesomeIcon icon={faLocationDot} size={12} color="#fff" />
        <Text style={styles.text}>{t('site.guide.region.show_map')}</Text>
      </TouchableOpacity>
      <MapModal visible={open} onClose={() => setOpen(false)} title={title} html={html} mountId={mountId} serverFeatures={serverFeatures} center={center} dataSource={regionId != null ? { region: regionId } : undefined} initialKind="osm" />
    </>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.primary, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7,
  },
  text: { fontFamily: FONTS.bodyBold, fontSize: 12.5, color: '#fff' },
});
