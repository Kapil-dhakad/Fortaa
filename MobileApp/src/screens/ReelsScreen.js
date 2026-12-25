import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  Image,
  TextInput,
  Modal,
  ActivityIndicator,
  Share,
  Animated,
  Dimensions,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  Alert,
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
  getFullAvatarUrl,
} from '../services/api';

const { height: WINDOW_HEIGHT } = Dimensions.get('window');

const REEL_TABS = [
  { key: 'for_you', label: 'For you' },
  { key: 'following', label: 'Following' },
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

function formatReelTimeAgo(dateStr) {
  if (!dateStr) return 'Just now';
  const sec = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

function extractHashtags(post) {
  const collected = [];
  const pushTag = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean) return;
    const normalized = clean.startsWith('#') ? clean : `#${clean}`;
    if (!collected.some((t) => t.toLowerCase() === normalized.toLowerCase())) {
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
  if (collected.length === 0) {
    collected.push('#Fortaa', '#Reels');
  }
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
  isMuted,
  onDoubleTap,
  onProgress,
}) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [showPauseBadge, setShowPauseBadge] = useState(false);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isPortraitVideo, setIsPortraitVideo] = useState(true);
  const webVideoRef = useRef(null);
  const lastTapRef = useRef(0);
  const singleTapTimerRef = useRef(null);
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

  // Web HTML5 <video> sync (fixes expo-video web top-left alignment on square/small videos)
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = webVideoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (isActive && isPlaying) {
      el.play?.().catch(() => {});
    } else {
      el.pause?.();
    }
  }, [isActive, isPlaying, isMuted]);

  // Native expo-video sync
  useEffect(() => {
    if (Platform.OS === 'web' || !player) return;
    try {
      player.muted = isMuted;
      if (isActive && isPlaying) {
        const playRes = player.play();
        if (playRes && typeof playRes.catch === 'function') playRes.catch(() => {});
      } else {
        player.pause();
      }
    } catch {}
  }, [player, isActive, isPlaying, isMuted]);

  useEffect(() => {
    if (!isActive) {
      setIsPlaying(true);
      setShowPauseBadge(false);
      onProgress?.(0);
    }
  }, [isActive, onProgress]);

  useEffect(() => {
    if (Platform.OS === 'web' || !player || !isActive) return undefined;
    const statusSub = player.addListener?.('statusChange', (payload) => {
      if (payload?.status === 'readyToPlay') setIsBuffering(false);
      else if (payload?.status === 'loading') setIsBuffering(true);
    });
    const sourceSub = player.addListener?.('sourceLoad', (payload) => {
      const trackSize = payload?.availableVideoTracks?.[0]?.size;
      if (trackSize?.width > 0 && trackSize?.height > 0) {
        setIsPortraitVideo(trackSize.height > trackSize.width * 1.05);
      }
    });
    const timer = setInterval(() => {
      try {
        const dur = Number(player.duration) || 0;
        const cur = Number(player.currentTime) || 0;
        if (dur > 0) {
          setIsBuffering(false);
          onProgress?.(Math.max(0, Math.min(1, cur / dur)));
        }
      } catch {}
    }, 180);
    return () => {
      clearInterval(timer);
      statusSub?.remove?.();
      sourceSub?.remove?.();
    };
  }, [player, isActive, onProgress]);

  const triggerHeartBurst = () => {
    setShowHeartBurst(true);
    heartAnim.setValue(0);
    Animated.sequence([
      Animated.spring(heartAnim, { toValue: 1, friction: 4, useNativeDriver: true }),
      Animated.timing(heartAnim, { toValue: 0, duration: 260, delay: 220, useNativeDriver: true }),
    ]).start(() => setShowHeartBurst(false));
  };

  const handleSurfacePress = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 270) {
      lastTapRef.current = 0;
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      triggerHeartBurst();
      onDoubleTap?.();
    } else {
      lastTapRef.current = now;
      singleTapTimerRef.current = setTimeout(() => {
        setIsPlaying((prev) => {
          const next = !prev;
          setShowPauseBadge(!next);
          return next;
        });
        singleTapTimerRef.current = null;
      }, 270);
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={handleSurfacePress}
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
            preload="metadata"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth > 0 && v.videoHeight > 0) {
                setIsPortraitVideo(v.videoHeight > v.videoWidth * 1.05);
              }
              setIsBuffering(false);
            }}
            onCanPlay={() => setIsBuffering(false)}
            onWaiting={() => setIsBuffering(true)}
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

      {isBuffering && isActive && (
        <View style={styles.centerOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="rgba(255,255,255,0.85)" />
        </View>
      )}

      {showPauseBadge && (
        <View style={styles.centerOverlay} pointerEvents="none">
          <View style={styles.pauseCircle}>
            <Ionicons name="play" size={34} color="#FFFFFF" style={{ marginLeft: 3 }} />
          </View>
        </View>
      )}

      {showHeartBurst && (
        <View style={styles.centerOverlay} pointerEvents="none">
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
    </TouchableOpacity>
  );
}

export default function ReelsScreen({
  user,
  feedRefreshKey = 0,
  onCreateReel,
  onNavigateToProfile,
  onNavigateToMessages,
  onNavigateToRefer,
}) {
  const insets = useSafeAreaInsets();
  const topPad = getSafeTopPadding(insets, 6);

  const [activeTab, setActiveTab] = useState('for_you');
  const [reels, setReels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [containerHeight, setContainerHeight] = useState(Math.max(520, WINDOW_HEIGHT - 84));
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const [expandedCaptions, setExpandedCaptions] = useState({});

  // Follow maps
  const [followingIds, setFollowingIds] = useState(new Set());
  const [pendingIds, setPendingIds] = useState(new Set());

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

  const flatListRef = useRef(null);
  const viewabilityConfigRef = useRef({ itemVisiblePercentThreshold: 65 });
  const onViewableItemsChangedRef = useRef(({ viewableItems }) => {
    if (viewableItems && viewableItems.length > 0 && viewableItems[0].index !== null) {
      setActiveIndex(viewableItems[0].index);
      setPlaybackProgress(0);
    }
  });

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

        const list = Array.isArray(reelsRes) ? reelsRes : [];
        setReels(list);
        setActiveIndex(0);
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
    [user?.id, activeTab]
  );

  useEffect(() => {
    loadReels();
  }, [loadReels, feedRefreshKey]);

  const displayedReels = reels;

  const currentReel = displayedReels[activeIndex] || displayedReels[0] || null;
  const currentAuthorId = currentReel ? Number(currentReel.author_id || currentReel.user_id || 0) : 0;
  const isOwnCurrentReel = Boolean(user?.id && currentAuthorId && Number(user.id) === currentAuthorId);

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

  const handleShareReel = async (reel) => {
    if (!reel) return;
    try {
      await sharePostApi(reel.id, user?.id).catch(() => {});
      setReels((prev) =>
        prev.map((r) =>
          r.id === reel.id ? { ...r, shares_count: (Number(r.shares_count) || 0) + 1 } : r
        )
      );
      const reelUrl = `https://fortaa.com/reels?post=${reel.id}`;
      await Share.share({
        title: `${reel.author_name || 'Fortaa Leader'} Reel`,
        message: `${reel.author_name || 'Fortaa Leader'} shared a reel on Fortaa:\n${reel.content || ''}\n\n${reelUrl}`,
      });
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

  const activeAuthorStatus = currentReel ? getFollowState(currentAuthorId) : 'none';

  return (
    <View
      style={styles.root}
      onLayout={(e) => {
        const h = Math.round(e?.nativeEvent?.layout?.height || 0);
        if (h > 300) setContainerHeight(h);
      }}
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
            {activeTab === 'following' ? 'No Following Reels Yet' : 'No Reels Published Yet'}
          </Text>
          <Text style={styles.emptySub}>
            {activeTab === 'following'
              ? 'Connect with leaders or upload your first video reel using the + button.'
              : 'Upload a vertical video post using + to appear in Fortaa Reels!'}
          </Text>
          {onCreateReel && (
            <TouchableOpacity style={styles.createReelBtn} onPress={onCreateReel} activeOpacity={0.85}>
              <Feather name="plus-circle" size={16} color="#FFFFFF" />
              <Text style={styles.createReelBtnText}>Create Reel</Text>
            </TouchableOpacity>
          )}
        </LinearGradient>
      ) : (
        <FlatList
          ref={flatListRef}
          data={displayedReels}
          keyExtractor={(item, idx) => String(item?.id ?? idx)}
          pagingEnabled
          snapToInterval={containerHeight}
          snapToAlignment="start"
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          viewabilityConfig={viewabilityConfigRef.current}
          onViewableItemsChanged={onViewableItemsChangedRef.current}
          getItemLayout={(_, index) => ({
            length: containerHeight,
            offset: containerHeight * index,
            index,
          })}
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadReels(true);
          }}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews={Platform.OS === 'android'}
          renderItem={({ item, index }) => {
            const isActive = index === activeIndex && !commentsReel && !selectedLeader && !actionReel;
            const hashtags = extractHashtags(item);
            const isExpanded = Boolean(expandedCaptions[item.id]);
            const authorAvatarUrl = getFullAvatarUrl(item.author_avatar);
            const audioLabel = `Original Audio - ${item.author_name || 'Fortaa'}`;

            return (
              <View style={[styles.reelPage, { height: containerHeight }]}>
                <ReelVideoLayer
                  videoUrl={item.video_url}
                  isActive={isActive}
                  isMuted={isMuted}
                  onDoubleTap={() => handleToggleLike(item, true)}
                  onProgress={(ratio) => {
                    if (index === activeIndex) setPlaybackProgress(ratio);
                  }}
                />

                {/* Top & Bottom Contrast Vignette */}
                <LinearGradient
                  colors={['rgba(7,3,18,0.68)', 'rgba(7,3,18,0.12)', 'transparent']}
                  style={styles.topGradient}
                  pointerEvents="none"
                />
                <LinearGradient
                  colors={['transparent', 'rgba(7,3,18,0.45)', 'rgba(7,3,18,0.88)']}
                  style={styles.bottomGradient}
                  pointerEvents="none"
                />

                {/* ── Right Instagram Action Rail ── */}
                <View style={styles.rightRail}>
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
                    onPress={() => handleShareReel(item)}
                    activeOpacity={0.8}
                  >
                    <Feather name="send" size={25} color="#FFFFFF" />
                    <Text style={styles.railCount}>
                      {Number(item.shares_count) > 0 ? formatCompactCount(item.shares_count) : 'Share'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.railBtn}
                    onPress={() => {
                      if (onNavigateToRefer) onNavigateToRefer();
                      else handleShareReel(item);
                    }}
                    activeOpacity={0.8}
                  >
                    <Feather name="gift" size={26} color="#FFFFFF" />
                    <Text style={styles.railCount}>Gift</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.musicDiscBtn}
                    onPress={() => setIsMuted((m) => !m)}
                    activeOpacity={0.85}
                  >
                    <Feather name={isMuted ? 'volume-x' : 'music'} size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>

                {/* ── Bottom Left Caption, Hashtags & Audio Strip ── */}
                <View style={styles.bottomInfoWrap}>
                  {!!item.content && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() =>
                        setExpandedCaptions((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                    >
                      <Text
                        style={styles.captionText}
                        numberOfLines={isExpanded ? 6 : 2}
                      >
                        {item.content}
                      </Text>
                    </TouchableOpacity>
                  )}

                  <View style={styles.tagsRow}>
                    {hashtags.map((tag) => (
                      <View key={tag} style={styles.tagChip}>
                        <Text style={styles.tagText}>{tag}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.audioRow}>
                    <View style={styles.audioBadgeLeft}>
                      <View style={styles.audioMiniBox}>
                        <Feather name="music" size={13} color="#FFFFFF" />
                      </View>
                      <View style={styles.audioTextPill}>
                        <Text style={styles.audioText} numberOfLines={1}>
                          {audioLabel}
                        </Text>
                      </View>
                    </View>

                    {index === 0 && displayedReels.length > 1 && (
                      <View style={styles.swipeHintPill}>
                        <Feather name="chevron-up" size={12} color="#FFFFFF" />
                        <Text style={styles.swipeHintText}>Swipe up for next reel</Text>
                      </View>
                    )}
                  </View>

                  {/* Playback Progress Bar */}
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.round((index === activeIndex ? playbackProgress : 0) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                </View>

                {/* Keep author avatar hidden helper reference for accessibility */}
                {authorAvatarUrl ? null : null}
              </View>
            );
          }}
        />
      )}

      {/* ─── FLOATING TOP HEADER OVERLAY ─── */}
      <View style={[styles.topOverlay, { paddingTop: topPad }]} pointerEvents="box-none">
        {/* Row 1: Reels Badge + Filter Tabs */}
        <View style={styles.topTabsRow}>
          <LinearGradient colors={['#7C3AED', '#5B21B6']} style={styles.reelsPill}>
            <MaterialCommunityIcons name="movie-open-play-outline" size={14} color="#FFFFFF" />
            <Text style={styles.reelsPillText}>Reels</Text>
          </LinearGradient>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsScroll}
          >
            {REEL_TABS.map((t) => {
              const selected = activeTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={styles.tabBtn}
                  onPress={() => setActiveTab(t.key)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>
                    {t.label}
                  </Text>
                  {selected && <View style={styles.tabUnderline} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Row 2: Active Reel Author + Follow + 3-dots */}
        {currentReel && (
          <View style={styles.authorHeaderRow}>
            <TouchableOpacity
              style={styles.authorLeft}
              onPress={() => openAuthorProfile(currentReel)}
              activeOpacity={0.85}
            >
              {getFullAvatarUrl(currentReel.author_avatar) ? (
                <Image
                  source={{ uri: getFullAvatarUrl(currentReel.author_avatar) }}
                  style={styles.authorAvatar}
                />
              ) : (
                <LinearGradient colors={['#6220FE', '#9333EA']} style={styles.authorAvatar}>
                  <Text style={styles.authorAvatarInitial}>
                    {(currentReel.author_name || 'F')[0].toUpperCase()}
                  </Text>
                </LinearGradient>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.authorName} numberOfLines={1}>
                  {currentReel.author_name || 'Fortaa Leader'}
                </Text>
                <View style={styles.authorSubRow}>
                  <Text style={styles.authorHandle} numberOfLines={1}>
                    @
                    {(currentReel.author_username ||
                      String(currentReel.author_name || 'fortaa')
                        .toLowerCase()
                        .replace(/\s+/g, '_'))}
                  </Text>
                  <Text style={styles.authorTime}>• {formatReelTimeAgo(currentReel.created_at)}</Text>
                </View>
              </View>
            </TouchableOpacity>

            <View style={styles.followRow}>
              {!isOwnCurrentReel && currentAuthorId > 0 && (
                <TouchableOpacity
                  style={[
                    styles.followPillBtn,
                    activeAuthorStatus !== 'none' && styles.followPillBtnActive,
                  ]}
                  onPress={() => handleToggleFollowAuthor(currentAuthorId)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.followPillText}>
                    {activeAuthorStatus === 'accepted'
                      ? 'Following'
                      : activeAuthorStatus === 'pending'
                      ? 'Requested'
                      : 'Follow'}
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.moreDotsBtn}
                onPress={() => setActionReel(currentReel)}
              >
                <Feather name="more-vertical" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#090514',
    position: 'relative',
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
  topTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reelsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  reelsPillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  tabsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingRight: 8,
  },
  tabBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  tabLabel: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  tabUnderline: {
    marginTop: 3,
    width: '88%',
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
  topIconBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  authorLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  authorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorAvatarInitial: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  authorName: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  authorSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 1,
  },
  authorHandle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11.5,
    fontWeight: '500',
  },
  authorTime: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11.5,
  },
  headerRightCol: {
    alignItems: 'flex-end',
    gap: 7,
  },
  headerUtilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  utilIconBtn: {
    position: 'relative',
    padding: 2,
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -5,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  miniSelfAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniSelfInitial: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  followRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  followPillBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.82)',
    backgroundColor: 'rgba(15, 10, 35, 0.35)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  followPillBtnActive: {
    borderColor: '#A78BFA',
    backgroundColor: 'rgba(124, 58, 237, 0.55)',
  },
  followPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  moreDotsBtn: {
    padding: 2,
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(20, 11, 48, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(196, 181, 253, 0.4)',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 38,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    paddingVertical: 0,
  },
  rightRail: {
    position: 'absolute',
    right: 12,
    bottom: 84,
    alignItems: 'center',
    gap: 16,
    zIndex: 15,
  },
  railBtn: {
    alignItems: 'center',
    gap: 4,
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
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(20, 15, 40, 0.75)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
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
});
