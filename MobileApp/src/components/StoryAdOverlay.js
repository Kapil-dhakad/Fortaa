import React, { useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Image,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { getGoogleMobileAdsSdk } from '../services/adMobBridge';
import { trackAdEventApi } from '../services/api';
import { navigateToAdTarget } from '../utils/adNavigation';

const STORY_AD_MS = 6000;

/**
 * Full-screen Instagram-style Story Ad Slide shown inside StoriesBar Modal
 * between user story groups. Supports Google AdMob NativeAdView or Sponsored Story fallback.
 */
export default function StoryAdOverlay({
  storyAd,
  topPadding = 44,
  bottomPadding = 20,
  currentUserId = null,
  onSkipOrComplete,
  onCloseViewer,
  onNavigateTab,
}) {
  const progressAnim = useRef(new Animated.Value(0)).current;
  const completedRef = useRef(false);
  const trackedImpRef = useRef(false);

  const sdk = storyAd?.nativeAd ? getGoogleMobileAdsSdk() : null;

  useEffect(() => {
    if (!storyAd) return;
    completedRef.current = false;
    trackedImpRef.current = false;
    progressAnim.setValue(0);

    if (!storyAd.nativeAd && storyAd.campaign && !trackedImpRef.current) {
      trackedImpRef.current = true;
      trackAdEventApi({
        eventType: 'impression',
        source: 'sponsored',
        placement: 'story',
        campaignId: storyAd.campaign.id || null,
        userId: currentUserId,
      });
    }

    const anim = Animated.timing(progressAnim, {
      toValue: 1,
      duration: STORY_AD_MS,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished && !completedRef.current) {
        completedRef.current = true;
        onSkipOrComplete?.();
      }
    });

    return () => {
      progressAnim.stopAnimation();
    };
  }, [storyAd, currentUserId, onSkipOrComplete, progressAnim]);

  if (!storyAd) return null;

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  // Path A: Google AdMob Native Story Ad inside <NativeAdView>
  if (storyAd.nativeAd && sdk?.NativeAdView && sdk?.NativeAsset && sdk?.NativeAssetType) {
    const { NativeAdView, NativeAsset, NativeAssetType, NativeMediaView } = sdk;
    const nAd = storyAd.nativeAd;
    return (
      <NativeAdView nativeAd={nAd} style={styles.root}>
        <LinearGradient colors={['#24075E', '#120636', '#09031C']} style={StyleSheet.absoluteFill} />

        <View style={[styles.topArea, { paddingTop: topPadding }]}>
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
          </View>
          <View style={styles.headerRow}>
            <View style={styles.brandRow}>
              {nAd.icon?.url ? (
                <NativeAsset assetType={NativeAssetType.ICON}>
                  <Image source={{ uri: nAd.icon.url }} style={styles.avatarImg} />
                </NativeAsset>
              ) : (
                <LinearGradient colors={['#F59E0B', '#EC4899']} style={styles.avatarFallback}>
                  <Text style={styles.avatarInit}>AD</Text>
                </LinearGradient>
              )}
              <View style={{ flex: 1 }}>
                <NativeAsset assetType={NativeAssetType.ADVERTISER}>
                  <Text style={styles.brandName} numberOfLines={1}>
                    {nAd.advertiser || 'Google Partner'}
                  </Text>
                </NativeAsset>
                <Text style={styles.sponsoredTag}>Sponsored · Google Ad</Text>
              </View>
            </View>
            <View style={styles.actionBtns}>
              <TouchableOpacity
                style={styles.skipBtn}
                onPress={() => {
                  if (!completedRef.current) {
                    completedRef.current = true;
                    onSkipOrComplete?.();
                  }
                }}
              >
                <Text style={styles.skipText}>Skip →</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.closeBtn} onPress={onCloseViewer}>
                <Feather name="x" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {nAd.mediaContent && NativeMediaView && (
          <View style={styles.nativeMediaWrap}>
            <NativeMediaView style={styles.nativeMedia} resizeMode="cover" />
          </View>
        )}

        <View style={[styles.bottomArea, { paddingBottom: bottomPadding }]}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text style={styles.headline}>{nAd.headline}</Text>
          </NativeAsset>
          {!!nAd.body && (
            <NativeAsset assetType={NativeAssetType.BODY}>
              <Text style={styles.desc} numberOfLines={3}>
                {nAd.body}
              </Text>
            </NativeAsset>
          )}
          <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
            <View style={styles.ctaButton}>
              <Text style={styles.ctaText}>{nAd.callToAction || 'Learn More'}</Text>
              <Feather name="arrow-up-right" size={16} color="#1E1B4B" />
            </View>
          </NativeAsset>
        </View>
      </NativeAdView>
    );
  }

  // Path B: Sponsored Story Campaign Slide (Fallback / Expo Go / Web Preview)
  const camp = storyAd.campaign;
  if (!camp) return null;

  const advertiser = camp.advertiser_name || 'Fortaa Business';
  const initials = advertiser.slice(0, 2).toUpperCase();

  const handleSponsoredCta = () => {
    trackAdEventApi({
      eventType: 'click',
      source: 'sponsored',
      placement: 'story',
      campaignId: camp.id || null,
      userId: currentUserId,
    });
    navigateToAdTarget({
      targetUrl: camp.target_url,
      onNavigateTab,
      onBeforeNavigate: onCloseViewer,
    });
  };

  return (
    <View style={styles.root}>
      <LinearGradient colors={['#2E1065', '#1E0B4B', '#09031C']} style={StyleSheet.absoluteFill} />
      {!!camp.media_url && (
        <Image source={{ uri: camp.media_url }} style={styles.bgMedia} resizeMode="cover" />
      )}
      <LinearGradient
        colors={['rgba(9,3,28,0.75)', 'rgba(9,3,28,0.22)', 'rgba(9,3,28,0.92)']}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.topArea, { paddingTop: topPadding }]}>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
        </View>
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <LinearGradient colors={['#F59E0B', '#EC4899']} style={styles.avatarFallback}>
              <Text style={styles.avatarInit}>{initials}</Text>
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandName} numberOfLines={1}>
                {advertiser}
              </Text>
              <Text style={styles.sponsoredTag}>{camp.advertiser_badge || 'Sponsored'}</Text>
            </View>
          </View>
          <View style={styles.actionBtns}>
            <TouchableOpacity
              style={styles.skipBtn}
              onPress={() => {
                if (!completedRef.current) {
                  completedRef.current = true;
                  onSkipOrComplete?.();
                }
              }}
            >
              <Text style={styles.skipText}>Skip →</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeBtn} onPress={onCloseViewer}>
              <Feather name="x" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={[styles.bottomArea, { paddingBottom: bottomPadding }]}>
        <Text style={styles.headline}>{camp.headline || camp.title}</Text>
        {!!camp.description && <Text style={styles.desc}>{camp.description}</Text>}
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.ctaButton}
          onPress={handleSponsoredCta}
        >
          <Text style={styles.ctaText}>{camp.cta_text || 'Learn More'}</Text>
          <Feather name="arrow-up-right" size={16} color="#1E1B4B" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0F0728',
    justifyContent: 'space-between',
  },
  bgMedia: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.48,
  },
  topArea: {
    paddingHorizontal: 14,
    zIndex: 5,
  },
  progressTrack: {
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FDE68A',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandRow: {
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
  avatarInit: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  brandName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sponsoredTag: {
    color: '#FDE68A',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  actionBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  skipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
  },
  skipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeMediaWrap: {
    flex: 1,
    marginHorizontal: 16,
    marginVertical: 14,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  nativeMedia: {
    width: '100%',
    height: '100%',
  },
  bottomArea: {
    paddingHorizontal: 18,
    paddingTop: 16,
    zIndex: 5,
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 28,
    marginBottom: 8,
  },
  desc: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 18,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FBBF24',
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 999,
  },
  ctaText: {
    color: '#1E1B4B',
    fontSize: 14.5,
    fontWeight: '800',
  },
});
