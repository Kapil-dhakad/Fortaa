import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiHome,
  FiGlobe,
  FiBriefcase,
  FiFileText,
  FiUsers,
  FiUser,
  FiTrendingUp,
  FiSettings,
  FiChevronDown,
  FiLogOut,
  FiPackage,
  FiCalendar,
  FiTag,
  FiShield,
  FiTarget,
  FiVolume2,
  FiMail,
  FiSearch,
  FiList,
  FiEye,
  FiEdit,
  FiMoreVertical,
  FiClock,
  FiCheckCircle,
  FiXCircle,
  FiExternalLink,
  FiLayers,
  FiX,
  FiGift,
  FiTrash2,
  FiSlash,
  FiAward,
  FiMessageSquare,
} from 'react-icons/fi';

import '../../components/layout/UserNavigation.css';
import './AdminDashboard.css';
import './AdminUserDashboard.css';

// Brand & Icons
import logoIconImg from '../../assets/figma/logo_icon_img.png';
import logoTextImg from '../../assets/figma/logo_text_img.png';
import searchIconPurple from '../../assets/dashboard/search_icon_purple.png';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import bellIconImg from '../../assets/dashboard/bell-icon.png';
import messageIconImg from '../../assets/dashboard/message-icon.png';
import AdminAccountTypesModal from '../../components/admin/AdminAccountTypesModal';
import AdminReferralPayoutsModal from '../../components/admin/AdminReferralPayoutsModal';
import AdminAdManagerModal from '../../components/admin/AdminAdManagerModal';
import {
  fetchUnreadSupportCount,
  subscribeToAdminSupportEvents,
} from '../../services/support.service';
import {
  fetchAdminOverviewCharts,
  fetchAdminPlatformStats,
  fetchAdminRecentEvents,
  buildAreaChartGeometry,
  updateAdminUser,
  deleteAdminUser,
} from '../../services/admin.service';

export default function AdminUserDashboard() {
  const [dbUsers, setDbUsers] = useState([]);
  const [timeRange, setTimeRange] = useState('Last 7 Days');
  const [timeDropdownOpen, setTimeDropdownOpen] = useState(false);
  const [hoveredRegIdx, setHoveredRegIdx] = useState(null);
  const timeDropdownRef = useRef(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [showAllUsersModal, setShowAllUsersModal] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);
  const [accountTypesModalOpen, setAccountTypesModalOpen] = useState(false);
  const [referralPayoutsOpen, setReferralPayoutsOpen] = useState(false);
  const [adManagerOpen, setAdManagerOpen] = useState(false);
  const [regSeries, setRegSeries] = useState([]);
  const [userDist, setUserDist] = useState([]);
  const [latestPosts, setLatestPosts] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [platformStats, setPlatformStats] = useState({
    websiteVisitors: 0,
    totalPageViews: 0,
    activeCampaigns: 0,
    totalMediaUploads: 0,
  });

  const [viewUser, setViewUser] = useState(null);
  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    mobile_number: '',
    account_type: '',
    designation: '',
    location: '',
    company_brand: '',
    role: 'user',
    leader_status: 'none',
  });
  const [savingUser, setSavingUser] = useState(false);
  const [rowMenu, setRowMenu] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const rowMenuRef = useRef(null);

  const loadUnreadSupport = useCallback(async () => {
    try {
      const count = await fetchUnreadSupportCount();
      setUnreadSupportCount(count);
    } catch {
      // ignore
    }
  }, []);

  const profileDropdownRef = useRef(null);

  // Real DB Stats (zero-initialized until loaded)
  const [dbStats, setDbStats] = useState({
    totalUsers: '0',
    approvedUsers: '0',
    pendingApprovals: '0',
    rejectedUsers: '0',
    totalCompanies: '0',
    newUsersThisMonth: 0,
    usersTrendPct: 0,
    companiesTrendPct: 0,
  });

  const reloadUsersAndStats = useCallback(async () => {
    try {
      const [usersRes, statsRes] = await Promise.all([
        fetch('/api/users/all?limit=100').then((r) => r.json()).catch(() => null),
        fetch('/api/users/stats').then((r) => r.json()).catch(() => null),
      ]);
      if (usersRes?.success && Array.isArray(usersRes.users)) {
        setDbUsers(usersRes.users);
      }
      if (statsRes?.success && statsRes.stats) {
        setDbStats({
          totalUsers: Number(statsRes.stats.totalUsers ?? 0).toLocaleString('en-IN'),
          approvedUsers: Number(statsRes.stats.approvedUsers ?? 0).toLocaleString('en-IN'),
          pendingApprovals: Number(statsRes.stats.pendingApprovals ?? 0).toLocaleString('en-IN'),
          rejectedUsers: Number(statsRes.stats.rejectedUsers ?? 0).toLocaleString('en-IN'),
          totalCompanies: Number(statsRes.stats.totalCompanies ?? 0).toLocaleString('en-IN'),
          newUsersThisMonth: Number(statsRes.stats.newUsersThisMonth ?? 0),
          usersTrendPct: Number(statsRes.stats.usersTrendPct ?? 0),
          companiesTrendPct: Number(statsRes.stats.companiesTrendPct ?? 0),
        });
      }
    } catch {
      // ignore
    }
  }, []);

  // Collapsible sidebar accordion states — User Management open by default
  const [openSections, setOpenSections] = useState({
    website: false,
    company: false,
    content: false,
    user: true,
    marketing: false,
    settings: false,
  });

  const toggleSection = (sec) => {
    setOpenSections((prev) => ({
      ...prev,
      [sec]: !prev[sec],
    }));
  };

  // Profile, Timeframe & Row Action Menu click-outside listener
  useEffect(() => {
    function handleClickOutside(event) {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target)) {
        setProfileDropdownOpen(false);
      }
      if (timeDropdownRef.current && !timeDropdownRef.current.contains(event.target)) {
        setTimeDropdownOpen(false);
      }
      if (rowMenuRef.current && !rowMenuRef.current.contains(event.target)) {
        setRowMenu(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Escape key listener to close active popup
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key !== 'Escape') return;
      if (rowMenu) setRowMenu(null);
      else if (deleteTarget) setDeleteTarget(null);
      else if (editUser) setEditUser(null);
      else if (viewUser) setViewUser(null);
      else if (showAllUsersModal) setShowAllUsersModal(false);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rowMenu, deleteTarget, editUser, viewUser, showAllUsersModal]);

  // Fetch real users, stats, posts, events & platform stats from PostgreSQL on mount
  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const [usersRes, statsRes, platRes, eventsRes] = await Promise.all([
          fetch('/api/users/all?limit=100').then((r) => r.json()).catch(() => null),
          fetch('/api/users/stats').then((r) => r.json()).catch(() => null),
          fetchAdminPlatformStats(),
          fetchAdminRecentEvents(),
        ]);

        if (!isMounted) return;

        if (usersRes?.success && Array.isArray(usersRes.users)) {
          setDbUsers(usersRes.users);
        }

        if (statsRes?.success && statsRes.stats) {
          setDbStats({
            totalUsers: Number(statsRes.stats.totalUsers ?? 0).toLocaleString('en-IN'),
            approvedUsers: Number(statsRes.stats.approvedUsers ?? 0).toLocaleString('en-IN'),
            pendingApprovals: Number(statsRes.stats.pendingApprovals ?? 0).toLocaleString('en-IN'),
            rejectedUsers: Number(statsRes.stats.rejectedUsers ?? 0).toLocaleString('en-IN'),
            totalCompanies: Number(statsRes.stats.totalCompanies ?? 0).toLocaleString('en-IN'),
            newUsersThisMonth: Number(statsRes.stats.newUsersThisMonth ?? 0),
            usersTrendPct: Number(statsRes.stats.usersTrendPct ?? 0),
            companiesTrendPct: Number(statsRes.stats.companiesTrendPct ?? 0),
          });
        }

        if (platRes?.success && platRes.platformStats) {
          setPlatformStats((prev) => ({ ...prev, ...platRes.platformStats }));
        }

        if (eventsRes?.success && Array.isArray(eventsRes.events)) {
          setRecentEvents(eventsRes.events);
        }

        loadUnreadSupport();
      } catch (err) {
        console.warn('Backend API connection note:', err.message);
      }
    }

    loadData();
    const unsubscribe = subscribeToAdminSupportEvents({
      onNewQuery: () => {
        if (isMounted) setUnreadSupportCount((c) => c + 1);
      },
      onUnreadCount: (count) => {
        if (isMounted) setUnreadSupportCount(count);
      },
    });
    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [loadUnreadSupport]);

  // Fetch real charts, user distribution & latest posts whenever timeRange changes
  useEffect(() => {
    let active = true;
    fetchAdminOverviewCharts(timeRange).then((res) => {
      if (!active || !res?.success) return;
      if (Array.isArray(res.registrationSeries)) setRegSeries(res.registrationSeries);
      if (Array.isArray(res.userDistribution)) setUserDist(res.userDistribution);
      if (Array.isArray(res.latestPosts)) setLatestPosts(res.latestPosts);
    });
    return () => {
      active = false;
    };
  }, [timeRange]);

  // Real DB users list (filtered by top search query when entered)
  const allUsersList = dbUsers
    .map((u) => {
      const rawPhone = u.phone && u.phone !== '-' ? String(u.phone).trim() : '';
      const formattedPhone = rawPhone
        ? rawPhone.startsWith('+')
          ? rawPhone
          : `+91 ${rawPhone}`
        : '-';
      return {
        ...u,
        id: u.id,
        name: u.name,
        email: u.email,
        phone: formattedPhone,
        type: u.type || 'Member',
        status: u.status || 'Approved',
        registeredOn: u.registeredOn || 'Recently',
      };
    })
    .filter((u) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.type || '').toLowerCase().includes(q)
      );
    });

  const openEditUserModal = (user) => {
    setRowMenu(null);
    setViewUser(null);
    setEditUser(user);
    setEditForm({
      name: user.name || '',
      mobile_number: user.mobile_number || (user.phone && user.phone !== '-' ? user.phone.replace(/^\+91\s*/, '') : ''),
      account_type: user.accountType || '',
      designation: user.designation || user.type || '',
      location: user.location || '',
      company_brand: user.company_brand || '',
      role: user.role || 'user',
      leader_status: user.leader_status || 'none',
    });
  };

  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editUser) return;
    if (!editForm.name.trim()) {
      toast.error('User name is required');
      return;
    }
    setSavingUser(true);
    try {
      const res = await updateAdminUser(editUser.id, editForm);
      if (!res?.success) {
        toast.error(res?.message || 'Failed to update user');
        return;
      }
      toast.success('User updated successfully');
      setEditUser(null);
      await reloadUsersAndStats();
    } catch {
      toast.error('Network error while updating user');
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleSuspendUser = async (user) => {
    setRowMenu(null);
    if (String(user.role || '').toLowerCase() === 'admin') {
      toast.error('Super Admin status cannot be suspended');
      return;
    }
    const nextRole = user.status === 'Suspended' ? 'user' : 'suspended';
    try {
      const res = await updateAdminUser(user.id, { role: nextRole });
      if (!res?.success) {
        toast.error(res?.message || 'Action failed');
        return;
      }
      toast.success(nextRole === 'suspended' ? `${user.name} suspended` : `${user.name} activated`);
      await reloadUsersAndStats();
    } catch {
      toast.error('Network error updating user status');
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget) return;
    setSavingUser(true);
    try {
      const res = await deleteAdminUser(deleteTarget.id);
      if (!res?.success) {
        toast.error(res?.message || 'Could not delete user');
        return;
      }
      toast.success('User deleted successfully');
      setDeleteTarget(null);
      await reloadUsersAndStats();
    } catch {
      toast.error('Network error while deleting user');
    } finally {
      setSavingUser(false);
    }
  };

  const openRowActionMenu = (e, user) => {
    e.stopPropagation();
    if (rowMenu?.user?.id === user.id) {
      setRowMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 198;
    const menuHeight = 225;
    const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
    const openUp = rect.bottom + menuHeight > window.innerHeight;
    const top = openUp ? Math.max(12, rect.top - menuHeight) : rect.bottom + 6;
    setRowMenu({ user, top, left });
  };

  const renderUserActionButtons = (user) => (
    <div className="aud-action-icons-wrap">
      <button
        type="button"
        className="aud-action-btn"
        title="View Details"
        onClick={() => {
          setRowMenu(null);
          setViewUser(user);
        }}
      >
        <FiEye size={16} />
      </button>
      <button
        type="button"
        className="aud-action-btn"
        title="Edit User"
        onClick={() => openEditUserModal(user)}
      >
        <FiEdit size={16} />
      </button>
      <button
        type="button"
        className="aud-action-btn"
        title="More Options"
        onClick={(e) => openRowActionMenu(e, user)}
      >
        <FiMoreVertical size={16} />
      </button>
    </div>
  );

  // Display top 5 recent registered users in the card table
  const displayUsers = allUsersList.slice(0, 5);

  // Filtered users for popup modal
  const filteredModalUsers = allUsersList.filter((u) => {
    if (!modalSearch) return true;
    const term = modalSearch.toLowerCase();
    return (
      u.name.toLowerCase().includes(term) ||
      u.email.toLowerCase().includes(term) ||
      u.phone.toLowerCase().includes(term) ||
      u.type.toLowerCase().includes(term) ||
      u.status.toLowerCase().includes(term)
    );
  });

  // Read stored admin
  let adminInfo = {};
  try {
    adminInfo = JSON.parse(localStorage.getItem('fortaa_admin') || '{}');
  } catch {
    adminInfo = {};
  }
  const adminName = adminInfo.name || 'Rahul sharma';
  const adminRole = adminInfo.designation || adminInfo.role || 'Silver Leader';
  const adminAvatar = adminInfo.avatarUrl || userAvatarImg;

  // Real live date/time for header badge
  const [liveClock] = useState(() => {
    const now = new Date();
    return {
      dateStr: now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
      timeStr: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
    };
  });

  const userTrendPct = Number(dbStats.usersTrendPct || 0);
  const compTrendPct = Number(dbStats.companiesTrendPct || 0);

  // Frame 151 Stat Cards (Real PostgreSQL stats)
  const statCardsData = [
    {
      title: 'Total Registered Users',
      value: dbStats.totalUsers,
      trend: userTrendPct !== 0 ? `${userTrendPct > 0 ? '+' : ''}${userTrendPct}%` : `+${dbStats.newUsersThisMonth || 0}`,
      trendUp: userTrendPct >= 0,
      subLabel: 'last 30 days',
      cardBg: '#E9E1FA',
      circleBg: '#8637EF',
      icon: <FiUsers size={24} color="#FFFFFF" />,
    },
    {
      title: 'Active / Approved Users',
      value: dbStats.approvedUsers,
      trend: '100%',
      trendUp: true,
      subLabel: 'verified accounts',
      cardBg: '#DDF2FE',
      circleBg: '#0284C7',
      icon: <FiCheckCircle size={24} color="#FFFFFF" />,
    },
    {
      title: 'Pending Approvals',
      value: dbStats.pendingApprovals,
      trend: `${dbStats.pendingApprovals}`,
      trendUp: Number(String(dbStats.pendingApprovals).replace(/,/g, '')) === 0,
      subLabel: 'providers & requests',
      cardBg: '#FEEAD5',
      circleBg: '#EA580C',
      icon: <FiClock size={24} color="#FFFFFF" />,
    },
    {
      title: 'Suspended / Rejected',
      value: dbStats.rejectedUsers,
      trend: `${dbStats.rejectedUsers}`,
      trendUp: false,
      subLabel: 'suspended users',
      cardBg: '#FDE2E4',
      circleBg: '#E11D48',
      icon: <FiXCircle size={24} color="#FFFFFF" />,
    },
    {
      title: 'Companies & Providers',
      value: dbStats.totalCompanies,
      trend: compTrendPct !== 0 ? `${compTrendPct > 0 ? '+' : ''}${compTrendPct}%` : 'Live',
      trendUp: compTrendPct >= 0,
      subLabel: 'groups + providers',
      cardBg: '#D1F4E8',
      circleBg: '#059669',
      icon: <FiBriefcase size={24} color="#FFFFFF" />,
    },
  ];

  return (
    <div className="adm-page">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="adm-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ───────────────── TOP HEADER (100% full width, identical to AdminDashboard) ───────────────── */}
      <header className="ud-topbar">
        {/* Brand / Logo section aligned with sidebar width */}
        <div className="ud-topbar-left">
          <button
            type="button"
            className="ud-mobile-toggle-btn"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Admin Sidebar"
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
          <div className="ud-brand-logo-card">
            <Link to="/admin" className="ud-brand-logo">
              <img src={logoIconImg} alt="Fortaa" className="ud-logo-icon" />
              <div className="ud-logo-text-wrap">
                <img src={logoTextImg} alt="FORTAA" className="ud-logo-word" />
                <span className="ud-logo-tagline" style={{ fontWeight: 700, color: '#6326AE' }}>
                  Admin Panel
                </span>
              </div>
            </Link>
          </div>
        </div>

        {/* Search bar matching Figma & UserHeader */}
        <div className="ud-search-wrapper">
          <img src={searchIconPurple} alt="Search" className="ud-search-icon-img" />
          <input
            type="text"
            className="ud-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search people, posts, companies, products, opportunities..."
          />
        </div>

        {/* Right Action Icons & Profile Pill */}
        <div className="ud-topbar-right">
          {/* Notification Bell */}
          <button
            type="button"
            className="ud-icon-circle-btn"
            title="Pending Alerts"
            onClick={() => setReferralPayoutsOpen(true)}
          >
            <img src={bellIconImg} alt="Notifications" className="ud-header-action-icon" />
            {unreadSupportCount > 0 && (
              <span className="ud-badge-count">{unreadSupportCount}</span>
            )}
          </button>

          {/* Chat / Messages Icon */}
          <Link
            to="/admin/messages"
            className="ud-icon-circle-btn"
            title="Support Messages"
          >
            <img src={messageIconImg} alt="Messages" className="ud-header-action-icon" />
            {unreadSupportCount > 0 && (
              <span className="ud-badge-count">{unreadSupportCount}</span>
            )}
          </Link>

          {/* Profile Pill with Dropdown */}
          <div className="ud-user-pill-wrap" ref={profileDropdownRef} style={{ position: 'relative' }}>
            <button
              type="button"
              className="ud-user-pill"
              onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
              title="Admin Profile"
            >
              <img src={adminAvatar} alt="Admin" className="ud-user-pill-avatar" />
              <div className="ud-user-pill-info">
                <span className="ud-user-pill-name">{adminName}</span>
                <span className="ud-user-pill-role">{adminRole}</span>
              </div>
            </button>

            {profileDropdownOpen && (
              <div className="ud-profile-dropdown">
                <div className="ud-profile-dropdown-user-block">
                  <img src={adminAvatar} alt="" className="ud-profile-dropdown-avatar" />
                  <div className="ud-profile-dropdown-meta">
                    <span className="ud-profile-dropdown-name">{adminName}</span>
                    <span className="ud-profile-dropdown-role">{adminRole}</span>
                    <span className="ud-profile-dropdown-email">{adminInfo.email || 'admin@fortaa.com'}</span>
                  </div>
                </div>
                <div className="ud-profile-dropdown-divider" />
                <button
                  type="button"
                  className="ud-profile-dropdown-btn"
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    window.location.href = '/dashboard';
                  }}
                >
                  <span className="ud-dropdown-icon">🏠</span>
                  <span>User Website</span>
                </button>
                <button
                  type="button"
                  className="ud-profile-dropdown-btn logout-btn"
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    localStorage.removeItem('fortaa_admin');
                    localStorage.removeItem('fortaa_admin_token');
                    window.location.href = '/admin/login';
                  }}
                >
                  <span className="ud-dropdown-icon"><FiLogOut size={16} /></span>
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ───────────────── MAIN WRAPPER (SIDEBAR + CONTENT) ───────────────── */}
      <div className="adm-main-wrapper">
        {/* ───────────────── LEFT SIDEBAR (Width 265px, matching AdminDashboard) ───────────────── */}
        <aside className={`adm-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
          <nav className="adm-nav">
            {/* 1. Dashboard */}
            <Link
              to="/admin"
              className="adm-nav-item"
              onClick={() => setMobileMenuOpen(false)}
            >
              <span className="adm-nav-icon"><FiHome size={18} /></span>
              <span className="adm-nav-label">Dashboard</span>
            </Link>

            {/* 2. Website Management */}
            <div className="adm-nav-group">
              <button
                type="button"
                className="adm-nav-group-header"
                onClick={() => toggleSection('website')}
              >
                <div className="adm-nav-gh-left">
                  <span className="adm-nav-icon"><FiGlobe size={16} /></span>
                  <span className="adm-nav-label">Website Management</span>
                </div>
                <span className={`adm-chevron ${openSections.website ? 'open' : ''}`}>
                  <FiChevronDown size={13} />
                </span>
              </button>
              {openSections.website && (
                <div className="adm-nav-sublist">
                  <a href="#pages" className="adm-nav-sublink"><span className="adm-sub-dot" /> Pages</a>
                  <a href="#sections" className="adm-nav-sublink"><span className="adm-sub-dot" /> Sections</a>
                  <a href="#banners" className="adm-nav-sublink"><span className="adm-sub-dot" /> Banners</a>
                  <a href="#menus" className="adm-nav-sublink"><span className="adm-sub-dot" /> Menus</a>
                </div>
              )}
            </div>

            {/* 3. Company Management */}
            <div className="adm-nav-group">
              <button
                type="button"
                className="adm-nav-group-header"
                onClick={() => toggleSection('company')}
              >
                <div className="adm-nav-gh-left">
                  <span className="adm-nav-icon"><FiBriefcase size={16} /></span>
                  <span className="adm-nav-label">Company Management</span>
                </div>
                <span className={`adm-chevron ${openSections.company ? 'open' : ''}`}>
                  <FiChevronDown size={13} />
                </span>
              </button>
              {openSections.company && (
                <div className="adm-nav-sublist">
                  <a href="#companies" className="adm-nav-sublink"><FiBriefcase size={14} className="adm-sub-icon" /> Companies</a>
                  <a href="#categories" className="adm-nav-sublink"><FiLayers size={14} className="adm-sub-icon" /> Categories</a>
                  <Link to="/admin/leaders" className="adm-nav-sublink"><FiUsers size={14} className="adm-sub-icon" /> Leaders</Link>
                  <a href="#products" className="adm-nav-sublink"><FiPackage size={14} className="adm-sub-icon" /> Products</a>
                  <Link to="/admin/opportunities" className="adm-nav-sublink"><FiTrendingUp size={14} className="adm-sub-icon" /> Opportunities</Link>
                </div>
              )}
            </div>

            {/* 4. Content Management */}
            <div className="adm-nav-group">
              <button
                type="button"
                className="adm-nav-group-header"
                onClick={() => toggleSection('content')}
              >
                <div className="adm-nav-gh-left">
                  <span className="adm-nav-icon"><FiFileText size={16} /></span>
                  <span className="adm-nav-label">Content Management</span>
                </div>
                <span className={`adm-chevron ${openSections.content ? 'open' : ''}`}>
                  <FiChevronDown size={13} />
                </span>
              </button>
              {openSections.content && (
                <div className="adm-nav-sublist">
                  <a href="#news" className="adm-nav-sublink"><FiFileText size={14} className="adm-sub-icon" /> News</a>
                  <a href="#events" className="adm-nav-sublink"><FiCalendar size={14} className="adm-sub-icon" /> Events</a>
                  <a href="#promotions" className="adm-nav-sublink"><FiTag size={14} className="adm-sub-icon" /> Promotions</a>
                </div>
              )}
            </div>

            {/* 5. User Management (Active Group on this page) */}
            <div className="adm-nav-group">
              <button
                type="button"
                className="adm-nav-group-header"
                onClick={() => toggleSection('user')}
              >
                <div className="adm-nav-gh-left">
                  <span className="adm-nav-icon"><FiUser size={16} /></span>
                  <span className="adm-nav-label">User Management</span>
                </div>
                <span className={`adm-chevron ${openSections.user ? 'open' : ''}`}>
                  <FiChevronDown size={13} />
                </span>
              </button>
              {openSections.user && (
                <div className="adm-nav-sublist">
                  <Link to="/admin/users" className="adm-nav-sublink active">
                    <FiUser size={14} className="adm-sub-icon" /> User
                  </Link>
                  <Link to="/admin/messages" className="adm-nav-sublink">
                    <FiMessageSquare size={14} className="adm-sub-icon" /> Messages
                  </Link>
                  <button
                    type="button"
                    className="adm-nav-sublink"
                    onClick={() => {
                      setAccountTypesModalOpen(true);
                      setMobileMenuOpen(false);
                    }}
                  >
                    <FiLayers size={14} className="adm-sub-icon" /> Account Types
                  </button>
                  <a href="#roles" className="adm-nav-sublink">
                    <FiShield size={14} className="adm-sub-icon" /> Roles &amp; Permission
                  </a>
                </div>
              )}
            </div>

            {/* 6. Marketing */}
            <div className="adm-nav-group">
              <button
                type="button"
                className="adm-nav-group-header"
                onClick={() => toggleSection('marketing')}
              >
                <div className="adm-nav-gh-left">
                  <span className="adm-nav-icon"><FiTarget size={16} /></span>
                  <span className="adm-nav-label">Marketing</span>
                </div>
                <span className={`adm-chevron ${openSections.marketing ? 'open' : ''}`}>
                  <FiChevronDown size={13} />
                </span>
              </button>
              {openSections.marketing && (
                <div className="adm-nav-sublist">
                  <a href="#leads" className="adm-nav-sublink"><FiUsers size={14} className="adm-sub-icon" /> Leads</a>
                  <a href="#campaign" className="adm-nav-sublink"><FiVolume2 size={14} className="adm-sub-icon" /> Campaign</a>
                  <a href="#templates" className="adm-nav-sublink"><FiMail size={14} className="adm-sub-icon" /> Email Templates</a>
                  <button
                    type="button"
                    className="adm-nav-sublink"
                    style={{ background: 'none', border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer' }}
                    onClick={() => {
                      setReferralPayoutsOpen(true);
                      setMobileMenuOpen(false);
                    }}
                  >
                    <FiGift size={14} className="adm-sub-icon" /> Refer &amp; Earn Payouts
                  </button>
                  <button
                    type="button"
                    className="adm-nav-sublink"
                    style={{ background: 'none', border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer' }}
                    onClick={() => {
                      setAdManagerOpen(true);
                      setMobileMenuOpen(false);
                    }}
                  >
                    <FiTrendingUp size={14} className="adm-sub-icon" /> Google Ads &amp; Monetization
                  </button>
                </div>
              )}
            </div>

            {/* 7. Settings */}
            <div className="adm-nav-group">
              <button
                type="button"
                className="adm-nav-group-header"
                onClick={() => toggleSection('settings')}
              >
                <div className="adm-nav-gh-left">
                  <span className="adm-nav-icon"><FiSettings size={16} /></span>
                  <span className="adm-nav-label">Settings</span>
                </div>
                <span className={`adm-chevron ${openSections.settings ? 'open' : ''}`}>
                  <FiChevronDown size={13} />
                </span>
              </button>
              {openSections.settings && (
                <div className="adm-nav-sublist">
                  <a href="#gen-settings" className="adm-nav-sublink"><FiSettings size={14} className="adm-sub-icon" /> General Settings</a>
                  <a href="#seo" className="adm-nav-sublink"><FiSearch size={14} className="adm-sub-icon" /> SEO Settings</a>
                  <a href="#logs" className="adm-nav-sublink"><FiList size={14} className="adm-sub-icon" /> System Logs</a>
                </div>
              )}
            </div>
          </nav>

          {/* Bottom Sidebar Fortaa Brand Card (Figma: 146x36px, radius 5px) */}
          <div className="adm-sidebar-bottom-card">
            <Link to="/admin" className="adm-s-bottom-link">
              <img src={logoIconImg} alt="Fortaa" className="adm-s-bottom-icon" />
              <div className="adm-s-bottom-col">
                <img src={logoTextImg} alt="FORTAA" className="adm-s-bottom-word" />
                <span className="adm-s-bottom-tagline">Discover, easy and Grow</span>
              </div>
            </Link>
          </div>
        </aside>

        {/* ── DASHBOARD BODY CONTENT ── */}
        <main className="adm-content aud-content-body">
          {/* Title & Actions Row */}
          <div className="adm-page-title-row aud-title-row">
            <div>
              <h1 className="adm-title">User Dashboard</h1>
              <p className="adm-subtitle">Welcome back, Admin! here's what's happening on your platform today.</p>
            </div>
            <div className="aud-title-actions">
              <div className="adm-date-badge aud-date-badge">
                <FiCalendar size={13} style={{ color: '#475569' }} />
                <span>{liveClock.dateStr} &nbsp;|&nbsp; Last updated: {liveClock.timeStr}</span>
              </div>
              <Link to="/" className="aud-btn-view-website">
                View Website <FiExternalLink size={12} style={{ marginLeft: 4 }} />
              </Link>
            </div>
          </div>

          {/* ── ROW 1: 5 STAT CARDS (Figma Frame 151) ── */}
          <div className="aud-stats-5-row">
            {statCardsData.map((card, idx) => (
              <div
                key={idx}
                className="aud-stat-card-f151"
                style={{ backgroundColor: card.cardBg }}
              >
                {/* Left: Circular icon (Frame 152: 55x55, radius 50px) */}
                <div
                  className="aud-stat-icon-circle-f152"
                  style={{ backgroundColor: card.circleBg }}
                >
                  {card.icon}
                </div>

                {/* Right: Info Col */}
                <div className="aud-stat-info-f151">
                  <span className="aud-stat-title-f151">{card.title}</span>
                  <div className="aud-stat-number-f151">{card.value}</div>
                  <div className="aud-stat-trend-f151">
                    <span className={card.trendUp ? 'trend-up-green' : 'trend-down-red'}>
                      {card.trendUp ? '↑ ' : '↓ '}
                      {card.trend}
                    </span>
                  </div>
                  <span className="aud-stat-vs-f151">{card.subLabel || 'live database'}</span>
                </div>
              </div>
            ))}
          </div>

          {/* ── ROW 2: USER REGISTRATION OVERVIEW (Frame 156) & USER DISTRIBUTION (Frame 130) ── */}
          <div className="aud-charts-row">
            {/* Left: User Registration Overview Area Chart (Frame 156) */}
            <div className="aud-card-f156">
              <div className="aud-f156-header">
                <h3 className="aud-f156-title">User Registration Overview</h3>
                <div className="aud-f156-dropdown-wrap" ref={timeDropdownRef}>
                  <button
                    type="button"
                    className="aud-f156-dropdown-pill"
                    onClick={() => setTimeDropdownOpen((prev) => !prev)}
                  >
                    <span>{timeRange}</span>
                    <FiChevronDown
                      size={14}
                      color="#232356"
                      style={{
                        transform: timeDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.18s ease',
                      }}
                    />
                  </button>
                  {timeDropdownOpen && (
                    <div className="aud-f156-dropdown-menu">
                      {['Last 7 Days', 'Last 30 Days', 'Last 3 Month'].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          className={`aud-f156-dropdown-item ${timeRange === opt ? 'active' : ''}`}
                          onClick={() => {
                            setTimeRange(opt);
                            setHoveredRegIdx(null);
                            setTimeDropdownOpen(false);
                          }}
                        >
                          <span>{opt}</span>
                          {timeRange === opt && <FiCheckCircle size={13} />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Dynamic Real Chart Graphic Area */}
              {(() => {
                const regChart = buildAreaChartGeometry(regSeries, { bottomY: 180, topY: 14, padX: 28 });
                const activeIdx =
                  hoveredRegIdx !== null && regChart.coords[hoveredRegIdx]
                    ? hoveredRegIdx
                    : Math.max(0, regChart.coords.length - 1);
                const activePt = regChart.coords[activeIdx] || { x: 325, y: 180, label: 'Today', value: 0, newCount: 0 };
                const leftPct = Math.min(72, Math.max(12, (activePt.x / 650) * 100));
                const topPct = Math.min(62, Math.max(6, (activePt.y / 190) * 100 - 18));

                return (
                  <div className="aud-f156-chart-area">
                    <div className="aud-f156-y-axis">
                      {regChart.yTicks.map((tick, tIdx) => (
                        <span key={tIdx}>{tick}</span>
                      ))}
                    </div>

                    <div className="aud-f156-svg-container" style={{ position: 'relative' }}>
                      <div className="adm-chart-tooltip" style={{ left: `${leftPct}%`, top: `${topPct}%` }}>
                        <span className="tooltip-date">{activePt.label}</span>
                        <span className="tooltip-val">
                          Total Users: <strong>{Number(activePt.value || 0).toLocaleString('en-IN')}</strong>
                          {Number(activePt.newCount || 0) > 0 ? ` (+${activePt.newCount} new)` : ''}
                        </span>
                      </div>

                      <svg viewBox="0 0 650 190" className="aud-f156-svg" preserveAspectRatio="none">
                        <defs>
                          <linearGradient id="userRegGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#9E04C3" stopOpacity="0.34" />
                            <stop offset="60%" stopColor="#C875DC" stopOpacity="0.22" />
                            <stop offset="100%" stopColor="#F3E8FF" stopOpacity="0.06" />
                          </linearGradient>
                        </defs>

                        <rect x="0" y="10" width="650" height="170" fill="none" stroke="#CBD5E1" strokeWidth="1" />

                        {[10, 44, 78, 112, 146, 180].map((gy) => (
                          <line key={gy} x1="0" y1={gy} x2="650" y2={gy} stroke="#E2E8F0" strokeWidth="1" />
                        ))}

                        {regChart.coords.map((pt, idx) => (
                          <line key={idx} x1={pt.x} y1="10" x2={pt.x} y2="180" stroke="#E2E8F0" strokeWidth="1" />
                        ))}

                        <path d={regChart.areaPath} fill="url(#userRegGrad)" />
                        <path d={regChart.linePath} fill="none" stroke="#9E04C3" strokeWidth="2.5" />

                        {regChart.coords.map((pt, idx) => (
                          <circle
                            key={idx}
                            cx={pt.x}
                            cy={pt.y}
                            r={idx === activeIdx ? 5.5 : 4}
                            fill="#9E04C3"
                            stroke={idx === activeIdx ? '#FFFFFF' : 'none'}
                            strokeWidth={idx === activeIdx ? 1.5 : 0}
                            style={{ cursor: 'pointer' }}
                            onMouseEnter={() => setHoveredRegIdx(idx)}
                            onClick={() => setHoveredRegIdx(idx)}
                          />
                        ))}
                      </svg>

                      <div className="aud-f156-x-axis">
                        {regChart.coords.map((pt, idx) => (
                          <span key={idx}>{pt.label}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Legend Row at bottom */}
              <div className="aud-f156-legend">
                <div className="aud-f156-leg-item">
                  <span className="aud-f156-leg-dot" style={{ backgroundColor: '#9E04C3' }}></span>
                  <span className="aud-f156-leg-text">Total Registration ({dbStats.totalUsers})</span>
                </div>
                <div className="aud-f156-leg-item">
                  <span className="aud-f156-leg-dot" style={{ backgroundColor: '#03B44D' }}></span>
                  <span className="aud-f156-leg-text">Active ({dbStats.approvedUsers})</span>
                </div>
                <div className="aud-f156-leg-item">
                  <span className="aud-f156-leg-dot" style={{ backgroundColor: '#F0D04F' }}></span>
                  <span className="aud-f156-leg-text">Pending ({dbStats.pendingApprovals})</span>
                </div>
                <div className="aud-f156-leg-item">
                  <span className="aud-f156-leg-dot" style={{ backgroundColor: '#F4373A' }}></span>
                  <span className="aud-f156-leg-text">Suspended ({dbStats.rejectedUsers})</span>
                </div>
              </div>
            </div>

            {/* Right: User Distribution Donut Chart (Real Postgres Distribution) */}
            {(() => {
              const radius = 48;
              const circumference = 2 * Math.PI * radius;
              const distTotal = userDist.reduce((acc, d) => acc + Number(d.count || 0), 0);
              const donutSegments = userDist.reduce((acc, seg) => {
                const segLen = distTotal > 0 ? (Number(seg.count || 0) / distTotal) * circumference : 0;
                const prevOffset = acc.length > 0 ? acc[acc.length - 1].nextOffset : 0;
                acc.push({
                  ...seg,
                  dashArray: `${segLen} ${circumference}`,
                  dashOffset: -prevOffset,
                  nextOffset: prevOffset + segLen,
                });
                return acc;
              }, []);

              return (
                <div className="aud-card-f130">
                  <div className="aud-f130-header">
                    <h3 className="aud-f130-title">User Distribution</h3>
                  </div>

                  <div className="aud-f130-body">
                    {/* Dynamic SVG Donut Ring */}
                    <div className="aud-f130-donut-wrap">
                      <svg viewBox="0 0 140 140" className="aud-f130-donut-svg">
                        <circle cx="70" cy="70" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="18" />
                        {distTotal > 0 &&
                          donutSegments.map((seg, sIdx) => (
                            <circle
                              key={sIdx}
                              cx="70"
                              cy="70"
                              r={radius}
                              fill="none"
                              stroke={seg.color || '#954FF0'}
                              strokeWidth="18"
                              strokeDasharray={seg.dashArray}
                              strokeDashoffset={seg.dashOffset}
                            />
                          ))}
                      </svg>
                      <div className="aud-f130-center-text">
                        <span className="aud-f130-center-val">{dbStats.totalUsers}</span>
                        <span className="aud-f130-center-sub">Total Users</span>
                      </div>
                    </div>

                    {/* Real Donut Legend */}
                    <div className="aud-f130-legend">
                      {userDist.length > 0 ? (
                        userDist.map((seg, sIdx) => (
                          <div key={sIdx} className="aud-f130-leg-row">
                            <span className="aud-f130-leg-dot" style={{ backgroundColor: seg.color || '#954FF0' }}></span>
                            <span className="aud-f130-leg-name">{seg.label}</span>
                            <span className="aud-f130-leg-pct">{seg.pct}%</span>
                            <span className="aud-f130-leg-count">{Number(seg.count || 0).toLocaleString('en-IN')}</span>
                          </div>
                        ))
                      ) : (
                        <div style={{ color: '#64748B', fontSize: 13 }}>No user distribution data yet</div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* ── ROW 3: RECENT REGISTERED USERS TABLE (Strictly 6 Users, Frame 175) ── */}
          <div className="aud-card-f175">
            <div className="aud-f175-header">
              <div className="aud-f175-title-wrap">
                <h3 className="aud-f175-title">Recent Registered Users</h3>
              </div>
              <button
                type="button"
                className="aud-btn-view-all-pill"
                onClick={() => setShowAllUsersModal(true)}
              >
                View All →
              </button>
            </div>

            <div className="aud-f175-table-wrap">
              <table className="aud-f175-table">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>#</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Registered On</th>
                    <th style={{ width: 110, textAlign: 'center' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {displayUsers.map((user, idx) => {
                    const statusClass =
                      user.status === 'Approved'
                        ? 'status-approved'
                        : user.status === 'Pending'
                        ? 'status-pending'
                        : 'status-followup';

                    return (
                      <tr key={user.id || idx} className="aud-f175-row">
                        <td className="aud-td-num">{idx + 1}</td>
                        <td className="aud-td-name">
                          <span className="aud-f175-name">{user.name}</span>
                        </td>
                        <td className="aud-td-email">{user.email}</td>
                        <td className="aud-td-phone">{user.phone}</td>
                        <td className="aud-td-type">{user.type}</td>
                        <td>
                          <span className={`aud-f175-badge ${statusClass}`}>
                            {user.status}
                          </span>
                        </td>
                        <td className="aud-td-date">{user.registeredOn}</td>
                        <td className="aud-td-actions">{renderUserActionButtons(user)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── ROW 4: 3-COLUMN BOTTOM GRID (Latest Posts, Recent Activities, Platform Statistics) ── */}
          <div className="aud-row-bottom-grid">
            {/* 1. Latest Posts (Frame 176) */}
            <div className="aud-card aud-mini-grid-card aud-card-f176">
              <div className="aud-card-header">
                <h4 className="aud-mini-title">Latest Posts</h4>
                <a href="#posts" className="aud-btn-view-all-pill">View All →</a>
              </div>
              <div className="aud-table-wrap">
                <table className="aud-bottom-table aud-capsule-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Author</th>
                      <th>Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {latestPosts.length > 0 ? (
                      latestPosts.slice(0, 4).map((post, i) => (
                        <tr key={post.id || i} className="aud-b-capsule-row">
                          <td className="aud-td-title" title={post.title}>{post.title}</td>
                          <td className="aud-td-sub">{post.category}</td>
                          <td className="aud-td-sub" title={post.author}>{post.author}</td>
                          <td className="aud-td-sub" title={post.publishedOn}>{post.publishedOn}</td>
                          <td>
                            <span className="aud-badge-published">{post.status || 'Published'}</span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: '#64748B', padding: 14 }}>
                          No posts published yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 2. Recent Events (Real from DB) */}
            <div className="aud-card aud-mini-grid-card aud-card-f177">
              <div className="aud-card-header">
                <h4 className="aud-mini-title">Recent Activities</h4>
                <Link to="/events" className="aud-btn-view-all-pill">View All →</Link>
              </div>
              <div className="aud-table-wrap">
                <table className="aud-bottom-table aud-capsule-table">
                  <thead>
                    <tr>
                      <th>Event Name</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentEvents.length > 0 ? (
                      recentEvents.slice(0, 4).map((ev, i) => {
                        const evDate = ev.date && ev.month ? `${ev.date} ${ev.month}` : (ev.date || 'Upcoming');
                        const isLive = ev.type === 'Online' || ev.type === 'live';
                        return (
                          <tr key={ev.id || i} className="aud-b-capsule-row">
                            <td className="aud-td-title">{ev.title || ev.name}</td>
                            <td className="aud-td-sub">{evDate}</td>
                            <td>
                              <span className="aud-badge-upcoming">{isLive ? 'Live' : 'Upcoming'}</span>
                            </td>
                            <td className="aud-td-actions">
                              <div className="aud-action-icons-wrap">
                                <Link to="/events" className="aud-action-btn" title="View Events">
                                  <FiEye size={14} color="#232356" />
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', color: '#64748B', padding: 14 }}>
                          No upcoming events
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Platform Statistics (Real Postgres Numbers) */}
            <div className="aud-card aud-platform-stats-bottom-card aud-card-f163">
              <div className="aud-card-header">
                <h4 className="aud-mini-title">Platform Statistics</h4>
              </div>
              <div className="aud-ps-bottom-grid">
                {/* Unique Visitors / Visits */}
                <div className="aud-ps-b-item">
                  <div className="aud-ps-b-icon-wrap" style={{ background: '#F2F0F7' }}>
                    <FiUsers size={18} color="#6326AE" />
                  </div>
                  <div className="aud-ps-b-meta">
                    <span className="aud-ps-b-label">Website &amp; Opp Visits</span>
                    <div className="aud-ps-b-val-row">
                      <span className="aud-ps-b-val">{Number(platformStats.websiteVisitors || 0).toLocaleString('en-IN')}</span>
                      <span className="aud-ps-b-trend">Real DB</span>
                    </div>
                  </div>
                </div>

                {/* Total Page / Content Views */}
                <div className="aud-ps-b-item">
                  <div className="aud-ps-b-icon-wrap" style={{ background: '#D8EFFD' }}>
                    <FiEye size={18} color="#00A6F4" />
                  </div>
                  <div className="aud-ps-b-meta">
                    <span className="aud-ps-b-label">Total Content Views</span>
                    <div className="aud-ps-b-val-row">
                      <span className="aud-ps-b-val">{Number(platformStats.totalPageViews || 0).toLocaleString('en-IN')}</span>
                      <span className="aud-ps-b-trend">{platformStats.conversionRate || '0%'}</span>
                    </div>
                  </div>
                </div>

                {/* Active Campaigns */}
                <div className="aud-ps-b-item">
                  <div className="aud-ps-b-icon-wrap" style={{ background: '#FCEFD9' }}>
                    <FiTarget size={18} color="#F59E0B" />
                  </div>
                  <div className="aud-ps-b-meta">
                    <span className="aud-ps-b-label">Active Campaigns</span>
                    <div className="aud-ps-b-val-row">
                      <span className="aud-ps-b-val">{Number(platformStats.activeCampaigns || 0).toLocaleString('en-IN')}</span>
                      <span className="aud-ps-b-trend">Sponsored Ads</span>
                    </div>
                  </div>
                </div>

                {/* Media Uploads */}
                <div className="aud-ps-b-item">
                  <div className="aud-ps-b-icon-wrap" style={{ background: '#F3EEF3' }}>
                    <FiLayers size={18} color="#8637EF" />
                  </div>
                  <div className="aud-ps-b-meta">
                    <span className="aud-ps-b-label">Media Uploads</span>
                    <div className="aud-ps-b-val-row">
                      <span className="aud-ps-b-val">{Number(platformStats.totalMediaUploads || 0).toLocaleString('en-IN')}</span>
                      <span className="aud-ps-b-trend">Posts &amp; Stories</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* ───────────────── ALL USERS POPUP MODAL ───────────────── */}
      {showAllUsersModal && (
        <div className="aud-modal-overlay" onClick={() => setShowAllUsersModal(false)}>
          <div className="aud-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="aud-modal-header">
              <div className="aud-modal-header-left">
                <h3 className="aud-modal-title">All Registered Users</h3>
                <span className="aud-modal-count-badge">{allUsersList.length} Total Users</span>
              </div>
              <div className="aud-modal-header-right">
                <div className="aud-modal-search-wrap">
                  <FiSearch size={14} color="#64748B" />
                  <input
                    type="text"
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    placeholder="Search user name, email, phone..."
                    className="aud-modal-search-input"
                    autoFocus
                  />
                </div>
                <button
                  type="button"
                  className="aud-modal-close-btn"
                  onClick={() => setShowAllUsersModal(false)}
                  title="Close Modal"
                >
                  <FiX size={20} />
                </button>
              </div>
            </div>

            <div className="aud-modal-body">
              <table className="aud-f175-table aud-modal-table">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>#</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Registered On</th>
                    <th style={{ width: 110, textAlign: 'center' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredModalUsers.length > 0 ? (
                    filteredModalUsers.map((user, idx) => {
                      const statusClass =
                        user.status === 'Approved'
                          ? 'status-approved'
                          : user.status === 'Pending'
                          ? 'status-pending'
                          : 'status-followup';

                      return (
                        <tr key={user.id || idx} className="aud-f175-row">
                          <td className="aud-td-num">{idx + 1}</td>
                          <td className="aud-td-name">
                            <span className="aud-f175-name">{user.name}</span>
                          </td>
                          <td className="aud-td-email">{user.email}</td>
                          <td className="aud-td-phone">{user.phone}</td>
                          <td className="aud-td-type">{user.type}</td>
                          <td>
                            <span className={`aud-f175-badge ${statusClass}`}>
                              {user.status}
                            </span>
                          </td>
                          <td className="aud-td-date">{user.registeredOn}</td>
                          <td className="aud-td-actions">{renderUserActionButtons(user)}</td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '30px', color: '#64748B' }}>
                        No users match "{modalSearch}"
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Admin Signup Account Types Manager Modal */}
      <AdminAccountTypesModal
        isOpen={accountTypesModalOpen}
        onClose={() => setAccountTypesModalOpen(false)}
      />

      {/* Admin Refer & Earn Commission & Payouts Modal */}
      <AdminReferralPayoutsModal
        isOpen={referralPayoutsOpen}
        onClose={() => setReferralPayoutsOpen(false)}
      />

      {/* Admin Google Ads & Monetization Control Center Modal */}
      <AdminAdManagerModal
        isOpen={adManagerOpen}
        onClose={() => setAdManagerOpen(false)}
      />

      {/* ───────────────── FLOATING ROW MORE-OPTIONS MENU ───────────────── */}
      {rowMenu?.user && (
        <div
          ref={rowMenuRef}
          className="aud-row-menu"
          style={{ top: rowMenu.top, left: rowMenu.left }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="aud-row-menu-item"
            onClick={() => {
              const target = rowMenu.user;
              setRowMenu(null);
              setViewUser(target);
            }}
          >
            <FiEye size={14} /> View Full Profile
          </button>
          <button
            type="button"
            className="aud-row-menu-item"
            onClick={() => openEditUserModal(rowMenu.user)}
          >
            <FiEdit size={14} /> Edit User Details
          </button>
          <Link
            to="/admin/leaders"
            className="aud-row-menu-item"
            onClick={() => setRowMenu(null)}
          >
            <FiAward size={14} /> Open Leaders Page
          </Link>
          <div className="aud-row-menu-divider" />
          <button
            type="button"
            className="aud-row-menu-item"
            onClick={() => handleToggleSuspendUser(rowMenu.user)}
          >
            {rowMenu.user.status === 'Suspended' ? (
              <>
                <FiCheckCircle size={14} color="#03B476" /> Activate Account
              </>
            ) : (
              <>
                <FiSlash size={14} color="#F59E0B" /> Suspend Account
              </>
            )}
          </button>
          <button
            type="button"
            className="aud-row-menu-item danger"
            onClick={() => {
              const target = rowMenu.user;
              setRowMenu(null);
              setDeleteTarget(target);
            }}
          >
            <FiTrash2 size={14} /> Delete User
          </button>
        </div>
      )}

      {/* ───────────────── VIEW USER PROFILE MODAL ───────────────── */}
      {viewUser && (
        <div className="aud-modal-overlay" onClick={() => setViewUser(null)}>
          <div className="aud-modal-content aud-small-modal" onClick={(e) => e.stopPropagation()}>
            <div className="aud-modal-header">
              <div className="aud-modal-header-left">
                <h3 className="aud-modal-title">{viewUser.name}</h3>
                <span className="aud-modal-count-badge">{viewUser.status}</span>
              </div>
              <button
                type="button"
                className="aud-modal-close-btn"
                onClick={() => setViewUser(null)}
                title="Close"
              >
                <FiX size={20} />
              </button>
            </div>
            <div className="aud-modal-body">
              <div className="aud-user-detail-grid">
                <div className="aud-detail-field">
                  <span className="aud-detail-label">Member ID</span>
                  <span className="aud-detail-val">{viewUser.memberId || `#${viewUser.id}`}</span>
                </div>
                <div className="aud-detail-field">
                  <span className="aud-detail-label">Email</span>
                  <span className="aud-detail-val">{viewUser.email || '-'}</span>
                </div>
                <div className="aud-detail-field">
                  <span className="aud-detail-label">Phone</span>
                  <span className="aud-detail-val">{viewUser.phone || '-'}</span>
                </div>
                <div className="aud-detail-field">
                  <span className="aud-detail-label">Account / Type</span>
                  <span className="aud-detail-val">{viewUser.type || viewUser.accountType || '-'}</span>
                </div>
                <div className="aud-detail-field">
                  <span className="aud-detail-label">Company / Brand</span>
                  <span className="aud-detail-val">{viewUser.company_brand || '-'}</span>
                </div>
                <div className="aud-detail-field">
                  <span className="aud-detail-label">Location</span>
                  <span className="aud-detail-val">{viewUser.location || '-'}</span>
                </div>
                <div className="aud-detail-field">
                  <span className="aud-detail-label">Role &amp; Leader Status</span>
                  <span className="aud-detail-val">
                    {viewUser.role || 'user'} / {viewUser.leader_status || 'none'}
                  </span>
                </div>
                <div className="aud-detail-field">
                  <span className="aud-detail-label">Registered On</span>
                  <span className="aud-detail-val">{viewUser.registeredOn || '-'}</span>
                </div>
              </div>
              <div className="aud-modal-footer">
                <button type="button" className="aud-btn-secondary" onClick={() => setViewUser(null)}>
                  Close
                </button>
                <button type="button" className="aud-btn-primary" onClick={() => openEditUserModal(viewUser)}>
                  Edit User
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────── EDIT USER MODAL ───────────────── */}
      {editUser && (
        <div className="aud-modal-overlay" onClick={() => setEditUser(null)}>
          <div className="aud-modal-content aud-small-modal" onClick={(e) => e.stopPropagation()}>
            <div className="aud-modal-header">
              <div className="aud-modal-header-left">
                <h3 className="aud-modal-title">Edit User</h3>
                <span className="aud-modal-count-badge">{editUser.email}</span>
              </div>
              <button
                type="button"
                className="aud-modal-close-btn"
                onClick={() => setEditUser(null)}
                title="Close"
              >
                <FiX size={20} />
              </button>
            </div>
            <form className="aud-modal-body" onSubmit={handleSaveEditUser}>
              <div className="aud-edit-form-grid">
                <div className="aud-form-group">
                  <label className="aud-form-label">Full Name</label>
                  <input
                    type="text"
                    className="aud-form-input"
                    value={editForm.name}
                    onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                    required
                  />
                </div>
                <div className="aud-form-group">
                  <label className="aud-form-label">Mobile Number</label>
                  <input
                    type="text"
                    className="aud-form-input"
                    value={editForm.mobile_number}
                    onChange={(e) => setEditForm((p) => ({ ...p, mobile_number: e.target.value }))}
                    placeholder="e.g. 9876543210"
                  />
                </div>
                <div className="aud-form-group">
                  <label className="aud-form-label">Designation / Type</label>
                  <input
                    type="text"
                    className="aud-form-input"
                    value={editForm.designation}
                    onChange={(e) => setEditForm((p) => ({ ...p, designation: e.target.value }))}
                    placeholder="e.g. Diamond Leader"
                  />
                </div>
                <div className="aud-form-group">
                  <label className="aud-form-label">Account Type</label>
                  <input
                    type="text"
                    className="aud-form-input"
                    value={editForm.account_type}
                    onChange={(e) => setEditForm((p) => ({ ...p, account_type: e.target.value }))}
                  />
                </div>
                <div className="aud-form-group">
                  <label className="aud-form-label">Company / Brand</label>
                  <input
                    type="text"
                    className="aud-form-input"
                    value={editForm.company_brand}
                    onChange={(e) => setEditForm((p) => ({ ...p, company_brand: e.target.value }))}
                  />
                </div>
                <div className="aud-form-group">
                  <label className="aud-form-label">Location</label>
                  <input
                    type="text"
                    className="aud-form-input"
                    value={editForm.location}
                    onChange={(e) => setEditForm((p) => ({ ...p, location: e.target.value }))}
                    placeholder="City, Country"
                  />
                </div>
                <div className="aud-form-group">
                  <label className="aud-form-label">Account Status (Role)</label>
                  <select
                    className="aud-form-select"
                    value={editForm.role}
                    onChange={(e) => setEditForm((p) => ({ ...p, role: e.target.value }))}
                    disabled={String(editUser.role || '').toLowerCase() === 'admin'}
                  >
                    <option value="user">Active (User)</option>
                    <option value="leader">Leader</option>
                    <option value="suspended">Suspended</option>
                    {String(editUser.role || '').toLowerCase() === 'admin' && (
                      <option value="admin">Super Admin</option>
                    )}
                  </select>
                </div>
                <div className="aud-form-group">
                  <label className="aud-form-label">Leader Verification</label>
                  <select
                    className="aud-form-select"
                    value={editForm.leader_status}
                    onChange={(e) => setEditForm((p) => ({ ...p, leader_status: e.target.value }))}
                  >
                    <option value="none">None</option>
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              </div>
              <div className="aud-modal-footer">
                <button type="button" className="aud-btn-secondary" onClick={() => setEditUser(null)}>
                  Cancel
                </button>
                <button type="submit" className="aud-btn-primary" disabled={savingUser}>
                  {savingUser ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ───────────────── DELETE USER CONFIRMATION MODAL ───────────────── */}
      {deleteTarget && (
        <div className="aud-modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="aud-modal-content aud-small-modal" onClick={(e) => e.stopPropagation()}>
            <div className="aud-modal-header">
              <div className="aud-modal-header-left">
                <h3 className="aud-modal-title">Delete User</h3>
              </div>
              <button
                type="button"
                className="aud-modal-close-btn"
                onClick={() => setDeleteTarget(null)}
                title="Close"
              >
                <FiX size={20} />
              </button>
            </div>
            <div className="aud-modal-body">
              <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.5 }}>
                Are you sure you want to permanently delete <strong>{deleteTarget.name}</strong> ({deleteTarget.email})?
              </p>
              <div className="aud-modal-footer">
                <button type="button" className="aud-btn-secondary" onClick={() => setDeleteTarget(null)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="aud-btn-primary"
                  style={{ background: '#DC2626' }}
                  disabled={savingUser}
                  onClick={handleConfirmDeleteUser}
                >
                  {savingUser ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
