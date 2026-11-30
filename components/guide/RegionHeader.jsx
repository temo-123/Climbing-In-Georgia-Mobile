import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faChevronDown, faChevronUp, faQuoteLeft } from '@fortawesome/free-solid-svg-icons';
import MapButton from '../map/MapButton';
import { stripHtml } from '../../utils/text';
import { COLORS, FONTS, RADII } from '../../assets/styles/styles';

// The website's RegionListHeaderComponent: region / massif title on the
// left, "Show Map" on the right (full-screen Google + OpenStreetMap), and
// the short description underneath — here as a note card with a big hold-
// yellow quote mark, clamped to 3 lines with Read more / Show less.
// `info` = { text, map, mountId, features, center }; `count` = cards in the group
// (`features` / `center` = the region's / massif's API map data).
export default function RegionHeader({ title, count, info }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const text = stripHtml(info?.text);
  const hasMap = !!info?.map || !!info?.features?.length;

  if (!title) return null;
  if (!text && !hasMap) {
    return (
      <View style={styles.plain}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {count != null && <Text style={styles.count}>{count}</Text>}
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>{title}</Text>
          {count != null && <Text style={styles.count}>{count}</Text>}
        </View>
        {hasMap && <MapButton html={info.map} title={title} mountId={info.mountId} serverFeatures={info.features} center={info.center} regionId={info.regionId} />}
      </View>
      {!!text && (
        <View style={styles.note}>
          <FontAwesomeIcon icon={faQuoteLeft} size={18} color={COLORS.hold} style={styles.quote} />
          <Text
            style={styles.text}
            numberOfLines={open ? undefined : 3}
            onTextLayout={(e) => { if (!open && e.nativeEvent.lines.length >= 3) setLong(true); }}
          >
            {text}
          </Text>
          {/* onTextLayout reports the clamped lines, so ≥ 3 = maybe longer. */}
          {(long || open) && text.length > 120 && (
            <TouchableOpacity style={styles.more} onPress={() => setOpen((v) => !v)} hitSlop={8} activeOpacity={0.7}>
              <Text style={styles.moreText}>{open ? t('map.show_less') : t('map.read_more')}</Text>
              <FontAwesomeIcon icon={open ? faChevronUp : faChevronDown} size={10} color={COLORS.primary} />
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  plain: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginTop: 6, marginBottom: 10, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: COLORS.hold,
  },
  card: {
    marginTop: 10, marginBottom: 14, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12,
    backgroundColor: COLORS.surface,
    borderLeftWidth: 3, borderTopWidth: 2, borderColor: COLORS.primary,
    borderTopLeftRadius: RADII.lg, borderTopRightRadius: 4, borderBottomRightRadius: RADII.md, borderBottomLeftRadius: 4,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { flexShrink: 1, fontFamily: FONTS.displayBold, fontSize: 22, lineHeight: 26, color: COLORS.ink },
  count: {
    fontFamily: FONTS.bodyHeavy, fontSize: 12, color: COLORS.stone,
    backgroundColor: COLORS.chalk2, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden',
  },
  note: {
    marginTop: 10, paddingTop: 10, paddingRight: 4, paddingLeft: 30,
    borderTopWidth: 1, borderTopColor: COLORS.line, borderStyle: 'dashed',
  },
  quote: { position: 'absolute', left: 2, top: 11 },
  text: { fontFamily: FONTS.bodyMedium, fontSize: 14, lineHeight: 21, color: COLORS.ink2 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, alignSelf: 'flex-start' },
  moreText: { fontFamily: FONTS.bodyBold, fontSize: 13, color: COLORS.primary },
});
