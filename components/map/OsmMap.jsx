import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import WebView from 'react-native-webview';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faMapLocationDot } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';
import { useNetwork } from '../../utils/NetworkContext';
import { COLORS, FONTS } from '../../assets/styles/styles';

// OpenStreetMap (Leaflet in a WebView — the app has no native map library)
// drawing features from utils/mapSources.js: pins, lines (approaches) and
// areas, zoomed to fit. Layer switch (Map / Topo / Satellite), a "show all"
// button, and pin popups with Directions plus Open (when the pin links to an
// article or summit → `onOpen(feature)`).
const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export default function OsmMap({ features, onOpen, style, interactive = true }) {
  const { t } = useTranslation();
  const { isOffline } = useNetwork();

  const html = useMemo(() => {
    const data = (features || []).map((f, i) => ({
      i,
      k: f.kind,
      c: f.coords,
      t: esc(f.title),
      n: esc(f.note).replace(/\n/g, '<br>'),
      col: f.color || COLORS.primary,
      o: !!(f.link || f.summit),
    }));
    const L10N = {
      open: esc(t('map.open')),
      dir: esc(t('map.directions')),
      map: esc(t('map.layer_map')),
      topo: esc(t('map.layer_topo')),
      sat: esc(t('map.layer_satellite')),
      fit: esc(t('map.show_all')),
    };
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="${LEAFLET}/leaflet.css">
<style>html,body,#m{margin:0;height:100%;background:#eef1f0}
.leaflet-popup-content{font:600 13px/1.4 sans-serif;margin:10px 12px;min-width:150px}
.leaflet-popup-content b{font-size:14px;color:${COLORS.ink}}
.leaflet-popup-content .n{color:${COLORS.stone};font-weight:500;margin-top:2px}
.leaflet-popup-content .a{display:flex;gap:8px;margin-top:8px}
.leaflet-popup-content .a a{flex:1;text-align:center;padding:6px 8px;border-radius:8px;text-decoration:none;font-weight:800;font-size:12px}
.leaflet-popup-content .a a.p{background:${COLORS.primary};color:#fff}
.leaflet-popup-content .a a.s{background:${COLORS.primarySoft};color:${COLORS.primaryDark}}
.fit{background:#fff;border-radius:4px;padding:6px 9px;font:800 12px sans-serif;color:${COLORS.ink};box-shadow:0 1px 5px rgba(0,0,0,.35);cursor:pointer}
.leaflet-control-layers-base label{font:600 13px sans-serif;padding:2px 0}</style>
</head><body><div id="m"></div>
<script src="${LEAFLET}/leaflet.js"></script>
<script>
var F=${JSON.stringify(data)};
var T=${JSON.stringify(L10N)};
function post(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o));}
var I=${interactive ? 'true' : 'false'};
var map=L.map('m',{zoomControl:I,dragging:I,touchZoom:I,doubleClickZoom:I,scrollWheelZoom:false,boxZoom:false,keyboard:false,tap:I});
var base={};
base[T.map]=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'});
base[T.topo]=L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'&copy; OpenStreetMap, SRTM | &copy; OpenTopoMap'});
base[T.sat]=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'&copy; Esri'});
base[T.map].addTo(map);
if(I){L.control.layers(base,null,{position:'topright'}).addTo(map);}
var all=[];
F.forEach(function(f){
  var layer;
  if(f.k==='point'){
    layer=L.circleMarker(f.c[0],{radius:9,color:'#fff',weight:2.5,fillColor:f.col,fillOpacity:1});
  }else if(f.k==='line'){
    layer=L.polyline(f.c,{color:f.col,weight:4,opacity:.9});
  }else{
    layer=L.polygon(f.c,{color:f.col,weight:2,fillOpacity:.18});
  }
  layer.addTo(map);
  f.c.forEach(function(p){all.push(p);});
  if(!I)return;
  var h=(f.t?'<b>'+f.t+'</b>':'')+(f.n?'<div class="n">'+f.n+'</div>':'');
  var a='';
  if(f.o)a+='<a class="p" href="#" onclick="post({a:\\'open\\',i:'+f.i+'});return false;">'+T.open+' ›</a>';
  if(f.k==='point')a+='<a class="s" href="#" onclick="post({a:\\'dir\\',i:'+f.i+'});return false;">'+T.dir+'</a>';
  if(a)h+='<div class="a">'+a+'</div>';
  if(h)layer.bindPopup(h);
});
function fit(){
  if(!all.length){map.setView([42.3154,43.3569],7);return;}
  if(all.length===1){map.setView(all[0],13);return;}
  map.fitBounds(all,{padding:[32,32],maxZoom:14});
}
fit();
if(I&&all.length>1){
  var C=L.Control.extend({options:{position:'bottomleft'},onAdd:function(){var d=L.DomUtil.create('div','fit');d.innerHTML=T.fit;L.DomEvent.on(d,'click',function(e){L.DomEvent.stop(e);fit();});return d;}});
  map.addControl(new C());
}
</script></body></html>`;
  }, [features, interactive, t]);

  if (isOffline) {
    return (
      <View style={[styles.offline, style]}>
        <FontAwesomeIcon icon={faMapLocationDot} size={22} color={COLORS.stone} />
        <Text style={styles.offlineText}>{t('embed.map_offline')}</Text>
      </View>
    );
  }

  function onMessage(e) {
    let msg;
    try { msg = JSON.parse(e.nativeEvent.data); } catch { return; }
    const f = features?.[msg?.i];
    if (!f) return;
    if (msg.a === 'open') onOpen?.(f);
    if (msg.a === 'dir') {
      const [lat, lng] = f.coords[0];
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`).catch(() => {});
    }
  }

  return (
    <View style={[styles.wrap, style]} pointerEvents={interactive ? 'auto' : 'none'}>
      <WebView
        originWhitelist={['*']}
        source={{ html, baseUrl: 'https://climbing.ge/' }}
        onMessage={onMessage}
        javaScriptEnabled
        scrollEnabled={false}
        nestedScrollEnabled
        setSupportMultipleWindows={false}
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: '#eef1f0' },
  web: { flex: 1, backgroundColor: '#eef1f0' },
  offline: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16, backgroundColor: COLORS.chalk2 },
  offlineText: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.stone, textAlign: 'center' },
});
