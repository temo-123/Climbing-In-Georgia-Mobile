// Pin signs on the OpenStreetMap — the website's own set and rules, so a pin
// looks the same on the site and in the app. Source of truth:
// resources/js/services/guide/mapLinks.js (SIGNS, map_sign, TYPE_COLORS,
// CATEGORY_COLORS) and global_components/maps/mapPins.js in the web repo;
// labels: site.global.map.signs.* (synced by scripts/sync-web-i18n.js).
//
// Glyph: `svg` = a 24×24 path (evenodd: holes show the pin colour), `fa` =
// a Font Awesome icon (the site's fa-cutlery / fa-shopping-bag), `text` = a
// letter. Drawn as teardrop pins by components/map/OsmMap.jsx.
import { faUtensils, faBagShopping } from '@fortawesome/free-solid-svg-icons';
import { MAP_PIN_COLORS } from '../assets/styles/styles';

const GLYPHS = {
  // carabiner with an open gate
  crag: { svg: 'M9 2.5h6a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-9a5 5 0 0 1 5-5ZM9.5 5.5A2.5 2.5 0 0 0 7 8v8a2.5 2.5 0 0 0 2.5 2.5h5A2.5 2.5 0 0 0 17 16V8a2.5 2.5 0 0 0-2.5-2.5ZM17 8.6h3v4.6h-3Z' },
  // icicles
  ice: { svg: 'M3 3h18l-2.2 3.2-1.3 6.3-1.3-6-1.6 4.2-1.3 9.3-1.3-9.3-1.6 5.2-1.3-7.4-1.3 3.4L6.6 5.4 5 7.6Z' },
  // climbing wall with holds
  gym: { svg: 'M4 3h16v18H4ZM6.9 7.1a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0ZM13.1 10.5a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0ZM7.7 15.3a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0ZM14.3 18.1a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z' },
  // peaks with a snow line
  summit: { svg: 'M1.5 20.5 8.6 7l3.7 6.6L15.2 9l7.3 11.5ZM8.6 7l-2 3.7 1.3-.7.9 1 1.1-1 1.3.7Z' },
  parking: { text: 'P' },
  // bus front: windows + wheels as holes
  transport: { svg: 'M6 3h12a3 3 0 0 1 3 3v11h-1.6v2.5h-3V17H7.6v2.5h-3V17H3V6a3 3 0 0 1 3-3Zm-.6 3.4v5h13.2v-5ZM5.7 14.7a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0ZM15.7 14.7a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0Z' },
  // tent with a door
  camp: { svg: 'M12 3 1.5 21h21ZM12 11.5 8.4 21h7.2Z' },
  food: { fa: faUtensils },
  shop: { fa: faBagShopping },
  // drop
  water: { svg: 'M12 2.5C9 7 5.5 10.6 5.5 14.6a6.5 6.5 0 0 0 13 0C18.5 10.6 15 7 12 2.5Z' },
  other: { svg: 'M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0Z' },
};

// Legend order (= the site's SIGNS order).
export const MAP_CATEGORIES = Object.keys(GLYPHS).map((key) => ({ key, color: MAP_PIN_COLORS[key], ...GLYPHS[key] }));

// Line / area colours by feature type, when the feature has no colour (TYPE_COLORS).
export const TYPE_COLORS = {
  crag: '#1f93b0', sector: '#1f93b0', parking: '#0288d1', bus_stop: '#5e35b1',
  approach: '#ff6a3d', camp: '#2e7d32', water: '#039be5', hut: '#8d6e63',
  viewpoint: '#f9a825', danger: '#d32f2f', summit: '#15212b', shop: '#8e24aa', food: '#ef6c00',
  other: '#56646e',
};
// A line / area linked to an article takes the article's category colour (CATEGORY_COLORS).
const CATEGORY_COLORS = {
  outdoor: '#1f93b0', ice: '#4fb3e0', indoor: '#ff6a3d', mount_route: '#15212b',
  other: '#f2a900', spot_projects: '#f2a900', place: '#56646e',
};

const TYPE_SIGNS = {
  summit: 'summit', parking: 'parking', bus_stop: 'transport', camp: 'camp', hut: 'camp',
  food: 'food', shop: 'shop', water: 'water',
  viewpoint: 'other', danger: 'other', approach: 'other', other: 'other',
};
const LINK_SIGNS = { outdoor: 'crag', ice: 'ice', indoor: 'gym', mount_route: 'summit' };

// name rules, in order: for pins without a type, and to tell ice / gyms among crags
const ICE = /(^|[^a-z])ice([^a-z]|$)|icefall|dry.?tool|ყინულ/i;
const GYM = /(^|[^a-z])gym([^a-z]|$)|bouldering club|დარბაზ/i;
const NAME_SIGNS = [
  ['parking', /parking|პარკინგ|ავტოსადგომ/i],
  ['transport', /(^|[^a-z])bus([^a-z]|$)|cable ?car|cableway|station|ავტობუს|გაჩერებ|ბაგირ|სადგურ/i],
  ['ice', ICE],
  ['gym', GYM],
  ['crag', /sector|climbing|boulder|via ferrata|crag|ცოცვ|სექტორ/i],
  ['summit', /(^|[^a-z])(mount|mt)([^a-z]|$)|massif|masiv|peak|summit|მწვერვალ/i],
  ['camp', /camp|hut|guest ?house|hotel|hostel|ქოხ|ბანაკ|სასტუმრ/i],
  ['food', /(^|[^a-z])bar([^a-z]|$)|cafe|café|restaurant|კაფე|რესტორ/i],
  ['shop', /shop|store|market|მაღაზი/i],
  ['water', /water|source|spring|წყარო/i],
];

const SIGN_KEYS = new Set(Object.keys(GLYPHS));

// The sign key of a point feature — the site's map_sign(), plus the app's own
// cases first: a sign sent by the API, a summit record, and the page's own pin
// (`category`; an event → other).
export function featureCategory(f) {
  if (f?.sign && SIGN_KEYS.has(f.sign)) return f.sign;
  if (f?.summit) return 'summit';
  if (f?.category) return LINK_SIGNS[f.category] || 'other';
  const t = f?.type;
  const name = String(f?.title || f?.cardTitle || '');
  // transport stays transport even when it links a crag
  if (t === 'parking' || t === 'bus_stop') return TYPE_SIGNS[t];
  const byLink = f?.link && LINK_SIGNS[f.link.category];
  if (byLink) return byLink;
  if (t === 'crag' || t === 'sector') return ICE.test(name) ? 'ice' : (GYM.test(name) ? 'gym' : 'crag');
  if (t && TYPE_SIGNS[t]) return TYPE_SIGNS[t];
  const hit = NAME_SIGNS.find(([, re]) => re.test(name));
  return hit ? hit[0] : 'other';
}

// Line / area colour (feature_color()).
export function featureColor(f) {
  if (f?.link && CATEGORY_COLORS[f.link.category]) return CATEGORY_COLORS[f.link.category];
  return f?.color || TYPE_COLORS[f?.type] || TYPE_COLORS.other;
}

// { key: { c: colour, svg | fa: {w, h, d} | text } } for the Leaflet page.
export function categoryGlyphs() {
  const out = {};
  for (const c of MAP_CATEGORIES) {
    const g = { c: c.color };
    if (c.svg) g.svg = c.svg;
    else if (c.text) g.text = c.text;
    else if (c.fa) {
      const [w, h, , , d] = c.fa.icon;
      g.fa = { w, h, d: Array.isArray(d) ? d.join(' ') : d };
    }
    out[c.key] = g;
  }
  return out;
}
