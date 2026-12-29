import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FiCheck,
  FiClock,
  FiAlertCircle,
  FiPlus,
  FiSearch,
  FiEye,
  FiEdit2,
  FiTrash2,
  FiX,
  FiBarChart2,
  FiZap,
  FiChevronLeft,
  FiChevronRight,
  FiGrid,
  FiTrendingUp,
  FiStar,
  FiDownload,
} from 'react-icons/fi';
import { FaRocket, FaTrophy } from 'react-icons/fa6';
import toast from 'react-hot-toast';
import AdminShell from '../../components/admin/AdminShell';
import {
  fetchAdminOpportunities,
  createAdminOpportunity,
  updateAdminOpportunity,
  updateAdminOpportunityStatus,
  deleteAdminOpportunity,
  fetchAdminModerationSettings,
  updateAdminModerationSettings,
  fetchAdminOpportunityApplications,
  updateAdminOpportunityApplicationStatus,
} from '../../services/admin.service';
import {
  COUNTRY_OPTIONS,
  getDistrictOptions,
  getCityOptions,
  toDateInputValue,
  formatDisplayDate,
  parseLocationFields,
  composeLocationValue,
} from '../../utils/locationOptions';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import oppFallbackImg from '../../assets/dashboard/opp_digital_marketing.png';
import './AdminLeaderManagement.css';
import './AdminOpportunityManagement.css';

const STATUS_STYLE = {
  approved: { bg: '#DCFCE7', color: '#15803D', dot: '#16A34A', label: 'Active' },
  pending: { bg: '#FEF3C7', color: '#D97706', dot: '#F59E0B', label: 'Pending' },
  rejected: { bg: '#FFE4E6', color: '#E11D48', dot: '#E11D48', label: 'Rejected' },
  closed: { bg: '#F1F5F9', color: '#475569', dot: '#64748B', label: 'Closed' },
};

function formatTimeAgo(dateStr) {
  if (!dateStr) return 'recently';
  const diff = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function AdminOpportunityManagement() {
  const [opportunities, setOpportunities] = useState([]);
  const [stats, setStats] = useState({ total: 0, active: 0, pending: 0, rejected: 0, closed: 0, totalApplications: 0, newThisMonth: 0 });
  const [categoryDist, setCategoryDist] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusTab, setStatusTab] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [modalOpp, setModalOpp] = useState(null); // null | 'create' | opp object for edit
  const [viewOpp, setViewOpp] = useState(null);
  const [viewApps, setViewApps] = useState([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [requireOpportunityApproval, setRequireOpportunityApproval] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formState, setFormState] = useState({
    title: '',
    category: 'Business',
    badge: 'New',
    location: '',
    country: '',
    customCountry: '',
    district: '',
    customDistrict: '',
    city: '',
    customCity: '',
    startDate: '',
    eventDate: '',
    isFree: true,
    priceAmount: 0,
    minInvestment: '',
    description: '',
    imageUrl: '',
    status: 'approved',
    isFeatured: false,
  });

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    const [res, modRes] = await Promise.all([
      fetchAdminOpportunities(),
      fetchAdminModerationSettings(),
    ]);
    if (res?.success) {
      setOpportunities(res.opportunities || []);
      setStats(res.stats || { total: 0, active: 0, pending: 0, rejected: 0, closed: 0, totalApplications: 0, newThisMonth: 0 });
      setCategoryDist(res.categoryDistribution || []);
      setRecentActivity(res.recentActivity || []);
    }
    if (modRes?.settings) {
      setRequireOpportunityApproval(Boolean(modRes.settings.requireOpportunityApproval));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchAdminOpportunities(), fetchAdminModerationSettings()]).then(([res, modRes]) => {
      if (!active) return;
      if (res?.success) {
        setOpportunities(res.opportunities || []);
        setStats(res.stats || { total: 0, active: 0, pending: 0, rejected: 0, closed: 0, totalApplications: 0, newThisMonth: 0 });
        setCategoryDist(res.categoryDistribution || []);
        setRecentActivity(res.recentActivity || []);
      }
      if (modRes?.settings) {
        setRequireOpportunityApproval(Boolean(modRes.settings.requireOpportunityApproval));
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set(['All']);
    opportunities.forEach((o) => {
      if (o.category) set.add(o.category);
    });
    return Array.from(set);
  }, [opportunities]);

  const filteredOpps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = opportunities.filter((o) => {
      if (statusTab !== 'all' && o.status !== statusTab) return false;
      if (categoryFilter !== 'All' && o.category !== categoryFilter) return false;
      if (q) {
        const hay = `${o.title} ${o.description} ${o.category} ${o.host_name} ${o.location}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'popular') {
      sorted.sort((a, b) => (b.applications_count + b.interested_count) - (a.applications_count + a.interested_count));
    } else if (sortBy === 'views') {
      sorted.sort((a, b) => b.views_count - a.views_count);
    } else {
      sorted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    return sorted;
  }, [opportunities, searchQuery, statusTab, categoryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredOpps.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedOpps = filteredOpps.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openCreateModal = () => {
    setFormState({
      title: '',
      category: 'Business',
      badge: 'New',
      location: '',
      country: '',
      customCountry: '',
      district: '',
      customDistrict: '',
      city: '',
      customCity: '',
      startDate: '',
      eventDate: '',
      isFree: true,
      priceAmount: 0,
      minInvestment: '',
      description: '',
      imageUrl: '',
      status: 'approved',
      isFeatured: false,
    });
    setModalOpp('create');
  };

  const openEditModal = (opp) => {
    const parsedLocation = parseLocationFields(opp.location || '');
    setFormState({
      title: opp.title || '',
      category: opp.category || 'Business',
      badge: opp.badge || 'New',
      location: opp.location || '',
      ...parsedLocation,
      startDate: toDateInputValue(opp.start_date),
      eventDate: toDateInputValue(opp.event_date),
      isFree: Boolean(opp.is_free),
      priceAmount: Number(opp.price_amount || 0),
      minInvestment: opp.min_investment || '',
      description: opp.description || '',
      imageUrl: opp.image_url || '',
      status: opp.status || 'approved',
      isFeatured: Boolean(opp.is_featured),
    });
    setModalOpp(opp);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...formState,
        location: composeLocationValue(formState),
        startDate: formatDisplayDate(formState.startDate),
        eventDate: formatDisplayDate(formState.eventDate) || 'Upcoming',
      };
      const res =
        modalOpp === 'create'
          ? await createAdminOpportunity(payload)
          : await updateAdminOpportunity(modalOpp.id, payload);

      if (!res?.success) throw new Error(res?.message || 'Failed to save opportunity');
      toast.success(modalOpp === 'create' ? 'Opportunity created!' : 'Opportunity updated!');
      setModalOpp(null);
      loadOpportunities();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleApprovalSetting = async () => {
    const next = !requireOpportunityApproval;
    setRequireOpportunityApproval(next);
    try {
      const res = await updateAdminModerationSettings({ requireOpportunityApproval: next });
      if (res?.success) {
        toast.success(
          next
            ? 'New opportunities will require Admin approval before going live'
            : 'New opportunities now publish immediately'
        );
      }
    } catch {
      setRequireOpportunityApproval(!next);
      toast.error('Failed to update approval setting');
    }
  };

  const handleToggleFeatured = async (opp) => {
    const nextFeatured = !opp.is_featured;
    const res = await updateAdminOpportunityStatus(opp.id, { isFeatured: nextFeatured });
    if (res?.success) {
      toast.success(nextFeatured ? 'Pinned as Featured' : 'Removed from Featured');
      loadOpportunities();
    } else {
      toast.error(res?.message || 'Failed to update featured flag');
    }
  };

  const openViewModal = async (opp) => {
    setViewOpp(opp);
    setViewApps([]);
    setAppsLoading(true);
    try {
      const res = await fetchAdminOpportunityApplications(opp.id);
      if (res?.success) setViewApps(res.applications || []);
    } finally {
      setAppsLoading(false);
    }
  };

  const handleAppStatusChange = async (appId, nextStatus) => {
    const res = await updateAdminOpportunityApplicationStatus(appId, nextStatus);
    if (res?.success) {
      setViewApps((prev) => prev.map((a) => (a.id === appId ? { ...a, status: nextStatus } : a)));
      toast.success(`Application marked ${nextStatus}`);
    } else {
      toast.error(res?.message || 'Failed to update status');
    }
  };

  const handleExportOppsCsv = () => {
    const header = ['ID', 'Title', 'Category', 'Badge', 'Location', 'Start Date', 'Upcoming Date', 'Pricing', 'Status', 'Featured', 'Applications', 'Interested', 'Views'];
    const rows = filteredOpps.map((o) => [
      o.id,
      o.title,
      o.category || '',
      o.badge || '',
      o.location || '',
      o.start_date || '',
      o.event_date || '',
      o.price || (o.is_free ? 'Free' : 'Paid'),
      o.status || 'approved',
      o.is_featured ? 'Yes' : 'No',
      o.applications_count || 0,
      o.interested_count || 0,
      o.views_count || 0,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fortaa-opportunities-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportApplicantsCsv = () => {
    if (!viewOpp || viewApps.length === 0) return;
    const header = ['Applicant', 'Email', 'Phone', 'City', 'Status', 'Applied At'];
    const rows = viewApps.map((a) => [
      a.applicant_name || '',
      a.applicant_email || '',
      a.applicant_phone || '',
      a.city || '',
      a.status || 'Pending',
      a.created_at || '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fortaa-opp-${viewOpp.id}-applicants.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleQuickStatus = async (opp, nextStatus) => {
    const res = await updateAdminOpportunityStatus(opp.id, { status: nextStatus });
    if (res?.success) {
      toast.success(`Opportunity marked as ${nextStatus}`);
      loadOpportunities();
    } else {
      toast.error(res?.message || 'Failed to update status');
    }
  };

  const handleDelete = async (opp) => {
    if (!window.confirm(`Delete "${opp.title}" permanently?`)) return;
    const res = await deleteAdminOpportunity(opp.id);
    if (res?.success) {
      toast.success('Opportunity deleted');
      loadOpportunities();
    } else {
      toast.error(res?.message || 'Failed to delete opportunity');
    }
  };

  const statCards = [
    {
      label: 'Total Opportunities',
      value: stats.total,
      sub: `+${stats.newThisMonth} in 30 days`,
      bg: '#F2ECFF',
      circle: '#7C3AED',
      icon: <FaTrophy size={18} />,
    },
    {
      label: 'Active',
      value: stats.active,
      sub: `${stats.totalApplications} total applications`,
      bg: '#E6F9F3',
      circle: '#10B981',
      icon: <FiCheck size={20} />,
    },
    {
      label: 'Pending Review',
      value: stats.pending,
      sub: 'awaiting approval',
      bg: '#FEF6E4',
      circle: '#F59E0B',
      icon: <FiClock size={20} />,
    },
    {
      label: 'Closed / Rejected',
      value: stats.closed + stats.rejected,
      sub: `${stats.closed} closed • ${stats.rejected} rejected`,
      bg: '#FEECE9',
      circle: '#E11D48',
      icon: <FiAlertCircle size={20} />,
    },
  ];

  // SVG Donut Calculations
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = useMemo(() => {
    const total = categoryDist.reduce((acc, c) => acc + c.count, 0);
    return categoryDist.reduce((acc, seg) => {
      const len = total > 0 ? (seg.count / total) * circumference : 0;
      const offset = acc.length > 0 ? acc[acc.length - 1].nextOffset : 0;
      acc.push({
        ...seg,
        dashArray: `${len} ${circumference}`,
        dashOffset: -offset,
        nextOffset: offset + len,
      });
      return acc;
    }, []);
  }, [categoryDist, circumference]);

  return (
    <AdminShell
      searchQuery={searchQuery}
      onSearchChange={(val) => {
        setSearchQuery(val);
        setPage(1);
      }}
      searchPlaceholder="Search opportunities..."
      promoTitle="Grow Together"
      promoDesc="Build a stronger community, create more opportunities."
    >
      <div className="aom-wrap">
        {/* Header Row */}
        <div className="aom-header-row">
          <div className="aom-header-left">
            <div className="aom-header-icon">
              <FaRocket size={20} />
            </div>
            <div>
              <h1 className="aom-title">Opportunity Management</h1>
              <p className="aom-subtitle">Create, review and manage all platform opportunities.</p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 12px',
                borderRadius: 10,
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                fontSize: 12,
                fontWeight: 600,
                color: '#1E293B',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={requireOpportunityApproval}
                onChange={handleToggleApprovalSetting}
                style={{ accentColor: '#6326AE' }}
              />
              <span>Require Admin Approval</span>
            </label>
            <button type="button" className="alm-btn-outline" onClick={handleExportOppsCsv}>
              <FiDownload size={14} />
              <span>Export CSV</span>
            </button>
            <button type="button" className="alm-btn-primary" onClick={openCreateModal}>
              <FiPlus size={15} />
              <span>Create Opportunity</span>
            </button>
          </div>
        </div>

        {/* Row 1: 4 Stat Cards */}
        <div className="aom-stats-row">
          {statCards.map((c, idx) => (
            <div key={idx} className="aom-stat-card" style={{ background: c.bg }}>
              <div className="aom-stat-circle" style={{ background: c.circle }}>
                {c.icon}
              </div>
              <div className="aom-stat-meta">
                <span className="aom-stat-label">{c.label}</span>
                <span className="aom-stat-val">{Number(c.value || 0).toLocaleString('en-IN')}</span>
                <span className="aom-stat-sub">
                  <FiTrendingUp size={11} />
                  <span>{c.sub}</span>
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Row 2: Main 2-Column Content */}
        <div className="aom-main-grid">
          <div className="aom-left-col">
            {/* Status Filter Tabs */}
            <div className="aom-tabs-row">
              {[
                { id: 'all', label: `All Opportunities (${stats.total})`, icon: <FiGrid size={12} /> },
                { id: 'approved', label: `Active (${stats.active})`, dot: '#10B981' },
                { id: 'pending', label: `Pending (${stats.pending})`, dot: '#F59E0B' },
                { id: 'rejected', label: `Rejected (${stats.rejected})`, dot: '#E11D48' },
                { id: 'closed', label: `Closed (${stats.closed})`, dot: '#64748B' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`aom-tab-btn ${statusTab === t.id ? 'active' : ''}`}
                  onClick={() => {
                    setStatusTab(t.id);
                    setPage(1);
                  }}
                >
                  {t.icon || <span className="aom-dot" style={{ background: t.dot }} />}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {/* Filter Bar + Opportunities Table */}
            <div className="aom-card">
              <div className="aom-filter-bar">
                <div className="alm-search-box">
                  <FiSearch size={14} color="#64748B" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search by title or creator..."
                  />
                </div>

                <select
                  className="alm-select"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat === 'All' ? 'All Categories' : cat}</option>
                  ))}
                </select>

                <select
                  className="alm-select"
                  value={statusTab}
                  onChange={(e) => {
                    setStatusTab(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">All Status</option>
                  <option value="approved">Active</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                  <option value="closed">Closed</option>
                </select>

                <select className="alm-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                  <option value="newest">Newest First</option>
                  <option value="popular">Most Popular</option>
                  <option value="views">Most Viewed</option>
                </select>
              </div>

              <div className="aom-table-scroll">
                <table className="aom-table">
                  <thead>
                    <tr>
                      <th>Opportunity</th>
                      <th>Category</th>
                      <th>Created By</th>
                      <th>Start Date</th>
                      <th>Applications</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>
                          Loading opportunities from database...
                        </td>
                      </tr>
                    ) : pagedOpps.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>
                          No opportunities found for this filter.
                        </td>
                      </tr>
                    ) : (
                      pagedOpps.map((opp) => {
                        const st = STATUS_STYLE[opp.status] || STATUS_STYLE.approved;
                        return (
                          <tr key={opp.id}>
                            <td>
                              <div className="aom-opp-cell">
                                <img
                                  src={opp.image_url || oppFallbackImg}
                                  alt=""
                                  className="aom-thumb"
                                  onError={(e) => {
                                    e.target.onerror = null;
                                    e.target.src = oppFallbackImg;
                                  }}
                                />
                                <div style={{ minWidth: 0 }}>
                                  <div className="aom-opp-title">{opp.title}</div>
                                  <div className="aom-opp-desc">{opp.description || opp.location || 'Fortaa opportunity'}</div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="aom-cat-badge">{opp.category || 'Business'}</span>
                            </td>
                            <td>
                              <div className="aom-creator-cell">
                                <img
                                  src={opp.host_avatar || userAvatarImg}
                                  alt=""
                                  className="aom-creator-avatar"
                                  onError={(e) => {
                                    e.target.onerror = null;
                                    e.target.src = userAvatarImg;
                                  }}
                                />
                                <span style={{ fontWeight: 600, color: '#1E293B' }}>{opp.host_name}</span>
                              </div>
                            </td>
                            <td style={{ whiteSpace: 'nowrap', color: '#475569' }}>
                              {opp.start_date || opp.event_date || 'Upcoming'}
                            </td>
                            <td style={{ fontWeight: 700, color: '#0F172A' }}>
                              {opp.applications_count}
                              <span style={{ fontWeight: 500, fontSize: 10.5, color: '#64748B', marginLeft: 4 }}>
                                ({opp.interested_count} int.)
                              </span>
                            </td>
                            <td>
                              <span className="aom-status-pill" style={{ background: st.bg, color: st.color }}>
                                <span className="alm-status-dot" style={{ background: st.dot }} />
                                <span>{st.label}</span>
                              </span>
                            </td>
                            <td>
                              <div className="alm-actions-cell">
                                <button
                                  type="button"
                                  className="alm-icon-btn"
                                  title="View Opportunity & Applicants"
                                  onClick={() => openViewModal(opp)}
                                >
                                  <FiEye size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="alm-icon-btn"
                                  title={opp.is_featured ? 'Featured (click to unpin)' : 'Pin as Featured'}
                                  style={{
                                    color: opp.is_featured ? '#D97706' : '#94A3B8',
                                    background: opp.is_featured ? '#FEF3C7' : undefined,
                                  }}
                                  onClick={() => handleToggleFeatured(opp)}
                                >
                                  <FiStar size={14} />
                                </button>
                                {opp.status === 'pending' && (
                                  <>
                                    <button
                                      type="button"
                                      className="alm-icon-btn"
                                      title="Approve"
                                      style={{ color: '#16A34A' }}
                                      onClick={() => handleQuickStatus(opp, 'approved')}
                                    >
                                      <FiCheck size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      className="alm-icon-btn"
                                      title="Reject"
                                      style={{ color: '#E11D48' }}
                                      onClick={() => handleQuickStatus(opp, 'rejected')}
                                    >
                                      <FiX size={14} />
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  className="alm-icon-btn"
                                  title="Edit"
                                  onClick={() => openEditModal(opp)}
                                >
                                  <FiEdit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="alm-icon-btn"
                                  title="Delete"
                                  style={{ color: '#E11D48' }}
                                  onClick={() => handleDelete(opp)}
                                >
                                  <FiTrash2 size={14} />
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
                  Showing {filteredOpps.length === 0 ? 0 : (safePage - 1) * pageSize + 1} –{' '}
                  {Math.min(safePage * pageSize, filteredOpps.length)} of {filteredOpps.length} opportunities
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
          </div>

          {/* Right Column: Category Distribution + Recent Activity */}
          <div className="aom-right-col">
            <div className="aom-card">
              <div className="aom-side-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FiBarChart2 size={15} color="#6326AE" />
                  <span>Quick Overview</span>
                </span>
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', marginBottom: 10 }}>
                Category Distribution
              </div>
              <div className="aom-donut-row">
                <div className="aom-donut-wrap">
                  <svg viewBox="0 0 110 110" className="aom-donut-svg">
                    <circle cx="55" cy="55" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="14" />
                    {donutSegments.map((seg, i) => (
                      <circle
                        key={i}
                        cx="55"
                        cy="55"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="14"
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                      />
                    ))}
                  </svg>
                  <div className="aom-donut-center">
                    <span className="aom-donut-num">{stats.total}</span>
                    <span className="aom-donut-sub">Total</span>
                  </div>
                </div>

                <div className="aom-cat-legend">
                  {categoryDist.length === 0 ? (
                    <span style={{ fontSize: 11.5, color: '#64748B' }}>No category data yet</span>
                  ) : (
                    categoryDist.slice(0, 5).map((cat, idx) => (
                      <div key={idx} className="aom-cat-leg-row">
                        <span className="aom-dot" style={{ background: cat.color, flexShrink: 0 }} />
                        <span className="aom-cat-leg-name">{cat.name}</span>
                        <span className="aom-cat-leg-pct">{cat.pct}%</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="aom-card">
              <div className="aom-side-title">
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FiZap size={15} color="#6326AE" />
                  <span>Recent Admin Activity</span>
                </span>
              </div>
              <div className="aom-activity-list">
                {recentActivity.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#64748B', textAlign: 'center', padding: 14 }}>
                    No recent activity yet
                  </div>
                ) : (
                  recentActivity.map((act, idx) => {
                    const dotColor =
                      act.type === 'pending'
                        ? '#F59E0B'
                        : act.type === 'rejected'
                          ? '#E11D48'
                          : act.type === 'application'
                            ? '#3B82F6'
                            : '#10B981';
                    return (
                      <div key={idx} className="aom-act-item">
                        <span className="aom-act-dot" style={{ background: dotColor }} />
                        <img
                          src={act.avatar || userAvatarImg}
                          alt=""
                          className="aom-creator-avatar"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = userAvatarImg;
                          }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#1E1B4B' }}>{act.title}</div>
                          <div style={{ fontSize: 11, color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {act.desc}
                          </div>
                          <div style={{ fontSize: 10, color: '#94A3B8' }}>{formatTimeAgo(act.time)}</div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Opportunity Modal */}
      {modalOpp && (
        <div className="alm-modal-overlay" onClick={() => setModalOpp(null)}>
          <div className="alm-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="alm-modal-head">
              <strong style={{ fontSize: 15, color: '#1E1B4B' }}>
                {modalOpp === 'create' ? 'Create New Opportunity' : 'Edit Opportunity'}
              </strong>
              <button type="button" className="alm-icon-btn" onClick={() => setModalOpp(null)}>
                <FiX size={16} />
              </button>
            </div>
            <form className="alm-modal-body" style={{ maxHeight: '78vh', overflowY: 'auto' }} onSubmit={handleSaveForm}>
              <div className="alm-field">
                <label>Title *</label>
                <input
                  required
                  value={formState.title}
                  onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                  placeholder="e.g. Business Growth Webinar"
                />
              </div>
              <div className="alm-form-grid">
                <div className="alm-field">
                  <label>Category</label>
                  <select
                    value={formState.category}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                  >
                    {['Business', 'Digital', 'Leadership', 'Financial', 'Health & wellness', 'Tech'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="alm-field">
                  <label>Badge</label>
                  <select
                    value={formState.badge}
                    onChange={(e) => setFormState({ ...formState, badge: e.target.value })}
                  >
                    <option value="New">New</option>
                    <option value="Hot">Hot</option>
                    <option value="Popular">Popular</option>
                    <option value="Trending">Trending</option>
                  </select>
                </div>
                <div className="alm-field">
                  <label>Start Date</label>
                  <input
                    type="date"
                    value={formState.startDate}
                    onChange={(e) => setFormState({ ...formState, startDate: e.target.value })}
                  />
                </div>
                <div className="alm-field">
                  <label>Upcoming Date</label>
                  <input
                    type="date"
                    value={formState.eventDate}
                    onChange={(e) => setFormState({ ...formState, eventDate: e.target.value })}
                  />
                </div>
                <div className="alm-field">
                  <label>Location (Online / Country)</label>
                  <select
                    value={formState.country}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        country: e.target.value,
                        customCountry: e.target.value === 'Other' ? p.customCountry : '',
                        district: '',
                        customDistrict: '',
                        city: '',
                        customCity: '',
                      }))
                    }
                  >
                    <option value="">Select Country or Online</option>
                    <option value="Online">Online</option>
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="alm-field">
                  <label>Mini Investment</label>
                  <input
                    value={formState.minInvestment}
                    onChange={(e) => setFormState({ ...formState, minInvestment: e.target.value })}
                    placeholder="e.g. ₹999 or Free"
                  />
                </div>
                {Boolean(formState.country && formState.country !== 'Online') && (
                  <>
                    {formState.country === 'Other' && (
                      <div className="alm-field">
                        <label>Country Name</label>
                        <input
                          value={formState.customCountry}
                          onChange={(e) =>
                            setFormState((p) => ({ ...p, customCountry: e.target.value }))
                          }
                          placeholder="Enter country name"
                        />
                      </div>
                    )}
                    <div className="alm-field">
                      <label>District</label>
                      <select
                        value={formState.district}
                        onChange={(e) =>
                          setFormState((p) => ({
                            ...p,
                            district: e.target.value,
                            customDistrict: e.target.value === 'Other' ? p.customDistrict : '',
                            city: '',
                            customCity: '',
                          }))
                        }
                      >
                        <option value="">Select District</option>
                        {getDistrictOptions(formState.country).map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div className="alm-field">
                      <label>City</label>
                      <select
                        value={formState.city}
                        onChange={(e) =>
                          setFormState((p) => ({
                            ...p,
                            city: e.target.value,
                            customCity: e.target.value === 'Other' ? p.customCity : '',
                          }))
                        }
                      >
                        <option value="">Select City</option>
                        {getCityOptions(formState.country, formState.district).map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
                <div className="alm-field">
                  <label>Status</label>
                  <select
                    value={formState.status}
                    onChange={(e) => setFormState({ ...formState, status: e.target.value })}
                  >
                    <option value="approved">Active / Approved</option>
                    <option value="pending">Pending Review</option>
                    <option value="rejected">Rejected</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div className="alm-field">
                  <label>Pricing</label>
                  <select
                    value={formState.isFree ? 'free' : 'paid'}
                    onChange={(e) => setFormState({ ...formState, isFree: e.target.value === 'free' })}
                  >
                    <option value="free">Free</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
                {!formState.isFree && (
                  <div className="alm-field">
                    <label>Amount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formState.priceAmount}
                      onChange={(e) => setFormState({ ...formState, priceAmount: e.target.value })}
                    />
                  </div>
                )}
              </div>
              <div className="alm-field">
                <label>Banner Image URL (Optional)</label>
                <input
                  value={formState.imageUrl}
                  onChange={(e) => setFormState({ ...formState, imageUrl: e.target.value })}
                  placeholder="https://..."
                />
              </div>
              <div className="alm-field">
                <label>Description</label>
                <textarea
                  rows={3}
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={formState.isFeatured}
                  onChange={(e) => setFormState({ ...formState, isFeatured: e.target.checked })}
                />
                Feature this opportunity
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="alm-btn-outline" onClick={() => setModalOpp(null)}>
                  Cancel
                </button>
                <button type="submit" className="alm-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : modalOpp === 'create' ? 'Create Opportunity' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Opportunity Modal + Applicants */}
      {viewOpp && (
        <div className="alm-modal-overlay" onClick={() => setViewOpp(null)}>
          <div className="alm-modal-box" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className="alm-modal-head">
              <strong style={{ fontSize: 15, color: '#1E1B4B' }}>{viewOpp.title}</strong>
              <button type="button" className="alm-icon-btn" onClick={() => setViewOpp(null)}>
                <FiX size={16} />
              </button>
            </div>
            <div className="alm-modal-body" style={{ maxHeight: '76vh', overflowY: 'auto' }}>
              <img
                src={viewOpp.image_url || oppFallbackImg}
                alt=""
                style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 10 }}
              />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="aom-cat-badge">{viewOpp.category}</span>
                <span className="aom-cat-badge" style={{ background: '#F8FAFC', color: '#334155' }}>
                  {viewOpp.location}
                </span>
                <span className="aom-cat-badge" style={{ background: '#ECFDF5', color: '#047857' }}>
                  {viewOpp.price || (viewOpp.is_free ? 'Free' : 'Paid')}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {[
                  { label: 'Applications', val: viewOpp.applications_count },
                  { label: 'Interested', val: viewOpp.interested_count },
                  { label: 'Views', val: viewOpp.views_count },
                ].map((m, i) => (
                  <div key={i} style={{ background: '#F8FAFC', borderRadius: 8, padding: 8, textAlign: 'center' }}>
                    <div style={{ fontSize: 17, fontWeight: 800, color: '#6326AE' }}>{m.val}</div>
                    <div style={{ fontSize: 11, color: '#64748B' }}>{m.label}</div>
                  </div>
                ))}
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: '#334155', lineHeight: 1.5 }}>
                {viewOpp.description || 'No description provided.'}
              </p>

              <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: 13.5, color: '#1E1B4B' }}>
                    Registered Applicants ({viewApps.length})
                  </strong>
                  {viewApps.length > 0 && (
                    <button
                      type="button"
                      className="alm-btn-outline"
                      style={{ fontSize: 11.5, padding: '4px 10px' }}
                      onClick={handleExportApplicantsCsv}
                    >
                      <FiDownload size={12} /> Export Applicants
                    </button>
                  )}
                </div>
                {appsLoading ? (
                  <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>Loading applicants...</p>
                ) : viewApps.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: '#64748B', margin: 0 }}>No applications submitted yet.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {viewApps.map((app) => (
                      <div
                        key={app.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: 9,
                          borderRadius: 8,
                          border: '1px solid #E2E8F0',
                          background: '#F8FAFC',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                            {app.applicant_name || 'Applicant'}
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748B' }}>
                            {app.applicant_email || app.applicant_phone || 'No contact'}
                            {app.city ? ` • ${app.city}` : ''}
                          </div>
                        </div>
                        <select
                          className="alm-select"
                          style={{ fontSize: 11.5, padding: '4px 8px' }}
                          value={app.status || 'Pending'}
                          onChange={(e) => handleAppStatusChange(app.id, e.target.value)}
                        >
                          <option value="Pending">Pending</option>
                          <option value="Shortlisted">Shortlisted</option>
                          <option value="Accepted">Accepted</option>
                          <option value="Rejected">Rejected</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
