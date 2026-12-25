import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  markSupportQueryRead,
  markAllSupportRead,
  deleteSupportQuery,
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

export default function AdminMessagesPage() {
  const [queries, setQueries] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [topSearch, setTopSearch] = useState('');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadQueries = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const res = await fetchSupportQueries();
      if (res?.success && Array.isArray(res.queries)) {
        setQueries(res.queries);
        setSelectedId((prev) => {
          if (prev && res.queries.some((q) => q.id === prev)) return prev;
          return res.queries.length > 0 ? res.queries[0].id : null;
        });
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
          setSelectedId((prev) => {
            if (prev && res.queries.some((q) => q.id === prev)) return prev;
            return res.queries.length > 0 ? res.queries[0].id : null;
          });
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
      setSelectedId((prev) => prev || newQuery.id);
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
    const total = queries.length;
    const unread = queries.filter((q) => !q.is_read).length;
    const inProgress = queries.filter((q) => q.status === 'In Progress').length;
    const resolved = queries.filter((q) => q.status === 'Resolved').length;
    return { total, unread, inProgress, resolved };
  }, [queries]);

  const selectedQuery = useMemo(
    () => queries.find((q) => q.id === selectedId) || null,
    [queries, selectedId]
  );

  const filteredQueries = useMemo(() => {
    const term = (sidebarSearch || topSearch).trim().toLowerCase();
    return queries.filter((q) => {
      const matchesSearch =
        !term ||
        String(q.name || '').toLowerCase().includes(term) ||
        String(q.email || '').toLowerCase().includes(term) ||
        String(q.subject || '').toLowerCase().includes(term) ||
        String(q.message || '').toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'Unread' && !q.is_read) ||
        q.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [queries, sidebarSearch, topSearch, statusFilter]);

  const handleSelectQuery = async (query) => {
    setSelectedId(query.id);
    setMobileDetailOpen(true);
    if (!query.is_read) {
      const res = await markSupportQueryRead(query.id);
      if (res?.success) {
        setQueries((prev) =>
          prev.map((q) => (q.id === query.id ? { ...q, is_read: true } : q))
        );
      }
    }
  };

  const handleMarkAllRead = async () => {
    const res = await markAllSupportRead();
    if (res?.success) {
      setQueries((prev) => prev.map((q) => ({ ...q, is_read: true })));
      toast.success('All messages marked as read');
    } else {
      toast.error('Could not update messages');
    }
  };

  const handleSendReply = async (newStatus = 'Resolved') => {
    if (!selectedQuery) return;
    if (!replyText.trim()) {
      toast.error('Please write a reply message first');
      return;
    }
    setSendingReply(true);
    try {
      const res = await replySupportQuery(selectedQuery.id, replyText.trim(), newStatus);
      if (res?.success) {
        toast.success(`Reply sent (${newStatus})`);
        setQueries((prev) =>
          prev.map((q) =>
            q.id === selectedQuery.id
              ? { ...q, admin_reply: replyText.trim(), status: newStatus, is_read: true }
              : q
          )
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
    if (!selectedQuery) return;
    const res = await replySupportQuery(
      selectedQuery.id,
      selectedQuery.admin_reply || 'Status updated by Admin',
      newStatus
    );
    if (res?.success) {
      toast.success(`Marked as ${newStatus}`);
      setQueries((prev) =>
        prev.map((q) =>
          q.id === selectedQuery.id ? { ...q, status: newStatus, is_read: true } : q
        )
      );
    } else {
      toast.error('Failed to update status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteSupportQuery(deleteTarget.id);
      if (res?.success) {
        toast.success('Support message deleted');
        const nextList = queries.filter((q) => q.id !== deleteTarget.id);
        setQueries(nextList);
        if (selectedId === deleteTarget.id) {
          setSelectedId(nextList[0]?.id || null);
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
                  <span className="amp-unread-badge">{counts.unread} Unread</span>
                )}
              </div>
              <p className="amp-subtitle">
                Manage queries submitted by users from the website and mobile app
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
              <span className="amp-stat-label">Total Inquiries</span>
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
              <span className="amp-stat-label">Unread Messages</span>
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
          {/* Left Pane */}
          <div className="amp-sidebar">
            <div className="amp-filter-box">
              <div className="amp-search-wrap">
                <FiSearch size={15} className="amp-search-icon" />
                <input
                  type="text"
                  className="amp-search-input"
                  placeholder="Search queries or user name..."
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
              {loading && queries.length === 0 ? (
                <div className="amp-empty-state">
                  <p>Loading support messages...</p>
                </div>
              ) : filteredQueries.length === 0 ? (
                <div className="amp-empty-state">
                  <FiAlertCircle size={32} color="#94A3B8" />
                  <p>No messages match the selected filter.</p>
                </div>
              ) : (
                filteredQueries.map((item) => {
                  const isSelected = item.id === selectedId;
                  const isUnread = !item.is_read;
                  const badgeClass = `status-${(item.status || 'New')
                    .toLowerCase()
                    .replace(/\s+/g, '-')}`;

                  return (
                    <div
                      key={item.id}
                      className={`amp-thread-item ${isSelected ? 'is-selected' : ''} ${
                        isUnread ? 'is-unread' : ''
                      }`}
                      onClick={() => handleSelectQuery(item)}
                    >
                      <div className="amp-thread-top">
                        <div className="amp-thread-user">
                          {item.avatar_url ? (
                            <img src={item.avatar_url} alt="" className="amp-avatar" />
                          ) : (
                            <span className="amp-avatar">
                              {item.name ? item.name.charAt(0).toUpperCase() : 'U'}
                            </span>
                          )}
                          <span className="amp-user-name">{item.name || 'User'}</span>
                        </div>
                        <span className={`amp-status-badge ${badgeClass}`}>
                          {item.status || 'New'}
                        </span>
                      </div>

                      <span className="amp-topic-chip">{item.subject || 'General Query'}</span>
                      <p className="amp-thread-snippet">{item.message}</p>

                      <div className="amp-thread-footer">
                        <span className="amp-thread-time">
                          <FiClock size={11} />
                          {new Date(item.created_at).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isUnread && <span className="amp-unread-dot" title="Unread" />}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Pane */}
          <div className="amp-detail-pane">
            {selectedQuery ? (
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

                    {selectedQuery.avatar_url ? (
                      <img src={selectedQuery.avatar_url} alt="" className="amp-detail-avatar" />
                    ) : (
                      <div className="amp-detail-avatar">
                        {selectedQuery.name ? selectedQuery.name.charAt(0).toUpperCase() : 'U'}
                      </div>
                    )}

                    <div>
                      <div className="amp-detail-name-row">
                        <h3 className="amp-detail-name">{selectedQuery.name}</h3>
                        {(selectedQuery.designation || selectedQuery.account_type) && (
                          <span className="amp-user-role-tag">
                            {selectedQuery.designation || selectedQuery.account_type}
                          </span>
                        )}
                      </div>
                      <div className="amp-detail-meta">
                        <a href={`mailto:${selectedQuery.email}`} className="amp-meta-pill">
                          <FiMail size={12} /> {selectedQuery.email}
                        </a>
                        {selectedQuery.phone && (
                          <a href={`tel:${selectedQuery.phone}`} className="amp-meta-pill">
                            <FiPhone size={12} /> {selectedQuery.phone}
                          </a>
                        )}
                        <span className="amp-meta-pill">
                          <FiClock size={12} />{' '}
                          {new Date(selectedQuery.created_at).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="amp-detail-controls">
                    <select
                      className="amp-status-select"
                      value={selectedQuery.status || 'New'}
                      onChange={(e) => handleStatusChange(e.target.value)}
                    >
                      <option value="New">New</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                    <button
                      type="button"
                      className="amp-icon-danger-btn"
                      title="Delete Query"
                      onClick={() => setDeleteTarget(selectedQuery)}
                    >
                      <FiTrash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="amp-messages-area">
                  <div className="amp-topic-banner">
                    Query Topic: <strong>{selectedQuery.subject || 'General Support'}</strong>
                  </div>

                  {/* User Message */}
                  <div className="amp-bubble-row user">
                    <div className="amp-bubble-avatar">
                      {selectedQuery.name ? selectedQuery.name.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div className="amp-bubble user">
                      <div className="amp-bubble-head">
                        <span>{selectedQuery.name}</span>
                        <span className="amp-bubble-time">
                          {new Date(selectedQuery.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="amp-bubble-text">{selectedQuery.message}</p>
                    </div>
                  </div>

                  {/* Admin Reply */}
                  {selectedQuery.admin_reply && (
                    <div className="amp-bubble-row admin">
                      <div className="amp-bubble admin">
                        <div className="amp-bubble-head">
                          <span>Admin Support Desk</span>
                          <span className="amp-bubble-status">
                            <FiCheck size={11} /> {selectedQuery.status}
                          </span>
                        </div>
                        <p className="amp-bubble-text">{selectedQuery.admin_reply}</p>
                      </div>
                      <div className="amp-bubble-avatar admin">
                        <FiShield size={15} />
                      </div>
                    </div>
                  )}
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
                    placeholder={`Write a reply to ${selectedQuery.name}...`}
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
                <h4>No Query Selected</h4>
                <p>Select any user inquiry from the left inbox to inspect details and reply.</p>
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
              <h3>Delete Support Message</h3>
              <button
                type="button"
                className="amp-modal-close"
                onClick={() => setDeleteTarget(null)}
              >
                <FiX size={18} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: '#475569', lineHeight: 1.5 }}>
              Permanently delete the support message from <strong>{deleteTarget.name}</strong>?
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
