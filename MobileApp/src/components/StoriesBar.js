import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  TouchableOpacity,
  FlatList,
  Dimensions,
  Image,
  Animated,
  TextInput,
  ActivityIndicator,
  Alert,
  Share,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeTopPadding, getSafeBottomPadding } from '../utils/safeArea';
import CreateStoryModal from './CreateStoryModal';
import StoryAdOverlay from './StoryAdOverlay';
import {
  getGoogleMobileAdsSdk,
  isAdMobNativeAvailable,
  resolveAdMobUnitId,
} from '../services/adMobBridge';
import {
  fetchStoriesApi,
  createStoryApi,
  recordStoryViewApi,
  toggleStoryLikeApi,
  voteStoryPollApi,
  uploadMediaApi,
  deleteStoryApi,
  fetchStoryViewersApi,
  replyStoryApi,
  getConversationsApi,
  sendMessageApi,
  getPublicAdConfigApi,
  trackAdEventApi,
} from '../services/api';

const { width, height } = Dimensions.get('window');
const STORY_SIZE = 68;

const GRADIENT_PRESETS = [
  ['#DC3AEE', '#5321E8'],
  ['#FF512F', '#DD2476'],
  ['#8E2DE2', '#4A00E0'],
  ['#11998E', '#38EF7D'],
  ['#F7971E', '#FFD200'],
  ['#00C9FF', '#92FE9D'],
];

function NativeStoryVideo({ uri, muted = false }) {
  const player = useVideoPlayer(uri || null, (p) => {
    if (p) {
      p.loop = true;
      p.volume = 1.0;
      p.muted = muted;
      try {
        p.play();
      } catch (e) {}
    }
  });

  useEffect(() => {
    if (!player) return undefined;
    try {
      player.volume = 1.0;
      player.muted = muted;
      player.play();
    } catch (e) {}
    return () => {
      try {
        player.pause();
      } catch (e) {}
    };
  }, [player, muted]);

  if (!player) return null;
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls={false}
      allowsPictureInPicture={false}
      surfaceType={Platform.OS === 'android' ? 'textureView' : undefined}
    />
  );
}

function WebStoryVideo({ uri, muted = false, onAutoplayMuted }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = 1.0;
    el.muted = muted;
    el.play?.().catch((err) => {
      if (err?.name === 'NotAllowedError' && !el.muted) {
        el.muted = true;
        el.play?.().catch(() => {});
        onAutoplayMuted?.();
      }
    });
  }, [uri, muted, onAutoplayMuted]);

  return (
    <video
      ref={videoRef}
      data-story-viewer="true"
      src={uri}
      autoPlay
      muted={muted}
      playsInline
      preload="auto"
      loop
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        position: 'absolute',
        top: 0,
        left: 0,
        backgroundColor: '#000',
      }}
    />
  );
}

export default function StoriesBar({
  user,
  onStoryModalOpenChange,
  onAuthorPress,
  onNavigateTab,
  refreshKey = 0,
}) {
  const insets = useSafeAreaInsets();
  const [storyGroups, setStoryGroups] = useState([]);
  const [loading, setLoading] = useState(false);

  // Active Story Viewer State
  const [activeGroupIndex, setActiveGroupIndex] = useState(null);
  const [activeStoryIndex, setActiveStoryIndex] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const [isStoryMuted, setIsStoryMuted] = useState(false);
  const [storyAutoplayBlocked, setStoryAutoplayBlocked] = useState(false);
  const userMutedStoryRef = useRef(false);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    if (Platform.OS !== 'web' || !storyAutoplayBlocked || typeof window === 'undefined') return;
    const unlock = () => {
      setStoryAutoplayBlocked(false);
      if (!userMutedStoryRef.current) setIsStoryMuted(false);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [storyAutoplayBlocked]);
  const [showHeartBurst, setShowHeartBurst] = useState(false);

  // Share Sheet States (Web Parity)
  const [showShareSheet, setShowShareSheet] = useState(false);
  const [shareContacts, setShareContacts] = useState([]);
  const [loadingShareContacts, setLoadingShareContacts] = useState(false);
  const [sharedStatus, setSharedStatus] = useState({});
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSendingReply, setIsSendingReply] = useState(false);

  // Owner Story Options & Viewers Sheet States (Screenshot 1 parity)
  const [showDeletePopover, setShowDeletePopover] = useState(false);
  const [showViewersSheet, setShowViewersSheet] = useState(false);
  const [viewersList, setViewersList] = useState([]);
  const [viewersLoading, setViewersLoading] = useState(false);
  const [viewersLikesCount, setViewersLikesCount] = useState(0);

  // Web-Mobile Parity Create Story Modal State
  const [createStoryModalOpen, setCreateStoryModalOpen] = useState(false);
  const [addStoryModalVisible, setAddStoryModalVisible] = useState(false);
  const [storyText, setStoryText] = useState('');
  const [pickedMedia, setPickedMedia] = useState(null);
  const [pickedMediaType, setPickedMediaType] = useState('photo'); // 'photo' | 'video'
  const [selectedGradientIndex, setSelectedGradientIndex] = useState(0);
  const [isPublishing, setIsPublishing] = useState(false);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const isPausedRef = useRef(false);
  const currentProgressRef = useRef(0);
  const storyGroupsRef = useRef(storyGroups);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [votingPoll, setVotingPoll] = useState(false);

  useEffect(() => {
    storyGroupsRef.current = storyGroups;
  }, [storyGroups]);

  // Story Ads State & Native AdMob Preloaders
  const [adBundle, setAdBundle] = useState({ config: null, campaigns: [] });
  const [activeStoryAd, setActiveStoryAd] = useState(null); // { nativeAd?, campaign?, nextGroupIndex }
  const groupsSinceAdRef = useRef(0);
  const lastStoryAdAtRef = useRef(0);
  const sponsoredCursorRef = useRef(0);
  const preloadedNativeAdRef = useRef(null);
  const interstitialRef = useRef(null);
  const interstitialLoadedRef = useRef(false);
  const pendingNextGroupRef = useRef(null);

  const preloadStoryNativeAd = (cfg) => {
    if (!isAdMobNativeAvailable()) return;
    const sdk = getGoogleMobileAdsSdk();
    if (!sdk?.NativeAd || preloadedNativeAdRef.current) return;
    const unitId = resolveAdMobUnitId({ format: 'native', placement: 'story', config: cfg });
    if (!unitId) return;

    sdk.NativeAd.createForAdRequest(unitId, { requestNonPersonalizedAdsOnly: false })
      .then((adInst) => {
        preloadedNativeAdRef.current = adInst;
        if (sdk.NativeAdEventType && adInst.addAdEventListener) {
          adInst.addAdEventListener(sdk.NativeAdEventType.IMPRESSION, () => {
            trackAdEventApi({
              eventType: 'impression',
              source: 'admob',
              placement: 'story',
              userId: user?.id,
            });
          });
          adInst.addAdEventListener(sdk.NativeAdEventType.CLICKED, () => {
            trackAdEventApi({
              eventType: 'click',
              source: 'admob',
              placement: 'story',
              userId: user?.id,
            });
          });
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    let mounted = true;
    let unsubLoaded = null;
    let unsubClosed = null;
    let unsubError = null;

    getPublicAdConfigApi().then((res) => {
      if (!mounted || !res?.config) return;
      setAdBundle(res);

      const cfg = res.config;
      if (!cfg.adsEnabled || !cfg.mobileAdsEnabled || !isAdMobNativeAvailable()) return;
      const sdk = getGoogleMobileAdsSdk();
      if (!sdk) return;

      if (cfg.storyAdMode !== 'interstitial') {
        preloadStoryNativeAd(cfg);
      }

      if (cfg.storyAdMode !== 'native_slide' && sdk.InterstitialAd && sdk.AdEventType) {
        const interId = resolveAdMobUnitId({
          format: 'interstitial',
          placement: 'story',
          config: cfg,
        });
        if (interId) {
          const inter = sdk.InterstitialAd.createForAdRequest(interId, {
            requestNonPersonalizedAdsOnly: false,
          });
          interstitialRef.current = inter;
          unsubLoaded = inter.addAdEventListener(sdk.AdEventType.LOADED, () => {
            interstitialLoadedRef.current = true;
          });
          unsubClosed = inter.addAdEventListener(sdk.AdEventType.CLOSED, () => {
            interstitialLoadedRef.current = false;
            inter.load();
            const targetIdx = pendingNextGroupRef.current;
            pendingNextGroupRef.current = null;
            if (targetIdx !== null && targetIdx < storyGroups.length) {
              setActiveGroupIndex(targetIdx);
              setActiveStoryIndex(0);
              startStoryProgress(targetIdx, 0);
            } else {
              handleCloseViewer();
            }
          });
          unsubError = inter.addAdEventListener(sdk.AdEventType.ERROR, () => {
            interstitialLoadedRef.current = false;
          });
          inter.load();
        }
      }
    });

    return () => {
      mounted = false;
      unsubLoaded?.();
      unsubClosed?.();
      unsubError?.();
      try {
        preloadedNativeAdRef.current?.destroy?.();
      } catch {
        // ignore
      }
      preloadedNativeAdRef.current = null;
    };
  }, [user?.id]);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => setKeyboardHeight(e?.endCoordinates?.height || 0)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardHeight(0)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Load real stories from backend
  const loadStories = async () => {
    try {
      setLoading(true);
      const groups = await fetchStoriesApi(user?.id || 0);
      setStoryGroups(groups);
    } catch (err) {
      console.warn('Load stories error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStories();
  }, [user?.id, user?.profile_visibility, refreshKey]);

  // Sync story viewer state to pause any background feed videos
  useEffect(() => {
    const isModalOpen = activeGroupIndex !== null || activeStoryAd !== null;
    if (onStoryModalOpenChange) {
      onStoryModalOpenChange(isModalOpen);
    }
    if (isModalOpen && Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        document.querySelectorAll('video').forEach((v) => {
          if (!v.closest('[data-story-viewer="true"]')) {
            v.pause();
          }
        });
      } catch (e) {}
    }
  }, [activeGroupIndex, activeStoryAd, onStoryModalOpenChange]);

  // Handle Opening a Story Group (starts at first unseen story like Instagram)
  const handleOpenGroup = (index) => {
    const targetGrp = storyGroups[index];
    const firstUnviewedIdx = targetGrp?.stories?.findIndex((s) => !s.is_viewed);
    const startIdx = firstUnviewedIdx !== undefined && firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0;
    setActiveGroupIndex(index);
    setActiveStoryIndex(startIdx);
    startStoryProgress(index, startIdx);
  };

  const startStoryProgress = (grpIdx, stIdx, startFrom = 0) => {
    progressAnim.setValue(startFrom);
    currentProgressRef.current = startFrom;
    isPausedRef.current = false;
    const grp = storyGroupsRef.current[grpIdx];
    const currentStory = grp?.stories[stIdx];

    if (currentStory && user?.id && startFrom === 0) {
      recordStoryViewApi(currentStory.id, user.id);
      setIsLiked(!!currentStory.is_liked);
      if (Number(currentStory.user_id) !== Number(user.id) && !currentStory.is_viewed) {
        setStoryGroups((prev) =>
          prev.map((g) => {
            if (!g.stories?.some((s) => Number(s.id) === Number(currentStory.id))) return g;
            const updatedStories = g.stories.map((s) =>
              Number(s.id) === Number(currentStory.id) ? { ...s, is_viewed: true } : s
            );
            const unviewedCount = updatedStories.filter((s) => !s.is_viewed).length;
            return {
              ...g,
              stories: updatedStories,
              hasUnviewed: unviewedCount > 0,
              unviewedCount,
            };
          })
        );
      }
    }

    const isVideoStory =
      currentStory?.media_type === 'video' ||
      (currentStory?.media_url &&
        (currentStory.media_url.endsWith('.mp4') ||
          currentStory.media_url.endsWith('.webm') ||
          currentStory.media_url.endsWith('.mov') ||
          currentStory.media_url.includes('/video/')));
    const totalMs = isVideoStory ? 15000 : 5000;
    const duration = Math.max(600, (1 - startFrom) * totalMs);
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: duration,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && !isPausedRef.current) {
        handleNextStory(grpIdx, stIdx);
      }
    });
  };

  const handleReplyFocus = () => {
    isPausedRef.current = true;
    progressAnim.stopAnimation((value) => {
      currentProgressRef.current = typeof value === 'number' ? value : 0;
    });
  };

  const handleReplyBlur = () => {
    if (replyText.trim().length === 0 && activeGroupIndex !== null) {
      isPausedRef.current = false;
      const resumeFrom = currentProgressRef.current || 0;
      startStoryProgress(activeGroupIndex, activeStoryIndex, resumeFrom);
    }
  };

  const finishActiveStoryAd = () => {
    const adObj = activeStoryAd;
    setActiveStoryAd(null);
    if (adObj?.nativeAd?.destroy) {
      try {
        adObj.nativeAd.destroy();
      } catch {
        // ignore
      }
      preloadStoryNativeAd(adBundle?.config);
    }

    const nextIdx = adObj?.nextGroupIndex;
    if (typeof nextIdx === 'number' && nextIdx < storyGroups.length) {
      setActiveGroupIndex(nextIdx);
      setActiveStoryIndex(0);
      startStoryProgress(nextIdx, 0);
    } else {
      handleCloseViewer();
    }
  };

  const handleNextStory = (grpIdx = activeGroupIndex, stIdx = activeStoryIndex) => {
    if (activeStoryAd) {
      finishActiveStoryAd();
      return;
    }

    progressAnim.stopAnimation();
    const groups = storyGroupsRef.current || [];
    const grp = groups[grpIdx];
    if (stIdx + 1 < (grp?.stories?.length || 0)) {
      setActiveStoryIndex(stIdx + 1);
      startStoryProgress(grpIdx, stIdx + 1);
    } else if (grpIdx + 1 < groups.length) {
      const nextGroupIdx = grpIdx + 1;
      const cfg = adBundle?.config;
      const storyCampaigns = (adBundle?.campaigns || []).filter(
        (c) =>
          c &&
          c.is_active !== false &&
          ['story', 'both'].includes(c.placement || 'both') &&
          ['all', 'mobile'].includes(c.platform || 'all')
      );

      groupsSinceAdRef.current += 1;
      const interval = Math.max(1, Number(cfg?.storyAdInterval) || 3);
      const cooldownMs = Math.max(10, Number(cfg?.storyAdCooldownSec) || 60) * 1000;
      const cooldownReady = Date.now() - lastStoryAdAtRef.current >= cooldownMs;

      if (
        cfg?.adsEnabled &&
        cfg?.mobileAdsEnabled &&
        groupsSinceAdRef.current >= interval &&
        cooldownReady
      ) {
        const mode = cfg.storyAdMode || 'hybrid';

        if (
          mode === 'interstitial' &&
          interstitialLoadedRef.current &&
          interstitialRef.current
        ) {
          groupsSinceAdRef.current = 0;
          lastStoryAdAtRef.current = Date.now();
          pendingNextGroupRef.current = nextGroupIdx;
          trackAdEventApi({
            eventType: 'impression',
            source: 'admob',
            placement: 'story',
            userId: user?.id,
          });
          try {
            interstitialRef.current.show();
            return;
          } catch {
            pendingNextGroupRef.current = null;
          }
        }

        if (mode !== 'interstitial' && preloadedNativeAdRef.current) {
          const pickedNative = preloadedNativeAdRef.current;
          preloadedNativeAdRef.current = null;
          groupsSinceAdRef.current = 0;
          lastStoryAdAtRef.current = Date.now();
          setActiveStoryAd({ nativeAd: pickedNative, nextGroupIndex: nextGroupIdx });
          return;
        }

        if (
          mode === 'hybrid' &&
          interstitialLoadedRef.current &&
          interstitialRef.current
        ) {
          groupsSinceAdRef.current = 0;
          lastStoryAdAtRef.current = Date.now();
          pendingNextGroupRef.current = nextGroupIdx;
          trackAdEventApi({
            eventType: 'impression',
            source: 'admob',
            placement: 'story',
            userId: user?.id,
          });
          try {
            interstitialRef.current.show();
            return;
          } catch {
            pendingNextGroupRef.current = null;
          }
        }

        if (storyCampaigns.length > 0) {
          const pickedCamp =
            storyCampaigns[sponsoredCursorRef.current % storyCampaigns.length];
          sponsoredCursorRef.current += 1;
          groupsSinceAdRef.current = 0;
          lastStoryAdAtRef.current = Date.now();
          setActiveStoryAd({ campaign: pickedCamp, nextGroupIndex: nextGroupIdx });
          return;
        }
      }

      setActiveGroupIndex(nextGroupIdx);
      setActiveStoryIndex(0);
      startStoryProgress(nextGroupIdx, 0);
    } else {
      handleCloseViewer();
    }
  };

  const handlePrevStory = () => {
    progressAnim.stopAnimation();
    if (activeStoryIndex > 0) {
      setActiveStoryIndex(activeStoryIndex - 1);
      startStoryProgress(activeGroupIndex, activeStoryIndex - 1);
    } else if (activeGroupIndex > 0) {
      const prevGrp = storyGroups[activeGroupIndex - 1];
      const lastIdx = (prevGrp?.stories?.length || 1) - 1;
      setActiveGroupIndex(activeGroupIndex - 1);
      setActiveStoryIndex(lastIdx);
      startStoryProgress(activeGroupIndex - 1, lastIdx);
    } else {
      startStoryProgress(activeGroupIndex, 0);
    }
  };

  const handleCloseViewer = () => {
    progressAnim.stopAnimation();
    if (activeStoryAd?.nativeAd?.destroy) {
      try {
        activeStoryAd.nativeAd.destroy();
      } catch {
        // ignore
      }
      preloadStoryNativeAd(adBundle?.config);
    }
    setActiveStoryAd(null);
    setActiveGroupIndex(null);
    setActiveStoryIndex(0);
    setShowDeletePopover(false);
    setShowViewersSheet(false);
    setStoryGroups((prev) => {
      const next = [...prev];
      const selfId = Number(user?.id || 0);
      next.sort((a, b) => {
        if (selfId && Number(a.userId) === selfId) return -1;
        if (selfId && Number(b.userId) === selfId) return 1;
        if (a.hasUnviewed && !b.hasUnviewed) return -1;
        if (!a.hasUnviewed && b.hasUnviewed) return 1;
        return new Date(b.latestCreatedAt) - new Date(a.latestCreatedAt);
      });
      return next;
    });
    if (onStoryModalOpenChange) {
      onStoryModalOpenChange(false);
    }
  };

  // Direct gallery picker on + tap (Instagram-style: instant publish)
  const handleDirectGalleryStory = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'Please allow gallery access to upload stories.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const isVideo =
          asset.type === 'video' ||
          /\.(mp4|m4v|webm|mov|mkv|avi|3gp)(\?.*)?$/i.test(asset.uri || '');

        if (isVideo && asset.fileSize && asset.fileSize > 100 * 1024 * 1024) {
          Alert.alert('Video Too Large', 'Please pick a video smaller than 100MB.');
          return;
        }

        setIsPublishing(true);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.alert('Uploading Story ⏳\nYour story is publishing...');
        } else {
          Alert.alert('Uploading Story ⏳', 'Your story is publishing...');
        }

        const uploadedUrl = await uploadMediaApi(
          asset.uri,
          isVideo,
          'stories',
          { fileName: asset.fileName || null, mimeType: asset.mimeType || null },
          { throwOnError: true }
        );

        await createStoryApi({
          userId: user?.id || null,
          mediaType: isVideo ? 'video' : 'photo',
          mediaUrl: uploadedUrl,
          textContent: null,
          backgroundStyle: null,
        });

        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.alert('Story Live! ✨\nYour story is live for 24 hours.');
        } else {
          Alert.alert('Story Live! ✨', 'Your story is live for 24 hours.');
        }

        await loadStories();
      }
    } catch (err) {
      console.warn('Gallery picker error:', err);
      Alert.alert('Upload Failed', err?.message || 'Unable to upload story. Please try again.');
    } finally {
      setIsPublishing(false);
    }
  };

  // Open Story Viewers Bottom Sheet (Screenshot 1)
  const handleOpenStoryViews = async () => {
    progressAnim.stopAnimation();
    setShowViewersSheet(true);
    setViewersLoading(true);
    const grp = storyGroups[activeGroupIndex];
    const curStory = grp?.stories[activeStoryIndex];
    if (!curStory?.id) {
      setViewersLoading(false);
      return;
    }
    try {
      const viewers = await fetchStoryViewersApi(curStory.id);
      setViewersList(Array.isArray(viewers) ? viewers : []);
      setViewersLikesCount(viewers.likesCount || (Array.isArray(viewers) ? viewers.filter((v) => v.has_liked).length : 0));
    } catch (err) {
      console.warn('Load story viewers error:', err);
      setViewersList([]);
    } finally {
      setViewersLoading(false);
    }
  };

  // Delete Story Handler (Web + Mobile)
  const handleDeleteCurrentStory = () => {
    setShowDeletePopover(false);
    const grp = storyGroups[activeGroupIndex];
    const curStory = grp?.stories[activeStoryIndex];
    if (!curStory?.id || !user?.id) return;

    const performDelete = async () => {
      try {
        await deleteStoryApi(curStory.id, user.id);
        handleCloseViewer();
        loadStories();
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.alert) {
          window.alert('Your story has been deleted successfully.');
        } else {
          Alert.alert('Story Deleted', 'Your story has been deleted successfully.');
        }
      } catch (err) {
        console.warn('Delete story error:', err);
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.confirm) {
      if (window.confirm('Are you sure you want to delete this story?')) {
        performDelete();
      }
      return;
    }

    Alert.alert('Delete Story', 'Are you sure you want to delete this story?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: performDelete },
    ]);
  };

  // Vote on Interactive Poll Story
  const handleVoteStoryPoll = async (optionId) => {
    const grp = storyGroups[activeGroupIndex];
    const currentStory = grp?.stories[activeStoryIndex];
    if (!currentStory || !optionId || votingPoll) return;

    if (!user?.id) {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.alert) {
        window.alert('Please sign in to vote on this poll.');
      } else {
        Alert.alert('Sign In Required', 'Please sign in to vote on this poll.');
      }
      return;
    }

    setVotingPoll(true);
    try {
      const updatedPoll = await voteStoryPollApi(currentStory.id, optionId, user.id);
      if (updatedPoll) {
        setStoryGroups((prev) =>
          prev.map((g, gIdx) => {
            if (gIdx !== activeGroupIndex) return g;
            return {
              ...g,
              stories: g.stories.map((st, sIdx) =>
                sIdx === activeStoryIndex
                  ? { ...st, poll_data: updatedPoll, user_poll_vote: optionId }
                  : st
              ),
            };
          })
        );
      }
    } catch (err) {
      console.warn('Vote story poll error:', err);
    } finally {
      setVotingPoll(false);
    }
  };

  const handleToggleLike = async () => {
    const grp = storyGroups[activeGroupIndex];
    const currentStory = grp?.stories[activeStoryIndex];
    if (!currentStory) return;

    if (!user?.id) {
      Alert.alert('Sign In Required', 'Please sign in to like this story.');
      return;
    }

    const nextLiked = !isLiked;
    setIsLiked(nextLiked);

    if (nextLiked) {
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 900);
    }

    try {
      await toggleStoryLikeApi(currentStory.id, user.id);
    } catch (err) {
      console.warn('Like story error:', err);
    }
  };

  const handleOpenShareSheet = async () => {
    progressAnim.stopAnimation();
    setShowShareSheet(true);
    setLoadingShareContacts(true);
    setCopiedLink(false);

    try {
      if (user?.id) {
        const convs = await getConversationsApi(user.id);
        setShareContacts(Array.isArray(convs) ? convs.slice(0, 10) : []);
      }
    } catch (err) {
      console.warn('Failed to load share contacts:', err);
    } finally {
      setLoadingShareContacts(false);
    }
  };

  const handleCloseShareSheet = () => {
    setShowShareSheet(false);
    startStoryProgress(activeGroupIndex, activeStoryIndex);
  };

  const handleNativeAppShare = async () => {
    const grp = storyGroups[activeGroupIndex];
    const authorName = grp?.userName || 'Leader';

    try {
      await Share.share({
        title: `${authorName}'s Story on Fortaa`,
        message: `Check out ${authorName}'s story on Fortaa!\nhttps://fortaa.com/dashboard`,
      });
    } catch (err) {
      console.warn('Native share error:', err);
    }
  };

  const handleCopyStoryLink = () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText('https://fortaa.com/dashboard');
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleShareToContact = async (contact) => {
    const contactId = contact.user_id || contact.id;
    if (!contactId || sharedStatus[contactId] || !user?.id) return;

    const grp = storyGroups[activeGroupIndex];
    const currentStory = grp?.stories[activeStoryIndex];

    try {
      const msgText = `Shared ${grp?.userName || 'Leader'}'s story with you! 🌟`;
      const attachment = {
        type: 'story_share',
        storyId: currentStory.id,
        mediaType: currentStory.media_type,
        mediaUrl: currentStory.media_url,
        authorName: grp?.userName,
        authorAvatar: grp?.userAvatar,
      };

      await sendMessageApi({
        senderId: user.id,
        receiverId: contactId,
        text: msgText,
        attachment,
      });

      setSharedStatus((prev) => ({ ...prev, [contactId]: true }));
    } catch (err) {
      console.warn('Failed to share to contact:', err);
    }
  };

  const handleSendReply = async () => {
    const textToSend = replyText.trim();
    const grp = storyGroups[activeGroupIndex];
    const currentStory = grp?.stories[activeStoryIndex];
    const targetUserId = currentStory?.user_id || grp?.userId;

    if (!textToSend || !user?.id || !targetUserId || isSendingReply) return;

    setIsSendingReply(true);
    try {
      await replyStoryApi(currentStory.id, {
        senderId: user.id,
        receiverId: targetUserId,
        text: textToSend,
      });
      setReplyText('');
      Keyboard.dismiss();
      isPausedRef.current = false;
      Alert.alert('Reply Sent 💬', `Sent to ${grp?.userName || 'Leader'}!`);
      handleNextStory(activeGroupIndex, activeStoryIndex);
    } catch (err) {
      console.warn('Send story reply error:', err);
    } finally {
      setIsSendingReply(false);
    }
  };

  // Add Story - Pick photo or video from phone
  const handlePickMediaForStory = async (type) => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission Denied', 'Please allow gallery access to upload stories.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: type === 'video' ? ['videos'] : ['images'],
        allowsEditing: type === 'image',
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (type === 'video' && asset.fileSize && asset.fileSize > 100 * 1024 * 1024) {
          Alert.alert('Video Too Large', 'Please pick a video smaller than 100MB.');
          return;
        }
        setPickedMedia(asset.uri);
        setPickedMediaType(type);
      }
    } catch (err) {
      console.warn('Picker error:', err);
    }
  };

  // Publish Story to Backend
  const handlePublishStory = async () => {
    if (!storyText.trim() && !pickedMedia) {
      Alert.alert('Empty Story', 'Please type something or pick a photo/video.');
      return;
    }

    try {
      setIsPublishing(true);

      let mediaUrl = null;
      if (pickedMedia) {
        mediaUrl = await uploadMediaApi(
          pickedMedia,
          pickedMediaType === 'video',
          'stories',
          null,
          { throwOnError: true }
        );
        if (!mediaUrl || !String(mediaUrl).startsWith('http')) {
          throw new Error('Could not upload story media to the server. Please try again.');
        }
      }

      const grad = GRADIENT_PRESETS[selectedGradientIndex];
      const backgroundStyle = `linear-gradient(135deg, ${grad[0]}, ${grad[1]})`;

      await createStoryApi({
        userId: user?.id || null,
        mediaType: pickedMedia ? pickedMediaType : 'text',
        mediaUrl: mediaUrl || null,
        textContent: storyText.trim() || null,
        backgroundStyle,
      });

      Alert.alert('Story Published! ✨', 'Your story is live for 24 hours.');
      setAddStoryModalVisible(false);
      setStoryText('');
      setPickedMedia(null);
      loadStories();
    } catch (err) {
      console.warn('Publish story error:', err);
      Alert.alert('Failed to publish story', err.message || 'Server error');
    } finally {
      setIsPublishing(false);
    }
  };

  const userInitial = (user?.name || 'Y')[0].toUpperCase();
  const myAvatar = user?.avatarUrl || user?.avatar_url;
  const myGroupIndex = storyGroups.findIndex((g) => Number(g.userId) === Number(user?.id));
  const myStories = myGroupIndex !== -1 ? storyGroups[myGroupIndex]?.stories || [] : [];
  const myHasUnviewed = myStories.some((s) => !s.is_viewed);

  // Active Story Group and current story item
  const currentGroup = activeGroupIndex !== null ? storyGroups[activeGroupIndex] : null;
  const currentStory = currentGroup?.stories[activeStoryIndex];

  return (
    <>
      <FlatList
        horizontal
        data={[{ isAdd: true, id: 'add_btn' }, ...storyGroups]}
        keyExtractor={(item, index) => item.id || (item.userId ? `user_${item.userId}` : String(index))}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.storiesContainer}
        style={styles.storiesList}
        renderItem={({ item, index }) => {
          if (item.isAdd) {
            return (
              <TouchableOpacity
                style={styles.storyItem}
                onPress={() => {
                  if (myGroupIndex !== -1) {
                    handleOpenGroup(myGroupIndex);
                  } else {
                    setCreateStoryModalOpen(true);
                  }
                }}
                activeOpacity={0.85}
              >
                <View style={styles.storyAvatarWrap}>
                  <LinearGradient
                    colors={
                      myStories.length > 0
                        ? myHasUnviewed
                          ? ['#FEDA75', '#FA7E1E', '#D62976', '#962FBF', '#4F5BD5']
                          : ['#CBD5E1', '#CBD5E1']
                        : ['#E2E8F0', '#E2E8F0']
                    }
                    start={{ x: 0, y: 1 }}
                    end={{ x: 1, y: 0 }}
                    style={[
                      styles.storyRainbowRing,
                      !(myStories.length > 0 && myHasUnviewed) && styles.storyViewedRing,
                    ]}
                  >
                    <View style={styles.storyAvatarWhiteGap}>
                      {myAvatar ? (
                        <Image source={{ uri: myAvatar }} style={styles.storyCircleAvatarImg} />
                      ) : (
                        <LinearGradient colors={['#DC3AEE', '#5321E8']} style={styles.storyCircleAvatarFallback}>
                          <Text style={styles.storyCardInitial}>{userInitial}</Text>
                        </LinearGradient>
                      )}
                    </View>
                  </LinearGradient>
                  <TouchableOpacity
                    style={styles.storyAddBadge}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      setCreateStoryModalOpen(true);
                    }}
                    activeOpacity={0.8}
                  >
                    <Feather name="plus" size={12} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
                <Text style={styles.storyItemLabel} numberOfLines={1}>
                  Your story
                </Text>
              </TouchableOpacity>
            );
          }

          const realIndex = index - 1;
          if (user?.id && Number(item.userId) === Number(user.id)) return null;

          const unviewedCount = (item.stories || []).filter((s) => !s.is_viewed).length;
          const hasUnviewed = unviewedCount > 0;
          const displayName = item.userUsername || item.userName || 'Leader';

          return (
            <TouchableOpacity
              style={styles.storyItem}
              onPress={() => handleOpenGroup(realIndex)}
              activeOpacity={0.85}
            >
              <View style={styles.storyAvatarWrap}>
                <LinearGradient
                  colors={
                    hasUnviewed
                      ? ['#FEDA75', '#FA7E1E', '#D62976', '#962FBF', '#4F5BD5']
                      : ['#CBD5E1', '#CBD5E1']
                  }
                  start={{ x: 0, y: 1 }}
                  end={{ x: 1, y: 0 }}
                  style={[
                    styles.storyRainbowRing,
                    !hasUnviewed && styles.storyViewedRing,
                  ]}
                >
                  <View style={styles.storyAvatarWhiteGap}>
                    {item.userAvatar ? (
                      <Image source={{ uri: item.userAvatar }} style={styles.storyCircleAvatarImg} />
                    ) : (
                      <LinearGradient
                        colors={['#6220FE', '#8B17F8']}
                        style={styles.storyCircleAvatarFallback}
                      >
                        <Text style={styles.storyCardInitialRinged}>
                          {(item.userName || 'U')[0].toUpperCase()}
                        </Text>
                      </LinearGradient>
                    )}
                  </View>
                </LinearGradient>
              </View>
              <Text
                style={[
                  styles.storyItemLabel,
                  hasUnviewed ? styles.storyItemLabelUnviewed : styles.storyItemLabelViewed,
                ]}
                numberOfLines={1}
              >
                {displayName}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      {/* ─── INSTAGRAM-LIKE STORY VIEWER MODAL ─── */}
      <Modal
        visible={activeGroupIndex !== null || activeStoryAd !== null}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={handleCloseViewer}
      >
        {activeStoryAd ? (
          <StoryAdOverlay
            storyAd={activeStoryAd}
            topPadding={getSafeTopPadding(insets, 14)}
            bottomPadding={getSafeBottomPadding(insets, 20)}
            currentUserId={user?.id}
            onSkipOrComplete={finishActiveStoryAd}
            onCloseViewer={handleCloseViewer}
            onNavigateTab={onNavigateTab}
          />
        ) : (
          currentGroup && currentStory && (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'web' ? undefined : 'padding'}
            style={styles.viewerContainer}
          >
            {/* Story Background / Media */}
            {currentStory.media_url ? (
              currentStory.media_type === 'video' ||
              /\.(mp4|m4v|webm|mov|mkv|3gp)(\?.*)?$/i.test(currentStory.media_url) ||
              currentStory.media_url.includes('/video/') ? (
                Platform.OS === 'web' ? (
                  <WebStoryVideo
                    key={String(currentStory.id || currentStory.media_url)}
                    uri={currentStory.media_url}
                    muted={isStoryMuted}
                    onAutoplayMuted={() => {
                      setIsStoryMuted(true);
                      if (!userMutedStoryRef.current) setStoryAutoplayBlocked(true);
                    }}
                  />
                ) : (
                  <NativeStoryVideo
                    key={String(currentStory.id || currentStory.media_url)}
                    uri={currentStory.media_url}
                    muted={isStoryMuted}
                  />
                )
              ) : (
                <Image
                  key={String(currentStory.id || currentStory.media_url)}
                  source={{ uri: currentStory.media_url }}
                  style={styles.viewerMediaBg}
                  resizeMode="contain"
                />
              )
            ) : (
              <LinearGradient
                colors={GRADIENT_PRESETS[activeGroupIndex % GRADIENT_PRESETS.length]}
                style={styles.viewerMediaBg}
              >
                {currentStory.media_type !== 'poll' && currentStory.text_content ? (
                  <View style={styles.viewerTextCenter}>
                    <Text style={styles.viewerBigText}>{currentStory.text_content}</Text>
                  </View>
                ) : null}
              </LinearGradient>
            )}

            {/* Dark gradient overlay on top for contrast */}
            <LinearGradient
              colors={['rgba(0,0,0,0.65)', 'transparent']}
              style={styles.topVignette}
            />

            {/* Tap areas for Prev / Next */}
            <TouchableOpacity
              style={styles.tapAreaLeft}
              onPress={handlePrevStory}
              activeOpacity={1}
            />
            <TouchableOpacity
              style={styles.tapAreaRight}
              onPress={() => handleNextStory()}
              activeOpacity={1}
            />

            {/* Interactive Poll Story Overlay (above tap areas so options are clickable) */}
            {!currentStory.media_url && currentStory.media_type === 'poll' && currentStory.poll_data && (
              <View style={styles.pollViewerWrap} pointerEvents="box-none">
                <View style={styles.pollCard}>
                  <Text style={styles.pollQuestion}>
                    {currentStory.poll_data.question || currentStory.text_content || 'Poll'}
                  </Text>
                  <View style={styles.pollOptionsList}>
                    {(currentStory.poll_data.options || []).map((opt) => {
                      const totalVotes = Number(currentStory.poll_data.totalVotes || 0);
                      const votes = Number(opt.votes || 0);
                      const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
                      const isVoted = Number(currentStory.user_poll_vote) === Number(opt.id);
                      const hasVotedAny = Boolean(currentStory.user_poll_vote);
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          style={[styles.pollOptionBtn, isVoted && styles.pollOptionBtnVoted]}
                          activeOpacity={0.85}
                          disabled={votingPoll}
                          onPress={() => handleVoteStoryPoll(opt.id)}
                        >
                          {hasVotedAny && (
                            <View
                              style={[
                                styles.pollFillBar,
                                { width: `${pct}%`, backgroundColor: isVoted ? 'rgba(99,102,241,0.28)' : 'rgba(148,163,184,0.2)' },
                              ]}
                            />
                          )}
                          <Text style={[styles.pollOptionText, isVoted && { color: '#4338CA', fontWeight: '800' }]}>
                            {opt.text}
                          </Text>
                          {hasVotedAny && (
                            <Text style={styles.pollPctText}>
                              {pct}%{isVoted ? ' ✓' : ''}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <Text style={styles.pollTotalVotes}>
                    {Number(currentStory.poll_data.totalVotes || 0)} votes
                  </Text>
                </View>
              </View>
            )}

            {/* Top Progress Bars (1 per story in group) */}
            <View style={[styles.progressRow, { paddingTop: getSafeTopPadding(insets, 8) }]}>
              {currentGroup.stories.map((st, i) => {
                let fillStyle = {};
                if (i < activeStoryIndex) fillStyle = { width: '100%' };
                else if (i === activeStoryIndex) {
                  fillStyle = {
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%'],
                    }),
                  };
                } else fillStyle = { width: '0%' };

                return (
                  <View key={st.id || i} style={styles.progressBarBg}>
                    <Animated.View style={[styles.progressBarFill, fillStyle]} />
                  </View>
                );
              })}
            </View>

            {/* Author Header (Tap avatar/name to open user profile) */}
            <View style={styles.viewerHeader}>
              <TouchableOpacity
                style={styles.authorRow}
                activeOpacity={0.8}
                onPress={() => {
                  const targetAuthor = {
                    id: currentGroup.userId,
                    name: currentGroup.userName,
                    avatar_url: currentGroup.userAvatar,
                  };
                  handleCloseViewer();
                  if (onAuthorPress && targetAuthor.id) {
                    setTimeout(() => {
                      onAuthorPress(targetAuthor);
                    }, 120);
                  }
                }}
              >
                <View style={styles.authorAvatar}>
                  {currentGroup.userAvatar ? (
                    <Image source={{ uri: currentGroup.userAvatar }} style={styles.authorAvatarImg} />
                  ) : (
                    <Text style={styles.authorInitial}>
                      {(currentGroup.userName || 'U')[0].toUpperCase()}
                    </Text>
                  )}
                </View>
                <View>
                  <Text style={styles.authorName}>{currentGroup.userName}</Text>
                  <Text style={styles.authorTime}>
                    {currentStory.created_at ? new Date(currentStory.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                  </Text>
                </View>
              </TouchableOpacity>

              <View style={styles.viewerHeaderRight}>
                {(currentStory.media_type === 'video' ||
                  /\.(mp4|m4v|webm|mov|mkv|3gp)(\?.*)?$/i.test(currentStory.media_url || '')) && (
                  <TouchableOpacity
                    onPress={() =>
                      setIsStoryMuted((prev) => {
                        const next = !prev;
                        userMutedStoryRef.current = next;
                        if (next) setStoryAutoplayBlocked(false);
                        return next;
                      })
                    }
                    style={styles.viewerHeaderIconBtn}
                    activeOpacity={0.8}
                  >
                    <Feather name={isStoryMuted ? 'volume-x' : 'volume-2'} size={19} color="#fff" />
                  </TouchableOpacity>
                )}
                {!(user?.id && Number(currentGroup.userId) === Number(user.id)) && (
                  <TouchableOpacity
                    onPress={handleOpenShareSheet}
                    style={styles.viewerHeaderIconBtn}
                    activeOpacity={0.8}
                  >
                    <Feather name="share-2" size={20} color="#fff" />
                  </TouchableOpacity>
                )}

                {user?.id && Number(currentGroup.userId) === Number(user.id) && (
                  <>
                    <TouchableOpacity
                      onPress={() => {
                        handleCloseViewer();
                        setTimeout(() => setCreateStoryModalOpen(true), 320);
                      }}
                      style={styles.viewerHeaderIconBtn}
                      activeOpacity={0.8}
                    >
                      <Feather name="plus-circle" size={20} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setShowDeletePopover((prev) => !prev)}
                      style={styles.viewerHeaderIconBtn}
                      activeOpacity={0.8}
                    >
                      <Feather name="more-horizontal" size={22} color="#fff" />
                    </TouchableOpacity>
                  </>
                )}
                <TouchableOpacity onPress={handleCloseViewer} style={styles.viewerHeaderIconBtn}>
                  <Feather name="x" size={22} color="#fff" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Heart Burst Center Overlay on Like (Web Parity) */}
            {showHeartBurst && (
              <View style={styles.heartBurstOverlay} pointerEvents="none">
                <Ionicons name="heart" size={96} color="#FF0055" />
              </View>
            )}

            {/* White Delete Story Popover Pill (Screenshot 1) */}
            {showDeletePopover && user?.id && Number(currentGroup.userId) === Number(user.id) && (
              <TouchableOpacity
                style={styles.deleteStoryPopover}
                onPress={handleDeleteCurrentStory}
                activeOpacity={0.9}
              >
                <Feather name="trash-2" size={14} color="#EF4444" />
                <Text style={styles.deleteStoryPopoverText}>Delete Story</Text>
              </TouchableOpacity>
            )}

            {/* If story has overlay text on top of media */}
            {currentStory.media_url && currentStory.text_content && (
              <View style={styles.captionBox}>
                <Text style={styles.captionText}>{currentStory.text_content}</Text>
              </View>
            )}

            {/* Bottom Bar: Owner views badge (Image 2 Parity) vs Viewer reply & like */}
            {user?.id && Number(currentGroup.userId) === Number(user.id) ? (
              <View style={[styles.ownerBottomBar, { bottom: getSafeBottomPadding(insets, 14) }]}>
                <TouchableOpacity
                  style={styles.viewsBadgePill}
                  onPress={handleOpenStoryViews}
                  activeOpacity={0.85}
                >
                  <Feather name="eye" size={13} color="#FFFFFF" />
                  <Text style={styles.viewsBadgeText}>
                    {currentStory.views_count || currentStory.viewers_count || 0} views
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View
                style={[
                  styles.bottomBar,
                  {
                    bottom:
                      keyboardHeight > 0
                        ? keyboardHeight + 12
                        : getSafeBottomPadding(insets, 14),
                  },
                ]}
              >
                <View style={styles.replyInputWrap}>
                  <TextInput
                    style={styles.replyInput}
                    placeholder={`Reply to ${currentGroup.userName.split(' ')[0]}...`}
                    placeholderTextColor="rgba(255,255,255,0.7)"
                    value={replyText}
                    onChangeText={setReplyText}
                    onFocus={handleReplyFocus}
                    onBlur={handleReplyBlur}
                    onSubmitEditing={handleSendReply}
                  />
                  {replyText.trim().length > 0 && (
                    <TouchableOpacity onPress={handleSendReply} disabled={isSendingReply}>
                      {isSendingReply ? (
                        <ActivityIndicator size="small" color="#5321E8" />
                      ) : (
                        <Feather name="send" size={18} color="#5321E8" />
                      )}
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity
                  style={styles.heartBtn}
                  onPress={handleToggleLike}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={isLiked ? 'heart' : 'heart-outline'}
                    size={26}
                    color={isLiked ? '#FF0055' : '#FFFFFF'}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.shareBtn}
                  onPress={handleOpenShareSheet}
                  activeOpacity={0.8}
                >
                  <Feather name="send" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            )}
          </KeyboardAvoidingView>
          )
        )}
      </Modal>

      {/* ─── STORY VIEWS BOTTOM SHEET MODAL (Screenshot 1) ─── */}
      <Modal
        visible={showViewersSheet}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setShowViewersSheet(false);
          startStoryProgress(activeGroupIndex, activeStoryIndex);
        }}
      >
        <TouchableOpacity
          style={styles.viewersBackdrop}
          activeOpacity={1}
          onPress={() => {
            setShowViewersSheet(false);
            startStoryProgress(activeGroupIndex, activeStoryIndex);
          }}
        />
        <View style={[styles.viewersSheetContainer, { paddingBottom: getSafeBottomPadding(insets, 10) }]}>
          <View style={styles.viewersDragHandle} />

          <View style={styles.viewersHeader}>
            <View style={styles.viewersHeaderLeft}>
              <Feather name="eye" size={16} color="#5321E8" />
              <Text style={styles.viewersTitle}>Story Views</Text>
              <View style={styles.viewersCountPill}>
                <Text style={styles.viewersCountText}>{viewersList.length}</Text>
              </View>
              {viewersLikesCount > 0 && (
                <View style={[styles.viewersCountPill, { backgroundColor: '#FEE2E2', marginLeft: 4 }]}>
                  <Ionicons name="heart" size={11} color="#EF4444" />
                  <Text style={[styles.viewersCountText, { color: '#EF4444', marginLeft: 3 }]}>{viewersLikesCount}</Text>
                </View>
              )}
            </View>
            <TouchableOpacity
              onPress={() => {
                setShowViewersSheet(false);
                startStoryProgress(activeGroupIndex, activeStoryIndex);
              }}
              style={{ padding: 4 }}
            >
              <Feather name="x" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {viewersLoading ? (
            <View style={styles.viewersLoadingBox}>
              <ActivityIndicator size="small" color="#5321E8" />
              <Text style={styles.viewersLoadingText}>Loading viewers...</Text>
            </View>
          ) : viewersList.length === 0 ? (
            <View style={styles.noViewersBox}>
              <Feather name="users" size={32} color="#CBD5E1" />
              <Text style={styles.noViewersTitle}>No views yet</Text>
              <Text style={styles.noViewersSub}>
                When leaders view your story, they will appear here.
              </Text>
            </View>
          ) : (
            <FlatList
              data={viewersList}
              keyExtractor={(item, index) => item.id || item.viewer_id || String(index)}
              style={styles.viewersList}
              renderItem={({ item }) => {
                let timeLabel = '';
                if (item.viewed_at) {
                  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(item.viewed_at).getTime()) / 60000));
                  if (diffMin < 1) timeLabel = 'Just now';
                  else if (diffMin < 60) timeLabel = `${diffMin}m ago`;
                  else if (diffMin < 1440) timeLabel = `${Math.floor(diffMin / 60)}h ago`;
                  else timeLabel = `${Math.floor(diffMin / 1440)}d ago`;
                }
                return (
                  <View style={styles.viewerItemRow}>
                    <View style={styles.viewerItemLeft}>
                      {item.viewer_avatar || item.avatar_url ? (
                        <Image
                          source={{ uri: item.viewer_avatar || item.avatar_url }}
                          style={styles.viewerItemAvatar}
                        />
                      ) : (
                        <LinearGradient
                          colors={['#DC3AEE', '#5321E8']}
                          style={styles.viewerItemFallbackAvatar}
                        >
                          <Text style={styles.viewerItemInitial}>
                            {(item.viewer_name || item.name || 'U')[0].toUpperCase()}
                          </Text>
                        </LinearGradient>
                      )}
                      <View style={styles.viewerItemMeta}>
                        <View style={styles.viewerNameRow}>
                          <Text style={styles.viewerItemName} numberOfLines={1}>
                            {item.viewer_name || item.name || 'Fortaa Leader'}
                          </Text>
                          {item.has_liked && (
                            <View style={styles.viewerLikedPill}>
                              <Ionicons name="heart" size={10} color="#EF4444" />
                              <Text style={styles.viewerLikedPillText}>Liked</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.viewerItemRole} numberOfLines={1}>
                          {item.viewer_role || item.role || item.designation || 'Leader'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.viewerItemRight}>
                      {item.has_liked && (
                        <Ionicons name="heart" size={16} color="#FF2D55" />
                      )}
                      {timeLabel ? (
                        <Text style={styles.viewerTimeText}>{timeLabel}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>
      </Modal>

      {/* ─── STORY SHARE BOTTOM SHEET MODAL (Web Parity) ─── */}
      <Modal
        visible={showShareSheet}
        animationType="slide"
        transparent
        onRequestClose={handleCloseShareSheet}
      >
        <TouchableOpacity
          style={styles.viewersBackdrop}
          activeOpacity={1}
          onPress={handleCloseShareSheet}
        />
        <View style={styles.shareSheetContainer}>
          <View style={styles.viewersDragHandle} />

          <View style={styles.shareHeader}>
            <View style={styles.shareHeaderTitleRow}>
              <Feather name="send" size={18} color="#5321E8" />
              <Text style={styles.shareHeaderTitle}>Share Story</Text>
            </View>
            <TouchableOpacity onPress={handleCloseShareSheet} style={styles.shareCloseBtn}>
              <Feather name="x" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Quick Action Buttons: Share via Apps & Copy Link */}
          <View style={styles.shareQuickRow}>
            <TouchableOpacity
              style={styles.shareQuickBtn}
              onPress={handleNativeAppShare}
              activeOpacity={0.8}
            >
              <View style={styles.shareQuickIconCircle}>
                <Feather name="share-2" size={18} color="#5321E8" />
              </View>
              <Text style={styles.shareQuickLabel}>Share via Apps</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.shareQuickBtn}
              onPress={handleCopyStoryLink}
              activeOpacity={0.8}
            >
              <View style={[styles.shareQuickIconCircle, copiedLink && styles.shareQuickIconCircleSuccess]}>
                <Feather name={copiedLink ? 'check' : 'copy'} size={18} color={copiedLink ? '#10B981' : '#5321E8'} />
              </View>
              <Text style={[styles.shareQuickLabel, copiedLink && styles.shareQuickLabelSuccess]}>
                {copiedLink ? 'Link Copied! ✓' : 'Copy Link'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Send in Chat to Leaders Heading */}
          <View style={styles.shareSectionHeader}>
            <Text style={styles.shareSectionTitle}>Send in Chat</Text>
            <Text style={styles.shareSectionSub}>Send directly to connections</Text>
          </View>

          {/* Contacts List */}
          <ScrollView style={styles.shareContactsScroll} showsVerticalScrollIndicator={false}>
            {loadingShareContacts ? (
              <View style={styles.shareLoadingBox}>
                <ActivityIndicator size="small" color="#5321E8" />
                <Text style={styles.shareLoadingText}>Loading contacts...</Text>
              </View>
            ) : shareContacts.length === 0 ? (
              <View style={styles.shareEmptyBox}>
                <Text style={styles.shareEmptyText}>Use "Share via Apps" to share anywhere!</Text>
              </View>
            ) : (
              shareContacts.map((contact) => {
                const contactId = contact.user_id || contact.id;
                const isSent = Boolean(sharedStatus[contactId]);
                return (
                  <View key={contactId} style={styles.shareContactRow}>
                    <View style={styles.shareContactAvatar}>
                      {contact.avatar || contact.avatar_url ? (
                        <Image source={{ uri: contact.avatar || contact.avatar_url }} style={styles.shareContactAvatarImg} />
                      ) : (
                        <Text style={styles.shareContactInitial}>
                          {(contact.name || 'U')[0].toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={styles.shareContactInfo}>
                      <Text style={styles.shareContactName} numberOfLines={1}>{contact.name}</Text>
                      <Text style={styles.shareContactRole} numberOfLines={1}>
                        {contact.role || contact.company || 'Leader'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.shareSendBtn, isSent && styles.shareSendBtnSent]}
                      onPress={() => !isSent && handleShareToContact(contact)}
                      disabled={isSent}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.shareSendBtnText, isSent && styles.shareSendBtnTextSent]}>
                        {isSent ? 'Sent ✓' : 'Send'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* ─── WEB-MOBILE PARITY CREATE STORY MODAL (PHOTO, VIDEO, TEXT, POLL) ─── */}
      <CreateStoryModal
        visible={createStoryModalOpen}
        onClose={() => setCreateStoryModalOpen(false)}
        user={user}
        onStoryCreated={() => {
          loadStories();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  storiesList: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1EEF8',
  },
  storiesContainer: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  storyItem: {
    width: 72,
    alignItems: 'center',
    gap: 5,
  },
  storyAvatarWrap: {
    position: 'relative',
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyRainbowRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    padding: 2.6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyViewedRing: {
    padding: 1.6,
  },
  storyAvatarWhiteGap: {
    width: '100%',
    height: '100%',
    borderRadius: 32,
    padding: 2.4,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyCircleAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
    backgroundColor: '#F1F5F9',
  },
  storyCircleAvatarFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyCardInitial: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  storyAddBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#6220FE',
    borderWidth: 2.2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  storyCardInitialRinged: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  storyItemLabel: {
    width: '100%',
    fontSize: 11.5,
    fontWeight: '500',
    color: '#1E1B4B',
    textAlign: 'center',
  },
  storyItemLabelUnviewed: {
    fontWeight: '600',
    color: '#0F172A',
  },
  storyItemLabelViewed: {
    fontWeight: '500',
    color: '#64748B',
  },

  // ─── INSTAGRAM STORY VIEWER ───
  viewerContainer: { flex: 1, backgroundColor: '#000' },
  viewerMediaBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width, height },
  viewerTextCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  viewerBigText: { fontSize: 26, fontWeight: '800', color: '#fff', textAlign: 'center', lineHeight: 36 },
  topVignette: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 },

  tapAreaLeft: { position: 'absolute', top: 100, bottom: 90, left: 0, width: '35%', zIndex: 10 },
  tapAreaRight: { position: 'absolute', top: 100, bottom: 90, right: 0, width: '65%', zIndex: 10 },

  progressRow: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 12,
    paddingTop: 50,
    zIndex: 20,
  },
  progressBarBg: {
    flex: 1,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: { height: 3, backgroundColor: '#fff', borderRadius: 2 },

  viewerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    zIndex: 20,
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  authorAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 1.5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  authorAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 19,
  },
  authorInitial: { fontSize: 16, fontWeight: '800', color: '#fff' },
  authorName: { fontSize: 14, fontWeight: '700', color: '#fff' },
  authorTime: { fontSize: 11, color: 'rgba(255,255,255,0.75)' },
  viewerCloseBtn: { padding: 4 },

  viewerHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  viewerHeaderIconBtn: {
    padding: 6,
  },
  deleteStoryPopover: {
    position: 'absolute',
    top: 92,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 99,
  },
  deleteStoryPopoverText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#EF4444',
  },

  ownerBottomBar: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    zIndex: 20,
  },
  viewsBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  viewsBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // ─── STORY VIEWERS BOTTOM SHEET ───
  viewersBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  viewersSheetContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    maxHeight: '58%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 14,
  },
  viewersDragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 4,
  },
  viewersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  viewersHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  viewersTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  viewersCountPill: {
    backgroundColor: '#F3E8FF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  viewersCountText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5321E8',
  },
  viewersLoadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  viewersLoadingText: {
    fontSize: 13,
    color: '#64748B',
  },
  noViewersBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: 30,
    gap: 6,
  },
  noViewersTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E1B4B',
  },
  noViewersSub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  viewersList: {
    flexGrow: 0,
    flexShrink: 1,
    paddingHorizontal: 16,
  },
  viewerItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    gap: 8,
  },
  viewerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  viewerLikedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  viewerLikedPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#EF4444',
  },
  viewerItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewerTimeText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  viewerItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  viewerItemAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#334155',
  },
  viewerItemFallbackAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerItemInitial: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  viewerItemMeta: {
    flex: 1,
  },
  viewerItemName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  viewerItemRole: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },

  captionBox: {
    position: 'absolute',
    bottom: 85,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 10,
    padding: 10,
    zIndex: 15,
  },
  captionText: { fontSize: 14, color: '#fff', fontWeight: '500' },

  bottomBar: {
    position: 'absolute',
    bottom: 24,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    zIndex: 20,
  },
  replyInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  replyInput: { flex: 1, color: '#fff', fontSize: 13 },
  heartBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBurstOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99,
  },

  // ─── STORY SHARE BOTTOM SHEET ───
  shareSheetContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: height * 0.75,
    paddingBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 10,
    zIndex: 999,
  },
  shareHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  shareHeaderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shareHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  shareCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareQuickRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
  },
  shareQuickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  shareQuickIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareQuickIconCircleSuccess: {
    backgroundColor: '#D1FAE5',
  },
  shareQuickLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  shareQuickLabelSuccess: {
    color: '#10B981',
  },
  shareSectionHeader: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 8,
  },
  shareSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E1B4B',
  },
  shareSectionSub: {
    fontSize: 11,
    color: '#94A3B8',
  },
  shareContactsScroll: {
    maxHeight: 260,
    paddingHorizontal: 20,
  },
  shareLoadingBox: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 8,
  },
  shareLoadingText: {
    fontSize: 12,
    color: '#64748B',
  },
  shareEmptyBox: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  shareEmptyText: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
  },
  shareContactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    gap: 12,
  },
  shareContactAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  shareContactAvatarImg: {
    width: '100%',
    height: '100%',
  },
  shareContactInitial: {
    fontSize: 16,
    fontWeight: '700',
    color: '#5321E8',
  },
  shareContactInfo: {
    flex: 1,
  },
  shareContactName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E1B4B',
  },
  shareContactRole: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  shareSendBtn: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
  },
  shareSendBtnSent: {
    backgroundColor: '#10B981',
  },
  shareSendBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  shareSendBtnTextSent: {
    color: '#FFFFFF',
  },

  // ─── ADD STORY CREATOR ───
  addStoryModalContainer: { flex: 1, paddingTop: 50, paddingHorizontal: 16 },
  addStoryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addStoryHeaderTitle: { fontSize: 17, fontWeight: '700', color: '#fff' },
  shareStoryPill: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
  },
  shareStoryPillText: { fontSize: 13, fontWeight: '800', color: '#5321E8' },

  addStoryCanvas: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  storyTextInput: {
    width: '100%',
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '700',
    color: '#fff',
    paddingHorizontal: 20,
  },
  storyMediaWrapper: { width: '100%', height: '80%', borderRadius: 16, overflow: 'hidden', position: 'relative' },
  storyMediaCanvas: { width: '100%', height: '100%' },
  clearMediaBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  addStoryBottomControls: { paddingBottom: 30, gap: 14 },
  paletteRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  paletteDot: { width: 28, height: 28, borderRadius: 14, padding: 2 },
  paletteDotActive: { borderWidth: 2, borderColor: '#fff' },
  paletteDotInner: { width: '100%', height: '100%', borderRadius: 12 },

  addStoryActionsRow: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  storyMediaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 25,
  },
  storyMediaBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },

  // ─── POLL STORY VIEWER CARD ───
  pollViewerWrap: {
    position: 'absolute',
    top: 110,
    bottom: 100,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    zIndex: 25,
  },
  pollCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  pollQuestion: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  pollOptionsList: {
    gap: 9,
  },
  pollOptionBtn: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pollOptionBtnVoted: {
    borderColor: '#6366F1',
  },
  pollFillBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  pollOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    zIndex: 2,
  },
  pollPctText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#4338CA',
    zIndex: 2,
  },
  pollTotalVotes: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
});
