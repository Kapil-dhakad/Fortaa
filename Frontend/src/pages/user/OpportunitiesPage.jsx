import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiGrid,
  FiList,
  FiSearch,
  FiSliders,
  FiMapPin,
  FiClock,
  FiPlus,
  FiArrowRight,
  FiBriefcase,
  FiGlobe,
  FiUsers,
  FiDollarSign,
  FiHeart,
  FiCpu,
  FiFilter,
  FiTrendingUp,
  FiStar,
  FiAward,
  FiUpload,
  FiFileText,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import {
  fetchOpportunitiesOverview,
  createOpportunityApi,
} from '../../services/dashboard.service';
import {
  COUNTRY_OPTIONS,
  getDistrictOptions,
  getCityOptions,
  formatDisplayDate,
  composeLocationValue,
} from '../../utils/locationOptions';
import { uploadDocument, uploadSingleImage } from '../../services/upload.service';
import oppPromoBannerImg from '../../assets/dashboard/opp_promo_banner.png';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './OpportunitiesPage.css';

const CATEGORY_TABS = [
  { id: 'All', label: 'All', Icon: FiGrid },
  { id: 'Business', label: 'Business', Icon: FiBriefcase },
  { id: 'Digital', label: 'Digital', Icon: FiGlobe },
  { id: 'Leadership', label: 'Leadership', Icon: FiUsers },
  { id: 'Financial', label: 'Financial', Icon: FiDollarSign },
  { id: 'Health & wellness', label: 'Health & wellness', Icon: FiHeart },
  { id: 'Tech', label: 'Tech', Icon: FiCpu },
];

const POPULAR_TAGS = [
  { id: 'Hot', label: 'Hot', emoji: '🔥', cls: 'tag-hot' },
  { id: 'New', label: 'New', emoji: '', cls: 'tag-new' },
  { id: 'Popular', label: 'Popular', emoji: '', cls: 'tag-popular' },
  { id: 'Trending', label: 'Trending', emoji: '', cls: 'tag-trending' },
  { id: 'Free', label: 'Free', emoji: '', cls: 'tag-free' },
  { id: 'Paid', label: 'Paid', emoji: '', cls: 'tag-paid' },
];

function getBadgeStyle(badgeRaw, isNew) {
  const badge = (badgeRaw || (isNew ? 'New' : 'Popular')).trim();
  const low = badge.toLowerCase();
  if (low === 'hot') return { label: 'Hot', icon: '🔥', cls: 'opp-badge-hot' };
  if (low === 'new') return { label: 'New', icon: '🆕', cls: 'opp-badge-new' };
  if (low === 'trending') return { label: 'Trending', icon: '📈', cls: 'opp-badge-trending' };
  return { label: 'Popular', icon: '⭐', cls: 'opp-badge-popular' };
}

function formatInterested(num) {
  const n = Number(num) || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K Interested`;
  return `${n} Interested`;
}

function formatPriceLabel(item) {
  if (item.is_free || Number(item.price_amount) === 0 || String(item.price || '').toLowerCase() === 'free') {
    return { text: 'Free', isFree: true };
  }
  const raw = String(item.price || item.price_amount || '').trim();
  return { text: raw || 'Paid', isFree: false };
}

const DEFAULT_CREATE_FORM = {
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
  minInvestment: '',
  isFree: true,
  priceAmount: '',
  whatsappGroupUrl: '',
  documentUrl: '',
  documentName: '',
  description: '',
  highlights: '',
  imageUrl: '',
};

export default function OpportunitiesPage() {
  const navigate = useNavigate();

  let storedUser = {};
  try {
    storedUser = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
  } catch {
    storedUser = {};
  }
  const isUserAuthenticated = Boolean(storedUser && (storedUser.id || storedUser.email));
  const currentUserId = storedUser.id || storedUser._id || null;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);

  // View & Filters State
  const [activeCategory, setActiveCategory] = useState('All');
  const [viewMode, setViewMode] = useState('grid');
  const [sortBy, setSortBy] = useState('Latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('All Locations');
  const [priceRangeFilter, setPriceRangeFilter] = useState('All Price Ranges');
  const [dateFilter, setDateFilter] = useState('Any Date');
  const [activeTag, setActiveTag] = useState('');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  // Modals State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState(DEFAULT_CREATE_FORM);
  const [creating, setCreating] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetchOpportunitiesOverview(currentUserId)
      .then((res) => {
        if (!mounted) return;
        setOpportunities(Array.isArray(res.opportunities) ? res.opportunities : []);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [currentUserId]);

  const locationOptions = useMemo(() => {
    const locs = new Set();
    opportunities.forEach((o) => {
      if (o.location && String(o.location).trim()) locs.add(String(o.location).trim());
    });
    return ['All Locations', ...Array.from(locs)];
  }, [opportunities]);

  const dateOptions = useMemo(() => {
    const dates = new Set();
    opportunities.forEach((o) => {
      if (o.event_date && String(o.event_date).trim()) dates.add(String(o.event_date).trim());
    });
    return ['Any Date', ...Array.from(dates)];
  }, [opportunities]);

  const filteredOpportunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = opportunities.filter((item) => {
      if (activeCategory !== 'All') {
        const cat = (item.category || 'Business').trim().toLowerCase();
        if (cat !== activeCategory.toLowerCase()) return false;
      }

      if (locationFilter !== 'All Locations') {
        if ((item.location || '').trim().toLowerCase() !== locationFilter.toLowerCase()) return false;
      }

      const amount = Number(item.price_amount) || 0;
      const isFreeItem =
        Boolean(item.is_free) || amount === 0 || String(item.price || '').toLowerCase() === 'free';

      if (priceRangeFilter === 'Free' && !isFreeItem) return false;
      if (priceRangeFilter === 'Under 3000' && (isFreeItem || amount >= 3000)) return false;
      if (priceRangeFilter === '3000-5000' && (isFreeItem || amount < 3000 || amount > 5000)) return false;
      if (priceRangeFilter === 'Above 5000' && amount <= 5000) return false;

      if (dateFilter !== 'Any Date') {
        const dateStr = (item.event_date || '').toLowerCase();
        if (!dateStr.includes(dateFilter.toLowerCase())) return false;
      }

      if (activeTag) {
        const lowTag = activeTag.toLowerCase();
        const badgeLow = (item.badge || '').toLowerCase();
        const tagsArr = Array.isArray(item.tags) ? item.tags.map((t) => String(t).toLowerCase()) : [];
        if (lowTag === 'free') {
          if (!isFreeItem) return false;
        } else if (lowTag === 'paid') {
          if (isFreeItem) return false;
        } else if (badgeLow !== lowTag && !tagsArr.includes(lowTag)) {
          return false;
        }
      }

      if (q) {
        const hay = `${item.title || ''} ${item.description || ''} ${item.category || ''} ${item.location || ''} ${item.host_name || ''} ${item.host_handle || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'Most Interested') {
        return (Number(b.interested_count) || 0) - (Number(a.interested_count) || 0);
      }
      if (sortBy === 'Free First') {
        const af = a.is_free ? 0 : 1;
        const bf = b.is_free ? 0 : 1;
        return af - bf || (Number(b.interested_count) || 0) - (Number(a.interested_count) || 0);
      }
      if (sortBy === 'Price Low') {
        return (Number(a.price_amount) || 0) - (Number(b.price_amount) || 0);
      }
      if (sortBy === 'Price High') {
        return (Number(b.price_amount) || 0) - (Number(a.price_amount) || 0);
      }
      // Latest
      return Number(b.id) - Number(a.id);
    });
  }, [
    opportunities,
    activeCategory,
    locationFilter,
    priceRangeFilter,
    dateFilter,
    activeTag,
    searchQuery,
    sortBy,
  ]);

  const topOpportunities = useMemo(() => {
    return [...opportunities]
      .sort((a, b) => (Number(b.interested_count) || 0) - (Number(a.interested_count) || 0))
      .slice(0, 4);
  }, [opportunities]);

  const totalPages = Math.max(1, Math.ceil(filteredOpportunities.length / itemsPerPage));
  const paginatedOpportunities = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredOpportunities.slice(start, start + itemsPerPage);
  }, [filteredOpportunities, currentPage]);

  const hasActiveFilters =
    activeCategory !== 'All' ||
    locationFilter !== 'All Locations' ||
    priceRangeFilter !== 'All Price Ranges' ||
    dateFilter !== 'Any Date' ||
    Boolean(activeTag) ||
    Boolean(searchQuery.trim());

  const handleClearAll = () => {
    setActiveCategory('All');
    setLocationFilter('All Locations');
    setPriceRangeFilter('All Price Ranges');
    setDateFilter('Any Date');
    setActiveTag('');
    setSearchQuery('');
    setSortBy('Latest');
    setCurrentPage(1);
  };

  const handleOpenOpportunity = (opp) => {
    if (!opp?.id) return;
    navigate(`/opportunities/${opp.id}`, { state: { opportunity: opp } });
  };

  const openCreateModal = () => {
    setCreateForm(DEFAULT_CREATE_FORM);
    setCreateModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.title.trim()) {
      toast.error('Please enter an opportunity title');
      return;
    }
    setCreating(true);
    try {
      const payload = {
        title: createForm.title.trim(),
        category: createForm.category,
        badge: createForm.badge,
        location: composeLocationValue(createForm),
        startDate: formatDisplayDate(createForm.startDate),
        eventDate: formatDisplayDate(createForm.eventDate) || 'Upcoming',
        minInvestment: createForm.minInvestment.trim(),
        isFree: createForm.isFree,
        priceAmount: createForm.isFree ? 0 : Number(createForm.priceAmount) || 0,
        price: createForm.isFree
          ? 'Free'
          : (Number(createForm.priceAmount) || 0).toLocaleString('en-IN'),
        whatsappGroupUrl: createForm.whatsappGroupUrl.trim(),
        documentUrl: createForm.documentUrl.trim(),
        documentName: createForm.documentName.trim(),
        description: createForm.description.trim(),
        highlights: createForm.highlights,
        imageUrl: createForm.imageUrl.trim() || undefined,
        userId: currentUserId,
        hostId: currentUserId,
        hostName: storedUser.name || 'Fortaa Leader',
        hostHandle: storedUser.designation || storedUser.email?.split('@')[0] || 'partner',
        hostAvatar: storedUser.avatarUrl || undefined,
      };
      const created = await createOpportunityApi(payload);
      setOpportunities((prev) => [created, ...prev]);
      toast.success('Opportunity published successfully!');
      setCreateModalOpen(false);
      setCreateForm(DEFAULT_CREATE_FORM);
      setActiveCategory('All');
      setCurrentPage(1);
    } catch (err) {
      toast.error(err.message || 'Failed to save opportunity');
    } finally {
      setCreating(false);
    }
  };

  const topIcons = [
    <span key="hot" className="opp-top-right-icon" style={{ color: '#F97316' }}>🔥</span>,
    <FiStar key="star" className="opp-top-right-icon" color="#F59E0B" />,
    <FiUsers key="users" className="opp-top-right-icon" color="#4F46E5" />,
    <FiTrendingUp key="trend" className="opp-top-right-icon" color="#4F46E5" />,
  ];

  return (
    <>
      {!isUserAuthenticated && <AuthGateModal type="post" />}
      <div className={`opp-page-root ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
        <UserHeader
          user={storedUser}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
          searchQuery={searchQuery}
          onSearchChange={(val) => {
            setSearchQuery(val);
            setCurrentPage(1);
          }}
        />

        <div className="opp-main-wrapper">
          <UserSidebar
            activeTab="Opportunities"
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />

          <div className="opp-content-scroll-container" id="opp-content-scroll-container">
            <div className="opp-body-wrapper">
              {/* MAIN COLUMN */}
              <main className="opp-main-column">
                {/* Desktop Hero Banner */}
                <section className="opp-hero-banner">
                  <svg className="opp-hero-wave" viewBox="0 0 905 141" preserveAspectRatio="none">
                    <path
                      d="M0,120 C220,40 420,145 640,55 C760,5 850,40 905,15 L905,141 L0,141 Z"
                      fill="rgba(0, 194, 255, 0.16)"
                    />
                    <path
                      d="M0,95 C180,15 390,115 615,35 C750,-15 845,25 905,5"
                      fill="none"
                      stroke="rgba(56, 229, 255, 0.38)"
                      strokeWidth="2.5"
                    />
                    <path
                      d="M120,141 C310,60 520,125 760,40 C835,14 880,22 905,18"
                      fill="none"
                      stroke="rgba(14, 165, 233, 0.4)"
                      strokeWidth="1.5"
                    />
                  </svg>
                  <div className="opp-hero-left">
                    <div className="opp-hero-target-badge" aria-hidden="true">
                      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2">
                        <circle cx="12" cy="12" r="9" />
                        <circle cx="12" cy="12" r="5" />
                        <circle cx="12" cy="12" r="1.5" fill="#FFFFFF" />
                      </svg>
                    </div>
                    <div className="opp-hero-text-wrap">
                      <h1 className="opp-hero-heading">Opportunities</h1>
                      <p className="opp-hero-subtext">
                        Discover your next big opportunity and take your growth to the next level.
                      </p>
                    </div>
                  </div>
                  <div className="opp-hero-right">
                    <button
                      type="button"
                      className="opp-create-hero-btn"
                      onClick={openCreateModal}
                    >
                      <FiPlus size={16} />
                      <span>Post Opportunity</span>
                    </button>
                  </div>
                </section>

                {/* Mobile Hero Header (Shown <= 768px) */}
                <section className="opp-mob-hero-header">
                  <div className="opp-mob-hero-left">
                    <div className="opp-mob-hero-circle" aria-hidden="true">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2">
                        <circle cx="12" cy="12" r="9" />
                        <circle cx="12" cy="12" r="5" />
                        <circle cx="12" cy="12" r="1.5" fill="#FFFFFF" />
                      </svg>
                    </div>
                    <div>
                      <h1 className="opp-mob-hero-title">Opportunities</h1>
                      <p className="opp-mob-hero-sub">
                        Discover your next big opportunity and take your growth to the next level.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="opp-mob-post-btn"
                    onClick={() => setCreateModalOpen(true)}
                  >
                    + Post
                  </button>
                </section>

                {/* Responsive Content Sheet Wrapper (Clean card sheet on mobile, transparent flow on desktop) */}
                <div className="opp-mob-sheet-wrap">
                  {/* View Toggle + Sort + Search Toolbar */}
                  <div className="opp-toolbar-row">
                    <div className="opp-view-toggle-group">
                      <button
                        type="button"
                        className={`opp-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                        onClick={() => setViewMode('grid')}
                        title="Grid View"
                        aria-label="Grid View"
                      >
                        <FiGrid size={17} />
                      </button>
                      <button
                        type="button"
                        className={`opp-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                        onClick={() => setViewMode('list')}
                        title="List View"
                        aria-label="List View"
                      >
                        <FiList size={17} />
                      </button>
                    </div>

                    <div className="opp-sort-box">
                      <span className="opp-sort-label">Sort by:</span>
                      <select
                        className="opp-sort-select"
                        value={sortBy}
                        onChange={(e) => {
                          setSortBy(e.target.value);
                          setCurrentPage(1);
                        }}
                      >
                        <option value="Latest">Latest</option>
                        <option value="Most Interested">Most Interested</option>
                        <option value="Free First">Free First</option>
                        <option value="Price Low">Price: Low to High</option>
                        <option value="Price High">Price: High to Low</option>
                      </select>
                    </div>

                    <div className="opp-search-input-wrap">
                      <FiSearch size={15} color="#64748B" />
                      <input
                        type="text"
                        placeholder="Search Opportunities..."
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setCurrentPage(1);
                        }}
                      />
                    </div>

                    <button
                      type="button"
                      className={`opp-filter-icon-btn ${hasActiveFilters ? 'has-filters' : ''}`}
                      onClick={() => setMobileFilterOpen(true)}
                      title="Open Filters"
                      aria-label="Open Filters"
                    >
                      <FiSliders size={16} />
                    </button>
                  </div>

                  {/* Opportunities Grid / List */}
                  <div className={`opp-cards-grid ${viewMode === 'list' ? 'list-mode' : ''}`}>
                    {loading ? (
                      Array.from({ length: 6 }).map((_, idx) => (
                        <div key={idx} className="opp-skeleton-card" />
                      ))
                    ) : paginatedOpportunities.length === 0 ? (
                      <div className="opp-empty-state">
                        <p className="opp-empty-title">
                          {opportunities.length === 0
                            ? 'No opportunities posted yet'
                            : 'No opportunities match your filters'}
                        </p>
                        <p className="opp-empty-desc">
                          {opportunities.length === 0
                            ? 'Be the first leader to share an opportunity with your Fortaa network.'
                            : 'Try clearing a tag or category filter, or post a new opportunity for your network.'}
                        </p>
                        {opportunities.length === 0 ? (
                          <button type="button" className="opp-reset-btn" onClick={openCreateModal}>
                            + Post Opportunity
                          </button>
                        ) : (
                          <button type="button" className="opp-reset-btn" onClick={handleClearAll}>
                            Reset Filters
                          </button>
                        )}
                      </div>
                    ) : (
                      paginatedOpportunities.map((item) => {
                        const badgeInfo = getBadgeStyle(item.badge, item.is_new);
                        const priceInfo = formatPriceLabel(item);
                        const hostAvatar = item.host_avatar || userAvatarImg;

                        return (
                          <article
                            key={item.id}
                            className={`opp-card ${viewMode === 'list' ? 'list-item' : ''}`}
                            onClick={() => handleOpenOpportunity(item)}
                          >
                            <div className="opp-card-banner" style={{ background: 'linear-gradient(135deg, #2E0362 0%, #5B24FF 100%)' }}>
                              {item.image_url && (
                                <img
                                  src={item.image_url}
                                  alt={item.title}
                                  className="opp-card-banner-img"
                                  loading="lazy"
                                />
                              )}
                              <span className="opp-card-cat-pill">{item.category || 'Business'}</span>
                              <span className={`opp-card-status-badge ${badgeInfo.cls}`}>
                                <span>{badgeInfo.icon}</span>
                                <span>{badgeInfo.label}</span>
                              </span>
                            </div>

                            <div className="opp-card-body">
                              <h3 className="opp-card-title" title={item.title}>
                                {item.title}
                              </h3>
                              {!!item.description && (
                                <p className="opp-card-desc">{item.description}</p>
                              )}

                              <div className="opp-card-meta-row">
                                <span className="opp-meta-chip">
                                  <FiMapPin size={11} color="#232356" />
                                  <span>{item.location || 'Online'}</span>
                                </span>
                                <span className="opp-meta-chip">
                                  <FiClock size={11} color="#2563EB" />
                                  <span>{item.event_date || 'Upcoming'}</span>
                                </span>
                                <span className={`opp-meta-chip opp-meta-price ${priceInfo.isFree ? 'is-free' : ''}`}>
                                  <span>🪙 {priceInfo.text}</span>
                                </span>
                              </div>

                              <div className="opp-card-footer">
                                <div className="opp-author-wrap">
                                  <img
                                    src={hostAvatar}
                                    alt={item.host_name || 'Host'}
                                    className="opp-author-avatar"
                                    onError={(e) => {
                                      e.currentTarget.onerror = null;
                                      e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(item.host_name || 'Host')}&background=6220FE&color=fff&size=80`;
                                    }}
                                  />
                                  <div className="opp-author-text">
                                    <span className="opp-author-name">{item.host_name || 'Member'}</span>
                                    {item.host_handle && <span className="opp-author-handle">{item.host_handle}</span>}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  className="opp-view-details-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenOpportunity(item);
                                  }}
                                >
                                  <span>View Details</span>
                                  <FiArrowRight size={12} />
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>

                  {/* Pagination */}
                  {filteredOpportunities.length > 0 && (
                    <div className="opp-pagination-row">
                      <button
                        type="button"
                        className="opp-page-btn opp-page-nav-text"
                        disabled={currentPage === 1}
                        onClick={() => {
                          setCurrentPage((p) => Math.max(1, p - 1));
                          document.getElementById('opp-content-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        ‹ Prev
                      </button>
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                        <button
                          key={num}
                          type="button"
                          className={`opp-page-btn ${currentPage === num ? 'active' : ''}`}
                          onClick={() => {
                            setCurrentPage(num);
                            document.getElementById('opp-content-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          {num}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="opp-page-btn opp-page-nav-text"
                        disabled={currentPage === totalPages}
                        onClick={() => {
                          setCurrentPage((p) => Math.min(totalPages, p + 1));
                          document.getElementById('opp-content-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        Next ›
                      </button>
                      <button
                        type="button"
                        className="opp-page-btn"
                        disabled={currentPage === totalPages}
                        title="Last Page"
                        aria-label="Last Page"
                        onClick={() => {
                          setCurrentPage(totalPages);
                          document.getElementById('opp-content-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        »
                      </button>
                    </div>
                  )}

                  {/* Footer */}
                  <footer className="opp-footer-row">
                    <div className="opp-footer-links">
                      <Link to="/about">About Us</Link>
                      <span className="opp-footer-sep">|</span>
                      <Link to="/support">Contact Us</Link>
                      <span className="opp-footer-sep">|</span>
                      <Link to="/privacy-policy">Privacy Policy</Link>
                      <span className="opp-footer-sep">|</span>
                      <Link to="/terms">Terms &amp; Conditions</Link>
                      <span className="opp-footer-sep">|</span>
                      <Link to="/disclaimer">Disclaimer</Link>
                    </div>
                    <p className="opp-footer-copy">© 2026 Fortaa. All rights reserved.</p>
                  </footer>
                </div>
              </main>

              {/* RIGHT SIDEBAR (Desktop 325px) */}
              <aside className="opp-sidebar-right">
                {/* 1. Filter Opportunities Card */}
                <div className="opp-widget-card">
                  <div className="opp-widget-header">
                    <div className="opp-widget-title-wrap">
                      <FiFilter size={17} color="#232356" />
                      <h3 className="opp-widget-title">Filter Opportunities</h3>
                    </div>
                    <button type="button" className="opp-clear-all-btn" onClick={handleClearAll}>
                      Clear All
                    </button>
                  </div>

                  <div className="opp-filter-group">
                    <label className="opp-filter-label" htmlFor="opp-filter-category">Plan Type</label>
                    <select
                      id="opp-filter-category"
                      className="opp-select-input"
                      value={activeCategory}
                      onChange={(e) => {
                        setActiveCategory(e.target.value);
                        setCurrentPage(1);
                      }}
                    >
                      <option value="All">All Plan Types</option>
                      {CATEGORY_TABS.slice(1).map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="opp-filter-group">
                    <label className="opp-filter-label" htmlFor="opp-filter-location">Location</label>
                    <select
                      id="opp-filter-location"
                      className="opp-select-input"
                      value={locationFilter}
                      onChange={(e) => {
                        setLocationFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                    >
                      {locationOptions.map((loc) => (
                        <option key={loc} value={loc}>{loc}</option>
                      ))}
                    </select>
                  </div>

                  <div className="opp-filter-group">
                    <label className="opp-filter-label" htmlFor="opp-filter-price">Price Range</label>
                    <select
                      id="opp-filter-price"
                      className="opp-select-input"
                      value={priceRangeFilter}
                      onChange={(e) => {
                        setPriceRangeFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                    >
                      <option value="All Price Ranges">All Price Ranges</option>
                      <option value="Free">Free</option>
                      <option value="Under 3000">Under ₹3,000</option>
                      <option value="3000-5000">₹3,000 - ₹5,000</option>
                      <option value="Above 5000">Above ₹5,000</option>
                    </select>
                  </div>

                  <div className="opp-filter-group">
                    <label className="opp-filter-label" htmlFor="opp-filter-date">Upcoming Date</label>
                    <select
                      id="opp-filter-date"
                      className="opp-select-input"
                      value={dateFilter}
                      onChange={(e) => {
                        setDateFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                    >
                      {dateOptions.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 2. Popular Tags Card */}
                <div className="opp-widget-card">
                  <div className="opp-widget-header">
                    <h3 className="opp-widget-title">Popular Tags</h3>
                  </div>
                  <div className="opp-tags-cloud">
                    {POPULAR_TAGS.map((tag) => {
                      const isActive = activeTag === tag.id;
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          className={`opp-pop-tag-btn ${tag.cls} ${isActive ? 'is-active' : ''}`}
                          onClick={() => {
                            setActiveTag((prev) => (prev === tag.id ? '' : tag.id));
                            setCurrentPage(1);
                          }}
                        >
                          {tag.emoji && <span>{tag.emoji}</span>}
                          <span>{tag.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Turn Opportunities Into Success Promo Card */}
                <button
                  type="button"
                  className="opp-promo-image-btn"
                  aria-label="Turn Opportunities Into Success - Explore Now"
                  onClick={() => {
                    handleClearAll();
                    setSortBy('Most Interested');
                    document.getElementById('opp-content-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <img
                    src={oppPromoBannerImg}
                    alt="Turn Opportunities Into Success"
                    className="opp-promo-full-img"
                  />
                </button>

                {/* 4. Top Opportunities Card */}
                <div className="opp-widget-card">
                  <div className="opp-widget-header">
                    <h3 className="opp-widget-title">Top Opportunities</h3>
                  </div>
                  <div className="opp-top-list">
                    {topOpportunities.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>
                        No opportunities posted yet.
                      </p>
                    ) : (
                      topOpportunities.map((item, idx) => (
                        <div
                          key={item.id}
                          className="opp-top-item"
                          onClick={() => handleOpenOpportunity(item)}
                        >
                          <img
                            src={item.image_url || oppPromoBannerImg}
                            alt={item.title}
                            className="opp-top-thumb"
                          />
                          <div className="opp-top-info">
                            <span className="opp-top-name">{item.title}</span>
                            <span className="opp-top-sub">
                              <FiAward size={11} color="#6220FE" />
                              <span>{formatInterested(item.interested_count)}</span>
                            </span>
                          </div>
                          {topIcons[idx % topIcons.length]}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </div>

        {/* CREATE / EDIT OPPORTUNITY MODAL */}
        {createModalOpen && (
          <div className="opp-modal-backdrop" onClick={() => setCreateModalOpen(false)}>
            <div className="opp-modal-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="opp-form-header">
                <h3>Post New Opportunity</h3>
                <button
                  type="button"
                  className="opp-form-close"
                  onClick={() => setCreateModalOpen(false)}
                >
                  ✕
                </button>
              </div>
              <form className="opp-form-body" onSubmit={handleCreateSubmit}>
                <div className="opp-field">
                  <label htmlFor="opp-create-title">Opportunity Title *</label>
                  <input
                    id="opp-create-title"
                    type="text"
                    required
                    placeholder="e.g. Regional Franchise Partner Program"
                    value={createForm.title}
                    onChange={(e) => setCreateForm((p) => ({ ...p, title: e.target.value }))}
                  />
                </div>

                <div className="opp-form-row-2">
                  <div className="opp-field">
                    <label htmlFor="opp-create-category">Plan Type</label>
                    <select
                      id="opp-create-category"
                      value={createForm.category}
                      onChange={(e) => setCreateForm((p) => ({ ...p, category: e.target.value }))}
                    >
                      {CATEGORY_TABS.slice(1).map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="opp-field">
                    <label htmlFor="opp-create-badge">Badge</label>
                    <select
                      id="opp-create-badge"
                      value={createForm.badge}
                      onChange={(e) => setCreateForm((p) => ({ ...p, badge: e.target.value }))}
                    >
                      <option value="New">New</option>
                      <option value="Hot">Hot</option>
                      <option value="Popular">Popular</option>
                      <option value="Trending">Trending</option>
                    </select>
                  </div>
                </div>

                <div className="opp-form-row-2">
                  <div className="opp-field">
                    <label htmlFor="opp-create-start">Start Date</label>
                    <input
                      id="opp-create-start"
                      type="date"
                      value={createForm.startDate}
                      onChange={(e) => setCreateForm((p) => ({ ...p, startDate: e.target.value }))}
                    />
                  </div>
                  <div className="opp-field">
                    <label htmlFor="opp-create-date">Upcoming Date</label>
                    <input
                      id="opp-create-date"
                      type="date"
                      value={createForm.eventDate}
                      onChange={(e) => setCreateForm((p) => ({ ...p, eventDate: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="opp-form-row-2">
                  <div className="opp-field">
                    <label htmlFor="opp-create-country">Location (Online / Country)</label>
                    <select
                      id="opp-create-country"
                      value={createForm.country}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCreateForm((p) => ({
                          ...p,
                          country: val,
                          customCountry: val === 'Other' ? p.customCountry : '',
                          district: '',
                          customDistrict: '',
                          city: '',
                          customCity: '',
                        }));
                      }}
                    >
                      <option value="">Select Country or Online</option>
                      <option value="Online">Online</option>
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="opp-field">
                    <label htmlFor="opp-create-min-inv">Mini Investment</label>
                    <input
                      id="opp-create-min-inv"
                      type="text"
                      placeholder="e.g. ₹999 or Free"
                      value={createForm.minInvestment}
                      onChange={(e) => setCreateForm((p) => ({ ...p, minInvestment: e.target.value }))}
                    />
                  </div>
                </div>

                {Boolean(createForm.country && createForm.country !== 'Online') && (
                  <>
                    {createForm.country === 'Other' && (
                      <div className="opp-field">
                        <label htmlFor="opp-create-custom-country">Country Name</label>
                        <input
                          id="opp-create-custom-country"
                          type="text"
                          placeholder="Enter country name"
                          value={createForm.customCountry}
                          onChange={(e) =>
                            setCreateForm((p) => ({ ...p, customCountry: e.target.value }))
                          }
                        />
                      </div>
                    )}
                    <div className="opp-form-row-2">
                      <div className="opp-field">
                        <label htmlFor="opp-create-district">District</label>
                        <select
                          id="opp-create-district"
                          value={createForm.district}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCreateForm((p) => ({
                              ...p,
                              district: val,
                              customDistrict: val === 'Other' ? p.customDistrict : '',
                              city: '',
                              customCity: '',
                            }));
                          }}
                        >
                          <option value="">Select District</option>
                          {getDistrictOptions(createForm.country).map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </div>
                      <div className="opp-field">
                        <label htmlFor="opp-create-city">City</label>
                        <select
                          id="opp-create-city"
                          value={createForm.city}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCreateForm((p) => ({
                              ...p,
                              city: val,
                              customCity: val === 'Other' ? p.customCity : '',
                            }));
                          }}
                        >
                          <option value="">Select City</option>
                          {getCityOptions(createForm.country, createForm.district).map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {(createForm.district === 'Other' || createForm.city === 'Other') && (
                      <div className="opp-form-row-2">
                        {createForm.district === 'Other' && (
                          <div className="opp-field">
                            <label htmlFor="opp-create-custom-district">Other District</label>
                            <input
                              id="opp-create-custom-district"
                              type="text"
                              placeholder="Enter district name"
                              value={createForm.customDistrict}
                              onChange={(e) =>
                                setCreateForm((p) => ({ ...p, customDistrict: e.target.value }))
                              }
                            />
                          </div>
                        )}
                        {createForm.city === 'Other' && (
                          <div className="opp-field">
                            <label htmlFor="opp-create-custom-city">Other City</label>
                            <input
                              id="opp-create-custom-city"
                              type="text"
                              placeholder="Enter city name"
                              value={createForm.customCity}
                              onChange={(e) =>
                                setCreateForm((p) => ({ ...p, customCity: e.target.value }))
                              }
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                <div className="opp-form-row-2">
                  <div className="opp-field">
                    <label htmlFor="opp-create-pricing">Pricing Type</label>
                    <select
                      id="opp-create-pricing"
                      value={createForm.isFree ? 'free' : 'paid'}
                      onChange={(e) => setCreateForm((p) => ({ ...p, isFree: e.target.value === 'free' }))}
                    >
                      <option value="free">Free Entry</option>
                      <option value="paid">Paid Program</option>
                    </select>
                  </div>
                  {!createForm.isFree && (
                    <div className="opp-field">
                      <label htmlFor="opp-create-price-amount">Fee Amount (₹)</label>
                      <input
                        id="opp-create-price-amount"
                        type="number"
                        min="0"
                        placeholder="2999"
                        value={createForm.priceAmount}
                        onChange={(e) => setCreateForm((p) => ({ ...p, priceAmount: e.target.value }))}
                      />
                    </div>
                  )}
                </div>

                <div className="opp-field">
                  <label htmlFor="opp-create-wa">WhatsApp Group Link (For Register Now)</label>
                  <input
                    id="opp-create-wa"
                    type="text"
                    placeholder="https://chat.whatsapp.com/..."
                    value={createForm.whatsappGroupUrl}
                    onChange={(e) => setCreateForm((p) => ({ ...p, whatsappGroupUrl: e.target.value }))}
                  />
                </div>

                <div className="opp-form-row-2">
                  <div className="opp-field">
                    <label>Documents / PDF Upload (Optional)</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <label
                        htmlFor="opp-doc-upload"
                        style={{
                          padding: '7px 11px',
                          borderRadius: 7,
                          border: '1px solid #6220FE',
                          background: '#F5F0FF',
                          color: '#6220FE',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <FiUpload size={13} />
                        <span>{uploadingDoc ? 'Uploading...' : 'Upload PDF / Doc'}</span>
                      </label>
                      <input
                        id="opp-doc-upload"
                        type="file"
                        accept=".pdf,.doc,.docx,application/pdf"
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingDoc(true);
                          try {
                            const url = await uploadDocument(file, 'business_docs');
                            if (url) {
                              setCreateForm((p) => ({
                                ...p,
                                documentUrl: url,
                                documentName: file.name,
                              }));
                              toast.success(`Uploaded "${file.name}"`);
                            } else {
                              toast.error('Document upload failed');
                            }
                          } finally {
                            setUploadingDoc(false);
                            e.target.value = '';
                          }
                        }}
                      />
                      {!!createForm.documentUrl && (
                        <span style={{ fontSize: 11.5, color: '#15803D', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <FiFileText size={12} />
                          <span>{createForm.documentName || 'Document Attached'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="opp-field">
                    <label>Cover Image (Optional)</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <label
                        htmlFor="opp-cover-upload"
                        style={{
                          padding: '7px 11px',
                          borderRadius: 7,
                          border: '1px solid #CBD5E1',
                          background: '#F8FAFC',
                          color: '#232356',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        <FiUpload size={13} />
                        <span>{uploadingCover ? 'Uploading...' : 'Upload Image'}</span>
                      </label>
                      <input
                        id="opp-cover-upload"
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingCover(true);
                          try {
                            const url = await uploadSingleImage(file, 'opportunities');
                            if (url) {
                              setCreateForm((p) => ({ ...p, imageUrl: url }));
                              toast.success('Cover image uploaded!');
                            }
                          } finally {
                            setUploadingCover(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="opp-field">
                  <label htmlFor="opp-create-desc">Business Plan</label>
                  <textarea
                    id="opp-create-desc"
                    rows={3}
                    placeholder="Explain the business plan, earning structure, and how participants grow..."
                    value={createForm.description}
                    onChange={(e) => setCreateForm((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>

                <div className="opp-field">
                  <label htmlFor="opp-create-highlights">Key Highlights (one per line)</label>
                  <textarea
                    id="opp-create-highlights"
                    rows={2}
                    placeholder="Direct mentorship&#10;Growth playbook included"
                    value={createForm.highlights}
                    onChange={(e) => setCreateForm((p) => ({ ...p, highlights: e.target.value }))}
                  />
                </div>

                <div className="opp-modal-actions">
                  <button
                    type="button"
                    className="opp-modal-secondary-btn"
                    onClick={() => setCreateModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="opp-modal-primary-btn"
                    disabled={creating}
                  >
                    {creating ? 'Saving...' : 'Publish Opportunity'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* FILTER BOTTOM SHEET / MODAL (Mobile & Filter Button) */}
        {mobileFilterOpen && (
          <div className="opp-mob-filter-backdrop" onClick={() => setMobileFilterOpen(false)}>
            <div className="opp-mob-filter-drawer" onClick={(e) => e.stopPropagation()}>
              <div className="opp-mob-drawer-header">
                <h3>Filter Opportunities</h3>
                <button
                  type="button"
                  className="opp-clear-all-btn"
                  onClick={() => setMobileFilterOpen(false)}
                >
                  ✕
                </button>
              </div>

              <div className="opp-filter-group">
                <label className="opp-filter-label" htmlFor="mob-cat">Plan Type</label>
                <select
                  id="mob-cat"
                  className="opp-select-input"
                  value={activeCategory}
                  onChange={(e) => {
                    setActiveCategory(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="All">All Plan Types</option>
                  {CATEGORY_TABS.slice(1).map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div className="opp-filter-group">
                <label className="opp-filter-label" htmlFor="mob-loc">Location</label>
                <select
                  id="mob-loc"
                  className="opp-select-input"
                  value={locationFilter}
                  onChange={(e) => {
                    setLocationFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  {locationOptions.map((loc) => (
                    <option key={loc} value={loc}>{loc}</option>
                  ))}
                </select>
              </div>

              <div className="opp-filter-group">
                <label className="opp-filter-label" htmlFor="mob-price">Price Range</label>
                <select
                  id="mob-price"
                  className="opp-select-input"
                  value={priceRangeFilter}
                  onChange={(e) => {
                    setPriceRangeFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="All Price Ranges">All Price Ranges</option>
                  <option value="Free">Free</option>
                  <option value="Under 3000">Under ₹3,000</option>
                  <option value="3000-5000">₹3,000 - ₹5,000</option>
                  <option value="Above 5000">Above ₹5,000</option>
                </select>
              </div>

              <div className="opp-filter-group">
                <span className="opp-filter-label">Popular Tags</span>
                <div className="opp-tags-cloud">
                  {POPULAR_TAGS.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      className={`opp-pop-tag-btn ${tag.cls} ${activeTag === tag.id ? 'is-active' : ''}`}
                      onClick={() => {
                        setActiveTag((prev) => (prev === tag.id ? '' : tag.id));
                        setCurrentPage(1);
                      }}
                    >
                      {tag.emoji && <span>{tag.emoji}</span>}
                      <span>{tag.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="opp-mob-drawer-actions">
                <button type="button" className="opp-mob-btn-clear" onClick={handleClearAll}>
                  Clear All
                </button>
                <button
                  type="button"
                  className="opp-mob-btn-apply"
                  onClick={() => setMobileFilterOpen(false)}
                >
                  Apply Filters ({filteredOpportunities.length})
                </button>
              </div>
            </div>
          </div>
        )}

        <UserMobileBottomNav active="Opportunity" />
      </div>
    </>
  );
}
