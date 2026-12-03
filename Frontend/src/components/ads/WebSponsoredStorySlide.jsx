import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { trackAdEvent } from '../../services/ads.service';
import './WebAdSlotCard.css';

const STORY_AD_DURATION_MS = 6000;

/**
 * Full-screen 9:16 Instagram-style Sponsored Story Ad slide rendered inside StoryViewerModal
 * between story groups based on Admin interval & cooldown rules.
 */
export default function WebSponsoredStorySlide({
  campaign,
  currentUserId = null,
  onComplete,
  onSkip,
  onCloseViewer,
  isPaused = false,
}) {
  const navigate = useNavigate();
  const [progress, setProgress] = useState(0);
  const impressionTrackedRef = useRef(false);
  const completedRef = useRef(false);

  useEffect(() => {
    if (!campaign || impressionTrackedRef.current) return;
    impressionTrackedRef.current = true;
    trackAdEvent({
      eventType: 'impression',
      source: 'sponsored',
      placement: 'story',
      platform: 'web',
      campaignId: campaign.id || null,
      userId: currentUserId,
    });
  }, [campaign, currentUserId]);

  useEffect(() => {
    if (!campaign || isPaused) return;
    const stepMs = 35;
    const stepInc = (stepMs / STORY_AD_DURATION_MS) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + stepInc;
        if (next >= 100 && !completedRef.current) {
          completedRef.current = true;
          clearInterval(timer);
          onComplete?.();
          return 100;
        }
        return next;
      });
    }, stepMs);

    return () => clearInterval(timer);
  }, [campaign, isPaused, onComplete]);

  if (!campaign) return null;

  const advertiser = campaign.advertiser_name || 'Fortaa Partner';
  const initials = advertiser
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'AD';

  const handleCtaPress = (e) => {
    e.stopPropagation();
    trackAdEvent({
      eventType: 'click',
      source: 'sponsored',
      placement: 'story',
      platform: 'web',
      campaignId: campaign.id || null,
      userId: currentUserId,
    });

    const target = campaign.target_url || '/promotions';
    if (target.startsWith('/') && !target.startsWith('//')) {
      onCloseViewer?.();
      navigate(target);
    } else {
      window.open(target, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      className="wss-story-root"
      onClick={(e) => e.stopPropagation()}
    >
      {campaign.media_url && (
        <img src={campaign.media_url} alt={campaign.title} className="wss-bg-image" />
      )}
      <div className="wss-scrim" />

      <div className="wss-top-bar">
        <div className="wss-progress-track">
          <div className="wss-progress-fill" style={{ width: `${progress}%` }} />
        </div>

        <div className="wss-header-row">
          <div className="wss-brand-left">
            <div className="wss-avatar">
              {campaign.advertiser_avatar_url ? (
                <img src={campaign.advertiser_avatar_url} alt={advertiser} />
              ) : (
                initials
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="wss-brand-name">{advertiser}</div>
              <span className="wss-badge">{campaign.advertiser_badge || 'Sponsored'}</span>
            </div>
          </div>

          <div className="wss-actions">
            <button
              type="button"
              className="wss-skip-btn"
              onClick={(e) => {
                e.stopPropagation();
                onSkip?.();
              }}
            >
              Skip →
            </button>
            <button
              type="button"
              className="wss-close-btn"
              onClick={(e) => {
                e.stopPropagation();
                onCloseViewer?.();
              }}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>
      </div>

      <div className="wss-bottom-card">
        <h3 className="wss-title">{campaign.headline || campaign.title}</h3>
        {campaign.description && <p className="wss-desc">{campaign.description}</p>}
        <button type="button" className="wss-cta-btn" onClick={handleCtaPress}>
          <span>{campaign.cta_text || 'Learn More'}</span>
          <span>↗</span>
        </button>
      </div>
    </div>
  );
}
