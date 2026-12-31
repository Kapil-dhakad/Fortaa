import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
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
  FiLayers,
  FiGift,
  FiMessageSquare,
} from 'react-icons/fi';
import '../../components/layout/UserNavigation.css';
import '../../pages/admin/AdminDashboard.css';

import logoIconImg from '../../assets/figma/logo_icon_img.png';
import logoTextImg from '../../assets/figma/logo_text_img.png';
import searchIconPurple from '../../assets/dashboard/search_icon_purple.png';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import bellIconImg from '../../assets/dashboard/bell-icon.png';
import messageIconImg from '../../assets/dashboard/message-icon.png';

import AdminAccountTypesModal from './AdminAccountTypesModal';
import AdminReferralPayoutsModal from './AdminReferralPayoutsModal';
import AdminAdManagerModal from './AdminAdManagerModal';
import {
  fetchUnreadSupportCount,
  subscribeToAdminSupportEvents,
} from '../../services/support.service';

const CURRENT_YEAR = new Date().getFullYear();

export default function AdminShell({
  searchQuery = '',
  onSearchChange,
  searchPlaceholder = 'Search people, posts, companies, products, opportunities...',
  children,
}) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);
  const [accountTypesModalOpen, setAccountTypesModalOpen] = useState(false);
  const [referralPayoutsOpen, setReferralPayoutsOpen] = useState(false);
  const [adManagerOpen, setAdManagerOpen] = useState(false);
  const profileDropdownRef = useRef(null);

  const [openSections, setOpenSections] = useState({
    website: false,
    company:
      location.pathname.includes('/admin/leaders') ||
      location.pathname.includes('/admin/opportunities') ||
      location.pathname.includes('/admin/services'),
    content: location.pathname.includes('/admin/blogs'),
    user: location.pathname.includes('/admin/users') || location.pathname.includes('/admin/messages'),
    marketing: false,
    settings: false,
  });

  const toggleSection = (sectionKey) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionKey]: !prev[sectionKey],
    }));
  };

  useEffect(() => {
    let active = true;
    fetchUnreadSupportCount()
      .then((count) => {
        if (active) setUnreadSupportCount(count);
      })
      .catch(() => {});

    const unsubscribe = subscribeToAdminSupportEvents({
      onNewQuery: () => {
        if (active) setUnreadSupportCount((c) => c + 1);
      },
      onUnreadCount: (count) => {
        if (active) setUnreadSupportCount(count);
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(e) {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target)) {
        setProfileDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  let adminInfo = {};
  try {
    adminInfo = JSON.parse(localStorage.getItem('fortaa_admin') || '{}');
  } catch {
    adminInfo = {};
  }
  const adminName = adminInfo.name || 'Fortaa Admin';
  const adminRole = adminInfo.designation || adminInfo.role || 'Super Admin';
  const adminAvatar = adminInfo.avatarUrl || userAvatarImg;

  const handleLogout = () => {
    localStorage.removeItem('fortaa_admin');
    localStorage.removeItem('fortaa_admin_token');
    window.location.href = '/admin/login';
  };

  const isDashboard = location.pathname === '/admin' || location.pathname === '/admin/dashboard';
  const isUsers = location.pathname === '/admin/users' || location.pathname === '/admin/user-dashboard';
  const isLeaders = location.pathname === '/admin/leaders';
  const isOpportunities = location.pathname === '/admin/opportunities';
  const isServices = location.pathname === '/admin/services';
  const isBlogs = location.pathname === '/admin/blogs';
  const isMessages = location.pathname === '/admin/messages';

  return (
    <div className="adm-page" data-year={CURRENT_YEAR}>
      {mobileMenuOpen && (
        <div className="ud-mobile-backdrop" onClick={() => setMobileMenuOpen(false)} />
      )}

      {/* ───────────────── TOP HEADER / NAVBAR (Exact AdminDashboard Topbar) ───────────────── */}
      <header className="ud-topbar">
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

        <div className="ud-search-wrapper">
          <img src={searchIconPurple} alt="Search" className="ud-search-icon-img" />
          <input
            type="text"
            className="ud-search-input"
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder={searchPlaceholder}
          />
        </div>

        <div className="ud-topbar-right">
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
                  <FiHome size={14} style={{ marginRight: 6 }} />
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

      {/* ───────────────── MAIN WRAPPER (EXACT ORIGINAL ACCORDION SIDEBAR + CONTENT) ───────────────── */}
      <div className="adm-main-wrapper">
        <aside className={`adm-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
          <nav className="adm-nav">
            {/* 1. Dashboard */}
            <Link
              to="/admin"
              className={`adm-nav-item ${isDashboard ? 'active' : ''}`}
              style={{ textDecoration: 'none' }}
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
                  <Link to="/admin#pages" className="adm-nav-sublink"><span className="adm-sub-dot" /> Pages</Link>
                  <Link to="/admin#sections" className="adm-nav-sublink"><span className="adm-sub-dot" /> Sections</Link>
                  <Link to="/admin#banners" className="adm-nav-sublink"><span className="adm-sub-dot" /> Banners</Link>
                  <Link to="/admin#menus" className="adm-nav-sublink"><span className="adm-sub-dot" /> Menus</Link>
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
                  <Link to="/admin#companies" className="adm-nav-sublink" onClick={() => setMobileMenuOpen(false)}>
                    <FiBriefcase size={14} className="adm-sub-icon" /> Companies
                  </Link>
                  <Link to="/admin#categories" className="adm-nav-sublink" onClick={() => setMobileMenuOpen(false)}>
                    <FiLayers size={14} className="adm-sub-icon" /> Categories
                  </Link>
                  <Link
                    to="/admin/leaders"
                    className={`adm-nav-sublink ${isLeaders ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <FiUsers size={14} className="adm-sub-icon" /> Leaders
                  </Link>
                  <Link to="/admin#products" className="adm-nav-sublink" onClick={() => setMobileMenuOpen(false)}>
                    <FiPackage size={14} className="adm-sub-icon" /> Products
                  </Link>
                  <Link
                    to="/admin/opportunities"
                    className={`adm-nav-sublink ${isOpportunities ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <FiTrendingUp size={14} className="adm-sub-icon" /> Opportunities
                  </Link>
                  <Link
                    to="/admin/services"
                    className={`adm-nav-sublink ${isServices ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <FiBriefcase size={14} className="adm-sub-icon" /> Services
                  </Link>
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
                  <Link
                    to="/admin/blogs"
                    className={`adm-nav-sublink ${isBlogs ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <FiFileText size={14} className="adm-sub-icon" /> Blogs
                  </Link>
                  <Link to="/admin#news" className="adm-nav-sublink"><FiFileText size={14} className="adm-sub-icon" /> News</Link>
                  <Link to="/admin#events" className="adm-nav-sublink"><FiCalendar size={14} className="adm-sub-icon" /> Events</Link>
                  <Link to="/admin#promotions" className="adm-nav-sublink"><FiTag size={14} className="adm-sub-icon" /> Promotions</Link>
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
                  <Link
                    to="/admin/users"
                    className={`adm-nav-sublink ${isUsers ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <FiUser size={14} className="adm-sub-icon" /> User
                  </Link>
                  <Link
                    to="/admin/messages"
                    className={`adm-nav-sublink ${isMessages ? 'active' : ''}`}
                    onClick={() => setMobileMenuOpen(false)}
                  >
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
                  <Link to="/admin#roles" className="adm-nav-sublink"><FiShield size={14} className="adm-sub-icon" /> Roles &amp; Permission</Link>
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
                  <Link to="/admin#leads" className="adm-nav-sublink"><FiTarget size={14} className="adm-sub-icon" /> Leads</Link>
                  <Link to="/admin#campaign" className="adm-nav-sublink"><FiVolume2 size={14} className="adm-sub-icon" /> Campaign</Link>
                  <Link to="/admin#templates" className="adm-nav-sublink"><FiMail size={14} className="adm-sub-icon" /> Email Templates</Link>
                  <button
                    type="button"
                    className="adm-nav-sublink"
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
                  <Link to="/admin#gen-settings" className="adm-nav-sublink"><FiSettings size={14} className="adm-sub-icon" /> General Settings</Link>
                  <Link to="/admin#seo" className="adm-nav-sublink"><FiSearch size={14} className="adm-sub-icon" /> SEO Settings</Link>
                  <Link to="/admin#logs" className="adm-nav-sublink"><FiList size={14} className="adm-sub-icon" /> System Logs</Link>
                </div>
              )}
            </div>
          </nav>

          {/* Bottom Sidebar Fortaa Brand Card */}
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

        <main className="adm-content">
          {children}
        </main>
      </div>

      <AdminAccountTypesModal
        isOpen={accountTypesModalOpen}
        onClose={() => setAccountTypesModalOpen(false)}
      />
      <AdminReferralPayoutsModal
        isOpen={referralPayoutsOpen}
        onClose={() => setReferralPayoutsOpen(false)}
      />
      <AdminAdManagerModal
        isOpen={adManagerOpen}
        onClose={() => setAdManagerOpen(false)}
      />
    </div>
  );
}
