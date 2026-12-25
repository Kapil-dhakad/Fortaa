import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FiUsers,
  FiAward,
  FiCheckCircle,
  FiClock,
  FiSearch,
  FiDownload,
  FiPlus,
  FiMapPin,
  FiEye,
  FiEdit2,
  FiStar,
  FiChevronLeft,
  FiChevronRight,
  FiX,
  FiBell,
  FiArrowRight,
  FiShield,
} from 'react-icons/fi';
import { FaCrown, FaGem, FaMedal, FaTrophy } from 'react-icons/fa6';
import toast from 'react-hot-toast';
import AdminShell from '../../components/admin/AdminShell';
import {
  fetchAdminLeaders,
  createAdminLeader,
  updateAdminLeader,
} from '../../services/admin.service';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './AdminLeaderManagement.css';

const LEVEL_BADGES = {
  Diamond: { bg: '#EFF6FF', color: '#2563EB', icon: <FaGem size={11} /> },
  Platinum: { bg: '#F3E8FF', color: '#7E22CE', icon: <FaCrown size={11} /> },
  Gold: { bg: '#FEF3C7', color: '#D97706', icon: <FaTrophy size={11} /> },
  Silver: { bg: '#F1F5F9', color: '#475569', icon: <FaMedal size={11} /> },
  Bronze: { bg: '#FFEDD5', color: '#C2410C', icon: <FiAward size={11} /> },
};

function getRankStyle(level) {
  return LEVEL_BADGES[level] || { bg: '#F3E8FF', color: '#6326AE', icon: <FiStar size={11} /> };
}

export default function AdminLeaderManagement() {
  const [leaders, setLeaders] = useState([]);
  const [stats, setStats] = useState({ totalLeaders: 0, topLeaders: 0, verifiedCount: 0, pendingApproval: 0 });
  const [levelCounts, setLevelCounts] = useState({ all: 0, top: 0, Diamond: 0, Platinum: 0, Gold: 0, Silver: 0, Bronze: 0 });
  const [pendingRequests, setPendingRequests] = useState([]);
  const [featuredSlots, setFeaturedSlots] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [levelTab, setLevelTab] = useState('all');
  const [locationFilter, setLocationFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState('followers');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editLeader, setEditLeader] = useState(null);
  const [viewLeader, setViewLeader] = useState(null);
  const [saving, setSaving] = useState(false);

  const [newForm, setNewForm] = useState({
    name: '',
    email: '',
    phone: '',
    leaderRank: 'Gold',
    designation: 'Gold Leader',
    location: 'India',
    companyBrand: '',
    bio: '',
    isVerified: true,
    isFeatured: false,
  });

  const loadLeaders = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminLeaders();
    if (res?.success) {
      setLeaders(res.leaders || []);
      setStats(res.stats || { totalLeaders: 0, topLeaders: 0, verifiedCount: 0, pendingApproval: 0 });
      setLevelCounts(res.levelCounts || {});
      setPendingRequests(res.pendingRequests || []);
      setFeaturedSlots(res.featuredSlots || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAdminLeaders().then((res) => {
      if (!active) return;
      if (res?.success) {
        setLeaders(res.leaders || []);
        setStats(res.stats || { totalLeaders: 0, topLeaders: 0, verifiedCount: 0, pendingApproval: 0 });
        setLevelCounts(res.levelCounts || {});
        setPendingRequests(res.pendingRequests || []);
        setFeaturedSlots(res.featuredSlots || []);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const locationOptions = useMemo(() => {
    const set = new Set();
    leaders.forEach((l) => {
      if (l.location) set.add(l.location);
    });
    return ['All', ...Array.from(set).sort()];
  }, [leaders]);

  const filteredLeaders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = leaders.filter((l) => {
      if (levelTab === 'top' && !l.isTop) return false;
      if (levelTab !== 'all' && levelTab !== 'top' && l.level !== levelTab) return false;
      if (locationFilter !== 'All' && l.location !== locationFilter) return false;
      if (statusFilter === 'Verified' && !l.isVerified) return false;
      if (statusFilter === 'Active' && l.status !== 'approved') return false;
      if (statusFilter === 'Pending' && l.status !== 'pending' && l.isVerified) return false;
      if (statusFilter === 'Suspended' && l.status !== 'suspended') return false;
      if (q) {
        const hay = `${l.name} ${l.email} ${l.memberId} ${l.designation} ${l.location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'followers') sorted.sort((a, b) => b.followersCount - a.followersCount);
    else if (sortBy === 'views') sorted.sort((a, b) => b.viewsCount - a.viewsCount);
    else if (sortBy === 'network') sorted.sort((a, b) => b.networkCount - a.networkCount);
    else sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return sorted;
  }, [leaders, searchQuery, levelTab, locationFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredLeaders.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedLeaders = filteredLeaders.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleToggleFeatured = async (leader) => {
    const res = await updateAdminLeader(leader.id, { isFeatured: !leader.isFeatured });
    if (res?.success) {
      toast.success(`${leader.name} ${!leader.isFeatured ? 'featured' : 'removed from featured'}`);
      loadLeaders();
    } else {
      toast.error(res?.message || 'Failed to update leader');
    }
  };

  const handleQuickApprove = async (reqItem, approve) => {
    const res = await updateAdminLeader(reqItem.id, {
      isVerified: approve,
      status: approve ? 'approved' : 'suspended',
    });
    if (res?.success) {
      toast.success(approve ? `${reqItem.name} verified & approved` : `${reqItem.name} rejected`);
      loadLeaders();
    } else {
      toast.error(res?.message || 'Action failed');
    }
  };

  const handleCreateLeader = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createAdminLeader(newForm);
      if (!res?.success) throw new Error(res?.message || 'Failed to create leader');
      toast.success('Leader created successfully');
      setAddModalOpen(false);
      setNewForm({
        name: '',
        email: '',
        phone: '',
        leaderRank: 'Gold',
        designation: 'Gold Leader',
        location: 'India',
        companyBrand: '',
        bio: '',
        isVerified: true,
        isFeatured: false,
      });
      loadLeaders();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editLeader) return;
    setSaving(true);
    try {
      const res = await updateAdminLeader(editLeader.id, {
        leaderRank: editLeader.leaderRank || editLeader.level,
        designation: editLeader.designation,
        location: editLeader.location,
        companyBrand: editLeader.companyBrand,
        bio: editLeader.bio,
        isVerified: editLeader.isVerified,
        isFeatured: editLeader.isFeatured,
        featuredSlot: editLeader.featuredSlot || null,
        status: editLeader.status,
      });
      if (!res?.success) throw new Error(res?.message || 'Failed to update leader');
      toast.success('Leader updated');
      setEditLeader(null);
      loadLeaders();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['ID', 'Name', 'Email', 'Level', 'Location', 'Followers', 'Network', 'Verified', 'Featured', 'Status'];
    const lines = [
      header.join(','),
      ...filteredLeaders.map((l) =>
        [
          l.id,
          `"${(l.name || '').replace(/"/g, '""')}"`,
          `"${(l.email || '').replace(/"/g, '""')}"`,
          `"${l.level}"`,
          `"${(l.location || '').replace(/"/g, '""')}"`,
          l.followersCount,
          l.networkCount,
          l.isVerified ? 'Yes' : 'No',
          l.isFeatured ? 'Yes' : 'No',
          l.status,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fortaa-leaders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statCards = [
    {
      label: 'Total Leaders',
      value: stats.totalLeaders,
      sub: 'registered accounts',
      bg: '#F2ECFF',
      circle: '#7C3AED',
      icon: <FiUsers size={20} />,
      watermark: <FiUsers />,
    },
    {
      label: 'Top Leaders',
      value: stats.topLeaders,
      sub: 'featured & senior',
      bg: '#FEF6E4',
      circle: '#F59E0B',
      icon: <FaTrophy size={18} />,
      watermark: <FaTrophy />,
    },
    {
      label: 'Verified',
      value: stats.verifiedCount,
      sub: 'verified badges',
      bg: '#E6F9F3',
      circle: '#10B981',
      icon: <FiCheckCircle size={20} />,
      watermark: <FiCheckCircle />,
    },
    {
      label: 'Pending Approval',
      value: stats.pendingApproval,
      sub: 'awaiting review',
      bg: '#FEECE9',
      circle: '#EA580C',
      icon: <FiClock size={20} />,
      watermark: <FiClock />,
    },
  ];

  const levelPills = [
    { id: 'all', label: `All Leaders (${levelCounts.all || 0})`, icon: <FiAward size={12} /> },
    { id: 'top', label: `Top Leaders (${levelCounts.top || 0})`, icon: <FaCrown size={12} /> },
    { id: 'Diamond', label: `Diamond (${levelCounts.Diamond || 0})`, icon: <FaGem size={12} /> },
    { id: 'Platinum', label: `Platinum (${levelCounts.Platinum || 0})`, icon: <FiStar size={12} /> },
    { id: 'Gold', label: `Gold (${levelCounts.Gold || 0})`, icon: <FaTrophy size={12} /> },
    { id: 'Silver', label: `Silver (${levelCounts.Silver || 0})`, icon: <FaMedal size={12} /> },
    { id: 'Bronze', label: `Bronze (${levelCounts.Bronze || 0})`, icon: <FiAward size={12} /> },
  ];

  return (
    <AdminShell
      searchQuery={searchQuery}
      onSearchChange={(val) => {
        setSearchQuery(val);
        setPage(1);
      }}
      searchPlaceholder="Search leaders by name, email, role, or ID..."
      promoTitle="Grow Together"
      promoDesc="Build a stronger network and spotlight your top leaders."
    >
      <div className="alm-wrap">
        {/* Header */}
        <div className="alm-header-row">
          <div className="alm-header-left">
            <div className="alm-header-icon">
              <FaCrown size={22} />
            </div>
            <div>
              <h1 className="alm-title">Leader Management</h1>
              <p className="alm-subtitle">Manage leader profiles, ranks, visibility and featured placement</p>
            </div>
          </div>
          <div className="alm-header-actions">
            <button type="button" className="alm-btn-outline" onClick={handleExportCsv}>
              <FiDownload size={14} />
              <span>Export</span>
            </button>
            <button type="button" className="alm-btn-primary" onClick={() => setAddModalOpen(true)}>
              <FiPlus size={15} />
              <span>Add Leader</span>
            </button>
          </div>
        </div>

        {/* Row 1: 4 Stat Cards */}
        <div className="alm-stats-row">
          {statCards.map((c, idx) => (
            <div key={idx} className="alm-stat-card" style={{ background: c.bg }}>
              <div className="alm-stat-icon-circle" style={{ background: c.circle }}>
                {c.icon}
              </div>
              <div className="alm-stat-meta">
                <span className="alm-stat-label">{c.label}</span>
                <div className="alm-stat-val-row">
                  <span className="alm-stat-val">{Number(c.value || 0).toLocaleString('en-IN')}</span>
                  <span className="alm-stat-sub">{c.sub}</span>
                </div>
              </div>
              <div className="alm-stat-watermark">{c.watermark}</div>
            </div>
          ))}
        </div>

        {/* Row 2: Filters & Level Pills */}
        <div className="alm-filter-card">
          <div className="alm-filter-bar">
            <div className="alm-search-box">
              <FiSearch size={14} color="#64748B" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search leaders by name, email or ID"
              />
            </div>

            <select
              className="alm-select"
              value={levelTab}
              onChange={(e) => {
                setLevelTab(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Levels</option>
              <option value="top">Top Leaders</option>
              <option value="Diamond">Diamond</option>
              <option value="Platinum">Platinum</option>
              <option value="Gold">Gold</option>
              <option value="Silver">Silver</option>
              <option value="Bronze">Bronze</option>
            </select>

            <select
              className="alm-select"
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                setPage(1);
              }}
            >
              {locationOptions.map((loc) => (
                <option key={loc} value={loc}>{loc === 'All' ? 'All Locations' : loc}</option>
              ))}
            </select>

            <select
              className="alm-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Verified">Verified</option>
              <option value="Pending">Pending</option>
              <option value="Suspended">Suspended</option>
            </select>

            <select
              className="alm-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="followers">Most Followers</option>
              <option value="views">Most Viewed</option>
              <option value="network">Largest Network</option>
              <option value="newest">Newest First</option>
            </select>
          </div>

          <div className="alm-pills-row">
            {levelPills.map((pill) => (
              <button
                key={pill.id}
                type="button"
                className={`alm-level-pill ${levelTab === pill.id ? 'active' : ''}`}
                onClick={() => {
                  setLevelTab(pill.id);
                  setPage(1);
                }}
              >
                {pill.icon}
                <span>{pill.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Row 3: Real Leaders Table */}
        <div className="alm-table-card">
          <div className="alm-table-scroll">
            <table className="alm-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }}>#</th>
                  <th>Profile</th>
                  <th>Leader Level</th>
                  <th>Location</th>
                  <th>Followers</th>
                  <th>Network</th>
                  <th>Status</th>
                  <th>Featured</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>
                      Loading real leaders from database...
                    </td>
                  </tr>
                ) : pagedLeaders.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>
                      No leaders match the selected filters.
                    </td>
                  </tr>
                ) : (
                  pagedLeaders.map((l, idx) => {
                    const rankStyle = getRankStyle(l.level);
                    const rowNum = (safePage - 1) * pageSize + idx + 1;
                    const statusColor =
                      l.status === 'suspended'
                        ? { bg: '#FFE4E6', text: '#E11D48', dot: '#E11D48', label: 'Suspended' }
                        : l.status === 'pending'
                          ? { bg: '#FEF3C7', text: '#D97706', dot: '#F59E0B', label: 'Pending' }
                          : { bg: '#DCFCE7', text: '#15803D', dot: '#16A34A', label: 'Active' };

                    return (
                      <tr key={l.id}>
                        <td style={{ color: '#64748B', fontWeight: 600 }}>{rowNum}</td>
                        <td>
                          <div className="alm-profile-cell">
                            <img
                              src={l.avatarUrl || userAvatarImg}
                              alt=""
                              className="alm-avatar"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = userAvatarImg;
                              }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div className="alm-profile-name">
                                <span>{l.name}</span>
                                {l.isVerified && <FiCheckCircle size={13} color="#2563EB" title="Verified Leader" />}
                              </div>
                              <div className="alm-profile-email">{l.email}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span
                            className="alm-rank-badge"
                            style={{ background: rankStyle.bg, color: rankStyle.color }}
                          >
                            {rankStyle.icon}
                            <span>{l.level}</span>
                          </span>
                        </td>
                        <td>
                          <span className="alm-loc-cell">
                            <FiMapPin size={12} color="#1E1B4B" />
                            <span>{l.location || 'India'}</span>
                          </span>
                        </td>
                        <td style={{ fontWeight: 700, color: '#0F172A' }}>{l.followersCount}</td>
                        <td>
                          <span className="alm-net-cell">
                            <FiUsers size={12} color="#6326AE" />
                            <span>{l.networkCount}</span>
                          </span>
                        </td>
                        <td>
                          <span
                            className="alm-status-pill"
                            style={{ background: statusColor.bg, color: statusColor.text }}
                          >
                            <span className="alm-status-dot" style={{ background: statusColor.dot }} />
                            <span>{statusColor.label}</span>
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`alm-toggle ${l.isFeatured ? 'on' : ''}`}
                            onClick={() => handleToggleFeatured(l)}
                            title={l.isFeatured ? 'Remove Featured' : 'Make Featured'}
                          >
                            <span className="alm-toggle-knob" />
                          </button>
                        </td>
                        <td>
                          <div className="alm-actions-cell">
                            <button
                              type="button"
                              className="alm-icon-btn"
                              title="View Profile"
                              onClick={() => setViewLeader(l)}
                            >
                              <FiEye size={14} />
                            </button>
                            <button
                              type="button"
                              className="alm-icon-btn"
                              title="Edit Rank & Verification"
                              onClick={() => setEditLeader({ ...l })}
                            >
                              <FiEdit2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="alm-pagination-row">
            <span>
              Showing {filteredLeaders.length === 0 ? 0 : (safePage - 1) * pageSize + 1} to{' '}
              {Math.min(safePage * pageSize, filteredLeaders.length)} of {filteredLeaders.length} leaders
            </span>
            <div className="alm-page-btns">
              <button
                type="button"
                className="alm-page-btn"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <FiChevronLeft size={14} />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .slice(Math.max(0, safePage - 3), safePage + 2)
                .map((pNum) => (
                  <button
                    key={pNum}
                    type="button"
                    className={`alm-page-btn ${pNum === safePage ? 'active' : ''}`}
                    onClick={() => setPage(pNum)}
                  >
                    {pNum}
                  </button>
                ))}
              <button
                type="button"
                className="alm-page-btn"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <FiChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Row 4: Leader Requests & Featured Slots */}
        <div className="alm-bottom-grid">
          <div className="alm-panel-card">
            <div className="alm-panel-header">
              <span className="alm-panel-title">
                <FiBell size={14} />
                <span>Leader Requests</span>
              </span>
              <button
                type="button"
                className="alm-panel-pill-btn"
                onClick={() => setStatusFilter('Pending')}
              >
                <span>View Details</span>
                <FiArrowRight size={12} />
              </button>
            </div>
            <div className="alm-requests-list">
              {pendingRequests.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 18, color: '#64748B', fontSize: 12 }}>
                  All leader verification requests are up to date.
                </div>
              ) : (
                pendingRequests.slice(0, 4).map((req) => (
                  <div key={req.id} className="alm-req-row">
                    <div className="alm-req-user">
                      <img
                        src={req.avatarUrl || userAvatarImg}
                        alt=""
                        className="alm-avatar"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = userAvatarImg;
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1E1B4B' }}>{req.name}</div>
                        <div style={{ fontSize: 11, color: '#64748B' }}>
                          {req.requestType} •{' '}
                          {req.submittedOn
                            ? new Date(req.submittedOn).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                            : 'Recent'}
                        </div>
                      </div>
                    </div>
                    <div className="alm-req-actions">
                      <button
                        type="button"
                        className="alm-btn-approve"
                        onClick={() => handleQuickApprove(req, true)}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="alm-btn-reject"
                        onClick={() => handleQuickApprove(req, false)}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="alm-panel-card">
            <div className="alm-panel-header">
              <span className="alm-panel-title">
                <FiStar size={14} />
                <span>Featured Leader Slots</span>
              </span>
              <button
                type="button"
                className="alm-panel-pill-btn"
                onClick={() => setLevelTab('top')}
              >
                <span>Manage</span>
                <FiArrowRight size={12} />
              </button>
            </div>
            <div className="alm-slots-grid">
              {featuredSlots.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 18, color: '#64748B', fontSize: 12 }}>
                  No featured leaders yet.
                </div>
              ) : (
                featuredSlots.map((slot, sIdx) => {
                  const slotColors = ['#7C3AED', '#EC4899', '#3B82F6'];
                  return (
                    <div key={slot.id} className="alm-slot-card">
                      <span className="alm-slot-tag" style={{ background: slotColors[sIdx % 3] }}>
                        #{slot.featuredSlot || sIdx + 1}
                      </span>
                      <img
                        src={slot.avatarUrl || userAvatarImg}
                        alt=""
                        className="alm-slot-avatar"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = userAvatarImg;
                        }}
                      />
                      <div className="alm-slot-name">{slot.name}</div>
                      <div className="alm-slot-rank">{slot.level} Leader</div>
                      <div style={{ fontSize: 10.5, color: '#64748B' }}>
                        {slot.followersCount} followers
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add Leader Modal */}
      {addModalOpen && (
        <div className="alm-modal-overlay" onClick={() => setAddModalOpen(false)}>
          <div className="alm-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="alm-modal-head">
              <strong style={{ fontSize: 15, color: '#1E1B4B' }}>Add New Leader</strong>
              <button type="button" className="alm-icon-btn" onClick={() => setAddModalOpen(false)}>
                <FiX size={16} />
              </button>
            </div>
            <form className="alm-modal-body" onSubmit={handleCreateLeader}>
              <div className="alm-form-grid">
                <div className="alm-field">
                  <label>Full Name *</label>
                  <input
                    required
                    value={newForm.name}
                    onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                    placeholder="e.g. Amit Verma"
                  />
                </div>
                <div className="alm-field">
                  <label>Email *</label>
                  <input
                    type="email"
                    required
                    value={newForm.email}
                    onChange={(e) => setNewForm({ ...newForm, email: e.target.value })}
                    placeholder="leader@domain.com"
                  />
                </div>
                <div className="alm-field">
                  <label>Phone</label>
                  <input
                    value={newForm.phone}
                    onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })}
                    placeholder="+91 98..."
                  />
                </div>
                <div className="alm-field">
                  <label>Leader Rank</label>
                  <select
                    value={newForm.leaderRank}
                    onChange={(e) =>
                      setNewForm({ ...newForm, leaderRank: e.target.value, designation: `${e.target.value} Leader` })
                    }
                  >
                    <option value="Diamond">Diamond</option>
                    <option value="Platinum">Platinum</option>
                    <option value="Gold">Gold</option>
                    <option value="Silver">Silver</option>
                    <option value="Bronze">Bronze</option>
                  </select>
                </div>
                <div className="alm-field">
                  <label>Location</label>
                  <input
                    value={newForm.location}
                    onChange={(e) => setNewForm({ ...newForm, location: e.target.value })}
                  />
                </div>
                <div className="alm-field">
                  <label>Company / Brand</label>
                  <input
                    value={newForm.companyBrand}
                    onChange={(e) => setNewForm({ ...newForm, companyBrand: e.target.value })}
                  />
                </div>
              </div>
              <div className="alm-field">
                <label>Bio</label>
                <textarea
                  rows={2}
                  value={newForm.bio}
                  onChange={(e) => setNewForm({ ...newForm, bio: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', gap: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={newForm.isVerified}
                    onChange={(e) => setNewForm({ ...newForm, isVerified: e.target.checked })}
                  />
                  Verified Leader
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={newForm.isFeatured}
                    onChange={(e) => setNewForm({ ...newForm, isFeatured: e.target.checked })}
                  />
                  Featured Placement
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="alm-btn-outline" onClick={() => setAddModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="alm-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Create Leader'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Leader Modal */}
      {editLeader && (
        <div className="alm-modal-overlay" onClick={() => setEditLeader(null)}>
          <div className="alm-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="alm-modal-head">
              <strong style={{ fontSize: 15, color: '#1E1B4B' }}>Edit Leader: {editLeader.name}</strong>
              <button type="button" className="alm-icon-btn" onClick={() => setEditLeader(null)}>
                <FiX size={16} />
              </button>
            </div>
            <form className="alm-modal-body" onSubmit={handleSaveEdit}>
              <div className="alm-form-grid">
                <div className="alm-field">
                  <label>Leader Rank</label>
                  <select
                    value={editLeader.leaderRank || editLeader.level}
                    onChange={(e) => setEditLeader({ ...editLeader, leaderRank: e.target.value })}
                  >
                    <option value="Diamond">Diamond</option>
                    <option value="Platinum">Platinum</option>
                    <option value="Gold">Gold</option>
                    <option value="Silver">Silver</option>
                    <option value="Bronze">Bronze</option>
                  </select>
                </div>
                <div className="alm-field">
                  <label>Designation</label>
                  <input
                    value={editLeader.designation || ''}
                    onChange={(e) => setEditLeader({ ...editLeader, designation: e.target.value })}
                  />
                </div>
                <div className="alm-field">
                  <label>Location</label>
                  <input
                    value={editLeader.location || ''}
                    onChange={(e) => setEditLeader({ ...editLeader, location: e.target.value })}
                  />
                </div>
                <div className="alm-field">
                  <label>Account Status</label>
                  <select
                    value={editLeader.status || 'approved'}
                    onChange={(e) => setEditLeader({ ...editLeader, status: e.target.value })}
                  >
                    <option value="approved">Active / Approved</option>
                    <option value="pending">Pending</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
                <div className="alm-field">
                  <label>Featured Slot (1-3 or empty)</label>
                  <input
                    type="number"
                    min="1"
                    max="3"
                    value={editLeader.featuredSlot || ''}
                    onChange={(e) => setEditLeader({ ...editLeader, featuredSlot: e.target.value })}
                  />
                </div>
                <div className="alm-field">
                  <label>Company / Brand</label>
                  <input
                    value={editLeader.companyBrand || ''}
                    onChange={(e) => setEditLeader({ ...editLeader, companyBrand: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editLeader.isVerified)}
                    onChange={(e) => setEditLeader({ ...editLeader, isVerified: e.target.checked })}
                  />
                  Verified Badge
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editLeader.isFeatured)}
                    onChange={(e) => setEditLeader({ ...editLeader, isFeatured: e.target.checked })}
                  />
                  Featured Leader
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="alm-btn-outline" onClick={() => setEditLeader(null)}>
                  Cancel
                </button>
                <button type="submit" className="alm-btn-primary" disabled={saving}>
                  {saving ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Leader Modal */}
      {viewLeader && (
        <div className="alm-modal-overlay" onClick={() => setViewLeader(null)}>
          <div className="alm-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="alm-modal-head">
              <strong style={{ fontSize: 15, color: '#1E1B4B' }}>Leader Profile Details</strong>
              <button type="button" className="alm-icon-btn" onClick={() => setViewLeader(null)}>
                <FiX size={16} />
              </button>
            </div>
            <div className="alm-modal-body">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img
                  src={viewLeader.avatarUrl || userAvatarImg}
                  alt=""
                  style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover' }}
                />
                <div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: '#1E1B4B', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>{viewLeader.name}</span>
                    {viewLeader.isVerified && <FiShield size={15} color="#2563EB" />}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    {viewLeader.designation} • {viewLeader.memberId}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748B' }}>{viewLeader.email} • {viewLeader.phone}</div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {[
                  { label: 'Followers', val: viewLeader.followersCount },
                  { label: 'Network', val: viewLeader.networkCount },
                  { label: 'Posts', val: viewLeader.postsCount },
                ].map((m, i) => (
                  <div key={i} style={{ background: '#F8FAFC', borderRadius: 8, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: '#6326AE' }}>{m.val}</div>
                    <div style={{ fontSize: 11, color: '#64748B' }}>{m.label}</div>
                  </div>
                ))}
              </div>
              {viewLeader.bio && (
                <p style={{ margin: 0, fontSize: 12.5, color: '#334155', lineHeight: 1.5 }}>{viewLeader.bio}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
