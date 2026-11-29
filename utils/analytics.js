import { useEffect } from 'react';
import { useRoute } from '@react-navigation/native';

// Firebase Analytics is a native module — not available in Expo Go.
// Use require() with try-catch so the app doesn't crash in dev/Expo Go builds.
let _analytics = null;
try {
  _analytics = require('@react-native-firebase/analytics').default;
} catch (_) {}

export const logEvent = async (name, params = {}) => {
  if (!_analytics) return;
  try {
    await _analytics().logEvent(name, params);
  } catch (_) {}
};

// `screenClass` groups views by screen type (outdoor_page, event_page…)
// while `screenName` can be the page's own title.
export const logScreenView = async (screenName, screenClass = screenName, extra = {}) => {
  if (!_analytics) return;
  try {
    await _analytics().logScreenView({
      screen_name: String(screenName).slice(0, 100),
      screen_class: screenClass,
      ...extra,
    });
  } catch (_) {}
};

// ---- Screen views named after the content ------------------------------
// Detail screens are logged with the article / event / summit title as
// screen_name (screen_class = the route name, e.g. "outdoor_page"), not the
// generic route name. The title only exists once the page has loaded, so
// Navigation hands those routes to trackRoute(), which waits for the page's
// useScreenTitle(title); if no title comes (offline, 404) it logs
// "<route>: <slug>" after a few seconds. Every route key is logged on each
// visit, so article → similar article (same route name) counts too.
export const TITLED_SCREENS = new Set([
  'outdoor_page', 'ice_page', 'indoor_page', 'mountain_route_page',
  'other_activity_page', 'event_page', 'summit_detail',
]);

const FALLBACK_MS = 6000;
const titles = new Map(); // route key → title (for revisits via Back)
let pending = null; // { key, timer }

function slugOf(route) {
  const p = route?.params;
  if (p == null) return '';
  if (typeof p === 'string' || typeof p === 'number') return String(p);
  return String(p.url_title ?? p.id ?? '');
}

function clearPending() {
  if (pending) clearTimeout(pending.timer);
  pending = null;
}

// Called by Navigation for every newly focused route.
export function trackRoute(route) {
  clearPending();
  if (!route) return;
  if (!TITLED_SCREENS.has(route.name)) {
    logScreenView(route.name);
    return;
  }
  const slug = slugOf(route);
  const known = titles.get(route.key);
  if (known) {
    logScreenView(known, route.name, { article_slug: slug });
    return;
  }
  pending = {
    key: route.key,
    timer: setTimeout(() => {
      if (pending?.key !== route.key) return;
      pending = null;
      logScreenView(slug ? `${route.name}: ${slug}` : route.name, route.name, { article_slug: slug });
    }, FALLBACK_MS),
  };
}

function reportTitle(route, title) {
  const clean = String(title || '').replace(/\s+/g, ' ').trim();
  if (!route || !clean) return;
  titles.set(route.key, clean);
  if (pending?.key === route.key) {
    clearPending();
    logScreenView(clean, route.name, { article_slug: slugOf(route) });
  }
}

// Detail pages: call with the loaded title (undefined while loading).
export function useScreenTitle(title) {
  const route = useRoute();
  useEffect(() => { reportTitle(route, title); }, [route, title]);
}
