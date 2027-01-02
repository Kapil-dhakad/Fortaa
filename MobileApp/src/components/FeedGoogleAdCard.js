import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Image,
  TouchableOpacity,
  ScrollView,
  Dimensions,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  getGoogleMobileAdsSdk,
  isAdMobNativeAvailable,
  resolveAdMobUnitId,
} from '../services/adMobBridge';
import { trackAdEventApi, trackSelfServeAdEventApi } from '../services/api';
import { navigateToAdTarget } from '../utils/adNavigation';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

function getInitials(name = 'AD') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0]?.slice(0, 2) || 'AD').toUpperCase();
}

/**
 * Instagram-style In-Feed Google AdMob Card:
 * - In Native EAS/APK builds: renders genuine Google AdMob <NativeAdView> (TestIds in Test Mode, Production Unit ID live).
 * - In Expo Go / Web / Unfilled fallback: renders active Sponsored Campaign Card cleanly so there is never an empty gap or crash.
 */
export default function FeedGoogleAdCard({
  config,
  campaigns = [],
  placement = 'feed',
  slotIndex = 0,
  currentUserId = null,
  onNavigateTab,
}) {
  const [nativeAd, setNativeAd] = useState(null);
  const [nativeFailed, setNativeFailed] = useState(false);
  const impressionTrackedRef = useRef(false);

  const isEnabled = Boolean(config?.adsEnabled && config?.mobileAdsEnabled);
  const hasNativeBinary = isAdMobNativeAvailable();
  const sdk = hasNativeBinary ? getGoogleMobileAdsSdk() : null;

  const targetSelfServePlacement =
    placement === 'services'
      ? 'services'
      : placement === 'promotions_feed' || placement === 'banner'
      ? 'promotions_feed'
      : 'home_feed';
  const trackEventPlacement =
    placement === 'services'
      ? 'services'
      : placement === 'promotions_feed' || placement === 'banner'
      ? 'promotions_feed'
      : 'feed';

  const matchingCampaigns = useMemo(() => {
    const legacyValid =
      targetSelfServePlacement === 'services'
        ? ['services', 'both', 'all', 'feed']
        : targetSelfServePlacement === 'promotions_feed'
        ? ['promotions_feed', 'banner', 'both', 'all', 'feed']
        : ['feed', 'both', 'all'];

    return (campaigns || []).filter((c) => {
      if (!c || c.is_active === false) return false;
      if (!['all', 'mobile'].includes(c.platform || 'all')) return false;
      const explicitPlaces = Array.isArray(c.placements)
        ? c.placements.map((p) => String(p).toLowerCase())
        : [];
      if (explicitPlaces.length > 0) {
        return explicitPlaces.includes(targetSelfServePlacement) || explicitPlaces.includes('all');
      }
      return legacyValid.includes(String(c.placement || 'both').toLowerCase());
    });
  }, [campaigns, targetSelfServePlacement]);

  const activeCampaign = useMemo(() => {
    if (!matchingCampaigns.length) return null;
    return matchingCampaigns[Math.abs(slotIndex) % matchingCampaigns.length];
  }, [matchingCampaigns, slotIndex]);

  // Load real AdMob Native Ad when native binary is present
  useEffect(() => {
    if (!isEnabled || !sdk?.NativeAd) return;
    const adUnitId = resolveAdMobUnitId({ format: 'native', placement: 'feed', config });
    if (!adUnitId) {
      setNativeFailed(true);
      return;
    }

    let isCancelled = false;
    let loadedAd = null;
    let subClick = null;
    let subImp = null;

    sdk.NativeAd.createForAdRequest(adUnitId, {
      requestNonPersonalizedAdsOnly: false,
    })
      .then((adInstance) => {
        if (isCancelled) {
          adInstance.destroy();
          return;
        }
        loadedAd = adInstance;
        setNativeAd(adInstance);

        if (sdk.NativeAdEventType && adInstance.addAdEventListener) {
          subImp = adInstance.addAdEventListener(sdk.NativeAdEventType.IMPRESSION, () => {
            trackAdEventApi({
              eventType: 'impression',
              source: 'admob',
              placement: 'feed',
              userId: currentUserId,
            });
          });
          subClick = adInstance.addAdEventListener(sdk.NativeAdEventType.CLICKED, () => {
            trackAdEventApi({
              eventType: 'click',
              source: 'admob',
              placement: 'feed',
              userId: currentUserId,
            });
          });
        }
      })
      .catch(() => {
        if (!isCancelled) setNativeFailed(true);
      });

    return () => {
      isCancelled = true;
      subImp?.remove?.();
      subClick?.remove?.();
      if (loadedAd?.destroy) {
        try {
          loadedAd.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, [isEnabled, sdk, config, currentUserId]);

  // Track Sponsored fallback impression once
  useEffect(() => {
    if (!isEnabled || nativeAd || !activeCampaign || impressionTrackedRef.current) return;
    impressionTrackedRef.current = true;
    trackAdEventApi({
      eventType: 'impression',
      source: 'sponsored',
      placement: trackEventPlacement,
      campaignId: activeCampaign.id || null,
      userId: currentUserId,
    });
    if (activeCampaign.source_campaign_id) {
      trackSelfServeAdEventApi({
        eventType: 'impression',
        campaignId: activeCampaign.source_campaign_id,
        placement: targetSelfServePlacement,
        userId: currentUserId,
      });
    }
  }, [isEnabled, nativeAd, activeCampaign, currentUserId, trackEventPlacement, targetSelfServePlacement]);

  if (!isEnabled) return null;

  // Render live Native AdMob Card inside <NativeAdView>
  if (nativeAd && sdk?.NativeAdView && sdk?.NativeAsset && sdk?.NativeAssetType) {
    const { NativeAdView, NativeAsset, NativeAssetType, NativeMediaView } = sdk;
    return (
      <NativeAdView nativeAd={nativeAd} style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.brandLeft}>
            {nativeAd.icon?.url ? (
              <NativeAsset assetType={NativeAssetType.ICON}>
                <Image source={{ uri: nativeAd.icon.url }} style={styles.avatarImg} />
              </NativeAsset>
            ) : (
              <LinearGradient colors={['#30027E', '#7C3AED']} style={styles.avatarFallback}>
                <Text style={styles.avatarInitials}>AD</Text>
              </LinearGradient>
            )}
            <View style={{ flex: 1 }}>
              <NativeAsset assetType={NativeAssetType.ADVERTISER}>
                <Text style={styles.advertiserName} numberOfLines={1}>
                  {nativeAd.advertiser || 'Sponsored Partner'}
                </Text>
              </NativeAsset>
              <View style={styles.pillRow}>
                <View style={styles.sponsoredBadge}>
                  <Text style={styles.sponsoredText}>Sponsored · Google Ad</Text>
                </View>
                {config?.testMode && (
                  <View style={styles.testBadge}>
                    <Text style={styles.testText}>Test Ad</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>

        <NativeAsset assetType={NativeAssetType.HEADLINE}>
          <Text style={styles.headline} numberOfLines={2}>
            {nativeAd.headline}
          </Text>
        </NativeAsset>

        {!!nativeAd.body && (
          <NativeAsset assetType={NativeAssetType.BODY}>
            <Text style={styles.bodyText} numberOfLines={3}>
              {nativeAd.body}
            </Text>
          </NativeAsset>
        )}

        {nativeAd.mediaContent && NativeMediaView && (
          <View style={styles.nativeMediaWrap}>
            <NativeMediaView style={styles.nativeMediaView} resizeMode="cover" />
          </View>
        )}

        <View style={styles.footerRow}>
          <Text style={styles.domainHint} numberOfLines={1}>
            {nativeAd.store || 'AdMob Verified Partner'}
          </Text>
          <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
            <View style={styles.ctaPill}>
              <Text style={styles.ctaText}>{nativeAd.callToAction || 'Learn More'}</Text>
              <Feather name="external-link" size={12} color="#FFFFFF" />
            </View>
          </NativeAsset>
        </View>
      </NativeAdView>
    );
  }

  // Fallback / Local Expo Go / Metro Web / AdMob unfilled -> render Sponsored Card cleanly
  if (!activeCampaign) return null;
  if (hasNativeBinary && !nativeFailed && !config?.testMode) {
    return null;
  }

  const advertiserName = activeCampaign.advertiser_name || 'Fortaa Partner';
  const carouselSlides = Array.isArray(activeCampaign.carousel_items)
    ? activeCampaign.carousel_items
        .map((s) =>
          typeof s === 'string'
            ? { imageUrl: s, title: activeCampaign.headline || activeCampaign.title }
            : s
        )
        .filter((s) => s && (s.imageUrl || s.url || s.title))
        .map((s) => ({ ...s, imageUrl: s.imageUrl || s.url || '' }))
    : [];
  const isCarousel = String(activeCampaign.ad_format || '').toLowerCase() === 'carousel' && carouselSlides.length > 0;
  const primaryImage = activeCampaign.media_url || activeCampaign.image_url || '';

  const handlePress = (overrideUrl = null) => {
    trackAdEventApi({
      eventType: 'click',
      source: 'sponsored',
      placement: trackEventPlacement,
      campaignId: activeCampaign.id || null,
      userId: currentUserId,
    });
    if (activeCampaign.source_campaign_id) {
      trackSelfServeAdEventApi({
        eventType: 'click',
        campaignId: activeCampaign.source_campaign_id,
        placement: targetSelfServePlacement,
        userId: currentUserId,
      });
    }
    navigateToAdTarget({
      targetUrl: overrideUrl || activeCampaign.target_url,
      onNavigateTab,
    });
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.brandLeft}>
          {activeCampaign.advertiser_avatar_url ? (
            <Image
              source={{ uri: activeCampaign.advertiser_avatar_url }}
              style={styles.avatarImg}
            />
          ) : (
            <LinearGradient colors={['#30027E', '#7C3AED']} style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>{getInitials(advertiserName)}</Text>
            </LinearGradient>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.advertiserName} numberOfLines={1}>
              {advertiserName}
            </Text>
            <View style={styles.pillRow}>
              <View style={styles.sponsoredBadge}>
                <Text style={styles.sponsoredText}>
                  {activeCampaign.advertiser_badge || 'Sponsored'}
                </Text>
              </View>
              {config?.testMode && (
                <View style={styles.testBadge}>
                  <Text style={styles.testText}>
                    {hasNativeBinary ? 'AdMob Fallback' : 'Test Mode Preview'}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>

      {isCarousel ? (
        <ScrollView
          horizontal
          pagingEnabled={false}
          showsHorizontalScrollIndicator={false}
          style={{ marginBottom: 10 }}
          contentContainerStyle={{ gap: 10 }}
        >
          {carouselSlides.map((slide, sIdx) => (
            <TouchableOpacity
              key={sIdx}
              activeOpacity={0.9}
              onPress={() => handlePress(slide.targetUrl || activeCampaign.target_url)}
              style={{
                width: Math.min(260, SCREEN_WIDTH - 76),
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#E2E8F0',
                overflow: 'hidden',
                backgroundColor: '#F8FAFC',
              }}
            >
              {!!slide.imageUrl && (
                <Image
                  source={{ uri: slide.imageUrl }}
                  style={{ width: '100%', height: 145 }}
                  resizeMode="cover"
                />
              )}
              <View style={{ padding: 10, gap: 4 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }} numberOfLines={2}>
                  {slide.title || activeCampaign.headline || activeCampaign.title}
                </Text>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#5A2CE4' }}>
                  {slide.ctaText || activeCampaign.cta_text || 'Learn More'} →
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : primaryImage ? (
        <TouchableOpacity activeOpacity={0.9} onPress={() => handlePress()} style={styles.mediaCardWrap}>
          <Image
            source={{ uri: primaryImage }}
            style={styles.campaignImage}
            resizeMode="cover"
          />
        </TouchableOpacity>
      ) : (
        <TouchableOpacity activeOpacity={0.9} onPress={() => handlePress()} style={styles.mediaCardWrap}>
          <LinearGradient
            colors={['#1E0B4B', '#4C1D95', '#6D28D9']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradientCreative}
          >
            <Text style={styles.creativeKicker}>FEATURED PROMOTION</Text>
            <Text style={styles.creativeTitle}>
              {activeCampaign.headline || activeCampaign.title}
            </Text>
            {!!activeCampaign.description && (
              <Text style={styles.creativeDesc} numberOfLines={3}>
                {activeCampaign.description}
              </Text>
            )}
          </LinearGradient>
        </TouchableOpacity>
      )}

      {(Boolean(primaryImage) || isCarousel) && (
        <>
          <Text style={styles.headline}>{activeCampaign.headline || activeCampaign.title}</Text>
          {!!activeCampaign.description && (
            <Text style={styles.bodyText}>{activeCampaign.description}</Text>
          )}
        </>
      )}

      <View style={styles.footerRow}>
        <Text style={styles.domainHint} numberOfLines={1}>
          {activeCampaign.target_url?.startsWith('http')
            ? activeCampaign.target_url.replace(/^https?:\/\//, '').split('/')[0]
            : 'fortaa.com'}
        </Text>
        <TouchableOpacity activeOpacity={0.85} onPress={() => handlePress()} style={styles.ctaPill}>
          <Text style={styles.ctaText}>{activeCampaign.cta_text || 'Learn More'}</Text>
          <Feather name="external-link" size={12} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginHorizontal: 14,
    marginBottom: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ECE8FB',
    shadowColor: '#30027E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  avatarImg: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  avatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  advertiserName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E1B4B',
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  sponsoredBadge: {
    backgroundColor: '#F3EFFF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  sponsoredText: {
    color: '#5A2CE4',
    fontSize: 11,
    fontWeight: '700',
  },
  testBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  testText: {
    color: '#B45309',
    fontSize: 10,
    fontWeight: '700',
  },
  mediaCardWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 10,
  },
  campaignImage: {
    width: '100%',
    height: 210,
  },
  gradientCreative: {
    padding: 16,
    borderRadius: 12,
  },
  creativeKicker: {
    color: '#FDE68A',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  creativeTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 22,
    marginBottom: 6,
  },
  creativeDesc: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12.5,
    lineHeight: 18,
  },
  headline: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  bodyText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
    marginBottom: 10,
  },
  nativeMediaWrap: {
    width: '100%',
    height: 210,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    marginBottom: 10,
  },
  nativeMediaView: {
    width: '100%',
    height: '100%',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1EEFB',
    gap: 10,
  },
  domainHint: {
    flex: 1,
    fontSize: 11.5,
    color: '#64748B',
  },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#5A2CE4',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
