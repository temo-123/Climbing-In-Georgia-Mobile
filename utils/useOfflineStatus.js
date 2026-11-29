import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from './LocaleContext';
import { useNetwork } from './NetworkContext';
import { checkOfflineUpdates, getLastDownloadTime } from './offlineStorage';

// State of this phone's offline guidebook (utils/offlineStorage.js →
// checkOfflineUpdates), plus 'checking' while it compares and 'offline'
// when there's no connection to compare with:
// { state, lastDownload, changed, locale, check() }
export function useOfflineStatus({ auto = true } = {}) {
  const { locale } = useLocale();
  const { isOffline } = useNetwork();
  const [status, setStatus] = useState({ state: 'checking', lastDownload: null, changed: [] });
  const run = useRef(0);

  const check = useCallback(async () => {
    const id = ++run.current;
    setStatus((s) => ({ ...s, state: 'checking' }));
    let next;
    if (isOffline) {
      const lastDownload = await getLastDownloadTime();
      next = { state: lastDownload ? 'offline' : 'none', lastDownload, changed: [] };
    } else {
      next = await checkOfflineUpdates(locale).catch(() => ({ state: 'unknown', lastDownload: null, changed: [] }));
    }
    if (id === run.current) setStatus(next);
    return next;
  }, [locale, isOffline]);

  useEffect(() => { if (auto) check(); }, [auto, check]);

  return { ...status, check };
}

// "Outdoor spots, Events" for the parts a check reported as changed.
export function changedPartsLabel(t, changed) {
  return (changed || []).map((p) => t(`offline_screen.part_${p}`)).join(', ');
}

// States in which a new download makes sense (shows the button / nudge).
export const NEEDS_DOWNLOAD = ['none', 'new_kinds', 'other_language', 'incomplete', 'updates', 'unknown'];
