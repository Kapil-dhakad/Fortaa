import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  FiMessageSquare,
  FiInbox,
  FiClock,
  FiCheckCircle,
  FiSearch,
  FiRefreshCw,
  FiSend,
  FiCornerDownRight,
  FiMail,
  FiPhone,
  FiTrash2,
  FiArrowLeft,
  FiCheck,
  FiShield,
  FiAlertCircle,
  FiX,
} from 'react-icons/fi';
import AdminShell from '../../components/admin/AdminShell';
import {
  fetchSupportQueries,
  replySupportQuery,
  markSupportBatchRead,
  markAllSupportRead,
  deleteSupportThread,
} from '../../services/support.service';
import { getSocket } from '../../services/socket.service';
import './AdminMessagesPage.css';

const QUICK_REPLIES = [
  {
    label: 'Looking into this',
    text: 'Thank you for reaching out! Our team is looking into this and will update you shortly.',
  },
  {
    label: 'Request processed',
    text: 'Your request has been processed successfully. Please refresh your dashboard to see the update.',
  },
  {
    label: 'Need more details',
    text: 'Could you please share a few more details or a screenshot of the issue so we can assist faster?',
  },
  {
    label: 'Issue resolved',
    text: 'This issue has been resolved. Let us know if you need any further help!',
  },
];

/**
 * Group individual support_queries rows into one unified chat thread per user.
 */
function buildUserThreads(rawQueries) {
  const emailToKey = new Map();
  const threadMap = new Map();

  const sortedAsc = [...rawQueries].sort((a, b) => {
    const tDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    return tDiff !== 0 ? tDiff : (a.id || 0) - (b.id || 0);
  });

  for (const q of sortedAsc) {
    const cleanEmail =
      q.email && !String(q.email).endsWith('@fortaa.user')
        ? String(q.email).trim().toLowerCase()
        : '';
    const uidKey = q.user_id ? `uid:${q.user_id}` : '';
    const phoneKey = q.phone ? `phone:${String(q.phone).trim()}` : '';

    const key =
      (uidKey && threadMap.has(uidKey) && uidKey) ||
      (cleanEmail && emailToKey.get(cleanEmail)) ||
      uidKey ||
      (cleanEmail ? `email:${cleanEmail}` : '') ||
      phoneKey ||
      `row:${q.id}`;

    if (cleanEmail && !emailToKey.has(cleanEmail)) {
      emailToKey.set(cleanEmail, key);
    }

    if (!threadMap.has(key)) {
      threadMap.set(key, {
        key,
        name: q.name || 'User',
        email: q.email || '',
        phone: q.phone || '',
        avatar_url: q.avatar_url || null,
        designation: q.designation || '',
        account_type: q.account_type || '',
        messages: [],
        unreadCount: 0,
      });
    }

    const thread = threadMap.get(key);
    thread.messages.push(q);
    if (!q.is_read) thread.unreadCount += 1;

    if (q.name) thread.name = q.name;
    if (q.email && !String(q.email).endsWith('@fortaa.user')) thread.email = q.email;
    if (q.phone) thread.phone = q.phone;
    if (q.avatar_url) thread.avatar_url = q.avatar_url;
    if (q.designation) thread.designation = q.designation;
    if (q.account_type) thread.account_type = q.account_type;
  }

  return Array.from(threadMap.values())
    .map((t) => {
      const latest = t.messages[t.messages.length - 1];
      return {
        ...t,
        latest,
        status: latest?.status || 'New',
        is_read: t.unreadCount === 0,
        subject: latest?.subject || 'General Support',
        lastActivityAt: latest?.created_at,
      };
    })
    .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());
}

export default function AdminMessagesPage() {
  const [queries, setQueries] = useState([]);
  const [selectedKey, setSelectedKey] = useState(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [topSearch, setTopSearch] = useState('');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const messagesEndRef = useRef(null);

  const threads = useMemo(() => buildUserThreads(queries), [queries]);

  const loadQueries = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetchSupportQueries();
      if (res?.success && Array.isArray(res.queries)) {
        setQueries(res.queries);
      }
    } catch {
      toast.error('Failed to load support messages');
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchSupportQueries()
      .then((res) => {
        if (!active) return;
        if (res?.success && Array.isArray(res.queries)) {
          setQueries(res.queries);
          const grouped = buildUserThreads(res.queries);
          if (grouped.length > 0) {
            setSelectedKey((prev) => (prev && grouped.some((t) => t.key === prev) ? prev : grouped[0].key));
          }
        }
      })
      .catch(() => {
        if (active) toast.error('Failed to load support messages');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedThread = useMemo(
    () => threads.find((t) => t.key === selectedKey) || threads[0] || null,
    [threads, selectedKey]
  );

  // Real-time Socket.IO updates for incoming user queries
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const handleNewQuery = (newQuery) => {
      if (!newQuery?.id) {
        loadQueries(true);
        return;
      }
      setQueries((prev) => {
        if (prev.some((q) => q.id === newQuery.id)) return prev;
        return [newQuery, ...prev];
      });
    };

    const handleReply = (updated) => {
      if (!updated?.id) {
        loadQueries(true);
        return;
      }
      setQueries((prev) =>
        prev.map((q) => (q.id === updated.id ? { ...q, ...updated } : q))
      );
    };

    socket.on('new_support_query', handleNewQuery);
    socket.on('support_reply', handleReply);

    return () => {
      socket.off('new_support_query', handleNewQuery);
      socket.off('support_reply', handleReply);
    };
  }, [loadQueries]);

  const counts = useMemo(() => {
    const total = threads.length;
    const unread = threads.filter((t) => t.unreadCount > 0).length;
    const inProgress = threads.filter((t) => t.status === 'In Progress').length;
    const resolved = threads.filter((t) => t.status === 'Resolved').length;
    return { total, unread, inProgress, resolved };
  }, [threads]);

  // Scroll to newest message when opening or receiving messages in active thread
  useEffect(() => {
    if (selectedThread?.messages?.length) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedThread?.key, selectedThread?.messages?.length]);

  const filteredThreads = useMemo(() => {
    const term = (sidebarSearch || topSearch).trim().toLowerCase();
    return threads.filter((t) => {
      const matchesSearch =
        !term ||
        String(t.name || '').toLowerCase().includes(term) ||
        String(t.email || '').toLowerCase().includes(term) ||
        t.messages.some(
          (m) =>
            String(m.subject || '').toLowerCase().includes(term) ||
            String(m.message || '').toLowerCase().includes(term)
        );

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'Unread' && t.unreadCount > 0) ||
        t.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [threads, sidebarSearch, topSearch, statusFilter]);

  const handleSelectThread = async (thread) => {
    setSelectedKey(thread.key);
    setMobileDetailOpen(true);

    const unreadIds = thread.messages.filter((m) => !m.is_read).map((m) => m.id);
    if (unreadIds.length > 0) {
      const res = await markSupportBatchRead(unreadIds);
      if (res?.success) {
        const unreadSet = new Set(unreadIds);
        setQueries((prev) =>
          prev.map((q) => (unreadSet.has(q.id) ? { ...q, is_read: true } : q))
        );
      }
    }
  };

  const handleMarkAllRead = async () => {
    const res = await markAllSupportRead();
    if (res?.success) {
      setQueries((prev) => prev.map((q) => ({ ...q, is_read: true })));
      toast.success('All conversations marked as read');
    } else {
      toast.error('Could not update messages');
    }
  };

  const handleSendReply = async (newStatus = 'Resolved') => {
    if (!selectedThread?.latest) return;
    if (!replyText.trim()) {
      toast.error('Please write a reply message first');
      return;
    }

    const targetId = selectedThread.latest.id;
    const unreadIds = selectedThread.messages.filter((m) => !m.is_read && m.id !== targetId).map((m) => m.id);
    setSendingReply(true);
    try {
      const res = await replySupportQuery(targetId, replyText.trim(), newStatus);
      if (res?.success) {
        if (unreadIds.length > 0) {
          await markSupportBatchRead(unreadIds);
        }
        toast.success(`Reply sent (${newStatus})`);
        const unreadSet = new Set(unreadIds);
        setQueries((prev) =>
          prev.map((q) => {
            if (q.id === targetId) {
              return { ...q, admin_reply: replyText.trim(), status: newStatus, is_read: true };
            }
            if (unreadSet.has(q.id)) {
              return { ...q, is_read: true };
            }
            return q;
          })
        );
        setReplyText('');
      } else {
        toast.error(res?.message || 'Failed to send reply');
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    if (!selectedThread?.latest) return;
    const targetId = selectedThread.latest.id;
    const res = await replySupportQuery(targetId, null, newStatus);
    if (res?.success) {
      toast.success(`Marked as ${newStatus}`);
      setQueries((prev) =>
        prev.map((q) => (q.id === targetId ? { ...q, status: newStatus, is_read: true } : q))
      );
    } else {
      toast.error('Failed to update status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const ids = deleteTarget.messages.map((m) => m.id);
    setDeleting(true);
    try {
      const res = await deleteSupportThread(ids);
      if (res?.success) {
        toast.success('Conversation deleted');
        const idSet = new Set(ids);
        setQueries((prev) => prev.filter((q) => !idSet.has(q.id)));
        if (selectedKey === deleteTarget.key) {
          setSelectedKey(null);
          setMobileDetailOpen(false);
        }
        setDeleteTarget(null);
      } else {
        toast.error(res?.message || 'Delete failed');
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminShell
      searchQuery={topSearch}
      onSearchChange={setTopSearch}
      searchPlaceholder="Search support messages, users, topics..."
    >
      <div className="amp-wrap">
        {/* Page Header */}
        <div className="amp-header-row">
          <div className="amp-header-left">
            <div className="amp-header-icon">
              <FiMessageSquare size={22} />
            </div>
            <div>
              <div className="amp-title-row">
                <h1 className="amp-title">Support &amp; Messages Desk</h1>
                {counts.unread > 0 && (
                  <span className="amp-unread-badge">{counts.unread} Unread Chats</span>
                )}
              </div>
              <p className="amp-subtitle">
                Manage unified user support conversations in real time
              </p>
            </div>
          </div>

          <div className="amp-header-actions">
            {counts.unread > 0 && (
              <button type="button" className="amp-btn-outline" onClick={handleMarkAllRead}>
                <FiCheck size={14} />
                <span>Mark All Read</span>
              </button>
            )}
            <button
              type="button"
              className="amp-btn-outline"
              onClick={() => loadQueries()}
              disabled={loading}
            >
              <FiRefreshCw size={14} className={loading ? 'spinning' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Filter Cards */}
        <div className="amp-stats-row">
          <button
            type="button"
            className={`amp-stat-card ${statusFilter === 'ALL' ? 'is-active' : ''}`}
            style={{ background: '#F3EEFC' }}
            onClick={() => setStatusFilter('ALL')}
          >
            <div className="amp-stat-icon" style={{ background: '#8637EF' }}>
              <FiInbox size={18} />
            </div>
            <div className="amp-stat-meta">
              <span className="amp-stat-label">Total Conversations</span>
              <span className="amp-stat-val">{counts.total}</span>
            </div>
          </button>

          <button
            type="button"
            className={`amp-stat-card ${statusFilter === 'Unread' ? 'is-active' : ''}`}
            style={{ background: '#FCEEF1' }}
            onClick={() => setStatusFilter('Unread')}
          >
            <div className="amp-stat-icon" style={{ background: '#EF4444' }}>
              <FiMessageSquare size={18} />
            </div>
            <div className="amp-stat-meta">
              <span className="amp-stat-label">Unread Chats</span>
              <span className="amp-stat-val">{counts.unread}</span>
            </div>
          </button>

          <button
            type="button"
            className={`amp-stat-card ${statusFilter === 'In Progress' ? 'is-active' : ''}`}
            style={{ background: '#FEF5E6' }}
            onClick={() => setStatusFilter('In Progress')}
          >
            <div className="amp-stat-icon" style={{ background: '#F59E0B' }}>
              <FiClock size={18} />
            </div>
            <div className="amp-stat-meta">
              <span className="amp-stat-label">In Progress</span>
              <span className="amp-stat-val">{counts.inProgress}</span>
            </div>
          </button>

          <button
            type="button"
            className={`amp-stat-card ${statusFilter === 'Resolved' ? 'is-active' : ''}`}
            style={{ background: '#EAFBF4' }}
            onClick={() => setStatusFilter('Resolved')}
          >
            <div className="amp-stat-icon" style={{ background: '#03B476' }}>
              <FiCheckCircle size={18} />
            </div>
            <div className="amp-stat-meta">
              <span className="amp-stat-label">Resolved</span>
              <span className="amp-stat-val">{counts.resolved}</span>
            </div>
          </button>
        </div>

        {/* Full Split Messenger Workspace */}
        <div className={`amp-workspace ${mobileDetailOpen ? 'has-mobile-detail' : ''}`}>
          {/* Left Pane: One row per User */}
          <div className="amp-sidebar">
            <div className="amp-filter-box">
              <div className="amp-search-wrap">
                <FiSearch size={15} className="amp-search-icon" />
                <input
                  type="text"
                  className="amp-search-input"
                  placeholder="Search user, topic, message..."
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                />
              </div>

              <div className="amp-pill-tabs">
                {['ALL', 'Unread', 'New', 'In Progress', 'Resolved'].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    className={`amp-pill-tab ${statusFilter === tab ? 'active' : ''}`}
                    onClick={() => setStatusFilter(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="amp-thread-list">
              {loading && threads.length === 0 ? (
                <div className="amp-empty-state">
                  <p>Loading conversations...</p>
                </div>
              ) : filteredThreads.length === 0 ? (
                <div className="amp-empty-state">
                  <FiAlertCircle size={32} color="#94A3B8" />
                  <p>No conversations match the selected filter.</p>
                </div>
              ) : (
                filteredThreads.map((thread) => {
                  const isSelected = thread.key === selectedThread?.key;
                  const isUnread = thread.unreadCount > 0;
                  const badgeClass = `status-${(thread.status || 'New')
                    .toLowerCase()
                    .replace(/\s+/g, '-')}`;

                  return (
                    <div
                      key={thread.key}
                      className={`amp-thread-item ${isSelected ? 'is-selected' : ''} ${
                        isUnread ? 'is-unread' : ''
                      }`}
                      onClick={() => handleSelectThread(thread)}
                    >
                      <div className="amp-thread-top">
                        <div className="amp-thread-user">
                          {thread.avatar_url ? (
                            <img src={thread.avatar_url} alt="" className="amp-avatar" />
                          ) : (
                            <span className="amp-avatar">
                              {thread.name ? thread.name.charAt(0).toUpperCase() : 'U'}
                            </span>
                          )}
                          <span className="amp-user-name">{thread.name || 'User'}</span>
                        </div>
                        <span className={`amp-status-badge ${badgeClass}`}>
                          {thread.status || 'New'}
                        </span>
                      </div>

                      <span className="amp-topic-chip">{thread.subject}</span>
                      <p className="amp-thread-snippet">{thread.latest?.message}</p>

                      <div className="amp-thread-footer">
                        <span className="amp-thread-time">
                          <FiClock size={11} />
                          {new Date(thread.lastActivityAt).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="amp-thread-badges">
                          {thread.messages.length > 1 && (
                            <span className="amp-msg-count-pill">{thread.messages.length} msgs</span>
                          )}
                          {isUnread && (
                            <span className="amp-unread-count-pill" title="Unread messages">
                              {thread.unreadCount}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Pane: Unified Conversation History for Selected User */}
          <div className="amp-detail-pane">
            {selectedThread ? (
              <>
                <div className="amp-detail-header">
                  <div className="amp-detail-user">
                    <button
                      type="button"
                      className="amp-back-btn"
                      onClick={() => setMobileDetailOpen(false)}
                    >
                      <FiArrowLeft size={14} /> Back
                    </button>

                    {selectedThread.avatar_url ? (
                      <img src={selectedThread.avatar_url} alt="" className="amp-detail-avatar" />
                    ) : (
                      <div className="amp-detail-avatar">
                        {selectedThread.name ? selectedThread.name.charAt(0).toUpperCase() : 'U'}
                      </div>
                    )}

                    <div>
                      <div className="amp-detail-name-row">
                        <h3 className="amp-detail-name">{selectedThread.name}</h3>
                        {(selectedThread.designation || selectedThread.account_type) && (
                          <span className="amp-user-role-tag">
                            {selectedThread.designation || selectedThread.account_type}
                          </span>
                        )}
                        <span className="amp-msg-count-pill">
                          {selectedThread.messages.length}{' '}
                          {selectedThread.messages.length === 1 ? 'message' : 'messages'}
                        </span>
                      </div>
                      <div className="amp-detail-meta">
                        {selectedThread.email && !String(selectedThread.email).endsWith('@fortaa.user') && (
                          <a href={`mailto:${selectedThread.email}`} className="amp-meta-pill">
                            <FiMail size={12} /> {selectedThread.email}
                          </a>
                        )}
                        {selectedThread.phone && (
                          <a href={`tel:${selectedThread.phone}`} className="amp-meta-pill">
                            <FiPhone size={12} /> {selectedThread.phone}
                          </a>
                        )}
                        <span className="amp-meta-pill">
                          <FiClock size={12} />{' '}
                          Last: {new Date(selectedThread.lastActivityAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="amp-detail-controls">
                    <select
                      className="amp-status-select"
                      value={selectedThread.status || 'New'}
                      onChange={(e) => handleStatusChange(e.target.value)}
                    >
                      <option value="New">New</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                    <button
                      type="button"
                      className="amp-icon-danger-btn"
                      title="Delete Conversation"
                      onClick={() => setDeleteTarget(selectedThread)}
                    >
                      <FiTrash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="amp-messages-area">
                  {selectedThread.messages.map((msg, idx) => {
                    const prevMsg = idx > 0 ? selectedThread.messages[idx - 1] : null;
                    const topicChanged = !prevMsg || prevMsg.subject !== msg.subject;

                    return (
                      <React.Fragment key={msg.id}>
                        {topicChanged && (
                          <div className="amp-topic-banner">
                            Query Topic: <strong>{msg.subject || 'General Support'}</strong>
                          </div>
                        )}

                        {/* User Bubble */}
                        <div className="amp-bubble-row user">
                          <div className="amp-bubble-avatar">
                            {selectedThread.name ? selectedThread.name.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div className="amp-bubble user">
                            <div className="amp-bubble-head">
                              <span>{selectedThread.name}</span>
                              <span className="amp-bubble-time">
                                {new Date(msg.created_at).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="amp-bubble-text">{msg.message}</p>
                          </div>
                        </div>

                        {/* Admin Reply Bubble for this message */}
                        {msg.admin_reply && (
                          <div className="amp-bubble-row admin">
                            <div className="amp-bubble admin">
                              <div className="amp-bubble-head">
                                <span>Admin Support Desk</span>
                                <span className="amp-bubble-status">
                                  <FiCheck size={11} /> {msg.status}
                                </span>
                              </div>
                              <p className="amp-bubble-text">{msg.admin_reply}</p>
                            </div>
                            <div className="amp-bubble-avatar admin">
                              <FiShield size={15} />
                            </div>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Wrapping Quick Replies */}
                <div className="amp-quick-replies">
                  <span className="amp-qr-label">Quick Responses</span>
                  <div className="amp-qr-chips">
                    {QUICK_REPLIES.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        className="amp-qr-chip"
                        onClick={() => setReplyText(preset.text)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reply Composer */}
                <div className="amp-reply-box">
                  <textarea
                    className="amp-textarea"
                    placeholder={`Write a reply to ${selectedThread.name}...`}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && replyText.trim()) {
                        handleSendReply('Resolved');
                      }
                    }}
                  />
                  <div className="amp-reply-actions">
                    <span className="amp-reply-hint">Press Ctrl + Enter to send &amp; resolve</span>
                    <div className="amp-reply-btns">
                      <button
                        type="button"
                        className="amp-btn-outline"
                        onClick={() => handleSendReply('In Progress')}
                        disabled={sendingReply || !replyText.trim()}
                      >
                        <FiCornerDownRight size={14} />
                        <span>Send as In Progress</span>
                      </button>
                      <button
                        type="button"
                        className="amp-btn-primary"
                        onClick={() => handleSendReply('Resolved')}
                        disabled={sendingReply || !replyText.trim()}
                      >
                        <FiSend size={14} />
                        <span>{sendingReply ? 'Sending...' : 'Send Reply & Resolve'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="amp-empty-state">
                <FiMessageSquare size={44} color="#CBD5E1" />
                <h4>No Conversation Selected</h4>
                <p>Select any user from the left inbox to view their full chat history and reply.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="amp-modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="amp-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="amp-modal-head">
              <h3>Delete Conversation</h3>
              <button
                type="button"
                className="amp-modal-close"
                onClick={() => setDeleteTarget(null)}
              >
                <FiX size={18} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>
              Permanently delete all {deleteTarget.messages.length}{' '}
              {deleteTarget.messages.length === 1 ? 'message' : 'messages'} with{' '}
              <strong>{deleteTarget.name}</strong>?
            </p>
            <div className="amp-modal-footer">
              <button
                type="button"
                className="amp-btn-outline"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="amp-btn-primary"
                style={{ background: '#DC2626', boxShadow: 'none' }}
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
