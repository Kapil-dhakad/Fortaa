import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Share,
  Modal,
  FlatList,
  Dimensions,
  Alert,
  Animated,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeBottomPadding } from '../utils/safeArea';
import UserHeader from '../components/UserHeader';
import StoriesBar from '../components/StoriesBar';
import CreatePostModal from '../components/CreatePostModal';
import PostActionModal from '../components/PostActionModal';
import FeedVideoPlayer from '../components/FeedVideoPlayer';
import LeaderProfileModal from '../components/LeaderProfileModal';
import InFeedSuggestedPeople from '../components/InFeedSuggestedPeople';
import FeedGoogleAdCard from '../components/FeedGoogleAdCard';
import {
  fetchPostsApi,
  likePostApi,
  votePollApi,
  getPostCommentsApi,
  addPostCommentApi,
  sharePostApi,
  getPostLikersApi,
  toggleFollowApi,
  sendFollowRequestApi,
  cancelFollowRequestApi,
  unfollowUserApi,
  fetchFollowingIdsApi,
  getLeadersApi,
  fetchTrainersApi,
  getFullAvatarUrl,
  deletePostApi,
  getPublicAdConfigApi,
  fetchOnlineUsersApi,
} from '../services/api';

function shouldRenderFeedAd(postIndex, totalCount, interval = 6) {
  const safeInterval = Math.max(2, Number(interval) || 6);
  if ((postIndex + 1) % safeInterval === 0) return true;
  if (totalCount >= 2 && totalCount < safeInterval && postIndex === totalCount - 1) return true;
  return false;
}

const { width } = Dimensions.get('window');

// ─── DYNAMIC ASPECT-RATIO FEED IMAGE COMPONENT (CACHED & OPTIMIZED) ───
const imageRatioCache = new Map();

function FeedPostImage({ uri, style }) {
  const [aspectRatio, setAspectRatio] = useState(imageRatioCache.get(uri) || null);

  useEffect(() => {
    if (!uri) return;
    if (imageRatioCache.has(uri)) {
      setAspectRatio(imageRatioCache.get(uri));
      return;
    }
    let isMounted = true;
    Image.getSize(
      uri,
      (w, h) => {
        if (isMounted && w > 0 && h > 0) {
          // Clamp between 0.65 (portrait ~9:14) and 1.91 (landscape banner)
          const ratio = Math.max(0.65, Math.min(1.91, w / h));
          imageRatioCache.set(uri, ratio);
          setAspectRatio(ratio);
        }
      },
      () => {
        if (isMounted) {
          imageRatioCache.set(uri, 1);
          setAspectRatio(1);
        }
      }
    );
    return () => {
      isMounted = false;
    };
  }, [uri]);

  return (
    <Image
      source={{ uri, cache: 'force-cache' }}
      style={[
        styles.postMediaImg,
        aspectRatio ? { aspectRatio } : { minHeight: 260 },
        style,
      ]}
      fadeDuration={150}
      resizeMode="contain"
    />
  );
}

// ─── INSTAGRAM-STYLE POST CARD COMPONENT ───
const DashboardPostCard = React.memo(function DashboardPostCard({
  post,
  user,
  leadersMap = {},
  isFollowing,
  onToggleLike,
  onToggleFollow,
  onOpenLikers,
  onOpenComments,
  onSharePost,
  onActionMenu,
  onVote,
  timeAgo,
  onPressAuthor,
  isVideoActive = true,
  isAuthorOnline = false,
  onPostLayout,
}) {
  const hasLiked = !!post.has_liked;
  const likesCount = Number(post.likes_count) || 0;
  const commentsCount = Number(post.comments_count) || 0;
  const sharesCount = Number(post.shares_count) || 1;
  const authorInit = (post.author_name || 'U')[0].toUpperCase();
  const rawAvatar =
    post.author_avatar ||
    (leadersMap && (leadersMap[post.user_id] || leadersMap[post.author_name])) ||
    null;
  const resolvedAvatar = getFullAvatarUrl(rawAvatar);

  // Determine Instagram-style like summary text
  const myName = user?.name || 'you';
  const otherName =
    post.latest_liker_name ||
    (hasLiked ? myName : post.author_name !== myName ? post.author_name : 'Rajkumar Meena');

  let likerDisplayText = '';
  let othersCount = 0;

  if (likesCount <= 0) {
    likerDisplayText = hasLiked ? 'you' : null;
  } else if (likesCount === 1) {
    likerDisplayText = hasLiked ? 'you' : otherName;
  } else if (likesCount === 2) {
    likerDisplayText = hasLiked ? 'you' : otherName;
    othersCount = 1;
  } else {
    likerDisplayText = hasLiked ? (otherName || 'you') : otherName;
    othersCount = likesCount - 1;
  }

  // Double tap heart popup animation
  const [showHeartPopup, setShowHeartPopup] = useState(false);
  const heartScale = useRef(new Animated.Value(0)).current;
  const heartOpacity = useRef(new Animated.Value(0)).current;
  const lastImageTap = useRef(0);

  // Like button bounce animation
  const likeBtnScale = useRef(new Animated.Value(1)).current;

  const triggerDoubleTapLike = () => {
    // Optimistically like if not liked
    if (!hasLiked) {
      animateLikeButton();
      onToggleLike(post);
    }

    // Trigger big center Instagram heart popup
    setShowHeartPopup(true);
    heartScale.setValue(0);
    heartOpacity.setValue(1);

    Animated.sequence([
      Animated.spring(heartScale, {
        toValue: 1.25,
        friction: 3.5,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.timing(heartOpacity, {
        toValue: 0,
        duration: 350,
        delay: 350,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowHeartPopup(false);
    });
  };

  const handleImagePress = () => {
    const now = Date.now();
    if (now - lastImageTap.current < 300) {
      triggerDoubleTapLike();
      lastImageTap.current = 0;
    } else {
      lastImageTap.current = now;
    }
  };

  const animateLikeButton = () => {
    Animated.sequence([
      Animated.spring(likeBtnScale, {
        toValue: 1.35,
        friction: 3,
        tension: 130,
        useNativeDriver: true,
      }),
      Animated.spring(likeBtnScale, {
        toValue: 1,
        friction: 4,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const handleLikePress = () => {
    animateLikeButton();
    onToggleLike(post);
  };

  // Parse poll data if present
  let poll = null;
  if (post.poll_data) {
    try {
      poll = typeof post.poll_data === 'string' ? JSON.parse(post.poll_data) : post.poll_data;
    } catch (e) {}
  }
  const voterKey = String(user?.id || 'guest');
  const userVoteOptionId = poll?.voters ? poll.voters[voterKey] : null;
  const totalPollVotes = poll?.totalVotes || (poll?.options?.reduce((s, o) => s + (Number(o.votes) || 0), 0)) || 0;

  return (
    <View
      style={styles.postCard}
      onLayout={(e) => {
        onPostLayout && onPostLayout(post.id, e.nativeEvent.layout);
      }}
    >
      {/* Post Header (Matching User's Web Mobile Screenshot) */}
      <View style={styles.postHeader}>
        <TouchableOpacity
          style={styles.postAuthorTouchable}
          onPress={() =>
            onPressAuthor &&
            onPressAuthor({
              id: post.user_id,
              name: post.author_name,
              avatar_url: resolvedAvatar,
              designation: post.author_role,
            })
          }
          activeOpacity={0.7}
        >
          <View style={styles.authorAvatarWrap}>
            {resolvedAvatar ? (
              <Image source={{ uri: resolvedAvatar }} style={styles.postAuthorAvatar} />
            ) : (
              <LinearGradient colors={['#DC3AEE', '#5321E8']} style={styles.postAuthorAvatarCircle}>
                <Text style={styles.postAuthorAvatarText}>{authorInit}</Text>
              </LinearGradient>
            )}
            {/* Green Online Status Dot — only shown when author is actively online */}
            {isAuthorOnline && <View style={styles.onlineBadge} />}
          </View>

          <View style={styles.postAuthorInfo}>
            <Text style={styles.postAuthorName}>{post.author_name || 'Fortaa Leader'}</Text>
            <View style={styles.authorMetaRow}>
              <Text style={styles.postAuthorRole}>{post.author_role || 'Leader'}</Text>
              <Text style={styles.authorDot}>·</Text>
              <Text style={styles.postTime}>{timeAgo(post.created_at)}</Text>
            </View>
          </View>
        </TouchableOpacity>

        <View style={styles.headerRightActions}>
          <TouchableOpacity
            style={styles.postMoreBtn}
            onPress={() => onActionMenu(post)}
            activeOpacity={0.7}
          >
            <Feather name="more-vertical" size={18} color="#64748B" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Post Content Text */}
      {post.content ? (
        <Text style={styles.postText}>{post.content}</Text>
      ) : null}

      {/* Post Tags */}
      {post.tags ? (
        <View style={styles.postTagsRow}>
          {String(post.tags)
            .split(/[\s,]+/)
            .map((t) => t.trim())
            .filter(Boolean)
            .map((raw, idx) => (
              <View key={idx} style={styles.postTagPill}>
                <Text style={styles.postTagsText}>
                  {raw.startsWith('#') ? raw : `#${raw}`}
                </Text>
              </View>
            ))}
        </View>
      ) : null}

      {/* Interactive Poll Card */}
      {poll && Array.isArray(poll.options) && (
        <View style={styles.pollCard}>
          <View style={styles.pollTitleRow}>
            <Feather name="bar-chart-2" size={16} color="#10B981" />
            <Text style={styles.pollTitleText}>
              {poll.question || post.content || 'Poll'}
            </Text>
          </View>

          {poll.options.map((opt) => {
            const optVotes = Number(opt.votes) || 0;
            const pct = totalPollVotes > 0 ? Math.round((optVotes / totalPollVotes) * 100) : 0;
            const isVoted = userVoteOptionId === opt.id;

            return (
              <TouchableOpacity
                key={opt.id}
                style={[styles.pollOptionBox, isVoted && styles.pollOptionBoxVoted]}
                onPress={() => onVote(post, opt.id)}
                activeOpacity={0.7}
              >
                <View style={[styles.pollProgressFill, { width: `${pct}%` }]} />
                <View style={styles.pollOptionContentRow}>
                  <View style={styles.pollOptionLeft}>
                    <View style={[styles.pollRadio, isVoted && styles.pollRadioSelected]}>
                      {isVoted && <View style={styles.pollRadioInner} />}
                    </View>
                    <Text style={[styles.pollOptionText, isVoted && styles.pollOptionTextVoted]}>
                      {opt.text}
                    </Text>
                  </View>
                  <Text style={styles.pollPercentText}>{pct}%</Text>
                </View>
              </TouchableOpacity>
            );
          })}

          <Text style={styles.pollFooterVotes}>
            {totalPollVotes} {totalPollVotes === 1 ? 'vote' : 'votes'} · Poll active
          </Text>
        </View>
      )}

      {/* ─── POST MEDIA: VIDEO (AUTO PLAY) OR PHOTO (DOUBLE TAP TO LIKE) ─── */}
      {post.video_url || post.media_type === 'video' ? (
        <View style={styles.postMediaBox}>
          <FeedVideoPlayer
            videoUrl={post.video_url}
            thumbnailUrl={post.thumbnail_url || post.image_url}
            isActive={isVideoActive}
            onDoubleTap={triggerDoubleTapLike}
          />

          {/* Instagram Center Heart Popup Overlay */}
          {showHeartPopup && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.instagramHeartOverlay,
                {
                  opacity: heartOpacity,
                  transform: [{ scale: heartScale }],
                },
              ]}
            >
              <Ionicons name="heart" size={100} color="#FF2D55" style={styles.instagramHeartGlow} />
            </Animated.View>
          )}
        </View>
      ) : post.image_url ? (
        <TouchableOpacity
          activeOpacity={0.98}
          onPress={handleImagePress}
          style={styles.postMediaBox}
        >
          <FeedPostImage uri={post.image_url} />

          {/* Instagram Center Heart Popup Overlay */}
          {showHeartPopup && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.instagramHeartOverlay,
                {
                  opacity: heartOpacity,
                  transform: [{ scale: heartScale }],
                },
              ]}
            >
              <Ionicons name="heart" size={100} color="#FF2D55" style={styles.instagramHeartGlow} />
            </Animated.View>
          )}
        </TouchableOpacity>
      ) : null}

      {/* ─── ENGAGEMENT ROW (INSTAGRAM-STYLE LIKES & COMMENTS SUMMARY) ─── */}
      <View style={styles.engagementRow}>
        <TouchableOpacity
          style={styles.engagementLikesLeft}
          onPress={() => onOpenLikers && onOpenLikers(post.id)}
          activeOpacity={0.7}
        >
          <View style={styles.redHeartCircle}>
            <Ionicons name="heart" size={12} color="#EF4444" />
          </View>
          {post.latest_liker_avatar ? (
            <Image source={{ uri: post.latest_liker_avatar }} style={styles.likerThumbAvatar} />
          ) : null}
          <Text style={styles.engagementLikesText} numberOfLines={1}>
            {likerDisplayText ? (
              <>
                Liked by <Text style={styles.engagementBold}>{likerDisplayText}</Text>
                {othersCount > 0 ? (
                  <> and <Text style={styles.engagementBold}>{othersCount} {othersCount === 1 ? 'other' : 'others'}</Text></>
                ) : null}
              </>
            ) : (
              <Text style={styles.beFirstText}>Be the first to like this</Text>
            )}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.engagementStatsRight}
          onPress={() => onOpenComments(post)}
          activeOpacity={0.7}
        >
          <View style={styles.metricItem}>
            <Feather name="message-square" size={13} color="#64748B" />
            <Text style={styles.metricText}>{commentsCount}</Text>
          </View>
          <Text style={styles.metricDot}>·</Text>
          <View style={styles.metricItem}>
            <Feather name="share-2" size={13} color="#64748B" />
            <Text style={styles.metricText}>{sharesCount}</Text>
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.actionDivider} />

      {/* ─── ACTION BUTTONS (LIKE, COMMENT, SHARE - MATCHING WEB APP) ─── */}
      <View style={styles.actionButtonsRow}>
        {/* Like Button (Heart - Red when liked) */}
        <TouchableOpacity
          style={[styles.actionButton, hasLiked && styles.actionButtonLiked]}
          onPress={handleLikePress}
          activeOpacity={0.7}
        >
          <Animated.View style={{ transform: [{ scale: likeBtnScale }] }}>
            <Ionicons
              name={hasLiked ? 'heart' : 'heart-outline'}
              size={18}
              color={hasLiked ? '#FF2D55' : '#475569'}
            />
          </Animated.View>
          <Text style={[styles.actionBtnLabel, hasLiked && styles.actionBtnLabelLikedRed]}>
            {hasLiked ? 'Liked' : 'Like'}
          </Text>
        </TouchableOpacity>

        {/* Comment Button */}
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => onOpenComments(post)}
          activeOpacity={0.7}
        >
          <Feather name="message-square" size={17} color="#475569" />
          <Text style={styles.actionBtnLabel}>Comment</Text>
        </TouchableOpacity>

        {/* Share Button */}
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => onSharePost(post)}
          activeOpacity={0.7}
        >
          <Feather name="share-2" size={17} color="#475569" />
          <Text style={styles.actionBtnLabel}>Share</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

export default function DashboardScreen({
  user,
  feedRefreshKey = 0,
  onNavigateTab,
  onNavigateToMessages,
  onNavigateToProfile,
  onNavigateToNotifications,
  onNavigateToSettings,
  onNavigateToRefer,
  onBoostPost,
  onLogout,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const insets = useSafeAreaInsets();
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setIsKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setIsKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);
  const [posts, setPosts] = useState([]);
  const [leadersMap, setLeadersMap] = useState({});
  const [trainersList, setTrainersList] = useState([]);
  const [leadersList, setLeadersList] = useState([]);
  const [adBundle, setAdBundle] = useState({ config: null, campaigns: [] });
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [storiesRefreshKey, setStoriesRefreshKey] = useState(0);
  const [createPostVisible, setCreatePostVisible] = useState(false);
  const [composerInitialMediaUri, setComposerInitialMediaUri] = useState(null);
  const [composerInitialMediaType, setComposerInitialMediaType] = useState(null);
  const [composerInitialMediaMeta, setComposerInitialMediaMeta] = useState(null);
  const [composerInitialPollOpen, setComposerInitialPollOpen] = useState(false);

  const handleQuickOpenTextPost = () => {
    setComposerInitialMediaUri(null);
    setComposerInitialMediaType(null);
    setComposerInitialMediaMeta(null);
    setComposerInitialPollOpen(false);
    setCreatePostVisible(true);
  };

  const handleQuickPickPhoto = async () => {
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Denied', 'Please allow gallery access to select photos.');
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: Platform.OS !== 'web',
        quality: 0.85,
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        setComposerInitialMediaUri(asset.uri);
        setComposerInitialMediaType('image');
        setComposerInitialMediaMeta({
          fileName: asset.fileName || null,
          mimeType: asset.mimeType || null,
          fileSize: asset.fileSize || null,
        });
        setComposerInitialPollOpen(false);
        setCreatePostVisible(true);
      }
    } catch (err) {
      console.warn('Direct photo pick error:', err);
    }
  };

  const handleQuickPickVideo = async () => {
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission Denied', 'Please allow gallery access to select videos.');
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        allowsEditing: false,
        quality: 0.85,
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        if (asset.fileSize && asset.fileSize > 100 * 1024 * 1024) {
          Alert.alert('Video Too Large', 'Please select a video smaller than 100MB.');
          return;
        }
        setComposerInitialMediaUri(asset.uri);
        setComposerInitialMediaType('video');
        setComposerInitialMediaMeta({
          fileName: asset.fileName || null,
          mimeType: asset.mimeType || null,
          fileSize: asset.fileSize || null,
        });
        setComposerInitialPollOpen(false);
        setCreatePostVisible(true);
      }
    } catch (err) {
      console.warn('Direct video pick error:', err);
    }
  };

  const handleQuickOpenPoll = () => {
    setComposerInitialMediaUri(null);
    setComposerInitialMediaType(null);
    setComposerInitialMediaMeta(null);
    setComposerInitialPollOpen(true);
    setCreatePostVisible(true);
  };

  // Comments Modal State
  const [activeCommentsPost, setActiveCommentsPost] = useState(null);
  const [commentsList, setCommentsList] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [newCommentText, setNewCommentText] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [replyingToComment, setReplyingToComment] = useState(null);
  const commentInputRef = useRef(null);

  // Post Likers Modal State
  const [likersModalPostId, setLikersModalPostId] = useState(null);
  const [likersList, setLikersList] = useState([]);
  const [likersLoading, setLikersLoading] = useState(false);

  // Follow State
  const [followingIds, setFollowingIds] = useState(new Set());
  const [pendingIds, setPendingIds] = useState(new Set());

  // Leader Profile Modal State (Opens on author avatar/name tap or search dropdown click)
  const [selectedLeader, setSelectedLeader] = useState(null);

  // Active Video in Screen Viewport
  const [activeVideoId, setActiveVideoId] = useState(null);
  const [isStoryViewerOpen, setIsStoryViewerOpen] = useState(false);

  const viewabilityConfigRef = useRef({ itemVisiblePercentThreshold: 55 });
  const onViewableItemsChangedRef = useRef(({ viewableItems }) => {
    const firstVideo = (viewableItems || []).find(
      (v) => v?.item && (v.item.video_url || v.item.media_type === 'video')
    );
    setActiveVideoId(firstVideo?.item?.id ?? null);
  });

  const handlePostLayout = useCallback(() => {}, []);

  // Pause feed videos when story viewer modal is open or when leaving Dashboard
  useEffect(() => {
    if (isStoryViewerOpen) {
      setActiveVideoId(null);
    }
  }, [isStoryViewerOpen]);

  useEffect(() => {
    return () => {
      setActiveVideoId(null);
    };
  }, []);

  // Instagram Style Three-Dots Action Menu State
  const [actionMenuPost, setActionMenuPost] = useState(null);

  const handleDeletePost = async (postId) => {
    setPosts((prev) => prev.filter((p) => String(p.id) !== String(postId)));
    try {
      await deletePostApi(postId, user?.id);
    } catch (e) {
      console.warn('Dashboard deletePost error:', e);
    }
  };

  const hasIdInSet = (setObj, targetId) => {
    if (!targetId || !setObj) return false;
    return setObj.has(targetId) || setObj.has(Number(targetId)) || setObj.has(String(targetId));
  };

  const handleTogglePersonFollow = async (person) => {
    const targetUserId = person?.id || person?.user_id;
    if (!targetUserId) return;
    if (!user?.id) {
      Alert.alert('Sign In Required', 'Please sign in to connect with leaders.');
      return;
    }
    if (!person?.isTrainer && String(targetUserId) === String(user.id)) return;

    const numId = Number(targetUserId);
    const isPending = hasIdInSet(pendingIds, numId) || hasIdInSet(pendingIds, targetUserId);
    const isFollowed = hasIdInSet(followingIds, numId) || hasIdInSet(followingIds, targetUserId);

    if (isPending) {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(targetUserId);
        next.delete(numId);
        next.delete(String(targetUserId));
        return next;
      });
      try {
        await cancelFollowRequestApi(numId, user.id);
      } catch (err) {
        console.warn('Cancel follow request error:', err);
      }
    } else if (isFollowed) {
      setFollowingIds((prev) => {
        const next = new Set(prev);
        next.delete(targetUserId);
        next.delete(numId);
        next.delete(String(targetUserId));
        return next;
      });
      try {
        await unfollowUserApi(numId, user.id);
      } catch (err) {
        console.warn('Unfollow error:', err);
      }
    } else {
      setPendingIds((prev) => new Set(prev).add(numId));
      try {
        const res = await sendFollowRequestApi(numId, user.id);
        if (res && res.status === 'accepted') {
          setPendingIds((prev) => {
            const next = new Set(prev);
            next.delete(numId);
            next.delete(targetUserId);
            next.delete(String(targetUserId));
            return next;
          });
          setFollowingIds((prev) => new Set(prev).add(numId));
          loadPosts();
          setStoriesRefreshKey((k) => k + 1);
        }
      } catch (err) {
        console.warn('Send follow request error:', err);
      }
    }
  };

  const handleOpenSuggestedProfile = (person) => {
    if (!person) return;
    if (!person.isTrainer && user?.id && String(person.id) === String(user.id)) {
      if (onNavigateToProfile) onNavigateToProfile();
      return;
    }
    const isFollowed = hasIdInSet(followingIds, person.id);
    const isPending = !isFollowed && hasIdInSet(pendingIds, person.id);
    const raw = person.raw || {};
    setSelectedLeader({
      ...raw,
      id: person.id,
      name: person.name,
      username: person.username || raw.username,
      avatar_url: person.avatar_url || raw.avatar_url,
      designation: person.role || raw.designation || 'Leader',
      role: person.role || raw.role || 'Leader',
      company_brand: person.company || raw.company_brand || 'Fortaa',
      location: person.location || raw.location || 'India',
      bio: person.bio || raw.bio || '',
      isTrainer: !!person.isTrainer,
      followers: person.stats,
      followers_count: raw.followers_count,
      following_count: raw.following_count,
      posts_count: raw.posts_count,
      cover_url: raw.cover_url,
      skills: raw.skills,
      created_at: raw.created_at,
      profile_visibility: raw.profile_visibility || 'public',
      follow_status: isFollowed ? 'accepted' : isPending ? 'pending' : (person.follow_status || 'none'),
    });
  };

  const handleToggleFollow = async (post) => {
    const targetUserId = post.user_id;
    if (!targetUserId || !user?.id) return;

    const nextSet = new Set(followingIds);
    const wasFollowing = nextSet.has(targetUserId);
    if (wasFollowing) {
      nextSet.delete(targetUserId);
    } else {
      nextSet.add(targetUserId);
    }
    setFollowingIds(nextSet);

    try {
      await toggleFollowApi(targetUserId, user.id);
    } catch (err) {
      console.warn('Follow error:', err);
    }
  };

  const handleOpenLikers = async (postId) => {
    setLikersModalPostId(postId);
    setLikersLoading(true);
    try {
      const likers = await getPostLikersApi(postId, user?.id);
      setLikersList(likers || []);
    } catch (err) {
      setLikersList([]);
    } finally {
      setLikersLoading(false);
    }
  };

  const feedCacheKey = `@fortaa_cached_feed_${user?.id || 'guest'}`;

  // Hydrate cached feed immediately on mount for instant startup render (stale-while-revalidate)
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(feedCacheKey)
      .then((raw) => {
        if (!active || !raw) return;
        try {
          const cached = JSON.parse(raw);
          if (Array.isArray(cached?.posts) && cached.posts.length > 0) {
            setPosts((prev) => (prev.length === 0 ? cached.posts : prev));
            if (cached.leadersMap) setLeadersMap((prev) => (Object.keys(prev).length === 0 ? cached.leadersMap : prev));
            if (Array.isArray(cached.trainersList)) setTrainersList((prev) => (prev.length === 0 ? cached.trainersList : prev));
            if (Array.isArray(cached.leadersList)) setLeadersList((prev) => (prev.length === 0 ? cached.leadersList : prev));
            if (cached.adBundle?.config) setAdBundle((prev) => (prev.config ? prev : cached.adBundle));
            setLoading(false);
          }
        } catch {
          // Ignore corrupted cache
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [feedCacheKey]);

  // Load real posts immediately without blocking on secondary metadata (leaders, trainers, ads)
  const loadPosts = async () => {
    const postsPromise = fetchPostsApi({ userId: user?.id, filter: 'all', currentUserId: user?.id })
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setPosts(list);
        const topPost = list[0];
        if (topPost && (topPost.video_url || topPost.media_type === 'video')) {
          setActiveVideoId(topPost.id);
        } else {
          setActiveVideoId(null);
        }
        setLoading(false);
        setRefreshing(false);
        return list;
      })
      .catch(() => {
        setLoading(false);
        setRefreshing(false);
        return [];
      });

    const metaPromise = Promise.all([
      getLeadersApi(user?.id).catch(() => []),
      fetchTrainersApi().catch(() => []),
      fetchFollowingIdsApi(user?.id).catch(() => ({ followingIds: [], pendingIds: [] })),
      getPublicAdConfigApi().catch(() => null),
    ]).then(([leaders, trainers, followData, adsRes]) => {
      if (adsRes?.config) {
        setAdBundle(adsRes);
      }
      const lMap = {};
      const nextFollowing = new Set((followData?.followingIds || []).map(Number));
      const nextPending = new Set((followData?.pendingIds || []).map(Number));
      let nextLeadersList = [];

      if (Array.isArray(leaders)) {
        leaders.forEach((l) => {
          const av = l.avatarUrl || l.avatar_url || l.avatar;
          if (av) {
            if (l.id) lMap[l.id] = av;
            if (l.name) lMap[l.name] = av;
          }
          if (l.follow_status === 'accepted' && l.id) {
            nextFollowing.add(Number(l.id));
          } else if (l.follow_status === 'pending' && l.id) {
            nextPending.add(Number(l.id));
          }
        });
        nextLeadersList = leaders.filter((l) => !user?.id || String(l.id) !== String(user.id));
        setLeadersList(nextLeadersList);
      }
      if (Array.isArray(trainers)) {
        setTrainersList(trainers);
      }
      setFollowingIds(nextFollowing);
      setPendingIds(nextPending);
      setLeadersMap(lMap);
      return { lMap, trainers: Array.isArray(trainers) ? trainers : [], nextLeadersList, adsRes };
    });

    try {
      const [latestPosts, meta] = await Promise.all([postsPromise, metaPromise]);
      AsyncStorage.setItem(
        feedCacheKey,
        JSON.stringify({
          posts: latestPosts.slice(0, 15),
          leadersMap: meta.lMap,
          trainersList: meta.trainers.slice(0, 10),
          leadersList: meta.nextLeadersList.slice(0, 15),
          adBundle: meta.adsRes || null,
        })
      ).catch(() => {});
    } catch (err) {
      console.warn('Failed to load posts:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, [user, feedRefreshKey]);

  useEffect(() => {
    let mounted = true;
    const syncOnline = () => {
      fetchOnlineUsersApi(user?.id).then((ids) => {
        if (mounted && Array.isArray(ids)) setOnlineUserIds(ids.map(String));
      }).catch(() => {});
    };
    syncOnline();
    const t = setInterval(syncOnline, 20000);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, [user?.id]);

  // Handle Like / Unlike (Instagram-style optimistic update)
  const handleToggleLike = async (post) => {
    const wasLiked = !!post.has_liked;
    const prevCount = Number(post.likes_count) || 0;
    const myName = user?.name || 'you';
    const myAvatar = user?.avatarUrl || user?.avatar_url;

    // Optimistic UI update
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === post.id) {
          const nextLiked = !wasLiked;
          return {
            ...p,
            has_liked: nextLiked,
            likes_count: wasLiked ? Math.max(0, prevCount - 1) : prevCount + 1,
            latest_liker_name: nextLiked ? myName : p.latest_liker_name,
            latest_liker_avatar: nextLiked ? (myAvatar || p.latest_liker_avatar) : p.latest_liker_avatar,
          };
        }
        return p;
      })
    );

    // Call API
    try {
      await likePostApi(post.id, user?.id);
    } catch (err) {
      console.warn('Like API error:', err);
    }
  };

  // Handle Poll Vote
  const handleVote = async (post, optionId) => {
    try {
      // Call API
      const res = await votePollApi(post.id, optionId, user?.id);
      if (res.success && res.pollData) {
        setPosts((prev) =>
          prev.map((p) => {
            if (p.id === post.id) {
              return { ...p, poll_data: res.pollData };
            }
            return p;
          })
        );
      }
    } catch (err) {
      console.warn('Vote error:', err);
    }
  };

  // Handle Comments Modal Open
  const handleOpenComments = async (post) => {
    setActiveCommentsPost(post);
    setCommentsLoading(true);
    setNewCommentText('');
    setReplyingToComment(null);
    try {
      const list = await getPostCommentsApi(post.id);
      setCommentsList(list);
    } catch (err) {
      console.warn('Fetch comments error:', err);
      setCommentsList([]);
    } finally {
      setCommentsLoading(false);
    }
  };

  // Reply to Comment (Instagram / Web Mobile style)
  const handleReplyToComment = (comment) => {
    const authorName = comment.author_name || 'Member';
    setReplyingToComment({ id: comment.id, author_name: authorName });
    const mention = `@${authorName} `;
    setNewCommentText((prev) => {
      if (prev.startsWith(mention)) return prev;
      return `${mention}${prev.replace(/^@[a-zA-Z0-9_.\s]+/, '')}`;
    });
    if (commentInputRef.current) {
      commentInputRef.current.focus();
    }
  };

  const handleCancelReplyComment = () => {
    setReplyingToComment(null);
    setNewCommentText((prev) => prev.replace(/^@[a-zA-Z0-9_.\s]+/, ''));
  };

  // Submit New Comment
  const handleAddComment = async () => {
    if (!newCommentText.trim() || !activeCommentsPost) return;

    const trimmedText = newCommentText.trim();
    try {
      setIsSubmittingComment(true);
      const newComment = await addPostCommentApi(activeCommentsPost.id, {
        userId: user?.id || null,
        authorName: user?.name || 'Fortaa Leader',
        authorAvatar: user?.avatarUrl || user?.avatar_url || null,
        authorRole: user?.designation || user?.accountType || 'Member',
        text: trimmedText,
        content: trimmedText,
      });

      setCommentsList((prev) => [newComment, ...prev]);
      setNewCommentText('');
      setReplyingToComment(null);

      // Update comment count on post
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id === activeCommentsPost.id) {
            return {
              ...p,
              comments_count: (Number(p.comments_count) || 0) + 1,
            };
          }
          return p;
        })
      );
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to post comment');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Handle Share Post
  const handleSharePost = async (post) => {
    try {
      await sharePostApi(post.id, user?.id);
      const postUrl = `https://fortaa.com/post/${post.id}`;
      await Share.share({
        title: `Post by ${post.author_name}`,
        message: `${post.author_name} on Fortaa:\n"${post.content}"\n\nCheck it out: ${postUrl}`,
      });
    } catch (err) {
      console.warn('Share error:', err);
    }
  };

  // When a post is created
  const handlePostCreated = (newPost) => {
    setPosts((prev) => [newPost, ...prev]);
  };

  // Format Time Ago
  const timeAgo = (dateStr) => {
    if (!dateStr) return 'Just now';
    const seconds = Math.floor((new Date() - new Date(dateStr)) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    return `${Math.floor(days / 7)}w`;
  };

  const filteredPosts = useMemo(() => {
    if (!searchQuery.trim()) return posts;
    const q = searchQuery.toLowerCase();
    return posts.filter(
      (p) =>
        (p.content || '').toLowerCase().includes(q) ||
        (p.author_name || '').toLowerCase().includes(q) ||
        (p.tags || '').toLowerCase().includes(q)
    );
  }, [posts, searchQuery]);

  const userInitial = (user?.name || 'Y')[0].toUpperCase();

  const renderFeedHeader = () => (
    <>
      {/* 2. Real Instagram-like Story Bar */}
      <StoriesBar
        user={user}
        refreshKey={storiesRefreshKey}
        onStoryModalOpenChange={setIsStoryViewerOpen}
        onNavigateTab={onNavigateTab}
        onAuthorPress={(author) => {
          if (author?.id && Number(author.id) === Number(user?.id)) {
            if (onNavigateToProfile) onNavigateToProfile();
          } else if (author?.id) {
            setSelectedLeader(author);
          }
        }}
      />

      {/* 3. Create Post Trigger Widget (Matching Web Mobile Screenshot) */}
      <View style={styles.createPostCard}>
        <TouchableOpacity
          style={styles.createPostInputRow}
          onPress={handleQuickOpenTextPost}
          activeOpacity={0.8}
        >
          {user?.avatarUrl || user?.avatar_url ? (
            <Image
              source={{ uri: user.avatarUrl || user.avatar_url }}
              style={styles.createPostAvatarImg}
            />
          ) : (
            <LinearGradient colors={['#DC3AEE', '#5321E8']} style={styles.createPostAvatarCircle}>
              <Text style={styles.createPostAvatarText}>{userInitial}</Text>
            </LinearGradient>
          )}
          <View style={styles.fakeInput}>
            <Text style={styles.fakeInputPlaceholder}>
              Share your thoughts, success, opportunity or updates...
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.createPostActionsRow}>
          <View style={styles.mediaPillsRow}>
            <TouchableOpacity
              style={styles.mediaPill}
              onPress={handleQuickPickPhoto}
              activeOpacity={0.7}
            >
              <Feather name="image" size={14} color="#334155" />
              <Text style={styles.mediaPillText}>Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.mediaPill}
              onPress={handleQuickPickVideo}
              activeOpacity={0.7}
            >
              <Feather name="video" size={14} color="#334155" />
              <Text style={styles.mediaPillText}>Video</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.mediaPill}
              onPress={handleQuickOpenPoll}
              activeOpacity={0.7}
            >
              <Feather name="bar-chart-2" size={14} color="#334155" />
              <Text style={styles.mediaPillText}>Poll</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.btnPost}
            onPress={handleQuickOpenTextPost}
            activeOpacity={0.85}
          >
            <Text style={styles.btnPostText}>Post</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 3.5 Refer & Earn Promo Banner */}
      {onNavigateToRefer && (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={onNavigateToRefer}
          style={styles.referBannerWrap}
        >
          <LinearGradient
            colors={['#420191', '#5A2CE4', '#9E04C3']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.referBannerCard}
          >
            <View style={styles.referBannerLeft}>
              <View style={styles.referIconCircle}>
                <Feather name="gift" size={18} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.referBannerTitle}>Refer &amp; Earn</Text>
                <Text style={styles.referBannerSub}>Invite friends · ₹10 + 5-level bonus</Text>
              </View>
            </View>
            <View style={styles.referBannerBtn}>
              <Text style={styles.referBannerBtnText}>Invite ›</Text>
            </View>
          </LinearGradient>
        </TouchableOpacity>
      )}
    </>
  );

  const renderFeedEmpty = () => {
    if (loading) {
      return (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#5321E8" />
          <Text style={styles.loadingText}>Loading network updates...</Text>
        </View>
      );
    }
    return (
      <View style={styles.emptyFeed}>
        <Feather name="rss" size={48} color="#C4B5FD" />
        <Text style={styles.emptyFeedTitle}>No posts yet</Text>
        <Text style={styles.emptyFeedSub}>
          Be the first to share an update with the Fortaa network!
        </Text>
        <TouchableOpacity
          style={styles.emptyCreateBtn}
          onPress={() => setCreatePostVisible(true)}
        >
          <Text style={styles.emptyCreateBtnText}>+ Create Post</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* 1. Purple Header Bar with Search */}
      <UserHeader
        user={user}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSelectLeader={(person) => setSelectedLeader({ id: person.id, name: person.name })}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToNotifications={onNavigateToNotifications || (() => {})}
        onNavigateToProfile={onNavigateToProfile}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      <FlatList
        data={filteredPosts}
        keyExtractor={(item, idx) => String(item?.id ?? idx)}
        contentContainerStyle={styles.feedContent}
        showsVerticalScrollIndicator={false}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={5}
        updateCellsBatchingPeriod={40}
        removeClippedSubviews={Platform.OS === 'android'}
        viewabilityConfig={viewabilityConfigRef.current}
        onViewableItemsChanged={onViewableItemsChangedRef.current}
        ListHeaderComponent={renderFeedHeader()}
        ListEmptyComponent={renderFeedEmpty()}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadPosts();
              setStoriesRefreshKey((k) => k + 1);
            }}
            tintColor="#5321E8"
          />
        }
        renderItem={({ item: post, index: pIdx }) => (
          <>
            <DashboardPostCard
              post={post}
              user={user}
              leadersMap={leadersMap}
              isFollowing={followingIds.has(post.user_id) || followingIds.has(Number(post.user_id))}
              onToggleLike={handleToggleLike}
              onToggleFollow={handleToggleFollow}
              onOpenLikers={handleOpenLikers}
              onOpenComments={handleOpenComments}
              onSharePost={handleSharePost}
              onActionMenu={setActionMenuPost}
              onVote={handleVote}
              timeAgo={timeAgo}
              onPressAuthor={(author) => setSelectedLeader(author)}
              isVideoActive={!isStoryViewerOpen && activeVideoId === post.id}
              isAuthorOnline={onlineUserIds.includes(String(post.user_id))}
              onPostLayout={handlePostLayout}
            />
            {Boolean(onBoostPost && user?.id && Number(post.user_id || post.author_id) === Number(user.id)) && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => onBoostPost(post)}
                style={{
                  marginHorizontal: 14,
                  marginTop: -8,
                  marginBottom: 14,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: '#F5F3FF',
                  borderWidth: 1,
                  borderColor: '#DDD6FE',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Feather name="trending-up" size={15} color="#5321E8" />
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#3B0764' }}>
                    Boost this post with Fortaa Ads
                  </Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#5321E8' }}>
                  Boost →
                </Text>
              </TouchableOpacity>
            )}

            {/* 1st Slot: Trainers (after 5 posts, or at end if <= 5 posts) */}
            {((pIdx + 1) % 10 === 5 ||
              (filteredPosts.length <= 5 && pIdx === filteredPosts.length - 1)) && (
              <InFeedSuggestedPeople
                type="trainers"
                trainers={trainersList}
                leaders={leadersList}
                followingIds={followingIds}
                pendingIds={pendingIds}
                currentUserId={user?.id}
                onToggleFollow={handleTogglePersonFollow}
                onPressProfile={handleOpenSuggestedProfile}
                onViewAll={() => onNavigateTab && onNavigateTab('network')}
              />
            )}

            {/* 2nd Slot: Leaders (after 10 posts, or at end if < 10 posts) */}
            {((pIdx + 1) % 10 === 0 ||
              (filteredPosts.length > 5 &&
                filteredPosts.length < 10 &&
                pIdx === filteredPosts.length - 1) ||
              (filteredPosts.length <= 5 && pIdx === filteredPosts.length - 1)) && (
              <InFeedSuggestedPeople
                type="leaders"
                trainers={trainersList}
                leaders={leadersList}
                followingIds={followingIds}
                pendingIds={pendingIds}
                currentUserId={user?.id}
                onToggleFollow={handleTogglePersonFollow}
                onPressProfile={handleOpenSuggestedProfile}
                onViewAll={() => onNavigateTab && onNavigateTab('network')}
              />
            )}

            {/* 3rd Slot: Google AdMob Native / Sponsored In-Feed Card */}
            {shouldRenderFeedAd(pIdx, filteredPosts.length, adBundle.config?.feedAdInterval) && (
              <FeedGoogleAdCard
                config={adBundle.config}
                campaigns={adBundle.campaigns}
                slotIndex={Math.floor((pIdx + 1) / Math.max(2, Number(adBundle.config?.feedAdInterval) || 6))}
                currentUserId={user?.id}
                onNavigateTab={onNavigateTab}
              />
            )}
          </>
        )}
      />

      {/* ─── REAL INSTAGRAM / WEB STYLE POST LIKERS BOTTOM SHEET MODAL ─── */}
      <Modal
        visible={!!likersModalPostId}
        animationType="slide"
        transparent
        onRequestClose={() => setLikersModalPostId(null)}
      >
        <TouchableOpacity
          style={styles.commentsBackdrop}
          activeOpacity={1}
          onPress={() => setLikersModalPostId(null)}
        />
        <View style={[styles.likersSheet, { paddingBottom: getSafeBottomPadding(insets, 8) }]}>
          <View style={styles.commentsDragHandle} />

          <View style={styles.likersHeader}>
            <View style={styles.likersHeaderLeft}>
              <View style={styles.redHeartCircle}>
                <Ionicons name="heart" size={14} color="#EF4444" />
              </View>
              <Text style={styles.likersTitle}>People who reacted</Text>
            </View>
            <TouchableOpacity onPress={() => setLikersModalPostId(null)} style={{ padding: 4 }}>
              <Feather name="x" size={20} color="#374151" />
            </TouchableOpacity>
          </View>

          <View style={styles.commentsDivider} />

          {likersLoading ? (
            <ActivityIndicator size="small" color="#5321E8" style={{ marginTop: 24 }} />
          ) : likersList.length === 0 ? (
            <View style={styles.noCommentsWrap}>
              <Ionicons name="heart-outline" size={36} color="#CBD5E1" />
              <Text style={styles.noCommentsText}>No reactions yet</Text>
              <Text style={styles.noCommentsSub}>Be the first to react to this post!</Text>
            </View>
          ) : (
            <FlatList
              data={likersList}
              keyExtractor={(item, index) => item.id || String(index)}
              style={styles.likersScroll}
              renderItem={({ item }) => {
                const isItemFollowing = followingIds.has(item.id);
                return (
                  <View style={styles.likerItem}>
                    <View style={styles.likerAvatarCircle}>
                      {item.avatar_url ? (
                        <Image source={{ uri: item.avatar_url }} style={styles.likerAvatarImg} />
                      ) : (
                        <Text style={styles.likerAvatarText}>
                          {(item.name || 'U')[0].toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={styles.likerBody}>
                      <Text style={styles.likerName}>{item.name || 'User'}</Text>
                      <Text style={styles.likerRole}>{item.role || item.designation || 'Leader'}</Text>
                    </View>
                    {user?.id && Number(user.id) !== Number(item.id) && (
                      <TouchableOpacity
                        style={[styles.btnFollowSmall, isItemFollowing && styles.btnFollowingSmall]}
                        onPress={() => handleToggleFollow({ user_id: item.id })}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.btnFollowSmallText, isItemFollowing && styles.btnFollowingSmallText]}>
                          {isItemFollowing ? 'Following' : 'Follow'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              }}
            />
          )}
        </View>
      </Modal>

      {/* ─── REAL INSTAGRAM-LIKE COMMENTS BOTTOM SHEET MODAL ─── */}
      <Modal
        visible={!!activeCommentsPost}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setActiveCommentsPost(null);
          setReplyingToComment(null);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
          style={{ flex: 1, justifyContent: 'flex-end' }}
        >
          <TouchableOpacity
            style={styles.commentsBackdrop}
            activeOpacity={1}
            onPress={() => {
              setActiveCommentsPost(null);
              setReplyingToComment(null);
            }}
          />
          <View
            style={[
              styles.commentsSheet,
              { paddingBottom: getSafeBottomPadding(insets, 8, isKeyboardVisible) },
            ]}
          >
          <View style={styles.commentsDragHandle} />

          {/* Comments Header */}
          <View style={styles.commentsHeader}>
            <Text style={styles.commentsTitle}>Comments</Text>
            <TouchableOpacity
              onPress={() => {
                setActiveCommentsPost(null);
                setReplyingToComment(null);
              }}
            >
              <Feather name="x" size={20} color="#374151" />
            </TouchableOpacity>
          </View>

          <View style={styles.commentsDivider} />

          {/* Comments List */}
          {commentsLoading ? (
            <ActivityIndicator size="small" color="#5321E8" style={{ marginTop: 20 }} />
          ) : commentsList.length === 0 ? (
            <View style={styles.noCommentsWrap}>
              <Feather name="message-circle" size={36} color="#CBD5E1" />
              <Text style={styles.noCommentsText}>No comments yet</Text>
              <Text style={styles.noCommentsSub}>Start the conversation!</Text>
            </View>
          ) : (
            <FlatList
              data={commentsList}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(item, index) => (item.id ? String(item.id) : String(index))}
              style={styles.commentsScroll}
              renderItem={({ item }) => {
                const commentText = item.content || item.text || item.comment || '';
                const match = commentText.match(/^(@[a-zA-Z0-9_.\s]+?)\s+(.*)$/);

                return (
                  <View style={styles.commentItem}>
                    <View style={styles.commentAvatar}>
                      {item.author_avatar ? (
                        <Image
                          source={{ uri: item.author_avatar }}
                          style={styles.commentAvatarImg}
                        />
                      ) : (
                        <Text style={styles.commentAvatarText}>
                          {(item.author_name || 'U')[0].toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={styles.commentBody}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.commentAuthor}>{item.author_name || 'User'}</Text>
                        {item.author_role ? (
                          <View style={styles.commentRoleBadge}>
                            <Text style={styles.commentRoleText}>{item.author_role}</Text>
                          </View>
                        ) : null}
                      </View>

                      {/* Comment text with styled @mention if reply */}
                      <Text style={styles.commentText}>
                        {match ? (
                          <>
                            <Text style={styles.commentMention}>{match[1]} </Text>
                            {match[2]}
                          </>
                        ) : (
                          commentText
                        )}
                      </Text>

                      {/* Meta Row: Time & Reply button (Web Mobile Parity) */}
                      <View style={styles.commentMetaRow}>
                        <Text style={styles.commentTime}>
                          {timeAgo(item.created_at)}
                        </Text>
                        <TouchableOpacity
                          onPress={() => handleReplyToComment(item)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          style={styles.commentReplyBtn}
                        >
                          <Text style={styles.commentReplyText}>Reply</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              }}
            />
          )}

          {/* Replying-To Banner (Web Mobile Parity) */}
          {replyingToComment && (
            <View style={styles.replyingToBanner}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Feather name="corner-down-right" size={13} color="#5321E8" />
                <Text style={styles.replyingToText} numberOfLines={1}>
                  Replying to <Text style={styles.replyingToName}>@{replyingToComment.author_name}</Text>
                </Text>
              </View>
              <TouchableOpacity
                onPress={handleCancelReplyComment}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={styles.cancelReplyBtn}
              >
                <Feather name="x" size={14} color="#64748B" />
              </TouchableOpacity>
            </View>
          )}

          {/* Add Comment Input Bar */}
          <View style={styles.addCommentBar}>
            <TextInput
              ref={commentInputRef}
              style={styles.addCommentInput}
              placeholder={
                replyingToComment
                  ? `Reply to @${replyingToComment.author_name}...`
                  : 'Add a comment for the network...'
              }
              placeholderTextColor="#9CA3AF"
              value={newCommentText}
              onChangeText={setNewCommentText}
            />
            <TouchableOpacity
              style={[
                styles.sendCommentBtn,
                !newCommentText.trim() && styles.sendCommentBtnDisabled,
              ]}
              onPress={handleAddComment}
              disabled={isSubmittingComment || !newCommentText.trim()}
            >
              {isSubmittingComment ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Feather name="send" size={16} color="#fff" />
              )}
            </TouchableOpacity>
          </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Global Create Post Modal */}
      <CreatePostModal
        visible={createPostVisible}
        onClose={() => {
          setCreatePostVisible(false);
          setComposerInitialMediaUri(null);
          setComposerInitialMediaType(null);
          setComposerInitialMediaMeta(null);
          setComposerInitialPollOpen(false);
        }}
        user={user}
        initialMediaUri={composerInitialMediaUri}
        initialMediaType={composerInitialMediaType}
        initialMediaMeta={composerInitialMediaMeta}
        initialPollOpen={composerInitialPollOpen}
        onPostCreated={handlePostCreated}
      />

      {/* 3. Instagram-Style 3-Dots Post Action Menu Modal */}
      <PostActionModal
        visible={!!actionMenuPost}
        onClose={() => setActionMenuPost(null)}
        post={actionMenuPost}
        currentUser={user}
        onDeletePost={handleDeletePost}
        onGoToPost={(post) => {
          Alert.alert(post.author_name || 'Post', post.content || 'Viewing post');
        }}
      />

      {/* 4. Full Leader Profile Modal (Opens when tapping author name/avatar, search leader, or in-feed card) */}
      <LeaderProfileModal
        visible={!!selectedLeader}
        onClose={() => setSelectedLeader(null)}
        leaderId={selectedLeader?.id}
        leaderName={selectedLeader?.name}
        leader={selectedLeader}
        currentUser={user}
        onOpenChat={(targetUser) => {
          setSelectedLeader(null);
          if (onNavigateToMessages) onNavigateToMessages(targetUser);
        }}
        onFollowStatusChange={(targetId, newStatus) => {
          const numId = Number(targetId);
          if (newStatus === 'accepted') {
            setPendingIds((prev) => {
              const next = new Set(prev);
              next.delete(numId);
              next.delete(targetId);
              return next;
            });
            setFollowingIds((prev) => new Set(prev).add(numId));
          } else if (newStatus === 'pending') {
            setFollowingIds((prev) => {
              const next = new Set(prev);
              next.delete(numId);
              next.delete(targetId);
              return next;
            });
            setPendingIds((prev) => new Set(prev).add(numId));
          } else {
            setFollowingIds((prev) => {
              const next = new Set(prev);
              next.delete(numId);
              next.delete(targetId);
              return next;
            });
            setPendingIds((prev) => {
              const next = new Set(prev);
              next.delete(numId);
              next.delete(targetId);
              return next;
            });
          }
          loadPosts();
          setStoriesRefreshKey((k) => k + 1);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  feedContent: { paddingBottom: 30 },

  // Create Post Card
  createPostCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginHorizontal: 12,
    marginTop: 10,
    marginBottom: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  createPostInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  createPostAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createPostAvatarText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  fakeInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  fakeInputPlaceholder: { fontSize: 12.5, color: '#94A3B8' },
  createPostActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  mediaPillsRow: { flexDirection: 'row', gap: 6 },
  mediaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  mediaPillText: { fontSize: 11.5, fontWeight: '600', color: '#334155' },
  btnPost: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
  },
  btnPostText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  referBannerWrap: {
    marginHorizontal: 12,
    marginTop: 2,
    marginBottom: 8,
  },
  referBannerCard: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  referBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  referIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  referBannerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  referBannerSub: {
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.88)',
    marginTop: 1,
  },
  referBannerBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  referBannerBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#420191',
  },

  // Feed Posts
  loadingBox: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  loadingText: { fontSize: 13, color: '#64748B', fontWeight: '500' },
  emptyFeed: { alignItems: 'center', paddingVertical: 50, paddingHorizontal: 30, gap: 8 },
  emptyFeedTitle: { fontSize: 18, fontWeight: '700', color: '#1E1B4B' },
  emptyFeedSub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  emptyCreateBtn: {
    marginTop: 10,
    backgroundColor: '#5321E8',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  emptyCreateBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },

  createPostAvatarImg: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#334155',
  },

  postCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginHorizontal: 12,
    marginTop: 8,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  postHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  authorAvatarWrap: { position: 'relative', width: 42, height: 42 },
  postAuthorAvatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#334155' },
  postAuthorAvatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postAuthorAvatarText: { fontSize: 17, fontWeight: '800', color: '#fff' },
  onlineBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22C55E',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  postAuthorInfo: { flex: 1, marginLeft: 10 },
  postAuthorName: { fontSize: 14.5, fontWeight: '700', color: '#0F172A' },
  authorMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  postAuthorRole: { fontSize: 11.5, color: '#64748B' },
  authorDot: { fontSize: 12, color: '#94A3B8' },
  postTime: { fontSize: 11, color: '#94A3B8' },
  headerRightActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnFollow: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 6,
  },
  btnFollowing: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#5321E8',
  },
  btnFollowText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnFollowingText: {
    color: '#5321E8',
    fontWeight: '700',
  },
  postMoreBtn: { padding: 4 },

  postText: { fontSize: 14, color: '#1E293B', lineHeight: 21, marginBottom: 8 },
  postTagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  postTagPill: {
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#EDE9FE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  postTagsText: { fontSize: 12, color: '#5B21B6', fontWeight: '600' },

  // Poll
  pollCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
    gap: 8,
  },
  pollTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  pollTitleText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  pollOptionBox: {
    height: 40,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  pollOptionBoxVoted: { borderColor: '#5321E8' },
  pollProgressFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#EDE9FE',
  },
  pollOptionContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    zIndex: 2,
  },
  pollOptionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pollRadio: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pollRadioSelected: { borderColor: '#5321E8' },
  pollRadioInner: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#5321E8' },
  pollOptionText: { fontSize: 12.5, fontWeight: '500', color: '#334155' },
  pollOptionTextVoted: { fontWeight: '700', color: '#5321E8' },
  pollPercentText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  pollFooterVotes: { fontSize: 11, color: '#94A3B8', marginTop: 2 },

  // Media
  postMediaBox: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#0F092A',
    marginBottom: 10,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  postMediaImg: {
    width: '100%',
    maxHeight: 560,
  },
  videoPlayOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  instagramHeartOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 99,
    backgroundColor: 'transparent',
  },
  instagramHeartGlow: {
    // Pure icon without rectangular box-shadow on web
    backgroundColor: 'transparent',
  },

  // Engagement Row (Instagram / Web Exact Match)
  engagementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 2,
  },
  engagementLikesLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  redHeartCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  likerThumbAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#334155',
  },
  engagementLikesText: {
    fontSize: 12,
    color: '#334155',
    flexShrink: 1,
  },
  engagementBold: {
    fontWeight: '700',
    color: '#0F172A',
  },
  beFirstText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  engagementStatsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  metricDot: {
    fontSize: 12,
    color: '#94A3B8',
  },
  actionDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 2,
  },

  // Action Buttons Row (Like, Comment, Share)
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 6,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  actionButtonActive: {
    backgroundColor: '#F5F3FF',
  },
  actionButtonLiked: {
    backgroundColor: '#FFF1F2',
  },
  actionBtnLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  actionBtnLabelLiked: {
    color: '#5321E8',
    fontWeight: '700',
  },
  actionBtnLabelLikedRed: {
    color: '#FF2D55',
    fontWeight: '700',
  },
  postAuthorTouchable: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  // Post Likers Sheet
  likersSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '60%',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: Platform.OS === 'ios' ? 24 : 34,
  },
  likersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  likersHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  likersTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  likersScroll: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  likerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
    gap: 12,
  },
  likerAvatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  likerAvatarImg: {
    width: '100%',
    height: '100%',
  },
  likerAvatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#5321E8',
  },
  likerBody: {
    flex: 1,
  },
  likerName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  likerRole: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  btnFollowSmall: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
  },
  btnFollowingSmall: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#5321E8',
  },
  btnFollowSmallText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnFollowingSmallText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#5321E8',
  },

  // Comments Bottom Sheet
  commentsBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  commentsSheet: {
    height: '68%',
    maxHeight: '88%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: Platform.OS === 'ios' ? 24 : 34,
  },
  commentsDragHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  commentsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  commentsTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  commentsDivider: { height: 1, backgroundColor: '#F1F5F9' },
  commentsScroll: { flex: 1, paddingHorizontal: 16, paddingTop: 10 },
  noCommentsWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  noCommentsText: { fontSize: 15, fontWeight: '700', color: '#475569' },
  noCommentsSub: { fontSize: 12, color: '#94A3B8' },

  commentItem: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  commentAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAvatarText: { fontSize: 13, fontWeight: '700', color: '#5321E8' },
  commentBody: { flex: 1 },
  commentAuthor: { fontSize: 12.5, fontWeight: '700', color: '#0F172A' },
  commentText: { fontSize: 13, color: '#334155', marginTop: 2, lineHeight: 18 },
  commentAvatarImg: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  commentRoleBadge: {
    backgroundColor: '#F3F0FF',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  commentRoleText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#5321E8',
  },
  commentTime: { fontSize: 10.5, color: '#94A3B8' },
  commentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  commentReplyBtn: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  commentReplyText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  commentMention: {
    color: '#5321E8',
    fontWeight: '700',
  },
  replyingToBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F3F0FF',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: '#DDD6FE',
  },
  replyingToText: {
    fontSize: 12,
    color: '#475569',
  },
  replyingToName: {
    color: '#5321E8',
    fontWeight: '700',
  },
  cancelReplyBtn: {
    padding: 3,
  },

  addCommentBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  addCommentInput: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sendCommentBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#5321E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCommentBtnDisabled: { opacity: 0.5 },
});
