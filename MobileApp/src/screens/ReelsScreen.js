import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  Pressable,
  RefreshControl,
  Image,
  TextInput,
  Modal,
  ActivityIndicator,
  Share,
  Animated,
  PanResponder,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  Alert,
  Linking,
  ScrollView,
} from 'react-native';
import { Feather, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeTopPadding, getSafeBottomPadding } from '../utils/safeArea';
import LeaderProfileModal from '../components/LeaderProfileModal';
import PostActionModal from '../components/PostActionModal';
import {
  fetchPostsApi,
  likePostApi,
  getPostCommentsApi,
  addPostCommentApi,
  sharePostApi,
  getPostLikersApi,
  deletePostApi,
  sendFollowRequestApi,
  cancelFollowRequestApi,
  unfollowUserApi,
  fetchFollowingIdsApi,
  getConversationsApi,
  getLeadersApi,
  sendMessageApi,
  getFullAvatarUrl,
  getPublicAdConfigApi,
  trackAdEventApi,
  trackSelfServeAdEventApi,
} from '../services/api';

const { height: WINDOW_HEIGHT } = Dimensions.get('window');

const REEL_MODES = [
  { key: 'for_you', label: 'For you' },
  { key: 'trending', label: 'Trending' },
  { key: 'leaders', label: 'Leaders' },
];

const DEFAULT_FALLBACK_VIDEO =
  'https://fortaa-media-storage.s3.ap-south-1.amazonaws.com/posts/1795602951922-wPjBD3E7r4SEZvNw911KuYXRm0LgX4fL8yEy.mp4';

function formatCompactCount(val) {
  const n = Number(val) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

function extractHashtags(post) {
  const collected = [];
  const pushTag = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const normalized = clean.startsWith('#') ? clean : `#${clean}`;
    const lower = normalized.toLowerCase();
    if (lower === '#fortaa' || lower === '#reels') return;
    if (!collected.some((t) => t.toLowerCase() === lower)) {
      collected.push(normalized);
    }
  };
  if (post?.tags) {
    String(post.tags)
      .split(/[\s,]+/)
      .forEach(pushTag);
  }
  const contentMatches = String(post?.content || '').match(/#[a-zA-Z0-9_]+/g);
  if (contentMatches) contentMatches.forEach(pushTag);
  return collected.slice(0, 4);
}

function sanitizeVideoUri(raw) {
  const clean = typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : '';
  if (!clean || clean.startsWith('blob:') || clean.startsWith('file:') || clean.includes('localhost:')) {
    return DEFAULT_FALLBACK_VIDEO;
  }
  return clean;
}

function ReelVideoLayer({
  videoUrl,
  isActive,
  isPreload,
  isPaused,
  onTogglePause,
  isMuted,
  onAutoplayMuted,
  onDoubleTap,
  onHoldChange,
  onProgress,
  seekRequest,
  suppressPressUntilRef,
}) {
  const [isHoldPaused, setIsHoldPaused] = useState(false);
  const [heartBurst, setHeartBurst] = useState(null); // null | { x, y, key }
  const [isBuffering, setIsBuffering] = useState(true);
  const [isPortraitVideo, setIsPortraitVideo] = useState(true);
  const webVideoRef = useRef(null);
  const lastTapRef = useRef(0);
  const singleTapTimerRef = useRef(null);
  const wasHoldRef = useRef(false);
  const isReadyRef = useRef(false);
  const heartAnim = useRef(new Animated.Value(0)).current;

  const cleanUri = sanitizeVideoUri(videoUrl);

  const player = useVideoPlayer(Platform.OS === 'web' ? null : cleanUri, (p) => {
    if (p) {
      p.loop = true;
      p.muted = isMuted;
      if (isActive) {
        try {
          const playRes = p.play();
          if (playRes && typeof playRes.catch === 'function') playRes.catch(() => {});
        } catch {}
      }
    }
  });

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      try {
        player?.pause();
      } catch {}
    };
  }, [player]);

  // Web HTML5 <video> sync
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = webVideoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (isActive && !isPaused && !isHoldPaused) {
      el.play?.().catch((err) => {
        if (err?.name === 'NotAllowedError' && !el.muted) {
          el.muted = true;
          el.play?.().catch(() => {});
          onAutoplayMuted?.();
        }
      });
    } else {
      el.pause?.();
      if (!isActive) {
        try {
          el.currentTime = 0;
        } catch {}
      }
    }
  }, [isActive, isPaused, isHoldPaused, isMuted, onAutoplayMuted]);

  // Native expo-video sync
  useEffect(() => {
    if (Platform.OS === 'web' || !player) return;
    try {
      player.muted = isMuted;
      if (isActive && !isPaused && !isHoldPaused) {
        const playRes = player.play();
        if (playRes && typeof playRes.catch === 'function') playRes.catch(() => {});
      } else {
        player.pause();
        if (!isActive) {
          try {
            player.currentTime = 0;
          } catch {}
        }
      }
    } catch {}
  }, [player, isActive, isPaused, isHoldPaused, isMuted]);

  // Handle progress bar seek requests
  useEffect(() => {
    if (!isActive || !seekRequest || typeof seekRequest.ratio !== 'number') return;
    const ratio = Math.max(0, Math.min(1, seekRequest.ratio));
    if (Platform.OS === 'web') {
      const el = webVideoRef.current;
      if (el && el.duration > 0) {
        el.currentTime = ratio * el.duration;
      }
    } else if (player) {
      try {
        const dur = Number(player.duration) || 0;
        if (dur > 0) player.currentTime = ratio * dur;
      } catch {}
    }
  }, [isActive, seekRequest, player]);

  useEffect(() => {
    if (!isActive) {
      setIsHoldPaused(false);
      wasHoldRef.current = false;
      onProgress?.(0);
    } else if (isReadyRef.current) {
      setIsBuffering(false);
    }
  }, [isActive, onProgress]);

  // Listen to native player even while preloading so switching feels instant (0ms spinner)
  useEffect(() => {
    if (Platform.OS === 'web' || !player || (!isActive && !isPreload)) return undefined;
    const statusSub = player.addListener?.('statusChange', (payload) => {
      if (payload?.status === 'readyToPlay') {
        isReadyRef.current = true;
        setIsBuffering(false);
      } else if (payload?.status === 'loading' && !isReadyRef.current) {
        setIsBuffering(true);
      }
    });
    const sourceSub = player.addListener?.('sourceLoad', (payload) => {
      const trackSize = payload?.availableVideoTracks?.[0]?.size;
      if (trackSize?.width > 0 && trackSize?.height > 0) {
        setIsPortraitVideo(trackSize.height > trackSize.width * 1.05);
      }
      isReadyRef.current = true;
      setIsBuffering(false);
    });
    if (!isActive) {
      return () => {
        statusSub?.remove?.();
        sourceSub?.remove?.();
      };
    }
    const timer = setInterval(() => {
      try {
        const dur = Number(player.duration) || 0;
        const cur = Number(player.currentTime) || 0;
        if (dur > 0) {
          isReadyRef.current = true;
          setIsBuffering(false);
          onProgress?.(Math.max(0, Math.min(1, cur / dur)));
        }
      } catch {}
    }, 120);
    return () => {
      clearInterval(timer);
      statusSub?.remove?.();
      sourceSub?.remove?.();
    };
  }, [player, isActive, isPreload, onProgress]);

  const triggerHeartBurst = (tapX, tapY) => {
    setHeartBurst({ x: tapX, y: tapY, key: Date.now() });
    heartAnim.setValue(0);
    Animated.sequence([
      Animated.spring(heartAnim, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
      Animated.timing(heartAnim, { toValue: 0, duration: 240, delay: 200, useNativeDriver: true }),
    ]).start(() => setHeartBurst(null));
  };

  const handleLongPress = () => {
    if (suppressPressUntilRef?.current && Date.now() < suppressPressUntilRef.current) return;
    if (singleTapTimerRef.current) {
      clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    wasHoldRef.current = true;
    setIsHoldPaused(true);
    onHoldChange?.(true);
  };

  const handlePressOut = () => {
    if (wasHoldRef.current) {
      setIsHoldPaused(false);
      onHoldChange?.(false);
      setTimeout(() => {
        wasHoldRef.current = false;
      }, 60);
    }
  };

  const handleSurfacePress = (e) => {
    if (wasHoldRef.current) {
      wasHoldRef.current = false;
      return;
    }
    if (suppressPressUntilRef?.current && Date.now() < suppressPressUntilRef.current) {
      return;
    }
    const now = Date.now();
    const locX = e?.nativeEvent?.locationX;
    const locY = e?.nativeEvent?.locationY;
    if (now - lastTapRef.current < 210) {
      lastTapRef.current = 0;
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      triggerHeartBurst(
        typeof locX === 'number' && locX > 0 ? locX : null,
        typeof locY === 'number' && locY > 0 ? locY : null
      );
      onDoubleTap?.();
      return;
    }
    lastTapRef.current = now;
    if (isPaused) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      onTogglePause?.();
      return;
    }
    singleTapTimerRef.current = setTimeout(() => {
      onTogglePause?.();
      singleTapTimerRef.current = null;
    }, 200);
  };

  return (
    <Pressable
      onPress={handleSurfacePress}
      onLongPress={handleLongPress}
      onPressOut={handlePressOut}
      delayLongPress={350}
      style={styles.videoTouchWrap}
    >
      {Platform.OS === 'web' ? (
        <View style={styles.webVideoCenterBox}>
          <video
            ref={webVideoRef}
            src={cleanUri}
            loop
            playsInline
            muted={isMuted}
            preload={isActive || isPreload ? 'auto' : 'metadata'}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth > 0 && v.videoHeight > 0) {
                setIsPortraitVideo(v.videoHeight > v.videoWidth * 1.05);
              }
              isReadyRef.current = true;
              setIsBuffering(false);
            }}
            onCanPlay={() => {
              isReadyRef.current = true;
              setIsBuffering(false);
            }}
            onWaiting={() => {
              if (!isReadyRef.current) setIsBuffering(true);
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (v.duration > 0) {
                onProgress?.(Math.max(0, Math.min(1, v.currentTime / v.duration)));
              }
            }}
            style={
              isPortraitVideo
                ? {
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    objectPosition: 'center',
                    display: 'block',
                  }
                : {
                    width: '100%',
                    height: 'auto',
                    maxWidth: '100%',
                    maxHeight: '100%',
                    objectFit: 'contain',
                    objectPosition: 'center',
                    display: 'block',
                  }
            }
          />
        </View>
      ) : (
        <View style={styles.nativeVideoCenterBox}>
          <VideoView
            player={player}
            style={styles.nativeVideoView}
            contentFit={isPortraitVideo ? 'cover' : 'contain'}
            nativeControls={false}
            allowsPictureInPicture={false}
            useTextureView={Platform.OS === 'android'}
          />
        </View>
      )}

      {isBuffering && isActive && !isPaused && !isHoldPaused && (
        <View style={styles.centerOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="rgba(255,255,255,0.85)" />
        </View>
      )}

      {isActive && isPaused && !isHoldPaused && (
        <View style={styles.centerOverlay} pointerEvents="none">
          <View style={styles.pauseCircle}>
            <Ionicons name="play" size={32} color="#FFFFFF" style={{ marginLeft: 3 }} />
          </View>
        </View>
      )}

      {heartBurst && (
        <View
          style={
            heartBurst.x !== null && heartBurst.y !== null
              ? {
                  position: 'absolute',
                  left: Math.max(20, heartBurst.x - 46),
                  top: Math.max(60, heartBurst.y - 46),
                }
              : styles.centerOverlay
          }
          pointerEvents="none"
        >
          <Animated.View
            style={{
              transform: [
                {
                  scale: heartAnim.interpolate({
                    inputRange: [0, 0.6, 1],
                    outputRange: [0.4, 1.25, 1],
                  }),
                },
              ],
              opacity: heartAnim,
            }}
          >
            <Ionicons name="heart" size={92} color="#EF4444" />
          </Animated.View>
        </View>
      )}
    </Pressable>
  );
}

export default function ReelsScreen({
  user,
  feedRefreshKey = 0,
  initialReelId = null,
  onCreateReel,
  onNavigateToProfile,
  onNavigateToMessages,
}) {
  const insets = useSafeAreaInsets();
  const topPad = getSafeTopPadding(insets, 6);

  const [activeTab, setActiveTab] = useState('for_you');
  const [reelsMenuOpen, setReelsMenuOpen] = useState(false);
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [containerHeight, setContainerHeight] = useState(Math.max(520, WINDOW_HEIGHT - 84));
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const userMutedRef = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || !autoplayBlocked || typeof window === 'undefined') return;
    const unlock = () => {
      setAutoplayBlocked(false);
      if (!userMutedRef.current) setIsMuted(false);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [autoplayBlocked]);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const [seekRequest, setSeekRequest] = useState(null);
  const [pausedReelId, setPausedReelId] = useState(null);
  const [isHoldingReel, setIsHoldingReel] = useState(false);
  const [expandedCaptions, setExpandedCaptions] = useState({});
  const progressBarWidthRef = useRef(0);
  const flatListRef = useRef(null);
  const wheelGestureRef = useRef({
    lastEventAt: 0,
    accumDelta: 0,
    triggered: false,
    minAbsSinceTrigger: Infinity,
    lockedUntil: 0,
  });

  // Follow maps
  const [followingIds, setFollowingIds] = useState(new Set());
  const [pendingIds, setPendingIds] = useState(new Set());
  const [sponsoredCampaigns, setSponsoredCampaigns] = useState([]);
  const trackedReelAdsRef = useRef(new Set());

  // Modals: Comments, Likers, Leader Profile, Action Menu
  const [commentsReel, setCommentsReel] = useState(null);
  const [commentsList, setCommentsList] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const commentInputRef = useRef(null);

  const [likersReelId, setLikersReelId] = useState(null);
  const [likersList, setLikersList] = useState([]);
  const [likersLoading, setLikersLoading] = useState(false);

  const [selectedLeader, setSelectedLeader] = useState(null);
  const [actionReel, setActionReel] = useState(null);
  const [downloadingReelId, setDownloadingReelId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);

  // Instagram-style Share Bottom Sheet State
  const [shareReelModal, setShareReelModal] = useState(null);
  const [shareUsers, setShareUsers] = useState([]);
  const [shareUsersLoading, setShareUsersLoading] = useState(false);
  const [shareSearchQuery, setShareSearchQuery] = useState('');
  const [shareNote, setShareNote] = useState('');
  const [sentUserIds, setSentUserIds] = useState({});
  const [sendingToUserId, setSendingToUserId] = useState(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    userMutedRef.current = nextMuted;
    if (nextMuted) setAutoplayBlocked(false);
    setIsMuted(nextMuted);
    return nextMuted;
  }, [isMuted]);

  const trackY = useRef(new Animated.Value(0)).current;
  const currentTrackYRef = useRef(0);
  const targetIndexRef = useRef(0);
  const containerHeightRef = useRef(containerHeight);
  const reelsCountRef = useRef(0);
  const dragStartTrackYRef = useRef(0);
  const dragStartIndexRef = useRef(0);
  const isDraggingRef = useRef(false);
  const suppressPressUntilRef = useRef(0);
  const modalsOpenRef = useRef(false);

  containerHeightRef.current = containerHeight;
  reelsCountRef.current = reels.length;
  modalsOpenRef.current = Boolean(
    commentsReel || likersReelId || selectedLeader || actionReel || shareReelModal || reelsMenuOpen
  );

  useEffect(() => {
    const id = trackY.addListener(({ value }) => {
      currentTrackYRef.current = value;
    });
    return () => {
      trackY.removeListener(id);
    };
  }, [trackY]);

  const snapToIndex = useCallback(
    (nextIdx, immediate = false) => {
      const count = reelsCountRef.current;
      if (count <= 0) return;
      const clamped = Math.max(0, Math.min(count - 1, nextIdx));
      const h = Math.max(1, containerHeightRef.current);
      targetIndexRef.current = clamped;
      setActiveIndex(clamped);
      setPlaybackProgress(0);
      setPausedReelId(null);
      setIsHoldingReel(false);

      if (Platform.OS !== 'web') {
        flatListRef.current?.scrollToOffset({
          offset: clamped * h,
          animated: !immediate,
        });
        return;
      }

      const targetY = -clamped * h;
      trackY.stopAnimation();
      if (immediate) {
        currentTrackYRef.current = targetY;
        trackY.setValue(targetY);
      } else {
        Animated.spring(trackY, {
          toValue: targetY,
          tension: 220,
          friction: 26,
          overshootClamping: true,
          useNativeDriver: false,
        }).start(({ finished }) => {
          if (finished) {
            currentTrackYRef.current = targetY;
          }
        });
      }
    },
    [trackY]
  );

  const loadReelsRef = useRef(null);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => {
        if (Platform.OS !== 'web') return false;
        if (modalsOpenRef.current || reelsCountRef.current <= 0) return false;
        return Math.abs(gs.dy) > 6 && Math.abs(gs.dy) > Math.abs(gs.dx) * 1.1;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        isDraggingRef.current = true;
        const h = Math.max(1, containerHeightRef.current);
        const count = Math.max(1, reelsCountRef.current);
        const baseIdx = Math.max(0, Math.min(count - 1, targetIndexRef.current));
        dragStartIndexRef.current = baseIdx;
        const settledY = -baseIdx * h;
        dragStartTrackYRef.current = settledY;
        currentTrackYRef.current = settledY;
        trackY.stopAnimation();
        trackY.setValue(settledY);
      },
      onPanResponderMove: (_, gs) => {
        const h = Math.max(1, containerHeightRef.current);
        const count = Math.max(1, reelsCountRef.current);
        const baseIdx = dragStartIndexRef.current;
        const maxOffset = -(Math.max(0, count - 1) * h);
        // Restrict live drag to at most 1 adjacent reel so a swipe never skips multiple reels
        const minSlideY = baseIdx >= count - 1 ? -baseIdx * h : -(baseIdx + 1) * h;
        const maxSlideY = baseIdx <= 0 ? 0 : -(baseIdx - 1) * h;
        let nextY = dragStartTrackYRef.current + gs.dy;
        if (nextY > 0) nextY *= 0.28;
        else if (nextY < maxOffset) nextY = maxOffset + (nextY - maxOffset) * 0.28;
        else nextY = Math.max(minSlideY, Math.min(maxSlideY, nextY));
        trackY.setValue(nextY);
      },
      onPanResponderRelease: (_, gs) => {
        isDraggingRef.current = false;
        suppressPressUntilRef.current = Date.now() + 180;
        const baseIdx = dragStartIndexRef.current;
        const count = reelsCountRef.current;
        const distThreshold = Math.max(44, Math.round(containerHeightRef.current * 0.1));
        if (baseIdx === 0 && gs.dy > 95) {
          setRefreshing(true);
          loadReelsRef.current?.(true);
          snapToIndex(0);
          return;
        }
        let nextIdx = baseIdx;
        if (gs.dy <= -distThreshold || gs.vy <= -0.22) {
          nextIdx = Math.min(count - 1, baseIdx + 1);
        } else if (gs.dy >= distThreshold || gs.vy >= 0.22) {
          nextIdx = Math.max(0, baseIdx - 1);
        }
        snapToIndex(nextIdx);
      },
      onPanResponderTerminate: (_, gs) => {
        isDraggingRef.current = false;
        suppressPressUntilRef.current = Date.now() + 180;
        const baseIdx = dragStartIndexRef.current;
        const count = reelsCountRef.current;
        const distThreshold = Math.max(44, Math.round(containerHeightRef.current * 0.1));
        let nextIdx = baseIdx;
        if (gs.dy <= -distThreshold || gs.vy <= -0.22) {
          nextIdx = Math.min(count - 1, baseIdx + 1);
        } else if (gs.dy >= distThreshold || gs.vy >= 0.22) {
          nextIdx = Math.max(0, baseIdx - 1);
        }
        snapToIndex(nextIdx);
      },
    })
  ).current;

  const loadReels = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [reelsRes, followRes] = await Promise.all([
          fetchPostsApi({
            userId: user?.id,
            filter: 'reels',
            currentUserId: user?.id,
            tab: activeTab,
          }),
          user?.id
            ? fetchFollowingIdsApi(user.id).catch(() => ({ followingIds: [], pendingIds: [] }))
            : Promise.resolve({ followingIds: [], pendingIds: [] }),
        ]);

        const list = Array.isArray(reelsRes) ? [...reelsRes] : [];
        if (initialReelId) {
          const targetIdx = list.findIndex((r) => String(r.id) === String(initialReelId));
          if (targetIdx > 0) {
            const [picked] = list.splice(targetIdx, 1);
            list.unshift(picked);
          }
        }
        setReels(list);
        targetIndexRef.current = 0;
        setActiveIndex(0);
        setPlaybackProgress(0);
        setPausedReelId(null);
        setIsHoldingReel(false);
        trackY.setValue(0);
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        setFollowingIds(new Set((followRes?.followingIds || []).map(Number)));
        setPendingIds(new Set((followRes?.pendingIds || []).map(Number)));
      } catch (err) {
        console.warn('loadReels error:', err);
        setReels([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.id, activeTab, initialReelId, trackY]
  );

  loadReelsRef.current = loadReels;

  useEffect(() => {
    if (!isDraggingRef.current) {
      trackY.setValue(-targetIndexRef.current * containerHeight);
      if (Platform.OS !== 'web' && targetIndexRef.current > 0) {
        flatListRef.current?.scrollToOffset({
          offset: targetIndexRef.current * containerHeight,
          animated: false,
        });
      }
    }
  }, [containerHeight, trackY]);

  useEffect(() => {
    loadReels();
  }, [loadReels, feedRefreshKey]);

  useEffect(() => {
    let mounted = true;
    getPublicAdConfigApi('mobile')
      .then((res) => {
        if (!mounted || res?.config?.adsEnabled === false || res?.config?.mobileAdsEnabled === false) return;
        const list = Array.isArray(res?.campaigns) ? res.campaigns : [];
        const eligible = list.filter((c) => {
          if (!c || c.is_active === false) return false;
          const places = Array.isArray(c.placements)
            ? c.placements.map((p) => String(p).toLowerCase())
            : [];
          const pl = String(c.placement || 'all').toLowerCase();
          if (places.length > 0) {
            return places.includes('reels') || places.includes('all');
          }
          return ['reels', 'all', 'both', 'feed'].includes(pl) || c.ad_format === 'reel_video';
        });
        setSponsoredCampaigns(eligible);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const displayedReels = React.useMemo(() => {
    if (!reels.length || !sponsoredCampaigns.length) return reels;
    const merged = [];
    let adIdx = 0;
    const firstInjectIdx = Math.min(2, reels.length - 1);
    reels.forEach((r, idx) => {
      merged.push(r);
      if (
        (idx === firstInjectIdx || (idx > firstInjectIdx && (idx - firstInjectIdx) % 5 === 0)) &&
        adIdx < sponsoredCampaigns.length
      ) {
        const ad = sponsoredCampaigns[adIdx % sponsoredCampaigns.length];
        adIdx += 1;
        const slides = Array.isArray(ad.carousel_items) ? ad.carousel_items.filter(Boolean) : [];
        const firstSlide = slides[0];
        const slideUrl =
          typeof firstSlide === 'string'
            ? firstSlide
            : firstSlide?.url || firstSlide?.imageUrl || '';
        const primaryMedia = ad.video_url || ad.media_url || ad.image_url || slideUrl || '';
        const isVideoMedia =
          ad.media_type === 'video' ||
          ad.ad_format === 'reel_video' ||
          Boolean(ad.video_url) ||
          /\.(mp4|mov|webm)(\?|$)/i.test(String(primaryMedia));
        merged.push({
          id: `sponsored-reel-${ad.id}-${idx}`,
          isSponsoredAd: true,
          adCampaign: ad,
          author_id: ad.created_by || 0,
          author_name: ad.advertiser_name || ad.headline || ad.title || 'Sponsored Partner',
          author_username: ad.advertiser_name || 'Sponsored',
          author_avatar: ad.advertiser_avatar_url || ad.image_url || (!isVideoMedia ? primaryMedia : '') || '',
          video_url: isVideoMedia ? primaryMedia : '',
          image_url: !isVideoMedia ? primaryMedia : ad.image_url || '',
          content: ad.description || ad.headline || ad.title || '',
          cta_text: ad.cta_text || 'Learn More',
          target_url: ad.target_url || '/promotions',
          likes_count: 0,
          comments_count: 0,
          shares_count: 0,
          has_liked: false,
        });
      }
    });
    return merged;
  }, [reels, sponsoredCampaigns]);

  reelsCountRef.current = displayedReels.length;

  useEffect(() => {
    const activeItem = displayedReels[activeIndex];
    const camp = activeItem?.adCampaign;
    if (!activeItem?.isSponsoredAd || !camp?.id) return;
    const key = String(camp.id);
    if (trackedReelAdsRef.current.has(key)) return;
    trackedReelAdsRef.current.add(key);
    trackAdEventApi({
      eventType: 'impression',
      source: 'sponsored',
      placement: 'reels',
      campaignId: camp.id,
      userId: user?.id || null,
    });
    if (camp.source_campaign_id) {
      trackSelfServeAdEventApi({
        eventType: 'impression',
        campaignId: camp.source_campaign_id,
        userId: user?.id || null,
        placement: 'reels',
      });
    }
  }, [displayedReels, activeIndex, user?.id]);

  const handleOpenSponsoredReel = useCallback(
    (item) => {
      const camp = item?.adCampaign;
      if (!camp) return;
      trackAdEventApi({
        eventType: 'click',
        source: 'sponsored',
        placement: 'reels',
        campaignId: camp.id || null,
        userId: user?.id || null,
      });
      if (camp.source_campaign_id) {
        trackSelfServeAdEventApi({
          eventType: 'click',
          campaignId: camp.source_campaign_id,
          userId: user?.id || null,
          placement: 'reels',
        });
      }
      const rawUrl = String(camp.target_url || item.target_url || '').trim();
      if (!rawUrl) return;
      const finalUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl.replace(/^\/+/, 'fortaa.com/')}`;
      Linking.openURL(finalUrl).catch(() => {});
    },
    [user?.id]
  );

  const getFollowState = (authorId) => {
    const numId = Number(authorId || 0);
    if (!numId) return 'none';
    if (followingIds.has(numId)) return 'accepted';
    if (pendingIds.has(numId)) return 'pending';
    return 'none';
  };

  const handleToggleFollowAuthor = async (authorId) => {
    const numId = Number(authorId || 0);
    if (!numId || !user?.id || numId === Number(user.id)) return;
    const status = getFollowState(numId);

    if (status === 'accepted') {
      setFollowingIds((prev) => {
        const next = new Set(prev);
        next.delete(numId);
        return next;
      });
      await unfollowUserApi(numId, user.id).catch(() => {});
    } else if (status === 'pending') {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(numId);
        return next;
      });
      await cancelFollowRequestApi(numId, user.id).catch(() => {});
    } else {
      setPendingIds((prev) => new Set(prev).add(numId));
      try {
        const res = await sendFollowRequestApi(numId, user.id);
        if (res?.status === 'accepted') {
          setPendingIds((prev) => {
            const next = new Set(prev);
            next.delete(numId);
            return next;
          });
          setFollowingIds((prev) => new Set(prev).add(numId));
        }
      } catch {}
    }
  };

  const handleToggleLike = async (reel, forceLikeOnly = false) => {
    if (!reel) return;
    const wasLiked = Boolean(reel.has_liked);
    if (forceLikeOnly && wasLiked) return;

    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, (Number(reel.likes_count) || 0) + (nextLiked ? 1 : -1));
    setReels((prev) =>
      prev.map((r) => (r.id === reel.id ? { ...r, has_liked: nextLiked, likes_count: nextCount } : r))
    );

    try {
      const res = await likePostApi(reel.id, user?.id);
      if (res?.post) {
        setReels((prev) =>
          prev.map((r) =>
            r.id === reel.id
              ? { ...r, likes_count: res.post.likes_count, has_liked: res.liked }
              : r
          )
        );
      }
    } catch {}
  };

  const handleOpenComments = async (reel) => {
    setCommentsReel(reel);
    setCommentsLoading(true);
    setNewCommentText('');
    setReplyingTo(null);
    try {
      const list = await getPostCommentsApi(reel.id);
      setCommentsList(Array.isArray(list) ? list : []);
    } catch {
      setCommentsList([]);
    } finally {
      setCommentsLoading(false);
    }
  };

  const handleAddComment = async () => {
    if (!newCommentText.trim() || !commentsReel || submittingComment) return;
    const body = newCommentText.trim();
    setSubmittingComment(true);
    try {
      const created = await addPostCommentApi(commentsReel.id, {
        userId: user?.id || null,
        authorName: user?.name || 'Fortaa Leader',
        authorAvatar: user?.avatarUrl || user?.avatar_url || null,
        authorRole: user?.designation || user?.accountType || 'Leader',
        text: body,
        content: body,
      });
      setCommentsList((prev) => [created, ...prev]);
      setNewCommentText('');
      setReplyingTo(null);
      setReels((prev) =>
        prev.map((r) =>
          r.id === commentsReel.id
            ? { ...r, comments_count: (Number(r.comments_count) || 0) + 1 }
            : r
        )
      );
    } catch (err) {
      Alert.alert('Error', err?.message || 'Could not post comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleOpenLikers = async (reelId) => {
    setLikersReelId(reelId);
    setLikersLoading(true);
    try {
      const list = await getPostLikersApi(reelId, user?.id);
      setLikersList(Array.isArray(list) ? list : []);
    } catch {
      setLikersList([]);
    } finally {
      setLikersLoading(false);
    }
  };

  const markReelSharedCount = useCallback(
    (reelId) => {
      if (!reelId) return;
      sharePostApi(reelId, user?.id).catch(() => {});
      setReels((prev) =>
        prev.map((r) =>
          r.id === reelId ? { ...r, shares_count: (Number(r.shares_count) || 0) + 1 } : r
        )
      );
    },
    [user?.id]
  );

  const handleDownloadReel = async (reel) => {
    if (!reel || downloadingReelId) return;
    const cleanUri = sanitizeVideoUri(reel.video_url);
    if (!cleanUri) return;
    setDownloadingReelId(reel.id);
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        try {
          const resp = await fetch(cleanUri);
          if (!resp.ok) throw new Error('Fetch failed');
          const blob = await resp.blob();
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = `fortaa-reel-${reel.id || Date.now()}.mp4`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
          showToast('Reel saved to Downloads');
        } catch {
          window.open(cleanUri, '_blank', 'noopener,noreferrer');
          showToast('Opened reel video for download');
        }
      } else {
        await Linking.openURL(cleanUri);
        showToast('Downloading reel video...');
      }
    } catch {
      Alert.alert('Download Failed', 'Could not download this reel right now.');
    } finally {
      setDownloadingReelId(null);
    }
  };

  const handleOpenShareSheet = async (reel) => {
    if (!reel) return;
    setShareReelModal(reel);
    setShareSearchQuery('');
    setShareNote('');
    setSentUserIds({});
    setShareUsersLoading(true);
    try {
      const [convList, leadersList] = await Promise.all([
        user?.id ? getConversationsApi(user.id).catch(() => []) : Promise.resolve([]),
        getLeadersApi(user?.id).catch(() => []),
      ]);
      const seen = new Set();
      const merged = [];
      const selfId = Number(user?.id || 0);
      const pushCandidate = (u) => {
        const uid = Number(u?.user_id || u?.id || 0);
        if (!uid || uid === selfId || seen.has(uid)) return;
        seen.add(uid);
        merged.push({
          id: uid,
          name: u.name || 'Fortaa Leader',
          designation: u.designation || u.company_brand || u.role || 'Leader',
          avatar_url: u.avatar_url || null,
        });
      };
      (Array.isArray(convList) ? convList : []).forEach(pushCandidate);
      (Array.isArray(convList?.suggestions) ? convList.suggestions : []).forEach(pushCandidate);
      (Array.isArray(leadersList) ? leadersList : []).forEach(pushCandidate);
      setShareUsers(merged);
    } catch {
      setShareUsers([]);
    } finally {
      setShareUsersLoading(false);
    }
  };

  const handleSendToFortaaUser = async (targetUser) => {
    if (!shareReelModal || !user?.id) {
      Alert.alert('Login Required', 'Please log in to share reels with Fortaa users.');
      return;
    }
    const targetId = Number(targetUser?.id || 0);
    if (!targetId || sentUserIds[targetId] || sendingToUserId === targetId) return;
    setSendingToUserId(targetId);
    try {
      const noteText = shareNote.trim();
      const authorLabel = shareReelModal.author_name || 'Fortaa Leader';
      await sendMessageApi({
        senderId: user.id,
        receiverId: targetId,
        text: noteText,
        attachment: {
          type: 'post_share',
          name: 'Shared Reel',
          postId: shareReelModal.id,
          mediaUrl: sanitizeVideoUri(shareReelModal.video_url),
          mediaType: 'video',
          authorName: authorLabel,
          authorAvatar: shareReelModal.author_avatar || null,
          caption: shareReelModal.content || '',
          url: `/reels?post=${shareReelModal.id}`,
        },
      });
      setSentUserIds((prev) => ({ ...prev, [targetId]: true }));
      markReelSharedCount(shareReelModal.id);
      showToast(`Sent to ${targetUser.name || 'user'}`);
    } catch {
      Alert.alert('Send Failed', 'Could not send reel to this user.');
    } finally {
      setSendingToUserId(null);
    }
  };

  const handleExternalShare = async (channel) => {
    if (!shareReelModal) return;
    const reelUrl = `https://fortaa.com/reels?post=${shareReelModal.id}`;
    const authorLabel = shareReelModal.author_name || 'Fortaa Leader';
    const message = `${authorLabel} shared a reel on Fortaa:\n${shareReelModal.content || ''}\n\n${reelUrl}`;

    try {
      const openWebOrNativeUrl = async (targetUrl) => {
        if (Platform.OS === 'web') {
          window.open(targetUrl, '_blank', 'noopener,noreferrer');
        } else {
          await Linking.openURL(targetUrl);
        }
      };

      if (channel === 'whatsapp') {
        const encoded = encodeURIComponent(message);
        if (Platform.OS === 'web') {
          window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank', 'noopener,noreferrer');
        } else {
          const waAppUrl = `whatsapp://send?text=${encoded}`;
          const canOpenWa = await Linking.canOpenURL(waAppUrl).catch(() => false);
          await Linking.openURL(canOpenWa ? waAppUrl : `https://api.whatsapp.com/send?text=${encoded}`);
        }
        markReelSharedCount(shareReelModal.id);
      } else if (channel === 'facebook') {
        await openWebOrNativeUrl(
          `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(reelUrl)}`
        );
        markReelSharedCount(shareReelModal.id);
      } else if (channel === 'twitter') {
        await openWebOrNativeUrl(
          `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}`
        );
        markReelSharedCount(shareReelModal.id);
      } else if (channel === 'linkedin') {
        await openWebOrNativeUrl(
          `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(reelUrl)}`
        );
        markReelSharedCount(shareReelModal.id);
      } else if (channel === 'copy') {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(reelUrl).catch(() => {});
          showToast('Reel link copied');
        } else {
          await Share.share({ message: reelUrl });
        }
        markReelSharedCount(shareReelModal.id);
      } else if (channel === 'download') {
        const target = shareReelModal;
        setShareReelModal(null);
        await handleDownloadReel(target);
      } else {
        await Share.share({
          title: `${authorLabel} Reel`,
          message,
        });
        markReelSharedCount(shareReelModal.id);
      }
    } catch {}
  };

  const handleDeleteReel = async (postId) => {
    setReels((prev) => prev.filter((r) => String(r.id) !== String(postId)));
    try {
      await deletePostApi(postId, user?.id);
    } catch {}
  };

  const openAuthorProfile = (reel) => {
    if (!reel) return;
    const authorId = reel.author_id || reel.user_id;
    if (!authorId) return;
    if (user?.id && Number(authorId) === Number(user.id)) {
      onNavigateToProfile?.();
    } else {
      setSelectedLeader({
        id: authorId,
        name: reel.author_name,
        username: reel.author_username,
        avatar_url: reel.author_avatar,
        designation: reel.author_role,
        profile_visibility: reel.author_profile_visibility || 'public',
        follow_status: getFollowState(authorId),
      });
    }
  };

  const friendAvatars = [];
  const seenAuthorIds = new Set();
  for (const r of reels) {
    const aid = r.author_id || r.user_id || r.author_name;
    const av = getFullAvatarUrl(r.author_avatar);
    if (av && aid && !seenAuthorIds.has(aid)) {
      seenAuthorIds.add(aid);
      friendAvatars.push({ key: String(aid), uri: av, name: r.author_name || 'F' });
      if (friendAvatars.length >= 3) break;
    }
  }

  return (
    <View
      style={styles.root}
      onLayout={(e) => {
        const h = Math.round(e?.nativeEvent?.layout?.height || 0);
        if (h > 300) setContainerHeight(h);
      }}
      onWheel={
        Platform.OS === 'web'
          ? (e) => {
              if (displayedReels.length <= 1 || modalsOpenRef.current) return;
              const deltaMode = e?.nativeEvent?.deltaMode ?? e?.deltaMode ?? 0;
              const unitScale = deltaMode === 1 ? 40 : deltaMode === 2 ? 400 : 1;
              const rawDy = (e?.nativeEvent?.deltaY ?? e?.deltaY ?? 0) * unitScale;
              const rawDx = (e?.nativeEvent?.deltaX ?? e?.deltaX ?? 0) * unitScale;
              if (Math.abs(rawDx) > Math.abs(rawDy)) return;

              const absDy = Math.abs(rawDy);
              const now = Date.now();
              const st = wheelGestureRef.current;

              if (now - st.lastEventAt > 180) {
                st.accumDelta = 0;
                st.prevAbsDelta = 0;
                if (now >= st.lockedUntil) {
                  st.triggered = false;
                  st.minAbsSinceTrigger = Infinity;
                }
              }

              if (st.triggered) {
                st.minAbsSinceTrigger = Math.min(st.minAbsSinceTrigger, absDy);
                const isNewSwipeAfterCoast =
                  now >= st.lockedUntil && st.minAbsSinceTrigger <= 6 && absDy >= 55;
                if (!isNewSwipeAfterCoast) {
                  st.lastEventAt = now;
                  return;
                }
                st.accumDelta = 0;
                st.triggered = false;
                st.minAbsSinceTrigger = Infinity;
              }

              st.lastEventAt = now;
              st.accumDelta += rawDy;

              if (Math.abs(st.accumDelta) >= 40) {
                const dir = st.accumDelta > 0 ? 1 : -1;
                st.triggered = true;
                st.accumDelta = 0;
                st.minAbsSinceTrigger = Infinity;
                st.lockedUntil = now + 560;
                const nextIdx = Math.max(
                  0,
                  Math.min(displayedReels.length - 1, targetIndexRef.current + dir)
                );
                if (nextIdx !== targetIndexRef.current) {
                  snapToIndex(nextIdx);
                }
              }
            }
          : undefined
      }
    >
      {/* ─── FULL-SCREEN VERTICAL REELS PAGER ─── */}
      {loading ? (
        <View style={styles.emptyWrap}>
          <ActivityIndicator size="large" color="#8B5CF6" />
          <Text style={styles.emptySub}>Loading Fortaa Reels...</Text>
        </View>
      ) : displayedReels.length === 0 ? (
        <LinearGradient colors={['#120829', '#1E0E45', '#0B0718']} style={styles.emptyWrap}>
          <View style={styles.emptyIconCircle}>
            <MaterialCommunityIcons name="movie-open-play-outline" size={42} color="#C4B5FD" />
          </View>
          <Text style={styles.emptyTitle}>
            {activeTab === 'following' ? 'No Friends Reels Yet' : 'No Reels Published Yet'}
          </Text>
          <Text style={styles.emptySub}>
            {activeTab === 'following'
              ? 'Connect with leaders or upload your first video reel using the + button above.'
              : 'Upload a video reel using + in the top-left to appear here!'}
          </Text>
          {onCreateReel && (
            <TouchableOpacity style={styles.createReelBtn} onPress={onCreateReel} activeOpacity={0.85}>
              <Feather name="plus-circle" size={16} color="#FFFFFF" />
              <Text style={styles.createReelBtnText}>Create Reel</Text>
            </TouchableOpacity>
          )}
        </LinearGradient>
      ) : (() => {
        const renderReelCard = (item, index, useAbsoluteOffset = false) => {
          const isNear = Math.abs(index - activeIndex) <= 1;
          const isActive =
            index === activeIndex &&
            !commentsReel &&
            !selectedLeader &&
            !actionReel &&
            !shareReelModal;
          const isPreload = index === activeIndex + 1 || index === activeIndex - 1;
          const isExpanded = Boolean(expandedCaptions[item.id]);
          const authorAvatarUrl = getFullAvatarUrl(item.author_avatar);
          const itemAuthorId = Number(item.author_id || item.user_id || 0);
          const isOwnItem = Boolean(user?.id && itemAuthorId && Number(user.id) === itemAuthorId);
          const itemFollowStatus = getFollowState(itemAuthorId);
          const hideChrome = isHoldingReel && index === activeIndex;

          return (
            <View
              key={String(item?.id ?? index)}
              style={[
                styles.reelPage,
                useAbsoluteOffset
                  ? {
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: index * containerHeight,
                      height: containerHeight,
                    }
                  : { height: containerHeight },
              ]}
            >
              {isNear ? (
                item.isSponsoredAd && !item.video_url ? (
                  <TouchableOpacity
                    activeOpacity={0.92}
                    onPress={() => handleOpenSponsoredReel(item)}
                    style={styles.videoTouchWrap}
                  >
                    {item.image_url ? (
                      <Image
                        source={{ uri: item.image_url }}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode="contain"
                      />
                    ) : (
                      <LinearGradient
                        colors={['#1E0B4B', '#5321E8', '#9F21FE']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={{
                          width: '100%',
                          height: '100%',
                          alignItems: 'center',
                          justifyContent: 'center',
                          paddingTop: 88,
                          paddingBottom: 205,
                          paddingHorizontal: 28,
                        }}
                      >
                        <View
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 4,
                            borderRadius: 999,
                            backgroundColor: 'rgba(255,255,255,0.2)',
                            marginBottom: 12,
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                            Sponsored Promotion
                          </Text>
                        </View>
                        <Text
                          style={{
                            color: '#FFFFFF',
                            fontSize: 22,
                            fontWeight: '800',
                            textAlign: 'center',
                            lineHeight: 30,
                          }}
                        >
                          {item.adCampaign?.headline || item.author_name}
                        </Text>
                      </LinearGradient>
                    )}
                  </TouchableOpacity>
                ) : (
                  <ReelVideoLayer
                    videoUrl={item.video_url}
                    isActive={isActive}
                    isPreload={isPreload}
                    isPaused={pausedReelId === item.id}
                    onTogglePause={() =>
                      setPausedReelId((prev) => (prev === item.id ? null : item.id))
                    }
                    isMuted={isMuted}
                    onAutoplayMuted={() => {
                      setIsMuted(true);
                      if (!userMutedRef.current) setAutoplayBlocked(true);
                    }}
                    onHoldChange={(holding) => {
                      if (index === activeIndex) setIsHoldingReel(holding);
                    }}
                    seekRequest={index === activeIndex ? seekRequest : null}
                    suppressPressUntilRef={suppressPressUntilRef}
                    onDoubleTap={() => !item.isSponsoredAd && handleToggleLike(item, true)}
                    onProgress={(ratio) => {
                      if (index === activeIndex) setPlaybackProgress(ratio);
                    }}
                  />
                )
              ) : (
                <View style={styles.videoTouchWrap} />
              )}

              {/* Top & Bottom Contrast Vignette */}
              <LinearGradient
                colors={['rgba(7,3,18,0.62)', 'rgba(7,3,18,0.1)', 'transparent']}
                style={[styles.topGradient, hideChrome && { opacity: 0 }]}
                pointerEvents="none"
              />
              <LinearGradient
                colors={['transparent', 'rgba(7,3,18,0.48)', 'rgba(7,3,18,0.9)']}
                style={[styles.bottomGradient, hideChrome && { opacity: 0 }]}
                pointerEvents="none"
              />

              {/* ── Right Instagram Action Rail ── */}
              <View style={[styles.rightRail, hideChrome && { opacity: 0 }]} pointerEvents={hideChrome ? 'none' : 'auto'}>
                {item.isSponsoredAd ? (
                  <>
                    {!!item.target_url && (
                      <TouchableOpacity
                        style={styles.railBtn}
                        onPress={() => handleOpenSponsoredReel(item)}
                        activeOpacity={0.8}
                      >
                        <Feather name="external-link" size={25} color="#FFFFFF" />
                        <Text style={styles.railCount}>Visit</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.musicDiscBtn}
                      onPress={handleToggleMute}
                      activeOpacity={0.85}
                    >
                      <Feather name={isMuted ? 'volume-x' : 'volume-2'} size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                <TouchableOpacity
                  style={styles.railBtn}
                  onPress={() => handleToggleLike(item)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={item.has_liked ? 'heart' : 'heart-outline'}
                    size={32}
                    color={item.has_liked ? '#EF4444' : '#FFFFFF'}
                  />
                  <TouchableOpacity onPress={() => handleOpenLikers(item.id)}>
                    <Text style={styles.railCount}>{formatCompactCount(item.likes_count)}</Text>
                  </TouchableOpacity>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.railBtn}
                  onPress={() => handleOpenComments(item)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="chatbubble-outline" size={29} color="#FFFFFF" />
                  <Text style={styles.railCount}>{formatCompactCount(item.comments_count)}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.railBtn}
                  onPress={() => handleOpenShareSheet(item)}
                  activeOpacity={0.8}
                >
                  <Feather name="send" size={25} color="#FFFFFF" />
                  <Text style={styles.railCount}>
                    {Number(item.shares_count) > 0 ? formatCompactCount(item.shares_count) : 'Share'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.railBtn}
                  onPress={() => handleDownloadReel(item)}
                  disabled={downloadingReelId === item.id}
                  activeOpacity={0.8}
                >
                  {downloadingReelId === item.id ? (
                    <ActivityIndicator size="small" color="#FFFFFF" style={{ height: 26 }} />
                  ) : (
                    <Feather name="download" size={25} color="#FFFFFF" />
                  )}
                  <Text style={styles.railCount}>
                    {downloadingReelId === item.id ? 'Saving' : 'Download'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.musicDiscBtn}
                  onPress={handleToggleMute}
                  activeOpacity={0.85}
                >
                  <Feather name={isMuted ? 'volume-x' : 'volume-2'} size={18} color="#FFFFFF" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.railMoreBtn}
                  onPress={() => setActionReel(item)}
                  activeOpacity={0.8}
                >
                  <Feather name="more-vertical" size={20} color="#FFFFFF" />
                </TouchableOpacity>
                  </>
                )}
              </View>

              {/* ── Bottom Left Creator Profile + Follow + Clean Description ── */}
              <View style={[styles.bottomInfoWrap, hideChrome && { opacity: 0 }]} pointerEvents={hideChrome ? 'none' : 'auto'}>
                <View style={styles.bottomAuthorRow}>
                  <TouchableOpacity
                    style={styles.bottomAuthorLeft}
                    onPress={() =>
                      item.isSponsoredAd
                        ? handleOpenSponsoredReel(item)
                        : openAuthorProfile(item)
                    }
                    activeOpacity={0.85}
                  >
                    {authorAvatarUrl ? (
                      <Image source={{ uri: authorAvatarUrl }} style={styles.bottomAuthorAvatar} />
                    ) : (
                      <LinearGradient colors={['#6220FE', '#9333EA']} style={styles.bottomAuthorAvatar}>
                        <Text style={styles.bottomAuthorInitial}>
                          {(item.author_name || 'F')[0].toUpperCase()}
                        </Text>
                      </LinearGradient>
                    )}
                    <Text style={styles.bottomAuthorName} numberOfLines={1}>
                      {item.author_username || item.author_name || 'Fortaa Leader'}
                    </Text>
                    {item.isSponsoredAd && (
                      <View
                        style={{
                          marginLeft: 8,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 999,
                          backgroundColor: 'rgba(139, 92, 246, 0.9)',
                        }}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>
                          Sponsored
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>

                  {!item.isSponsoredAd && !isOwnItem && itemAuthorId > 0 && itemFollowStatus !== 'accepted' && (
                    <TouchableOpacity
                      style={[
                        styles.followPillBtn,
                        itemFollowStatus !== 'none' && styles.followPillBtnActive,
                      ]}
                      onPress={() => handleToggleFollowAuthor(itemAuthorId)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.followPillText}>
                        {itemFollowStatus === 'pending' ? 'Requested' : 'Follow'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {item.isSponsoredAd && !!item.target_url && (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() => handleOpenSponsoredReel(item)}
                    style={{ marginTop: 8, marginBottom: 4 }}
                  >
                    <LinearGradient
                      colors={['#9F21FE', '#5321E8']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{
                        borderRadius: 10,
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                        {item.cta_text || 'Learn More'}
                      </Text>
                      <Feather name="external-link" size={14} color="#FFFFFF" />
                    </LinearGradient>
                  </TouchableOpacity>
                )}

                {!!item.content && (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() =>
                      setExpandedCaptions((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                    }
                  >
                    <Text style={styles.captionText} numberOfLines={isExpanded ? 6 : 2}>
                      {item.content}
                    </Text>
                  </TouchableOpacity>
                )}

                {(() => {
                  const itemHashtags = extractHashtags(item);
                  if (itemHashtags.length === 0) return null;
                  return (
                    <View style={styles.tagsRow}>
                      {itemHashtags.map((tag) => (
                        <View key={tag} style={styles.tagChip}>
                          <Text style={styles.tagText}>{tag}</Text>
                        </View>
                      ))}
                    </View>
                  );
                })()}

                <View style={styles.audioRow}>
                  <View style={styles.audioBadgeLeft}>
                    <View style={styles.audioMiniBox}>
                      <Feather name="music" size={13} color="#FFFFFF" />
                    </View>
                    <View style={styles.audioTextPill}>
                      <Text style={styles.audioText} numberOfLines={1}>
                        Original Audio - {item.author_name || 'Fortaa'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Seekable Playback Progress Bar */}
                <Pressable
                  hitSlop={{ top: 10, bottom: 8, left: 0, right: 0 }}
                  onLayout={(e) => {
                    const w = e?.nativeEvent?.layout?.width || 0;
                    if (w > 0) progressBarWidthRef.current = w;
                  }}
                  onPress={(e) => {
                    const lx = e?.nativeEvent?.locationX;
                    const w = progressBarWidthRef.current;
                    if (typeof lx === 'number' && w > 0) {
                      const ratio = Math.max(0, Math.min(1, lx / w));
                      setPlaybackProgress(ratio);
                      setSeekRequest({ ratio, seq: Date.now() });
                    }
                  }}
                  style={styles.progressTrack}
                >
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.round((index === activeIndex ? playbackProgress : 0) * 100)}%`,
                      },
                    ]}
                  />
                </Pressable>
              </View>
            </View>
          );
        };

        if (Platform.OS !== 'web') {
          return (
            <FlatList
              ref={flatListRef}
              data={displayedReels}
              keyExtractor={(item, idx) => String(item?.id ?? idx)}
              renderItem={({ item, index }) => renderReelCard(item, index, false)}
              pagingEnabled
              disableIntervalMomentum
              snapToInterval={containerHeight}
              snapToAlignment="start"
              decelerationRate="fast"
              bounces
              showsVerticalScrollIndicator={false}
              scrollEnabled={!modalsOpenRef.current}
              getItemLayout={(_, index) => ({
                length: containerHeight,
                offset: containerHeight * index,
                index,
              })}
              initialNumToRender={2}
              maxToRenderPerBatch={2}
              windowSize={3}
              removeClippedSubviews={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setRefreshing(true);
                    loadReels(true);
                  }}
                  tintColor="#FFFFFF"
                  colors={['#6220FE']}
                />
              }
              scrollEventThrottle={16}
              onScroll={(e) => {
                const y = e?.nativeEvent?.contentOffset?.y ?? 0;
                const next = Math.max(
                  0,
                  Math.min(displayedReels.length - 1, Math.round(y / Math.max(1, containerHeight)))
                );
                if (next !== targetIndexRef.current) {
                  targetIndexRef.current = next;
                  setActiveIndex(next);
                  setPlaybackProgress(0);
                  setPausedReelId(null);
                  setIsHoldingReel(false);
                }
              }}
              onMomentumScrollEnd={(e) => {
                const y = e?.nativeEvent?.contentOffset?.y ?? 0;
                const settled = Math.max(
                  0,
                  Math.min(displayedReels.length - 1, Math.round(y / Math.max(1, containerHeight)))
                );
                if (settled !== targetIndexRef.current) {
                  targetIndexRef.current = settled;
                  setActiveIndex(settled);
                  setPlaybackProgress(0);
                  setPausedReelId(null);
                }
                setIsHoldingReel(false);
              }}
            />
          );
        }

        return (
          <View
            style={[styles.pagerViewport, { touchAction: 'none', userSelect: 'none' }]}
            {...panResponder.panHandlers}
          >
            {refreshing && (
              <View style={[styles.refreshPill, { top: topPad + 48 }]} pointerEvents="none">
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            )}
            <Animated.View
              style={[styles.pagerTrack, { transform: [{ translateY: trackY }] }]}
            >
              {displayedReels.map((item, index) => {
                if (Math.abs(index - activeIndex) > 1) return null;
                return renderReelCard(item, index, true);
              })}
            </Animated.View>
          </View>
        );
      })()}

      {/* ─── FLOATING INSTAGRAM TOP BAR (+ left | Reels v | Friends [avatars]) ─── */}
      <View
        style={[styles.topOverlay, { paddingTop: topPad }, isHoldingReel && { opacity: 0 }]}
        pointerEvents={isHoldingReel ? 'none' : 'box-none'}
      >
        <View style={styles.instaTopBar}>
          <TouchableOpacity
            style={styles.topPlusBtn}
            onPress={() => onCreateReel?.()}
            activeOpacity={0.8}
          >
            <Feather name="plus" size={26} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.instaCenterSwitch}>
            <TouchableOpacity
              style={styles.instaModeBtn}
              onPress={() => {
                if (activeTab === 'following') {
                  setActiveTab('for_you');
                  setReelsMenuOpen(false);
                } else {
                  setReelsMenuOpen((prev) => !prev);
                }
              }}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.instaModeText,
                  activeTab !== 'following' && styles.instaModeTextActive,
                ]}
              >
                Reels
              </Text>
              <Feather
                name={reelsMenuOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={activeTab !== 'following' ? '#FFFFFF' : 'rgba(255,255,255,0.72)'}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.instaFriendsBtn}
              onPress={() => {
                setReelsMenuOpen(false);
                setActiveTab('following');
              }}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.instaModeText,
                  activeTab === 'following' && styles.instaModeTextActive,
                ]}
              >
                Friends
              </Text>
              {friendAvatars.length > 0 && (
                <View style={styles.friendsAvatarStack}>
                  {friendAvatars.map((fa, idx) => (
                    <Image
                      key={fa.key}
                      source={{ uri: fa.uri }}
                      style={[
                        styles.friendMiniAvatar,
                        idx > 0 && { marginLeft: -7 },
                      ]}
                    />
                  ))}
                </View>
              )}
            </TouchableOpacity>
          </View>

          <View style={{ width: 32 }} />
        </View>

        {reelsMenuOpen && (
          <View style={styles.modeDropdownCard}>
            {REEL_MODES.map((m) => {
              const selected = activeTab === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.modeDropdownItem, selected && styles.modeDropdownItemActive]}
                  onPress={() => {
                    setActiveTab(m.key);
                    setReelsMenuOpen(false);
                  }}
                >
                  <Text style={styles.modeDropdownText}>{m.label}</Text>
                  {selected && <Feather name="check" size={14} color="#C4B5FD" />}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* ─── COMMENTS BOTTOM SHEET MODAL ─── */}
      <Modal
        visible={Boolean(commentsReel)}
        animationType="slide"
        transparent
        onRequestClose={() => setCommentsReel(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, justifyContent: 'flex-end' }}
        >
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setCommentsReel(null)}
          />
          <View style={[styles.sheetBox, { paddingBottom: getSafeBottomPadding(insets, 8) }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                Comments ({formatCompactCount(commentsReel?.comments_count)})
              </Text>
              <TouchableOpacity onPress={() => setCommentsReel(null)}>
                <Feather name="x" size={20} color="#334155" />
              </TouchableOpacity>
            </View>

            {commentsLoading ? (
              <ActivityIndicator size="small" color="#6220FE" style={{ marginVertical: 24 }} />
            ) : (
              <FlatList
                data={commentsList}
                keyExtractor={(c, idx) => String(c?.id ?? idx)}
                keyboardShouldPersistTaps="handled"
                style={{ maxHeight: 320 }}
                ListEmptyComponent={
                  <View style={{ padding: 28, alignItems: 'center' }}>
                    <Text style={{ color: '#64748B', fontSize: 13 }}>
                      No comments yet. Start the conversation!
                    </Text>
                  </View>
                }
                renderItem={({ item }) => (
                  <View style={styles.commentRow}>
                    <View style={styles.commentAvatar}>
                      {getFullAvatarUrl(item.author_avatar) ? (
                        <Image
                          source={{ uri: getFullAvatarUrl(item.author_avatar) }}
                          style={styles.commentAvatarImg}
                        />
                      ) : (
                        <Text style={styles.commentAvatarText}>
                          {(item.author_name || 'U')[0].toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.commentAuthor}>{item.author_name || 'Member'}</Text>
                      <Text style={styles.commentBody}>{item.content || item.text || ''}</Text>
                      <TouchableOpacity
                        onPress={() => {
                          const handle = `@${item.author_name || 'Member'} `;
                          setReplyingTo(item);
                          setNewCommentText(handle);
                          commentInputRef.current?.focus();
                        }}
                      >
                        <Text style={styles.replyLink}>Reply</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              />
            )}

            {replyingTo && (
              <View style={styles.replyBanner}>
                <Text style={styles.replyBannerText}>
                  Replying to @{replyingTo.author_name}
                </Text>
                <TouchableOpacity onPress={() => setReplyingTo(null)}>
                  <Feather name="x" size={14} color="#6220FE" />
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.commentComposer}>
              <TextInput
                ref={commentInputRef}
                style={styles.commentInput}
                placeholder="Add a comment..."
                placeholderTextColor="#94A3B8"
                value={newCommentText}
                onChangeText={setNewCommentText}
              />
              <TouchableOpacity
                style={[
                  styles.sendCommentBtn,
                  (!newCommentText.trim() || submittingComment) && { opacity: 0.5 },
                ]}
                disabled={!newCommentText.trim() || submittingComment}
                onPress={handleAddComment}
              >
                <Feather name="send" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── LIKERS BOTTOM SHEET MODAL ─── */}
      <Modal
        visible={Boolean(likersReelId)}
        animationType="slide"
        transparent
        onRequestClose={() => setLikersReelId(null)}
      >
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setLikersReelId(null)}
          />
          <View style={[styles.sheetBox, { paddingBottom: getSafeBottomPadding(insets, 8) }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Likes</Text>
              <TouchableOpacity onPress={() => setLikersReelId(null)}>
                <Feather name="x" size={20} color="#334155" />
              </TouchableOpacity>
            </View>
            {likersLoading ? (
              <ActivityIndicator size="small" color="#6220FE" style={{ marginVertical: 24 }} />
            ) : (
              <FlatList
                data={likersList}
                keyExtractor={(item, idx) => String(item?.id ?? idx)}
                style={{ maxHeight: 320 }}
                ListEmptyComponent={
                  <View style={{ padding: 24, alignItems: 'center' }}>
                    <Text style={{ color: '#64748B', fontSize: 13 }}>No likes yet</Text>
                  </View>
                }
                renderItem={({ item }) => (
                  <View style={styles.commentRow}>
                    <View style={styles.commentAvatar}>
                      {getFullAvatarUrl(item.avatar_url) ? (
                        <Image
                          source={{ uri: getFullAvatarUrl(item.avatar_url) }}
                          style={styles.commentAvatarImg}
                        />
                      ) : (
                        <Text style={styles.commentAvatarText}>
                          {(item.name || 'U')[0].toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.commentAuthor}>{item.name || 'Member'}</Text>
                      <Text style={{ fontSize: 12, color: '#64748B' }}>
                        {item.role || item.designation || 'Leader'}
                      </Text>
                    </View>
                  </View>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* ─── REEL ACTION MENU ─── */}
      <PostActionModal
        visible={Boolean(actionReel)}
        onClose={() => setActionReel(null)}
        post={actionReel}
        currentUser={user}
        onDeletePost={handleDeleteReel}
        onGoToPost={(p) => Alert.alert(p.author_name || 'Reel', p.content || 'Fortaa Reel')}
      />

      {/* ─── CREATOR PROFILE MODAL ─── */}
      <LeaderProfileModal
        visible={Boolean(selectedLeader)}
        onClose={() => setSelectedLeader(null)}
        leaderId={selectedLeader?.id}
        leaderName={selectedLeader?.name}
        leader={selectedLeader}
        currentUser={user}
        onOpenChat={(targetUser) => {
          setSelectedLeader(null);
          onNavigateToMessages?.(targetUser);
        }}
        onFollowStatusChange={() => {
          loadReels(true);
        }}
      />

      {/* ─── INSTAGRAM-STYLE SHARE TO FORTAA USERS + EXTERNAL APPS SHEET ─── */}
      <Modal
        visible={Boolean(shareReelModal)}
        animationType="slide"
        transparent
        onRequestClose={() => setShareReelModal(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, justifyContent: 'flex-end' }}
        >
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setShareReelModal(null)}
          />
          <View style={[styles.shareSheetBox, { paddingBottom: getSafeBottomPadding(insets, 10) }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Share Reel</Text>
              <TouchableOpacity onPress={() => setShareReelModal(null)}>
                <Feather name="x" size={20} color="#334155" />
              </TouchableOpacity>
            </View>

            <View style={styles.shareSearchWrap}>
              <Feather name="search" size={16} color="#94A3B8" />
              <TextInput
                style={styles.shareSearchInput}
                placeholder="Search Fortaa users..."
                placeholderTextColor="#94A3B8"
                value={shareSearchQuery}
                onChangeText={setShareSearchQuery}
              />
              {shareSearchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setShareSearchQuery('')}>
                  <Feather name="x-circle" size={15} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            <TextInput
              style={styles.shareNoteInput}
              placeholder="Write a message (optional)..."
              placeholderTextColor="#94A3B8"
              value={shareNote}
              onChangeText={setShareNote}
            />

            {shareUsersLoading ? (
              <ActivityIndicator size="small" color="#6220FE" style={{ marginVertical: 22 }} />
            ) : (
              <FlatList
                data={shareUsers.filter((u) => {
                  const q = shareSearchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    (u.name || '').toLowerCase().includes(q) ||
                    (u.designation || '').toLowerCase().includes(q)
                  );
                })}
                keyExtractor={(item, idx) => String(item?.id ?? idx)}
                style={{ maxHeight: 245 }}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={
                  <View style={{ padding: 20, alignItems: 'center' }}>
                    <Text style={{ color: '#64748B', fontSize: 13 }}>
                      No matching Fortaa users found
                    </Text>
                  </View>
                }
                renderItem={({ item }) => {
                  const isSent = Boolean(sentUserIds[item.id]);
                  const isSending = sendingToUserId === item.id;
                  const avUrl = getFullAvatarUrl(item.avatar_url);
                  return (
                    <View style={styles.shareUserRow}>
                      <View style={styles.commentAvatar}>
                        {avUrl ? (
                          <Image source={{ uri: avUrl }} style={styles.commentAvatarImg} />
                        ) : (
                          <Text style={styles.commentAvatarText}>
                            {(item.name || 'U')[0].toUpperCase()}
                          </Text>
                        )}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.commentAuthor} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.shareUserSub} numberOfLines={1}>
                          {item.designation || 'Leader'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.shareSendBtn, isSent && styles.shareSentBtn]}
                        disabled={isSent || isSending}
                        onPress={() => handleSendToFortaaUser(item)}
                        activeOpacity={0.85}
                      >
                        {isSending ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={[styles.shareSendText, isSent && styles.shareSentText]}>
                            {isSent ? 'Sent ✓' : 'Send'}
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                }}
              />
            )}

            {/* Bottom External Share Strip (Instagram-style) */}
            <View style={styles.shareBottomStrip}>
              <Text style={styles.shareBottomLabel}>Share via</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shareBottomIconsRow}
              >
                <TouchableOpacity
                  style={styles.shareExtItem}
                  onPress={() => handleExternalShare('whatsapp')}
                  activeOpacity={0.85}
                >
                  <View style={[styles.shareExtCircle, { backgroundColor: '#25D366' }]}>
                    <Ionicons name="logo-whatsapp" size={22} color="#FFFFFF" />
                  </View>
                  <Text style={styles.shareExtLabel}>WhatsApp</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.shareExtItem}
                  onPress={() => handleExternalShare('copy')}
                  activeOpacity={0.85}
                >
                  <View style={[styles.shareExtCircle, { backgroundColor: '#6220FE' }]}>
                    <Feather name="link" size={19} color="#FFFFFF" />
                  </View>
                  <Text style={styles.shareExtLabel}>Copy link</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.shareExtItem}
                  onPress={() => handleExternalShare('facebook')}
                  activeOpacity={0.85}
                >
                  <View style={[styles.shareExtCircle, { backgroundColor: '#1877F2' }]}>
                    <Ionicons name="logo-facebook" size={21} color="#FFFFFF" />
                  </View>
                  <Text style={styles.shareExtLabel}>Facebook</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.shareExtItem}
                  onPress={() => handleExternalShare('twitter')}
                  activeOpacity={0.85}
                >
                  <View style={[styles.shareExtCircle, { backgroundColor: '#000000' }]}>
                    <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }}>𝕏</Text>
                  </View>
                  <Text style={styles.shareExtLabel}>X</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.shareExtItem}
                  onPress={() => handleExternalShare('linkedin')}
                  activeOpacity={0.85}
                >
                  <View style={[styles.shareExtCircle, { backgroundColor: '#0A66C2' }]}>
                    <Ionicons name="logo-linkedin" size={20} color="#FFFFFF" />
                  </View>
                  <Text style={styles.shareExtLabel}>LinkedIn</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.shareExtItem}
                  onPress={() => handleExternalShare('download')}
                  activeOpacity={0.85}
                >
                  <View style={[styles.shareExtCircle, { backgroundColor: '#0F172A' }]}>
                    <Feather name="download" size={19} color="#FFFFFF" />
                  </View>
                  <Text style={styles.shareExtLabel}>Download</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.shareExtItem}
                  onPress={() => handleExternalShare('system')}
                  activeOpacity={0.85}
                >
                  <View style={[styles.shareExtCircle, { backgroundColor: '#3B82F6' }]}>
                    <Feather name="share-2" size={19} color="#FFFFFF" />
                  </View>
                  <Text style={styles.shareExtLabel}>More</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {!!toastMsg && (
        <View style={[styles.toastPill, { bottom: 24 }]} pointerEvents="none">
          <Text style={styles.toastText}>{toastMsg}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#090514',
    position: 'relative',
  },
  pagerViewport: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#090514',
    position: 'relative',
  },
  pagerTrack: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  refreshPill: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 25,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(18, 12, 36, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reelPage: {
    width: '100%',
    backgroundColor: '#090514',
    position: 'relative',
    overflow: 'hidden',
  },
  videoTouchWrap: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#090514',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webVideoCenterBox: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#090514',
  },
  nativeVideoCenterBox: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#090514',
  },
  nativeVideoView: {
    width: '100%',
    height: '100%',
    alignSelf: 'center',
  },
  topGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 170,
  },
  bottomGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 250,
  },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(15, 10, 35, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 14,
    gap: 10,
    zIndex: 20,
  },
  instaTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topPlusBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  instaCenterSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  instaModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  instaFriendsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  instaModeText: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 18,
    fontWeight: '700',
  },
  instaModeTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  friendsAvatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  friendMiniAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  modeDropdownCard: {
    alignSelf: 'center',
    backgroundColor: 'rgba(18, 12, 36, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    paddingVertical: 6,
    width: 160,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  modeDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  modeDropdownItemActive: {
    backgroundColor: 'rgba(124, 58, 237, 0.28)',
  },
  modeDropdownText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  bottomAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 72,
  },
  bottomAuthorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  bottomAuthorAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomAuthorInitial: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  bottomAuthorName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  followPillBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
    backgroundColor: 'rgba(15, 10, 35, 0.35)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    flexShrink: 0,
  },
  followPillBtnActive: {
    borderColor: '#A78BFA',
    backgroundColor: 'rgba(124, 58, 237, 0.6)',
  },
  followPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  rightRail: {
    position: 'absolute',
    right: 12,
    bottom: 24,
    alignItems: 'center',
    gap: 15,
    zIndex: 15,
  },
  railBtn: {
    alignItems: 'center',
    gap: 3,
  },
  railMoreBtn: {
    padding: 4,
    marginTop: 2,
  },
  railCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  musicDiscBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(20, 15, 40, 0.75)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  bottomInfoWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 10,
    gap: 8,
    zIndex: 12,
  },
  captionText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    paddingRight: 72,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingRight: 72,
  },
  tagChip: {
    backgroundColor: 'rgba(98, 32, 254, 0.85)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  audioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingRight: 64,
  },
  audioBadgeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  audioMiniBox: {
    width: 30,
    height: 30,
    borderRadius: 7,
    backgroundColor: 'rgba(25, 20, 45, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioTextPill: {
    backgroundColor: 'rgba(20, 15, 38, 0.72)',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexShrink: 1,
  },
  audioText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  swipeHintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#6D28D9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  swipeHintText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  progressTrack: {
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
    backgroundColor: '#0E0720',
  },
  emptyIconCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: 'rgba(139, 92, 246, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptySub: {
    color: '#CBD5E1',
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
  },
  createReelBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#6220FE',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  createReelBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 5, 25, 0.52)',
  },
  sheetBox: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sheetTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 8,
  },
  commentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  commentAvatarImg: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  commentAvatarText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6220FE',
  },
  commentAuthor: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E1B4B',
  },
  commentBody: {
    fontSize: 13,
    color: '#334155',
    marginTop: 2,
    lineHeight: 18,
  },
  replyLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#6220FE',
    marginTop: 4,
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F5F3FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  replyBannerText: {
    fontSize: 12,
    color: '#5B21B6',
    fontWeight: '600',
  },
  commentComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  commentInput: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    fontSize: 13,
    color: '#1E1B4B',
  },
  sendCommentBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#6220FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareSheetBox: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '82%',
    gap: 10,
  },
  shareSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
  },
  shareSearchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#1E1B4B',
  },
  shareNoteInput: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#1E1B4B',
  },
  shareUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  shareUserSub: {
    fontSize: 11.5,
    color: '#64748B',
  },
  shareSendBtn: {
    minWidth: 70,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#6220FE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  shareSentBtn: {
    backgroundColor: '#EDE9FE',
  },
  shareSendText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  shareSentText: {
    color: '#5B21B6',
  },
  shareBottomStrip: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    gap: 10,
  },
  shareBottomLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  shareBottomIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingBottom: 4,
  },
  shareExtItem: {
    alignItems: 'center',
    gap: 6,
    minWidth: 56,
  },
  shareExtCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareExtLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
  toastPill: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    zIndex: 50,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
});
