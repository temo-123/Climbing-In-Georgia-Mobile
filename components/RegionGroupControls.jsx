import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import FilterChips from './FilterChips';
import Segmented from './ui/Segmented';
import RegionHeader from './guide/RegionHeader';

// Region chips + "By region / Flat" switch — identical on the outdoor, ice,
// indoor and mountaineering lists (see utils/regionSections.js). The switch
// shows only while All is selected and nothing is searched. `groupLabel`
// replaces "By region" (the mountaineering list groups by mountain).
export default function RegionGroupControls({ options, region, onRegion, flat, onFlat, searching, groupLabel }) {
  const { t } = useTranslation();
  if (options.length <= 2) return null;
  return (
    <View>
      <View style={styles.gap}>
        <FilterChips options={options} selected={region} onSelect={onRegion} />
      </View>
      {region == null && !searching && (
        <Segmented
          style={styles.gap}
          options={[{ key: false, label: groupLabel || t('site.guide.group.by_region') }, { key: true, label: t('site.guide.group.flat') }]}
          value={flat}
          onChange={onFlat}
        />
      )}
    </View>
  );
}

// Section header used by all the lists. `infoOf(id)` → { text, map, mountId }
// adds the website's region header: Show Map button + short description.
export function RegionSectionHeader({ section, infoOf }) {
  if (!section.title) return null;
  return <RegionHeader title={section.title} count={section.count} info={infoOf?.(section.id)} />;
}

const styles = StyleSheet.create({
  gap: { marginBottom: 12 },
});
