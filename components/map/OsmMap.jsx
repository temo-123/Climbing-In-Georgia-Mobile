import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Linking, Platform, TouchableOpacity } from 'react-native';
import WebView from 'react-native-webview';
import * as Location from 'expo-location';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faWifi } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';
import { useNetwork } from '../../utils/NetworkContext';
import { COLORS, FONTS } from '../../assets/styles/styles';
import { buildOsmHtml } from './osmHtml';

// The OpenStreetMap — built to look and work like the website's maps
// (web repo: resources/js/components/global_components/maps/*):
// - teardrop pins with the site's sign glyphs (mapPins.js / mapLinks.SIGNS,
//   utils/mapCategories.js); pins with a card (article / summit / photo) are
//   bigger; lines in their colour (approaches dashed), areas tinted
// - pin popup = the site's card (MapPopupCardComponent): 16:9 photo (or the
//   sign colour with its glyph) with a category badge, title, subtitle, note,
//   "Open →" + Directions; summits (MapSummitCardComponent): height badge,
//   "Summit page", Directions, "Log ascent"
// - controls (MapFrameComponent): zoom, then a button group with My location
//   and Show all; layers (Map / Topo / Satellite) top right; "Find a spot…"
//   search (MapSearchComponent) when the map has ≥ 6 named pins; the legend of
//   the signs on this map bottom left (tap a row to hide / show those pins)
// Leaflet is bundled (leafletAssets.js), so all of this works offline too;
// map tiles only for areas already viewed (tile policies forbid prefetching).
//
// Zooming: Android's WebView has its own pinch-zoom on by default
// (react-native-webview sets builtInZoomControls), which swallowed the pinch
// so Leaflet never zoomed — it's off (setBuiltInZoomControls /
// scalesPageToFit / user-scalable=no) and Leaflet handles every gesture.
//
// "My location" (expo-location, works offline): the first tap finds you and
// keeps following your position; later taps centre the map on you again;
// while on, each card shows how far that place is. `autoLocate` starts it as
// soon as the map has loaded. The position never leaves the phone.
//
// `interactive={false}` = a still preview (no controls / popups).
// `fitMaxZoom` = closest zoom when fitting all pins (the home map uses 13).
export default function OsmMap({ features, onOpen, style, interactive = true, autoLocate = false, fitMaxZoom = 15 }) {
  const { t } = useTranslation();
  const { isOffline } = useNetwork();
  const webRef = useRef(null);
  const watchRef = useRef(null);
  const lastPos = useRef(null);
  const autoDone = useRef(false);
  const locatingRef = useRef(false);
  const [locError, setLocError] = useState('');

  // Stop following when the map goes away.
  useEffect(() => () => { watchRef.current?.remove?.(); watchRef.current = null; }, []);

  const inject = (js) => webRef.current?.injectJavaScript(`${js};true;`);
  const show = (c, center) => {
    lastPos.current = c;
    inject(`showMe(${c.latitude},${c.longitude},${c.accuracy || 0},${center ? 'true' : 'false'})`);
  };

  async function locate() {
    if (locatingRef.current) return;
    if (watchRef.current) {
      // Already following: just bring the map back to you.
      inject('centerMe()');
      return;
    }
    setLocError('');
    locatingRef.current = true;
    inject("locState('busy')");
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setLocError(t('map.location_denied')); inject("locState('off')"); return; }
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last) show(last.coords, true);
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      show(pos.coords, !last);
      watchRef.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 5000 },
        (p) => show(p.coords, false),
      );
      inject("locState('on')");
    } catch {
      setLocError(t('map.location_failed'));
      inject("locState('off')");
    } finally {
      locatingRef.current = false;
    }
  }

  // After a (re)load of the page: start `autoLocate` once, and put the dot
  // back if we were already following (the page remounts when going offline).
  function onLoadEnd() {
    if (!interactive) return;
    if (lastPos.current) {
      show(lastPos.current, false);
      if (watchRef.current) inject("locState('on')");
    }
    if (autoLocate && !autoDone.current) {
      autoDone.current = true;
      locate();
    }
  }

  const html = useMemo(
    () => buildOsmHtml({ features, t, isOffline, interactive, fitMaxZoom }),
    [features, interactive, t, isOffline, fitMaxZoom],
  );

  function onMessage(e) {
    let msg;
    try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (msg?.a === 'locate') { locate(); return; }
    const f = features?.[msg?.i];
    if (!f) return;
    if (msg.a === 'open') onOpen?.(f);
    if (msg.a === 'ascent' && f.summit) onOpen?.({ ...f, ascent: true });
    if (msg.a === 'dir') {
      const [lat, lng] = f.coords[0];
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`).catch(() => {});
    }
  }

  return (
    <View style={[styles.wrap, style]} pointerEvents={interactive ? 'auto' : 'none'}>
      <WebView
        ref={webRef}
        onLoadEnd={onLoadEnd}
        // Remount on connectivity change so the cache mode applies.
        key={isOffline ? 'offline' : 'online'}
        // Leaflet does the zooming, not the WebView (see above).
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        scalesPageToFit={false}
        bounces={false}
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://climbing.ge/' }}
        cacheEnabled
        cacheMode={isOffline && Platform.OS === 'android' ? 'LOAD_CACHE_ELSE_NETWORK' : 'LOAD_DEFAULT'}
        onMessage={onMessage}
        javaScriptEnabled
        scrollEnabled={false}
        nestedScrollEnabled
        setSupportMultipleWindows={false}
        style={styles.web}
      />
      {!!locError && interactive && (
        <TouchableOpacity style={styles.locError} onPress={() => setLocError('')} activeOpacity={0.9}>
          <Text style={styles.locErrorText}>{locError}</Text>
        </TouchableOpacity>
      )}
      {isOffline && interactive && (
        <View style={styles.offlineNote} pointerEvents="none">
          <FontAwesomeIcon icon={faWifi} size={11} color={COLORS.ink2} />
          <Text style={styles.offlineNoteText}>{t('map.offline_note')}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: '#eef1f0' },
  web: { flex: 1, backgroundColor: '#eef1f0' },
  locError: {
    position: 'absolute', left: 12, right: 12, bottom: 40,
    backgroundColor: COLORS.ink, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8,
  },
  locErrorText: { fontFamily: FONTS.bodySemi, fontSize: 12.5, color: '#fff' },
  offlineNote: {
    position: 'absolute', top: 54, left: 56, right: 56,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
  },
  offlineNoteText: { flexShrink: 1, fontFamily: FONTS.bodySemi, fontSize: 11.5, color: COLORS.ink2, textAlign: 'center' },
});
