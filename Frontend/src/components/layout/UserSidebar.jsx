import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiHeadphones, FiGift } from 'react-icons/fi';
import './UserNavigation.css';

// Brand & promo assets
import logoIconImg from '../../assets/figma/logo_icon_img.png';
import logoTextImg from '../../assets/figma/logo_text_img.png';
import sidebarMegaphoneImg from '../../assets/dashboard/sidebar_megaphone_3d.png';

// Sidebar Navigation Icons (25x25)
import navHomeIcon from '../../assets/sidebar/nav_home.png';
import navProfileIcon from '../../assets/sidebar/nav_profile.png';
import navServicesIcon from '../../assets/sidebar/nav_services.png';
import navMarketplaceIcon from '../../assets/sidebar/nav_marketplace.png';
import navCompaniesIcon from '../../assets/sidebar/nav_companies.png';
import navProductsIcon from '../../assets/sidebar/nav_products.png';
import navLeadersIcon from '../../assets/sidebar/nav_leaders.png';
import navPromotionsIcon from '../../assets/sidebar/nav_promotions.png';
import navEventsIcon from '../../assets/sidebar/nav_events.png';
import navNewsIcon from '../../assets/sidebar/nav_news.png';
import navMessagesIcon from '../../assets/sidebar/nav_messages.png';
import navGroupsIcon from '../../assets/sidebar/nav_groups.png';
import navResourcesIcon from '../../assets/sidebar/nav_resources.png';
import navSettingsIcon from '../../assets/sidebar/nav_settings.png';
import bellIconImg from '../../assets/dashboard/bell-icon.png';

const NAV_ITEMS = [
  { label: 'Home', icon: navHomeIcon, path: '/dashboard' },
  { label: 'My Profile', icon: navProfileIcon, path: '/profile' },
  { label: 'Reels', path: '/reels', isReels: true },
  { label: 'Opportunities', path: '/opportunities', isOpportunities: true },
  { label: 'Services', icon: navServicesIcon, path: '/services' },
  // { label: 'Market Place', icon: navMarketplaceIcon },
  { label: 'Companies', icon: navCompaniesIcon, path: '/companies' },
  // { label: 'Products', icon: navProductsIcon },
  { label: 'Leaders', icon: navLeadersIcon, path: '/leaders' },
  { label: 'Promotions', icon: navPromotionsIcon, path: '/promotions' },
  // { label: 'Events', icon: navEventsIcon },
  // { label: 'News & Updates', icon: navNewsIcon },
  { label: 'Messages', icon: navMessagesIcon, path: '/messages' },
  { label: 'Notifications', icon: bellIconImg, path: '/notifications' },
  { label: 'Groups', icon: navGroupsIcon, path: '/groups' },
  // { label: 'Resources', icon: navResourcesIcon },
  { label: 'Refer & Earn', path: '/refer-and-earn', isReferEarn: true },
  { label: 'Settings', icon: navSettingsIcon, path: '/settings' },
  { label: 'Support', path: '/support', isSupport: true },
];

export default function UserSidebar({
  activeTab = 'Home',
  onTabChange,
  mobileMenuOpen = false,
  setMobileMenuOpen,
  onInviteClick,
}) {
  const navigate = useNavigate();
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  const handleInvitePeopleClick = () => {
    setMobileMenuOpen?.(false);
    if (onInviteClick) {
      onInviteClick();
      return;
    }
    navigate('/refer-and-earn');
  };

  const handleItemClick = (item) => {
    setMobileMenuOpen?.(false);

    if (onTabChange) {
      onTabChange(item.label);
    }

    if (item.path) {
      navigate(item.path);
    }
  };

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="ud-mobile-backdrop"
          onClick={() => setMobileMenuOpen?.(false)}
        />
      )}

      {/* Collapsible Left Sidebar (Icons only by default, expands on cursor hover) */}
      <aside
        className={`ud-sidebar-left ${isHovered ? 'is-hovered' : ''} ${mobileMenuOpen ? 'mobile-open' : ''}`}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <nav className="ud-nav-list">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`ud-nav-link ${activeTab === item.label ? 'active' : ''}`}
              onClick={() => handleItemClick(item)}
              title={item.label}
            >
              <span className="ud-nav-icon">
                {item.isSupport ? (
                  <FiHeadphones size={20} color="#FFFFFF" />
                ) : item.isReferEarn ? (
                  <FiGift size={20} color="#FFFFFF" />
                ) : item.isReels ? (
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <path d="M3 9h18" />
                    <path d="M9 3l3 6" />
                    <path d="M15 3l2.5 6" />
                    <polygon points="10,12.5 15.5,15.5 10,18.5" fill="#FFFFFF" stroke="none" />
                  </svg>
                ) : item.isOpportunities ? (
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" />
                    <circle cx="12" cy="12" r="5" />
                    <circle cx="12" cy="12" r="1.5" fill="#FFFFFF" />
                  </svg>
                ) : (
                  <img src={item.icon} alt={item.label} className={`ud-nav-icon-img ${item.label === 'Services' ? 'ud-nav-icon-white' : ''}`} />
                )}
              </span>
              <span className="ud-nav-label">{item.label}</span>
            </button>
          ))}
        </nav>

        {/* Sidebar Promo Card: Grow Together */}
        <div className="ud-sidebar-promo-card">
          <div className="ud-promo-img-wrap">
            <img src={sidebarMegaphoneImg} alt="Grow Together" className="ud-promo-megaphone" />
          </div>
          <p className="ud-promo-title">Grow Together</p>
          <p className="ud-promo-desc">
            Connect with like-minded professionals, build your team and achieve bigger goals.
          </p>
          <button
            type="button"
            className="ud-promo-btn"
            onClick={handleInvitePeopleClick}
          >
            Invite People
            <span className="ud-promo-arrow" style={{ marginLeft: 3 }}>›</span>
          </button>
        </div>

        {/* Sidebar Bottom Brand Footer (152x42px, radius 5px, border 1.5px solid #6B109F) */}
        <div className="ud-brand-logo-card ud-brand-logo-card-bottom">
          <Link to="/dashboard" className="ud-brand-logo">
            <img src={logoIconImg} alt="Fortaa" className="ud-logo-icon" />
            <div className="ud-logo-text-wrap">
              <img src={logoTextImg} alt="FORTAA" className="ud-logo-word" />
              <span className="ud-logo-tagline">Discover, easy and Grow</span>
            </div>
          </Link>
        </div>

        {/* Sidebar Social Icons */}
        <div className="ud-sidebar-socials">
          <a href="#facebook" className="ud-social-circle-btn" title="Facebook" aria-label="Facebook">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
            </svg>
          </a>
          <a href="#instagram" className="ud-social-circle-btn" title="Instagram" aria-label="Instagram">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
            </svg>
          </a>
          <a href="#linkedin" className="ud-social-circle-btn" title="LinkedIn" aria-label="LinkedIn">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
            </svg>
          </a>
          <a href="#youtube" className="ud-social-circle-btn" title="YouTube" aria-label="YouTube">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
            </svg>
          </a>
          <a href="#twitter" className="ud-social-circle-btn" title="Twitter" aria-label="Twitter">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
            </svg>
          </a>
        </div>
      </aside>
    </>
  );
}
