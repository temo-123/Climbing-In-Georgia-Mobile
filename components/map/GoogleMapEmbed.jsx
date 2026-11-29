import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import WebView from 'react-native-webview';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faMapLocationDot } from '@fortawesome/free-solid-svg-icons';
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
export default function GoogleMapEmbed({ html, src: srcProp, style }) {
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
        <FontAwesomeIcon icon={faMapLocationDot} size={22} color={COLORS.stone} />
        <Text style={styles.offlineText}>{t('embed.map_offline')}</Text>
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
  offlineText: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.stone, textAlign: 'center' },
});
