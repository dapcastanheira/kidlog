import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Netlify's free plan pins a "Powered by Netlify" button to the bottom-right
 * corner of the site. While it is on screen, return how much room it takes so
 * the layout can sit above it instead of underneath. 0 once a visitor hides it
 * ("Hide this badge") and always 0 in the native apps.
 */
export function useHostBadgeInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const measure = () => {
      const el = document.getElementById('nl-badge-frame');
      const rect = el?.getBoundingClientRect();
      const visible = rect && rect.height > 0 && rect.width > 0 && getComputedStyle(el as Element).display !== 'none';
      const next = visible ? Math.max(0, Math.round(window.innerHeight - rect.top)) : 0;
      setInset((prev) => (prev === next ? prev : next));
    };
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    window.addEventListener('resize', measure);
    const timer = setInterval(measure, 2000);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      clearInterval(timer);
    };
  }, []);
  return inset;
}
