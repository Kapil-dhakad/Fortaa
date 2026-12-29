import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FiBriefcase,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
  FiSearch,
  FiEye,
  FiEdit2,
  FiTrash2,
  FiX,
  FiStar,
  FiDownload,
  FiChevronLeft,
  FiChevronRight,
  FiGrid,
  FiMessageSquare,
  FiShield,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import AdminShell from '../../components/admin/AdminShell';
import {
  fetchAdminServiceProviders,
  fetchAdminServiceProviderDetail,
  updateAdminServiceProvider,
  updateAdminServiceProviderStatus,
  deleteAdminServiceProvider,
  deleteAdminServiceOffering,
  deleteAdminServiceReview,
  deleteAdminServicePortfolioItem,
  fetchAdminModerationSettings,
  updateAdminModerationSettings,
} from '../../services/admin.service';
import {
  COUNTRY_OPTIONS,
  getDistrictOptions,
  getCityOptions,
  parseLocationFields,
  composeLocationValue,
} from '../../utils/locationOptions';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './AdminLeaderManagement.css';
import './AdminOpportunityManagement.css';

const STATUS_STYLE = {
  approved: { bg: '#DCFCE7', color: '#15803D', dot: '#16A34A', label: 'Active' },
  pending: { bg: '#FEF3C7', color: '#D97706', dot: '#F59E0B', label: 'Pending' },
  suspended: { bg: '#FFE4E6', color: '#E11D48', dot: '#E11D48', label: 'Suspended' },
};

const CURRENT_YEAR = new Date().getFullYear();
const WORKING_SINCE_YEARS = Array.from(
  { length: CURRENT_YEAR - 1969 },
  (_, idx) => String(CURRENT_YEAR - idx)
);

const CATEGORY_OPTIONS = [
  'Business Services',
  'IT & Digital',
  'Health & Wellness',
  'Education',
  'Home Services',
  'Lifestyle & Personal Care',
  'Other Services',
];

export default function AdminServiceManagement() {
  const [providers, setProviders] = useState([]);
  const [recentReviews, setRecentReviews] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    approved: 0,
    pending: 0,
    suspended: 0,
    verified: 0,
    featured: 0,
    totalOfferings: 0,
    totalBookings: 0,
    totalReviews: 0,
  });
  const [loading, setLoading] = useState(true);
  const [requireServiceApproval, setRequireServiceApproval] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusTab, setStatusTab] = useState('all'); // all | approved | pending | suspended | reviews
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [detailData, setDetailData] = useState(null);
  const [detailTab, setDetailTab] = useState('offerings');
  const [detailLoading, setDetailLoading] = useState(false);

  const [editProvider, setEditProvider] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    businessName: '',
    category: 'Business Services',
    specialization: '',
    country: '',
    customCountry: '',
    district: '',
    customDistrict: '',
    city: '',
    customCity: '',
    workingSince: '',
    phone: '',
    email: '',
    websiteUrl: '',
    bio: '',
    status: 'approved',
    isVerified: true,
    isFeatured: false,
  });

  const loadData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [provRes, modRes] = await Promise.all([
        fetchAdminServiceProviders(),
        fetchAdminModerationSettings(),
      ]);
      if (provRes?.success) {
        setProviders(provRes.providers || []);
        setRecentReviews(provRes.recentReviews || []);
        setStats(provRes.stats || {});
      }
      if (modRes?.settings) {
        setRequireServiceApproval(Boolean(modRes.settings.requireServiceApproval));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [provRes, modRes] = await Promise.all([
          fetchAdminServiceProviders(),
          fetchAdminModerationSettings(),
        ]);
        if (cancelled) return;
        if (provRes?.success) {
          setProviders(provRes.providers || []);
          setRecentReviews(provRes.recentReviews || []);
          setStats(provRes.stats || {});
        }
        if (modRes?.settings) {
          setRequireServiceApproval(Boolean(modRes.settings.requireServiceApproval));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set(['All', ...CATEGORY_OPTIONS]);
    providers.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [providers]);

  const filteredProviders = useMemo(() => {
    return providers.filter((p) => {
      const st = (p.status || 'approved').toLowerCase();
      if (['approved', 'pending', 'suspended'].includes(statusTab) && st !== statusTab) {
        return false;
      }
      if (categoryFilter !== 'All' && (p.category || '') !== categoryFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${p.business_name || ''} ${p.name || ''} ${p.specialization || ''} ${p.location || ''} ${p.email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [providers, statusTab, categoryFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredProviders.length / pageSize));
  const pagedProviders = filteredProviders.slice((page - 1) * pageSize, page * pageSize);

  const handleToggleApprovalSetting = async () => {
    const next = !requireServiceApproval;
    setRequireServiceApproval(next);
    try {
      const res = await updateAdminModerationSettings({ requireServiceApproval: next });
      if (res?.success) {
        toast.success(
          next
            ? 'New service providers will require Admin approval before going live'
            : 'New service providers now publish immediately'
        );
      }
    } catch {
      setRequireServiceApproval(!next);
      toast.error('Failed to update approval setting');
    }
  };

  const handleQuickPatch = async (provider, patch, successMsg) => {
    try {
      const res = await updateAdminServiceProviderStatus(provider.id, patch);
      if (res?.success) {
        toast.success(successMsg);
        loadData();
      } else {
        toast.error(res?.message || 'Update failed');
      }
    } catch {
      toast.error('Failed to update provider');
    }
  };

  const handleDeleteProvider = async (provider) => {
    const label = provider.business_name || provider.name || 'this provider';
    if (!window.confirm(`Permanently delete service provider "${label}"?`)) return;
    try {
      const res = await deleteAdminServiceProvider(provider.id);
      if (res?.success) {
        toast.success('Service provider deleted');
        if (detailData?.provider?.id === provider.id) setDetailData(null);
        loadData();
      } else {
        toast.error(res?.message || 'Delete failed');
      }
    } catch {
      toast.error('Failed to delete provider');
    }
  };

  const openDetailModal = async (provider) => {
    setDetailTab('offerings');
    setDetailLoading(true);
    setDetailData({ provider, offerings: [], reviews: [], portfolio: [], bookings: [] });
    try {
      const res = await fetchAdminServiceProviderDetail(provider.id);
      if (res?.success) {
        setDetailData(res);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const openEditModal = (provider) => {
    const parsed = parseLocationFields(provider.location || '');
    setEditProvider(provider);
    setEditForm({
      businessName: provider.business_name || provider.name || '',
      category: provider.category || 'Business Services',
      specialization: provider.specialization || '',
      country: provider.country || parsed.country || '',
      customCountry: parsed.customCountry || '',
      district: provider.district || parsed.district || '',
      customDistrict: parsed.customDistrict || '',
      city: provider.city || parsed.city || '',
      customCity: parsed.customCity || '',
      workingSince: provider.working_since || '',
      phone: provider.phone || '',
      email: provider.email || '',
      websiteUrl: provider.website_url || '',
      bio: provider.bio || '',
      status: provider.status || 'approved',
      isVerified: Boolean(provider.is_verified),
      isFeatured: Boolean(provider.is_featured),
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editProvider?.id || !editForm.businessName.trim()) {
      toast.error('Business name is required');
      return;
    }
    setSavingEdit(true);
    try {
      const composedLoc = composeLocationValue(editForm);
      const res = await updateAdminServiceProvider(editProvider.id, {
        businessName: editForm.businessName.trim(),
        category: editForm.category,
        specialization: editForm.specialization.trim(),
        location: composedLoc === 'Online' && !editForm.country ? editProvider.location || '' : composedLoc,
        city: editForm.city === 'Other' ? editForm.customCity.trim() : editForm.city,
        district: editForm.district === 'Other' ? editForm.customDistrict.trim() : editForm.district,
        country: editForm.country === 'Other' ? editForm.customCountry.trim() : editForm.country,
        workingSince: editForm.workingSince,
        phone: editForm.phone.trim(),
        email: editForm.email.trim(),
        websiteUrl: editForm.websiteUrl.trim(),
        bio: editForm.bio.trim(),
        status: editForm.status,
        isVerified: editForm.isVerified,
        isFeatured: editForm.isFeatured,
      });
      if (res?.success) {
        toast.success('Service provider updated');
        setEditProvider(null);
        loadData();
      } else {
        toast.error(res?.message || 'Save failed');
      }
    } catch {
      toast.error('Failed to save changes');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteOffering = async (offeringId) => {
    if (!window.confirm('Delete this service offering?')) return;
    const res = await deleteAdminServiceOffering(offeringId);
    if (res?.success) {
      toast.success('Offering removed');
      setDetailData((prev) =>
        prev ? { ...prev, offerings: prev.offerings.filter((o) => o.id !== offeringId) } : prev
      );
      loadData();
    } else {
      toast.error(res?.message || 'Failed to delete offering');
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm('Delete this review permanently?')) return;
    const res = await deleteAdminServiceReview(reviewId);
    if (res?.success) {
      toast.success('Review deleted');
      setRecentReviews((prev) => prev.filter((r) => r.id !== reviewId));
      setDetailData((prev) =>
        prev ? { ...prev, reviews: prev.reviews.filter((r) => r.id !== reviewId) } : prev
      );
      loadData();
    } else {
      toast.error(res?.message || 'Failed to delete review');
    }
  };

  const handleDeletePortfolio = async (itemId) => {
    if (!window.confirm('Delete this portfolio item?')) return;
    const res = await deleteAdminServicePortfolioItem(itemId);
    if (res?.success) {
      toast.success('Portfolio item deleted');
      setDetailData((prev) =>
        prev ? { ...prev, portfolio: prev.portfolio.filter((it) => it.id !== itemId) } : prev
      );
      loadData();
    } else {
      toast.error(res?.message || 'Failed to delete portfolio item');
    }
  };

  const handleExportCsv = () => {
    const header = ['ID', 'Business Name', 'Category', 'Specialization', 'Location', 'Phone', 'Email', 'Status', 'Verified', 'Featured', 'Offerings', 'Bookings', 'Reviews'];
    const rows = filteredProviders.map((p) => [
      p.id,
      p.business_name || p.name || '',
      p.category || '',
      p.specialization || '',
      p.location || '',
      p.phone || '',
      p.email || '',
      p.status || 'approved',
      p.is_verified ? 'Yes' : 'No',
      p.is_featured ? 'Yes' : 'No',
      p.offerings_count || 0,
      p.bookings_count || 0,
      p.reviews_count || 0,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fortaa-service-providers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statCards = [
    {
      label: 'Total Providers',
      value: stats.total || 0,
      sub: `${stats.totalOfferings || 0} offerings live`,
      bg: '#F2EAFE',
      circle: '#7C3AED',
      icon: <FiBriefcase size={18} />,
    },
    {
      label: 'Active Providers',
      value: stats.approved || 0,
      sub: `${stats.totalBookings || 0} total bookings`,
      bg: '#E6F9F3',
      circle: '#10B981',
      icon: <FiCheck size={20} />,
    },
    {
      label: 'Pending Review',
      value: stats.pending || 0,
      sub: `${stats.suspended || 0} suspended`,
      bg: '#FEF6E4',
      circle: '#F59E0B',
      icon: <FiClock size={20} />,
    },
    {
      label: 'Verified / Featured',
      value: `${stats.verified || 0} / ${stats.featured || 0}`,
      sub: `${stats.totalReviews || 0} client reviews`,
      bg: '#EEF2FF',
      circle: '#4F46E5',
      icon: <FiShield size={18} />,
    },
  ];

  return (
    <AdminShell
      searchQuery={searchQuery}
      onSearchChange={(val) => {
        setSearchQuery(val);
        setPage(1);
      }}
      searchPlaceholder="Search service providers, categories or cities..."
    >
      <div className="aom-wrap">
        <div className="aom-header-row" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div className="aom-header-left">
            <div className="aom-header-icon">
              <FiBriefcase size={20} />
            </div>
            <div>
              <h1 className="aom-title">Service Provider Management</h1>
              <p className="aom-subtitle">
                Verify providers, feature top companies, moderate offerings &amp; client reviews.
              </p>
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
                checked={requireServiceApproval}
                onChange={handleToggleApprovalSetting}
                style={{ accentColor: '#6326AE' }}
              />
              <span>Require Admin Approval</span>
            </label>

            <button type="button" className="alm-btn-outline" onClick={handleExportCsv}>
              <FiDownload size={14} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="aom-stats-row">
          {statCards.map((c, idx) => (
            <div key={idx} className="aom-stat-card" style={{ background: c.bg }}>
              <div className="aom-stat-circle" style={{ background: c.circle }}>
                {c.icon}
              </div>
              <div className="aom-stat-meta">
                <span className="aom-stat-label">{c.label}</span>
                <span className="aom-stat-val">{c.value}</span>
                <span className="aom-stat-sub">
                  <span>{c.sub}</span>
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Filter Tabs */}
        <div className="aom-tabs-row" style={{ marginBottom: 14 }}>
          {[
            { id: 'all', label: `All Providers (${stats.total || 0})`, icon: <FiGrid size={12} /> },
            { id: 'approved', label: `Active (${stats.approved || 0})`, dot: '#10B981' },
            { id: 'pending', label: `Pending (${stats.pending || 0})`, dot: '#F59E0B' },
            { id: 'suspended', label: `Suspended (${stats.suspended || 0})`, dot: '#E11D48' },
            { id: 'reviews', label: `Moderate Reviews (${recentReviews.length})`, icon: <FiMessageSquare size={12} /> },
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

        {statusTab === 'reviews' ? (
          <div className="aom-card" style={{ padding: 16 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 15, color: '#1E1B4B' }}>
              Recent Client Reviews Across Service Providers
            </h3>
            {recentReviews.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: '#64748B', fontSize: 13 }}>
                No client reviews submitted yet.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {recentReviews.map((rev) => (
                  <div
                    key={rev.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: 12,
                      borderRadius: 10,
                      border: '1px solid #E2E8F0',
                      background: '#F8FAFC',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                        {rev.reviewer_name || 'User'} &rarr;{' '}
                        <span style={{ color: '#6326AE' }}>{rev.provider_name}</span>{' '}
                        <span style={{ color: '#F59E0B', marginLeft: 6 }}>★ {rev.rating}</span>
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#475569' }}>
                        {rev.comment || '(No comment text)'}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="alm-icon-btn"
                      style={{ color: '#E11D48', flexShrink: 0 }}
                      title="Delete Review"
                      onClick={() => handleDeleteReview(rev.id)}
                    >
                      <FiTrash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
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
                  placeholder="Search business name, specialization or city..."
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
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="aom-table-scroll">
              <table className="aom-table">
                <thead>
                  <tr>
                    <th>Provider / Company</th>
                    <th>Category</th>
                    <th>Metrics</th>
                    <th>Verify / Feature</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>
                        Loading service providers...
                      </td>
                    </tr>
                  ) : pagedProviders.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>
                        No service providers match this filter.
                      </td>
                    </tr>
                  ) : (
                    pagedProviders.map((prov) => {
                      const st = STATUS_STYLE[(prov.status || 'approved').toLowerCase()] || STATUS_STYLE.approved;
                      const displayTitle = prov.business_name || prov.name || 'Service Provider';
                      return (
                        <tr key={prov.id}>
                          <td>
                            <div className="aom-opp-cell">
                              <img
                                src={prov.avatar_url || userAvatarImg}
                                alt=""
                                className="aom-thumb"
                                style={{ borderRadius: '50%' }}
                                onError={(e) => {
                                  e.target.onerror = null;
                                  e.target.src = userAvatarImg;
                                }}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div className="aom-opp-title">{displayTitle}</div>
                                <div className="aom-opp-desc">
                                  {prov.specialization || prov.location || 'Fortaa Service'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="aom-cat-badge">{prov.category || 'Services'}</span>
                          </td>
                          <td style={{ fontSize: 12, color: '#334155', whiteSpace: 'nowrap' }}>
                            <strong>{prov.offerings_count || 0}</strong> Services &bull;{' '}
                            <strong>{prov.bookings_count || 0}</strong> Leads &bull;{' '}
                            <strong>{prov.reviews_count || 0}</strong> Reviews
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <button
                                type="button"
                                className="alm-icon-btn"
                                title={prov.is_verified ? 'Verified (click to unverify)' : 'Verify provider'}
                                style={{
                                  color: prov.is_verified ? '#4F46E5' : '#94A3B8',
                                  background: prov.is_verified ? '#EEF2FF' : undefined,
                                }}
                                onClick={() =>
                                  handleQuickPatch(
                                    prov,
                                    { isVerified: !prov.is_verified },
                                    !prov.is_verified ? 'Provider marked Verified' : 'Verified badge removed'
                                  )
                                }
                              >
                                <FiCheckCircle size={14} />
                              </button>
                              <button
                                type="button"
                                className="alm-icon-btn"
                                title={prov.is_featured ? 'Featured on Landing/Top (click to unpin)' : 'Feature provider'}
                                style={{
                                  color: prov.is_featured ? '#D97706' : '#94A3B8',
                                  background: prov.is_featured ? '#FEF3C7' : undefined,
                                }}
                                onClick={() =>
                                  handleQuickPatch(
                                    prov,
                                    { isFeatured: !prov.is_featured },
                                    !prov.is_featured ? 'Featured on platform' : 'Removed from Featured'
                                  )
                                }
                              >
                                <FiStar size={14} />
                              </button>
                            </div>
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
                                title="View Offerings, Portfolio & Reviews"
                                onClick={() => openDetailModal(prov)}
                              >
                                <FiEye size={14} />
                              </button>
                              {(prov.status || 'approved') !== 'approved' && (
                                <button
                                  type="button"
                                  className="alm-icon-btn"
                                  title="Approve Provider"
                                  style={{ color: '#16A34A' }}
                                  onClick={() =>
                                    handleQuickPatch(prov, { status: 'approved' }, 'Provider approved')
                                  }
                                >
                                  <FiCheck size={14} />
                                </button>
                              )}
                              {(prov.status || 'approved') !== 'suspended' && (
                                <button
                                  type="button"
                                  className="alm-icon-btn"
                                  title="Suspend Provider"
                                  style={{ color: '#D97706' }}
                                  onClick={() =>
                                    handleQuickPatch(prov, { status: 'suspended' }, 'Provider suspended')
                                  }
                                >
                                  <FiAlertCircle size={14} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="alm-icon-btn"
                                title="Edit Provider"
                                onClick={() => openEditModal(prov)}
                              >
                                <FiEdit2 size={14} />
                              </button>
                              <button
                                type="button"
                                className="alm-icon-btn"
                                title="Delete Provider"
                                style={{ color: '#E11D48' }}
                                onClick={() => handleDeleteProvider(prov)}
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

            {totalPages > 1 && (
              <div className="alm-pagination-bar">
                <button
                  type="button"
                  className="alm-page-btn"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <FiChevronLeft size={14} /> Prev
                </button>
                <span className="alm-page-info">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  className="alm-page-btn"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next <FiChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* View Provider Offerings / Portfolio / Reviews / Bookings Modal */}
      {detailData && (
        <div className="alm-modal-overlay" onClick={() => setDetailData(null)}>
          <div className="alm-modal-box" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div className="alm-modal-head">
              <strong style={{ fontSize: 15, color: '#1E1B4B' }}>
                {detailData.provider.business_name || detailData.provider.name}
              </strong>
              <button type="button" className="alm-icon-btn" onClick={() => setDetailData(null)}>
                <FiX size={16} />
              </button>
            </div>

            <div className="alm-modal-body" style={{ maxHeight: '72vh', overflowY: 'auto' }}>
              <div className="aom-tabs-row" style={{ marginBottom: 8 }}>
                {[
                  { id: 'offerings', label: `Services (${detailData.offerings?.length || 0})` },
                  { id: 'reviews', label: `Reviews (${detailData.reviews?.length || 0})` },
                  { id: 'portfolio', label: `Portfolio (${detailData.portfolio?.length || 0})` },
                  { id: 'bookings', label: `Bookings (${detailData.bookings?.length || 0})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`aom-tab-btn ${detailTab === t.id ? 'active' : ''}`}
                    onClick={() => setDetailTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {detailLoading ? (
                <div style={{ padding: 24, textAlign: 'center', color: '#64748B', fontSize: 13 }}>
                  Loading details...
                </div>
              ) : detailTab === 'offerings' ? (
                detailData.offerings?.length === 0 ? (
                  <p style={{ color: '#64748B', fontSize: 13 }}>No offerings listed.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {detailData.offerings.map((off) => (
                      <div
                        key={off.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: 10,
                          borderRadius: 8,
                          border: '1px solid #E2E8F0',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A' }}>{off.title}</div>
                          <div style={{ fontSize: 12, color: '#64748B' }}>
                            {off.price_label || 'Custom Pricing'} &bull; {off.delivery_time || 'Flexible'}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="alm-icon-btn"
                          style={{ color: '#E11D48' }}
                          title="Delete Offering"
                          onClick={() => handleDeleteOffering(off.id)}
                        >
                          <FiTrash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )
              ) : detailTab === 'reviews' ? (
                detailData.reviews?.length === 0 ? (
                  <p style={{ color: '#64748B', fontSize: 13 }}>No reviews yet.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {detailData.reviews.map((rev) => (
                      <div
                        key={rev.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: 10,
                          borderRadius: 8,
                          border: '1px solid #E2E8F0',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>
                            {rev.reviewer_name} <span style={{ color: '#F59E0B' }}>★ {rev.rating}</span>
                          </div>
                          <div style={{ fontSize: 12, color: '#475569' }}>{rev.comment}</div>
                        </div>
                        <button
                          type="button"
                          className="alm-icon-btn"
                          style={{ color: '#E11D48' }}
                          title="Delete Review"
                          onClick={() => handleDeleteReview(rev.id)}
                        >
                          <FiTrash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )
              ) : detailTab === 'portfolio' ? (
                detailData.portfolio?.length === 0 ? (
                  <p style={{ color: '#64748B', fontSize: 13 }}>No portfolio items uploaded.</p>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
                    {detailData.portfolio.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          border: '1px solid #E2E8F0',
                          borderRadius: 8,
                          padding: 8,
                          position: 'relative',
                        }}
                      >
                        <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                          {item.category} &bull; {item.media_type}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748B', marginBottom: 6 }}>
                          {item.title || 'Portfolio Item'}
                        </div>
                        <button
                          type="button"
                          className="alm-btn-outline"
                          style={{ width: '100%', color: '#E11D48', fontSize: 11 }}
                          onClick={() => handleDeletePortfolio(item.id)}
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )
              ) : detailData.bookings?.length === 0 ? (
                <p style={{ color: '#64748B', fontSize: 13 }}>No bookings/enquiries yet.</p>
              ) : (
                <div style={{ display: 'grid', gap: 8 }}>
                  {detailData.bookings.map((bk) => (
                    <div
                      key={bk.id}
                      style={{ padding: 10, borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12.5 }}
                    >
                      <strong>{bk.client_name || 'User'}</strong> ({bk.client_phone || bk.client_email || 'No contact'})
                      <div style={{ color: '#64748B', marginTop: 2 }}>
                        Status: <strong>{bk.status || 'Pending'}</strong> &bull; {bk.requirement || 'General Inquiry'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Provider Modal */}
      {editProvider && (
        <div className="alm-modal-overlay" onClick={() => setEditProvider(null)}>
          <div className="alm-modal-box" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
            <div className="alm-modal-head">
              <strong style={{ fontSize: 15, color: '#1E1B4B' }}>Edit Service Provider</strong>
              <button type="button" className="alm-icon-btn" onClick={() => setEditProvider(null)}>
                <FiX size={16} />
              </button>
            </div>
            <form className="alm-modal-body" style={{ maxHeight: '76vh', overflowY: 'auto' }} onSubmit={handleSaveEdit}>
              <div className="alm-form-grid">
                <div className="alm-field">
                  <label>Business / Provider Name *</label>
                  <input
                    required
                    value={editForm.businessName}
                    onChange={(e) => setEditForm((p) => ({ ...p, businessName: e.target.value }))}
                  />
                </div>
                <div className="alm-field">
                  <label>Category</label>
                  <select
                    value={editForm.category}
                    onChange={(e) => setEditForm((p) => ({ ...p, category: e.target.value }))}
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="alm-field">
                  <label>Specialization</label>
                  <input
                    value={editForm.specialization}
                    onChange={(e) => setEditForm((p) => ({ ...p, specialization: e.target.value }))}
                  />
                </div>
                <div className="alm-field">
                  <label>Working Since (Year)</label>
                  <select
                    value={editForm.workingSince}
                    onChange={(e) => setEditForm((p) => ({ ...p, workingSince: e.target.value }))}
                  >
                    <option value="">Select Year</option>
                    {WORKING_SINCE_YEARS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div className="alm-field">
                  <label>Country</label>
                  <select
                    value={editForm.country}
                    onChange={(e) =>
                      setEditForm((p) => ({
                        ...p,
                        country: e.target.value,
                        district: '',
                        city: '',
                      }))
                    }
                  >
                    <option value="">Select Country</option>
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="alm-field">
                  <label>District</label>
                  <select
                    value={editForm.district}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, district: e.target.value, city: '' }))
                    }
                  >
                    <option value="">Select District</option>
                    {getDistrictOptions(editForm.country).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div className="alm-field">
                  <label>City</label>
                  <select
                    value={editForm.city}
                    onChange={(e) => setEditForm((p) => ({ ...p, city: e.target.value }))}
                  >
                    <option value="">Select City</option>
                    {getCityOptions(editForm.country, editForm.district).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="alm-field">
                  <label>Status</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}
                  >
                    <option value="approved">Active / Approved</option>
                    <option value="pending">Pending Review</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
                <div className="alm-field">
                  <label>Phone</label>
                  <input
                    value={editForm.phone}
                    onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))}
                  />
                </div>
                <div className="alm-field">
                  <label>Email</label>
                  <input
                    value={editForm.email}
                    onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
              </div>
              <div className="alm-field">
                <label>Website URL</label>
                <input
                  value={editForm.websiteUrl}
                  onChange={(e) => setEditForm((p) => ({ ...p, websiteUrl: e.target.value }))}
                />
              </div>
              <div className="alm-field">
                <label>About / Bio</label>
                <textarea
                  rows={3}
                  value={editForm.bio}
                  onChange={(e) => setEditForm((p) => ({ ...p, bio: e.target.value }))}
                />
              </div>
              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={editForm.isVerified}
                    onChange={(e) => setEditForm((p) => ({ ...p, isVerified: e.target.checked }))}
                  />
                  Verified Provider Badge
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={editForm.isFeatured}
                    onChange={(e) => setEditForm((p) => ({ ...p, isFeatured: e.target.checked }))}
                  />
                  Featured on Landing / Top
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="alm-btn-outline" onClick={() => setEditProvider(null)}>
                  Cancel
                </button>
                <button type="submit" className="alm-btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
