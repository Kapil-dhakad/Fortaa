import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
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
  FiBarChart2,
  FiTarget,
  FiVolume2,
  FiMail,
  FiSearch,
  FiList,
  FiEye,
  FiMousePointer,
  FiPercent,
  FiHelpCircle,
  FiExternalLink,
  FiLayers,
  FiActivity,
  FiGift,
  FiMessageSquare,
} from 'react-icons/fi';
import '../../components/layout/UserNavigation.css';
import './AdminDashboard.css';

// Brand & icons
import logoIconImg from '../../assets/figma/logo_icon_img.png';
import logoTextImg from '../../assets/figma/logo_text_img.png';
import searchIconPurple from '../../assets/dashboard/search_icon_purple.png';

// Uploaded Assets
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import adminPromoMegaphone from '../../assets/dashboard/admin_promo_megaphone.png';
import adminPromoBars from '../../assets/dashboard/admin_promo_bars.png';
import bellIconImg from '../../assets/dashboard/bell-icon.png';
import messageIconImg from '../../assets/dashboard/message-icon.png';

// Admin Service
import {
  fetchAdminStats,
  fetchAdminRecentActivities,
  fetchAdminLatestUsers,
  fetchAdminTopCategories,
  fetchAdminLatestCompanies,
  fetchAdminRecentEvents,
  fetchAdminPlatformStats,
  fetchAdminOverviewCharts,
  buildAreaChartGeometry,
} from '../../services/admin.service';
import AdminAccountTypesModal from '../../components/admin/AdminAccountTypesModal';
import AdminReferralPayoutsModal from '../../components/admin/AdminReferralPayoutsModal';
import AdminAdManagerModal from '../../components/admin/AdminAdManagerModal';
import {
  fetchUnreadSupportCount,
  subscribeToAdminSupportEvents,
} from '../../services/support.service';

export default function AdminDashboard() {
  const [activeMenu, setActiveMenu] = useState('Dashboard');
  const [trafficTimeframe, setTrafficTimeframe] = useState('Last 7 Days');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Real Database States
  const [_loading, setLoading] = useState(true);
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);
  const [accountTypesModalOpen, setAccountTypesModalOpen] = useState(false);
  const [referralPayoutsOpen, setReferralPayoutsOpen] = useState(false);
  const [adManagerOpen, setAdManagerOpen] = useState(false);

  const loadUnreadSupport = useCallback(async () => {
    try {
      const count = await fetchUnreadSupportCount();
      setUnreadSupportCount(count);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    return subscribeToAdminSupportEvents({
      onNewQuery: () => setUnreadSupportCount((c) => c + 1),
      onUnreadCount: (count) => setUnreadSupportCount(count),
    });
  }, []);

  const [dbStats, setDbStats] = useState({
    totalUsers: 0,
    totalCompanies: 0,
    totalProducts: 0,
    totalEvents: 0,
    totalPosts: 0,
    totalStories: 0,
    activeStories: 0,
    totalGroups: 0,
    totalServiceProviders: 0,
    totalServiceOfferings: 0,
    totalServiceReviews: 0,
    totalOpportunities: 0,
    activeCampaigns: 0,
    totalAdEvents: 0,
    totalCommissions: 0,
    pendingPayouts: 0,
    unreadSupportCount: 0,
    newUsersThisMonth: 0,
    newCompaniesThisMonth: 0,
    newProductsThisMonth: 0,
    newEventsThisMonth: 0,
    usersGrowthPct: 0,
    companiesGrowthPct: 0,
    productsGrowthPct: 0,
    eventsGrowthPct: 0,
  });
  const [activities, setActivities] = useState([]);
  const [categories, setCategories] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [events, setEvents] = useState([]);
  const [latestUsers, setLatestUsers] = useState([]);
  const [trafficSeries, setTrafficSeries] = useState([]);
  const [hoveredTrafficIdx, setHoveredTrafficIdx] = useState(null);
  const [platformStats, setPlatformStats] = useState({
    totalPageViews: 0,
    totalClicks: 0,
    conversionRate: '0.0%',
    activeUsers: 0,
    totalAdEvents: 0,
  });

  // Collapsible sidebar accordion states
  const [openSections, setOpenSections] = useState({
    website: true,
    company: true,
    content: true,
    user: true,
    marketing: true,
    settings: true,
  });

  const toggleSection = (sectionKey) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  };

  // Load real data from backend on mount
  useEffect(() => {
    let isMounted = true;

    async function loadAllAdminData() {
      try {
        setLoading(true);
        const [
          statsRes,
          actRes,
          usersRes,
          catsRes,
          compsRes,
          evtsRes,
          platRes,
        ] = await Promise.all([
          fetchAdminStats(),
          fetchAdminRecentActivities(),
          fetchAdminLatestUsers(),
          fetchAdminTopCategories(),
          fetchAdminLatestCompanies(),
          fetchAdminRecentEvents(),
          fetchAdminPlatformStats(),
        ]);

        loadUnreadSupport();

        if (!isMounted) return;

        if (statsRes?.success && statsRes?.stats) {
          setDbStats((prev) => ({ ...prev, ...statsRes.stats }));
        }
        if (actRes?.success && Array.isArray(actRes.activities)) {
          setActivities(actRes.activities);
        }
        if (catsRes?.success && Array.isArray(catsRes.categories)) {
          setCategories(catsRes.categories);
        }
        if (compsRes?.success && Array.isArray(compsRes.companies)) {
          setCompanies(compsRes.companies);
        }
        if (evtsRes?.success && Array.isArray(evtsRes.events)) {
          setEvents(evtsRes.events);
        }
        if (usersRes?.success && Array.isArray(usersRes.users)) {
          setLatestUsers(usersRes.users);
        }
        if (platRes?.success && platRes?.platformStats) {
          setPlatformStats((prev) => ({ ...prev, ...platRes.platformStats }));
        }
      } catch (err) {
        console.error('Error loading admin data:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadAllAdminData();
    return () => {
      isMounted = false;
    };
  }, [loadUnreadSupport]);

  // Load dynamic chart series whenever timeframe changes
  useEffect(() => {
    let active = true;
    fetchAdminOverviewCharts(trafficTimeframe).then((res) => {
      if (active && res?.success && Array.isArray(res.trafficSeries)) {
        setTrafficSeries(res.trafficSeries);
        setHoveredTrafficIdx(null);
      }
    });
    return () => {
      active = false;
    };
  }, [trafficTimeframe]);

  // Format numbers nicely
  const formatNum = (n) => {
    if (n === undefined || n === null) return '0';
    return Number(n).toLocaleString('en-IN');
  };

  const formatTrend = (pct, added) => {
    if (pct > 0) return { text: `+${pct}%`, up: true, sub: `+${added} in 30d` };
    if (pct < 0) return { text: `${pct}%`, up: false, sub: `${added} in 30d` };
    return { text: `+${added}`, up: true, sub: 'in last 30d' };
  };

  const usersTrend = formatTrend(dbStats.usersGrowthPct, dbStats.newUsersThisMonth || 0);
  const compTrend = formatTrend(dbStats.companiesGrowthPct, dbStats.newCompaniesThisMonth || 0);
  const prodTrend = formatTrend(dbStats.productsGrowthPct, dbStats.newProductsThisMonth || 0);
  const eventTrend = formatTrend(dbStats.eventsGrowthPct, dbStats.newEventsThisMonth || 0);

  // Top 4 Stat Cards from real DB
  const statsCards = [
    {
      label: 'Total Users',
      value: formatNum(dbStats.totalUsers),
      trend: usersTrend.text,
      trendUp: usersTrend.up,
      trendLabel: usersTrend.sub,
      icon: <FiUsers size={18} />,
    },
    {
      label: 'Companies & Groups',
      value: formatNum(dbStats.totalCompanies),
      trend: compTrend.text,
      trendUp: compTrend.up,
      trendLabel: compTrend.sub,
      icon: <FiBriefcase size={18} />,
    },
    {
      label: 'Services & Opps',
      value: formatNum(dbStats.totalProducts),
      trend: prodTrend.text,
      trendUp: prodTrend.up,
      trendLabel: prodTrend.sub,
      icon: <FiPackage size={18} />,
    },
    {
      label: 'Total Events',
      value: formatNum(dbStats.totalEvents),
      trend: eventTrend.text,
      trendUp: eventTrend.up,
      trendLabel: eventTrend.sub,
      icon: <FiCalendar size={18} />,
    },
  ];

  // Profile Dropdown state
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const profileDropdownRef = useRef(null);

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

  useEffect(() => {
    function handleClickOutside(e) {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target)) {
        setProfileDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('fortaa_admin');
    localStorage.removeItem('fortaa_admin_token');
    window.location.href = '/admin/login';
  };

  const renderActivityIcon = (icon) => {
    if (typeof icon !== 'string') return icon;
    if (icon.includes('user') || icon === '👤') return <FiUser size={15} />;
    if (icon.includes('comp') || icon === '🏢') return <FiBriefcase size={15} />;
    if (icon.includes('event') || icon === '📅') return <FiCalendar size={15} />;
    if (icon.includes('prod') || icon === '📦') return <FiPackage size={15} />;
    if (icon.includes('story') || icon === '🎬') return <FiActivity size={15} />;
    if (icon.includes('post') || icon === '📝') return <FiFileText size={15} />;
    if (icon.includes('review') || icon === '⭐') return <FiTag size={15} />;
    if (icon.includes('support')) return <FiHelpCircle size={15} />;
    if (icon.includes('commission')) return <FiGift size={15} />;
    if (icon.includes('banner') || icon === '🖼️') return <FiLayers size={15} />;
    if (icon.includes('news') || icon === '📰') return <FiFileText size={15} />;
    if (icon.includes('lead') || icon === '🎯') return <FiTarget size={15} />;
    return <FiActivity size={15} />;
  };

  // Current formatted date
  const [currentDateTime] = useState(() => {
    const now = new Date();
    return {
      dateFormatted: now.toLocaleDateString('en-US', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      timeFormatted: now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
    };
  });
  const { dateFormatted, timeFormatted } = currentDateTime;

  return (
    <div className="adm-page">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="ud-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* ───────────────── TOP HEADER / NAVBAR (Exact UserHeader design, 100% width) ───────────────── */}
      <header className="ud-topbar">
        {/* Left Brand Capsule */}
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
            {(dbStats.pendingPayouts || 0) + unreadSupportCount > 0 && (
              <span className="ud-badge-count">
                {(dbStats.pendingPayouts || 0) + unreadSupportCount}
              </span>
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
                  className="ud-profile-dropdown-btn ud-dropdown-logout-btn"
                  onClick={handleLogout}
                >
                  <span className="ud-dropdown-logout-icon">
                    <FiLogOut size={14} />
                  </span>
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ───────────────── MAIN WRAPPER (SIDEBAR + CONTENT) ───────────────── */}
      <div className="adm-main-wrapper">
        {/* ───────────────── LEFT SIDEBAR (Matching UserSidebar style, with Admin naming & list) ───────────────── */}
        <aside className={`adm-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
          <nav className="adm-nav">
            {/* 1. Dashboard */}
            <button
              type="button"
              className={`adm-nav-item ${activeMenu === 'Dashboard' ? 'active' : ''}`}
              onClick={() => {
                setActiveMenu('Dashboard');
                setMobileMenuOpen(false);
              }}
            >
              <span className="adm-nav-icon"><FiHome size={18} /></span>
              <span className="adm-nav-label">Dashboard</span>
            </button>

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
                  <Link to="/admin/services" className="adm-nav-sublink"><FiBriefcase size={14} className="adm-sub-icon" /> Services</Link>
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
                  <Link to="/admin/blogs" className="adm-nav-sublink"><FiFileText size={14} className="adm-sub-icon" /> Blogs</Link>
                  <a href="#news" className="adm-nav-sublink"><FiFileText size={14} className="adm-sub-icon" /> News</a>
                  <a href="#events" className="adm-nav-sublink"><FiCalendar size={14} className="adm-sub-icon" /> Events</a>
                  <a href="#promotions" className="adm-nav-sublink"><FiTag size={14} className="adm-sub-icon" /> Promotions</a>
                </div>
              )}
            </div>

            {/* 5. User Management */}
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
                  <Link to="/admin/users" className="adm-nav-sublink"><FiUser size={14} className="adm-sub-icon" /> User</Link>
                  <Link to="/admin/messages" className="adm-nav-sublink"><FiMessageSquare size={14} className="adm-sub-icon" /> Messages</Link>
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
                  <a href="#roles" className="adm-nav-sublink"><FiShield size={14} className="adm-sub-icon" /> Roles &amp; Permission</a>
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
                  <span className="adm-nav-icon"><FiBarChart2 size={16} /></span>
                  <span className="adm-nav-label">Marketing</span>
                </div>
                <span className={`adm-chevron ${openSections.marketing ? 'open' : ''}`}>
                  <FiChevronDown size={13} />
                </span>
              </button>
              {openSections.marketing && (
                <div className="adm-nav-sublist">
                  <a href="#leads" className="adm-nav-sublink"><FiTarget size={14} className="adm-sub-icon" /> Leads</a>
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
        <main className="adm-content">
          {/* Title & Live Date Row */}
          <div className="adm-page-title-row">
            <div>
              <h1 className="adm-title">Dashboard</h1>
              <p className="adm-subtitle">Welcome back, Admin! here's what's happening on your platform today.</p>
            </div>
            <div className="adm-date-badge">
              <FiCalendar size={13} style={{ color: '#475569' }} />
              <span className="adm-date-text">{dateFormatted} &nbsp; {timeFormatted}</span>
            </div>
          </div>

          {/* ── 2-COLUMN MAIN DASHBOARD GRID ── */}
          <div className="adm-dashboard-grid">
            {/* ═════════ LEFT / CENTER MAJOR COLUMN ═════════ */}
            <div className="adm-col-main">
              {/* Row 1: 4 Stat Cards (Figma Frame 151 layout) */}
              <div className="adm-stats-row">
                {statsCards.map((st, i) => (
                  <div key={i} className="adm-stat-card">
                    {/* Left: Big circular icon */}
                    <div className="adm-stat-icon-circle">
                      <span className="adm-stat-icon">{st.icon}</span>
                    </div>
                    {/* Right: label, value, trend, vs last month */}
                    <div className="adm-stat-body">
                      <span className="adm-stat-label">{st.label}</span>
                      <div className="adm-stat-number">{st.value}</div>
                      <div className="adm-stat-trend">
                        <span className="trend-arrow" style={{ color: st.trendUp ? '#059669' : '#DC2626' }}>
                          {st.trendUp ? '↑' : '↓'}
                        </span>
                        <span className="trend-up" style={{ color: st.trendUp ? '#059669' : '#DC2626' }}>
                          {st.trend}
                        </span>
                      </div>
                      <span className="adm-stat-vs">{st.trendLabel}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Row 2: Website Traffic Overview Chart */}
              <div className="adm-card adm-traffic-card">
                <div className="adm-card-header">
                  <h3 className="adm-card-title">Website Traffic Overview</h3>
                  <div className="adm-pill-filters">
                    {['Last 7 Days', 'Last 30 Days', 'Last 3 Month'].map((tf) => (
                      <button
                        key={tf}
                        className={`adm-filter-btn ${trafficTimeframe === tf ? 'active' : ''}`}
                        onClick={() => setTrafficTimeframe(tf)}
                      >
                        {tf}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dynamic Real SVG Traffic & Activity Area Chart */}
                {(() => {
                  const chart = buildAreaChartGeometry(trafficSeries, { bottomY: 185, topY: 15, padX: 28 });
                  const peakIdx = chart.coords.reduce(
                    (best, pt, i, arr) => (pt.value >= arr[best].value ? i : best),
                    0
                  );
                  const activeIdx = hoveredTrafficIdx !== null && chart.coords[hoveredTrafficIdx] ? hoveredTrafficIdx : peakIdx;
                  const activePt = chart.coords[activeIdx] || { x: 325, y: 185, label: 'Today', value: 0 };
                  const leftPct = Math.min(76, Math.max(12, (activePt.x / 650) * 100));
                  const topPct = Math.min(65, Math.max(6, (activePt.y / 200) * 100 - 18));

                  return (
                    <div className="adm-chart-wrap">
                      <div className="adm-chart-y-axis">
                        {chart.yTicks.map((tick, tIdx) => (
                          <span key={tIdx}>{tick}</span>
                        ))}
                      </div>

                      <div className="adm-chart-svg-area">
                        <div className="adm-chart-tooltip" style={{ left: `${leftPct}%`, top: `${topPct}%` }}>
                          <span className="tooltip-date">{activePt.label}</span>
                          <span className="tooltip-val">Total Activity: <strong>{formatNum(activePt.value)}</strong></span>
                        </div>

                        <svg viewBox="0 0 650 200" className="adm-svg-chart" preserveAspectRatio="none">
                          <defs>
                            <linearGradient id="trafficGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                              <stop offset="0%" stopColor="#9F21FE" stopOpacity="0.42" />
                              <stop offset="55%" stopColor="#D51CFD" stopOpacity="0.18" />
                              <stop offset="100%" stopColor="#F3E8FF" stopOpacity="0.06" />
                            </linearGradient>
                          </defs>

                          <rect x="0" y="12" width="650" height="173" fill="none" stroke="#CBD5E1" strokeWidth="1" />

                          {[15, 49, 83, 117, 151, 185].map((gy) => (
                            <line key={gy} x1="0" y1={gy} x2="650" y2={gy} stroke="#E2E8F0" strokeWidth="1" />
                          ))}

                          {chart.coords.map((pt, idx) => (
                            <line key={idx} x1={pt.x} y1="12" x2={pt.x} y2="185" stroke="#E2E8F0" strokeWidth="1" />
                          ))}

                          <path d={chart.areaPath} fill="url(#trafficGrad)" />
                          <path d={chart.linePath} fill="none" stroke="#8B21E0" strokeWidth="2.5" />

                          {chart.coords.map((pt, idx) => (
                            <circle
                              key={idx}
                              cx={pt.x}
                              cy={pt.y}
                              r={idx === activeIdx ? 5 : 3.5}
                              fill="#8B21E0"
                              stroke={idx === activeIdx ? '#FFFFFF' : 'none'}
                              strokeWidth={idx === activeIdx ? 1.5 : 0}
                              style={{ cursor: 'pointer' }}
                              onMouseEnter={() => setHoveredTrafficIdx(idx)}
                              onClick={() => setHoveredTrafficIdx(idx)}
                            />
                          ))}
                        </svg>

                        <div className="adm-chart-x-axis">
                          {chart.coords.map((pt, idx) => (
                            <span key={idx}>{pt.label}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Row 3: 3 Mini Tables Side-by-Side (Real Data from DB) */}
              <div className="adm-tables-tri-grid">
                {/* 1. Top Categories Table */}
                <div className="adm-card adm-mini-table-card">
                  <div className="adm-card-header">
                    <h4 className="adm-mini-title">Top Categories</h4>
                    <Link to="/services" className="adm-card-view-all">View All →</Link>
                  </div>
                  <div className="adm-table-wrap">
                    <table className="adm-mini-table">
                      <thead>
                        <tr>
                          <th style={{ width: 18 }}>#</th>
                          <th>Category</th>
                          <th style={{ width: 48 }}>Count</th>
                          <th style={{ width: 52 }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {categories.length > 0 ? (
                          categories.map((c, idx) => (
                            <tr key={c.id || idx}>
                              <td className="adm-col-num">{idx + 1}</td>
                              <td className="adm-col-name">
                                <span className="adm-cat-icon">{c.icon || '🏷️'}</span>
                                <span className="adm-text-ellipsis">{c.name}</span>
                              </td>
                              <td className="adm-col-count">{c.count || 0}</td>
                              <td>
                                <span className="adm-badge-active">{c.status || 'Active'}</span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', color: '#64748B', padding: 14 }}>
                              No categories yet
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 2. Latest Companies & Service Providers Table */}
                <div className="adm-card adm-mini-table-card">
                  <div className="adm-card-header">
                    <h4 className="adm-mini-title">Latest Companies</h4>
                    <Link to="/services" className="adm-card-view-all">View All →</Link>
                  </div>
                  <div className="adm-table-wrap">
                    <table className="adm-mini-table">
                      <thead>
                        <tr>
                          <th style={{ width: 18 }}>#</th>
                          <th>Company</th>
                          <th style={{ width: 64 }}>Category</th>
                          <th style={{ width: 52 }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {companies.length > 0 ? (
                          companies.slice(0, 6).map((comp, idx) => (
                            <tr key={`${comp.kind || 'c'}-${comp.id || idx}`}>
                              <td className="adm-col-num">{idx + 1}</td>
                              <td className="adm-col-name">
                                <img
                                  src={comp.icon_url || comp.logo || logoIconImg}
                                  alt=""
                                  className="adm-mini-logo"
                                  onError={(e) => {
                                    e.target.onerror = null;
                                    e.target.src = logoIconImg;
                                  }}
                                />
                                <span className="adm-text-ellipsis">{comp.name}</span>
                              </td>
                              <td className="adm-col-sub">{comp.category || 'General'}</td>
                              <td>
                                <span className="adm-badge-active">
                                  {comp.status === 'pending' ? 'Pending' : 'Active'}
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', color: '#64748B', padding: 14 }}>
                              No companies yet
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 3. Recent Events Table */}
                <div className="adm-card adm-mini-table-card">
                  <div className="adm-card-header">
                    <h4 className="adm-mini-title">Recent Events</h4>
                    <Link to="/events" className="adm-card-view-all">View All →</Link>
                  </div>
                  <div className="adm-table-wrap">
                    <table className="adm-mini-table">
                      <thead>
                        <tr>
                          <th>Recent Events</th>
                          <th style={{ width: 52 }}>Date</th>
                          <th style={{ width: 62 }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {events.length > 0 ? (
                          events.map((ev, idx) => {
                            const evDate = ev.date && ev.month ? `${ev.date} ${ev.month}` : (ev.date || 'Upcoming');
                            const isLive = ev.type === 'Online' || ev.type === 'live' || ev.status === 'Live';
                            return (
                              <tr key={ev.id || idx}>
                                <td className="adm-col-name">
                                  <span className="adm-event-thumb">📅</span>
                                  <span className="adm-text-ellipsis">{ev.title || ev.name}</span>
                                </td>
                                <td className="adm-col-sub">{evDate}</td>
                                <td>
                                  <span className={isLive ? 'adm-badge-live' : 'adm-badge-upcoming'}>
                                    {isLive ? 'Live' : 'Upcoming'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={3} style={{ textAlign: 'center', color: '#64748B', padding: 14 }}>
                              No events scheduled
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Row 4: Latest Registered Users Detailed Table (Real Users from DB) */}
              <div className="adm-card adm-large-table-card">
                <div className="adm-card-header">
                  <h4 className="adm-card-title">Latest Registered Users</h4>
                  <Link to="/admin/users" className="adm-card-view-all">View All →</Link>
                </div>
                <div className="adm-table-wrap">
                  <table className="adm-full-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {latestUsers.length > 0 ? (
                        latestUsers.slice(0, 5).map((row, idx) => {
                          const userDate = row.created_at
                            ? new Date(row.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                            : 'Recently';

                          return (
                            <tr key={row.id || idx}>
                              <td className="adm-col-num">{idx + 1}</td>
                              <td className="adm-col-name">
                                <img
                                  src={row.avatar_url || userAvatarImg}
                                  alt=""
                                  className="adm-table-avatar"
                                  onError={(e) => {
                                    e.target.onerror = null;
                                    e.target.src = userAvatarImg;
                                  }}
                                />
                                <span className="adm-lead-name">{row.name}</span>
                              </td>
                              <td className="adm-col-email">{row.email}</td>
                              <td className="adm-col-phone">{row.mobile_number || '-'}</td>
                              <td className="adm-col-source">{row.designation || 'Member'}</td>
                              <td>
                                <span className="adm-pill-status status-connected">
                                  Active
                                </span>
                              </td>
                              <td className="adm-col-date">{userDate}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={7} style={{ textAlign: 'center', color: '#64748B', padding: 18 }}>
                            No registered users found
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Compact Bottom Strip: Completed Platform Modules Real Counts */}
              <div className="adm-card adm-modules-card">
                <div className="adm-card-header" style={{ marginBottom: 8 }}>
                  <h4 className="adm-card-title">Live Platform Modules Overview</h4>
                  <span style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Real PostgreSQL Counts</span>
                </div>
                <div className="adm-modules-grid">
                  {[
                    { label: 'Feed Posts', val: formatNum(dbStats.totalPosts), sub: `${formatNum(dbStats.newPostsThisMonth)} in 30d`, bg: '#EEF2FF', color: '#4338CA' },
                    { label: '24h Stories', val: formatNum(dbStats.totalStories), sub: `${formatNum(dbStats.activeStories)} active`, bg: '#FDF2F8', color: '#BE185D' },
                    { label: 'Service Providers', val: formatNum(dbStats.totalServiceProviders), sub: `${formatNum(dbStats.totalServiceOfferings)} services • ${formatNum(dbStats.totalServiceReviews)} reviews`, bg: '#ECFDF5', color: '#047857' },
                    { label: 'Opportunities', val: formatNum(dbStats.totalOpportunities), sub: `${formatNum(dbStats.totalGroups)} groups`, bg: '#FFFBEB', color: '#B45309' },
                    { label: 'Sponsored Ads', val: formatNum(dbStats.activeCampaigns), sub: `${formatNum(dbStats.totalAdEvents)} events`, bg: '#F5F3FF', color: '#6D28D9' },
                    { label: 'Referrals & Support', val: formatNum(dbStats.totalCommissions), sub: `${formatNum(dbStats.pendingPayouts)} payouts • ${formatNum(unreadSupportCount)} unread`, bg: '#EFF6FF', color: '#1D4ED8' },
                  ].map((m, i) => (
                    <div key={i} className="adm-module-tile" style={{ background: m.bg }}>
                      <span className="adm-module-label">{m.label}</span>
                      <span className="adm-module-val" style={{ color: m.color }}>{m.val}</span>
                      <span className="adm-module-sub">{m.sub}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ═════════ RIGHT COLUMN (PROMO, ACTIVITIES, STATS, HELP) ═════════ */}
            <div className="adm-col-side">
              {/* Card 1: Build your Business Promo Banner */}
              <div className="adm-promo-banner">
                <div className="adm-promo-content">
                  <h3 className="adm-promo-title">Build your Business<br />Grow Together</h3>
                  <p className="adm-promo-desc">
                    Manage,promote and expand your network marketing platform with ease.
                  </p>
                  <Link to="/" className="adm-btn-view-website">
                    View Website <FiExternalLink size={12} style={{ marginLeft: 4 }} />
                  </Link>
                </div>
                <div className="adm-promo-art">
                  <img src={adminPromoBars} alt="" className="adm-promo-bars-img" />
                  <img src={adminPromoMegaphone} alt="" className="adm-promo-megaphone-img" />
                </div>
              </div>

              {/* Card 2: Recent Activities (Real from DB) */}
              <div className="adm-card adm-activities-card">
                <div className="adm-card-header">
                  <h3 className="adm-card-title">Recent Activities</h3>
                  <a href="#activities" className="adm-card-view-all">View All →</a>
                </div>
                <div className="adm-activities-list">
                  {activities.length > 0 ? (
                    activities.map((act, i) => (
                      <div key={i} className="adm-activity-item">
                        <div className="adm-activity-icon" style={{ color: act.color || '#8B5CF6' }}>
                          {renderActivityIcon(act.icon)}
                        </div>
                        <div className="adm-activity-details">
                          <span className="adm-activity-title">{act.title}</span>
                          <span className="adm-activity-sub">{act.desc}</span>
                        </div>
                        <span className="adm-activity-time">{act.timeAgo || act.time || 'recently'}</span>
                      </div>
                    ))
                  ) : (
                    <div style={{ textAlign: 'center', padding: 16, color: '#64748B', fontSize: 13 }}>
                      No recent activities yet
                    </div>
                  )}
                </div>
              </div>

              {/* Card 3: Platform Statistics — Real DB Metrics */}
              <div className="adm-platform-stats-card">
                <div className="adm-platform-stats-header">
                  <h4 className="adm-platform-stats-title">Platform Statistics</h4>
                </div>
                <div className="adm-ps-grid">
                  {/* Total Page & Profile Views */}
                  <div className="adm-ps-item">
                    <div className="adm-ps-icon-wrap"><FiEye size={18} /></div>
                    <div className="adm-ps-meta">
                      <span className="adm-ps-label">Total Content Views</span>
                      <span className="adm-ps-val">{formatNum(platformStats.totalPageViews)}</span>
                      <span className="adm-ps-trend">Profiles, Opps &amp; Ads</span>
                    </div>
                  </div>

                  {/* Total Engagement / Clicks */}
                  <div className="adm-ps-item">
                    <div className="adm-ps-icon-wrap"><FiMousePointer size={18} /></div>
                    <div className="adm-ps-meta">
                      <span className="adm-ps-label">Total Interactions</span>
                      <span className="adm-ps-val">{formatNum(platformStats.totalClicks)}</span>
                      <span className="adm-ps-trend">Likes, Comments &amp; Clicks</span>
                    </div>
                  </div>

                  {/* Engagement Rate */}
                  <div className="adm-ps-item">
                    <div className="adm-ps-icon-wrap"><FiPercent size={18} /></div>
                    <div className="adm-ps-meta">
                      <span className="adm-ps-label">Engagement Rate</span>
                      <span className="adm-ps-val">{platformStats.conversionRate}</span>
                      <span className="adm-ps-trend">{formatNum(dbStats.totalMessages)} messages</span>
                    </div>
                  </div>

                  {/* Active Users */}
                  <div className="adm-ps-item">
                    <div className="adm-ps-icon-wrap"><FiUsers size={18} /></div>
                    <div className="adm-ps-meta">
                      <span className="adm-ps-label">Active Users (30d)</span>
                      <span className="adm-ps-val">{formatNum(platformStats.activeUsers)}</span>
                      <span className="adm-ps-trend">of {formatNum(dbStats.totalUsers)} users</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 4: Need Help? */}
              <div className="adm-card adm-help-card">
                <div className="adm-help-top">
                  <FiHelpCircle size={24} className="adm-help-icon" style={{ color: '#2E0362' }} />
                  <div className="adm-help-info">
                    <h5 className="adm-help-title">Need Help?</h5>
                    <p className="adm-help-desc">Our support team is here to assist you 24/7.</p>
                  </div>
                </div>
                <Link
                  to="/admin/messages"
                  className="adm-btn-contact-support"
                  style={{ textDecoration: 'none', textAlign: 'center', display: 'block' }}
                >
                  Open Support Messages Desk
                </Link>
              </div>
            </div>
          </div>
        </main>
      </div>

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
    </div>
  );
}
