import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  RefreshControl,
  ActivityIndicator,
  Dimensions,
  Modal,
  TextInput,
  Share,
  Platform,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeBottomPadding } from '../utils/safeArea';
import UserHeader from '../components/UserHeader';
import EditProfileModal from '../components/EditProfileModal';
import LeaderProfileModal from '../components/LeaderProfileModal';
import FullImageViewerModal from '../components/FullImageViewerModal';
import FeedVideoPlayer from '../components/FeedVideoPlayer';
import {
  fetchUserProfileApi,
  fetchUserStatsApi,
  fetchUserPostsApi,
  fetchFollowersApi,
  fetchFollowingApi,
  fetchUserGroupsApi,
  fetchNetworkTeamApi,
  unfollowUserApi,
  likePostApi,
  deletePostApi,
  updatePostApi,
  addUserExperienceApi,
  updateUserExperienceApi,
  deleteUserExperienceApi,
  fetchOnlineUsersApi,
} from '../services/api';
import {
  MONTH_OPTIONS,
  EMPLOYMENT_TYPES,
  formatExperienceDateRange,
} from '../utils/experience';

const { width } = Dimensions.get('window');

const POST_TABS = ['All posts', 'Network', 'Followers', 'Groups', 'Following'];

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// Clean & robust parser for Skills & Expertise (handles JSON stringified, Postgres array syntax, and nested escapes)
function parseSkills(raw) {
  if (!raw) return [];
  let current = raw;

  for (let i = 0; i < 5; i++) {
    if (typeof current === 'string') {
      const trimmed = current.trim();
      if (
        (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
        (trimmed.startsWith('"{') && trimmed.endsWith('}"'))
      ) {
        try {
          current = JSON.parse(trimmed);
          continue;
        } catch (e) {}
      }
    }
    break;
  }

  let list = [];
  if (Array.isArray(current)) {
    list = current;
  } else if (typeof current === 'string') {
    let s = current.trim();
    while ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
      s = s.slice(1, -1).trim();
    }
    list = s.split(',');
  }

  return list
    .map((item) => {
      if (typeof item !== 'string') item = String(item);
      return item.replace(/["\\{}\[\]]/g, '').trim();
    })
    .filter(Boolean);
}

// ─────────────────────────────────────────────────────────────────────────────
// High-Fidelity Post Card Component (Dashboard & Web Quality)
// ─────────────────────────────────────────────────────────────────────────────
function ProfilePostCard({
  post,
  user,
  onToggleLike,
  onOpenPostMenu,
  isActiveVideo = false,
  onActivateVideo,
}) {
  const hasLiked = !!post.has_liked;
  const likesCount = Number(post.likes_count) || 0;
  const commentsCount = Number(post.comments_count) || 0;

  const authorName = post.author_name || user?.name || 'Fortaa Leader';
  const authorAvatar = post.author_avatar || user?.avatarUrl || user?.avatar_url;
  const authorRole = post.author_role || user?.designation || user?.accountType || 'Senior Leader';
  const authorCompany =
    post.author_company || user?.companyBrand || user?.company_brand || 'Forever Living';

  return (
    <View style={styles.postCard}>
      {/* 1. Header with Avatar, Name, Designation & 3-dots */}
      <View style={styles.postCardHeader}>
        <View style={styles.postAuthorRow}>
          <LinearGradient colors={['#DC3AEE', '#5321E8']} style={styles.postAvatarRing}>
            <View style={styles.postAvatarInner}>
              {authorAvatar ? (
                <Image source={{ uri: authorAvatar }} style={styles.postAvatarImg} />
              ) : (
                <Text style={styles.postAvatarInitial}>{(authorName[0] || 'U').toUpperCase()}</Text>
              )}
            </View>
          </LinearGradient>

          <View style={styles.postAuthorInfo}>
            <Text style={styles.postAuthorName}>{authorName}</Text>
            <View style={styles.postAuthorBadgePill}>
              <Text style={styles.postAuthorRole} numberOfLines={1}>
                {authorRole} • {authorCompany}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.postHeaderRight}>
          <Text style={styles.postTimeText}>{timeAgo(post.created_at)}</Text>
          {/* 3-dot menu button (matches Image 1: Purple 3-dots) */}
          <TouchableOpacity
            style={styles.postMenuBtn}
            onPress={(e) => {
              const pageY = e?.nativeEvent?.pageY || 200;
              const pageX = e?.nativeEvent?.pageX || 320;
              if (onOpenPostMenu) {
                onOpenPostMenu(post, pageY, pageX);
              }
            }}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
          >
            <Feather name="more-vertical" size={19} color="#7C3AED" />
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Post Content Text */}
      {post.content || post.text ? (
        <Text style={styles.postContentText}>{post.content || post.text}</Text>
      ) : null}

      {/* 3. Media Box: Video or Photo */}
      {post.video_url || post.media_type === 'video' ? (
        <TouchableOpacity
          activeOpacity={0.98}
          onPress={() => onActivateVideo && onActivateVideo(post.id)}
          style={styles.postMediaBox}
        >
          <FeedVideoPlayer
            videoUrl={post.video_url}
            thumbnailUrl={post.thumbnail_url || post.image_url}
            isActive={isActiveVideo}
            onDoubleTap={() => onToggleLike(post.id)}
          />
        </TouchableOpacity>
      ) : post.image_url || post.media_url ? (
        <TouchableOpacity
          activeOpacity={0.98}
          onPress={() => onToggleLike(post.id)}
          style={styles.postMediaBox}
        >
          <Image
            source={{ uri: post.image_url || post.media_url }}
            style={styles.postMediaImg}
            resizeMode="cover"
          />
        </TouchableOpacity>
      ) : null}

      {/* 4. Actions Row: Like, Comment, Share */}
      <View style={styles.postActionsRow}>
        <TouchableOpacity
          style={styles.postActionBtn}
          onPress={() => onToggleLike(post.id)}
          activeOpacity={0.7}
        >
          <Ionicons
            name={hasLiked ? 'heart' : 'heart-outline'}
            size={20}
            color={hasLiked ? '#EF4444' : '#64748B'}
          />
          <Text style={[styles.postActionText, hasLiked && styles.postActionTextLiked]}>
            {likesCount}
          </Text>
        </TouchableOpacity>

        <View style={styles.postActionBtn}>
          <Feather name="message-circle" size={18} color="#64748B" />
          <Text style={styles.postActionText}>{commentsCount}</Text>
        </View>

        <TouchableOpacity
          style={styles.postActionBtn}
          onPress={() => {
            const shareText = `${authorName} on Fortaa:\n${post.content || post.text || 'Check out this post on Fortaa!'}\nhttps://fortaa.com`;
            Share.share({ message: shareText });
          }}
          activeOpacity={0.7}
        >
          <Feather name="share-2" size={18} color="#64748B" />
          <Text style={styles.postActionText}>Share</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Profile Screen
// ─────────────────────────────────────────────────────────────────────────────
export default function ProfileScreen({
  user,
  onUpdateUser,
  onNavigateToMessages,
  onNavigateToNotifications,
  onNavigateToSettings,
  onNavigateToRefer,
  onLogout,
}) {
  const insets = useSafeAreaInsets();
  const [profileUser, setProfileUser] = useState(user || {});
  const [searchQuery, setSearchQuery] = useState('');
  const [activePostTab, setActivePostTab] = useState('All posts');
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [stats, setStats] = useState({ followers: 0, following: 0, posts: 0, network: 0 });
  const [myPosts, setMyPosts] = useState([]);
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);
  const [networkTeamList, setNetworkTeamList] = useState([]);
  const [joinedGroups, setJoinedGroups] = useState([]);
  const [createdGroups, setCreatedGroups] = useState([]);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState(null);
  const [activePostMenu, setActivePostMenu] = useState(null); // { post, pageY, pageX }

  useEffect(() => {
    return () => {
      setActiveVideoId(null);
    };
  }, []);

  // Social List Modal state (Instagram style popup)
  const [socialModalVisible, setSocialModalVisible] = useState(false);
  const [socialModalTab, setSocialModalTab] = useState('Followers'); // 'Followers' | 'Following' | 'Network'
  const [socialSearch, setSocialSearch] = useState('');
  const [selectedLeader, setSelectedLeader] = useState(null);
  const [fullPhotoViewer, setFullPhotoViewer] = useState({
    visible: false,
    uri: null,
    title: '',
  });

  // Edit Post Modal state
  const [editingPost, setEditingPost] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [editTags, setEditTags] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // LinkedIn-style Experience state
  const EMPTY_EXP = {
    title: '',
    company_name: '',
    employment_type: '',
    location: '',
    start_month: null,
    start_year: String(new Date().getFullYear()),
    end_month: null,
    end_year: '',
    is_current: false,
    description: '',
  };
  const [workExperiences, setWorkExperiences] = useState([]);
  const [expModalVisible, setExpModalVisible] = useState(false);
  const [editingExpId, setEditingExpId] = useState(null);
  const [savingExp, setSavingExp] = useState(false);
  const [expForm, setExpForm] = useState(EMPTY_EXP);

  const openAddExperience = () => {
    setEditingExpId(null);
    setExpForm({
      ...EMPTY_EXP,
      title: workExperiences.length === 0 ? (profileUser?.designation || '') : '',
      company_name: workExperiences.length === 0 ? (profileUser?.company_brand || profileUser?.business_name || '') : '',
    });
    setExpModalVisible(true);
  };

  const openEditExperience = (exp) => {
    setEditingExpId(exp.id);
    setExpForm({
      title: exp.title || '',
      company_name: exp.company_name || '',
      employment_type: exp.employment_type || '',
      location: exp.location || '',
      start_month: exp.start_month ? Number(exp.start_month) : null,
      start_year: exp.start_year ? String(exp.start_year) : String(new Date().getFullYear()),
      end_month: exp.end_month ? Number(exp.end_month) : null,
      end_year: exp.end_year ? String(exp.end_year) : '',
      is_current: Boolean(exp.is_current),
      description: exp.description || '',
    });
    setExpModalVisible(true);
  };

  const handleSaveExperience = async () => {
    const uid = user?.id || user?._id || profileUser?.id;
    if (!uid) return;
    if (!expForm.title.trim() || !expForm.company_name.trim()) {
      Alert.alert('Required', 'Please enter Role / Title and Company Name.');
      return;
    }
    const startYearNum = parseInt(expForm.start_year, 10);
    if (!startYearNum || isNaN(startYearNum) || startYearNum < 1950 || startYearNum > new Date().getFullYear() + 1) {
      Alert.alert('Invalid Start Year', 'Please enter a valid 4-digit start year (e.g. 2022).');
      return;
    }
    const endYearNum = !expForm.is_current && expForm.end_year.trim() ? parseInt(expForm.end_year, 10) : null;
    if (endYearNum && endYearNum < startYearNum) {
      Alert.alert('Invalid End Year', 'End year cannot be earlier than start year.');
      return;
    }

    setSavingExp(true);
    try {
      const payload = {
        title: expForm.title.trim(),
        company_name: expForm.company_name.trim(),
        employment_type: expForm.employment_type.trim(),
        location: expForm.location.trim(),
        start_month: expForm.start_month || null,
        start_year: startYearNum,
        end_month: expForm.is_current ? null : (expForm.end_month || null),
        end_year: expForm.is_current ? null : endYearNum,
        is_current: Boolean(expForm.is_current),
        description: expForm.description.trim(),
      };
      const updated = editingExpId
        ? await updateUserExperienceApi(uid, editingExpId, payload, user?.token)
        : await addUserExperienceApi(uid, payload, user?.token);
      setWorkExperiences(updated);
      setExpModalVisible(false);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not save experience.');
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExperience = (expId) => {
    const uid = user?.id || user?._id || profileUser?.id;
    if (!uid || !expId) return;
    const performDelete = async () => {
      try {
        const updated = await deleteUserExperienceApi(uid, expId, user?.token);
        setWorkExperiences(updated);
      } catch (err) {
        Alert.alert('Error', err.message || 'Could not delete experience.');
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Remove this company experience from your profile?')) {
        performDelete();
      }
      return;
    }
    Alert.alert('Remove Experience', 'Delete this company experience from your profile?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: performDelete },
    ]);
  };

  const scrollViewRef = useRef(null);
  const [postsSectionY, setPostsSectionY] = useState(0);

  // Load profile + stats + lists
  const loadProfile = useCallback(async () => {
    const currentUid = user?.id || user?._id || profileUser?.id;
    if (!currentUid) return;
    try {
      setPostsLoading(true);
      const [profile, fetchedStats, posts, followers, following, groupsData, teamData, activeOnlineIds] =
        await Promise.all([
          fetchUserProfileApi(currentUid),
          fetchUserStatsApi(currentUid),
          fetchUserPostsApi(currentUid),
          fetchFollowersApi(currentUid),
          fetchFollowingApi(currentUid),
          fetchUserGroupsApi(currentUid),
          fetchNetworkTeamApi(currentUid),
          fetchOnlineUsersApi(currentUid),
        ]);
      setOnlineUserIds(Array.isArray(activeOnlineIds) ? activeOnlineIds.map(String) : []);

      if (profile) {
        setProfileUser((prev) => ({ ...prev, ...profile }));
        if (Array.isArray(profile.work_experiences)) {
          setWorkExperiences(profile.work_experiences);
        }
      }
      if (fetchedStats) setStats(fetchedStats);

      // Filter strictly to current user's posts only
      const myFilteredPosts = Array.isArray(posts)
        ? posts.filter((p) => {
            const postUid = Number(p.user_id || p.userId);
            const myUid = Number(currentUid);
            if (postUid && myUid) return postUid === myUid;
            const currentName = user?.name || profileUser?.name || profile?.name;
            if (p.author_name && currentName) {
              return p.author_name.toLowerCase().trim() === currentName.toLowerCase().trim();
            }
            return false;
          })
        : [];
      setMyPosts(myFilteredPosts);
      const firstVid = myFilteredPosts.find((p) => p.video_url || p.media_type === 'video');
      if (firstVid) setActiveVideoId(firstVid.id);

      setFollowersList(Array.isArray(followers) ? followers : []);
      setFollowingList(Array.isArray(following) ? following : []);
      setJoinedGroups(groupsData?.joinedGroups || groupsData?.groups || []);
      setCreatedGroups(groupsData?.createdGroups || []);
      setNetworkTeamList(Array.isArray(teamData) ? teamData : []);
    } catch (e) {
      console.warn('ProfileScreen loadProfile error:', e);
    } finally {
      setPostsLoading(false);
    }
  }, [user?.id, user?.name]);

  useEffect(() => {
    if (user) setProfileUser(user);
    loadProfile();
  }, [user, loadProfile]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadProfile();
    setRefreshing(false);
  };

  const handleProfileUpdated = (updated) => {
    setProfileUser(updated);
    if (onUpdateUser) onUpdateUser(updated);
    loadProfile();
  };

  // Stat Card Handlers
  const handlePressFollowers = () => {
    setSocialModalTab('Followers');
    setSocialSearch('');
    setSocialModalVisible(true);
    setActivePostTab('Followers');
  };

  const handlePressFollowing = () => {
    setSocialModalTab('Following');
    setSocialSearch('');
    setSocialModalVisible(true);
    setActivePostTab('Following');
  };

  const handlePressNetwork = () => {
    setSocialModalTab('Network');
    setSocialSearch('');
    setSocialModalVisible(true);
    setActivePostTab('Network');
  };

  const handlePressPosts = () => {
    setActivePostTab('All posts');
    if (scrollViewRef.current) {
      scrollViewRef.current.scrollTo({ y: Math.max(0, postsSectionY - 10), animated: true });
    }
  };

  // Start Editing a Post
  const handleStartEdit = (post) => {
    setEditingPost(post);
    setEditContent(post.content || post.text || '');
    setEditTags(post.tags || '');
  };

  // Save Edited Post
  const handleSaveEdit = async () => {
    if (!editContent.trim()) {
      Alert.alert('Empty Post', 'Post content cannot be empty.');
      return;
    }
    setSavingEdit(true);
    try {
      const res = await updatePostApi(editingPost.id, {
        content: editContent.trim(),
        tags: editTags.trim(),
        userId: user.id,
      });
      if (res && res.success !== false) {
        setMyPosts((prev) =>
          prev.map((p) =>
            p.id === editingPost.id
              ? {
                  ...p,
                  content: editContent.trim(),
                  text: editContent.trim(),
                  tags: editTags.trim(),
                }
              : p
          )
        );
        Alert.alert('Success', 'Post updated successfully!');
        setEditingPost(null);
      } else {
        Alert.alert('Error', res?.message || 'Failed to update post.');
      }
    } catch (e) {
      console.warn('handleSaveEdit error:', e);
      Alert.alert('Error', 'Failed to update post.');
    } finally {
      setSavingEdit(false);
    }
  };

  // Toggle Like on My Post
  const handleToggleLike = async (postId) => {
    setMyPosts((prevPosts) =>
      prevPosts.map((p) => {
        if (p.id === postId) {
          const currentlyLiked = !!p.has_liked;
          const currentCount = Number(p.likes_count) || 0;
          return {
            ...p,
            has_liked: !currentlyLiked,
            likes_count: currentlyLiked ? Math.max(0, currentCount - 1) : currentCount + 1,
          };
        }
        return p;
      })
    );
    try {
      await likePostApi(postId, user.id);
    } catch (e) {
      console.warn('likePostApi error:', e);
    }
  };

  // Delete Post
  const executeDeletePost = async (postId) => {
    const activeUserId = user?.id || user?._id || profileUser?.id || profileUser?._id;
    // 1. Instantly remove from local posts state
    setMyPosts((prev) => prev.filter((p) => String(p.id) !== String(postId)));
    setStats((prev) => ({
      ...prev,
      posts: Math.max(0, (Number(prev.posts) || 1) - 1),
    }));
    // 2. Call backend delete API
    try {
      const res = await deletePostApi(postId, activeUserId);
      if (res && res.success === false) {
        console.warn('Failed to delete post on server:', res?.message);
        loadProfileData();
      }
    } catch (e) {
      console.warn('deletePostApi error:', e);
    }
  };

  const handleDeletePost = (postId) => {
    setActivePostMenu(null);
    if (Platform.OS === 'web') {
      const confirmed =
        typeof window !== 'undefined' && window.confirm
          ? window.confirm('Are you sure you want to delete this post? This cannot be undone.')
          : true;
      if (confirmed) {
        executeDeletePost(postId);
      }
    } else {
      Alert.alert(
        'Delete Post',
        'Are you sure you want to delete this post? This cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => executeDeletePost(postId),
          },
        ]
      );
    }
  };

  // Unfollow user
  const executeUnfollowUser = async (targetUser) => {
    const activeUserId = user?.id || user?._id || profileUser?.id || profileUser?._id;
    setFollowingList((prev) => prev.filter((u) => String(u.id) !== String(targetUser.id)));
    setStats((prev) => ({
      ...prev,
      following: Math.max(0, (Number(prev.following) || 1) - 1),
    }));
    try {
      await unfollowUserApi(targetUser.id, activeUserId);
    } catch (e) {
      console.warn('unfollowUserApi error:', e);
    }
  };

  const handleUnfollowUser = (targetUser) => {
    if (Platform.OS === 'web') {
      const confirmed =
        typeof window !== 'undefined' && window.confirm
          ? window.confirm(`Are you sure you want to unfollow ${targetUser.name || 'this user'}?`)
          : true;
      if (confirmed) {
        executeUnfollowUser(targetUser);
      }
    } else {
      Alert.alert(
        'Unfollow',
        `Are you sure you want to unfollow ${targetUser.name || 'this user'}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Unfollow',
            style: 'destructive',
            onPress: () => executeUnfollowUser(targetUser),
          },
        ]
      );
    }
  };

  const handleOpenUserProfile = (targetUser) => {
    setSocialModalVisible(false);
    setSelectedLeader(targetUser);
  };

  const handleOpenMessage = (targetUser) => {
    setSocialModalVisible(false);
    if (onNavigateToMessages) {
      onNavigateToMessages({
        id: targetUser.id || targetUser.user_id,
        name: targetUser.name,
        avatar: targetUser.avatar_url || targetUser.avatarUrl,
        designation: targetUser.designation,
      });
    }
  };

  const handleOpenGroupChat = (grp) => {
    setSocialModalVisible(false);
    if (onNavigateToMessages) {
      onNavigateToMessages({
        id: grp.id,
        name: grp.name,
        icon_url: grp.icon_url,
        is_group: true,
        isGroup: true,
      });
    }
  };

  const handleShareProfile = async () => {
    const profileId = profileUser?.id || user?.id;
    const profileUrl = profileId
      ? `https://fortaa.com/leader/${profileId}`
      : 'https://fortaa.com';
    const shareTitle = `${userName} on Fortaa`;
    const shareText = `Connect with ${userName} (${userRole} at ${userCompany}) on FORTAA!`;
    const fullShareMessage = `${shareText}\n${profileUrl}`;

    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({
            title: shareTitle,
            text: shareText,
            url: profileUrl,
          });
          return;
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(profileUrl);
        }
        if (typeof window !== 'undefined' && window.alert) {
          window.alert(`Profile link copied!\n${profileUrl}`);
        }
        return;
      }

      await Share.share({
        title: shareTitle,
        message: fullShareMessage,
        url: profileUrl,
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        Alert.alert('Share Profile', profileUrl);
      }
    }
  };

  const userName = profileUser?.name || 'Fortaa Leader';
  const userCompany =
    profileUser?.companyBrand ||
    profileUser?.company_brand ||
    profileUser?.businessName ||
    'Forever Living';
  const userRole = profileUser?.designation || profileUser?.accountType || 'Senior Leader';
  const userHandle = profileUser?.username
    ? `@${profileUser.username}`
    : profileUser?.email
    ? `@${profileUser.email.split('@')[0]}`
    : '@leader';
  const userEmail = profileUser?.email || '';
  const userCity = profileUser?.location || profileUser?.city || 'India';
  const userBio = profileUser?.bio || '';
  const userAvatar = profileUser?.avatarUrl || profileUser?.avatar_url;
  const userMemberId =
    profileUser?.memberId || profileUser?.member_id || user?.memberId || user?.id || 'Fortaa';

  const skills = parseSkills(profileUser?.skills || user?.skills);

  const followerCount =
    followersList.length || stats.followers || profileUser?.followers_count || 0;
  const followingCount =
    followingList.length || stats.following || profileUser?.following_count || 0;
  const postsCount = myPosts.length || stats.posts || profileUser?.posts_count || 0;
  const networkCount =
    networkTeamList.length || stats.network || profileUser?.network_count || 0;

  return (
    <View style={styles.container}>
      {/* 1. Purple Header Bar */}
      <UserHeader
        user={user}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigateToMessages={onNavigateToMessages}
        onNavigateToNotifications={onNavigateToNotifications || (() => {})}
        onNavigateToProfile={() => {}}
        onNavigateToSettings={onNavigateToSettings}
        onLogout={onLogout}
      />

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#5321E8']} />
        }
      >
        {/* 2. Cover Banner Card */}
        <View style={styles.coverCard}>
          {profileUser?.cover_url || profileUser?.coverUrl ? (
            <Image
              source={{ uri: profileUser.cover_url || profileUser.coverUrl }}
              style={styles.coverBgImg}
              resizeMode="cover"
            />
          ) : (
            <Image
              source={require('../../assets/dashboard/profile_cover_purple.png')}
              style={styles.coverBgImg}
              resizeMode="cover"
            />
          )}

          {/* Top-Right Action Row: Share, Edit Profile, Settings */}
          <View style={styles.coverTopActions}>
            <TouchableOpacity
              style={styles.shareProfileBtn}
              onPress={handleShareProfile}
              activeOpacity={0.85}
            >
              <Feather name="share-2" size={12} color="#FFFFFF" />
              <Text style={styles.shareProfileText}>Share</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.editProfileBtn}
              onPress={() => setEditModalOpen(true)}
              activeOpacity={0.85}
            >
              <Feather name="edit-3" size={13} color="#1E1B4B" />
              <Text style={styles.editProfileText}>Edit Profile</Text>
            </TouchableOpacity>

            {onNavigateToSettings && (
              <TouchableOpacity
                style={styles.settingsBtn}
                onPress={onNavigateToSettings}
                activeOpacity={0.85}
              >
                <Feather name="settings" size={14} color="#fff" />
              </TouchableOpacity>
            )}
          </View>

          {/* Avatar with Verified Tick (Tap to view full profile picture) */}
          <TouchableOpacity
            style={styles.avatarWrap}
            activeOpacity={0.9}
            onPress={() => {
              if (userAvatar) {
                setFullPhotoViewer({
                  visible: true,
                  uri: userAvatar,
                  title: userName,
                });
              } else {
                setEditModalOpen(true);
              }
            }}
          >
            <LinearGradient colors={['#DC3AEE', '#5321E8']} style={styles.avatarRing}>
              <View style={styles.avatarInner}>
                {userAvatar ? (
                  <Image source={{ uri: userAvatar }} style={styles.avatarRealImg} />
                ) : (
                  <Text style={styles.avatarInitial}>{(userName[0] || 'N').toUpperCase()}</Text>
                )}
              </View>
            </LinearGradient>
            <View style={styles.verifiedTick}>
              <Feather name="check" size={9} color="#5321E8" />
            </View>
          </TouchableOpacity>

          {/* User Details */}
          <Text style={styles.profileName}>{userName}</Text>

          <View style={styles.badgeRow}>
            <View style={styles.companyBadgePill}>
              <Text style={styles.diamondIcon}>💎</Text>
              <Text style={styles.companyBadgeText}>{userCompany}</Text>
              <Text style={styles.dividerPipe}> | </Text>
              <Text style={styles.roleBadgeText}>{userRole}</Text>
            </View>
          </View>

          <Text style={styles.userHandleText}>{userHandle}</Text>
        </View>

        {/* 3. Profile Complete Prompt */}
        {!userBio || !userAvatar ? (
          <TouchableOpacity
            style={styles.promptCard}
            onPress={() => setEditModalOpen(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.lightningIcon}>⚡</Text>
            <View style={styles.promptTextWrap}>
              <Text style={styles.promptText}>
                <Text style={styles.promptBold}>Complete your profile</Text> — Add photo, bio &
                skills to get <Text style={styles.promptBold}>3x more visibility</Text> in the
                network
              </Text>
            </View>
            <Text style={styles.promptLink}>Edit →</Text>
          </TouchableOpacity>
        ) : null}

        {/* 4. Stats Row — CLICKABLE CARDS (Followers, Following, Network, Posts) */}
        <View style={styles.statsRow}>
          {/* Followers Card */}
          <TouchableOpacity
            style={styles.statBox}
            onPress={handlePressFollowers}
            activeOpacity={0.7}
          >
            <View style={[styles.statIconCircle, { backgroundColor: '#EDE9FE' }]}>
              <Feather name="users" size={14} color="#7C3AED" />
            </View>
            <Text style={styles.statNumber}>{followerCount.toLocaleString()}</Text>
            <Text style={styles.statLabel}>Followers</Text>
          </TouchableOpacity>

          {/* Following Card */}
          <TouchableOpacity
            style={styles.statBox}
            onPress={handlePressFollowing}
            activeOpacity={0.7}
          >
            <View style={[styles.statIconCircle, { backgroundColor: '#DBEAFE' }]}>
              <Feather name="user-check" size={14} color="#2563EB" />
            </View>
            <Text style={styles.statNumber}>{followingCount.toLocaleString()}</Text>
            <Text style={styles.statLabel}>Following</Text>
          </TouchableOpacity>

          {/* Network Card */}
          <TouchableOpacity
            style={styles.statBox}
            onPress={handlePressNetwork}
            activeOpacity={0.7}
          >
            <View style={[styles.statIconCircle, { backgroundColor: '#D1FAE5' }]}>
              <Feather name="link" size={14} color="#059669" />
            </View>
            <Text style={styles.statNumber}>{networkCount.toLocaleString()}</Text>
            <Text style={styles.statLabel}>Network</Text>
          </TouchableOpacity>

          {/* Posts Card */}
          <TouchableOpacity style={styles.statBox} onPress={handlePressPosts} activeOpacity={0.7}>
            <View style={[styles.statIconCircle, { backgroundColor: '#FEE2E2' }]}>
              <Feather name="file-text" size={14} color="#DC2626" />
            </View>
            <Text style={styles.statNumber}>{postsCount.toLocaleString()}</Text>
            <Text style={styles.statLabel}>Posts</Text>
          </TouchableOpacity>
        </View>

        {/* 5. About Me Section */}
        <View style={styles.aboutCard}>
          <View style={styles.aboutHeaderRow}>
            <Text style={styles.aboutHeading}>About Me</Text>
            <TouchableOpacity onPress={() => setEditModalOpen(true)}>
              <Feather name="edit-2" size={15} color="#5321E8" />
            </TouchableOpacity>
          </View>

          {userBio ? (
            <Text style={styles.bioText}>{userBio}</Text>
          ) : (
            <TouchableOpacity onPress={() => setEditModalOpen(true)} activeOpacity={0.7}>
              <Text style={styles.addBioPlaceholder}>
                + Add a short bio or leadership quote...
              </Text>
            </TouchableOpacity>
          )}

          {userCity ? (
            <View style={styles.infoMetaRow}>
              <Text style={styles.metaIcon}>📍</Text>
              <Text style={styles.metaValue}>{userCity}</Text>
            </View>
          ) : null}

          {userEmail ? (
            <View style={styles.infoMetaRow}>
              <Text style={styles.metaIcon}>✉️</Text>
              <Text style={styles.metaValue}>{userEmail}</Text>
            </View>
          ) : null}

          {profileUser?.mobileNumber || profileUser?.mobile_number ? (
            <View style={styles.infoMetaRow}>
              <Text style={styles.metaIcon}>📱</Text>
              <Text style={styles.metaValue}>
                {profileUser.mobileNumber || profileUser.mobile_number}
              </Text>
            </View>
          ) : null}

          <View style={styles.sectionDivider} />

          {/* Skills */}
          <View style={styles.aboutHeaderRow}>
            <Text style={styles.subHeading}>Skills & Expertise</Text>
            <TouchableOpacity onPress={() => setEditModalOpen(true)}>
              <Feather name="plus-circle" size={15} color="#5321E8" />
            </TouchableOpacity>
          </View>

          {skills.length > 0 ? (
            <View style={styles.skillsChipsWrap}>
              {skills.map((s, idx) => (
                <View key={idx} style={styles.skillPill}>
                  <Text style={styles.skillPillText}>{s}</Text>
                </View>
              ))}
            </View>
          ) : (
            <TouchableOpacity
              style={styles.addSkillBtn}
              onPress={() => setEditModalOpen(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.addSkillText}>+ Add Skills</Text>
            </TouchableOpacity>
          )}

          {/* Social Links */}
          {profileUser?.socialLinks?.linkedin ||
          profileUser?.socialLinks?.instagram ||
          profileUser?.websiteSocial ? (
            <>
              <View style={styles.sectionDivider} />
              <Text style={styles.subHeading}>Social Links</Text>
              <View style={styles.socialLinksRow}>
                {profileUser?.socialLinks?.linkedin ? (
                  <View style={styles.socialLinkPill}>
                    <Ionicons name="logo-linkedin" size={14} color="#0A66C2" />
                    <Text style={styles.socialLinkText} numberOfLines={1}>
                      LinkedIn
                    </Text>
                  </View>
                ) : null}
                {profileUser?.socialLinks?.instagram ? (
                  <View style={styles.socialLinkPill}>
                    <Ionicons name="logo-instagram" size={14} color="#E1306C" />
                    <Text style={styles.socialLinkText}>Instagram</Text>
                  </View>
                ) : null}
                {profileUser?.websiteSocial ? (
                  <View style={styles.socialLinkPill}>
                    <Feather name="globe" size={14} color="#5321E8" />
                    <Text style={styles.socialLinkText} numberOfLines={1}>
                      Website
                    </Text>
                  </View>
                ) : null}
              </View>
            </>
          ) : null}
        </View>

        {/* 5b. LinkedIn-Style Experience Section (Current & Previous Companies) */}
        <View style={styles.aboutCard}>
          <View style={styles.aboutHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.aboutHeading}>Experience</Text>
              <Text style={styles.expSubHeading}>Current &amp; previous companies (optional)</Text>
            </View>
            <TouchableOpacity style={styles.expAddBtn} onPress={openAddExperience} activeOpacity={0.8}>
              <Feather name="plus" size={14} color="#5321E8" />
              <Text style={styles.expAddBtnText}>Add</Text>
            </TouchableOpacity>
          </View>

          {workExperiences.length > 0 ? (
            <View style={styles.expListWrap}>
              {workExperiences.map((exp, idx) => {
                const durationLine = formatExperienceDateRange(exp);
                const isLast = idx === workExperiences.length - 1;
                return (
                  <View key={exp.id} style={[styles.expRowCard, !isLast && styles.expRowDivider]}>
                    <View style={styles.expIconBadge}>
                      <Feather name="briefcase" size={17} color="#5321E8" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.expRowHeader}>
                        <View style={{ flex: 1, paddingRight: 6 }}>
                          <View style={styles.expTitleLine}>
                            <Text style={styles.expRoleTitle}>{exp.title}</Text>
                            {exp.is_current ? (
                              <View style={styles.expCurrentBadge}>
                                <Text style={styles.expCurrentText}>Current</Text>
                              </View>
                            ) : null}
                          </View>
                          <Text style={styles.expCompanyName}>
                            {exp.company_name}
                            {exp.employment_type ? ` · ${exp.employment_type}` : ''}
                          </Text>
                        </View>
                        <View style={styles.expActionIcons}>
                          <TouchableOpacity
                            style={styles.expMiniActionBtn}
                            onPress={() => openEditExperience(exp)}
                          >
                            <Feather name="edit-2" size={13} color="#475569" />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.expMiniActionBtn}
                            onPress={() => handleDeleteExperience(exp.id)}
                          >
                            <Feather name="trash-2" size={13} color="#DC2626" />
                          </TouchableOpacity>
                        </View>
                      </View>
                      {(durationLine || exp.location) ? (
                        <Text style={styles.expMetaText}>
                          {[durationLine, exp.location].filter(Boolean).join(' • ')}
                        </Text>
                      ) : null}
                      {exp.description ? (
                        <Text style={styles.expDescText}>{exp.description}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <TouchableOpacity style={styles.expEmptyBox} onPress={openAddExperience} activeOpacity={0.8}>
              <Text style={styles.expEmptyText}>
                Add your past &amp; current companies so leaders can see your journey.
              </Text>
              <Text style={styles.expEmptyCta}>+ Add Company Experience</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 6. Dynamic Content Section with Tabs */}
        <View
          style={styles.postsSectionCard}
          onLayout={(e) => setPostsSectionY(e.nativeEvent.layout.y)}
        >
          {/* Posts Tab Bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.postsTabContent}
          >
            {POST_TABS.map((tab) => (
              <TouchableOpacity
                key={tab}
                style={styles.postsTab}
                onPress={() => setActivePostTab(tab)}
              >
                <Text
                  style={[
                    styles.postsTabText,
                    activePostTab === tab && styles.postsTabTextActive,
                  ]}
                >
                  {tab}
                  {tab === 'Followers'
                    ? ` (${followersList.length})`
                    : tab === 'Following'
                    ? ` (${followingList.length})`
                    : tab === 'Network'
                    ? ` (${networkTeamList.length})`
                    : tab === 'All posts'
                    ? ` (${myPosts.length})`
                    : ''}
                </Text>
                {activePostTab === tab && <View style={styles.postsTabUnderline} />}
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.postsTabDivider} />

          {/* ── TAB 1: ALL POSTS ── */}
          {activePostTab === 'All posts' && (
            <View style={styles.tabContentArea}>
              {postsLoading ? (
                <ActivityIndicator size="small" color="#5321E8" style={{ marginVertical: 32 }} />
              ) : myPosts.length > 0 ? (
                myPosts.map((post) => (
                  <ProfilePostCard
                    key={post.id}
                    post={post}
                    user={profileUser}
                    onToggleLike={handleToggleLike}
                    onOpenPostMenu={(targetPost, pageY, pageX) => {
                      setActivePostMenu({ post: targetPost, pageY, pageX });
                    }}
                    isActiveVideo={activeVideoId === post.id}
                    onActivateVideo={(id) => setActiveVideoId(id)}
                  />
                ))
              ) : (
                <View style={styles.postsEmptyState}>
                  <LinearGradient colors={['#F5F3FF', '#EDE9FE']} style={styles.postsEmptyIconBg}>
                    <Feather name="edit-3" size={32} color="#8B5CF6" />
                  </LinearGradient>
                  <Text style={styles.postsEmptyTitle}>No posts published yet</Text>
                  <Text style={styles.postsEmptySubtitle}>
                    Share your ideas, success stories and updates with your network
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* ── TAB 2: NETWORK (Downline Team) ── */}
          {activePostTab === 'Network' && (
            <View style={styles.tabContentArea}>
              <View style={styles.tabListHeaderRow}>
                <Text style={styles.tabListTitle}>My Network Team ({networkTeamList.length})</Text>
                <Text style={styles.tabListSubtitle}>Active Downline</Text>
              </View>

              {networkTeamList.length > 0 ? (
                networkTeamList.map((member) => (
                  <View key={member.id} style={styles.socialUserRowCard}>
                    <TouchableOpacity
                      style={styles.socialUserInfo}
                      onPress={() => handleOpenUserProfile(member)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.socialAvatarWrap}>
                        {member.avatar_url ? (
                          <Image source={{ uri: member.avatar_url }} style={styles.socialAvatar} />
                        ) : (
                          <View style={styles.socialAvatarFallback}>
                            <Text style={styles.socialAvatarInitial}>
                              {(member.name || 'U')[0].toUpperCase()}
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.socialTextWrap}>
                        <Text style={styles.socialUserName}>{member.name}</Text>
                        <Text style={styles.socialUserSub}>
                          {member.designation || 'Leader'} • ID: {member.member_id || member.id}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <View style={styles.socialActionRow}>
                      <TouchableOpacity
                        style={styles.socialBtnView}
                        onPress={() => handleOpenUserProfile(member)}
                      >
                        <Text style={styles.socialBtnViewText}>View</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.socialBtnMsg}
                        onPress={() => handleOpenMessage(member)}
                      >
                        <Feather name="message-circle" size={15} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.tabEmptyBox}>
                  <Text style={{ fontSize: 36, marginBottom: 8 }}>👥</Text>
                  <Text style={styles.tabEmptyTitle}>No Network Team Members Yet</Text>
                  <Text style={styles.tabEmptySubtitle}>
                    When other members register using your Referral Member ID (
                    <Text style={{ fontWeight: '700', color: '#5321E8' }}>{userMemberId}</Text>),
                    your active downline team will appear here.
                  </Text>
                  <TouchableOpacity
                    style={styles.copyReferralBtn}
                    onPress={() => {
                      Share.share({
                        message: `Join my team on Fortaa! Register using my Referral ID: ${userMemberId}\nhttps://fortaa.com/signup?ref=${encodeURIComponent(userMemberId)}`,
                      });
                    }}
                  >
                    <Feather name="share-2" size={14} color="#FFFFFF" />
                    <Text style={styles.copyReferralText}>Share Referral ID ({userMemberId})</Text>
                  </TouchableOpacity>
                  {onNavigateToRefer && (
                    <TouchableOpacity
                      style={[styles.copyReferralBtn, { marginTop: 10, backgroundColor: '#F3E8FF', borderWidth: 1, borderColor: '#C4B5FD' }]}
                      onPress={onNavigateToRefer}
                    >
                      <Feather name="gift" size={14} color="#5321E8" />
                      <Text style={[styles.copyReferralText, { color: '#5321E8' }]}>Open Refer &amp; Earn Hub</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          )}

          {/* ── TAB 3: FOLLOWERS ── */}
          {activePostTab === 'Followers' && (
            <View style={styles.tabContentArea}>
              <View style={styles.tabListHeaderRow}>
                <Text style={styles.tabListTitle}>Followers ({followersList.length})</Text>
              </View>

              {followersList.length > 0 ? (
                followersList.map((follower) => (
                  <View key={follower.id} style={styles.socialUserRowCard}>
                    <TouchableOpacity
                      style={styles.socialUserInfo}
                      onPress={() => handleOpenUserProfile(follower)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.socialAvatarWrap}>
                        {follower.avatar_url ? (
                          <Image
                            source={{ uri: follower.avatar_url }}
                            style={styles.socialAvatar}
                          />
                        ) : (
                          <View style={styles.socialAvatarFallback}>
                            <Text style={styles.socialAvatarInitial}>
                              {(follower.name || 'U')[0].toUpperCase()}
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.socialTextWrap}>
                        <Text style={styles.socialUserName}>{follower.name}</Text>
                        <Text style={styles.socialUserSub}>
                          {follower.designation || 'Leader'} •{' '}
                          {follower.company_brand || 'Forever Living'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <View style={styles.socialActionRow}>
                      <TouchableOpacity
                        style={styles.socialBtnView}
                        onPress={() => handleOpenUserProfile(follower)}
                      >
                        <Text style={styles.socialBtnViewText}>View</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.socialBtnMsg}
                        onPress={() => handleOpenMessage(follower)}
                      >
                        <Feather name="message-circle" size={15} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.tabEmptyBox}>
                  <Text style={{ fontSize: 36, marginBottom: 8 }}>👥</Text>
                  <Text style={styles.tabEmptyTitle}>No followers yet</Text>
                  <Text style={styles.tabEmptySubtitle}>
                    When other leaders follow your profile, they will appear here.
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* ── TAB 4: GROUPS ── */}
          {activePostTab === 'Groups' && (
            <View style={styles.tabContentArea}>
              <View style={styles.tabListHeaderRow}>
                <Text style={styles.tabListTitle}>
                  Joined & Created Groups ({joinedGroups.length + createdGroups.length})
                </Text>
              </View>

              {[...createdGroups, ...joinedGroups].length > 0 ? (
                [...createdGroups, ...joinedGroups].map((grp, idx) => (
                  <View key={grp.id || idx} style={styles.socialUserRowCard}>
                    <TouchableOpacity
                      style={styles.socialUserInfo}
                      onPress={() => handleOpenGroupChat(grp)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.groupIconWrap}>
                        {grp.icon_url ? (
                          <Image source={{ uri: grp.icon_url }} style={styles.socialAvatar} />
                        ) : (
                          <View style={[styles.socialAvatarFallback, { backgroundColor: '#EDE9FE' }]}>
                            <Feather name="users" size={18} color="#7C3AED" />
                          </View>
                        )}
                      </View>
                      <View style={styles.socialTextWrap}>
                        <Text style={styles.socialUserName}>{grp.name}</Text>
                        <Text style={styles.socialUserSub}>
                          {grp.members_count || grp.memberCount || 1} members •{' '}
                          {grp.category || 'Business'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.groupOpenBtn}
                      onPress={() => handleOpenGroupChat(grp)}
                    >
                      <Text style={styles.groupOpenBtnText}>Open</Text>
                      <Feather name="arrow-right" size={12} color="#5321E8" />
                    </TouchableOpacity>
                  </View>
                ))
              ) : (
                <View style={styles.tabEmptyBox}>
                  <Text style={{ fontSize: 36, marginBottom: 8 }}>💬</Text>
                  <Text style={styles.tabEmptyTitle}>No groups joined yet</Text>
                  <Text style={styles.tabEmptySubtitle}>
                    Join business & networking groups to collaborate with fellow leaders.
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* ── TAB 5: FOLLOWING ── */}
          {activePostTab === 'Following' && (
            <View style={styles.tabContentArea}>
              <View style={styles.tabListHeaderRow}>
                <Text style={styles.tabListTitle}>Following ({followingList.length})</Text>
              </View>

              {followingList.length > 0 ? (
                followingList.map((userItem) => (
                  <View key={userItem.id} style={styles.socialUserRowCard}>
                    <TouchableOpacity
                      style={styles.socialUserInfo}
                      onPress={() => handleOpenUserProfile(userItem)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.socialAvatarWrap}>
                        {userItem.avatar_url ? (
                          <Image
                            source={{ uri: userItem.avatar_url }}
                            style={styles.socialAvatar}
                          />
                        ) : (
                          <View style={styles.socialAvatarFallback}>
                            <Text style={styles.socialAvatarInitial}>
                              {(userItem.name || 'U')[0].toUpperCase()}
                            </Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.socialTextWrap}>
                        <Text style={styles.socialUserName}>{userItem.name}</Text>
                        <Text style={styles.socialUserSub}>
                          {userItem.designation || 'Leader'} •{' '}
                          {userItem.company_brand || 'Forever Living'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <View style={styles.socialActionRow}>
                      <TouchableOpacity
                        style={styles.socialBtnView}
                        onPress={() => handleOpenUserProfile(userItem)}
                      >
                        <Text style={styles.socialBtnViewText}>View</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.socialBtnMsg}
                        onPress={() => handleOpenMessage(userItem)}
                      >
                        <Feather name="message-circle" size={15} color="#FFFFFF" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.followingPillBtn}
                        onPress={() => handleUnfollowUser(userItem)}
                      >
                        <Text style={styles.followingPillText}>Following</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.tabEmptyBox}>
                  <Text style={{ fontSize: 36, marginBottom: 8 }}>🔍</Text>
                  <Text style={styles.tabEmptyTitle}>You are not following anyone yet</Text>
                  <Text style={styles.tabEmptySubtitle}>
                    Follow top leaders and trainers to see their posts and updates here.
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* 7. Quick Actions */}
        <View style={styles.quickActionsRow}>
          {onNavigateToSettings && (
            <TouchableOpacity
              style={styles.quickActionBtn}
              onPress={onNavigateToSettings}
              activeOpacity={0.8}
            >
              <Feather name="settings" size={16} color="#5321E8" />
              <Text style={styles.quickActionText}>Settings</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.quickActionBtn}
            onPress={() => setEditModalOpen(true)}
            activeOpacity={0.8}
          >
            <Feather name="edit" size={16} color="#5321E8" />
            <Text style={styles.quickActionText}>Edit Profile</Text>
          </TouchableOpacity>
          {onLogout && (
            <TouchableOpacity
              style={[styles.quickActionBtn, styles.logoutBtn]}
              onPress={() =>
                Alert.alert('Logout', 'Are you sure you want to logout?', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Logout', style: 'destructive', onPress: onLogout },
                ])
              }
              activeOpacity={0.8}
            >
              <Feather name="log-out" size={16} color="#EF4444" />
              <Text style={[styles.quickActionText, { color: '#EF4444' }]}>Logout</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      {/* ───────────────── POST OPTIONS POPOVER MODAL (IMAGE 1 PARITY) ───────────────── */}
      <Modal
        visible={!!activePostMenu}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setActivePostMenu(null)}
      >
        <TouchableOpacity
          style={styles.postMenuModalBackdrop}
          activeOpacity={1}
          onPress={() => setActivePostMenu(null)}
        >
          <View
            style={[
              styles.postMenuDropdownCard,
              {
                top: Math.min(
                  Dimensions.get('window').height - 120,
                  (activePostMenu?.pageY || 200) + 16
                ),
                right: 14,
              },
            ]}
          >
            <TouchableOpacity
              style={styles.postMenuItem}
              onPress={() => {
                const targetPost = activePostMenu?.post;
                setActivePostMenu(null);
                if (targetPost) handleStartEdit(targetPost);
              }}
              activeOpacity={0.7}
            >
              <Feather name="edit-2" size={15} color="#475569" style={{ marginRight: 10 }} />
              <Text style={styles.postMenuItemText}>Edit Post</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.postMenuItem, styles.postMenuDelete]}
              onPress={() => {
                const targetPost = activePostMenu?.post;
                setActivePostMenu(null);
                if (targetPost) handleDeletePost(targetPost.id);
              }}
              activeOpacity={0.7}
            >
              <Feather name="trash-2" size={15} color="#DC2626" style={{ marginRight: 10 }} />
              <Text style={[styles.postMenuItemText, { color: '#DC2626' }]}>Delete Post</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ───────────────── BOTTOM SHEET: FOLLOWERS / FOLLOWING / NETWORK (IMAGE 2 PARITY) ───────────────── */}
      <Modal
        visible={socialModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setSocialModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFillObject}
            activeOpacity={1}
            onPress={() => setSocialModalVisible(false)}
          />
          <View style={[styles.socialModalCard, { paddingBottom: getSafeBottomPadding(insets, 10) }]}>
            {/* Modal Header with 3 Tabs */}
            <View style={styles.socialModalHeader}>
              <View style={styles.socialModalTabs}>
                <TouchableOpacity
                  style={[
                    styles.socialModalTabBtn,
                    socialModalTab === 'Followers' && styles.socialModalTabBtnActive,
                  ]}
                  onPress={() => {
                    setSocialModalTab('Followers');
                    setSocialSearch('');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.socialModalTabText,
                      socialModalTab === 'Followers' && styles.socialModalTabTextActive,
                    ]}
                  >
                    Followers ({followersList.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.socialModalTabBtn,
                    socialModalTab === 'Following' && styles.socialModalTabBtnActive,
                  ]}
                  onPress={() => {
                    setSocialModalTab('Following');
                    setSocialSearch('');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.socialModalTabText,
                      socialModalTab === 'Following' && styles.socialModalTabTextActive,
                    ]}
                  >
                    Following ({followingList.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.socialModalTabBtn,
                    socialModalTab === 'Network' && styles.socialModalTabBtnActive,
                  ]}
                  onPress={() => {
                    setSocialModalTab('Network');
                    setSocialSearch('');
                  }}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.socialModalTabText,
                      socialModalTab === 'Network' && styles.socialModalTabTextActive,
                    ]}
                  >
                    Network ({networkTeamList.length})
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.socialModalCloseBtn}
                onPress={() => setSocialModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.7}
              >
                <Feather name="x" size={16} color="#475569" />
              </TouchableOpacity>
            </View>

            {/* Live Search Input */}
            <View style={styles.socialSearchBox}>
              <Feather name="search" size={14} color="#94A3B8" />
              <TextInput
                style={styles.socialSearchInput}
                placeholder={`Search in ${socialModalTab.toLowerCase()}...`}
                placeholderTextColor="#94A3B8"
                value={socialSearch}
                onChangeText={setSocialSearch}
              />
              {socialSearch ? (
                <TouchableOpacity onPress={() => setSocialSearch('')}>
                  <Feather name="x-circle" size={14} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}
            </View>

            {/* List Body */}
            <ScrollView style={styles.socialModalListScroll} showsVerticalScrollIndicator={false}>
              {(() => {
                const query = socialSearch.trim().toLowerCase();
                const currentList =
                  socialModalTab === 'Followers'
                    ? followersList
                    : socialModalTab === 'Following'
                    ? followingList
                    : networkTeamList;

                const filtered = currentList.filter(
                  (u) =>
                    (u.name || '').toLowerCase().includes(query) ||
                    (u.username || '').toLowerCase().includes(query) ||
                    (u.designation || '').toLowerCase().includes(query)
                );

                if (filtered.length === 0) {
                  return (
                    <View style={styles.modalEmptyBox}>
                      <Text style={{ fontSize: 32, marginBottom: 6 }}>👥</Text>
                      <Text style={styles.modalEmptyTitle}>
                        No {socialModalTab.toLowerCase()} {query ? 'found' : 'yet'}
                      </Text>
                      <Text style={styles.modalEmptySub}>
                        {query
                          ? 'Try another search keyword.'
                          : `When members join your ${socialModalTab.toLowerCase()}, they will appear here.`}
                      </Text>
                    </View>
                  );
                }

                return filtered.map((item) => (
                  <View key={item.id} style={styles.modalUserRow}>
                    <TouchableOpacity
                      style={styles.socialUserInfo}
                      onPress={() => handleOpenUserProfile(item)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.socialAvatarWrap}>
                        {item.avatar_url ? (
                          <Image source={{ uri: item.avatar_url }} style={styles.socialAvatar} />
                        ) : (
                          <View style={styles.socialAvatarFallback}>
                            <Text style={styles.socialAvatarInitial}>
                              {(item.name || 'U')[0].toUpperCase()}
                            </Text>
                          </View>
                        )}
                        {onlineUserIds.includes(String(item.id || item.user_id)) && (
                          <View style={styles.onlineBadgeDot} />
                        )}
                      </View>
                      <View style={styles.socialTextWrap}>
                        <Text style={styles.socialUserName}>{item.name}</Text>
                        <Text style={styles.socialUserSub} numberOfLines={1}>
                          {item.designation || 'Leader'} •{' '}
                          {item.company_brand || userCompany || 'Forever Living'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <View style={styles.socialActionRow}>
                      <TouchableOpacity
                        style={styles.socialBtnView}
                        onPress={() => handleOpenUserProfile(item)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.socialBtnViewText}>View</Text>
                      </TouchableOpacity>

                      {socialModalTab === 'Following' ? (
                        <>
                          <TouchableOpacity
                            style={styles.socialBtnMsg}
                            onPress={() => handleOpenMessage(item)}
                            activeOpacity={0.8}
                          >
                            <Feather name="message-circle" size={15} color="#FFFFFF" />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.followingPillBtn}
                            onPress={() => handleUnfollowUser(item)}
                            activeOpacity={0.7}
                          >
                            <Text style={styles.followingPillText}>Following</Text>
                          </TouchableOpacity>
                        </>
                      ) : (
                        <TouchableOpacity
                          style={styles.socialBtnMsg}
                          onPress={() => handleOpenMessage(item)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.socialBtnMsgText}>Message</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ));
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ───────────────── EDIT POST MODAL ───────────────── */}
      <Modal
        visible={!!editingPost}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setEditingPost(null)}
      >
        <View style={styles.modalBackdropCenter}>
          <View style={styles.editPostModalCard}>
            {/* Header */}
            <View style={styles.editPostModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="edit-3" size={18} color="#5321E8" />
                <Text style={styles.editPostModalTitle}>Edit Post</Text>
              </View>
              <TouchableOpacity
                onPress={() => setEditingPost(null)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Feather name="x" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Author info preview */}
            <View style={styles.editAuthorRow}>
              <View style={styles.editAuthorAvatar}>
                {userAvatar ? (
                  <Image source={{ uri: userAvatar }} style={{ width: '100%', height: '100%' }} />
                ) : (
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>
                    {(userName[0] || 'U').toUpperCase()}
                  </Text>
                )}
              </View>
              <View>
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: '#1E1B4B' }}>{userName}</Text>
                <Text style={{ fontSize: 11, color: '#64748B' }}>Editing your post</Text>
              </View>
            </View>

            {/* Content Input */}
            <Text style={styles.editInputLabel}>Post Caption</Text>
            <TextInput
              style={styles.editPostInput}
              placeholder="What's on your mind? Share an update..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={4}
              value={editContent}
              onChangeText={setEditContent}
              textAlignVertical="top"
            />

            {/* Tags Input */}
            <Text style={styles.editInputLabel}>Tags (optional)</Text>
            <TextInput
              style={styles.editTagsInput}
              placeholder="e.g. #leadership #business #growth"
              placeholderTextColor="#94A3B8"
              value={editTags}
              onChangeText={setEditTags}
            />

            {/* Action Buttons */}
            <View style={styles.editPostActions}>
              <TouchableOpacity
                style={styles.editCancelBtn}
                onPress={() => setEditingPost(null)}
                disabled={savingEdit}
              >
                <Text style={styles.editCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.editSaveBtn}
                onPress={handleSaveEdit}
                disabled={savingEdit}
              >
                {savingEdit ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.editSaveText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Leader Profile Modal for Viewing Any Leader */}
      <FullImageViewerModal
        visible={fullPhotoViewer.visible}
        imageUri={fullPhotoViewer.uri}
        title={fullPhotoViewer.title}
        onClose={() => setFullPhotoViewer({ visible: false, uri: null, title: '' })}
      />

      <LeaderProfileModal
        visible={!!selectedLeader}
        leader={selectedLeader}
        currentUser={user}
        onClose={() => setSelectedLeader(null)}
        onOpenChat={(leader) => {
          setSelectedLeader(null);
          handleOpenMessage(leader);
        }}
      />

      {/* Edit Profile Modal */}
      <EditProfileModal
        visible={editModalOpen}
        user={profileUser}
        onClose={() => setEditModalOpen(false)}
        onSaved={handleProfileUpdated}
      />

      {/* Add / Edit Company Experience Modal */}
      <Modal
        visible={expModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setExpModalVisible(false)}
      >
        <View style={styles.editPostBackdrop}>
          <View style={[styles.editPostCard, { maxHeight: '88%' }]}>
            <View style={styles.editPostHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="briefcase" size={18} color="#5321E8" />
                <Text style={styles.editPostModalTitle}>
                  {editingExpId ? 'Edit Experience' : 'Add Experience'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setExpModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Feather name="x" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
              <Text style={styles.editInputLabel}>Role / Title *</Text>
              <TextInput
                style={styles.editTagsInput}
                placeholder="e.g. Senior Leader, Business Partner"
                placeholderTextColor="#94A3B8"
                value={expForm.title}
                onChangeText={(t) => setExpForm({ ...expForm, title: t })}
              />

              <Text style={styles.editInputLabel}>Company / Brand Name *</Text>
              <TextInput
                style={styles.editTagsInput}
                placeholder="e.g. Forever Living, Vestige, Own Venture"
                placeholderTextColor="#94A3B8"
                value={expForm.company_name}
                onChangeText={(t) => setExpForm({ ...expForm, company_name: t })}
              />

              <Text style={styles.editInputLabel}>Work Type (optional)</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 12 }}
                contentContainerStyle={{ gap: 6 }}
              >
                {EMPLOYMENT_TYPES.map((typeName) => {
                  const active = expForm.employment_type === typeName;
                  return (
                    <TouchableOpacity
                      key={typeName}
                      style={[styles.expTypeChip, active && styles.expTypeChipActive]}
                      onPress={() =>
                        setExpForm({
                          ...expForm,
                          employment_type: active ? '' : typeName,
                        })
                      }
                    >
                      <Text style={[styles.expTypeChipText, active && styles.expTypeChipTextActive]}>
                        {typeName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.editInputLabel}>Location (optional)</Text>
              <TextInput
                style={styles.editTagsInput}
                placeholder="e.g. Indore, MP"
                placeholderTextColor="#94A3B8"
                value={expForm.location}
                onChangeText={(t) => setExpForm({ ...expForm, location: t })}
              />

              <TouchableOpacity
                style={styles.expCheckboxRow}
                onPress={() =>
                  setExpForm({
                    ...expForm,
                    is_current: !expForm.is_current,
                    end_month: !expForm.is_current ? null : expForm.end_month,
                    end_year: !expForm.is_current ? '' : expForm.end_year,
                  })
                }
                activeOpacity={0.8}
              >
                <View style={[styles.expCheckboxBox, expForm.is_current && styles.expCheckboxBoxChecked]}>
                  {expForm.is_current ? <Feather name="check" size={12} color="#FFFFFF" /> : null}
                </View>
                <Text style={styles.expCheckboxLabel}>I am currently working in this role</Text>
              </TouchableOpacity>

              <Text style={styles.editInputLabel}>Start Month (optional)</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 10 }}
                contentContainerStyle={{ gap: 6 }}
              >
                {MONTH_OPTIONS.map((m) => {
                  const active = Number(expForm.start_month) === m.value;
                  return (
                    <TouchableOpacity
                      key={`sm-${m.value}`}
                      style={[styles.expMonthChip, active && styles.expMonthChipActive]}
                      onPress={() =>
                        setExpForm({ ...expForm, start_month: active ? null : m.value })
                      }
                    >
                      <Text style={[styles.expMonthText, active && styles.expMonthTextActive]}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.editInputLabel}>Start Year *</Text>
              <TextInput
                style={styles.editTagsInput}
                placeholder="e.g. 2022"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                maxLength={4}
                value={expForm.start_year}
                onChangeText={(t) => setExpForm({ ...expForm, start_year: t.replace(/\D/g, '') })}
              />

              {!expForm.is_current && (
                <>
                  <Text style={styles.editInputLabel}>End Month (optional)</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ marginBottom: 10 }}
                    contentContainerStyle={{ gap: 6 }}
                  >
                    {MONTH_OPTIONS.map((m) => {
                      const active = Number(expForm.end_month) === m.value;
                      return (
                        <TouchableOpacity
                          key={`em-${m.value}`}
                          style={[styles.expMonthChip, active && styles.expMonthChipActive]}
                          onPress={() =>
                            setExpForm({ ...expForm, end_month: active ? null : m.value })
                          }
                        >
                          <Text style={[styles.expMonthText, active && styles.expMonthTextActive]}>
                            {m.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <Text style={styles.editInputLabel}>End Year</Text>
                  <TextInput
                    style={styles.editTagsInput}
                    placeholder="e.g. 2024"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    maxLength={4}
                    value={expForm.end_year}
                    onChangeText={(t) => setExpForm({ ...expForm, end_year: t.replace(/\D/g, '') })}
                  />
                </>
              )}

              <Text style={styles.editInputLabel}>Highlights / Achievements (optional)</Text>
              <TextInput
                style={[styles.editPostInput, { minHeight: 80 }]}
                placeholder="Share team milestones, awards, or key responsibilities..."
                placeholderTextColor="#94A3B8"
                multiline
                maxLength={600}
                value={expForm.description}
                onChangeText={(t) => setExpForm({ ...expForm, description: t })}
                textAlignVertical="top"
              />
            </ScrollView>

            <View style={styles.editPostActions}>
              <TouchableOpacity
                style={styles.editCancelBtn}
                onPress={() => setExpModalVisible(false)}
                disabled={savingExp}
              >
                <Text style={styles.editCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.editSaveBtn}
                onPress={handleSaveExperience}
                disabled={savingExp}
              >
                {savingExp ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.editSaveText}>Save Experience</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 10,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },

  /* Cover Banner Card */
  coverCard: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    padding: 16,
    backgroundColor: '#0F092A',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 4,
    minHeight: 180,
  },
  coverBgImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  coverTopActions: {
    position: 'absolute',
    top: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    zIndex: 10,
  },
  shareProfileBtn: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shareProfileText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  editProfileBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  editProfileText: { fontSize: 11, fontWeight: '700', color: '#1E1B4B' },
  settingsBtn: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarWrap: { position: 'relative', width: 68, height: 68, marginBottom: 10, marginTop: 8 },
  avatarRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
    overflow: 'hidden',
  },
  avatarRealImg: { width: '100%', height: '100%' },
  avatarInitial: { fontSize: 24, fontWeight: '900', color: '#fff' },
  verifiedTick: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#5321E8',
  },
  profileName: { fontSize: 20, fontWeight: '800', color: '#FFFFFF', marginBottom: 6 },
  badgeRow: { flexDirection: 'row', marginBottom: 8 },
  companyBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(23, 10, 54, 0.85)',
    borderWidth: 1,
    borderColor: '#6D28D9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    gap: 4,
  },
  diamondIcon: { fontSize: 11 },
  companyBadgeText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },
  dividerPipe: { color: 'rgba(255,255,255,0.4)', fontSize: 12 },
  roleBadgeText: { fontSize: 11.5, fontWeight: '600', color: '#C4B5FD' },
  userHandleText: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },

  /* Prompt Card */
  promptCard: {
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  lightningIcon: { fontSize: 16 },
  promptTextWrap: { flex: 1 },
  promptText: { fontSize: 11.5, color: '#4C1D95', lineHeight: 16 },
  promptBold: { fontWeight: '700' },
  promptLink: { fontSize: 11.5, fontWeight: '700', color: '#6D28D9' },

  /* Stats Row */
  statsRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  statIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  statNumber: { fontSize: 16, fontWeight: '800', color: '#111827' },
  statLabel: { fontSize: 10.5, color: '#64748B', fontWeight: '600' },

  /* About Me Section */
  aboutCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    gap: 8,
  },
  aboutHeading: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 2 },
  aboutHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  bioText: { fontSize: 13, color: '#334155', lineHeight: 18, marginBottom: 6 },
  skillsChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  skillPill: {
    backgroundColor: '#F3F0FF',
    borderColor: '#DDD6FE',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  skillPillText: { fontSize: 12, color: '#5321E8', fontWeight: '600' },
  addBioPlaceholder: { fontSize: 12.5, fontStyle: 'italic', color: '#64748B', marginBottom: 6 },
  infoMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaIcon: { fontSize: 13 },
  metaValue: { fontSize: 12.5, color: '#334155', fontWeight: '500' },
  sectionDivider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 4 },
  subHeading: { fontSize: 13, fontWeight: '700', color: '#111827' },
  addSkillBtn: {
    backgroundColor: '#EDE9FE',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    alignSelf: 'flex-start',
  },
  addSkillText: { fontSize: 11.5, fontWeight: '700', color: '#6D28D9' },
  socialLinksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  socialLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  socialLinkText: { fontSize: 12, color: '#334155', fontWeight: '500' },

  /* Dynamic Tabs Container */
  postsSectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  postsTabContent: { paddingHorizontal: 4, paddingTop: 4, flexDirection: 'row' },
  postsTab: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: 'center',
    position: 'relative',
  },
  postsTabText: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  postsTabTextActive: { color: '#5321E8', fontWeight: '700' },
  postsTabUnderline: {
    position: 'absolute',
    bottom: 0,
    left: 10,
    right: 10,
    height: 2.5,
    backgroundColor: '#5321E8',
    borderRadius: 2,
  },
  postsTabDivider: { height: 1, backgroundColor: '#F3F4F6' },
  tabContentArea: { padding: 12 },
  tabListHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  tabListTitle: { fontSize: 15, fontWeight: '700', color: '#1E1B4B' },
  tabListSubtitle: { fontSize: 12, fontWeight: '600', color: '#5321E8' },

  /* Post Card Component Styles */
  postCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    marginBottom: 14,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  postCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  postAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  postAvatarRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postAvatarInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#7C3AED',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  postAvatarImg: { width: '100%', height: '100%' },
  postAvatarInitial: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  postAuthorInfo: { flex: 1 },
  postAuthorName: { fontSize: 14, fontWeight: '700', color: '#1E1B4B' },
  postAuthorBadgePill: { marginTop: 1 },
  postAuthorRole: { fontSize: 11, color: '#64748B', fontWeight: '500' },
  postHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  postTimeText: { fontSize: 11, color: '#94A3B8' },
  postMenuBtn: {
    padding: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Post 3-dot dropdown (Image 1 Parity: crisp white card under purple 3-dots)
  postMenuModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.06)',
  },
  postMenuDropdownCard: {
    position: 'absolute',
    width: 155,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 12,
  },
  postMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 14,
    gap: 10,
  },
  postMenuDelete: {},
  postMenuItemText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1E293B',
  },

  postContentText: {
    fontSize: 13.5,
    color: '#1E1B4B',
    lineHeight: 19,
    marginBottom: 10,
  },

  postMediaBox: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#0F092A',
    marginBottom: 10,
    minHeight: 220,
    justifyContent: 'center',
    alignItems: 'center',
  },
  postMediaImg: {
    width: '100%',
    height: 280,
    borderRadius: 10,
  },

  postActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F8FAFC',
  },
  postActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  postActionText: { fontSize: 12.5, color: '#64748B', fontWeight: '500' },
  postActionTextLiked: { color: '#EF4444', fontWeight: '700' },

  /* Social List Row Card (Inline in Tabs) */
  socialUserRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  socialUserInfo: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  socialAvatarWrap: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden' },
  groupIconWrap: { width: 42, height: 42, borderRadius: 10, overflow: 'hidden' },
  socialAvatar: { width: '100%', height: '100%' },
  socialAvatarFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: '#DDD6FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  socialAvatarInitial: { fontSize: 16, fontWeight: '700', color: '#5321E8' },
  socialTextWrap: { flex: 1 },
  socialUserName: { fontSize: 13.5, fontWeight: '700', color: '#1E1B4B' },
  socialUserSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  socialActionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  socialBtnView: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 7,
  },
  socialBtnViewText: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
  socialBtnMsg: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 11,
    paddingVertical: 6,
    minWidth: 36,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  socialBtnMsgText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  followingPillBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 7,
  },
  followingPillText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  onlineBadgeDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  groupOpenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F3F0FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  groupOpenBtnText: { fontSize: 12, fontWeight: '700', color: '#5321E8' },

  /* Tab Empty Box */
  tabEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  tabEmptyTitle: { fontSize: 15, fontWeight: '700', color: '#1E1B4B', marginBottom: 4 },
  tabEmptySubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
    maxWidth: 360,
  },
  copyReferralBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#5321E8',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  copyReferralText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  /* Posts Empty State */
  postsEmptyState: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 24,
    gap: 10,
  },
  postsEmptyIconBg: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  postsEmptyTitle: { fontSize: 16, fontWeight: '700', color: '#1E1B4B' },
  postsEmptySubtitle: { fontSize: 13, color: '#6B7280', textAlign: 'center', lineHeight: 20 },

  /* Quick Actions */
  quickActionsRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingVertical: 12,
    minWidth: 100,
  },
  quickActionText: { fontSize: 13, fontWeight: '600', color: '#5321E8' },
  logoutBtn: { borderColor: '#FEE2E2', backgroundColor: '#FFF5F5' },

  /* ───────────────── INSTAGRAM-STYLE SOCIAL LIST POPUP BOTTOM SHEET ───────────────── */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  socialModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    height: '62%',
    maxHeight: '75%',
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  socialModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 2,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  socialModalTabs: { flexDirection: 'row', gap: 16, flex: 1 },
  socialModalTabBtn: {
    paddingVertical: 10,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  socialModalTabBtnActive: { borderBottomColor: '#5321E8' },
  socialModalTabText: { fontSize: 13.5, fontWeight: '600', color: '#64748B' },
  socialModalTabTextActive: { color: '#5321E8', fontWeight: '700' },
  socialModalCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  socialSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginVertical: 12,
    gap: 8,
  },
  socialSearchInput: { flex: 1, fontSize: 13, color: '#0F172A', padding: 0 },
  socialModalListScroll: { flex: 1 },
  modalUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  modalEmptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  modalEmptyTitle: { fontSize: 15, fontWeight: '700', color: '#1E1B4B', marginBottom: 4 },
  modalEmptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', maxWidth: 300 },

  /* Edit Post Modal */
  modalBackdropCenter: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  editPostModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    width: '100%',
    maxWidth: 480,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 8,
  },
  editPostModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  editPostModalTitle: { fontSize: 16, fontWeight: '700', color: '#1E1B4B' },
  editAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 12,
  },
  editAuthorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#5321E8',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
    marginTop: 4,
  },
  editPostInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    fontSize: 13.5,
    color: '#1E1B4B',
    minHeight: 90,
    marginBottom: 10,
  },
  editTagsInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#1E1B4B',
    marginBottom: 16,
  },
  editPostActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
  },
  editCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  editCancelText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  editSaveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#5321E8',
    minWidth: 110,
    alignItems: 'center',
  },
  editSaveText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  /* LinkedIn-style Experience Section */
  expSubHeading: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  expAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  expAddBtnText: { fontSize: 12, fontWeight: '700', color: '#5321E8' },
  expListWrap: { gap: 10, marginTop: 4 },
  expRowCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingBottom: 10 },
  expRowDivider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  expIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F3EEFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expRowHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  expTitleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  expRoleTitle: { fontSize: 13.5, fontWeight: '700', color: '#1E1B4B' },
  expCurrentBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  expCurrentText: { fontSize: 10, fontWeight: '700', color: '#15803D' },
  expCompanyName: { fontSize: 12.5, fontWeight: '600', color: '#5321E8', marginTop: 1 },
  expMetaText: { fontSize: 11.5, color: '#64748B', marginTop: 3 },
  expDescText: { fontSize: 12, color: '#334155', lineHeight: 17, marginTop: 4 },
  expActionIcons: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  expMiniActionBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expEmptyBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#DDD6FE',
    backgroundColor: '#FAF8FF',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  expEmptyText: { fontSize: 12, color: '#475569', lineHeight: 17 },
  expEmptyCta: { fontSize: 12.5, fontWeight: '700', color: '#5321E8' },
  expTypeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  expTypeChipActive: { backgroundColor: '#EDE9FE', borderColor: '#5321E8' },
  expTypeChipText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  expTypeChipTextActive: { color: '#5321E8', fontWeight: '700' },
  expCheckboxRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  expCheckboxBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  expCheckboxBoxChecked: { backgroundColor: '#5321E8', borderColor: '#5321E8' },
  expCheckboxLabel: { fontSize: 12.5, fontWeight: '600', color: '#1E293B' },
  expMonthChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  expMonthChipActive: { backgroundColor: '#5321E8', borderColor: '#5321E8' },
  expMonthText: { fontSize: 11.5, fontWeight: '600', color: '#475569' },
  expMonthTextActive: { color: '#FFFFFF', fontWeight: '700' },
});
