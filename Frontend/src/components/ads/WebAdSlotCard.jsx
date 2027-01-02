import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiExternalLink } from 'react-icons/fi';
import {
  ensureAdSenseScriptLoaded,
  trackAdEvent,
  trackSelfServeAdEvent,
} from '../../services/ads.service';
import './WebAdSlotCard.css';

function isLocalHostname() {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.local') ||
    /^192\.168\./.test(host) ||
    /^10\./.test(host)
  );
}

/**
 * Production-level Web Ad slot supporting:
 * 1) Google AdSense In-Feed / Display Units (when valid ca-pub & slot ID are saved and not in testMode on localhost)
 * 2) Clean Sponsored Native Card Fallback (when on localhost, Test Mode ON, adblocker active, or AdSense unfilled)
 */
export default function WebAdSlotCard({
  config,
  campaigns = [],
  placement = 'feed',
  slotIndex = 0,
  currentUserId = null,
}) {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const adsenseInsRef = useRef(null);
  const pushedAdSenseRef = useRef(false);
  const trackedImpressionRef = useRef(false);
  const [adsenseUnfilled, setAdsenseUnfilled] = useState(false);
  const [carouselIdx, setCarouselIdx] = useState(0);

  const isEnabled = Boolean(config?.adsEnabled && config?.webAdsEnabled);

  const feedCampaigns = useMemo(() => {
    const targetPlacement =
      placement === 'banner' || placement === 'promotions_feed'
        ? 'promotions_feed'
        : placement === 'services'
        ? 'services'
        : 'home_feed';
    const legacyValid =
      targetPlacement === 'promotions_feed'
        ? ['feed', 'both', 'all', 'banner', 'promotions_feed']
        : targetPlacement === 'services'
        ? ['services', 'both', 'all', 'feed']
        : ['feed', 'both', 'all'];

    return (campaigns || []).filter((c) => {
      if (!c || c.is_active === false) return false;
      if (!['all', 'web'].includes(c.platform || 'all')) return false;
      const explicitPlaces = Array.isArray(c.placements)
        ? c.placements.map((p) => String(p).toLowerCase())
        : [];
      if (explicitPlaces.length > 0) {
        return explicitPlaces.includes(targetPlacement) || explicitPlaces.includes('all');
      }
      return legacyValid.includes(String(c.placement || 'both').toLowerCase());
    });
  }, [campaigns, placement]);

  const activeCampaign = useMemo(() => {
    if (!feedCampaigns.length) return null;
    return feedCampaigns[Math.abs(slotIndex) % feedCampaigns.length];
  }, [feedCampaigns, slotIndex]);

  const slotId =
    placement === 'sidebar'
      ? config?.adsenseSidebarSlotId
      : config?.adsenseFeedSlotId;
  const hasAdSenseCreds = Boolean(
    config?.adsenseClientId &&
      /^ca-pub-\d{10,20}$/i.test(String(config.adsenseClientId).trim()) &&
      slotId
  );

  const shouldUseLiveAdSense =
    isEnabled &&
    hasAdSenseCreds &&
    !config?.testMode &&
    !isLocalHostname() &&
    !adsenseUnfilled;

  // Initialize AdSense script & push unit once per mount (React StrictMode / SPA safe)
  useEffect(() => {
    if (!shouldUseLiveAdSense) return;
    ensureAdSenseScriptLoaded(config.adsenseClientId);

    let fallbackTimer = null;
    if (!pushedAdSenseRef.current && adsenseInsRef.current) {
      pushedAdSenseRef.current = true;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        setTimeout(() => setAdsenseUnfilled(true), 0);
        return;
      }

      fallbackTimer = setTimeout(() => {
        const insEl = adsenseInsRef.current;
        if (!insEl) return;
        const adStatus = insEl.getAttribute('data-ad-status');
        if (adStatus === 'unfilled' || insEl.offsetHeight < 10) {
          setAdsenseUnfilled(true);
        }
      }, 2800);
    }

    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [shouldUseLiveAdSense, config?.adsenseClientId]);

  // Track visible impression once
  useEffect(() => {
    if (!isEnabled || trackedImpressionRef.current) return;
    const node = rootRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const source = shouldUseLiveAdSense ? 'adsense' : 'sponsored';
    const campaignId = shouldUseLiveAdSense ? null : activeCampaign?.id || null;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !trackedImpressionRef.current) {
          trackedImpressionRef.current = true;
          trackAdEvent({
            eventType: 'impression',
            source,
            placement,
            platform: 'web',
            campaignId,
            userId: currentUserId,
          });
          if (!shouldUseLiveAdSense && activeCampaign?.source_campaign_id) {
            trackSelfServeAdEvent({
              eventType: 'impression',
              campaignId: activeCampaign.source_campaign_id,
              placement:
                placement === 'sidebar' || placement === 'banner'
                  ? 'promotions_feed'
                  : placement === 'services'
                  ? 'services'
                  : 'home_feed',
              platform: 'web',
            });
          }
          observer.disconnect();
        }
      },
      { threshold: 0.4 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isEnabled, shouldUseLiveAdSense, activeCampaign?.id, activeCampaign?.source_campaign_id, placement, currentUserId]);

  if (!isEnabled) return null;

  // Hide card cleanly in production if neither AdSense nor any Sponsored campaign exists
  if (!shouldUseLiveAdSense && !activeCampaign) {
    return null;
  }

  const handleCampaignClick = () => {
    if (!activeCampaign) return;
    trackAdEvent({
      eventType: 'click',
      source: 'sponsored',
      placement,
      platform: 'web',
      campaignId: activeCampaign.id || null,
      userId: currentUserId,
    });
    if (activeCampaign.source_campaign_id) {
      trackSelfServeAdEvent({
        eventType: 'click',
        campaignId: activeCampaign.source_campaign_id,
        placement:
          placement === 'sidebar' || placement === 'banner'
            ? 'promotions_feed'
            : placement === 'services'
            ? 'services'
            : 'home_feed',
        platform: 'web',
      });
    }

    const target = activeCampaign.target_url || '/promotions';
    if (target.startsWith('/') && !target.startsWith('//')) {
      navigate(target);
    } else {
      window.open(target, '_blank', 'noopener,noreferrer');
    }
  };

  if (shouldUseLiveAdSense) {
    return (
      <div
        ref={rootRef}
        className={`was-card ${placement === 'sidebar' ? 'was-card--sidebar' : ''}`}
      >
        <div className="was-header">
          <div className="was-brand">
            <div className="was-avatar">AD</div>
            <div className="was-brand-meta">
              <div className="was-advertiser">Sponsored Partner</div>
              <div className="was-sponsored-row">
                <span className="was-sponsored-pill">Sponsored · Google Ad</span>
              </div>
            </div>
          </div>
        </div>

        <div className="was-adsense-box">
          <ins
            ref={adsenseInsRef}
            className="adsbygoogle"
            style={{ display: 'block', width: '100%' }}
            data-ad-client={config.adsenseClientId}
            data-ad-slot={slotId}
            data-ad-format={placement === 'feed' && config.adsenseFeedLayoutKey ? 'fluid' : 'auto'}
            data-ad-layout-key={
              placement === 'feed' && config.adsenseFeedLayoutKey
                ? config.adsenseFeedLayoutKey
                : undefined
            }
            data-full-width-responsive="true"
          />
        </div>
      </div>
    );
  }

  const advertiserName = activeCampaign?.advertiser_name || 'Fortaa Partner';
  const initials = advertiserName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'AD';

  return (
    <article
      ref={rootRef}
      className={`was-card ${placement === 'sidebar' ? 'was-card--sidebar' : ''}`}
    >
      <div className="was-header">
        <div className="was-brand">
          <div className="was-avatar">
            {activeCampaign?.advertiser_avatar_url ? (
              <img src={activeCampaign.advertiser_avatar_url} alt={advertiserName} />
            ) : (
              initials
            )}
          </div>
          <div className="was-brand-meta">
            <div className="was-advertiser">{advertiserName}</div>
            <div className="was-sponsored-row">
              <span className="was-sponsored-pill">
                {activeCampaign?.advertiser_badge || 'Sponsored'}
              </span>
              {config?.testMode && (
                <span className="was-test-pill">
                  {hasAdSenseCreds ? 'AdSense Test Preview' : 'Test Mode'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="was-media-wrap">
        {(() => {
          const slides = Array.isArray(activeCampaign?.carousel_items)
            ? activeCampaign.carousel_items.filter(Boolean)
            : [];
          const rawSlide = slides.length > 0 ? slides[carouselIdx % slides.length] : null;
          const slideUrl =
            typeof rawSlide === 'string'
              ? rawSlide
              : rawSlide?.url || rawSlide?.imageUrl || '';
          const displayMedia = slideUrl || activeCampaign?.media_url;

          if (!displayMedia) {
            return (
              <div className="was-creative-banner">
                <span className="was-creative-kicker">
                  {placement === 'banner' ? 'Sponsored Banner' : 'Featured Promotion'}
                </span>
                <h4 className="was-creative-title">
                  {activeCampaign?.headline || activeCampaign?.title}
                </h4>
                {placement !== 'sidebar' && activeCampaign?.description && (
                  <p className="was-creative-desc">{activeCampaign.description}</p>
                )}
              </div>
            );
          }

          const isVideo =
            activeCampaign?.media_type === 'video' || /\.(mp4|mov|webm)$/i.test(String(displayMedia));

          return (
            <div style={{ position: 'relative' }}>
              {isVideo ? (
                <video src={displayMedia} className="was-media-img" controls muted playsInline />
              ) : (
                <img src={displayMedia} alt={activeCampaign.title} className="was-media-img" />
              )}
              {slides.length > 1 && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: 8,
                    left: 8,
                    right: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setCarouselIdx((i) => (i === 0 ? slides.length - 1 : i - 1))}
                    style={{
                      border: 'none',
                      borderRadius: 999,
                      background: 'rgba(15,23,42,0.72)',
                      color: '#FFF',
                      width: 28,
                      height: 28,
                      cursor: 'pointer',
                    }}
                    aria-label="Previous slide"
                  >
                    ‹
                  </button>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: 'rgba(15,23,42,0.72)',
                      color: '#FFF',
                    }}
                  >
                    {(carouselIdx % slides.length) + 1}/{slides.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCarouselIdx((i) => (i + 1) % slides.length)}
                    style={{
                      border: 'none',
                      borderRadius: 999,
                      background: 'rgba(15,23,42,0.72)',
                      color: '#FFF',
                      width: 28,
                      height: 28,
                      cursor: 'pointer',
                    }}
                    aria-label="Next slide"
                  >
                    ›
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {activeCampaign?.media_url && (
        <>
          <h4 className="was-body-headline">
            {activeCampaign?.headline || activeCampaign?.title}
          </h4>
          {activeCampaign?.description && (
            <p className="was-body-copy">{activeCampaign.description}</p>
          )}
        </>
      )}

      <div className="was-footer">
        <span className="was-domain-note">
          {activeCampaign?.target_url?.startsWith('http')
            ? activeCampaign.target_url.replace(/^https?:\/\//, '').split('/')[0]
            : 'fortaa.com'}
        </span>
        <button type="button" className="was-cta-btn" onClick={handleCampaignClick}>
          <span>{activeCampaign?.cta_text || 'Learn More'}</span>
          <FiExternalLink size={13} />
        </button>
      </div>
    </article>
  );
}
