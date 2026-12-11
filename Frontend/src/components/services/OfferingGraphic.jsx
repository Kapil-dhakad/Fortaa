import React from 'react';
import { FiBriefcase } from 'react-icons/fi';

/**
 * Renders the solid FORTAA purple icon graphic matching each service offering.
 */
export function OfferingGraphic({ iconKey, title, size = 34 }) {
  const k = `${String(iconKey || '')} ${String(title || '')}`.toLowerCase();

  if (k.includes('megaphone') || k.includes('strategy')) {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path
          d="M27.8 6.4L13.4 13.6H7.2C5.6 13.6 4.4 14.9 4.4 16.5V19.6C4.4 21.2 5.6 22.5 7.2 22.5H9.3L12.1 29.8C12.4 30.6 13.2 31.1 14.1 30.8L16.3 30.1C17.2 29.8 17.6 28.9 17.3 28.1L15.1 22.4L27.8 29.4C28.8 29.9 30 29.2 30 28V7.8C30 6.6 28.8 5.9 27.8 6.4Z"
          fill="#6214EC"
        />
        <path d="M31.8 15.8C32.9 16.7 32.9 19.2 31.8 20.1" stroke="#6214EC" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (k.includes('trending') || k.includes('chart') || k.includes('social') || k.includes('brand')) {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path
          d="M7.5 18.2L14.5 12.2L19.5 15.6L28.2 7.5"
          stroke="#6214EC"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M23.5 7.2H28.8V12.5"
          stroke="#6214EC"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="7" y="23.5" width="5" height="7" rx="1.2" fill="#6214EC" />
        <rect x="15.5" y="19.5" width="5" height="11" rx="1.2" fill="#6214EC" />
        <rect x="24" y="15.5" width="5" height="15" rx="1.2" fill="#6214EC" />
      </svg>
    );
  }

  if (k.includes('search') || k.includes('seo')) {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <circle cx="15.5" cy="15.5" r="9.2" stroke="#6214EC" strokeWidth="3.8" />
        <path d="M22.5 22.5L30.2 30.2" stroke="#6214EC" strokeWidth="4.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (k.includes('video') || k.includes('content')) {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect x="4" y="8" width="28" height="20" rx="6" fill="#6214EC" />
        <path d="M15.2 13.6L23.4 18L15.2 22.4V13.6Z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (k.includes('code') || k.includes('web') || k.includes('dev')) {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect x="6.5" y="7.5" width="23" height="16.5" rx="2.5" fill="#6214EC" />
        <rect x="9" y="10" width="18" height="11.5" rx="1.2" fill="#F4F0FF" />
        <path
          d="M14.5 13.5L12 15.8L14.5 18M21.5 13.5L24 15.8L21.5 18M19 12.8L17 18.8"
          stroke="#6214EC"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4 26.5C4 25.7 4.7 25 5.5 25H30.5C31.3 25 32 25.7 32 26.5C32 28.2 30.6 29.5 28.9 29.5H7.1C5.4 29.5 4 28.2 4 26.5Z"
          fill="#6214EC"
        />
      </svg>
    );
  }

  return <FiBriefcase size={Math.round(size * 0.76)} color="#6214EC" />;
}
