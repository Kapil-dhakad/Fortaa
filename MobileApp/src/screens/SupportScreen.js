import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Keyboard,
  Linking,
} from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSafeTopPadding, getSafeBottomPadding } from '../utils/safeArea';
import {
  fetchUserSupportMessagesApi,
  submitSupportQueryApi,
} from '../services/api';

const QUICK_PROMPTS = [
  '👋 Need help with my Account & Verification',
  '🏢 Inquiry about Company Listing & Products',
  '💰 Rewards, Earnings & Opportunity query',
  '🐞 Report a technical issue or bug',
  '📞 Please connect me with a support representative',
];

const formatTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

export default function SupportScreen({ user, onBack }) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const userId = user?.id || user?._id || null;
  const userName = user?.name || 'Fortaa User';
  const userEmail =
    user?.email ||
    (user?.mobile_number ? `${user.mobile_number}@fortaa.com` : 'member@fortaa.com');
  const userPhone = user?.mobile_number || user?.mobileNumber || user?.phone || '';

  const scrollToBottom = useCallback((animated = true) => {
    setTimeout(() => {
      try {
        scrollRef.current?.scrollToEnd({ animated });
      } catch (_) {}
    }, 80);
  }, []);

  const loadMessages = useCallback(
    async (showInitialLoader = false) => {
      if (showInitialLoader) setLoading(true);
      try {
        const list = await fetchUserSupportMessagesApi(userId, userEmail);
        setMessages(list);
      } catch (err) {
        console.warn('Support load error:', err);
      } finally {
        if (showInitialLoader) setLoading(false);
        setRefreshing(false);
      }
    },
    [userId, userEmail]
  );

  useEffect(() => {
    loadMessages(true);
    const interval = setInterval(() => {
      loadMessages(false);
    }, 10000);
    return () => clearInterval(interval);
  }, [loadMessages]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const sub1 = Keyboard.addListener(showEvent, () => {
      setIsKeyboardVisible(true);
      scrollToBottom(true);
    });
    const sub2 = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
    });
    return () => {
      sub1.remove();
      sub2.remove();
    };
  }, [scrollToBottom]);

  useEffect(() => {
    if (messages.length > 0) {
      scrollToBottom(false);
    }
  }, [messages.length, scrollToBottom]);

  const handleSendMessage = async () => {
    const text = inputText.trim();
    if (!text || sending) return;

    setSending(true);
    setInputText('');

    const tempId = `temp-${Date.now()}`;
    const optimisticMsg = {
      id: tempId,
      user_id: userId,
      name: userName,
      email: userEmail,
      phone: userPhone,
      subject: 'Live Support Chat',
      message: text,
      status: 'New',
      admin_reply: null,
      created_at: new Date().toISOString(),
      is_optimistic: true,
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    scrollToBottom(true);

    try {
      const res = await submitSupportQueryApi({
        userId,
        name: userName,
        email: userEmail,
        phone: userPhone,
        subject: 'Live Support Chat',
        message: text,
      });

      if (res?.query) {
        setMessages((prev) => prev.map((m) => (m.id === tempId ? res.query : m)));
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInputText(text);
      const msg = err.message || 'Could not reach Fortaa Support Desk. Please try again.';
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.alert) {
        window.alert(`Support Error: ${msg}`);
      } else {
        Alert.alert('Support Error', msg);
      }
    } finally {
      setSending(false);
      scrollToBottom(true);
    }
  };

  const safeTopPad = getSafeTopPadding(insets, 8);
  const safeInputBottom = isKeyboardVisible
    ? 8
    : getSafeBottomPadding(insets, 10);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={0}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: safeTopPad }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={onBack}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Feather name="arrow-left" size={20} color="#1E1B4B" />
        </TouchableOpacity>

        <LinearGradient
          colors={['#7C3AED', '#4F46E5']}
          style={styles.agentAvatar}
        >
          <Feather name="headphones" size={19} color="#FFFFFF" />
          <View style={styles.onlineDot} />
        </LinearGradient>

        <View style={styles.agentMeta}>
          <View style={styles.titleRow}>
            <Text style={styles.agentTitle} numberOfLines={1}>
              Fortaa Support Desk
            </Text>
            <View style={styles.verifiedBadge}>
              <Feather name="shield" size={10} color="#5321E8" />
              <Text style={styles.verifiedText}>Verified</Text>
            </View>
          </View>
          <Text style={styles.agentSub} numberOfLines={1}>
            Online • 24/7 Live Assistance
          </Text>
        </View>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => {
            setRefreshing(true);
            loadMessages(false);
          }}
          disabled={refreshing || loading}
          activeOpacity={0.7}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color="#5321E8" />
          ) : (
            <Feather name="refresh-cw" size={17} color="#5321E8" />
          )}
        </TouchableOpacity>
      </View>

      {/* Support Chat Stream */}
      <ScrollView
        ref={scrollRef}
        style={styles.chatBody}
        contentContainerStyle={styles.chatContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.dateBadge}>
          <Text style={styles.dateBadgeText}>Today</Text>
        </View>

        {/* Welcome Greeting Bubble */}
        <View style={styles.incomingRow}>
          <LinearGradient colors={['#6D28D9', '#4F46E5']} style={styles.botAvatar}>
            <Feather name="headphones" size={14} color="#FFFFFF" />
          </LinearGradient>
          <View style={styles.incomingBubble}>
            <View style={styles.bubbleHeader}>
              <Text style={styles.senderName}>Fortaa Support Team</Text>
              <View style={styles.deskTag}>
                <Text style={styles.deskTagText}>24/7 Desk</Text>
              </View>
            </View>
            <Text style={styles.incomingText}>
              Hello <Text style={{ fontWeight: '700' }}>{userName}</Text>! 👋 Welcome to Fortaa Live Support Desk.{'\n'}
              Since you are logged in, you can message our support team directly here without filling any forms. How can we help you today?
            </Text>
            <TouchableOpacity
              style={styles.emailChip}
              onPress={() => Linking.openURL('mailto:support@fortaa.com').catch(() => {})}
            >
              <Feather name="mail" size={12} color="#5321E8" />
              <Text style={styles.emailChipText}>support@fortaa.com</Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading && messages.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color="#5321E8" />
            <Text style={styles.loadingText}>Loading support conversation...</Text>
          </View>
        ) : (
          messages.map((item) => (
            <View key={String(item.id)} style={styles.threadBlock}>
              {/* Outgoing User Message */}
              <View style={styles.outgoingRow}>
                <LinearGradient
                  colors={['#7C3AED', '#5321E8']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.outgoingBubble}
                >
                  <Text style={styles.outgoingText}>{item.message}</Text>
                  <View style={styles.outgoingMeta}>
                    <Text style={styles.outgoingTime}>{formatTime(item.created_at)}</Text>
                    <Ionicons
                      name={item.is_optimistic ? 'time-outline' : 'checkmark-done'}
                      size={13}
                      color="rgba(255,255,255,0.85)"
                    />
                  </View>
                </LinearGradient>
              </View>

              {/* Incoming Admin Reply (if available) */}
              {item.admin_reply ? (
                <View style={styles.incomingRow}>
                  <View style={styles.adminShieldAvatar}>
                    <Feather name="shield" size={14} color="#059669" />
                  </View>
                  <View style={[styles.incomingBubble, styles.adminReplyBubble]}>
                    <View style={styles.bubbleHeader}>
                      <Text style={styles.senderName}>Fortaa Support Team</Text>
                      <View style={styles.statusPill}>
                        <Feather name="check-circle" size={10} color="#059669" />
                        <Text style={styles.statusPillText}>{item.status || 'Resolved'}</Text>
                      </View>
                    </View>
                    <Text style={styles.incomingText}>{item.admin_reply}</Text>
                    <Text style={styles.replySub}>Support Response</Text>
                  </View>
                </View>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>

      {/* Quick Prompts */}
      <View style={styles.quickPromptsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickPromptsScroll}
          keyboardShouldPersistTaps="handled"
        >
          {QUICK_PROMPTS.map((prompt, idx) => (
            <TouchableOpacity
              key={idx}
              style={styles.quickChip}
              onPress={() => setInputText(prompt)}
              activeOpacity={0.75}
            >
              <Text style={styles.quickChipText}>{prompt}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Input Bar */}
      <View style={[styles.inputBar, { paddingBottom: safeInputBottom }]}>
        <TextInput
          style={styles.textInput}
          placeholder="Type your message or query..."
          placeholderTextColor="#94A3B8"
          value={inputText}
          onChangeText={setInputText}
          multiline
          maxLength={1000}
          onFocus={() => scrollToBottom(true)}
        />

        <TouchableOpacity
          onPress={handleSendMessage}
          disabled={sending || !inputText.trim()}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={inputText.trim() ? ['#8B17F8', '#5321E8'] : ['#CBD5E1', '#94A3B8']}
            style={styles.sendBtn}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Feather name="send" size={17} color="#FFFFFF" />
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F6F4FB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E8E3F5',
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  agentMeta: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  agentTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  verifiedText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#5321E8',
  },
  agentSub: {
    fontSize: 12,
    color: '#10B981',
    fontWeight: '600',
    marginTop: 1,
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBody: {
    flex: 1,
  },
  chatContent: {
    padding: 14,
    paddingBottom: 18,
    gap: 12,
  },
  dateBadge: {
    alignSelf: 'center',
    backgroundColor: '#EAE4F8',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 4,
  },
  dateBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5B4D8A',
  },
  threadBlock: {
    gap: 10,
  },
  incomingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingRight: 28,
  },
  botAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  adminShieldAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  incomingBubble: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderTopLeftRadius: 4,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E9E4F5',
  },
  adminReplyBubble: {
    borderColor: '#A7F3D0',
    backgroundColor: '#F0FDF9',
  },
  bubbleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
    gap: 8,
  },
  senderName: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1E1B4B',
  },
  deskTag: {
    backgroundColor: '#EDE9FE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  deskTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#5321E8',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#047857',
  },
  incomingText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#334155',
  },
  replySub: {
    fontSize: 10.5,
    color: '#64748B',
    marginTop: 6,
    fontWeight: '500',
  },
  emailChip: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F3EEFD',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  emailChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#5321E8',
  },
  loadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  loadingText: {
    fontSize: 12.5,
    color: '#64748B',
  },
  outgoingRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingLeft: 42,
  },
  outgoingBubble: {
    borderRadius: 16,
    borderTopRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: '100%',
  },
  outgoingText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  outgoingMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    marginTop: 4,
  },
  outgoingTime: {
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.8)',
  },
  quickPromptsWrap: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#ECE8F6',
    paddingVertical: 8,
  },
  quickPromptsScroll: {
    paddingHorizontal: 12,
    gap: 8,
  },
  quickChip: {
    backgroundColor: '#F5F2FC',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4C1D95',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E0F2',
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 10,
  },
  textInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    backgroundColor: '#F8F7FC',
    borderWidth: 1,
    borderColor: '#DFD8F2',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1E1B4B',
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
