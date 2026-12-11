import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiSearch,
  FiGrid,
  FiList,
  FiStar,
  FiUsers,
  FiCheckCircle,
  FiHeart,
  FiBriefcase,
  FiMonitor,
  FiBookOpen,
  FiHome,
  FiSmile,
  FiShoppingBag,
  FiArrowRight,
  FiAward,
  FiFilter,
  FiPlus,
  FiMessageSquare,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import ServiceChatDrawer from '../../components/services/ServiceChatDrawer';
import {
  fetchServiceProvidersOverview,
  registerServiceProviderApi,
  toggleFollowServiceProviderApi,
  fetchServiceConversationsApi,
} from '../../services/dashboard.service';
import { joinChat, subscribeToServiceChatEvents } from '../../services/socket.service';
import ctaRocketImg from '../../assets/figma/cta_rocket.png';
import servicesHeroArtwork from '../../assets/dashboard/services_hero_artwork.jpg';
import './ServicesPage.css';

const SERVICE_CATEGORIES = [
  { id: 'Health & Wellness', label: 'Health & Wellness', Icon: FiHeart, bg: '#EC4899' },
  { id: 'Business Services', label: 'Business Services', Icon: FiBriefcase, bg: '#3B82F6' },
  { id: 'IT & Digital', label: 'IT & Digital', Icon: FiMonitor, bg: '#6366F1' },
  { id: 'Education', label: 'Education', Icon: FiBookOpen, bg: '#0EA5E9' },
  { id: 'Home Services', label: 'Home Services', Icon: FiHome, bg: '#F59E0B' },
  { id: 'Lifestyle & Personal Care', label: 'Lifestyle & Personal Care', Icon: FiSmile, bg: '#9333EA' },
  { id: 'Other Services', label: 'Other Services', Icon: FiShoppingBag, bg: '#2563EB' },
];

function formatCompactCount(num) {
  const n = Number(num) || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

const DEFAULT_PROVIDER_FORM = {
  name: '',
  specialization: '',
  category: 'Business Services',
  location: 'Indore, Madhya Pradesh',
  phone: '',
  email: '',
  experienceYears: '5',
  bio: '',
  tags: '',
  services: [{ title: '', price: '₹2,999' }],
};

export default function ServicesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  let storedUser = {};
  try {
    storedUser = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
  } catch {
    storedUser = {};
  }
  const isUserAuthenticated = Boolean(storedUser && (storedUser.id || storedUser.email));
  const currentUserId = storedUser.id || storedUser._id || null;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Toolbar
  const [activeCategory, setActiveCategory] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All Locations');
  const [ratingFilter, setRatingFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('Most Popular');
  const [viewMode, setViewMode] = useState('grid');

  // Become a Provider Modal
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [submittingProvider, setSubmittingProvider] = useState(false);
  const [providerForm, setProviderForm] = useState(() => ({
    ...DEFAULT_PROVIDER_FORM,
    name: storedUser.name || '',
    email: storedUser.email || '',
  }));

  // Dedicated Embedded Service Section Chat (URL-driven via ?view=chats)
  const [chatProvider, setChatProvider] = useState(null);
  const [serviceChatUnread, setServiceChatUnread] = useState(0);

  const serviceChatOpen = searchParams.get('view') === 'chats';
  const urlProviderId = searchParams.get('providerId');
  const chatServiceTitle = searchParams.get('serviceTitle') || null;
  const resolvedChatProvider = useMemo(() => {
    if (chatProvider?.id) return chatProvider;
    if (!urlProviderId) return null;
    return providers.find((p) => Number(p.id) === Number(urlProviderId)) || { id: Number(urlProviderId) };
  }, [chatProvider, urlProviderId, providers]);

  const openInlineServiceChat = (prov = null, srvTitle = null) => {
    setChatProvider(prov);
    const nextParams = { view: 'chats' };
    if (prov?.id) nextParams.providerId = String(prov.id);
    if (srvTitle) nextParams.serviceTitle = srvTitle;
    setSearchParams(nextParams);
  };

  const closeInlineServiceChat = () => {
    setChatProvider(null);
    setSearchParams({});
  };

  useEffect(() => {
    let mounted = true;
    fetchServiceProvidersOverview(currentUserId)
      .then((res) => {
        if (!mounted) return;
        setProviders(Array.isArray(res.providers) ? res.providers : []);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    if (currentUserId) {
      joinChat(currentUserId);
      fetchServiceConversationsApi(currentUserId)
        .then((res) => {
          if (mounted) setServiceChatUnread(res.unreadTotal || 0);
        })
        .catch(() => {});
      const unsub = subscribeToServiceChatEvents({
        onNotification: () => {
          fetchServiceConversationsApi(currentUserId)
            .then((res) => {
              if (mounted) setServiceChatUnread(res.unreadTotal || 0);
            })
            .catch(() => {});
        },
      });
      return () => {
        mounted = false;
        unsub();
      };
    }

    return () => {
      mounted = false;
    };
  }, [currentUserId]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    SERVICE_CATEGORIES.forEach((c) => {
      counts[c.id] = 0;
    });
    providers.forEach((p) => {
      const cat = (p.category || 'Other Services').trim();
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [providers]);

  const locationOptions = useMemo(() => {
    const locs = new Set();
    providers.forEach((p) => {
      if (p.location) locs.add(p.location.split(',')[0].trim());
    });
    return ['All Locations', ...Array.from(locs)];
  }, [providers]);

  const filteredProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = providers.filter((p) => {
      if (activeCategory !== 'All' && (p.category || '').toLowerCase() !== activeCategory.toLowerCase()) {
        return false;
      }
      if (locationFilter !== 'All Locations') {
        if (!(p.location || '').toLowerCase().includes(locationFilter.toLowerCase())) return false;
      }
      if (ratingFilter === '4.5' && Number(p.rating) < 4.5) return false;
      if (ratingFilter === '4.0' && Number(p.rating) < 4.0) return false;

      if (q) {
        const tagsStr = Array.isArray(p.tags) ? p.tags.join(' ') : '';
        const hay = `${p.name || ''} ${p.specialization || ''} ${p.category || ''} ${p.location || ''} ${tagsStr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'Highest Rated') return Number(b.rating) - Number(a.rating);
      if (sortBy === 'Most Reviewed') return Number(b.reviews_count) - Number(a.reviews_count);
      if (sortBy === 'Newest') return Number(b.id) - Number(a.id);
      return Number(b.followers_count) - Number(a.followers_count);
    });
  }, [providers, activeCategory, locationFilter, ratingFilter, searchQuery, sortBy]);

  const topRatedProviders = useMemo(() => {
    return [...providers]
      .sort((a, b) => Number(b.rating) - Number(a.rating) || Number(b.followers_count) - Number(a.followers_count))
      .slice(0, 3);
  }, [providers]);

  const handleClearFilters = () => {
    setActiveCategory('All');
    setLocationFilter('All Locations');
    setRatingFilter('All');
    setSearchQuery('');
    setSortBy('Most Popular');
  };

  const handleToggleFollow = async (e, provider) => {
    e.stopPropagation();
    try {
      const res = await toggleFollowServiceProviderApi(provider.id, currentUserId);
      setProviders((prev) =>
        prev.map((item) =>
          Number(item.id) === Number(provider.id)
            ? { ...item, is_following: res.following, followers_count: res.followers_count }
            : item
        )
      );
      toast.success(
        res.following ? `Following ${provider.name}!` : `Unfollowed ${provider.name}.`
      );
    } catch (err) {
      toast.error(err.message || 'Could not update follow');
    }
  };

  const handleOpenProvider = (provider) => {
    if (!provider?.id) return;
    navigate(`/services/provider/${provider.id}`, { state: { provider } });
  };

  const handleRegisterProvider = async (e) => {
    e.preventDefault();
    if (!providerForm.name.trim() || !providerForm.specialization.trim()) {
      toast.error('Please enter your name and specialization');
      return;
    }
    setSubmittingProvider(true);
    try {
      const cleanedServices = (providerForm.services || [])
        .map((s) => ({
          title: String(s?.title || '').trim(),
          price: String(s?.price || '₹2,999').trim() || '₹2,999',
        }))
        .filter((s) => s.title.length > 0);
      const created = await registerServiceProviderApi({
        ...providerForm,
        services: cleanedServices,
        startingServiceTitle: cleanedServices[0]?.title || '',
        startingServicePrice: cleanedServices[0]?.price || '₹2,999',
        userId: currentUserId,
        avatarUrl: storedUser.avatarUrl || undefined,
      });
      setProviders((prev) => [created, ...prev]);
      setProviderModalOpen(false);
      setProviderForm({
        ...DEFAULT_PROVIDER_FORM,
        name: storedUser.name || '',
        email: storedUser.email || '',
        services: [{ title: '', price: '₹2,999' }],
      });
      toast.success('Welcome! Your Service Provider profile is live 🎉');
    } catch (err) {
      toast.error(err.message || 'Failed to register service provider');
    } finally {
      setSubmittingProvider(false);
    }
  };

  return (
    <>
      {!isUserAuthenticated && <AuthGateModal type="post" />}
      <div className={`srv-page-root ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
        <UserHeader
          user={storedUser}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />

        <div className="srv-main-wrapper">
          <UserSidebar
            activeTab="Services"
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />

          <div className="srv-scroll-container" id="srv-scroll-container">
            <div className="srv-body-wrapper">
              {serviceChatOpen ? (
                <ServiceChatDrawer
                  embedded
                  isOpen
                  onBackToServices={closeInlineServiceChat}
                  currentUserId={currentUserId}
                  initialProvider={resolvedChatProvider}
                  initialServiceTitle={chatServiceTitle}
                  availableProviders={providers}
                  onUnreadChange={setServiceChatUnread}
                />
              ) : (
                <>
              {/* 1. HERO BANNER (Figma #F0ECFF Lavender + City/Portrait Artwork) */}
              <section className="srv-hero-banner">
                <div className="srv-hero-left">
                  <span className="srv-hero-pill">
                    <FiGrid size={14} />
                    <span>Services Marketplace</span>
                  </span>
                  <h1 className="srv-hero-title">
                    Find the Best
                    <span>Service Providers</span>
                  </h1>
                  <p className="srv-hero-sub">
                    Connect with verified professionals, grow your network and explore new opportunities on FORTAA.
                  </p>
                  <div className="srv-hero-cta-row" style={{ flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="srv-btn-primary"
                      onClick={() =>
                        document.getElementById('srv-providers-section')?.scrollIntoView({ behavior: 'smooth' })
                      }
                    >
                      <span>Explore Services</span>
                      <FiArrowRight size={16} />
                    </button>
                    <button
                      type="button"
                      className="srv-btn-outline"
                      onClick={() => setProviderModalOpen(true)}
                    >
                      <FiPlus size={16} />
                      <span>Become a Provider</span>
                    </button>
                    <button
                      type="button"
                      className="srv-btn-outline"
                      onClick={() => openInlineServiceChat(null)}
                    >
                      <FiMessageSquare size={15} />
                      <span>Service Chats</span>
                      {serviceChatUnread > 0 && (
                        <span className="srv-chat-badge-pill">{serviceChatUnread}</span>
                      )}
                    </button>
                  </div>
                </div>

                <div className="srv-hero-right">
                  <img
                    src={servicesHeroArtwork}
                    alt="Verified Service Providers Artwork"
                    className="srv-hero-artwork-img"
                  />
                  <div className="srv-hero-feather-blend" aria-hidden="true" />

                  <div className="srv-grow-together-badge">
                    <div className="srv-grow-script">
                      Grow
                      <br />
                      Together
                    </div>
                    <svg width="78" height="12" viewBox="0 0 78 12" fill="none" style={{ marginTop: 2 }}>
                      <path d="M4 9C24 2 52 1 74 6" stroke="#140744" strokeWidth="2.4" strokeLinecap="round" />
                    </svg>
                  </div>

                  <div className="srv-hero-checks-panel">
                    <div className="srv-hero-check-item">
                      <span className="srv-check-dot">
                        <FiCheckCircle size={12} color="#FFFFFF" />
                      </span>
                      <span>Find Experts</span>
                    </div>
                    <div className="srv-hero-check-item">
                      <span className="srv-check-dot">
                        <FiCheckCircle size={12} color="#FFFFFF" />
                      </span>
                      <span>Build Connections</span>
                    </div>
                    <div className="srv-hero-check-item">
                      <span className="srv-check-dot">
                        <FiCheckCircle size={12} color="#FFFFFF" />
                      </span>
                      <span>Grow your Business</span>
                    </div>
                  </div>

                  <div className="srv-hero-dots-grid" aria-hidden="true">
                    {Array.from({ length: 15 }).map((_, dIdx) => (
                      <span key={dIdx} className="srv-hero-dot" />
                    ))}
                  </div>
                </div>
              </section>

              {/* 2. CATEGORY TILES STRIP (7 Categories + View All) */}
              <section className="srv-categories-grid">
                {SERVICE_CATEGORIES.map(({ id, label, Icon, bg }) => (
                  <button
                    key={id}
                    type="button"
                    className={`srv-cat-card ${activeCategory === id ? 'active' : ''}`}
                    onClick={() => setActiveCategory((prev) => (prev === id ? 'All' : id))}
                  >
                    <div className="srv-cat-icon-box" style={{ background: bg }}>
                      <Icon size={18} />
                    </div>
                    <span className="srv-cat-title">{label}</span>
                    <span className="srv-cat-count">({categoryCounts[id] ?? 0})</span>
                  </button>
                ))}

                <button
                  type="button"
                  className="srv-cat-card srv-cat-view-all"
                  onClick={handleClearFilters}
                >
                  <div className="srv-cat-icon-box" style={{ background: 'rgba(255,255,255,0.2)' }}>
                    <FiGrid size={18} />
                  </div>
                  <span className="srv-cat-title">View All Categories →</span>
                </button>
              </section>

              {/* 3. TWO-COLUMN BODY (Main Providers Grid Left + Right Sidebar) */}
              <div className="srv-content-split" id="srv-providers-section">
                {/* LEFT / MAIN PROVIDERS GRID */}
                <main className="srv-providers-main">
                  {/* Search + Sort + View Controls */}
                  <div className="srv-toolbar-bar">
                    <div className="srv-search-group">
                      <FiSearch size={16} color="#8892AC" />
                      <input
                        type="text"
                        placeholder="Search for service providers..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                      <button
                        type="button"
                        className="srv-search-submit-btn"
                        onClick={() => toast.success(`Found ${filteredProviders.length} providers`)}
                      >
                        <FiSearch size={14} />
                        <span>Search</span>
                      </button>
                    </div>

                    <div className="srv-sort-select-wrap">
                      <span style={{ color: '#64748B' }}>Sort by:</span>
                      <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                        <option value="Most Popular">Most Popular</option>
                        <option value="Highest Rated">Highest Rated</option>
                        <option value="Most Reviewed">Most Reviewed</option>
                        <option value="Newest">Newest</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      className={`srv-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid View"
                    >
                      <FiGrid size={16} />
                    </button>
                    <button
                      type="button"
                      className={`srv-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                      onClick={() => setViewMode('list')}
                      aria-label="List View"
                    >
                      <FiList size={16} />
                    </button>
                  </div>

                  {/* Providers Grid / List */}
                  <div className={`srv-providers-grid ${viewMode === 'list' ? 'list-mode' : ''}`}>
                    {loading ? (
                      Array.from({ length: 8 }).map((_, idx) => (
                        <div key={idx} className="srv-provider-card" style={{ height: 290, opacity: 0.55 }} />
                      ))
                    ) : filteredProviders.length === 0 ? (
                        <div className="srv-widget-card" style={{ gridColumn: '1 / -1', alignItems: 'center', padding: 36, textAlign: 'center' }}>
                          <h3 style={{ margin: 0 }}>
                            {providers.length === 0
                              ? 'No Service Providers Registered Yet'
                              : 'No Service Providers Found'}
                          </h3>
                          <p style={{ margin: 0, color: '#64748B', fontSize: 13 }}>
                            {providers.length === 0
                              ? 'Be the first verified provider on FORTAA and showcase your services.'
                              : 'Try clearing your search or category filter.'}
                          </p>
                          {providers.length === 0 ? (
                            <button type="button" className="srv-btn-primary" onClick={() => setProviderModalOpen(true)}>
                              Become a Service Provider →
                            </button>
                          ) : (
                            <button type="button" className="srv-btn-primary" onClick={handleClearFilters}>
                              Reset Filters
                            </button>
                          )}
                        </div>
                      ) : (
                      filteredProviders.map((prov) => (
                        <article
                          key={prov.id}
                          className={`srv-provider-card ${viewMode === 'list' ? 'list-item' : ''}`}
                          onClick={() => handleOpenProvider(prov)}
                        >
                          <div className="srv-card-photo-wrap">
                            <img
                              src={prov.avatar_url}
                              alt={prov.name}
                              className="srv-card-photo"
                              loading="lazy"
                            />
                            {prov.is_featured && (
                              <span className="srv-featured-badge">★ Featured</span>
                            )}
                            {prov.is_verified && (
                              <span className="srv-photo-verified-badge" title="Verified Provider">
                                ✓
                              </span>
                            )}
                          </div>

                          <div className="srv-card-body">
                            <div className="srv-card-name-row">
                              <h3 className="srv-card-name">{prov.name}</h3>
                            </div>
                            <span className="srv-card-spec">{prov.specialization}</span>

                            <div className="srv-card-stat-line">
                              <FiStar size={12} color="#F59E0B" />
                              <span>
                                <strong>{prov.rating}</strong> ({formatCompactCount(prov.reviews_count)} Reviews)
                              </span>
                            </div>

                            <div className="srv-card-stat-line">
                              <FiUsers size={12} color="#6220FE" />
                              <span>{formatCompactCount(prov.followers_count)} Followers</span>
                            </div>

                            <div className="srv-card-tags">
                              {(Array.isArray(prov.tags) ? prov.tags.slice(0, 2) : ['Expert']).map((tag) => (
                                <span key={tag} className="srv-card-tag">{tag}</span>
                              ))}
                            </div>

                            <div className="srv-card-actions">
                              <button
                                type="button"
                                className={`srv-btn-follow-card ${prov.is_following ? 'following' : ''}`}
                                onClick={(e) => handleToggleFollow(e, prov)}
                              >
                                {prov.is_following ? 'Following ✓' : 'Follow'}
                              </button>
                              <button
                                type="button"
                                className="srv-btn-msg-card"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openInlineServiceChat(prov);
                                }}
                              >
                                Message
                              </button>
                            </div>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </main>

                {/* RIGHT SIDEBAR (Shifted to Right side cleanly) */}
                <aside className="srv-right-sidebar">
                  {/* Top Rated Providers */}
                  <div className="srv-widget-card">
                    <div className="srv-widget-head">
                      <h3 className="srv-widget-title">
                        <FiAward size={15} color="#6220FE" />
                        <span>Top Rated Providers</span>
                      </h3>
                      <button
                        type="button"
                        className="srv-link-btn"
                        onClick={() => {
                          setSortBy('Highest Rated');
                          setActiveCategory('All');
                        }}
                      >
                        View All →
                      </button>
                    </div>

                    {topRatedProviders.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 12.5, color: '#64748B' }}>
                        No top-rated providers registered yet.
                      </p>
                    ) : (
                      topRatedProviders.map((prov) => (
                        <div
                          key={prov.id}
                          className="srv-top-provider-row"
                          onClick={() => handleOpenProvider(prov)}
                        >
                          <div className="srv-top-prov-left">
                            <img
                              src={prov.avatar_url}
                              alt={prov.name}
                              className="srv-top-prov-avatar"
                            />
                            <div style={{ minWidth: 0 }}>
                              <div className="srv-top-prov-name">{prov.name}</div>
                              <div className="srv-top-prov-rate">
                                ⭐ {prov.rating} ({formatCompactCount(prov.reviews_count)})
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`srv-mini-follow-btn ${prov.is_following ? 'following' : ''}`}
                            onClick={(e) => handleToggleFollow(e, prov)}
                          >
                            {prov.is_following ? 'Following' : 'Follow'}
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Filter Search */}
                  <div className="srv-widget-card">
                    <div className="srv-widget-head">
                      <h3 className="srv-widget-title">
                        <FiFilter size={14} color="#232356" />
                        <span>Filter Search</span>
                      </h3>
                      <button type="button" className="srv-link-btn" onClick={handleClearFilters}>
                        Clear All →
                      </button>
                    </div>

                    <div className="srv-filter-group">
                      <label className="srv-filter-label" htmlFor="srv-loc-filter">Location</label>
                      <select
                        id="srv-loc-filter"
                        className="srv-filter-select"
                        value={locationFilter}
                        onChange={(e) => setLocationFilter(e.target.value)}
                      >
                        {locationOptions.map((l) => (
                          <option key={l} value={l}>{l}</option>
                        ))}
                      </select>
                    </div>

                    <div className="srv-filter-group">
                      <label className="srv-filter-label" htmlFor="srv-cat-filter">Category</label>
                      <select
                        id="srv-cat-filter"
                        className="srv-filter-select"
                        value={activeCategory}
                        onChange={(e) => setActiveCategory(e.target.value)}
                      >
                        <option value="All">All Categories</option>
                        {SERVICE_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="srv-filter-group">
                      <label className="srv-filter-label" htmlFor="srv-rating-filter">Rating</label>
                      <select
                        id="srv-rating-filter"
                        className="srv-filter-select"
                        value={ratingFilter}
                        onChange={(e) => setRatingFilter(e.target.value)}
                      >
                        <option value="All">All Ratings</option>
                        <option value="4.5">4.5+ Stars</option>
                        <option value="4.0">4+ Stars</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      className="srv-apply-filter-btn"
                      onClick={() => toast.success(`Showing ${filteredProviders.length} matching providers`)}
                    >
                      Apply Filters
                    </button>
                  </div>

                  {/* Become a Service Provider Rocket Card */}
                  <div className="srv-rocket-promo">
                    <div className="srv-rocket-copy">
                      <h3 className="srv-rocket-title">Become a Service Provider</h3>
                      <p className="srv-rocket-sub">Showcase your skills &amp; grow with FORTAA.</p>
                      <button
                        type="button"
                        className="srv-rocket-btn"
                        onClick={() => setProviderModalOpen(true)}
                      >
                        Register Now →
                      </button>
                    </div>
                    <img src={ctaRocketImg} alt="Rocket" className="srv-rocket-img" />
                  </div>
                </aside>
              </div>

              {/* 4. BOTTOM CTA FOOTER BANNER */}
              <section className="srv-join-footer-banner">
                <div className="srv-join-banner-left">
                  <div className="srv-join-icon-box">
                    <FiUsers size={26} color="#FFFFFF" />
                  </div>
                  <div>
                    <h2 className="srv-join-title">Join FORTAA Today</h2>
                    <p className="srv-join-sub">
                      Connect with top professionals, grow your network and explore new opportunities.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="srv-join-white-btn"
                  onClick={() => setProviderModalOpen(true)}
                >
                  Register Now →
                </button>
              </section>
                </>
              )}
            </div>
          </div>
        </div>

        {/* BECOME A SERVICE PROVIDER MODAL */}
        {providerModalOpen && (
          <div className="srv-modal-backdrop" onClick={() => setProviderModalOpen(false)}>
            <div className="srv-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="srv-modal-head">
                <h3>Become a Service Provider</h3>
                <button
                  type="button"
                  className="srv-link-btn"
                  style={{ color: '#FFFFFF', fontSize: 18 }}
                  onClick={() => setProviderModalOpen(false)}
                >
                  ✕
                </button>
              </div>
              <form className="srv-modal-body" onSubmit={handleRegisterProvider}>
                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="sp-name">Full Name *</label>
                    <input
                      id="sp-name"
                      required
                      value={providerForm.name}
                      onChange={(e) => setProviderForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="e.g. Amit Verma"
                    />
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sp-spec">Specialization *</label>
                    <input
                      id="sp-spec"
                      required
                      value={providerForm.specialization}
                      onChange={(e) => setProviderForm((p) => ({ ...p, specialization: e.target.value }))}
                      placeholder="e.g. Digital Marketing Specialist"
                    />
                  </div>
                </div>

                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="sp-cat">Category</label>
                    <select
                      id="sp-cat"
                      value={providerForm.category}
                      onChange={(e) => setProviderForm((p) => ({ ...p, category: e.target.value }))}
                    >
                      {SERVICE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sp-loc">Location</label>
                    <input
                      id="sp-loc"
                      value={providerForm.location}
                      onChange={(e) => setProviderForm((p) => ({ ...p, location: e.target.value }))}
                      placeholder="Indore, Madhya Pradesh"
                    />
                  </div>
                </div>

                <div className="srv-form-2col">
                  <div className="srv-field">
                    <label htmlFor="sp-phone">Phone</label>
                    <input
                      id="sp-phone"
                      value={providerForm.phone}
                      onChange={(e) => setProviderForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="+91 98765 43210"
                    />
                  </div>
                  <div className="srv-field">
                    <label htmlFor="sp-email">Email</label>
                    <input
                      id="sp-email"
                      type="email"
                      value={providerForm.email}
                      onChange={(e) => setProviderForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="you@example.com"
                    />
                  </div>
                </div>

                <div className="srv-services-multi-wrap">
                  <div className="srv-services-multi-head">
                    <label>Services Offered (Multiple Allowed)</label>
                    <button
                      type="button"
                      className="srv-add-service-row-btn"
                      onClick={() =>
                        setProviderForm((p) => ({
                          ...p,
                          services: [...(p.services || []), { title: '', price: '₹2,999' }],
                        }))
                      }
                    >
                      <FiPlus size={13} />
                      <span>Add More Service</span>
                    </button>
                  </div>
                  {(providerForm.services || []).map((srvItem, idx) => (
                    <div key={idx} className="srv-service-multi-row">
                      <div className="srv-field">
                        <label htmlFor={`sp-srv-title-${idx}`}>
                          Service Title {idx + 1}
                        </label>
                        <input
                          id={`sp-srv-title-${idx}`}
                          value={srvItem.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setProviderForm((p) => ({
                              ...p,
                              services: p.services.map((it, i) => (i === idx ? { ...it, title: val } : it)),
                            }));
                          }}
                          placeholder="e.g. SEO Audit & Growth Plan"
                        />
                      </div>
                      <div className="srv-field">
                        <label htmlFor={`sp-srv-price-${idx}`}>Starting Price</label>
                        <input
                          id={`sp-srv-price-${idx}`}
                          value={srvItem.price}
                          onChange={(e) => {
                            const val = e.target.value;
                            setProviderForm((p) => ({
                              ...p,
                              services: p.services.map((it, i) => (i === idx ? { ...it, price: val } : it)),
                            }));
                          }}
                          placeholder="₹2,999"
                        />
                      </div>
                      {(providerForm.services || []).length > 1 && (
                        <button
                          type="button"
                          className="srv-remove-service-row-btn"
                          title="Remove service"
                          onClick={() =>
                            setProviderForm((p) => ({
                              ...p,
                              services: p.services.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="srv-field">
                  <label htmlFor="sp-bio">About / Bio</label>
                  <textarea
                    id="sp-bio"
                    rows={3}
                    value={providerForm.bio}
                    onChange={(e) => setProviderForm((p) => ({ ...p, bio: e.target.value }))}
                    placeholder="Highlight your experience and how you help Fortaa members..."
                  />
                </div>

                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
                  <button type="button" className="srv-btn-outline" onClick={() => setProviderModalOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="srv-btn-primary" disabled={submittingProvider}>
                    {submittingProvider ? 'Publishing...' : 'Register Service Profile'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <UserMobileBottomNav active="Services" />
      </div>
    </>
  );
}
