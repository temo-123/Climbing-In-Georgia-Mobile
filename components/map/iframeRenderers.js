import React from 'react';
import { StyleSheet, View } from 'react-native';
import IframeRenderer, { iframeModel } from '@native-html/iframe-plugin';
import GoogleMapEmbed from './GoogleMapEmbed';
import { isGoogleMapUrl } from '../../utils/mapSources';
import { RADII } from '../../assets/styles/styles';

// react-native-render-html iframe renderer: Google map iframes inside
// article HTML render through GoogleMapEmbed (a real iframe — Google
// rejects `maps/embed?pb=` loaded as a top-level page); every other iframe
// (video, weather widgets…) keeps the plugin's renderer.
function SmartIframe(props) {
  const raw = props.tnode?.attributes?.src || '';
  const src = raw.startsWith('//') ? `https:${raw}` : raw;
  if (isGoogleMapUrl(src)) {
    return (
      <View style={styles.map}>
        <GoogleMapEmbed src={src} style={styles.fill} />
      </View>
    );
  }
  return <IframeRenderer {...props} />;
}

export const iframeRenderers = { iframe: SmartIframe };
export const iframeModels = { iframe: iframeModel };

const styles = StyleSheet.create({
  map: { height: 320, borderRadius: RADII.md, overflow: 'hidden', marginVertical: 8 },
  fill: { flex: 1 },
});
