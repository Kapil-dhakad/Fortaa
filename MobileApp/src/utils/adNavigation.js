import { Linking } from 'react-native';

/**
 * Shared handler for sponsored CTA destinations across Mobile Feed & Story Ads.
 * Routes internal paths to in-app screens and opens external URLs in browser safely.
 */
export function navigateToAdTarget({ targetUrl, onNavigateTab, onBeforeNavigate }) {
  const clean = String(targetUrl || '').trim() || '/promotions';
  if (typeof onBeforeNavigate === 'function') {
    onBeforeNavigate();
  }

  if (clean.startsWith('/')) {
    const lower = clean.toLowerCase();
    if (typeof onNavigateTab === 'function') {
      if (lower.includes('refer')) {
        onNavigateTab('refer');
        return;
      }
      if (lower.includes('promo')) {
        onNavigateTab('promotions');
        return;
      }
      if (lower.includes('leader')) {
        onNavigateTab('leaders');
        return;
      }
      if (lower.includes('support')) {
        onNavigateTab('support');
        return;
      }
      if (lower.includes('group')) {
        onNavigateTab('groups');
        return;
      }
      onNavigateTab('promotions');
      return;
    }
  }

  if (/^https?:\/\//i.test(clean)) {
    Linking.openURL(clean).catch(() => {});
  }
}
