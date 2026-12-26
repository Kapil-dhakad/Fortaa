import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  FlatList,
  TextInput,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ActivityIndicator,
  Modal,
  Alert,
  Dimensions,
  Keyboard,
  RefreshControl,
} from 'react-native';
import { Feather, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeTopPadding, getSafeBottomPadding } from '../utils/safeArea';
import LeaderProfileModal from '../components/LeaderProfileModal';
import {
  getConversationsApi,
  getChatHistoryApi,
  sendMessageApi,
  deleteChatMessageApi,
  uploadChatMediaApi,
  toggleMessageReactionApi,
  toggleBlockUserApi,
  fetchBlockStatusApi,
  reportChatApi,
  getFullAvatarUrl,
} from '../services/api';
import { refreshUnreadCounts } from '../services/unreadCountService';

const { width } = Dimensions.get('window');

const safeHeaderTopPadding = Platform.select({
  ios: 52,
  android: Math.max((StatusBar.currentHeight || 0) + 12, 46),
  default: 14,
});

const safeBottomInset = Platform.select({
  ios: 28,
  android: 16,
  default: 10,
});

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const EXTENDED_EMOJIS = ['🎉', '🔥', '👏', '🥳', '💯', '✨', '🤝', '💪', '😍', '🤩', '🎯', '🚀'];

function NativeReelVideoThumb({ mediaUrl }) {
  const player = useVideoPlayer(mediaUrl || null, (p) => {
    if (p) {
      p.muted = true;
      p.pause();
    }
  });
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFillObject}
      contentFit="cover"
      nativeControls={false}
      allowsPictureInPicture={false}
      useTextureView={Platform.OS === 'android'}
    />
  );
}

function SharedReelBubbleCard({ attachment, onPress }) {
  const mediaUrl = getFullAvatarUrl(attachment?.mediaUrl) || attachment?.mediaUrl || null;
  const authorAvatar = getFullAvatarUrl(attachment?.authorAvatar) || mediaUrl;
  const authorName = attachment?.authorName || 'Fortaa Leader';
  const shareKind =
    attachment?.shareKind ||
    (attachment?.mediaType === 'video' || !attachment?.mediaType ? 'reel' : 'post');
  const isVideoReel = shareKind === 'reel' || attachment?.mediaType === 'video';

  if (!isVideoReel) {
    const badgeMap = {
      profile: 'LEADER PROFILE',
      service: 'SERVICE PROVIDER',
      opportunity: 'OPPORTUNITY',
      post: 'SHARED POST',
    };
    const ctaMap = {
      profile: 'View Leader Profile →',
      service: 'View Service Provider →',
      opportunity: 'View Opportunity →',
      post: 'View Post →',
    };
    const badgeLabel = (attachment?.name || badgeMap[shareKind] || 'SHARED ITEM').toUpperCase();
    const ctaLabel = ctaMap[shareKind] || 'View on Fortaa →';

    return (
      <TouchableOpacity
        style={styles.groupInviteCard}
        activeOpacity={0.85}
        onPress={onPress}
      >
        <View style={styles.sharedEntityHeader}>
          {authorAvatar ? (
            <Image source={{ uri: authorAvatar }} style={styles.sharedEntityAvatar} />
          ) : (
            <LinearGradient colors={['#6220FE', '#9333EA']} style={styles.sharedEntityAvatarFallback}>
              <Text style={styles.sharedEntityAvatarText}>
                {(authorName || 'F')[0].toUpperCase()}
              </Text>
            </LinearGradient>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.groupInviteBadge} numberOfLines={1}>
              {badgeLabel}
            </Text>
            <Text style={styles.groupInviteTitle} numberOfLines={1}>
              {authorName}
            </Text>
          </View>
        </View>
        {!!attachment?.caption && (
          <Text style={styles.groupInviteSub} numberOfLines={2}>
            {attachment.caption}
          </Text>
        )}
        <View style={styles.groupInviteBtn}>
          <Text style={styles.groupInviteBtnText}>{ctaLabel}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const isVideo = attachment?.mediaType === 'video' || !attachment?.mediaType;

  return (
    <TouchableOpacity
      style={styles.instaReelCard}
      activeOpacity={0.9}
      onPress={onPress}
    >
      {isVideo && mediaUrl ? (
        Platform.OS === 'web' ? (
          <video
            src={mediaUrl}
            muted
            playsInline
            preload="metadata"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              pointerEvents: 'none',
            }}
          />
        ) : (
          <NativeReelVideoThumb mediaUrl={mediaUrl} />
        )
      ) : mediaUrl ? (
        <Image source={{ uri: mediaUrl }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
      ) : (
        <LinearGradient
          colors={['#1E0B4B', '#4C1D95', '#090514']}
          style={StyleSheet.absoluteFillObject}
        />
      )}

      <LinearGradient
        colors={['rgba(0,0,0,0.68)', 'rgba(0,0,0,0.18)', 'transparent']}
        style={styles.instaReelTopGrad}
        pointerEvents="none"
      />
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.72)']}
        style={styles.instaReelBottomGrad}
        pointerEvents="none"
      />

      {/* Top-Left Creator Overlay (Instagram style) */}
      <View style={styles.instaReelTopRow} pointerEvents="none">
        {authorAvatar ? (
          <Image source={{ uri: authorAvatar }} style={styles.instaReelAvatar} />
        ) : (
          <LinearGradient colors={['#6220FE', '#9333EA']} style={styles.instaReelAvatarFallback}>
            <Text style={styles.instaReelAvatarText}>
              {(authorName || 'F')[0].toUpperCase()}
            </Text>
          </LinearGradient>
        )}
        <Text style={styles.instaReelAuthor} numberOfLines={1}>
          {authorName}
        </Text>
      </View>

      {/* Center Play Icon */}
      <View style={styles.instaReelCenterPlay} pointerEvents="none">
        <View style={styles.instaReelPlayCircle}>
          <Ionicons name="play" size={28} color="#FFFFFF" style={{ marginLeft: 3 }} />
        </View>
      </View>

      {/* Bottom-Left Reels Badge */}
      <View style={styles.instaReelBottomRow} pointerEvents="none">
        <View style={styles.instaReelBadgeBox}>
          <MaterialCommunityIcons name="movie-open-play" size={14} color="#0F172A" />
        </View>
        {!!attachment?.caption && (
          <Text style={styles.instaReelCaption} numberOfLines={1}>
            {attachment.caption}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

export default function MessagesScreen({
  currentUser,
  activeChatPartner,
  onBackToConversations,
  onChatPartnerOpen,
  onOpenGroupInvite,
  onOpenSharedReel,
  onOpenSharedItem,
}) {
  const [selectedPartner, setSelectedPartner] = useState(activeChatPartner || null);
  const insets = useSafeAreaInsets();
  const safeTopPad = getSafeTopPadding(insets, 8);
  const flatListRef = useRef(null);
  const isInitialChatLoadRef = useRef(true);

  // WhatsApp-style instant/smooth auto-scroll to latest message
  const scrollToBottom = useCallback((animated = false) => {
    if (!flatListRef.current) return;
    try {
      flatListRef.current.scrollToEnd({ animated });
    } catch (_) {}
    if (Platform.OS === 'web') {
      try {
        const node = flatListRef.current.getScrollableNode?.() || flatListRef.current;
        if (node && typeof node.scrollTop === 'number') {
          node.scrollTop = node.scrollHeight;
        }
      } catch (_) {}
    }
  }, []);

  useEffect(() => {
    if (activeChatPartner) {
      setSelectedPartner(activeChatPartner);
    }
  }, [activeChatPartner]);

  useEffect(() => {
    if (onChatPartnerOpen) {
      onChatPartnerOpen(selectedPartner);
    }
    const partnerId = selectedPartner?.id || selectedPartner?.user_id;
    if (selectedPartner && !selectedPartner.is_group && currentUser?.id && partnerId) {
      fetchBlockStatusApi(currentUser.id, partnerId)
        .then((res) => {
          if (res?.success) {
            setBlockedUsers((prev) => ({ ...prev, [partnerId]: !!res.isBlocked }));
          }
        })
        .catch(() => {});
    }
  }, [selectedPartner, currentUser?.id]);

  useEffect(() => {
    if (!selectedPartner) return;
    const keyboardShowSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        setTimeout(() => {
          scrollToBottom(true);
        }, 80);
      }
    );
    return () => {
      keyboardShowSub.remove();
    };
  }, [selectedPartner, scrollToBottom]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');

  // Filter Popup State
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [filterRole, setFilterRole] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'name'

  // Chat conversation state
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatOptionsOpen, setChatOptionsOpen] = useState(false);
  const [groupMembersModalOpen, setGroupMembersModalOpen] = useState(false);
  const [selectedLeaderProfile, setSelectedLeaderProfile] = useState(null);

  // Attachment Menu State (+)
  const [attachmentMenuOpen, setAttachmentMenuOpen] = useState(false);

  // WhatsApp Style Message Action & Reactions State
  const [selectedMsgForMenu, setSelectedMsgForMenu] = useState(null);
  const [showMoreEmojis, setShowMoreEmojis] = useState(false);
  const [reactions, setReactions] = useState({}); // { [msgId]: emoji }
  const [mutedChats, setMutedChats] = useState({});
  const [blockedUsers, setBlockedUsers] = useState({});
  const [replyingTo, setReplyingTo] = useState(null);
  const [pinnedMessage, setPinnedMessage] = useState(null);
  const [infoModalMsg, setInfoModalMsg] = useState(null);
  const [deleteModalMsg, setDeleteModalMsg] = useState(null);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        setIsKeyboardVisible(true);
        setTimeout(() => scrollToBottom(true), 120);
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setIsKeyboardVisible(false);
      }
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollToBottom]);

  const filterTabs = ['All', 'Unread', 'Direct', 'Group'];

  // Real Conversations & Suggestions state
  const [conversationList, setConversationList] = useState([]);
  const [suggestionsList, setSuggestionsList] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Component to render authentic profile avatar (real image or clean gradient initials, NO static dummy image)
  const UserAvatar = ({ userItem, size = 48 }) => {
    const [hasError, setHasError] = useState(false);
    const rawUrl = userItem?.avatar_url || userItem?.avatarUrl || userItem?.avatar;
    const fullUrl = getFullAvatarUrl(rawUrl);
    const name = userItem?.name || 'User';
    const initial = (name.trim().charAt(0) || 'U').toUpperCase();

    // Official Fortaa account
    if (
      userItem?.avatarType === 'fortaa' ||
      userItem?.company_brand === 'Fortaa' ||
      name.toLowerCase() === 'fortaa' ||
      name.toLowerCase().includes('fortaa admin')
    ) {
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: '#FFFFFF',
            borderWidth: 1.5,
            borderColor: '#5321E8',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Image
            source={require('../../assets/figma/logo_icon_img.png')}
            style={{ width: size * 0.62, height: size * 0.62 }}
            resizeMode="contain"
          />
        </View>
      );
    }

    // Real photo image (with onError fallback)
    if (fullUrl && !hasError) {
      return (
        <Image
          source={{ uri: fullUrl }}
          style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E2E8F0' }}
          resizeMode="cover"
          onError={() => setHasError(true)}
        />
      );
    }

    // Dynamic brand gradients per user letter (matching modern WhatsApp/Telegram design)
    const getGradientForName = (n) => {
      const code = (n.charCodeAt(0) || 0) + (n.charCodeAt(n.length - 1) || 0);
      const palettes = [
        ['#7C3AED', '#4F46E5'], // Violet / Indigo
        ['#EC4899', '#8B5CF6'], // Fuchsia / Purple
        ['#F59E0B', '#EF4444'], // Amber / Red
        ['#10B981', '#059669'], // Emerald / Green
        ['#06B6D4', '#2563EB'], // Cyan / Blue
        ['#6366F1', '#A855F7'], // Indigo / Lavender
      ];
      return palettes[code % palettes.length];
    };

    return (
      <LinearGradient
        colors={getGradientForName(name)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: size * 0.42 }}>
          {initial}
        </Text>
      </LinearGradient>
    );
  };

  const renderUserAvatar = (userItem, size = 48) => {
    return <UserAvatar userItem={userItem} size={size} />;
  };

  // Helper to map DB conversation to Mobile UI format
  const mapConversationItem = (d) => {
    let previewText = d.last_message_text || d.lastMessage || '';
    let parsedAttachment = null;
    try {
      if (previewText && typeof previewText === 'string' && previewText.startsWith('{"') && previewText.includes('"attachment"')) {
        const parsed = JSON.parse(previewText);
        previewText = parsed.text || '';
        parsedAttachment = parsed.attachment;
      }
    } catch {}

    if (!previewText && parsedAttachment) {
      if (parsedAttachment.type === 'story_reply' || parsedAttachment.type === 'story_share') {
        previewText = '📷 Replied to story';
      } else if (parsedAttachment.type === 'post_share') {
        const kind = parsedAttachment.shareKind;
        previewText =
          kind === 'profile'
            ? '👤 Shared a Leader Profile'
            : kind === 'service'
            ? '🛠️ Shared a Service'
            : kind === 'opportunity'
            ? '💼 Shared an Opportunity'
            : parsedAttachment.mediaType === 'video' || kind === 'reel'
            ? '🎬 Shared a Reel'
            : '📰 Shared a Post';
      } else if (parsedAttachment.type === 'image') {
        previewText = '📷 Photo';
      } else if (parsedAttachment.type === 'video') {
        previewText = '🎥 Video';
      } else {
        previewText = `📎 ${parsedAttachment.name || 'Document'}`;
      }
    }

    let timeFormatted = '';
    if (d.last_message_time) {
      const dt = new Date(d.last_message_time);
      const now = new Date();
      const isToday = dt.toDateString() === now.toDateString();
      timeFormatted = isToday
        ? dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : dt.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } else if (d.time) {
      timeFormatted = d.time;
    }

    const unreadCount = Number(d.unread_count) || 0;
    const myId = Number(currentUser?.id || currentUser?._id || 0);
    const isUnread =
      unreadCount > 0 ||
      (d.unread === true) ||
      (d.last_message_is_read === false && Number(d.last_message_sender) !== myId);

    return {
      id: String(d.user_id || d.id),
      user_id: Number(d.user_id || d.id),
      name: d.name || 'User',
      role: d.designation || d.role || 'Member',
      avatar_url: d.avatar_url || d.avatarUrl || null,
      avatarType: d.avatarType || (d.company_brand === 'Fortaa' ? 'fortaa' : 'user'),
      lastMessage: previewText || (d.is_new_contact ? 'Start conversation' : 'No messages yet'),
      time: timeFormatted,
      unread: isUnread,
      unreadCount: unreadCount,
      isOnline: Boolean(d.isOnline),
      isGroup: Boolean(d.isGroup || String(d.user_id || d.id).startsWith('group_')),
      company_brand: d.company_brand || '',
      raw: d,
    };
  };

  // Load conversations from backend
  const loadConversations = async (silent = false) => {
    const myId = currentUser?.id || currentUser?._id;
    if (!myId) {
      setLoadingConversations(false);
      return;
    }
    if (!silent) setLoadingConversations(true);
    try {
      const data = await getConversationsApi(myId);
      if (Array.isArray(data)) {
        const mapped = data.map(mapConversationItem);

        setConversationList((prev) => {
          // If active partner open or passed, ensure it is in conversation list
          const currentPartner = selectedPartner || activeChatPartner;
          if (currentPartner) {
            const partnerId = String(currentPartner.id || currentPartner.user_id);
            if (!mapped.some((c) => String(c.id) === partnerId)) {
              return [mapConversationItem(currentPartner), ...mapped];
            }
          }
          return mapped;
        });

        if (Array.isArray(data.suggestions)) {
          setSuggestionsList(data.suggestions.map(mapConversationItem));
        }
      }
    } catch (err) {
      console.warn('loadConversations error:', err);
    } finally {
      if (!silent) setLoadingConversations(false);
      setRefreshing(false);
    }
  };

  // Sync if activeChatPartner prop passed from outside
  useEffect(() => {
    if (activeChatPartner) {
      const normalized = {
        ...activeChatPartner,
        id: activeChatPartner.id || activeChatPartner.user_id,
      };
      setSelectedPartner(normalized);
      setConversationList((prev) => {
        if (!prev.some((c) => String(c.id) === String(normalized.id))) {
          return [mapConversationItem(normalized), ...prev];
        }
        return prev;
      });
    }
  }, [activeChatPartner]);

  // Periodic polling for conversations list (every 3s when not in active chat)
  useEffect(() => {
    loadConversations(!conversationList.length);

    const interval = setInterval(() => {
      loadConversations(true);
    }, 3000);

    return () => clearInterval(interval);
  }, [currentUser?.id, currentUser?._id, selectedPartner?.id]);

  // Reset initial load flag when switching partner so chat always opens at the bottom (WhatsApp-style)
  useEffect(() => {
    isInitialChatLoadRef.current = true;
    if (selectedPartner) {
      setMessages([]);
    }
  }, [selectedPartner?.id, selectedPartner?.user_id]);

  // Fetch real chat history if partner selected & live poll every 2.5s
  useEffect(() => {
    const myId = currentUser?.id || currentUser?._id;
    const partnerId = selectedPartner?.id || selectedPartner?.user_id;
    if (!partnerId || !myId) return;

    const fetchHistory = (silent = false) => {
      getChatHistoryApi(myId, partnerId).then((history) => {
        if (Array.isArray(history)) {
          setMessages(history);
          if (isInitialChatLoadRef.current) {
            requestAnimationFrame(() => scrollToBottom(false));
            setTimeout(() => scrollToBottom(false), 40);
            setTimeout(() => scrollToBottom(false), 120);
            setTimeout(() => {
              scrollToBottom(false);
              isInitialChatLoadRef.current = false;
            }, 260);
          }
        }
        refreshUnreadCounts(myId);
      }).catch((e) => {
        console.warn('fetchHistory error:', e);
      });
    };

    fetchHistory(false);

    // Live sync while inside chat
    const historyInterval = setInterval(() => {
      fetchHistory(true);
    }, 2500);

    return () => clearInterval(historyInterval);
  }, [selectedPartner?.id, selectedPartner?.user_id, currentUser?.id, currentUser?._id, scrollToBottom]);

  // Send Text Message
  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || sending || !selectedPartner) return;

    const myUserId = currentUser?.id || currentUser?._id || 999;
    const partnerId = selectedPartner.id || selectedPartner.user_id;
    const currentReply = replyingTo
      ? {
          id: replyingTo.id,
          text: replyingTo.text || (replyingTo.attachment ? `📎 ${replyingTo.attachment.name}` : ''),
          name: replyingTo.sender_id === myUserId ? 'You' : selectedPartner.name,
        }
      : null;

    const tempMsg = {
      id: String(Date.now()),
      sender_id: myUserId,
      receiver_id: partnerId,
      text,
      replyTo: currentReply,
      created_at: new Date().toISOString(),
      is_read: false,
    };

    setMessages((prev) => [...prev, tempMsg]);
    setInputText('');
    setReplyingTo(null);
    setSending(true);
    setTimeout(() => scrollToBottom(true), 40);

    try {
      if (myUserId && partnerId) {
        await sendMessageApi({
          senderId: myUserId,
          receiverId: partnerId,
          text,
          replyTo: currentReply,
        });
        loadConversations(true);
        refreshUnreadCounts(myUserId);
      }
    } catch (err) {
      console.warn('Message send error:', err);
    } finally {
      setSending(false);
    }
  };

  // Send Attachment (Image, Video, Document/PDF)
  const sendAttachmentMessage = async (attachment) => {
    setAttachmentMenuOpen(false);
    if (!selectedPartner) return;

    const myUserId = currentUser?.id || currentUser?._id || 999;
    const partnerId = selectedPartner.id || selectedPartner.user_id;
    const currentReply = replyingTo
      ? {
          id: replyingTo.id,
          text: replyingTo.text || (replyingTo.attachment ? `📎 ${replyingTo.attachment.name}` : ''),
          name: replyingTo.sender_id === myUserId ? 'You' : selectedPartner.name,
        }
      : null;

    const tempMsg = {
      id: String(Date.now()),
      sender_id: myUserId,
      receiver_id: partnerId,
      text: '',
      attachment,
      replyTo: currentReply,
      created_at: new Date().toISOString(),
      is_read: false,
    };

    setMessages((prev) => [...prev, tempMsg]);
    setReplyingTo(null);
    setTimeout(() => scrollToBottom(true), 40);

    try {
      if (myUserId && partnerId) {
        await sendMessageApi({
          senderId: myUserId,
          receiverId: partnerId,
          text: '',
          attachment,
          replyTo: currentReply,
        });
        loadConversations(true);
        refreshUnreadCounts(myUserId);
      }
    } catch (err) {
      console.warn('send attachment error:', err);
    }
  };

  // Handle Pick Attachment (Web + Native Universal)
  const handlePickAttachment = async (category) => {
    setAttachmentMenuOpen(false);

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      if (category === 'image') input.accept = 'image/*';
      else if (category === 'video') input.accept = 'video/*';
      else input.accept = '.pdf,.doc,.docx,.txt,application/pdf';

      input.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const sizeFormatted =
          file.size > 1024 * 1024
            ? (file.size / (1024 * 1024)).toFixed(1) + ' MB'
            : (file.size / 1024).toFixed(0) + ' KB';

        let fileUrl = '';
        try {
          const res = await uploadChatMediaApi(file);
          if (res && res.url) fileUrl = res.url;
        } catch (err) {}

        if (!fileUrl) {
          fileUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => resolve(ev.target?.result || '');
            reader.readAsDataURL(file);
          });
        }

        sendAttachmentMessage({
          type: category,
          url: fileUrl,
          name: file.name,
          size: sizeFormatted,
        });
      };
      input.click();
    } else {
      // Native Mobile (ImagePicker)
      try {
        const mediaTypes = category === 'video' ? ['videos'] : ['images'];
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes,
          quality: 0.8,
        });
        if (!res.canceled && res.assets && res.assets.length > 0) {
          const asset = res.assets[0];
          const filename = asset.fileName || (category === 'video' ? 'video.mp4' : 'photo.jpg');

          let uploadedUrl = asset.uri;
          try {
            const apiRes = await uploadChatMediaApi(asset.uri, category === 'video' ? 'video/mp4' : 'image/jpeg', filename);
            if (apiRes?.url) uploadedUrl = apiRes.url;
          } catch (e) {}

          sendAttachmentMessage({
            type: category === 'video' ? 'video' : 'image',
            url: uploadedUrl,
            name: filename,
            size: '1.5 MB',
          });
        }
      } catch (err) {
        Alert.alert('Error picking media', err.message);
      }
    }
  };

  // Toggle Emoji Reaction on a Message
  const handleToggleReaction = async (msgId, emoji) => {
    const myUserId = Number(currentUser?.id || currentUser?._id || 999);
    const partnerId = selectedPartner?.id || selectedPartner?.user_id;

    setReactions((prev) => {
      const cur = prev[msgId];
      if (cur === emoji) {
        const next = { ...prev };
        delete next[msgId];
        return next;
      }
      return { ...prev, [msgId]: emoji };
    });

    setMessages((prev) =>
      prev.map((m) => {
        if (String(m.id) === String(msgId)) {
          const mReactions = typeof m.reactions === 'object' ? { ...m.reactions } : {};
          if (mReactions[String(myUserId)] === emoji) {
            delete mReactions[String(myUserId)];
          } else {
            mReactions[String(myUserId)] = emoji;
          }
          return { ...m, reactions: mReactions };
        }
        return m;
      })
    );

    setSelectedMsgForMenu(null);
    setShowMoreEmojis(false);

    try {
      await toggleMessageReactionApi({
        messageId: msgId,
        emoji,
        userId: myUserId,
        receiverId: partnerId,
      });
    } catch (e) {
      console.warn('Reaction error:', e);
    }
  };

  // Helper to extract reactions for a message
  const getMsgReactionList = (msg) => {
    const rState = reactions[msg.id];
    const rObj = msg.reactions;
    const list = [];
    if (rObj && typeof rObj === 'object') {
      Object.values(rObj).forEach((v) => {
        if (v && !list.includes(v)) list.push(v);
      });
    }
    if (rState && !list.includes(rState)) {
      list.push(rState);
    }
    return list;
  };

  // Reply Message
  const handleReplyMessage = (msg) => {
    setReplyingTo(msg);
    setSelectedMsgForMenu(null);
  };

  // Forward Message
  const handleForwardMessage = (msg) => {
    setSelectedMsgForMenu(null);
    if (!msg) return;
    const textToCopy = msg.text || (msg.attachment ? `📎 ${msg.attachment.name}` : '');
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(textToCopy).catch(() => {});
    }
    Alert.alert(
      'Forward Message',
      `"${textToCopy.slice(0, 40)}${textToCopy.length > 40 ? '...' : ''}" copied to share. Select any chat to send.`,
      [{ text: 'OK' }]
    );
  };

  // Pin Message
  const handlePinMessage = (msg) => {
    setSelectedMsgForMenu(null);
    if (pinnedMessage?.id === msg.id) {
      setPinnedMessage(null);
      Alert.alert('Unpinned', 'Message unpinned from top of chat');
    } else {
      setPinnedMessage(msg);
      Alert.alert('Pinned 📌', 'Message pinned at top of chat');
    }
  };

  // Copy Message
  const handleCopyMessage = (msg) => {
    const textToCopy = msg.text || msg.attachment?.name || '';
    if (textToCopy) {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(textToCopy).catch(() => {});
      }
      Alert.alert('Copied 📋', 'Message copied to clipboard');
    }
    setSelectedMsgForMenu(null);
  };

  // Delete Message for Everyone (Matches Mobile Web)
  const handleDeleteForEveryone = async (msg) => {
    if (!msg) return;
    setDeleteModalMsg(null);
    const myUserId = currentUser?.id || currentUser?._id || 999;

    setMessages((prev) =>
      prev.map((m) =>
        String(m.id) === String(msg.id)
          ? { ...m, is_deleted: true, text: '🚫 You deleted this message', attachment: null }
          : m
      )
    );

    const partnerId = selectedPartner?.id || selectedPartner?.user_id;
    setConversationList((prev) =>
      prev.map((c) =>
        String(c.id) === String(partnerId) || String(c.user_id) === String(partnerId)
          ? { ...c, last_message: '🚫 You deleted this message', last_message_preview: '🚫 You deleted this message' }
          : c
      )
    );

    try {
      await deleteChatMessageApi(msg.id, myUserId, true);
    } catch (err) {
      console.warn('Delete for everyone error:', err);
    }
  };

  // Delete Message for Me (Matches Mobile Web)
  const handleDeleteForMe = async (msg) => {
    if (!msg) return;
    setDeleteModalMsg(null);
    const myUserId = currentUser?.id || currentUser?._id || 999;

    setMessages((prev) => prev.filter((m) => String(m.id) !== String(msg.id)));

    try {
      await deleteChatMessageApi(msg.id, myUserId, false);
    } catch (err) {
      console.warn('Delete for me error:', err);
    }
  };

  // Filter Conversations List
  const isFilterActive = filterRole !== 'All' || filterStatus !== 'All' || sortBy !== 'recent';

  const filteredList = conversationList
    .filter((item) => {
      if (activeFilter === 'Unread' && !item.unread) return false;
      if (activeFilter === 'Direct' && item.isGroup) return false;
      if (activeFilter === 'Group' && !item.isGroup) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = (item.name || '').toLowerCase().includes(q);
        const matchesMsg = (item.lastMessage || '').toLowerCase().includes(q);
        if (!matchesName && !matchesMsg) return false;
      }

      if (filterRole !== 'All' && item.role !== filterRole) return false;
      if (filterStatus === 'Online' && !item.isOnline) return false;
      if (filterStatus === 'Unread' && !item.unread) return false;

      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'name') {
        return (a.name || '').localeCompare(b.name || '');
      }
      return 0;
    });

  // ─────────────────────────────────────────────────────────────
  // RENDER: LIVE CHAT VIEW
  // ─────────────────────────────────────────────────────────────
  if (selectedPartner) {
    const currentPartnerId = selectedPartner?.id || selectedPartner?.user_id;
    const isCurrentChatMuted = !!mutedChats[currentPartnerId];
    const isCurrentChatBlocked = !!blockedUsers[currentPartnerId];

    const handleToggleMute = () => {
      setChatOptionsOpen(false);
      const newMuted = !isCurrentChatMuted;
      setMutedChats((prev) => ({ ...prev, [currentPartnerId]: newMuted }));
      Alert.alert(
        newMuted ? 'Notifications Muted' : 'Notifications Unmuted',
        newMuted
          ? `Muted notifications for ${selectedPartner.name || 'this contact'}`
          : `Unmuted notifications for ${selectedPartner.name || 'this contact'}`
      );
    };

    const handleClearChat = () => {
      setChatOptionsOpen(false);
      Alert.alert(
        'Clear this chat?',
        'Are you sure you want to clear all messages with this contact? This action cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Clear Chat',
            style: 'destructive',
            onPress: () => {
              const myUserId = currentUser?.id || 999;
              messages.forEach((m) => {
                try {
                  deleteChatMessageApi(m.id, myUserId, false);
                } catch (_) {}
              });
              setMessages([]);
              setConversationList((prev) =>
                prev.map((c) =>
                  String(c.id) === String(currentPartnerId) ||
                  String(c.user_id) === String(currentPartnerId)
                    ? { ...c, last_message: '', last_message_preview: '' }
                    : c
                )
              );
              Alert.alert('Chat Cleared', 'All messages have been cleared.');
            },
          },
        ]
      );
    };

    const handleToggleBlock = () => {
      setChatOptionsOpen(false);
      if (isCurrentChatBlocked) {
        setBlockedUsers((prev) => ({ ...prev, [currentPartnerId]: false }));
        if (currentUser?.id && currentPartnerId) {
          toggleBlockUserApi(currentUser.id, currentPartnerId).catch(() => {});
        }
        Alert.alert('Unblocked', `${selectedPartner?.name || 'Contact'} has been unblocked.`);
      } else {
        Alert.alert(
          `Block ${selectedPartner?.name || 'Contact'}?`,
          'Blocked contacts will not be able to message or call you.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Block',
              style: 'destructive',
              onPress: async () => {
                setBlockedUsers((prev) => ({ ...prev, [currentPartnerId]: true }));
                if (currentUser?.id && currentPartnerId) {
                  await toggleBlockUserApi(currentUser.id, currentPartnerId).catch(() => {});
                }
                Alert.alert('Blocked', `${selectedPartner?.name || 'Contact'} has been blocked.`);
                setSelectedPartner(null);
                if (onBackToConversations) onBackToConversations();
                loadConversations(true);
              },
            },
          ]
        );
      }
    };

    const handleReportChat = () => {
      setChatOptionsOpen(false);
      Alert.alert(
        `Report ${selectedPartner?.name || 'User'}?`,
        'Our trust and safety team will review this conversation for policy violations.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Report',
            style: 'destructive',
            onPress: async () => {
              await reportChatApi({
                reporterId: currentUser?.id,
                reportedId: selectedPartner?.is_group ? null : currentPartnerId,
                groupId: selectedPartner?.is_group ? currentPartnerId : null,
                reason: 'Reported from mobile chat menu',
              });
              Alert.alert(
                'Report Submitted 🛡️',
                'Thank you. Our moderation team will review this report within 24 hours.'
              );
            },
          },
        ]
      );
    };

    const handleViewProfile = () => {
      setChatOptionsOpen(false);
      if (selectedPartner?.is_group) {
        setGroupMembersModalOpen(true);
      } else {
        setSelectedLeaderProfile(selectedPartner);
      }
    };

    return (
      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        keyboardVerticalOffset={0}
      >
        {/* Chat Top Header */}
        <View style={[styles.chatHeader, { paddingTop: safeTopPad }]}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              setSelectedPartner(null);
              if (onBackToConversations) onBackToConversations();
              loadConversations(true);
            }}
            activeOpacity={0.7}
          >
            <Feather name="arrow-left" size={20} color="#1E1B4B" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chatHeaderAvatar}
            onPress={() => setSelectedLeaderProfile(selectedPartner)}
            activeOpacity={0.8}
          >
            {renderUserAvatar(selectedPartner, 36)}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.chatHeaderMeta}
            onPress={() => setSelectedLeaderProfile(selectedPartner)}
            activeOpacity={0.8}
          >
            <Text style={styles.chatPartnerName} numberOfLines={1}>
              {selectedPartner.name}
            </Text>
            <Text style={styles.chatPartnerRole}>
              {selectedPartner.role || 'Active Member'}
            </Text>
          </TouchableOpacity>

          {/* Three-dots Button (Opens Popover right near here) */}
          <TouchableOpacity
            style={styles.chatActionBtn}
            onPress={() => setChatOptionsOpen(true)}
            activeOpacity={0.7}
          >
            <Feather name="more-vertical" size={20} color="#64748B" />
          </TouchableOpacity>
        </View>

        {/* Pinned Message Banner */}
        {pinnedMessage && (
          <View style={styles.pinnedBanner}>
            <Ionicons name="pin" size={15} color="#BE84FC" />
            <View style={{ flex: 1, marginHorizontal: 8 }}>
              <Text style={styles.pinnedTitle}>Pinned Message</Text>
              <Text style={styles.pinnedText} numberOfLines={1}>
                {pinnedMessage.text || (pinnedMessage.attachment ? `📎 ${pinnedMessage.attachment.name}` : 'Pinned message')}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setPinnedMessage(null)} style={{ padding: 4 }}>
              <Feather name="x" size={14} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        )}

        {/* Message Bubbles List */}
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.messagesList}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          initialNumToRender={50}
          maxToRenderPerBatch={50}
          windowSize={21}
          onContentSizeChange={() => {
            if (isInitialChatLoadRef.current) {
              scrollToBottom(false);
            } else {
              scrollToBottom(true);
            }
          }}
          onLayout={() => {
            scrollToBottom(false);
          }}
          renderItem={({ item }) => {
            const isMe = Number(item.sender_id) === Number(currentUser?.id || currentUser?._id || 999);
            const msgReactions = getMsgReactionList(item);

            const isPostShare = item.attachment?.type === 'post_share' && !item.is_deleted;
            const isSharedReelCard =
              isPostShare &&
              (item.attachment?.shareKind === 'reel' ||
                item.attachment?.mediaType === 'video' ||
                (!item.attachment?.shareKind && !item.attachment?.mediaType));
            const cleanedText = (item.text || '')
              .replace(/^\[Story Reply\]\s*/i, '')
              .replace(/^Replied to story:\s*"?/i, '')
              .replace(/"?$/, '')
              .trim();
            const showBubbleText =
              Boolean(cleanedText) &&
              !(
                isPostShare &&
                /^Shared .+ (reel|post|profile|service|opportunity) on Fortaa$/i.test(cleanedText)
              );

            return (
              <View
                style={[
                  styles.bubbleRow,
                  isMe ? styles.bubbleRowMe : styles.bubbleRowPartner,
                ]}
              >
                {!isMe && (
                  <View style={styles.partnerBubbleAvatarWrap}>
                    {renderUserAvatar(selectedPartner, 28)}
                  </View>
                )}

                <TouchableOpacity
                  activeOpacity={item.is_deleted ? 1 : 0.92}
                  onLongPress={() => !item.is_deleted && setSelectedMsgForMenu(item)}
                  delayLongPress={250}
                  style={[
                    styles.bubbleContainer,
                    isMe ? styles.bubbleMeContainer : styles.bubblePartnerContainer,
                  ]}
                >
                  {isMe ? (
                    <LinearGradient
                      colors={
                        isSharedReelCard
                          ? ['transparent', 'transparent']
                          : ['#BE84FC', '#6420D6']
                      }
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={[
                        styles.bubbleMe,
                        isSharedReelCard && styles.instaReelBubbleReset,
                      ]}
                    >
                      {/* Quoted Reply Preview */}
                      {item.replyTo && !item.is_deleted ? (
                        <View style={styles.quotedMsgBoxMe}>
                          <Text style={styles.quotedSenderNameMe}>{item.replyTo.name}</Text>
                          <Text style={styles.quotedTextMe} numberOfLines={2}>
                            {item.replyTo.text}
                          </Text>
                        </View>
                      ) : null}

                      {/* Attachment Render */}
                      {item.attachment && !item.is_deleted ? (
                        <View style={styles.attachmentWrapper}>
                          {item.attachment.type === 'story_reply' || item.attachment.type === 'story_share' ? (
                            <View style={styles.storyReplyCardWrapper}>
                              <Text style={[styles.storyReplyAuthorLabel, styles.storyReplyAuthorLabelMe]}>
                                Replied to {item.attachment.authorName ? `@${item.attachment.authorName}'s story` : 'story'}
                              </Text>
                              <View style={styles.storyReplyMediaCard}>
                                {item.attachment.mediaUrl ? (
                                  <Image
                                    source={{ uri: item.attachment.mediaUrl }}
                                    style={styles.storyReplyThumbImg}
                                    resizeMode="cover"
                                  />
                                ) : (
                                  <LinearGradient
                                    colors={['#6366F1', '#9333EA']}
                                    style={styles.storyReplyTextThumb}
                                  >
                                    <Text style={styles.storyReplyTextThumbContent} numberOfLines={4}>
                                      {item.attachment.textContent || 'Story'}
                                    </Text>
                                  </LinearGradient>
                                )}
                                {item.attachment.mediaType === 'video' && (
                                  <View style={styles.storyReplyVideoBadge}>
                                    <Ionicons name="play" size={14} color="#FFFFFF" />
                                  </View>
                                )}
                              </View>
                            </View>
                          ) : item.attachment.type === 'image' ? (
                            <Image
                              source={{ uri: item.attachment.url }}
                              style={styles.attachmentImage}
                              resizeMode="cover"
                            />
                          ) : item.attachment.type === 'video' ? (
                            <View style={styles.attachmentVideoBox}>
                              <Ionicons name="play-circle" size={40} color="#FFFFFF" />
                              <Text style={styles.attachmentVideoText}>
                                {item.attachment.name || 'Video'}
                              </Text>
                            </View>
                          ) : item.attachment.type === 'group_invite' ? (
                            <TouchableOpacity
                              style={styles.groupInviteCard}
                              activeOpacity={0.85}
                              onPress={() => onOpenGroupInvite && onOpenGroupInvite(item.attachment.groupId)}
                            >
                              <Text style={styles.groupInviteBadge}>GROUP INVITE</Text>
                              <Text style={styles.groupInviteTitle} numberOfLines={1}>
                                {item.attachment.groupName || 'Fortaa Group'}
                              </Text>
                              <Text style={styles.groupInviteSub} numberOfLines={1}>
                                {item.attachment.category || 'Community'} • {item.attachment.membersCount || 1} members
                              </Text>
                              <View style={styles.groupInviteBtn}>
                                <Text style={styles.groupInviteBtnText}>View Group & Posts →</Text>
                              </View>
                            </TouchableOpacity>
                          ) : item.attachment.type === 'post_share' ? (
                            <SharedReelBubbleCard
                              attachment={item.attachment}
                              onPress={() =>
                                onOpenSharedItem
                                  ? onOpenSharedItem(item.attachment)
                                  : onOpenSharedReel && onOpenSharedReel(item.attachment.postId)
                              }
                            />
                          ) : (
                            <View style={styles.attachmentDocBox}>
                              <Feather name="file-text" size={24} color="#FFFFFF" />
                              <View style={{ flex: 1 }}>
                                <Text style={styles.attachmentDocName} numberOfLines={1}>
                                  {item.attachment.name}
                                </Text>
                                <Text style={styles.attachmentDocSize}>
                                  {item.attachment.size}
                                </Text>
                              </View>
                            </View>
                          )}
                        </View>
                      ) : null}

                      {/* Text */}
                      {showBubbleText ? (
                        isSharedReelCard ? (
                          <View style={styles.instaReelNotePillMe}>
                            <Text style={styles.bubbleMeText}>{cleanedText}</Text>
                          </View>
                        ) : (
                          <Text
                            style={[
                              styles.bubbleMeText,
                              item.is_deleted && styles.deletedTextMe,
                            ]}
                          >
                            {cleanedText}
                          </Text>
                        )
                      ) : null}

                      {/* Bubble Time Row & Real WhatsApp-Style Ticks */}
                      <View style={styles.bubbleTimeRow}>
                        <Text
                          style={[
                            styles.bubbleTimeMe,
                            isSharedReelCard && { color: '#64748B' },
                          ]}
                        >
                          {item.created_at
                            ? new Date(item.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Just now'}
                        </Text>
                        {item.is_read || item.status === 'read' ? (
                          // Blue double tick for seen/read!
                          <Ionicons
                            name="checkmark-done"
                            size={16}
                            color="#38BDF8"
                            style={styles.msgTickIcon}
                          />
                        ) : item.status === 'delivered' || item.id ? (
                          // Double white/grey tick for delivered!
                          <Ionicons
                            name="checkmark-done"
                            size={16}
                            color={isSharedReelCard ? '#64748B' : 'rgba(255, 255, 255, 0.75)'}
                            style={styles.msgTickIcon}
                          />
                        ) : (
                          // Single tick for sent/pending
                          <Ionicons
                            name="checkmark"
                            size={15}
                            color={isSharedReelCard ? '#64748B' : 'rgba(255, 255, 255, 0.65)'}
                            style={styles.msgTickIcon}
                          />
                        )}
                      </View>
                    </LinearGradient>
                  ) : (
                    <View
                      style={[
                        styles.bubblePartner,
                        isSharedReelCard && styles.instaReelBubbleReset,
                        isSharedReelCard && { alignItems: 'flex-start' },
                      ]}
                    >
                      {/* Quoted Reply Preview */}
                      {item.replyTo && !item.is_deleted ? (
                        <View style={styles.quotedMsgBoxPartner}>
                          <Text style={styles.quotedSenderNamePartner}>
                            {item.replyTo.name}
                          </Text>
                          <Text style={styles.quotedTextPartner} numberOfLines={2}>
                            {item.replyTo.text}
                          </Text>
                        </View>
                      ) : null}

                      {/* Attachment Render */}
                      {item.attachment && !item.is_deleted ? (
                        <View style={styles.attachmentWrapper}>
                          {item.attachment.type === 'story_reply' || item.attachment.type === 'story_share' ? (
                            <View style={styles.storyReplyCardWrapper}>
                              <Text style={[styles.storyReplyAuthorLabel, styles.storyReplyAuthorLabelPartner]}>
                                Replied to your story
                              </Text>
                              <View style={styles.storyReplyMediaCard}>
                                {item.attachment.mediaUrl ? (
                                  <Image
                                    source={{ uri: item.attachment.mediaUrl }}
                                    style={styles.storyReplyThumbImg}
                                    resizeMode="cover"
                                  />
                                ) : (
                                  <LinearGradient
                                    colors={['#6366F1', '#9333EA']}
                                    style={styles.storyReplyTextThumb}
                                  >
                                    <Text style={styles.storyReplyTextThumbContent} numberOfLines={4}>
                                      {item.attachment.textContent || 'Story'}
                                    </Text>
                                  </LinearGradient>
                                )}
                                {item.attachment.mediaType === 'video' && (
                                  <View style={styles.storyReplyVideoBadge}>
                                    <Ionicons name="play" size={14} color="#FFFFFF" />
                                  </View>
                                )}
                              </View>
                            </View>
                          ) : item.attachment.type === 'image' ? (
                            <Image
                              source={{ uri: item.attachment.url }}
                              style={styles.attachmentImage}
                              resizeMode="cover"
                            />
                          ) : item.attachment.type === 'video' ? (
                            <View style={[styles.attachmentVideoBox, { backgroundColor: '#475569' }]}>
                              <Ionicons name="play-circle" size={40} color="#FFFFFF" />
                              <Text style={styles.attachmentVideoText}>
                                {item.attachment.name || 'Video'}
                              </Text>
                            </View>
                          ) : item.attachment.type === 'group_invite' ? (
                            <TouchableOpacity
                              style={styles.groupInviteCard}
                              activeOpacity={0.85}
                              onPress={() => onOpenGroupInvite && onOpenGroupInvite(item.attachment.groupId)}
                            >
                              <Text style={styles.groupInviteBadge}>GROUP INVITE</Text>
                              <Text style={styles.groupInviteTitle} numberOfLines={1}>
                                {item.attachment.groupName || 'Fortaa Group'}
                              </Text>
                              <Text style={styles.groupInviteSub} numberOfLines={1}>
                                {item.attachment.category || 'Community'} • {item.attachment.membersCount || 1} members
                              </Text>
                              <View style={styles.groupInviteBtn}>
                                <Text style={styles.groupInviteBtnText}>View Group & Posts →</Text>
                              </View>
                            </TouchableOpacity>
                          ) : item.attachment.type === 'post_share' ? (
                            <SharedReelBubbleCard
                              attachment={item.attachment}
                              onPress={() =>
                                onOpenSharedItem
                                  ? onOpenSharedItem(item.attachment)
                                  : onOpenSharedReel && onOpenSharedReel(item.attachment.postId)
                              }
                            />
                          ) : (
                            <View style={[styles.attachmentDocBox, { backgroundColor: '#F1F5F9' }]}>
                              <Feather name="file-text" size={24} color="#EF4444" />
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={[styles.attachmentDocName, { color: '#0F172A' }]}
                                  numberOfLines={1}
                                >
                                  {item.attachment.name}
                                </Text>
                                <Text style={[styles.attachmentDocSize, { color: '#64748B' }]}>
                                  {item.attachment.size}
                                </Text>
                              </View>
                            </View>
                          )}
                        </View>
                      ) : null}

                      {/* Text */}
                      {showBubbleText ? (
                        isSharedReelCard ? (
                          <View style={styles.instaReelNotePillPartner}>
                            <Text style={styles.bubblePartnerText}>{cleanedText}</Text>
                          </View>
                        ) : (
                          <Text
                            style={[
                              styles.bubblePartnerText,
                              item.is_deleted && styles.deletedTextPartner,
                            ]}
                          >
                            {cleanedText}
                          </Text>
                        )
                      ) : null}

                      <Text style={styles.bubbleTimePartner}>
                        {item.created_at
                          ? new Date(item.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Just now'}
                      </Text>
                    </View>
                  )}

                  {/* Reaction Emoji Badge on bubble corner */}
                  {msgReactions.length > 0 && (
                    <TouchableOpacity
                      style={[
                        styles.reactionBadge,
                        isMe ? styles.reactionBadgeMe : styles.reactionBadgePartner,
                      ]}
                      onPress={() => setSelectedMsgForMenu(item)}
                      activeOpacity={0.8}
                    >
                      {msgReactions.map((em, idx) => (
                        <Text key={idx} style={styles.reactionBadgeEmoji}>{em}</Text>
                      ))}
                      {msgReactions.length > 1 && (
                        <Text style={styles.reactionBadgeCount}>{msgReactions.length}</Text>
                      )}
                    </TouchableOpacity>
                  )}
                </TouchableOpacity>
              </View>
            );
          }}
        />

        {/* Replying Preview Banner */}
        {replyingTo && (
          <View style={styles.replyBar}>
            <View style={styles.replyIndicatorBar} />
            <View style={{ flex: 1 }}>
              <Text style={styles.replyingToName}>
                Replying to{' '}
                {replyingTo.sender_id === (currentUser?.id || 999)
                  ? 'yourself'
                  : selectedPartner.name}
              </Text>
              <Text style={styles.replyingToText} numberOfLines={1}>
                {replyingTo.text ||
                  (replyingTo.attachment ? `📎 ${replyingTo.attachment.name}` : 'Message')}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setReplyingTo(null)} style={styles.cancelReplyBtn}>
              <Feather name="x" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>
        )}

        {/* Attachment Options Popover Menu (+) */}
        {attachmentMenuOpen && (
          <View style={styles.attachmentSheetBox}>
            <TouchableOpacity
              style={styles.attachOptionItem}
              onPress={() => handlePickAttachment('image')}
            >
              <View style={[styles.attachIconCircle, { backgroundColor: '#EDE9FE' }]}>
                <Feather name="image" size={18} color="#7C3AED" />
              </View>
              <Text style={styles.attachOptionLabel}>Photos & Media</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.attachOptionItem}
              onPress={() => handlePickAttachment('video')}
            >
              <View style={[styles.attachIconCircle, { backgroundColor: '#E0F2FE' }]}>
                <Feather name="video" size={18} color="#0284C7" />
              </View>
              <Text style={styles.attachOptionLabel}>Video</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.attachOptionItem}
              onPress={() => handlePickAttachment('document')}
            >
              <View style={[styles.attachIconCircle, { backgroundColor: '#FEE2E2' }]}>
                <Feather name="file-text" size={18} color="#DC2626" />
              </View>
              <Text style={styles.attachOptionLabel}>Document / PDF</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Bottom Input Bar */}
        <View
          style={[
            styles.chatInputBar,
            { paddingBottom: getSafeBottomPadding(insets, 8, isKeyboardVisible) },
          ]}
        >
          <TouchableOpacity
            style={styles.chatAttachBtn}
            onPress={() => setAttachmentMenuOpen(!attachmentMenuOpen)}
            activeOpacity={0.7}
          >
            <Feather
              name={attachmentMenuOpen ? 'x' : 'plus-circle'}
              size={22}
              color={attachmentMenuOpen ? '#5321E8' : '#64748B'}
            />
          </TouchableOpacity>

          <TextInput
            style={styles.chatTextInput}
            placeholder="Type your message..."
            placeholderTextColor="#94A3B8"
            value={inputText}
            onChangeText={setInputText}
            onFocus={() => {
              if (attachmentMenuOpen) setAttachmentMenuOpen(false);
              setTimeout(() => scrollToBottom(true), 140);
            }}
            multiline
          />

          <TouchableOpacity
            style={[
              styles.chatSendBtn,
              !inputText.trim() && styles.chatSendBtnDisabled,
            ]}
            onPress={handleSend}
            disabled={!inputText.trim() || sending}
            activeOpacity={0.8}
          >
            <Feather name="send" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* ─── TOP-RIGHT 3-DOTS SMOOTH DROPDOWN POPOVER ─── */}
        <Modal
          visible={chatOptionsOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setChatOptionsOpen(false)}
        >
          <TouchableOpacity
            style={styles.dropdownBackdrop}
            activeOpacity={1}
            onPress={() => setChatOptionsOpen(false)}
          >
            <View style={[styles.topRightOptionsCard, { top: Platform.OS === 'web' ? 48 : safeTopPad + 42 }]}>
              <TouchableOpacity
                style={styles.dropdownItem}
                onPress={handleViewProfile}
              >
                <Feather name={selectedPartner?.is_group ? 'users' : 'user'} size={16} color="#5321E8" />
                <Text style={styles.dropdownItemText}>
                  {selectedPartner?.is_group ? 'Group Info' : 'View Profile'}
                </Text>
              </TouchableOpacity>
              <View style={styles.dropdownDivider} />

              <TouchableOpacity
                style={styles.dropdownItem}
                onPress={handleToggleMute}
              >
                <Feather
                  name={isCurrentChatMuted ? 'bell' : 'bell-off'}
                  size={16}
                  color={isCurrentChatMuted ? '#5321E8' : '#64748B'}
                />
                <Text style={styles.dropdownItemText}>
                  {isCurrentChatMuted ? 'Unmute Notifications' : 'Mute Notifications'}
                </Text>
              </TouchableOpacity>
              <View style={styles.dropdownDivider} />

              <TouchableOpacity
                style={styles.dropdownItem}
                onPress={handleClearChat}
              >
                <Feather name="trash-2" size={16} color="#64748B" />
                <Text style={styles.dropdownItemText}>Clear Chat</Text>
              </TouchableOpacity>
              <View style={styles.dropdownDivider} />

              <TouchableOpacity
                style={styles.dropdownItem}
                onPress={handleToggleBlock}
              >
                <Feather name="slash" size={16} color={isCurrentChatBlocked ? '#10B981' : '#EF4444'} />
                <Text style={[styles.dropdownItemText, { color: isCurrentChatBlocked ? '#10B981' : '#EF4444' }]}>
                  {isCurrentChatBlocked ? 'Unblock User' : 'Block User'}
                </Text>
              </TouchableOpacity>
              <View style={styles.dropdownDivider} />

              <TouchableOpacity
                style={styles.dropdownItem}
                onPress={handleReportChat}
              >
                <Feather name="flag" size={16} color="#DC2626" />
                <Text style={[styles.dropdownItemText, { color: '#DC2626' }]}>
                  Report User
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* ─── WHATSAPP-STYLE FLOATING REACTION & ACTION POPUP (FORTAA THEME) ─── */}
        <Modal
          visible={!!selectedMsgForMenu}
          transparent
          animationType="fade"
          onRequestClose={() => {
            setSelectedMsgForMenu(null);
            setShowMoreEmojis(false);
          }}
        >
          <TouchableOpacity
            style={styles.darkMsgMenuBackdrop}
            activeOpacity={1}
            onPress={() => {
              setSelectedMsgForMenu(null);
              setShowMoreEmojis(false);
            }}
          >
            <View style={styles.darkFloatingWrapper}>
              {/* Top Emoji Reaction Capsule */}
              <View style={styles.darkEmojiCapsule}>
                {QUICK_EMOJIS.map((emoji) => (
                  <TouchableOpacity
                    key={emoji}
                    style={styles.darkEmojiBtn}
                    onPress={() => handleToggleReaction(selectedMsgForMenu.id, emoji)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.darkEmojiChar}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={styles.darkEmojiPlusBtn}
                  onPress={() => setShowMoreEmojis(!showMoreEmojis)}
                  activeOpacity={0.7}
                >
                  <Feather name={showMoreEmojis ? 'x' : 'plus'} size={18} color="#C4B5FD" />
                </TouchableOpacity>
              </View>

              {/* Extended Emojis Drawer */}
              {showMoreEmojis && (
                <View style={styles.darkExtendedEmojiBar}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 6 }}>
                    {EXTENDED_EMOJIS.map((emoji) => (
                      <TouchableOpacity
                        key={emoji}
                        style={styles.darkEmojiBtn}
                        onPress={() => handleToggleReaction(selectedMsgForMenu.id, emoji)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.darkEmojiChar}>{emoji}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Actions Card */}
              <View style={styles.darkActionsCard}>
                <TouchableOpacity
                  style={styles.darkActionRow}
                  onPress={() => handleForwardMessage(selectedMsgForMenu)}
                  activeOpacity={0.7}
                >
                  <Feather name="corner-up-right" size={17} color="#BE84FC" style={styles.darkActionIcon} />
                  <Text style={styles.darkActionText}>Forward</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.darkActionRow}
                  onPress={() => handleReplyMessage(selectedMsgForMenu)}
                  activeOpacity={0.7}
                >
                  <Feather name="corner-up-left" size={17} color="#BE84FC" style={styles.darkActionIcon} />
                  <Text style={styles.darkActionText}>Reply</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.darkActionRow}
                  onPress={() => handleCopyMessage(selectedMsgForMenu)}
                  activeOpacity={0.7}
                >
                  <Feather name="copy" size={17} color="#BE84FC" style={styles.darkActionIcon} />
                  <Text style={styles.darkActionText}>Copy</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.darkActionRow}
                  onPress={() => handlePinMessage(selectedMsgForMenu)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="pin-outline" size={17} color="#BE84FC" style={styles.darkActionIcon} />
                  <Text style={styles.darkActionText}>
                    {pinnedMessage?.id === selectedMsgForMenu?.id ? 'Unpin' : 'Pin'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.darkActionRow}
                  onPress={() => {
                    const targetMsg = selectedMsgForMenu;
                    setSelectedMsgForMenu(null);
                    setShowMoreEmojis(false);
                    setInfoModalMsg(targetMsg);
                  }}
                  activeOpacity={0.7}
                >
                  <Feather name="info" size={17} color="#BE84FC" style={styles.darkActionIcon} />
                  <Text style={styles.darkActionText}>Message info</Text>
                </TouchableOpacity>

                <View style={styles.darkActionDivider} />

                {/* WhatsApp-Style Single Delete Option (Matches Mobile Web) */}
                <TouchableOpacity
                  style={styles.darkActionRow}
                  onPress={() => {
                    const targetMsg = selectedMsgForMenu;
                    setSelectedMsgForMenu(null);
                    setShowMoreEmojis(false);
                    setDeleteModalMsg(targetMsg);
                  }}
                  activeOpacity={0.7}
                >
                  <Feather name="trash-2" size={17} color="#F87171" style={styles.darkActionIcon} />
                  <Text style={[styles.darkActionText, { color: '#F87171' }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* ─── WHATSAPP-STYLE MESSAGE INFO MODAL ─── */}
        <Modal
          visible={!!infoModalMsg}
          transparent
          animationType="fade"
          onRequestClose={() => setInfoModalMsg(null)}
        >
          <TouchableOpacity
            style={styles.darkMsgMenuBackdrop}
            activeOpacity={1}
            onPress={() => setInfoModalMsg(null)}
          >
            <View style={styles.msgInfoCard}>
              <View style={styles.msgInfoHeader}>
                <Text style={styles.msgInfoTitle}>Message info</Text>
                <TouchableOpacity onPress={() => setInfoModalMsg(null)} style={{ padding: 4 }}>
                  <Feather name="x" size={18} color="#94A3B8" />
                </TouchableOpacity>
              </View>

              {/* Message Bubble Preview */}
              <View style={styles.msgInfoPreviewBubble}>
                <Text style={styles.msgInfoPreviewText}>
                  {infoModalMsg?.text || (infoModalMsg?.attachment ? `📎 ${infoModalMsg.attachment.name}` : 'Message')}
                </Text>
                <Text style={styles.msgInfoPreviewTime}>
                  {infoModalMsg?.created_at
                    ? new Date(infoModalMsg.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Today'}
                </Text>
              </View>

              {/* Delivery Timeline Details */}
              <View style={styles.msgInfoTimeline}>
                <View style={styles.msgInfoRow}>
                  <View style={styles.msgInfoRowLeft}>
                    <Ionicons name="checkmark-done" size={20} color="#38BDF8" />
                    <View style={{ marginLeft: 12 }}>
                      <Text style={styles.msgInfoStatusText}>Read</Text>
                      <Text style={styles.msgInfoSubText}>
                        {infoModalMsg?.is_read || infoModalMsg?.status === 'read' ? 'Seen by receiver' : 'Not yet read'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.msgInfoTimeText}>
                    {infoModalMsg?.is_read || infoModalMsg?.status === 'read'
                      ? (infoModalMsg.created_at ? new Date(infoModalMsg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Today')
                      : '—'}
                  </Text>
                </View>

                <View style={styles.msgInfoDivider} />

                <View style={styles.msgInfoRow}>
                  <View style={styles.msgInfoRowLeft}>
                    <Ionicons name="checkmark-done" size={20} color="#94A3B8" />
                    <View style={{ marginLeft: 12 }}>
                      <Text style={styles.msgInfoStatusText}>Delivered</Text>
                      <Text style={styles.msgInfoSubText}>Delivered to phone</Text>
                    </View>
                  </View>
                  <Text style={styles.msgInfoTimeText}>
                    {infoModalMsg?.created_at
                      ? new Date(infoModalMsg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : 'Today'}
                  </Text>
                </View>

                <View style={styles.msgInfoDivider} />

                <View style={styles.msgInfoRow}>
                  <View style={styles.msgInfoRowLeft}>
                    <Ionicons name="checkmark" size={18} color="#94A3B8" />
                    <View style={{ marginLeft: 12 }}>
                      <Text style={styles.msgInfoStatusText}>Sent</Text>
                      <Text style={styles.msgInfoSubText}>Sent to server</Text>
                    </View>
                  </View>
                  <Text style={styles.msgInfoTimeText}>
                    {infoModalMsg?.created_at
                      ? new Date(infoModalMsg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : 'Today'}
                  </Text>
                </View>
              </View>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* ─── WHATSAPP DELETE MESSAGE MODAL (MATCHES MOBILE WEB EXACTLY) ─── */}
        <Modal
          visible={!!deleteModalMsg}
          transparent
          animationType="fade"
          onRequestClose={() => setDeleteModalMsg(null)}
        >
          <TouchableOpacity
            style={styles.deleteModalOverlay}
            activeOpacity={1}
            onPress={() => setDeleteModalMsg(null)}
          >
            <TouchableOpacity
              style={styles.deleteModalCard}
              activeOpacity={1}
              onPress={(e) => {
                if (e && e.stopPropagation) e.stopPropagation();
              }}
            >
              <Text style={styles.deleteModalTitle}>Delete message?</Text>

              <View style={styles.deleteModalActions}>
                {deleteModalMsg &&
                  (Number(deleteModalMsg.sender_id) === Number(currentUser?.id || currentUser?._id || 999) ||
                    deleteModalMsg.sender === 'me' ||
                    deleteModalMsg.isMe === true) && (
                    <TouchableOpacity
                      style={styles.deleteEveryoneBtn}
                      onPress={() => handleDeleteForEveryone(deleteModalMsg)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.deleteEveryoneText}>Delete for everyone</Text>
                    </TouchableOpacity>
                  )}

                <TouchableOpacity
                  style={styles.deleteForMeBtn}
                  onPress={() => handleDeleteForMe(deleteModalMsg)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.deleteForMeText}>Delete for me</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.deleteCancelBtn}
                  onPress={() => setDeleteModalMsg(null)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.deleteCancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* Leader Profile Modal */}
        {selectedLeaderProfile && (
          <LeaderProfileModal
            visible={!!selectedLeaderProfile}
            leaderId={selectedLeaderProfile.user_id || selectedLeaderProfile.id}
            leaderName={selectedLeaderProfile.name}
            leader={selectedLeaderProfile}
            currentUser={currentUser}
            onClose={() => setSelectedLeaderProfile(null)}
          />
        )}
      </KeyboardAvoidingView>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // RENDER: CONVERSATIONS LIST VIEW
  // ─────────────────────────────────────────────────────────────
  return (
    <View style={[styles.container, { paddingTop: safeTopPad }]}>
      {/* 1. Search Bar with Filter Sliders Icon */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Feather name="search" size={16} color="#94A3B8" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search message"
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} style={{ padding: 4 }}>
              <Feather name="x" size={14} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={[styles.filterBtn, isFilterActive && styles.filterBtnActive]}
          onPress={() => setIsFilterModalOpen(true)}
          activeOpacity={0.7}
        >
          <Feather
            name="sliders"
            size={18}
            color={isFilterActive ? '#FFFFFF' : '#6114D6'}
          />
        </TouchableOpacity>
      </View>

      {/* 2. Filter Pills Row */}
      <View style={styles.filterPillsRow}>
        {filterTabs.map((tab) => {
          const isActive = activeFilter === tab;
          return (
            <TouchableOpacity
              key={tab}
              style={[styles.filterPill, isActive && styles.filterPillActive]}
              onPress={() => setActiveFilter(tab)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.filterPillText,
                  isActive && styles.filterPillTextActive,
                ]}
              >
                {tab}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 3. Conversations List */}
      <FlatList
        data={filteredList}
        keyExtractor={(item) => String(item.id || item.user_id)}
        contentContainerStyle={styles.convListContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadConversations(true);
            }}
            colors={['#6114D6']}
            tintColor="#6114D6"
          />
        }
        ListEmptyComponent={
          loadingConversations ? (
            <View style={styles.emptyContainer}>
              <ActivityIndicator size="large" color="#6114D6" />
              <Text style={styles.emptySubtitle}>Loading messages...</Text>
            </View>
          ) : (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Feather name="message-square" size={32} color="#6114D6" />
              </View>
              <Text style={styles.emptyTitle}>No messages yet</Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery
                  ? 'No contacts found matching your search'
                  : 'Start connecting with top leaders and team members'}
              </Text>

              {/* Suggestions */}
              {suggestionsList.length > 0 && !searchQuery && (
                <View style={styles.suggestionsSection}>
                  <Text style={styles.suggestionsHeader}>Suggested Leaders</Text>
                  {suggestionsList.slice(0, 5).map((sug) => (
                    <TouchableOpacity
                      key={String(sug.id)}
                      style={styles.suggestionCard}
                      onPress={() => setSelectedPartner(sug)}
                      activeOpacity={0.75}
                    >
                      <View style={{ marginRight: 12 }}>
                        {renderUserAvatar(sug, 42)}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.suggestionName}>{sug.name}</Text>
                        <Text style={styles.suggestionRole}>{sug.role}</Text>
                      </View>
                      <View style={styles.sayHiBtn}>
                        <Text style={styles.sayHiBtnText}>Say Hi 👋</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[
              styles.convCard,
              item.unread && styles.convCardUnread,
            ]}
            onPress={() => {
              setSelectedPartner(item);
              setConversationList((prev) =>
                prev.map((c) =>
                  String(c.id) === String(item.id)
                    ? { ...c, unread: false, unreadCount: 0 }
                    : c
                )
              );
            }}
            activeOpacity={0.75}
          >
            {/* Avatar */}
            <View style={styles.convAvatarWrap}>
              {renderUserAvatar(item, 48)}
              {item.unread && <View style={styles.onlineDotUnread} />}
            </View>

            {/* Middle Meta */}
            <View style={styles.convMeta}>
              <Text style={[styles.convName, item.unread && styles.convNameBold]}>
                {item.name}
              </Text>
              <View style={styles.roleBadgeRow}>
                <Feather name="briefcase" size={11} color="#6114D6" />
                <Text style={styles.roleBadgeText}>{item.role}</Text>
              </View>
              <Text
                style={[
                  styles.lastMessageText,
                  item.unread && styles.lastMessageTextBold,
                ]}
                numberOfLines={1}
              >
                {item.lastMessage}
              </Text>
            </View>

            {/* Right Time & Arrow / Unread badge */}
            <View style={styles.convRight}>
              <Text style={[styles.convTimeText, item.unread && styles.convTimeTextUnread]}>
                {item.time}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {item.unread && (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadBadgeText}>
                      {item.unreadCount > 1 ? item.unreadCount : ''}
                    </Text>
                  </View>
                )}
                <Feather name="chevron-right" size={18} color="#CBD5E1" />
              </View>
            </View>
          </TouchableOpacity>
        )}
      />

      {/* Filter Popup Modal */}
      <Modal
        visible={isFilterModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsFilterModalOpen(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setIsFilterModalOpen(false)}
        >
          <View style={styles.filterModalCard}>
            <View style={styles.filterModalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="sliders" size={18} color="#4F46E5" />
                <Text style={styles.filterModalTitle}>Chat Filters</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsFilterModalOpen(false)}
                style={{ padding: 4 }}
              >
                <Feather name="x" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Section 1: Role */}
            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Filter by Role</Text>
              <View style={styles.filterChipRow}>
                {['All', 'Member', 'Silver Leader', 'Gold Leader', 'Diamond Leader'].map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[
                      styles.filterChip,
                      filterRole === r && styles.filterChipActive,
                    ]}
                    onPress={() => setFilterRole(r)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filterRole === r && styles.filterChipTextActive,
                      ]}
                    >
                      {r}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Section 2: Status */}
            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Status</Text>
              <View style={styles.filterChipRow}>
                {['All', 'Online', 'Unread'].map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[
                      styles.filterChip,
                      filterStatus === s && styles.filterChipActive,
                    ]}
                    onPress={() => setFilterStatus(s)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        filterStatus === s && styles.filterChipTextActive,
                      ]}
                    >
                      {s}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Section 3: Sort Order */}
            <View style={styles.filterSection}>
              <Text style={styles.filterSectionTitle}>Sort Order</Text>
              <View style={styles.filterChipRow}>
                {[
                  { id: 'recent', label: 'Recent First' },
                  { id: 'name', label: 'Name (A-Z)' },
                ].map((sb) => (
                  <TouchableOpacity
                    key={sb.id}
                    style={[
                      styles.filterChip,
                      sortBy === sb.id && styles.filterChipActive,
                    ]}
                    onPress={() => setSortBy(sb.id)}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        sortBy === sb.id && styles.filterChipTextActive,
                      ]}
                    >
                      {sb.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Modal Footer Actions */}
            <View style={styles.filterModalFooter}>
              <TouchableOpacity
                style={styles.filterResetBtn}
                onPress={() => {
                  setFilterRole('All');
                  setFilterStatus('All');
                  setSortBy('recent');
                }}
              >
                <Text style={styles.filterResetBtnText}>Reset All</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.filterApplyBtn}
                onPress={() => setIsFilterModalOpen(false)}
              >
                <Text style={styles.filterApplyBtnText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: safeHeaderTopPadding,
  },

  /* Search & Filter Row */
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
    marginBottom: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    height: 42,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchIcon: { marginRight: 2 },
  searchInput: { flex: 1, fontSize: 13.5, color: '#1E1B4B' },
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: { backgroundColor: '#6114D6', borderColor: '#6114D6' },

  /* Filter Pills */
  filterPillsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  filterPillActive: { backgroundColor: '#6114D6' },
  filterPillText: { fontSize: 12.5, fontWeight: '600', color: '#475569' },
  filterPillTextActive: { color: '#FFFFFF' },

  /* Conversation Cards */
  convListContent: { paddingHorizontal: 16, gap: 8 },
  convCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 12,
  },
  convAvatarWrap: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden' },
  convAvatarImg: { width: '100%', height: '100%' },
  fortaaAvatarBox: {
    width: '100%',
    height: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#5321E8',
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fortaaLogoImg: { width: 30, height: 30 },
  convMeta: { flex: 1, gap: 2 },
  convName: { fontSize: 14.5, fontWeight: '700', color: '#111827' },
  roleBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  roleBadgeText: { fontSize: 11, color: '#6D28D9', fontWeight: '600' },
  lastMessageText: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  convRight: { alignItems: 'flex-end', gap: 6 },
  convTimeText: { fontSize: 11, color: '#94A3B8' },
  convCardUnread: {
    backgroundColor: '#F5F3FF',
    borderColor: '#C4B5FD',
  },
  convNameBold: {
    fontWeight: '800',
    color: '#0F172A',
  },
  lastMessageTextBold: {
    fontWeight: '700',
    color: '#1E1B4B',
  },
  convTimeTextUnread: {
    color: '#6D28D9',
    fontWeight: '700',
  },
  unreadBadge: {
    backgroundColor: '#7C3AED',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  onlineDotUnread: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },

  /* Empty State & Suggestions */
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E1B4B',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 18,
    marginBottom: 20,
  },
  suggestionsSection: {
    width: '100%',
    marginTop: 10,
  },
  suggestionsHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  suggestionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    gap: 10,
  },
  suggestionAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  suggestionName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  suggestionRole: {
    fontSize: 11,
    color: '#6D28D9',
  },
  sayHiBtn: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  sayHiBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6D28D9',
  },

  /* Live Chat View */
  chatContainer: { flex: 1, backgroundColor: '#F8FAFC' },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: safeHeaderTopPadding,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  backBtn: { padding: 6 },
  chatHeaderAvatar: { width: 36, height: 36, borderRadius: 18, overflow: 'hidden' },
  chatHeaderAvatarImg: { width: '100%', height: '100%' },
  chatHeaderMeta: { flex: 1 },
  chatPartnerName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  chatPartnerRole: { fontSize: 11, color: '#10B981', fontWeight: '600' },
  chatActionBtn: { padding: 6 },

  messagesList: { paddingHorizontal: 14, paddingVertical: 14, gap: 10 },
  bubbleRow: { flexDirection: 'row', width: '100%' },
  bubbleRowMe: { justifyContent: 'flex-end' },
  bubbleRowPartner: { justifyContent: 'flex-start' },

  bubbleContainer: { position: 'relative', maxWidth: '82%' },
  bubbleMeContainer: { alignItems: 'flex-end' },
  bubblePartnerContainer: { alignItems: 'flex-start' },

  bubbleMe: {
    borderRadius: 14,
    borderBottomRightRadius: 2,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bubbleMeText: { fontSize: 13.5, color: '#FFFFFF', lineHeight: 18 },
  deletedTextMe: { fontStyle: 'italic', opacity: 0.8 },
  bubbleTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: 4,
  },
  bubbleTimeMe: { fontSize: 10, color: 'rgba(255, 255, 255, 0.8)' },

  bubblePartner: {
    borderRadius: 14,
    borderBottomLeftRadius: 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bubblePartnerText: { fontSize: 13.5, color: '#1E293B', lineHeight: 18 },
  deletedTextPartner: { fontStyle: 'italic', color: '#94A3B8' },
  bubbleTimePartner: { fontSize: 10, color: '#94A3B8', marginTop: 4, alignSelf: 'flex-end' },

  /* Quoted Reply Preview Inside Bubble */
  quotedMsgBoxMe: {
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderLeftWidth: 3,
    borderLeftColor: '#FFFFFF',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 6,
  },
  quotedSenderNameMe: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  quotedTextMe: { fontSize: 11.5, color: 'rgba(255,255,255,0.9)' },

  quotedMsgBoxPartner: {
    backgroundColor: '#F1F5F9',
    borderLeftWidth: 3,
    borderLeftColor: '#5321E8',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 6,
  },
  quotedSenderNamePartner: { fontSize: 11, fontWeight: '700', color: '#5321E8' },
  quotedTextPartner: { fontSize: 11.5, color: '#475569' },

  /* Attachments in Bubble */
  attachmentWrapper: { marginBottom: 6, borderRadius: 8, overflow: 'hidden' },
  attachmentImage: { width: 200, height: 160, borderRadius: 8, backgroundColor: '#E2E8F0' },
  attachmentVideoBox: {
    width: 200,
    height: 120,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  attachmentVideoText: { fontSize: 12, color: '#FFFFFF', fontWeight: '600' },
  attachmentDocBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(0,0,0,0.15)',
    borderRadius: 8,
    padding: 10,
    minWidth: 180,
  },
  attachmentDocName: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  attachmentDocSize: { fontSize: 10, color: 'rgba(255,255,255,0.8)' },

  /* Story Reply Card (Web & Instagram Parity) */
  storyReplyCardWrapper: {
    marginBottom: 6,
    width: 150,
  },
  storyReplyAuthorLabel: {
    fontSize: 11,
    fontWeight: '500',
    marginBottom: 4,
  },
  storyReplyAuthorLabelMe: {
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'right',
  },
  storyReplyAuthorLabelPartner: {
    color: '#64748B',
    textAlign: 'left',
  },
  storyReplyMediaCard: {
    width: 150,
    height: 210,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#090D16',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyReplyThumbImg: {
    width: '100%',
    height: '100%',
  },
  storyReplyTextThumb: {
    width: '100%',
    height: '100%',
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyReplyTextThumbContent: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  storyReplyVideoBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* Reaction Emoji Badge on Bubble */
  reactionBadge: {
    position: 'absolute',
    bottom: -10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reactionBadgeMe: { right: 8 },
  reactionBadgePartner: { left: 8 },
  reactionBadgeEmoji: { fontSize: 12 },

  /* Replying Banner Above Input */
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  replyIndicatorBar: { width: 3, height: '100%', backgroundColor: '#5321E8', borderRadius: 2 },
  replyingToName: { fontSize: 12, fontWeight: '700', color: '#5321E8' },
  replyingToText: { fontSize: 11.5, color: '#64748B' },
  cancelReplyBtn: { padding: 4 },

  /* Attachment Options Sheet (+) */
  attachmentSheetBox: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  attachOptionItem: { alignItems: 'center', gap: 6 },
  attachIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachOptionLabel: { fontSize: 11, fontWeight: '600', color: '#334155' },

  /* Bottom Input Bar */
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 28 : safeBottomInset,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 10,
  },
  chatAttachBtn: { padding: 4 },
  chatTextInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 90,
    backgroundColor: '#F1F5F9',
    borderRadius: 19,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 13.5,
    color: '#1E1B4B',
  },
  chatSendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#5321E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatSendBtnDisabled: { opacity: 0.5 },

  /* Top-Right 3-Dots Smooth Popover */
  dropdownBackdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.25)' },
  topRightOptionsCard: {
    position: 'absolute',
    top: Platform.OS === 'web' ? 48 : safeHeaderTopPadding + 42,
    right: 12,
    width: 190,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  dropdownItemText: { fontSize: 13.5, fontWeight: '600', color: '#1E293B' },
  dropdownDivider: { height: 1, backgroundColor: '#F1F5F9' },

  /* Message Bubble Additions */
  bubbleDotsBtnMe: {
    position: 'absolute',
    top: 4,
    right: 4,
    padding: 3,
    zIndex: 10,
  },
  bubbleDotsBtnPartner: {
    position: 'absolute',
    top: 4,
    right: 4,
    padding: 3,
    zIndex: 10,
  },
  partnerBubbleAvatarWrap: {
    marginRight: 6,
    alignSelf: 'flex-end',
    marginBottom: 4,
  },
  msgTickIcon: {
    marginLeft: 3,
  },
  reactionBadgeCount: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '700',
    marginLeft: 3,
  },
  pinnedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1435',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  pinnedTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#BE84FC',
  },
  pinnedText: {
    fontSize: 11.5,
    color: '#E2E8F0',
  },

  /* WhatsApp Style Floating Reaction & Action Menu (Fortaa Dark) */
  darkMsgMenuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  darkFloatingWrapper: {
    width: '100%',
    maxWidth: 290,
    alignItems: 'flex-end',
    gap: 8,
  },
  darkEmojiCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1B1438',
    borderRadius: 24,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 10,
    width: '100%',
  },
  darkEmojiBtn: {
    padding: 6,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  darkEmojiChar: {
    fontSize: 21,
  },
  darkEmojiPlusBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  darkExtendedEmojiBar: {
    backgroundColor: '#1B1438',
    borderRadius: 18,
    paddingVertical: 6,
    width: '100%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  darkActionsCard: {
    width: '100%',
    backgroundColor: '#16112C',
    borderRadius: 18,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 12,
  },
  darkActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 14,
  },
  darkActionIcon: {
    width: 22,
    textAlign: 'center',
  },
  darkActionText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#EDE9FE',
  },
  darkActionDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    marginVertical: 4,
  },

  /* Message Info Modal Card */
  msgInfoCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#16112C',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 18,
    elevation: 12,
  },
  msgInfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  msgInfoTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#EDE9FE',
  },
  msgInfoPreviewBubble: {
    backgroundColor: '#241B44',
    borderRadius: 14,
    padding: 12,
    marginVertical: 14,
    borderLeftWidth: 3,
    borderLeftColor: '#7C3AED',
  },
  msgInfoPreviewText: {
    fontSize: 14,
    color: '#F8FAFC',
    lineHeight: 20,
  },
  msgInfoPreviewTime: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 6,
    textAlign: 'right',
  },
  msgInfoTimeline: {
    gap: 12,
  },
  msgInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  msgInfoRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  msgInfoStatusText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F8FAFC',
  },
  msgInfoSubText: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 1,
  },
  msgInfoTimeText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '500',
  },
  msgInfoDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },

  /* Message Long Press Menu Backdrop & Card (Legacy Fallback) */
  msgMenuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  msgMenuCard: {
    width: '100%',
    maxWidth: 290,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 10,
  },
  emojiReactionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    paddingBottom: 10,
  },
  emojiBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  emojiText: { fontSize: 20 },
  msgMenuDivider: { height: 1, backgroundColor: '#F1F5F9', marginBottom: 4 },
  msgMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  msgMenuItemText: { fontSize: 14, fontWeight: '600', color: '#1E293B' },

  /* Modals Overlay & Filter Card */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  filterModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  filterModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  filterModalTitle: { fontSize: 16, fontWeight: '700', color: '#1E1B4B' },
  filterSection: { marginBottom: 14 },
  filterSectionTitle: { fontSize: 12.5, fontWeight: '700', color: '#64748B', marginBottom: 8 },
  filterChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: { backgroundColor: '#5321E8', borderColor: '#5321E8' },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  filterChipTextActive: { color: '#FFFFFF' },
  filterModalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  filterResetBtn: { paddingVertical: 8, paddingHorizontal: 12 },
  filterResetBtnText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  filterApplyBtn: {
    backgroundColor: '#5321E8',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  filterApplyBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  /* WhatsApp Delete Message Modal (Exact Match to Web Mobile) */
  deleteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  deleteModalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 12,
  },
  deleteModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 20,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  deleteModalActions: {
    width: '100%',
    gap: 10,
  },
  deleteEveryoneBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  deleteEveryoneText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  deleteForMeBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteForMeText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
  deleteCancelBtn: {
    width: '100%',
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  deleteCancelText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '500',
  },
  groupInviteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDD6FE',
    padding: 10,
    width: 215,
    gap: 3,
  },
  sharedEntityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  sharedEntityAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EDE9FE',
  },
  sharedEntityAvatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sharedEntityAvatarText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  groupInviteBadge: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#6B11D7',
    letterSpacing: 0.4,
  },
  groupInviteTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E1B4B',
  },
  groupInviteSub: {
    fontSize: 11,
    color: '#64748B',
  },
  groupInviteBtn: {
    marginTop: 5,
    backgroundColor: '#F5F3FF',
    borderRadius: 7,
    paddingVertical: 6,
    alignItems: 'center',
  },
  groupInviteBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#6B11D7',
  },
  instaReelBubbleReset: {
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
    elevation: 0,
    shadowOpacity: 0,
    alignItems: 'flex-end',
  },
  instaReelCard: {
    width: 192,
    height: 300,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#090514',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.14)',
  },
  instaReelTopGrad: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 76,
  },
  instaReelBottomGrad: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 84,
  },
  instaReelTopRow: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  instaReelAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  instaReelAvatarFallback: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  instaReelAvatarText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  instaReelAuthor: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  instaReelCenterPlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  instaReelPlayCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(15, 10, 35, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instaReelBottomRow: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  instaReelBadgeBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  instaReelCaption: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '600',
  },
  instaReelNotePillMe: {
    marginTop: 5,
    backgroundColor: '#6B30FD',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    maxWidth: 220,
  },
  instaReelNotePillPartner: {
    marginTop: 5,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    maxWidth: 220,
  },
});
