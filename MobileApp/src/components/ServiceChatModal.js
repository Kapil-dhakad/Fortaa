import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Modal,
  TouchableOpacity,
  FlatList,
  TextInput,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Alert,
  ScrollView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeTopPadding, getSafeBottomPadding } from '../utils/safeArea';
import {
  getServiceConversationsApi,
  startServiceConversationApi,
  getServiceChatMessagesApi,
  sendServiceChatMessageApi,
} from '../services/api';

const QUICK_PROMPTS = [
  'Hi, I want details about this service.',
  'What is the pricing and delivery timeline?',
  'Can we discuss a custom package?',
];

function showChatAlert(title, msg) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(msg ? `${title}\n\n${msg}` : title);
  } else {
    Alert.alert(title, msg);
  }
}

function formatTime(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ServiceChatModal({
  visible,
  onClose,
  currentUserId,
  initialProvider = null,
  initialServiceTitle = null,
  availableProviders = [],
  onUnreadChange,
}) {
  const insets = useSafeAreaInsets();
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [modalLayoutHeight, setModalLayoutHeight] = useState(0);
  const baseModalHeightRef = useRef(0);
  const listRef = useRef(null);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => {
      try {
        listRef.current?.scrollToEnd({ animated: true });
      } catch {
        // Ignore initial mount scroll timing
      }
    }, 60);
  }, []);

  useEffect(() => {
    if (!visible) {
      setKeyboardHeight(0);
      setModalLayoutHeight(0);
      baseModalHeightRef.current = 0;
      return undefined;
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      const kbH = e?.endCoordinates?.height || 0;
      setKeyboardHeight(kbH);
      scrollToEnd();
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible, scrollToEnd]);

  useEffect(() => {
    if (!visible || !currentUserId) return undefined;

    let mounted = true;
    setLoadingList(true);
    if (!initialProvider?.id) {
      setActiveConv(null);
    }

    const bootstrap = async () => {
      try {
        const listRes = await getServiceConversationsApi(currentUserId);
        if (!mounted) return;
        let nextList = listRes.conversations;
        setConversations(nextList);
        onUnreadChange?.(listRes.unreadTotal);

        if (initialProvider?.id) {
          const started = await startServiceConversationApi(
            initialProvider.id,
            currentUserId,
            initialServiceTitle
          );
          if (!mounted) return;
          if (started.isSelfProvider) {
            showChatAlert(
              'Provider Inbox',
              'Showing incoming client inquiries for your service profile.'
            );
          } else if (started.conversation) {
            const exists = nextList.some((c) => Number(c.id) === Number(started.conversation.id));
            nextList = exists
              ? nextList.map((c) => (Number(c.id) === Number(started.conversation.id) ? started.conversation : c))
              : [started.conversation, ...nextList];
            setConversations(nextList);
            setActiveConv(started.conversation);
            setMessages(Array.isArray(started.messages) ? started.messages : []);
            scrollToEnd();
          }
        }
      } catch (err) {
        if (mounted) showChatAlert('Service Chat', err.message || 'Could not load service chats.');
      } finally {
        if (mounted) setLoadingList(false);
      }
    };

    bootstrap();
    return () => {
      mounted = false;
    };
  }, [visible, currentUserId, initialProvider?.id, initialServiceTitle, onUnreadChange, scrollToEnd]);

  const loadMessages = useCallback(
    async (convId, showSpinner = false) => {
      if (!convId || !currentUserId) return;
      if (showSpinner) setLoadingMsgs(true);
      try {
        const res = await getServiceChatMessagesApi(convId, currentUserId);
        setMessages(Array.isArray(res.messages) ? res.messages : []);
        setConversations((prev) => {
          const next = prev.map((c) => (Number(c.id) === Number(convId) ? { ...c, unread_count: 0 } : c));
          onUnreadChange?.(next.reduce((s, item) => s + (item.unread_count || 0), 0));
          return next;
        });
        if (showSpinner) scrollToEnd();
      } catch {
        // Keep current thread visible on transient refresh failures
      } finally {
        if (showSpinner) setLoadingMsgs(false);
      }
    },
    [currentUserId, onUnreadChange, scrollToEnd]
  );

  useEffect(() => {
    if (!visible || !activeConv?.id || !currentUserId) return undefined;
    loadMessages(activeConv.id, true);
    const interval = setInterval(() => {
      loadMessages(activeConv.id, false);
    }, 4000);
    return () => clearInterval(interval);
  }, [visible, activeConv?.id, currentUserId, loadMessages]);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      `${c.peer_name || ''} ${c.peer_subtitle || ''} ${c.last_message || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [conversations, search]);

  const startableProviders = useMemo(() => {
    const existingIds = new Set(conversations.map((c) => Number(c.provider_id)));
    const q = search.trim().toLowerCase();
    return (availableProviders || [])
      .filter((p) => {
        if (!p?.id || existingIds.has(Number(p.id))) return false;
        if (p.user_id && currentUserId && Number(p.user_id) === Number(currentUserId)) return false;
        if (!q) return true;
        return `${p.name || ''} ${p.specialization || ''} ${p.category || ''}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 10);
  }, [availableProviders, conversations, currentUserId, search]);

  const handleOpenWithProvider = async (prov) => {
    if (!prov?.id || !currentUserId) return;
    try {
      const started = await startServiceConversationApi(prov.id, currentUserId, null);
      if (started.conversation) {
        setConversations((prev) => {
          const exists = prev.some((c) => Number(c.id) === Number(started.conversation.id));
          return exists ? prev : [started.conversation, ...prev];
        });
        setActiveConv(started.conversation);
        setMessages(Array.isArray(started.messages) ? started.messages : []);
        scrollToEnd();
      }
    } catch (err) {
      showChatAlert('Service Chat', err.message || 'Could not start service chat.');
    }
  };

  const handleSend = async (override = null) => {
    const bodyText = String(override ?? text).trim();
    if (!bodyText || !activeConv?.id || sending) return;
    setSending(true);
    try {
      const saved = await sendServiceChatMessageApi(activeConv.id, currentUserId, bodyText);
      if (override === null) setText('');
      setMessages((prev) => {
        if (prev.some((m) => Number(m.id) === Number(saved.id))) return prev;
        return [...prev, saved];
      });
      setConversations((prev) =>
        prev.map((c) =>
          Number(c.id) === Number(activeConv.id)
            ? { ...c, last_message: saved.text, last_message_at: saved.created_at }
            : c
        )
      );
      scrollToEnd();
    } catch (err) {
      showChatAlert('Send Failed', err.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const androidOsShrink =
    baseModalHeightRef.current > 0 && modalLayoutHeight > 0
      ? Math.max(0, baseModalHeightRef.current - modalLayoutHeight)
      : 0;
  const androidKeyboardPad =
    Platform.OS === 'android' && keyboardHeight > 0
      ? Math.max(0, keyboardHeight - androidOsShrink)
      : 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent={Platform.OS === 'android'}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.root,
          androidKeyboardPad > 0 ? { paddingBottom: androidKeyboardPad } : null,
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        onLayout={(e) => {
          const h = e?.nativeEvent?.layout?.height || 0;
          if (h > 0) {
            if (keyboardHeight === 0 && h > baseModalHeightRef.current) {
              baseModalHeightRef.current = h;
            }
            setModalLayoutHeight(h);
          }
        }}
      >
        <LinearGradient
          colors={['#2E0362', '#6220FE']}
          style={[
            styles.header,
            { paddingTop: Platform.OS === 'web' ? 12 : getSafeTopPadding(insets, 10) },
          ]}
        >
          {activeConv ? (
            <TouchableOpacity style={styles.iconBtn} onPress={() => setActiveConv(null)}>
              <Feather name="arrow-left" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <View style={styles.iconBtn}>
              <Feather name="message-square" size={17} color="#FFFFFF" />
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {activeConv ? activeConv.peer_name : 'Service Chats'}
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {activeConv
                ? activeConv.service_title || activeConv.peer_subtitle
                : 'Dedicated Service Marketplace Inbox'}
            </Text>
          </View>
          <TouchableOpacity style={styles.iconBtn} onPress={onClose}>
            <Feather name="x" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </LinearGradient>

        {!activeConv ? (
          <View style={{ flex: 1 }}>
            <View style={styles.searchWrap}>
              <Feather name="search" size={15} color="#8892AC" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search service conversations..."
                placeholderTextColor="#94A3B8"
                value={search}
                onChangeText={setSearch}
              />
            </View>
            {loadingList ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color="#6220FE" />
                <Text style={styles.mutedText}>Loading service chats...</Text>
              </View>
            ) : (
              <FlatList
                data={filteredConversations}
                keyExtractor={(item) => String(item.id)}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ padding: 12, gap: 8, paddingBottom: getSafeBottomPadding(insets, 14, keyboardHeight > 0) }}
                ListEmptyComponent={
                  startableProviders.length === 0 ? (
                    <View style={styles.center}>
                      <Feather name="briefcase" size={32} color="#94A3B8" />
                      <Text style={styles.emptyTitle}>No Service Chats Yet</Text>
                      <Text style={styles.mutedText}>
                        Tap Message on any Service Provider to chat inside the Services section.
                      </Text>
                    </View>
                  ) : null
                }
                ListFooterComponent={
                  startableProviders.length > 0 ? (
                    <View style={{ marginTop: 10, gap: 8 }}>
                      <Text style={styles.sectionHint}>Message a Service Provider</Text>
                      {startableProviders.map((prov) => (
                        <TouchableOpacity
                          key={`prov-${prov.id}`}
                          style={styles.convCard}
                          onPress={() => handleOpenWithProvider(prov)}
                        >
                          <Image
                            source={{
                              uri:
                                prov.avatar_url ||
                                `https://ui-avatars.com/api/?name=${encodeURIComponent(prov.name || 'User')}&background=6220FE&color=fff`,
                            }}
                            style={styles.avatar}
                          />
                          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                            <Text style={styles.convName} numberOfLines={1}>{prov.name}</Text>
                            <Text style={styles.convSub} numberOfLines={1}>{prov.specialization}</Text>
                            <Text style={styles.convPreview}>Tap to start service inquiry</Text>
                          </View>
                          <Feather name="message-circle" size={18} color="#6220FE" />
                        </TouchableOpacity>
                      ))}
                    </View>
                  ) : null
                }
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.convCard}
                    onPress={() => setActiveConv(item)}
                  >
                    <Image
                      source={{
                        uri:
                          item.peer_avatar ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(item.peer_name || 'User')}&background=6220FE&color=fff`,
                      }}
                      style={styles.avatar}
                    />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.convName} numberOfLines={1}>
                          {item.peer_name}
                        </Text>
                        <Text style={styles.convTime}>{formatTime(item.last_message_at)}</Text>
                      </View>
                      <Text style={styles.convSub} numberOfLines={1}>
                        {item.role === 'provider' ? 'Client Inquiry • ' : ''}
                        {item.peer_subtitle}
                      </Text>
                      <View style={styles.rowBetween}>
                        <Text style={styles.convPreview} numberOfLines={1}>
                          {item.last_message || 'Start conversation...'}
                        </Text>
                        {item.unread_count > 0 && (
                          <View style={styles.unreadPill}>
                            <Text style={styles.unreadText}>{item.unread_count}</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            {loadingMsgs ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color="#6220FE" />
              </View>
            ) : (
              <FlatList
                ref={listRef}
                data={messages}
                keyExtractor={(item) => String(item.id)}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ padding: 14, gap: 8, flexGrow: 1 }}
                onContentSizeChange={scrollToEnd}
                ListEmptyComponent={
                  <View style={styles.center}>
                    <Feather name="message-circle" size={32} color="#8B5CF6" />
                    <Text style={styles.emptyTitle}>Start Your Service Inquiry</Text>
                    <Text style={styles.mutedText}>
                      Discuss service pricing, requirements, and delivery timeline here.
                    </Text>
                  </View>
                }
                renderItem={({ item }) => {
                  const isMine = Number(item.sender_user_id) === Number(currentUserId);
                  return (
                    <View style={[styles.msgWrap, isMine ? styles.msgMine : styles.msgTheirs]}>
                      <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
                        <Text style={[styles.bubbleText, isMine && { color: '#FFFFFF' }]}>
                          {item.text}
                        </Text>
                      </View>
                      <Text style={styles.msgTime}>
                        {formatTime(item.created_at)}
                        {isMine ? (item.is_read ? ' • Read' : ' • Sent') : ''}
                      </Text>
                    </View>
                  );
                }}
              />
            )}

            {messages.length === 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8, gap: 8 }}
                style={{ flexGrow: 0 }}
              >
                {QUICK_PROMPTS.map((q) => (
                  <TouchableOpacity key={q} style={styles.quickChip} onPress={() => handleSend(q)}>
                    <Text style={styles.quickChipText}>{q}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <View
              style={[
                styles.composerBar,
                { paddingBottom: getSafeBottomPadding(insets, 10, keyboardHeight > 0) },
              ]}
            >
              <TextInput
                style={styles.composerInput}
                placeholder={`Message ${activeConv.peer_name}...`}
                placeholderTextColor="#94A3B8"
                value={text}
                onChangeText={setText}
                onFocus={scrollToEnd}
                multiline
              />
              <TouchableOpacity
                style={[styles.sendBtn, (!text.trim() || sending) && { opacity: 0.5 }]}
                disabled={!text.trim() || sending}
                onPress={() => handleSend()}
              >
                <Feather name="send" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F7F6FB' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  headerSub: { fontSize: 11.5, color: '#EDE9FE' },
  searchWrap: {
    margin: 12,
    marginBottom: 4,
    height: 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2D9F7',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#1E1B4B', paddingVertical: 0 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  sectionHint: { fontSize: 11.5, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  emptyTitle: { fontSize: 15.5, fontWeight: '700', color: '#1E1B4B' },
  mutedText: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  convCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8E4F3',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, borderColor: '#E2D9F7' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  convName: { fontSize: 14, fontWeight: '700', color: '#1E1B4B', flex: 1 },
  convTime: { fontSize: 11, color: '#64748B' },
  convSub: { fontSize: 11.5, fontWeight: '600', color: '#6220FE' },
  convPreview: { fontSize: 12.5, color: '#64748B', flex: 1 },
  unreadPill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#6220FE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  msgWrap: { maxWidth: '80%' },
  msgMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  msgTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { borderRadius: 14, paddingHorizontal: 13, paddingVertical: 9 },
  bubbleMine: { backgroundColor: '#6220FE', borderBottomRightRadius: 4 },
  bubbleTheirs: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E0F2',
    borderBottomLeftRadius: 4,
  },
  bubbleText: { fontSize: 13.5, lineHeight: 19, color: '#1E1B4B' },
  msgTime: { fontSize: 10.5, color: '#64748B', marginTop: 3 },
  quickChip: {
    backgroundColor: '#F3EEFF',
    borderWidth: 1,
    borderColor: '#D5C4FD',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickChipText: { fontSize: 12, fontWeight: '600', color: '#5B21B6' },
  composerBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E8E4F3',
    paddingHorizontal: 12,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  composerInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DFDAE9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
    color: '#1E1B4B',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#6220FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
