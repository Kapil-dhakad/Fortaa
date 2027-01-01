import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiSearch,
  FiSliders,
  FiArrowRight,
  FiArrowLeft,
  FiPlus,
  FiCalendar,
  FiCheck,
  FiUpload,
  FiUsers,
  FiBriefcase,
  FiTrash2,
  FiBookmark,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import {
  fetchCompaniesApi,
  createCompanyApi,
  joinCompanyApi,
  toggleFollowCompanyApi,
  toggleInterestCompanyApi,
} from '../../services/company.service';
import { uploadSingleImage } from '../../services/upload.service';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../../utils/avatarFallback';
import oppVictorySkyline from '../../assets/landing/opp_victory_skyline.jpg';
import './CompaniesPage.css';

const BUSINESS_TYPES = [
  'Direct Selling / Network Marketing',
  'Technology & SaaS',
  'E-Commerce & Trading',
  'Health & Wellness',
  'Education & Learning',
  'Finance & Investment',
  'Renewable Energy',
  'Business & Consulting Services',
];

const COMPANY_CATEGORIES = [
  'Technology & Networking',
  'E-commerce & Trading',
  'Health & Wellness',
  'Renewable Energy',
  'Education & Learning',
  'Finance & Investment',
  'Lifestyle & Fashion',
  'Digital Marketing',
];

export default function CompaniesPage({ initialView = 'all' }) {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Main View: 'all' | 'my' | 'create' | 'joinedConfirm'
  const [mainView, setMainView] = useState(initialView);

  // Tabs & Query state
  const [allTab, setAllTab] = useState('all'); // all | active | popular | joined
  const [myTab, setMyTab] = useState('joined'); // joined | created | interested
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [page, setPage] = useState(1);

  // Data state
  const [companies, setCompanies] = useState([]);
  const [counts, setCounts] = useState({
    all: 0,
    active: 0,
    popular: 0,
    joined: 0,
    created: 0,
    interested: 0,
  });
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  // Join Confirmation Receipt State (Figma Screen 2)
  const [joinConfirmData, setJoinConfirmData] = useState(null);

  // 4-Step Create Company Wizard State (Figma Screens 4-7)
  const [wizardStep, setWizardStep] = useState(1);
  const [submittingCompany, setSubmittingCompany] = useState(false);
  const [uploadingKey, setUploadingKey] = useState('');
  const [formState, setFormState] = useState({
    name: '',
    businessType: '',
    category: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    location: 'India',
    about: '',
    mission: '',
    vision: '',
    website: '',
    teamSize: '11-50 members',
    logoUrl: '',
    coverUrl: '',
    extraMediaUrl: '',
    products: [],
  });

  const [draftProduct, setDraftProduct] = useState({
    name: '',
    description: '',
    category: '',
    price: '',
    imageUrl: '',
  });

  useEffect(() => {
    setMainView(initialView);
    setPage(1);
  }, [initialView]);

  const activeApiTab = mainView === 'my' ? myTab : allTab;

  const loadCompanies = useCallback(async () => {
    if (mainView === 'create' || mainView === 'joinedConfirm') return;
    setLoading(true);
    const res = await fetchCompaniesApi({
      tab: activeApiTab,
      search: searchQuery,
      category: selectedCategory,
      page,
      limit: mainView === 'my' ? 5 : 6,
    });
    if (res?.success) {
      setCompanies(res.companies || []);
      if (res.counts) setCounts(res.counts);
      if (res.categories) setCategories(res.categories);
      if (res.pagination) setPagination(res.pagination);
    }
    setLoading(false);
  }, [mainView, activeApiTab, searchQuery, selectedCategory, page]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const handleJoinCompany = async (company) => {
    const res = await joinCompanyApi(company.id);
    if (!res?.success) {
      toast.error(res?.message || 'Unable to join company.');
      return;
    }
    setJoinConfirmData({
      ...res.confirmation,
      logoUrl: company.logoUrl,
    });
    setMainView('joinedConfirm');
    loadCompanies();
  };

  const handleToggleFollow = async (companyId) => {
    const res = await toggleFollowCompanyApi(companyId);
    if (!res?.success) {
      toast.error('Please log in to follow companies.');
      return;
    }
    setCompanies((prev) =>
      prev.map((c) =>
        c.id === companyId
          ? { ...c, isFollowing: res.isFollowing, followersCount: res.followersCount }
          : c
      )
    );
  };

  const handleToggleInterest = async (companyId) => {
    const res = await toggleInterestCompanyApi(companyId);
    if (!res?.success) {
      toast.error('Please log in first.');
      return;
    }
    setCompanies((prev) =>
      prev.map((c) => (c.id === companyId ? { ...c, isInterested: res.isInterested } : c))
    );
    toast.success(res.isInterested ? 'Added to Interested Companies' : 'Removed from Interested');
    loadCompanies();
  };

  const handleImageUpload = async (file, targetField) => {
    if (!file) return;
    setUploadingKey(targetField);
    try {
      const up = await uploadSingleImage(file, 'companies');
      if (up?.url || up?.imageUrl) {
        const finalUrl = up.url || up.imageUrl;
        if (targetField === 'draftProductImage') {
          setDraftProduct((p) => ({ ...p, imageUrl: finalUrl }));
        } else {
          setFormState((f) => ({ ...f, [targetField]: finalUrl }));
        }
        toast.success('Image uploaded');
      } else {
        toast.error('Upload failed');
      }
    } catch {
      toast.error('Upload error');
    } finally {
      setUploadingKey('');
    }
  };

  const handleAddProductDraft = () => {
    if (!draftProduct.name.trim()) {
      toast.error('Please enter Product / Service Name');
      return;
    }
    setFormState((prev) => ({
      ...prev,
      products: [...prev.products, { ...draftProduct }],
    }));
    setDraftProduct({ name: '', description: '', category: '', price: '', imageUrl: '' });
    toast.success('Product/Service added to list');
  };

  const handleWizardNext = () => {
    if (wizardStep === 1) {
      if (!formState.name.trim() || !formState.businessType || !formState.category) {
        toast.error('Please fill Business Name, Business Type, and Category.');
        return;
      }
      setWizardStep(2);
      return;
    }
    if (wizardStep === 2) {
      if (!formState.about.trim() || !formState.mission.trim() || !formState.vision.trim()) {
        toast.error('Please fill About Company, Mission, and Vision.');
        return;
      }
      setWizardStep(3);
      return;
    }
    if (wizardStep === 3) {
      if (draftProduct.name.trim()) {
        setFormState((prev) => ({
          ...prev,
          products: [...prev.products, { ...draftProduct }],
        }));
        setDraftProduct({ name: '', description: '', category: '', price: '', imageUrl: '' });
      }
      setWizardStep(4);
    }
  };

  const handlePublishCompany = async () => {
    setSubmittingCompany(true);
    const mediaUrls = [formState.logoUrl, formState.coverUrl, formState.extraMediaUrl].filter(Boolean);
    const res = await createCompanyApi({
      name: formState.name,
      businessType: formState.businessType,
      category: formState.category,
      startDate: formState.startDate,
      endDate: formState.endDate,
      location: formState.location,
      about: formState.about,
      mission: formState.mission,
      vision: formState.vision,
      website: formState.website,
      teamSize: formState.teamSize,
      logoUrl: formState.logoUrl,
      coverUrl: formState.coverUrl,
      mediaUrls,
      products: formState.products,
    });
    setSubmittingCompany(false);
    if (!res?.success) {
      toast.error(res?.message || 'Failed to publish company.');
      return;
    }
    toast.success('Company published successfully!');
    navigate(`/companies/${res.company.id}`);
  };

  const renderPagination = () => {
    const totalPages = pagination.totalPages || 1;
    const pages = Array.from({ length: totalPages }, (_, i) => i + 1);
    return (
      <div className="cmp-pagination">
        <button
          type="button"
          className="cmp-page-btn"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          aria-label="Previous page"
        >
          ‹
        </button>
        {pages.map((pNum) => (
          <button
            key={pNum}
            type="button"
            className={`cmp-page-btn ${pNum === page ? 'active' : ''}`}
            onClick={() => setPage(pNum)}
          >
            {pNum}
          </button>
        ))}
        <button
          type="button"
          className="cmp-page-btn"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          aria-label="Next page"
        >
          ›
        </button>
        <button
          type="button"
          className="cmp-page-btn"
          disabled={page >= totalPages}
          onClick={() => setPage(totalPages)}
          aria-label="Last page"
        >
          »
        </button>
      </div>
    );
  };

  return (
    <div className="cmp-page-root">
      <UserHeader onMenuToggle={() => setMobileMenuOpen((v) => !v)} />
      <div className="cmp-main-wrapper">
        <UserSidebar
          activeTab="Companies"
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        <main className="cmp-scroll-container">
          <div className="cmp-body-wrapper">
            {/* Top Mode Switcher: All Companies | My Companies | + Create Company */}
            <div className="cmp-topbar-switch">
              <div className="cmp-view-pills">
                <button
                  type="button"
                  className={`cmp-view-pill ${mainView === 'all' ? 'active' : ''}`}
                  onClick={() => {
                    setMainView('all');
                    setPage(1);
                  }}
                >
                  <FiBriefcase size={15} />
                  <span>All Companies</span>
                </button>
                <button
                  type="button"
                  className={`cmp-view-pill ${mainView === 'my' ? 'active' : ''}`}
                  onClick={() => {
                    setMainView('my');
                    setPage(1);
                  }}
                >
                  <FiUsers size={15} />
                  <span>My Companies</span>
                </button>
              </div>

              <button
                type="button"
                className="cmp-create-primary-btn"
                onClick={() => {
                  setWizardStep(1);
                  setMainView('create');
                }}
              >
                <FiPlus size={16} />
                <span>Create New Company</span>
              </button>
            </div>

            {/* ── VIEW 1: ALL COMPANIES (Figma Screen 1) ── */}
            {mainView === 'all' && (
              <>
                <section className="cmp-hero-banner">
                  <img
                    src={oppVictorySkyline}
                    alt="Explore Top Companies"
                    className="cmp-hero-skyline"
                  />
                  <div className="cmp-hero-gradient" />
                  <div className="cmp-hero-content">
                    <h1 className="cmp-hero-title">Explore Top Companies</h1>
                    <p className="cmp-hero-desc">
                      Discover trusted companies, explore opportunities, and be part of something bigger.
                    </p>
                    <div className="cmp-hero-actions">
                      <button
                        type="button"
                        className="cmp-hero-btn"
                        onClick={() => {
                          setWizardStep(1);
                          setMainView('create');
                        }}
                      >
                        <span>List Your Business</span>
                        <FiArrowRight size={15} />
                      </button>
                      <button
                        type="button"
                        className="cmp-hero-secondary-btn"
                        onClick={() => {
                          setMainView('my');
                          setMyTab('joined');
                        }}
                      >
                        <span>My Joined ({counts.joined})</span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* 4 Equal Tabs Row */}
                <div className="cmp-tabs-grid">
                  {[
                    { key: 'all', label: `All Companies (${counts.all})` },
                    { key: 'active', label: `Active (${counts.active})` },
                    { key: 'popular', label: `Popular (${counts.popular})` },
                    { key: 'joined', label: `My Joined (${counts.joined})` },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      className={`cmp-tab-btn ${allTab === t.key ? 'active' : ''}`}
                      onClick={() => {
                        setAllTab(t.key);
                        setPage(1);
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Search + Filter */}
                <div className="cmp-search-row">
                  <div className="cmp-search-box">
                    <FiSearch size={18} color="#8892AC" />
                    <input
                      type="text"
                      placeholder="Search people, posts, companies, products, opportunities..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className={`cmp-filter-btn ${showFilters ? 'active' : ''}`}
                    onClick={() => setShowFilters((v) => !v)}
                    title="Filter by category"
                    aria-label="Filter companies"
                  >
                    <FiSliders size={18} />
                  </button>
                </div>

                {showFilters && categories.length > 0 && (
                  <div className="cmp-category-chips">
                    <button
                      type="button"
                      className={`cmp-cat-chip ${selectedCategory === 'all' ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedCategory('all');
                        setPage(1);
                      }}
                    >
                      All Industries
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`cmp-cat-chip ${selectedCategory === cat ? 'active' : ''}`}
                        onClick={() => {
                          setSelectedCategory(cat);
                          setPage(1);
                        }}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}

                {/* 3-Col Company Cards */}
                {loading ? (
                  <div className="cmp-empty-box">Loading companies...</div>
                ) : companies.length === 0 ? (
                  <div className="cmp-empty-box">
                    No companies found. Try clearing your filter or create your own company!
                  </div>
                ) : (
                  <div className="cmp-cards-grid">
                    {companies.map((c) => (
                      <article key={c.id} className="cmp-card">
                        <div className="cmp-card-top">
                          <div className="cmp-card-identity">
                            <img
                              src={c.logoUrl || buildInitialsAvatarDataUri(c.name)}
                              alt={c.name}
                              className="cmp-card-logo"
                              referrerPolicy="no-referrer"
                              onClick={() => navigate(`/companies/${c.id}`)}
                              onError={(e) => handleAvatarImageError(e, c.name)}
                            />
                            <span className="cmp-status-pill">{c.status || 'Active'}</span>
                          </div>

                          <div>
                            <h2
                              className="cmp-card-name"
                              title={c.name}
                              onClick={() => navigate(`/companies/${c.id}`)}
                            >
                              {c.name}
                            </h2>
                            <p className="cmp-card-industry" title={c.category}>
                              {c.category || c.businessType}
                            </p>
                          </div>

                          <div className="cmp-card-meta-row">
                            <span>{c.followersCount || 0} followers</span>
                            <span>·</span>
                            <span>{c.membersCount || 0} members</span>
                            {c.productsCount > 0 && (
                              <>
                                <span>·</span>
                                <span>{c.productsCount} offerings</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="cmp-card-actions">
                          <button
                            type="button"
                            className="cmp-view-details-btn"
                            onClick={() => navigate(`/companies/${c.id}`)}
                          >
                            <span>View Details</span>
                            <FiArrowRight size={13} />
                          </button>

                          <div className="cmp-card-quick-btns">
                            <button
                              type="button"
                              className={`cmp-follow-icon-btn ${c.isFollowing ? 'active' : ''}`}
                              onClick={() => handleToggleFollow(c.id)}
                              title={c.isFollowing ? 'Following' : 'Follow company'}
                            >
                              {c.isFollowing ? 'Following' : '+ Follow'}
                            </button>
                            <button
                              type="button"
                              className={`cmp-join-sm-btn ${c.isJoined ? 'joined' : ''}`}
                              onClick={() =>
                                c.isJoined ? navigate(`/companies/${c.id}`) : handleJoinCompany(c)
                              }
                            >
                              {c.isJoined ? 'Joined' : 'Join'}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {renderPagination()}
              </>
            )}

            {/* ── VIEW 2: MY COMPANIES (Figma Screen 3) ── */}
            {mainView === 'my' && (
              <>
                <h1 className="cmp-my-heading">My Companies</h1>

                <div className="cmp-tabs-grid cols-3">
                  {[
                    { key: 'joined', label: `Joined (${counts.joined})` },
                    { key: 'created', label: `Created (${counts.created})` },
                    { key: 'interested', label: `Interested (${counts.interested})` },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      className={`cmp-tab-btn ${myTab === t.key ? 'active' : ''}`}
                      onClick={() => {
                        setMyTab(t.key);
                        setPage(1);
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="cmp-search-row">
                  <div className="cmp-search-box">
                    <FiSearch size={18} color="#8892AC" />
                    <input
                      type="text"
                      placeholder="Search your joined, created or saved companies..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className={`cmp-filter-btn ${showFilters ? 'active' : ''}`}
                    onClick={() => setShowFilters((v) => !v)}
                    aria-label="Filter my companies"
                  >
                    <FiSliders size={18} />
                  </button>
                </div>

                {loading ? (
                  <div className="cmp-empty-box">Loading your companies...</div>
                ) : companies.length === 0 ? (
                  <div className="cmp-empty-box">
                    No companies in <strong>{myTab}</strong> yet. Explore All Companies or create one!
                  </div>
                ) : (
                  <div className="cmp-my-list">
                    {companies.map((c) => {
                      const pct = c.progressPct || 70;
                      const dateText = c.joinedAt
                        ? `Joined on ${new Date(c.joinedAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}`
                        : `Active since ${c.startDate || '2026'}`;
                      return (
                        <article key={c.id} className="cmp-my-card">
                          <div className="cmp-my-card-main">
                            <div className="cmp-my-card-left">
                              <img
                                src={c.logoUrl || buildInitialsAvatarDataUri(c.name)}
                                alt={c.name}
                                className="cmp-card-logo"
                                referrerPolicy="no-referrer"
                                onClick={() => navigate(`/companies/${c.id}`)}
                                onError={(e) => handleAvatarImageError(e, c.name)}
                              />
                              <div style={{ minWidth: 0 }}>
                                <h2
                                  className="cmp-card-name"
                                  onClick={() => navigate(`/companies/${c.id}`)}
                                >
                                  {c.name}
                                </h2>
                                <p className="cmp-card-industry">{c.category || c.businessType}</p>
                                <div className="cmp-my-date-row">
                                  <FiCalendar size={14} />
                                  <span>{dateText}</span>
                                </div>
                              </div>
                            </div>

                            <div className="cmp-my-card-right">
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                {c.isInterested && (
                                  <button
                                    type="button"
                                    className="cmp-follow-icon-btn active"
                                    onClick={() => handleToggleInterest(c.id)}
                                    title="Remove interest"
                                  >
                                    <FiBookmark size={13} /> Saved
                                  </button>
                                )}
                                <span className="cmp-status-pill">{c.status || 'Active'}</span>
                              </div>
                              <button
                                type="button"
                                className="cmp-view-details-btn"
                                onClick={() => navigate(`/companies/${c.id}`)}
                              >
                                <span>View Details</span>
                                <FiArrowRight size={13} />
                              </button>
                            </div>
                          </div>

                          <div className="cmp-progress-section">
                            <span className="cmp-progress-label">Progress</span>
                            <div className="cmp-progress-bar-row">
                              <div className="cmp-progress-track">
                                <div className="cmp-progress-fill" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="cmp-progress-pct">{pct}%</span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {renderPagination()}
              </>
            )}

            {/* ── VIEW 3: JOIN CONFIRMATION (Figma Screen 2) ── */}
            {mainView === 'joinedConfirm' && joinConfirmData && (
              <section className="cmp-join-confirm-wrap">
                <div className="cmp-confirm-badge-icon">
                  <FiCheck size={52} strokeWidth={3} />
                </div>

                <h1 className="cmp-confirm-title">You&apos;re in.</h1>
                <p className="cmp-confirm-sub">
                  You have successfully joined <strong>{joinConfirmData.companyName}</strong>.
                </p>

                <div className="cmp-confirm-company-pill">
                  <img
                    src={
                      joinConfirmData.logoUrl ||
                      buildInitialsAvatarDataUri(joinConfirmData.companyName)
                    }
                    alt={joinConfirmData.companyName}
                    style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover' }}
                  />
                  <strong style={{ color: '#232356', fontSize: 15 }}>
                    {joinConfirmData.companyName}
                  </strong>
                </div>

                <div className="cmp-confirm-stats-row">
                  <div className="cmp-confirm-stat-box">
                    <span className="cmp-confirm-stat-label">Your Member ID</span>
                    <span className="cmp-confirm-stat-val">{joinConfirmData.memberId}</span>
                  </div>
                  <div className="cmp-confirm-stat-box">
                    <span className="cmp-confirm-stat-label">Join Date</span>
                    <span className="cmp-confirm-stat-val">{joinConfirmData.joinDate}</span>
                  </div>
                  <div className="cmp-confirm-stat-box">
                    <span className="cmp-confirm-stat-label">Placement</span>
                    <span className="cmp-confirm-stat-val">{joinConfirmData.placement}</span>
                  </div>
                </div>

                <div className="cmp-whats-next-card">
                  <h3>What&apos;s Next?</h3>
                  <div className="cmp-next-step-item">
                    <span className="cmp-next-check">
                      <FiCheck size={16} />
                    </span>
                    <span>Explore company products and services</span>
                  </div>
                  <div className="cmp-next-step-item">
                    <span className="cmp-next-check">
                      <FiCheck size={16} />
                    </span>
                    <span>Connect with your team members</span>
                  </div>
                  <div className="cmp-next-step-item">
                    <span className="cmp-next-check">
                      <FiCheck size={16} />
                    </span>
                    <span>Start your growth journey</span>
                  </div>
                </div>

                <div className="cmp-confirm-actions">
                  <button
                    type="button"
                    className="cmp-confirm-btn-primary"
                    onClick={() => navigate(`/companies/${joinConfirmData.companyId}`)}
                  >
                    Go to Company Dashboard
                  </button>
                  <button
                    type="button"
                    className="cmp-confirm-btn-outline"
                    onClick={() => {
                      setMyTab('joined');
                      setMainView('my');
                    }}
                  >
                    View My Companies
                  </button>
                </div>
              </section>
            )}

            {/* ── VIEW 4: CREATE NEW COMPANY 4-STEP WIZARD (Figma Screens 4-7) ── */}
            {mainView === 'create' && (
              <section className="cmp-wizard-wrap">
                <div className="cmp-wizard-header">
                  <h1>Create New Company</h1>
                  <p>
                    {wizardStep === 1 && 'Fill in the basic details to start your company.'}
                    {wizardStep === 2 && 'Tell us more about your company.'}
                    {wizardStep === 3 && 'Add your product & Services'}
                    {wizardStep === 4 && 'Add media, preview your company page, and publish.'}
                  </p>
                </div>

                <div className="cmp-stepper-row">
                  {[
                    { num: 1, label: 'Basic Detail' },
                    { num: 2, label: 'About & vision' },
                    { num: 3, label: 'Products & Services' },
                    { num: 4, label: 'Opportunities & Media' },
                  ].map((s) => (
                    <div
                      key={s.num}
                      className={`cmp-step-item ${
                        wizardStep === s.num ? 'active' : wizardStep > s.num ? 'done' : ''
                      }`}
                      onClick={() => {
                        if (s.num < wizardStep) setWizardStep(s.num);
                      }}
                    >
                      <div className="cmp-step-circle">
                        {wizardStep > s.num ? <FiCheck size={18} /> : s.num}
                      </div>
                      <span className="cmp-step-label">{s.label}</span>
                    </div>
                  ))}
                </div>

                {/* Step 1: Basic Detail */}
                {wizardStep === 1 && (
                  <div className="cmp-form-grid">
                    <div className="cmp-field">
                      <label>
                        Business Name<span className="cmp-req">*</span>
                      </label>
                      <input
                        type="text"
                        className="cmp-input"
                        placeholder="Enter your Business Name"
                        value={formState.name}
                        onChange={(e) => setFormState((f) => ({ ...f, name: e.target.value }))}
                      />
                    </div>

                    <div className="cmp-field">
                      <label>
                        Business Type<span className="cmp-req">*</span>
                      </label>
                      <select
                        className="cmp-select"
                        value={formState.businessType}
                        onChange={(e) =>
                          setFormState((f) => ({ ...f, businessType: e.target.value }))
                        }
                      >
                        <option value="">Select business Type</option>
                        {BUSINESS_TYPES.map((bt) => (
                          <option key={bt} value={bt}>
                            {bt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="cmp-field">
                      <label>
                        Category<span className="cmp-req">*</span>
                      </label>
                      <select
                        className="cmp-select"
                        value={formState.category}
                        onChange={(e) => setFormState((f) => ({ ...f, category: e.target.value }))}
                      >
                        <option value="">Select category</option>
                        {COMPANY_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="cmp-form-two-col">
                      <div className="cmp-field">
                        <label>
                          Start Date<span className="cmp-req">*</span>
                        </label>
                        <input
                          type="date"
                          className="cmp-input"
                          value={formState.startDate}
                          onChange={(e) =>
                            setFormState((f) => ({ ...f, startDate: e.target.value }))
                          }
                        />
                      </div>

                      <div className="cmp-field">
                        <label>End Date (Optional)</label>
                        <input
                          type="date"
                          className="cmp-input"
                          value={formState.endDate}
                          onChange={(e) =>
                            setFormState((f) => ({ ...f, endDate: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <div className="cmp-field">
                      <label>Headquarters / Location</label>
                      <input
                        type="text"
                        className="cmp-input"
                        placeholder="e.g. Indore, Madhya Pradesh, India"
                        value={formState.location}
                        onChange={(e) => setFormState((f) => ({ ...f, location: e.target.value }))}
                      />
                    </div>
                  </div>
                )}

                {/* Step 2: About & Vision */}
                {wizardStep === 2 && (
                  <div className="cmp-form-grid">
                    <div className="cmp-field">
                      <label>
                        About Company<span className="cmp-req">*</span>
                      </label>
                      <textarea
                        className="cmp-textarea"
                        maxLength={500}
                        placeholder="Write a short description about your company..."
                        value={formState.about}
                        onChange={(e) => setFormState((f) => ({ ...f, about: e.target.value }))}
                      />
                      <span className="cmp-char-count">{formState.about.length}/500</span>
                    </div>

                    <div className="cmp-field">
                      <label>
                        Mission<span className="cmp-req">*</span>
                      </label>
                      <textarea
                        className="cmp-textarea"
                        placeholder="Enter mission statement..."
                        value={formState.mission}
                        onChange={(e) => setFormState((f) => ({ ...f, mission: e.target.value }))}
                      />
                    </div>

                    <div className="cmp-field">
                      <label>
                        Vision<span className="cmp-req">*</span>
                      </label>
                      <textarea
                        className="cmp-textarea"
                        placeholder="Enter Vision statement..."
                        value={formState.vision}
                        onChange={(e) => setFormState((f) => ({ ...f, vision: e.target.value }))}
                      />
                    </div>

                    <div className="cmp-form-two-col">
                      <div className="cmp-field">
                        <label>Website (Optional)</label>
                        <input
                          type="url"
                          className="cmp-input"
                          placeholder="https://yourcompany.com"
                          value={formState.website}
                          onChange={(e) =>
                            setFormState((f) => ({ ...f, website: e.target.value }))
                          }
                        />
                      </div>
                      <div className="cmp-field">
                        <label>Company Size</label>
                        <select
                          className="cmp-select"
                          value={formState.teamSize}
                          onChange={(e) =>
                            setFormState((f) => ({ ...f, teamSize: e.target.value }))
                          }
                        >
                          <option value="1-10 members">1-10 members</option>
                          <option value="11-50 members">11-50 members</option>
                          <option value="51-200 members">51-200 members</option>
                          <option value="201-500 members">201-500 members</option>
                          <option value="500+ members">500+ members</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 3: Products & Services */}
                {wizardStep === 3 && (
                  <div className="cmp-form-grid">
                    <h2 style={{ margin: 0, fontSize: 20, color: '#232356' }}>
                      Add Product/Services
                    </h2>

                    <div className="cmp-field">
                      <label>
                        Name<span className="cmp-req">*</span>
                      </label>
                      <input
                        type="text"
                        className="cmp-input"
                        placeholder="Enter your product/services Name"
                        value={draftProduct.name}
                        onChange={(e) => setDraftProduct((p) => ({ ...p, name: e.target.value }))}
                      />
                    </div>

                    <div className="cmp-field">
                      <label>
                        Description<span className="cmp-req">*</span>
                      </label>
                      <textarea
                        className="cmp-textarea"
                        maxLength={200}
                        placeholder="Describe your product/services..."
                        value={draftProduct.description}
                        onChange={(e) =>
                          setDraftProduct((p) => ({ ...p, description: e.target.value }))
                        }
                      />
                      <span className="cmp-char-count">{draftProduct.description.length}/200</span>
                    </div>

                    <div className="cmp-form-two-col">
                      <div className="cmp-field">
                        <label>
                          Category<span className="cmp-req">*</span>
                        </label>
                        <select
                          className="cmp-select"
                          value={draftProduct.category}
                          onChange={(e) =>
                            setDraftProduct((p) => ({ ...p, category: e.target.value }))
                          }
                        >
                          <option value="">Select category</option>
                          {COMPANY_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="cmp-field">
                        <label>Price (Optional)</label>
                        <input
                          type="text"
                          className="cmp-input"
                          placeholder="e.g. ₹999 / Free / Custom"
                          value={draftProduct.price}
                          onChange={(e) =>
                            setDraftProduct((p) => ({ ...p, price: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <div className="cmp-field">
                      <label>Image/Icon</label>
                      <label className="cmp-upload-drop">
                        <FiUpload size={22} color="#5A2CE4" />
                        <span>
                          {uploadingKey === 'draftProductImage'
                            ? 'Uploading...'
                            : draftProduct.imageUrl
                            ? 'Product image uploaded (click to change)'
                            : 'Click to upload png/jpg product image'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(e) =>
                            handleImageUpload(e.target.files?.[0], 'draftProductImage')
                          }
                        />
                      </label>
                    </div>

                    <div>
                      <button
                        type="button"
                        className="cmp-btn-next"
                        style={{ minWidth: 160, height: 42 }}
                        onClick={handleAddProductDraft}
                      >
                        <FiPlus size={16} />
                        <span>Add More</span>
                      </button>
                    </div>

                    {formState.products.length > 0 && (
                      <div className="cmp-added-products-list">
                        {formState.products.map((prod, idx) => (
                          <div key={idx} className="cmp-added-product-pill">
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ display: 'block', fontSize: 14 }}>{prod.name}</strong>
                              <span style={{ fontSize: 12, color: '#64748B' }}>
                                {prod.category || 'Product'} {prod.price ? `· ${prod.price}` : ''}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setFormState((f) => ({
                                  ...f,
                                  products: f.products.filter((_, pIdx) => pIdx !== idx),
                                }))
                              }
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#EF4444',
                                cursor: 'pointer',
                              }}
                              aria-label="Remove product"
                            >
                              <FiTrash2 size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Step 4: Add Media + Preview */}
                {wizardStep === 4 && (
                  <div className="cmp-step4-split">
                    <div className="cmp-form-grid">
                      <h2 style={{ margin: 0, fontSize: 20, color: '#232356' }}>Add Media</h2>

                      <div className="cmp-field">
                        <label>Company Logo</label>
                        <label className="cmp-upload-drop">
                          <FiUpload size={20} color="#5A2CE4" />
                          <span>
                            {uploadingKey === 'logoUrl'
                              ? 'Uploading...'
                              : formState.logoUrl
                              ? 'Logo uploaded (click to replace)'
                              : 'Upload square Company Logo (PNG/JPG)'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) => handleImageUpload(e.target.files?.[0], 'logoUrl')}
                          />
                        </label>
                      </div>

                      <div className="cmp-field">
                        <label>Company Cover Banner</label>
                        <label className="cmp-upload-drop">
                          <FiUpload size={20} color="#5A2CE4" />
                          <span>
                            {uploadingKey === 'coverUrl'
                              ? 'Uploading...'
                              : formState.coverUrl
                              ? 'Banner uploaded (click to replace)'
                              : 'Upload Cover Banner (Recommended 1200x400)'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) => handleImageUpload(e.target.files?.[0], 'coverUrl')}
                          />
                        </label>
                      </div>

                      <div className="cmp-field">
                        <label>Showcase Image (Optional)</label>
                        <label className="cmp-upload-drop">
                          <FiUpload size={20} color="#5A2CE4" />
                          <span>
                            {uploadingKey === 'extraMediaUrl'
                              ? 'Uploading...'
                              : formState.extraMediaUrl
                              ? 'Media uploaded'
                              : 'Click to upload showcase image'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) =>
                              handleImageUpload(e.target.files?.[0], 'extraMediaUrl')
                            }
                          />
                        </label>
                      </div>
                    </div>

                    <div>
                      <h2 style={{ margin: '0 0 12px', fontSize: 20, color: '#232356' }}>Preview</h2>
                      <div
                        className="cmp-preview-card-box"
                        style={
                          formState.coverUrl
                            ? {
                                backgroundImage: `linear-gradient(180deg, rgba(16,8,89,0.55), rgba(16,8,89,0.88)), url(${formState.coverUrl})`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                              }
                            : undefined
                        }
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                          <img
                            src={
                              formState.logoUrl ||
                              buildInitialsAvatarDataUri(formState.name || 'Fortaa')
                            }
                            alt={formState.name || 'Preview'}
                            style={{
                              width: 64,
                              height: 64,
                              borderRadius: 14,
                              objectFit: 'cover',
                              border: '2px solid #FFFFFF',
                              background: '#FFFFFF',
                            }}
                          />
                          <div>
                            <h3 style={{ margin: 0, fontSize: 22 }}>
                              {formState.name || 'Your Company Name'}
                            </h3>
                            <span style={{ fontSize: 13, color: '#E9D5FF' }}>
                              {formState.category || 'Industry'} · {formState.location || 'India'}
                            </span>
                          </div>
                        </div>

                        <p style={{ margin: '18px 0', fontSize: 14, lineHeight: 1.5, color: '#F5F3FF' }}>
                          {formState.about ||
                            'Your company overview, mission & vision will be showcased here like LinkedIn.'}
                        </p>

                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                          <span>{formState.products.length} Products &amp; Services</span>
                          <span>Discover, Easy &amp; Grow</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="cmp-wizard-footer">
                  <button
                    type="button"
                    className="cmp-btn-cancel"
                    onClick={() => {
                      if (wizardStep === 1) {
                        setMainView('all');
                      } else {
                        setWizardStep((s) => Math.max(1, s - 1));
                      }
                    }}
                  >
                    {wizardStep === 1 ? (
                      'Cancel'
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <FiArrowLeft size={15} /> Back
                      </span>
                    )}
                  </button>

                  {wizardStep < 4 ? (
                    <button type="button" className="cmp-btn-next" onClick={handleWizardNext}>
                      <span>{wizardStep === 3 ? 'Next Step' : 'Next Save'}</span>
                      <FiArrowRight size={16} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cmp-btn-next"
                      disabled={submittingCompany}
                      onClick={handlePublishCompany}
                    >
                      <span>{submittingCompany ? 'Publishing...' : 'Publish Company'}</span>
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>
        </main>
      </div>

      <UserMobileBottomNav active="Menu" />
    </div>
  );
}
