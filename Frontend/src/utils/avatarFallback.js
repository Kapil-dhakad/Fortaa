/**
 * Generates an inline SVG initials avatar data URI so broken or offline external
 * profile URLs never display a browser broken-image icon.
 */
export function buildInitialsAvatarDataUri(name = 'Fortaa') {
  const parts = String(name || 'F').trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : String(parts[0] || 'F').slice(0, 2).toUpperCase();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3B0AA6"/>
      <stop offset="100%" stop-color="#7C3AED"/>
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="20" fill="url(#g)"/>
  <text x="80" y="96" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="56" font-weight="700" fill="#FFFFFF">${initials}</text>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Fallback onError handler for profile/provider avatar <img> tags.
 */
export function handleAvatarImageError(event, name = 'Fortaa') {
  const img = event?.currentTarget;
  if (!img) return;
  img.onerror = null;
  img.src = buildInitialsAvatarDataUri(name);
}
