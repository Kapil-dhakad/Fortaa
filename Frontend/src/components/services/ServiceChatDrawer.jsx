import React, { useState, useEffect, useRef, useMemo } from 'react';
import toast from 'react-hot-toast';
import {
  FiMessageSquare,
  FiSearch,
  FiSend,
  FiX,
  FiArrowLeft,
  FiBriefcase,
} from 'react-icons/fi';
import {
  fetchServiceConversationsApi,
  startServiceConversationApi,
  fetchServiceChatMessagesApi,
  sendServiceChatMessageApi,
} from '../../services/dashboard.service';
import {
  joinChat,
  joinServiceChatRoom,
  leaveServiceChatRoom,
  emitServiceChatTyping,
  emitServiceChatStopTyping,
  subscribeToServiceChatEvents,
} from '../../services/socket.service';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './ServiceChatDrawer.css';

const QUICK_INQUIRY_PROMPTS = [
  'Hi, I would like to discuss this service package.',
  'What is your pricing and expected timeline?',
  'Can we customize this for my business?',
];

function formatChatTime(dateVal) {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ServiceChatDrawer({
  isOpen = true,
  embedded = false,
  compact = false,
  onClose,
  onBackToServices,
  onBrowseServices,
  isOwnProviderProfile = false,
  currentUserId,
  initialProvider = null,
  initialServiceTitle = null,
  availableProviders = [],
  onUnreadChange,
}) {
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [peerTyping, setPeerTyping] = useState(false);
  const [viewportBox, setViewportBox] = useState(null);

  const messagesEndRef = useRef(null);
  const composerRef = useRef(null);
  const typingTimerRef = useRef(null);
  const activeConvIdRef = useRef(null);
  const onUnreadChangeRef = useRef(onUnreadChange);

  useEffect(() => {
    if (!isOpen || embedded || typeof window === 'undefined' || !window.visualViewport) {
      return undefined;
    }

    const vv = window.visualViewport;
    const syncViewport = () => {
      if (window.innerWidth > 768) {
        setViewportBox(null);
        return;
      }
      setViewportBox({
        height: Math.max(260, Math.round(vv.height)),
        top: Math.max(0, Math.round(vv.offsetTop)),
      });
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, [isOpen, embedded]);

  useEffect(() => {
    activeConvIdRef.current = activeConversation?.id || null;
  }, [activeConversation]);

  useEffect(() => {
    onUnreadChangeRef.current = onUnreadChange;
  }, [onUnreadChange]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const openChatWithProvider = async (prov, srvTitle = null) => {
    if (!prov?.id || !currentUserId) return;
    try {
      const started = await startServiceConversationApi(prov.id, currentUserId, srvTitle);
      if (started.isSelfProvider) {
        toast('This is your own provider profile — showing incoming client inquiries.', { icon: '💬' });
        return;
      }
      if (started.conversation) {
        setConversations((prev) => {
          const exists = prev.some((c) => Number(c.id) === Number(started.conversation.id));
          return exists
            ? prev.map((c) => (Number(c.id) === Number(started.conversation.id) ? started.conversation : c))
            : [started.conversation, ...prev];
        });
        setActiveConversation(started.conversation);
        setMessages(Array.isArray(started.messages) ? started.messages : []);
        scrollToBottom();
      }
    } catch (err) {
      toast.error(err.message || 'Could not start service chat');
    }
  };

  useEffect(() => {
    if (!isOpen || !currentUserId) return undefined;

    joinChat(currentUserId);
    let mounted = true;

    const bootstrap = async () => {
      setLoadingList(true);
      try {
        const listRes = await fetchServiceConversationsApi(currentUserId);
        if (!mounted) return;
        let nextList = listRes.conversations;
        setConversations(nextList);
        onUnreadChangeRef.current?.(listRes.unreadTotal);

        if (initialProvider?.id) {
          const started = await startServiceConversationApi(
            initialProvider.id,
            currentUserId,
            initialServiceTitle
          );
          if (!mounted) return;

          if (started.isSelfProvider) {
            if (nextList.length > 0) {
              setActiveConversation(nextList[0]);
            }
          } else if (started.conversation) {
            const exists = nextList.some((c) => Number(c.id) === Number(started.conversation.id));
            nextList = exists
              ? nextList.map((c) => (Number(c.id) === Number(started.conversation.id) ? started.conversation : c))
              : [started.conversation, ...nextList];
            setConversations(nextList);
            setActiveConversation(started.conversation);
            setMessages(Array.isArray(started.messages) ? started.messages : []);
            scrollToBottom();
          }
        } else if (nextList.length > 0 && !activeConvIdRef.current && window.innerWidth > 768) {
          setActiveConversation(nextList[0]);
        }
      } catch (err) {
        if (mounted) {
          toast.error(err.message || 'Could not load service chats');
        }
      } finally {
        if (mounted) setLoadingList(false);
      }
    };

    bootstrap();
    return () => {
      mounted = false;
    };
  }, [isOpen, currentUserId, initialProvider?.id, initialServiceTitle]);

  useEffect(() => {
    if (!isOpen || !activeConversation?.id || !currentUserId) return undefined;
    const convId = activeConversation.id;
    let mounted = true;

    joinServiceChatRoom(convId);

    const loadThread = async () => {
      setPeerTyping(false);
      setLoadingMsgs(true);
      try {
        const res = await fetchServiceChatMessagesApi(convId, currentUserId);
        if (!mounted) return;
        setMessages(Array.isArray(res.messages) ? res.messages : []);
        setConversations((prev) => {
          const next = prev.map((c) => (Number(c.id) === Number(convId) ? { ...c, unread_count: 0 } : c));
          const unreadSum = next.reduce((acc, item) => acc + (item.unread_count || 0), 0);
          onUnreadChangeRef.current?.(unreadSum);
          return next;
        });
        scrollToBottom();
      } catch (err) {
        if (mounted) toast.error(err.message || 'Failed to load messages');
      } finally {
        if (mounted) setLoadingMsgs(false);
      }
    };

    loadThread();

    return () => {
      mounted = false;
      leaveServiceChatRoom(convId);
    };
  }, [isOpen, activeConversation?.id, currentUserId]);

  useEffect(() => {
    if (!isOpen || !currentUserId) return undefined;

    const unsubscribe = subscribeToServiceChatEvents({
      onMessage: (incoming) => {
        const currentOpenId = activeConvIdRef.current;
        if (Number(incoming.conversation_id) === Number(currentOpenId)) {
          setMessages((prev) => {
            if (prev.some((m) => Number(m.id) === Number(incoming.id))) return prev;
            return [...prev, incoming];
          });
          setPeerTyping(false);
          scrollToBottom();
        }
        setConversations((prev) => {
          const updated = prev.map((c) => {
            if (Number(c.id) !== Number(incoming.conversation_id)) return c;
            const isFromOther = Number(incoming.sender_user_id) !== Number(currentUserId);
            const isViewingNow = Number(c.id) === Number(currentOpenId);
            return {
              ...c,
              last_message: incoming.text,
              last_message_at: incoming.created_at,
              unread_count: isFromOther && !isViewingNow ? (c.unread_count || 0) + 1 : c.unread_count,
            };
          });
          const unreadSum = updated.reduce((acc, item) => acc + (item.unread_count || 0), 0);
          onUnreadChangeRef.current?.(unreadSum);
          return updated;
        });
      },
      onNotification: () => {
        fetchServiceConversationsApi(currentUserId)
          .then((res) => {
            setConversations(res.conversations);
            onUnreadChangeRef.current?.(res.unreadTotal);
          })
          .catch(() => {});
      },
      onTyping: ({ conversationId, userId }) => {
        if (
          Number(conversationId) === Number(activeConvIdRef.current) &&
          Number(userId) !== Number(currentUserId)
        ) {
          setPeerTyping(true);
        }
      },
      onStopTyping: ({ conversationId }) => {
        if (Number(conversationId) === Number(activeConvIdRef.current)) {
          setPeerTyping(false);
        }
      },
      onRead: ({ conversationId, readerId }) => {
        if (
          Number(conversationId) === Number(activeConvIdRef.current) &&
          Number(readerId) !== Number(currentUserId)
        ) {
          setMessages((prev) => prev.map((m) => ({ ...m, is_read: true })));
        }
      },
    });

    return unsubscribe;
  }, [isOpen, currentUserId]);

  const filteredConversations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      `${c.peer_name || ''} ${c.peer_subtitle || ''} ${c.last_message || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [conversations, searchTerm]);

  const startableProviders = useMemo(() => {
    const existingProviderIds = new Set(conversations.map((c) => Number(c.provider_id)));
    const q = searchTerm.trim().toLowerCase();
    return (availableProviders || [])
      .filter((p) => {
        if (!p?.id || existingProviderIds.has(Number(p.id))) return false;
        if (p.user_id && currentUserId && Number(p.user_id) === Number(currentUserId)) return false;
        if (!q) return true;
        return `${p.name || ''} ${p.specialization || ''} ${p.category || ''}`
          .toLowerCase()
          .includes(q);
      })
      .slice(0, 10);
  }, [availableProviders, conversations, currentUserId, searchTerm]);

  const handleInputChange = (val) => {
    setText(val);
    if (!activeConversation?.id || !currentUserId) return;
    emitServiceChatTyping(activeConversation.id, currentUserId);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      emitServiceChatStopTyping(activeConversation.id, currentUserId);
    }, 1500);
  };

  const handleSend = async (overrideText = null) => {
    const bodyText = String(overrideText ?? text).trim();
    if (!bodyText || !activeConversation?.id || sending) return;
    setSending(true);
    try {
      const saved = await sendServiceChatMessageApi(activeConversation.id, currentUserId, bodyText);
      if (overrideText === null) setText('');
      emitServiceChatStopTyping(activeConversation.id, currentUserId);
      setMessages((prev) => {
        if (prev.some((m) => Number(m.id) === Number(saved.id))) return prev;
        return [...prev, saved];
      });
      setConversations((prev) =>
        prev.map((c) =>
          Number(c.id) === Number(activeConversation.id)
            ? { ...c, last_message: saved.text, last_message_at: saved.created_at }
            : c
        )
      );
      scrollToBottom();
    } catch (err) {
      toast.error(err.message || 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  const shellContent = (
    <div
      className={`srv-chat-shell ${embedded ? 'embedded' : ''} ${compact ? 'compact' : ''} ${
        activeConversation ? 'has-active' : ''
      }`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="srv-chat-topbar">
        <div className="srv-chat-topbar-left">
          {onBackToServices ? (
            <button
              type="button"
              className="srv-chat-back-page-btn"
              onClick={onBackToServices}
            >
              <FiArrowLeft size={14} />
              <span>Back to Services</span>
            </button>
          ) : (
            <FiMessageSquare size={18} />
          )}
          <div className="srv-chat-title-wrap">
            <h3>Service Chats</h3>
            <span className="srv-chat-scope-pill">Services Section Inbox</span>
          </div>
        </div>
        {!embedded && onClose && (
          <button
            type="button"
            className="srv-chat-close-btn"
            onClick={onClose}
            aria-label="Close Service Chats"
          >
            <FiX size={17} />
          </button>
        )}
      </div>

      <div className="srv-chat-body">
        {/* LEFT CONVERSATIONS PANE */}
        <aside className="srv-chat-sidebar">
          <div className="srv-chat-search-box">
            <div className="srv-chat-search-inner">
              <FiSearch size={14} color="#8892AC" />
              <input
                type="text"
                placeholder="Search service chats..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="srv-chat-conv-list">
            {loadingList ? (
              <div className="srv-chat-empty-state">
                <p>Loading service chats...</p>
              </div>
            ) : (
              <>
                {filteredConversations.length > 0 && (
                  <>
                    <div className="srv-chat-sidebar-section-lbl">Recent Service Chats</div>
                    {filteredConversations.map((conv) => {
                      const isActive = Number(activeConversation?.id) === Number(conv.id);
                      return (
                        <button
                          key={conv.id}
                          type="button"
                          className={`srv-chat-conv-item ${isActive ? 'active' : ''}`}
                          onClick={() => setActiveConversation(conv)}
                        >
                          <img
                            src={conv.peer_avatar || userAvatarImg}
                            alt={conv.peer_name}
                            className="srv-chat-conv-avatar"
                          />
                          <div className="srv-chat-conv-meta">
                            <div className="srv-chat-conv-top">
                              <span className="srv-chat-conv-name">{conv.peer_name}</span>
                              <span className="srv-chat-conv-time">
                                {formatChatTime(conv.last_message_at)}
                              </span>
                            </div>
                            <div className="srv-chat-conv-sub">
                              {conv.role === 'provider' ? 'Client Inquiry • ' : ''}
                              {conv.peer_subtitle}
                            </div>
                            <div className="srv-chat-conv-bottom">
                              <span className="srv-chat-conv-preview">
                                {conv.last_message || 'Start conversation...'}
                              </span>
                              {conv.unread_count > 0 && (
                                <span className="srv-chat-unread-pill">{conv.unread_count}</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </>
                )}

                {startableProviders.length > 0 && (
                  <>
                    <div className="srv-chat-sidebar-section-lbl">Message a Service Provider</div>
                    {startableProviders.map((prov) => (
                      <button
                        key={`prov-${prov.id}`}
                        type="button"
                        className="srv-chat-conv-item"
                        onClick={() => openChatWithProvider(prov)}
                      >
                        <img
                          src={prov.avatar_url || userAvatarImg}
                          alt={prov.name}
                          className="srv-chat-conv-avatar"
                        />
                        <div className="srv-chat-conv-meta">
                          <div className="srv-chat-conv-top">
                            <span className="srv-chat-conv-name">{prov.name}</span>
                          </div>
                          <div className="srv-chat-conv-sub">{prov.specialization}</div>
                          <div className="srv-chat-conv-bottom">
                            <span className="srv-chat-conv-preview">Tap to start service chat</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </>
                )}

                {filteredConversations.length === 0 && startableProviders.length === 0 && (
                  <div className="srv-chat-empty-state">
                    <FiBriefcase size={28} color="#94A3B8" />
                    <h4>
                      {isOwnProviderProfile ? 'No Client Inquiries Yet' : 'No Service Chats Yet'}
                    </h4>
                    <p>
                      {isOwnProviderProfile
                        ? 'This is your Service Provider inbox. When clients click Message on your profile, their inquiries will appear here so you can reply.'
                        : 'Client service inquiries and messages with providers appear here.'}
                    </p>
                    {onBrowseServices && (
                      <button
                        type="button"
                        className="srv-chat-quick-chip"
                        style={{ marginTop: 8 }}
                        onClick={onBrowseServices}
                      >
                        Browse All Service Providers →
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </aside>

        {/* RIGHT THREAD PANE */}
        <section className="srv-chat-thread">
          {!activeConversation ? (
            <div className="srv-chat-empty-state">
              <FiMessageSquare size={36} color="#6220FE" />
              <h4>Service Marketplace Chat</h4>
              <p>
                Select a conversation or pick a Service Provider on the left to discuss packages, pricing, and timelines.
              </p>
            </div>
          ) : (
            <>
              <div className="srv-chat-thread-head">
                <div className="srv-chat-thread-peer">
                  <button
                    type="button"
                    className="srv-chat-mob-back"
                    onClick={() => setActiveConversation(null)}
                    aria-label="Back to conversations"
                  >
                    <FiArrowLeft size={16} />
                  </button>
                  <img
                    src={activeConversation.peer_avatar || userAvatarImg}
                    alt={activeConversation.peer_name}
                    className="srv-chat-thread-avatar"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div className="srv-chat-thread-name">{activeConversation.peer_name}</div>
                    <div className="srv-chat-thread-sub">
                      {peerTyping
                        ? 'Typing...'
                        : activeConversation.service_title || activeConversation.peer_subtitle}
                    </div>
                  </div>
                </div>
              </div>

              <div className="srv-chat-messages-scroll">
                {loadingMsgs ? (
                  <div className="srv-chat-empty-state">
                    <p>Loading messages...</p>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="srv-chat-empty-state">
                    <FiMessageSquare size={28} color="#8B5CF6" />
                    <h4>Start Your Service Inquiry</h4>
                    <p>
                      Ask {activeConversation.peer_name} about scope, delivery timeline, or custom packages.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = Number(msg.sender_user_id) === Number(currentUserId);
                    return (
                      <div
                        key={msg.id}
                        className={`srv-chat-msg-row ${isMine ? 'mine' : 'theirs'}`}
                      >
                        <div className="srv-chat-bubble">{msg.text}</div>
                        <span className="srv-chat-msg-time">
                          {formatChatTime(msg.created_at)}
                          {isMine ? (msg.is_read ? ' • Read' : ' • Sent') : ''}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {messages.length === 0 && (
                <div className="srv-chat-quick-prompts">
                  {QUICK_INQUIRY_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="srv-chat-quick-chip"
                      onClick={() => handleSend(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <form
                ref={composerRef}
                className="srv-chat-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
              >
                <input
                  type="text"
                  placeholder={`Message ${activeConversation.peer_name}...`}
                  value={text}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onFocus={() => {
                    scrollToBottom();
                    setTimeout(() => {
                      composerRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
                      scrollToBottom();
                    }, 180);
                  }}
                />
                <button
                  type="submit"
                  className="srv-chat-send-btn"
                  disabled={sending || !text.trim()}
                >
                  <FiSend size={14} />
                  <span>{sending ? 'Sending...' : 'Send'}</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );

  if (embedded) return shellContent;

  const activeViewportBox = isOpen && !embedded ? viewportBox : null;

  return (
    <div
      className="srv-chat-backdrop"
      style={
        activeViewportBox
          ? { top: `${activeViewportBox.top}px`, height: `${activeViewportBox.height}px`, bottom: 'auto' }
          : undefined
      }
      onClick={onClose}
    >
      {shellContent}
    </div>
  );
}
