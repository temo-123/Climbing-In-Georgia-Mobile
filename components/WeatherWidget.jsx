import React, { useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Linking, ActivityIndicator } from 'react-native';
import WebView from 'react-native-webview';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faCloudSun, faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
import EmbedBlock from './EmbedBlock';
import { useNetwork } from '../utils/NetworkContext';
import { COLORS, FONTS, RADII } from '../assets/styles/styles';

// Weather fields are pasted meteoblue "daily" widgets: an <iframe> sized
// for 270 × 315 px plus a "DO NOT REMOVE THIS LINK" attribution link. The
// widget stretches to any width but its height depends on the chosen rows
// and days, so a fixed box (the old 220 px) cropped it. Here the widget
// page fills the full width and reports its real content height, the
// WebView takes exactly that, and the attribution becomes a "Full
// forecast · meteoblue" link. Other weather HTML falls back to EmbedBlock.

function decode(s) {
  return String(s || '').replace(/&amp;/g, '&').trim();
}

export function parseMeteoblue(html) {
  const v = String(html || '');
  const src = v.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']*meteoblue\.com[^"']*)["']/i);
  if (!src) return null;
  let url = decode(src[1]);
  if (url.startsWith('//')) url = `https:${url}`;
  const link = v.match(/<a[^>]*href\s*=\s*["']([^"']*meteoblue\.com[^"']*)["']/i);
  const style = v.match(/<iframe[^>]*style\s*=\s*["'][^"']*height\s*:\s*(\d+)px/i);
  return {
    url,
    link: link ? decode(link[1]) : null,
    height: style ? Number(style[1]) : 315,
  };
}

// Posts the widget's content height (bottom of the lowest element, so a
// short widget can also shrink the view) on load and whenever it changes.
const MEASURE = `(function(){
  var last=0;
  function h(){
    var b=0,els=document.body?document.body.getElementsByTagName('*'):[];
    for(var i=0;i<els.length;i++){var r=els[i].getBoundingClientRect();if(r.height>0&&r.bottom>b)b=r.bottom;}
    b=Math.ceil(b+window.scrollY);
    if(b>40&&Math.abs(b-last)>2){last=b;window.ReactNativeWebView.postMessage(String(b));}
  }
  document.documentElement.style.overflow='hidden';
  h();setTimeout(h,300);setTimeout(h,1200);setTimeout(h,3000);
  if(window.ResizeObserver&&document.body){new ResizeObserver(h).observe(document.body);}
  window.addEventListener('load',h);
})();true;`;

export default function WeatherWidget({ html, padding = 64 }) {
  const { t } = useTranslation();
  const { isOffline } = useNetwork();
  const mb = useMemo(() => parseMeteoblue(html), [html]);
  const [height, setHeight] = useState(null);
  const [failed, setFailed] = useState(false);
  const loaded = useRef(false);

  if (!html) return null;
  if (!mb) return <EmbedBlock html={html} height={320} type="weather" padding={padding} />;

  const offline = isOffline || failed;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.headIcon}><FontAwesomeIcon icon={faCloudSun} size={14} color={COLORS.ink} /></View>
        <Text style={styles.headText}>{t('site.guide.weather_forecast')}</Text>
      </View>

      {offline ? (
        <View style={styles.offline}>
          <FontAwesomeIcon icon={faCloudSun} size={22} color={COLORS.stone} />
          <Text style={styles.offlineText}>{t('embed.weather_offline')}</Text>
        </View>
      ) : (
        <View style={{ height: height ?? mb.height }}>
          <WebView
            source={{ uri: mb.url }}
            injectedJavaScript={MEASURE}
            onMessage={(e) => {
              const h = Number(e.nativeEvent.data);
              if (Number.isFinite(h) && h > 40 && h < 1500) setHeight(h);
            }}
            onError={() => setFailed(true)}
            onHttpError={() => setFailed(true)}
            // Taps on the widget open meteoblue in the browser, not in this box.
            onLoadEnd={() => { loaded.current = true; }}
            onShouldStartLoadWithRequest={(req) => {
              // Until the widget has loaded, allow everything (redirects).
              if (!loaded.current || req.url === 'about:blank' || req.isTopFrame === false) return true;
              Linking.openURL(req.url).catch(() => {});
              return false;
            }}
            javaScriptEnabled
            scrollEnabled={false}
            nestedScrollEnabled={false}
            setSupportMultipleWindows={false}
            showsVerticalScrollIndicator={false}
            style={styles.web}
          />
          {height == null && (
            <View style={styles.loading} pointerEvents="none">
              <ActivityIndicator color={COLORS.primary} />
            </View>
          )}
        </View>
      )}

      {!!mb.link && (
        <TouchableOpacity style={styles.foot} activeOpacity={0.75} onPress={() => Linking.openURL(mb.link).catch(() => {})}>
          <Text style={styles.footText}>{t('weather.full_forecast')}</Text>
          <Text style={styles.footBrand}>· meteoblue</Text>
          <FontAwesomeIcon icon={faArrowUpRightFromSquare} size={11} color={COLORS.primary} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 10, borderRadius: RADII.md, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.surface,
  },
  head: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 12, paddingVertical: 9, backgroundColor: COLORS.primarySoft,
  },
  headIcon: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: COLORS.hold,
    alignItems: 'center', justifyContent: 'center',
  },
  headText: { fontFamily: FONTS.bodyBold, fontSize: 14, color: COLORS.primaryDark },
  web: { flex: 1, backgroundColor: COLORS.surface },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface },
  offline: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  offlineText: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.stone, textAlign: 'center' },
  foot: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.line,
  },
  footText: { fontFamily: FONTS.bodyBold, fontSize: 13, color: COLORS.primary },
  footBrand: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.stone },
});
