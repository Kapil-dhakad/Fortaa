import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  TouchableOpacity,
  TextInput,
  FlatList,
  ScrollView,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Linking,
  Share,
  Alert,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeBottomPadding } from '../utils/safeArea';
import {
  getConversationsApi,
  getLeadersApi,
  sendMessageApi,
  getFullAvatarUrl,
} from '../services/api';

export default function FortaaShareModal({
  visible,
  onClose,
  currentUser,
  shareItem,
  onSharedSuccess,
  onDownload,
}) {
  const insets = useSafeAreaInsets();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [noteText, setNoteText] = useState('');
  const [sentIds, setSentIds] = useState({});
  const [sendingId, setSendingId] = useState(null);
  const [copiedNotice, setCopiedNotice] = useState(false);

  const currentUserId = Number(currentUser?.id || 0);

  useEffect(() => {
    if (!visible || !shareItem) return undefined;
    let active = true;
    setSearchQuery('');
    setNoteText('');
    setSentIds({});
    setCopiedNotice(false);
    setLoading(true);

    Promise.all([
      currentUserId ? getConversationsApi(currentUserId).catch(() => []) : Promise.resolve([]),
      getLeadersApi(currentUserId || undefined).catch(() => []),
    ])
      .then(([convs, leaders]) => {
        if (!active) return;
        const seen = new Set();
        const merged = [];
        const addCandidate = (u) => {
          const uid = Number(u?.user_id || u?.id || 0);
          if (!uid || uid === currentUserId || seen.has(uid)) return;
          seen.add(uid);
          merged.push({
            id: uid,
            name: u.name || 'Fortaa Leader',
            designation: u.designation || u.company_brand || u.role || 'Leader',
            avatar_url: u.avatar_url || null,
          });
        };
        (Array.isArray(convs) ? convs : []).forEach(addCandidate);
        (Array.isArray(convs?.suggestions) ? convs.suggestions : []).forEach(addCandidate);
        (Array.isArray(leaders) ? leaders : []).forEach(addCandidate);
        setUsers(merged);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [visible, shareItem, currentUserId]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.designation || '').toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  if (!shareItem) return null;

  const shareUrl = shareItem.url || 'https://fortaa.com';
  const shareText = shareItem.shareText || `${shareItem.title || 'Check this out on Fortaa'}\n\n${shareUrl}`;

  const handleSendToUser = async (targetUser) => {
    if (!currentUserId) {
      Alert.alert('Login Required', 'Please log in to share with Fortaa users.');
      return;
    }
    const targetId = Number(targetUser?.id || 0);
    if (!targetId || sentIds[targetId] || sendingId === targetId) return;
    setSendingId(targetId);
    try {
      await sendMessageApi({
        senderId: currentUserId,
        receiverId: targetId,
        text: noteText.trim(),
        attachment: {
          type: 'post_share',
          shareKind: shareItem.kind || 'post',
          name: shareItem.badgeName || 'Shared Item',
          postId: shareItem.postId || shareItem.entityId || null,
          entityId: shareItem.entityId || shareItem.postId || null,
          mediaUrl: shareItem.mediaUrl || null,
          mediaType: shareItem.mediaType || 'image',
          authorName: shareItem.authorName || shareItem.title || 'Fortaa Leader',
          authorAvatar: shareItem.authorAvatar || null,
          caption: shareItem.caption || '',
          url: shareItem.path || shareUrl,
        },
      });
      setSentIds((prev) => ({ ...prev, [targetId]: true }));
      onSharedSuccess?.('fortaa_user');
    } catch {
      Alert.alert('Send Failed', 'Could not send to this user right now.');
    } finally {
      setSendingId(null);
    }
  };

  const handleExternalShare = async (channel) => {
    const openExternalUrl = async (target) => {
      if (Platform.OS === 'web') {
        window.open(target, '_blank', 'noopener,noreferrer');
      } else {
        await Linking.openURL(target);
      }
    };

    try {
      if (channel === 'whatsapp') {
        const encoded = encodeURIComponent(shareText);
        if (Platform.OS === 'web') {
          window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank', 'noopener,noreferrer');
        } else {
          const waAppUrl = `whatsapp://send?text=${encoded}`;
          const canOpenWa = await Linking.canOpenURL(waAppUrl).catch(() => false);
          await Linking.openURL(canOpenWa ? waAppUrl : `https://api.whatsapp.com/send?text=${encoded}`);
        }
        onSharedSuccess?.('whatsapp');
      } else if (channel === 'facebook') {
        await openExternalUrl(
          `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`
        );
        onSharedSuccess?.('facebook');
      } else if (channel === 'twitter') {
        await openExternalUrl(
          `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`
        );
        onSharedSuccess?.('twitter');
      } else if (channel === 'linkedin') {
        await openExternalUrl(
          `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`
        );
        onSharedSuccess?.('linkedin');
      } else if (channel === 'copy') {
        if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(shareUrl).catch(() => {});
          setCopiedNotice(true);
          setTimeout(() => setCopiedNotice(false), 2000);
        } else {
          await Share.share({ message: shareUrl });
        }
        onSharedSuccess?.('copy');
      } else if (channel === 'download' && onDownload) {
        onClose?.();
        onDownload();
      } else {
        await Share.share({
          title: shareItem.title || 'Share on Fortaa',
          message: shareText,
          url: shareUrl,
        });
        onSharedSuccess?.('system');
      }
    } catch {
      // Cancelled or unsupported
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end' }}
      >
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheetBox, { paddingBottom: getSafeBottomPadding(insets, 10) }]}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>{shareItem.sheetTitle || 'Share'}</Text>
            <TouchableOpacity onPress={onClose}>
              <Feather name="x" size={20} color="#334155" />
            </TouchableOpacity>
          </View>

          <View style={styles.searchWrap}>
            <Feather name="search" size={16} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search Fortaa users..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Feather name="x-circle" size={15} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          <TextInput
            style={styles.noteInput}
            placeholder="Write a message (optional)..."
            placeholderTextColor="#94A3B8"
            value={noteText}
            onChangeText={setNoteText}
          />

          {loading ? (
            <ActivityIndicator size="small" color="#6220FE" style={{ marginVertical: 22 }} />
          ) : (
            <FlatList
              data={filteredUsers}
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
                const isSent = Boolean(sentIds[item.id]);
                const isSending = sendingId === item.id;
                const avUrl = getFullAvatarUrl(item.avatar_url);
                return (
                  <View style={styles.userRow}>
                    <View style={styles.avatar}>
                      {avUrl ? (
                        <Image source={{ uri: avUrl }} style={styles.avatarImg} />
                      ) : (
                        <Text style={styles.avatarText}>
                          {(item.name || 'U')[0].toUpperCase()}
                        </Text>
                      )}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.userName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.userSub} numberOfLines={1}>
                        {item.designation || 'Leader'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.sendBtn, isSent && styles.sentBtn]}
                      disabled={isSent || isSending}
                      onPress={() => handleSendToUser(item)}
                      activeOpacity={0.85}
                    >
                      {isSending ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={[styles.sendText, isSent && styles.sentText]}>
                          {isSent ? 'Sent ✓' : 'Send'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          )}

          <View style={styles.bottomStrip}>
            <Text style={styles.bottomLabel}>Share via</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.bottomIconsRow}
            >
              <TouchableOpacity
                style={styles.extItem}
                onPress={() => handleExternalShare('whatsapp')}
                activeOpacity={0.85}
              >
                <View style={[styles.extCircle, { backgroundColor: '#25D366' }]}>
                  <Ionicons name="logo-whatsapp" size={22} color="#FFFFFF" />
                </View>
                <Text style={styles.extLabel}>WhatsApp</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.extItem}
                onPress={() => handleExternalShare('copy')}
                activeOpacity={0.85}
              >
                <View
                  style={[
                    styles.extCircle,
                    { backgroundColor: copiedNotice ? '#10B981' : '#6220FE' },
                  ]}
                >
                  <Feather name={copiedNotice ? 'check' : 'link'} size={19} color="#FFFFFF" />
                </View>
                <Text style={styles.extLabel}>{copiedNotice ? 'Copied' : 'Copy link'}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.extItem}
                onPress={() => handleExternalShare('facebook')}
                activeOpacity={0.85}
              >
                <View style={[styles.extCircle, { backgroundColor: '#1877F2' }]}>
                  <Ionicons name="logo-facebook" size={21} color="#FFFFFF" />
                </View>
                <Text style={styles.extLabel}>Facebook</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.extItem}
                onPress={() => handleExternalShare('twitter')}
                activeOpacity={0.85}
              >
                <View style={[styles.extCircle, { backgroundColor: '#000000' }]}>
                  <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '800' }}>𝕏</Text>
                </View>
                <Text style={styles.extLabel}>X</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.extItem}
                onPress={() => handleExternalShare('linkedin')}
                activeOpacity={0.85}
              >
                <View style={[styles.extCircle, { backgroundColor: '#0A66C2' }]}>
                  <Ionicons name="logo-linkedin" size={20} color="#FFFFFF" />
                </View>
                <Text style={styles.extLabel}>LinkedIn</Text>
              </TouchableOpacity>

              {Boolean(onDownload) && (
                <TouchableOpacity
                  style={styles.extItem}
                  onPress={() => handleExternalShare('download')}
                  activeOpacity={0.85}
                >
                  <View style={[styles.extCircle, { backgroundColor: '#0F172A' }]}>
                    <Feather name="download" size={19} color="#FFFFFF" />
                  </View>
                  <Text style={styles.extLabel}>Download</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.extItem}
                onPress={() => handleExternalShare('system')}
                activeOpacity={0.85}
              >
                <View style={[styles.extCircle, { backgroundColor: '#3B82F6' }]}>
                  <Feather name="share-2" size={19} color="#FFFFFF" />
                </View>
                <Text style={styles.extLabel}>More</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 5, 25, 0.56)',
  },
  sheetBox: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '82%',
    gap: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  title: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#1E1B4B',
  },
  noteInput: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#1E1B4B',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EDE9FE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6220FE',
  },
  userName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E1B4B',
  },
  userSub: {
    fontSize: 11.5,
    color: '#64748B',
  },
  sendBtn: {
    minWidth: 70,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#6220FE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  sentBtn: {
    backgroundColor: '#EDE9FE',
  },
  sendText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  sentText: {
    color: '#5B21B6',
  },
  bottomStrip: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    gap: 10,
  },
  bottomLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  bottomIconsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingBottom: 4,
  },
  extItem: {
    alignItems: 'center',
    gap: 6,
    minWidth: 56,
  },
  extCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
});
