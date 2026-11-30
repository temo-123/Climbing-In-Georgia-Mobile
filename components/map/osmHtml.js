// The OpenStreetMap page (Leaflet in a WebView) — see OsmMap.jsx. Pure:
// (features, t, options) → HTML, so it can also be rendered and checked in a
// browser.
import {
  faLocationCrosshairs, faUpDownLeftRight, faArrowRight, faLocationArrow,
  faMagnifyingGlass, faFlagCheckered, faSpinner,
} from '@fortawesome/free-solid-svg-icons';
import { COLORS } from '../../assets/styles/styles';
import { LEAFLET_JS, LEAFLET_CSS } from './leafletAssets';
import { featureCategory, featureColor, categoryGlyphs, MAP_CATEGORIES } from '../../utils/mapCategories';

const GLYPHS = categoryGlyphs();

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Font Awesome icon → { w, h, d } for an inline <svg>
function faSvg(icon) {
  const [w, h, , , d] = icon.icon;
  return { w, h, d: Array.isArray(d) ? d.join(' ') : d };
}
const ICONS = {
  locate: faSvg(faLocationCrosshairs),
  fit: faSvg(faUpDownLeftRight),
  arrow: faSvg(faArrowRight),
  dir: faSvg(faLocationArrow),
  search: faSvg(faMagnifyingGlass),
  flag: faSvg(faFlagCheckered),
  spin: faSvg(faSpinner),
};

export function buildOsmHtml({ features, t, isOffline = false, interactive = true, fitMaxZoom = 15 }) {

  const cat = (k) => esc(t(`site.global.map.categories.${k}`));
  const data = (features || []).map((f, i) => {
    const g = f.kind === 'point' ? featureCategory(f) : null;
    const title = f.summit ? f.summit.title : (f.cardTitle || f.title);
    // badge on the card photo (MapFeaturesLayer.badge / MapSummitCard)
    let badge = '';
    if (f.summit) badge = f.summit.height ? `▲ ${esc(t('site.global.map.height', { h: f.summit.height }))}` : '';
    else if (f.link) badge = cat(f.link.category);
    else if (f.category) badge = f.category === 'event' ? esc(t('site.global.map.types.other')) : cat(f.category);
    else if (f.type) badge = esc(t(`site.global.map.types.${f.type}`, { defaultValue: '' }));
    // subtitle: a summit's massif, or the pin's own name when the card title says something else
    let sub = '';
    if (f.summit) sub = f.summit.mount || '';
    else if (f.cardTitle && f.title && f.title.trim().toLowerCase() !== f.cardTitle.trim().toLowerCase()) sub = f.title;
    return {
      i,
      k: f.kind,
      c: f.coords,
      t: esc(title),
      sub: esc(sub),
      b: badge,
      img: (f.image || f.photo) ? esc(f.image || f.photo) : '',
      n: esc(f.note),
      col: f.kind === 'point' ? null : featureColor(f),
      dash: f.type === 'approach',
      g,
      big: !!(f.link || f.summit || f.image || f.photo || f.category),
      o: !!(f.link || f.summit),
      sm: !!f.summit,
    };
  });
  const L10N = {
    open: esc(t('site.global.map.open')),
    summitOpen: esc(t('site.global.map.summit_open')),
    ascent: esc(t('site.global.map.summit_ascent')),
    dir: esc(t('site.global.map.directions')),
    map: esc(t('site.global.map.layers.osm')),
    topo: esc(t('site.global.map.layers.topo')),
    sat: esc(t('site.global.map.layers.satellite')),
    fit: esc(t('site.global.map.show_all')),
    locate: esc(t('site.global.map.locate')),
    search: esc(t('site.global.map.search_placeholder')),
    none: esc(t('site.global.map.no_results')),
    dist: esc(t('map.distance_from_you', { d: '{d}' })),
  };
  const signLabels = Object.fromEntries(MAP_CATEGORIES.map((c) => [c.key, esc(t(`site.global.map.signs.${c.key}`))]));
  const signOrder = MAP_CATEGORIES.map((c) => c.key);
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>${LEAFLET_CSS}</style>
<style>
html,body,#m{margin:0;height:100%;background:#eef1f0;font-family:-apple-system,Roboto,'Segoe UI',sans-serif}
#m{touch-action:none}
#m.off{background-color:#f3f1ec;background-image:linear-gradient(rgba(21,33,43,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(21,33,43,.06) 1px,transparent 1px);background-size:32px 32px}
.leaflet-touch .leaflet-control-zoom a{width:34px;height:34px;line-height:34px;font-size:18px}
.leaflet-touch .leaflet-control-layers-toggle{width:36px;height:36px}
/* teardrop pins (mapPins.css) */
.cg-pin{background:none;border:0}
.cg-pin__in{position:relative;display:block;width:100%;height:100%}
.cg-pin__shape{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}
.cg-pin__shape path{stroke:#fff;stroke-width:2}
.cg-pin__g{position:absolute;left:50%;top:37.5%;width:58%;aspect-ratio:1;transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;color:#fff;line-height:1;pointer-events:none}
.cg-pin__g svg{width:100%;height:100%}
.cg-pin__g b{font-weight:800;font-size:15px}.cg-pin--big .cg-pin__g b{font-size:17px}
/* tool buttons under the zoom (MapFrameComponent) */
.tools{position:absolute;left:10px;top:92px;z-index:800;display:flex;flex-direction:column;border-radius:6px;box-shadow:0 1px 5px rgba(0,0,0,.3);overflow:hidden}
.tools button{width:34px;height:34px;border:0;border-bottom:1px solid #ddd;background:#fff;color:${COLORS.ink};display:flex;align-items:center;justify-content:center;padding:0}
.tools button:last-child{border-bottom:0}
.tools button svg{width:15px;height:15px}
.tools button.on{background:${COLORS.primary};color:#fff}
.tools button.busy svg{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
/* search (MapSearchComponent) */
.srch{position:absolute;top:10px;left:56px;right:56px;z-index:800;display:flex;justify-content:center}
.srch .box{position:relative;width:min(340px,100%)}
.srch svg.ic{position:absolute;left:12px;top:11px;width:13px;height:13px;color:${COLORS.muted};pointer-events:none}
.srch input{width:100%;box-sizing:border-box;height:36px;padding:0 12px 0 32px;border:0;border-radius:2rem;background:rgba(255,255,255,.97);box-shadow:0 1px 5px rgba(0,0,0,.3);font-size:14px;color:${COLORS.ink};-webkit-appearance:none;outline:none}
.srch input:focus{box-shadow:0 0 0 2px ${COLORS.primary},0 1px 5px rgba(0,0,0,.3)}
.srch ul{position:absolute;left:0;right:0;top:42px;margin:0;padding:4px;list-style:none;max-height:240px;overflow:auto;border-radius:12px;background:#fff;box-shadow:0 10px 28px -8px rgba(21,33,43,.45)}
.srch li{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:8px}
.srch li:active{background:${COLORS.primarySoft}}
.srch li i{width:10px;height:10px;border-radius:50%;flex-shrink:0;border:2px solid #fff;box-shadow:0 0 0 1px ${COLORS.line}}
.srch li span{display:flex;flex-direction:column;min-width:0}
.srch li strong{font-size:13.5px;color:${COLORS.ink};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.srch li small{font-size:11.5px;color:${COLORS.muted}}
.srch li.empty{color:${COLORS.muted};font-size:13px}
/* legend (ClimbingMapComponent) */
.lg{background:rgba(255,255,255,.95);border-radius:8px;box-shadow:0 1px 5px rgba(0,0,0,.3);padding:6px 10px;font-size:12px;color:${COLORS.ink};max-height:40vh;overflow:auto;margin-bottom:6px!important}
.lg div{display:flex;align-items:center;gap:6px;line-height:1.75;white-space:nowrap}
.lg div.off{opacity:.35}
.lg i{width:18px;height:18px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;flex:none;color:#fff;font-style:normal}
.lg i svg{width:11px;height:11px}.lg i b{font-weight:800;font-size:10px}
/* popup card (MapPopupCardComponent) */
.leaflet-popup-content-wrapper{padding:0;border-radius:12px;overflow:hidden;box-shadow:0 12px 30px -8px rgba(21,33,43,.45)}
.leaflet-popup-content{margin:0;width:250px!important}
.leaflet-popup-close-button{z-index:2;color:#fff!important;text-shadow:0 1px 4px rgba(0,0,0,.7);font-size:22px!important;width:28px!important;height:28px!important}
.mp-img{position:relative;display:block;aspect-ratio:16/9;background:${COLORS.chalk};overflow:hidden}
.mp-img img{width:100%;height:100%;object-fit:cover;display:block}
.mp-ph{display:flex;align-items:center;justify-content:center;width:100%;height:100%;color:rgba(255,255,255,.9)}
.mp-ph svg{width:46px;height:46px}.mp-ph b{font-size:44px;font-weight:800;color:#fff}
.mp-badge{position:absolute;left:8px;top:8px;display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:2rem;background:rgba(255,255,255,.94);color:${COLORS.ink};font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,.18)}
.mp-badge i{width:8px;height:8px;border-radius:50%}
.mp-body{display:flex;flex-direction:column;gap:3px;padding:10px 12px 12px}
.mp-title{font-size:16px;line-height:1.25;font-weight:800;color:${COLORS.ink}}
.mp-sub{font-size:12.5px;color:${COLORS.stone}}
.mp-note{margin:2px 0 0;font-size:12.5px;color:${COLORS.stone};white-space:pre-line;max-height:5.4em;overflow:auto}
.mp-dist{margin-top:4px;color:${COLORS.primaryDark};font-weight:800;font-size:12px}
.mp-dist:before{content:'';display:inline-block;width:8px;height:8px;border-radius:50%;background:${COLORS.primary};margin-right:6px;box-shadow:0 0 0 2px rgba(31,147,176,.3)}
.mp-act{display:flex;gap:6px;margin-top:8px}
.mp-open{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 12px;border-radius:2rem;background:${COLORS.primary};color:#fff!important;font-size:13px;font-weight:800;text-decoration:none}
.mp-dir{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:36px;padding:8px 11px;border-radius:2rem;border:1px solid ${COLORS.line};color:${COLORS.ink}!important;font-size:13px;font-weight:700;text-decoration:none}
.mp-dir.wide{flex:1}
.mp-open svg,.mp-dir svg{width:12px;height:12px}
.mp-asc{display:inline-flex;align-items:center;justify-content:center;gap:6px;margin-top:6px;padding:6px 12px;border-radius:2rem;background:${COLORS.chalk};color:${COLORS.ink}!important;font-size:12.5px;font-weight:700;text-decoration:none}
.mp-asc svg{width:12px;height:12px}
.me{background:${COLORS.primary};border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 2px rgba(31,147,176,.35),0 1px 4px rgba(0,0,0,.35)}
</style>
</head><body><div id="m"></div>
<script>${LEAFLET_JS}</script>
<script>
if(${isOffline ? 'true' : 'false'})document.getElementById('m').className='off';
var F=${JSON.stringify(data)};
var T=${JSON.stringify(L10N)};
var G=${JSON.stringify(GLYPHS)};
var IC=${JSON.stringify(ICONS)};
var SL=${JSON.stringify(signLabels)};
var SO=${JSON.stringify(signOrder)};
var I=${interactive ? 'true' : 'false'};
function post(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o));}
function ico(k){var c=IC[k];return '<svg viewBox="0 0 '+c.w+' '+c.h+'"><path fill="currentColor" d="'+c.d+'"/></svg>';}
// a sign's glyph (mapLinks.sign_html)
function glyph(key){
  var s=G[key]||G.other;
  if(s.svg)return '<svg viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="'+s.svg+'"/></svg>';
  if(s.fa)return '<svg viewBox="0 0 '+s.fa.w+' '+s.fa.h+'"><path fill="currentColor" d="'+s.fa.d+'"/></svg>';
  return '<b>'+s.text+'</b>';
}
// teardrop pin (mapPins.pin_icon)
var SHAPE='M15 1.5C7.5 1.5 1.5 7.4 1.5 14.8 1.5 24.6 15 38.5 15 38.5S28.5 24.6 28.5 14.8C28.5 7.4 22.5 1.5 15 1.5Z';
var PINS={};
function pinIcon(key,big){
  var k=(G[key]?key:'other')+(big?'+':'');
  if(!PINS[k]){
  var w=big?34:28,h=big?45:37,c=(G[key]||G.other).c;
  PINS[k]=L.divIcon({className:'cg-pin'+(big?' cg-pin--big':''),
    html:'<span class="cg-pin__in"><svg class="cg-pin__shape" viewBox="0 0 30 40"><path fill="'+c+'" d="'+SHAPE+'"/></svg><span class="cg-pin__g">'+glyph(key)+'</span></span>',
    iconSize:[w,h],iconAnchor:[w/2,h],popupAnchor:[0,-h+4]});
  }
  return PINS[k];
}
var map=L.map('m',{zoomControl:I,dragging:I,touchZoom:I,doubleClickZoom:I,scrollWheelZoom:false,boxZoom:false,keyboard:false,maxZoom:19,zoomSnap:0.5,bounceAtZoomLimits:false});
var base={};
// maxNativeZoom: past a layer's last real zoom, Leaflet enlarges that level's tiles instead of showing nothing.
base[T.map]=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,maxNativeZoom:19,attribution:'&copy; OpenStreetMap'});
base[T.topo]=L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxZoom:19,maxNativeZoom:17,attribution:'&copy; OpenStreetMap, OpenTopoMap'});
base[T.sat]=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,maxNativeZoom:18,attribution:'&copy; Esri'});
base[T.map].addTo(map);
if(I){L.control.layers(base,null,{position:'topright'}).addTo(map);L.control.scale({imperial:false,position:'bottomright'}).addTo(map);}
var all=[],groups={},counts={},markers={};
// popup card (MapPopupCard / MapSummitCard)
function card(f){
  var c=(G[f.g]||G.other).c;
  var h='<div class="mp-img">'+(f.img?'<img src="'+f.img+'" alt="" onerror="imgFail(this)">':'')
  +'<span class="mp-ph" style="background:'+c+(f.img?';display:none':'')+'">'+glyph(f.g)+'</span>'
  +(f.b?'<span class="mp-badge"><i style="background:'+c+'"></i>'+f.b+'</span>':'')+'</div>';
  h+='<div class="mp-body">'+(f.t?'<span class="mp-title">'+f.t+'</span>':'')+(f.sub?'<span class="mp-sub">'+f.sub+'</span>':'')
  +(f.n?'<p class="mp-note">'+f.n+'</p>':'')+'<div class="mp-dist" data-i="'+f.i+'" style="display:none"></div><div class="mp-act">';
  if(f.o)h+='<a class="mp-open" href="#" onclick="post({a:\\'open\\',i:'+f.i+'});return false;">'+(f.sm?T.summitOpen:T.open)+' '+ico('arrow')+'</a>';
  h+='<a class="mp-dir'+(f.o?'':' wide')+'" href="#" onclick="post({a:\\'dir\\',i:'+f.i+'});return false;">'+ico('dir')+(f.o?'':' '+T.dir)+'</a></div>';
  if(f.sm)h+='<a class="mp-asc" href="#" onclick="post({a:\\'ascent\\',i:'+f.i+'});return false;">'+ico('flag')+' '+T.ascent+'</a>';
  return h+'</div>';
}
function imgFail(el){var p=el.nextElementSibling;el.parentNode.removeChild(el);if(p)p.style.display='flex';}
F.forEach(function(f){
  var layer;
  if(f.k==='point'){
  layer=L.marker(f.c[0],{icon:pinIcon(f.g,f.big),keyboard:false,interactive:I,zIndexOffset:f.big?500:0});
  if(!groups[f.g]){groups[f.g]=L.layerGroup().addTo(map);counts[f.g]=0;}
  groups[f.g].addLayer(layer);counts[f.g]++;markers[f.i]=layer;
  if(I)layer.bindPopup(card(f),{maxWidth:260,minWidth:250,autoPanPaddingTopLeft:L.point(60,60),autoPanPaddingBottomRight:L.point(20,30)});
  }else if(f.k==='line'){
  layer=L.polyline(f.c,{color:f.col,weight:4,opacity:.85,dashArray:f.dash?'8 6':null,interactive:false}).addTo(map);
  }else{
  layer=L.polygon(f.c,{color:f.col,weight:2,fillColor:f.col,fillOpacity:.15,interactive:false}).addTo(map);
  }
  f.c.forEach(function(p){all.push(p);});
});
function fit(){
  if(!all.length){map.setView([42.2,43.6],7);return;}
  if(all.length===1){map.setView(all[0],14);return;}
  map.fitBounds(all,{padding:[36,36],maxZoom:${Number(fitMaxZoom) || 15}});
}
fit();
// My location (coordinates injected from React Native)
var meDot=null,meRing=null,meAt=null;
function showMe(lat,lng,acc,center){
  var p=[lat,lng];meAt=L.latLng(p);
  if(!meDot){
  meRing=L.circle(p,{radius:Math.min(acc||50,2000),color:'#1a73e8',weight:1,fillOpacity:.12,interactive:false}).addTo(map);
  meDot=L.circleMarker(p,{radius:7,color:'#fff',weight:3,fillColor:'#1a73e8',fillOpacity:1,interactive:false}).addTo(map);
  }else{meDot.setLatLng(p);meRing.setLatLng(p).setRadius(Math.min(acc||50,2000));}
  if(center)map.flyTo(p,Math.max(map.getZoom(),13),{duration:.8});
  var open=document.querySelector('.leaflet-popup .mp-dist');if(open)fillDist(open);
}
function centerMe(){if(meAt)map.flyTo(meAt,Math.max(map.getZoom(),13),{duration:.8});}
function fmtDist(m){return m<1000?Math.round(m/10)*10+' m':(m<100000?(m/1000).toFixed(1):Math.round(m/1000))+' km';}
function fillDist(el){
  var f=F[+el.getAttribute('data-i')];
  if(!meAt||!f){el.style.display='none';return;}
  el.textContent=T.dist.replace('{d}',fmtDist(meAt.distanceTo(L.latLng(f.c[0]))));el.style.display='block';
}
map.on('popupopen',function(e){var el=e.popup.getElement().querySelector('.mp-dist');if(el)fillDist(el);});
var locBtn=null;
function locState(s){if(!locBtn)return;locBtn.className=s==='on'?'on':(s==='busy'?'busy':'');locBtn.innerHTML=s==='busy'?ico('spin'):ico('locate');}
if(I){
  // tool buttons under the zoom: My location, Show all
  var tools=document.createElement('div');tools.className='tools';
  locBtn=document.createElement('button');locBtn.innerHTML=ico('locate');locBtn.setAttribute('aria-label',T.locate);
  locBtn.onclick=function(e){e.stopPropagation();post({a:'locate'});};tools.appendChild(locBtn);
  if(all.length>1){var fb=document.createElement('button');fb.innerHTML=ico('fit');fb.setAttribute('aria-label',T.fit);fb.onclick=function(e){e.stopPropagation();fit();};tools.appendChild(fb);}
  document.getElementById('m').appendChild(tools);L.DomEvent.disableClickPropagation(tools);
  // legend: the signs on this map; tap a row to hide / show those pins
  var cats=SO.filter(function(k){return counts[k];});
  if(cats.length>1){
  var LG=L.Control.extend({options:{position:'bottomleft'},onAdd:function(){
    var d=L.DomUtil.create('div','lg');
    function draw(){d.innerHTML=cats.map(function(k){return '<div data-k="'+k+'" class="'+(map.hasLayer(groups[k])?'':'off')+'"><i style="background:'+G[k].c+'">'+glyph(k)+'</i>'+SL[k]+'</div>';}).join('');}
    L.DomEvent.disableClickPropagation(d);L.DomEvent.disableScrollPropagation(d);
    L.DomEvent.on(d,'click',function(e){var el=e.target.closest?e.target.closest('[data-k]'):null;if(!el)return;var k=el.getAttribute('data-k');if(map.hasLayer(groups[k]))map.removeLayer(groups[k]);else map.addLayer(groups[k]);draw();});
    draw();return d;
  }});
  map.addControl(new LG());
  }
  // Find a spot: ≥ 6 named pins
  var named=F.filter(function(f){return f.k==='point'&&f.t;});
  if(named.length>=6){
  var sb=document.createElement('div');sb.className='srch';
  sb.innerHTML='<div class="box">'+ico('search').replace('<svg','<svg class="ic"')+'<input type="search" placeholder="'+T.search+'" autocomplete="off"><ul style="display:none"></ul></div>';
  document.getElementById('m').appendChild(sb);L.DomEvent.disableClickPropagation(sb);L.DomEvent.disableScrollPropagation(sb);
  var inp=sb.querySelector('input'),ul=sb.querySelector('ul');
  var norm=function(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'');};
  var tmp=document.createElement('div');var plain=function(h){tmp.innerHTML=h;return tmp.textContent;};
  inp.oninput=function(){
    var q=norm(inp.value.trim());if(!q){ul.style.display='none';return;}
    var r=named.filter(function(f){return norm(plain(f.t)).indexOf(q)>=0||norm(plain(f.b)).indexOf(q)>=0;}).slice(0,8);
    ul.innerHTML=r.length?r.map(function(f){return '<li data-i="'+f.i+'"><i style="background:'+(G[f.g]||G.other).c+'"></i><span><strong>'+f.t+'</strong>'+(f.b?'<small>'+f.b+'</small>':'')+'</span></li>';}).join(''):'<li class="empty">'+T.none+'</li>';
    ul.style.display='block';
  };
  ul.onclick=function(e){
    var li=e.target.closest?e.target.closest('li[data-i]'):null;if(!li)return;
    var m=markers[+li.getAttribute('data-i')];inp.value='';ul.style.display='none';inp.blur();
    if(m){var g=F[+li.getAttribute('data-i')].g;if(!map.hasLayer(groups[g]))map.addLayer(groups[g]);map.setView(m.getLatLng(),Math.max(map.getZoom(),14));setTimeout(function(){m.openPopup();},250);}
  };
  map.on('click',function(){ul.style.display='none';inp.blur();});
  }
}
</script></body></html>`;
}
