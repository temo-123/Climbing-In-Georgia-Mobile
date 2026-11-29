// Place categories for OpenStreetMap pins: each gets its own sign (a
// Font Awesome glyph in a coloured round pin, MAP_PIN_COLORS) and a row
// in the map legend, where it can be hidden / shown.
//
// The My Maps behind our map fields don't use colours consistently (blue
// is ice on one map, parking or a camp on another), so a pin's category is
// decided by, in order:
// 1. what it is in the app: a summit, the page's own article (`category`),
//    or the article it links to (link.category);
// 2. words in its name (English / Georgian / Russian);
// 3. its My Maps colour, only where that's consistent across our maps
//    (#FFEA00 crags, #FF5252 gyms, #4E342E shops, #0F9D58 camps & huts);
// 4. otherwise a plain "place".
import {
  faHillRockslide, faIcicles, faDumbbell, faMountainSun, faFlag, faTrophy,
  faSquareParking, faBus, faCampground, faUtensils, faStore, faDroplet, faLocationDot,
} from '@fortawesome/free-solid-svg-icons';
import { MAP_PIN_COLORS } from '../assets/styles/styles';

// Legend order.
export const MAP_CATEGORIES = [
  { key: 'crag', icon: faHillRockslide },
  { key: 'ice', icon: faIcicles },
  { key: 'gym', icon: faDumbbell },
  { key: 'mountain', icon: faMountainSun },
  { key: 'summit', icon: faFlag },
  { key: 'event', icon: faTrophy },
  { key: 'parking', icon: faSquareParking },
  { key: 'transport', icon: faBus },
  { key: 'stay', icon: faCampground },
  { key: 'food', icon: faUtensils },
  { key: 'shop', icon: faStore },
  { key: 'water', icon: faDroplet },
  { key: 'place', icon: faLocationDot },
].map((c) => ({ ...c, color: MAP_PIN_COLORS[c.key] }));

const ARTICLE_CATEGORY = {
  outdoor: 'crag', ice: 'ice', indoor: 'gym', mount_route: 'mountain', event: 'event', other: 'place',
};

// First match wins — more specific words first: a pin *named* "Sector …"
// is a crag even when it's "Sector "Parking""; "climbing gym" is a gym,
// "ice climbing" is ice, "Mount …" a summit; "Rock climbing at … camp" is a
// crag but "Climber's Hut" a place to stay.
const NAME_RULES = [
  ['crag', /^\s*(sector|сектор|სექტორ)\b/i],
  ['parking', /park|parg|პარკ|парк/i],
  ['transport', /\bbus\b|bus stop|ავტობ|автобус|cable ?way|cable ?car|station|გაჩერ|остановк|канат/i],
  ['gym', /\bgym\b|დარბაზ|зал|bouldering club/i],
  ['ice', /\bice\b|icefall|ყინულ|лед|льд|dry ?tool/i],
  ['summit', /^(mount|mt\.?)\s|\bpeak\b|\bmassif|\bmasiv|მწვერვ|вершин|пик\b/i],
  ['crag', /climbing|climnbing|boulder|\bsector\b|\bcrag|via ferrata|ცოცვ|скал|сектор/i],
  ['stay', /camp|кемп|ბანაკ|\bhut\b|haus|house|guesthouse|hostel|hotel|სასტუმრ|ქოხ|хижин|гостиниц|отель/i],
  ['food', /\bbar\b|cafe|café|restaurant|კაფე|რესტორ|кафе|ресторан/i],
  ['shop', /\bshop\b|store|market|მაღაზ|магазин/i],
  ['water', /water|woter|source|spring|წყარო|ჩანჩქერ|родник|источник|водопад/i],
];

const COLOR_RULES = { '#FFEA00': 'crag', '#FF5252': 'gym', '#4E342E': 'shop', '#0F9D58': 'stay' };

export function featureCategory(f) {
  if (f?.summit) return 'summit';
  if (f?.category && ARTICLE_CATEGORY[f.category]) return ARTICLE_CATEGORY[f.category];
  if (f?.link?.category && ARTICLE_CATEGORY[f.link.category]) return ARTICLE_CATEGORY[f.link.category];
  const name = String(f?.title || '');
  for (const [key, re] of NAME_RULES) if (re.test(name)) return key;
  const byColor = COLOR_RULES[String(f?.color || '').toUpperCase()];
  return byColor || 'place';
}

// { key: { c: colour, w, h, d: svg path } } for the Leaflet page.
export function categoryGlyphs() {
  const out = {};
  for (const c of MAP_CATEGORIES) {
    const [w, h, , , d] = c.icon.icon;
    out[c.key] = { c: c.color, w, h, d: Array.isArray(d) ? d.join(' ') : d };
  }
  return out;
}
