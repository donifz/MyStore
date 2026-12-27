'use client';
import { useSyncExternalStore } from 'react';

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let offered: InstallEvent | null = null;
const listeners = new Set<() => void>();
function setOffered(event: InstallEvent | null) {
  offered = event;
  listeners.forEach((notify) => notify());
}

// The browser offers installation once per page load, often before React is
// ready, so the event is caught as soon as this file runs.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (!('prompt' in event) || typeof event.prompt !== 'function') return;
    event.preventDefault();
    setOffered(event as InstallEvent);
  });
  window.addEventListener('appinstalled', () => setOffered(null));
}

/** The browser's install window, or null when it has not offered one. */
export function useInstallPrompt() {
  const event = useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => offered,
    () => null,
  );
  if (!event) return null;
  return async () => {
    setOffered(null); // An event can open the window only once.
    await event.prompt();
    return (await event.userChoice).outcome === 'accepted';
  };
}

/** Mounted in the layout so the offer survives navigation to the home page. */
export default function InstallPromptListener() {
  return null;
}
