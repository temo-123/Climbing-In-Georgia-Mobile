import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faMapLocationDot, faArrowRight, faMap } from '@fortawesome/free-solid-svg-icons';
import MapModal from './MapModal';
import { SKETCHES } from '../ui/sketches';
import { useSiteMap } from '../../utils/useSiteData';
import { mapSrc } from '../../utils/mapSources';
import { COLORS, FONTS, RADII, SHADOWS } from '../../assets/styles/styles';

// Home page "Climbing map of Georgia": a friendly teal card that opens the
// website home page's own map full screen (site settings `global_data.map`:
// one Google My Map of all of Georgia, not the region maps).
// OpenStreetMap first, built from that My Map's pins; pins are matched to
// articles even without a link (matchTitles) and show the article card.
// Hidden while the site has no map.
export default function HomeMapCard({ style }) {
  const { t } = useTranslation();
  const { map, description, features, center } = useSiteMap();
  const [open, setOpen] = useState(false);

  if (!mapSrc(map) && !features?.length) return null;

  return (
    <>
      <TouchableOpacity style={[styles.card, style]} activeOpacity={0.88} onPress={() => setOpen(true)}>
        <View pointerEvents="none" style={styles.sketch}>
          <SvgXml xml={SKETCHES.map} width="100%" height="100%" />
        </View>
        <View style={styles.icon}>
          <FontAwesomeIcon icon={faMapLocationDot} size={20} color={COLORS.ink} />
        </View>
        <Text style={styles.title}>{t('map.home_title')}</Text>
        <Text style={styles.lead}>{description || t('map.home_lead')}</Text>
        <View style={styles.row}>
          <View style={styles.badges}>
            <View style={styles.badge}>
              <FontAwesomeIcon icon={faMapLocationDot} size={10} color="#fff" />
              <Text style={styles.badgeText}>OpenStreetMap</Text>
            </View>
            <View style={styles.badge}>
              <FontAwesomeIcon icon={faMap} size={10} color="#fff" />
              <Text style={styles.badgeText}>Google</Text>
            </View>
          </View>
          <View style={styles.cta}>
            <Text style={styles.ctaText}>{t('map.home_open')}</Text>
            <FontAwesomeIcon icon={faArrowRight} size={12} color={COLORS.ink} />
          </View>
        </View>
      </TouchableOpacity>
      <MapModal
        visible={open}
        onClose={() => setOpen(false)}
        title={t('map.home_title')}
        html={map}
        serverFeatures={features}
        center={center}
        dataSource="site"
        matchTitles
        initialKind="osm"
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.xl,
    padding: 20,
    marginBottom: 16,
    overflow: 'hidden',
    ...SHADOWS.md,
  },
  sketch: { position: 'absolute', right: -30, top: -8, width: 230, height: 138, opacity: 0.6 },
  icon: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.hold,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  title: { color: '#fff', fontFamily: FONTS.displayBold, fontSize: 28, lineHeight: 31, maxWidth: 260 },
  lead: {
    color: 'rgba(255,255,255,0.88)', fontFamily: FONTS.bodyMedium, fontSize: 14, lineHeight: 20,
    marginTop: 6, maxWidth: 290,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 16, flexWrap: 'wrap' },
  badges: { flexDirection: 'row', gap: 6, flexShrink: 1, flexWrap: 'wrap' },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: RADII.pill, paddingHorizontal: 9, paddingVertical: 5,
  },
  badgeText: { color: '#fff', fontFamily: FONTS.bodyBold, fontSize: 11.5 },
  cta: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.hold, borderRadius: RADII.pill, paddingVertical: 10, paddingHorizontal: 16,
    borderBottomWidth: 3, borderBottomColor: 'rgba(0,0,0,0.14)',
  },
  ctaText: { color: COLORS.ink, fontFamily: FONTS.bodyHeavy, fontSize: 13.5 },
});
