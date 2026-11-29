import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import WebView from 'react-native-webview';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faMapLocationDot, faWifi } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';
import { useNetwork } from '../../utils/NetworkContext';
import { mapSrc, isImageMap } from '../../utils/mapSources';
import { COLORS, FONTS } from '../../assets/styles/styles';

function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

// A pasted Google map embed, shown *inside an iframe* of a small local page
// (origin https://climbing.ge/, like on the website). The render-html iframe
// plugin loads the src as the WebView's top-level page instead, and Google
// refuses `maps/embed?pb=…` links there ("must be used in an iframe") —
// that was the map error on some article pages; My Maps links happened to
// work. Fills its parent; `style` sets the size.
// Offline it says Google Map needs the internet; `onUseOsm` adds a button
// to switch to the OpenStreetMap tab (which works offline).
export default function GoogleMapEmbed({ html, src: srcProp, style, onUseOsm }) {
  const { t } = useTranslation();
  const { isOffline } = useNetwork();
  const src = srcProp || mapSrc(html);
  const image = !srcProp && isImageMap(html);

  const page = useMemo(() => {
    if (!src) return null;
    const body = image
      ? `<img src="${escAttr(src)}" alt="">`
      : `<iframe src="${escAttr(src)}" allowfullscreen loading="eager" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:${COLORS.chalk2};overflow:hidden}
iframe,img{display:block;width:100%;height:100%;border:0}img{object-fit:contain}</style>
</head><body>${body}</body></html>`;
  }, [src, image]);

  if (!page) return null;

  if (isOffline) {
    return (
      <View style={[styles.offline, style]}>
        <View style={styles.offlineIcon}><FontAwesomeIcon icon={faWifi} size={20} color={COLORS.stone} /></View>
        <Text style={styles.offlineTitle}>{t('map.google_offline_title')}</Text>
        <Text style={styles.offlineText}>{t('map.google_offline')}</Text>
        {!!onUseOsm && (
          <TouchableOpacity style={styles.osmBtn} onPress={onUseOsm} activeOpacity={0.85}>
            <FontAwesomeIcon icon={faMapLocationDot} size={13} color="#fff" />
            <Text style={styles.osmBtnText}>{t('map.use_osm')}</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.wrap, style]}>
      <WebView
        originWhitelist={['*']}
        source={{ html: page, baseUrl: 'https://climbing.ge/' }}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        allowsFullscreenVideo
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: COLORS.chalk2 },
  web: { flex: 1, backgroundColor: COLORS.chalk2 },
  offline: {
    alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16,
    backgroundColor: COLORS.chalk2,
  },
  offlineIcon: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.surface,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  offlineTitle: { fontFamily: FONTS.displayBold, fontSize: 20, color: COLORS.ink, textAlign: 'center' },
  offlineText: { fontFamily: FONTS.bodyMedium, fontSize: 13, lineHeight: 19, color: COLORS.stone, textAlign: 'center', maxWidth: 280 },
  osmBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8,
    backgroundColor: COLORS.primary, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10,
  },
  osmBtnText: { fontFamily: FONTS.bodyBold, fontSize: 13.5, color: '#fff' },
});
