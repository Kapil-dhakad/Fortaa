import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiArrowLeft,
  FiCheckCircle,
  FiMapPin,
  FiGlobe,
  FiUsers,
  FiBriefcase,
  FiHeart,
  FiBookmark,
  FiShare2,
  FiPlus,
  FiCheck,
  FiArrowRight,
  FiCalendar,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import {
  fetchCompanyByIdApi,
  joinCompanyApi,
  toggleFollowCompanyApi,
  toggleInterestCompanyApi,
  createCompanyUpdateApi,
  toggleCompanyUpdateLikeApi,
  addCompanyProductApi,
} from '../../services/company.service';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../../utils/avatarFallback';
import oppVictorySkyline from '../../assets/landing/opp_victory_skyline.jpg';
import './CompanyDetailPage.css';

export default function CompanyDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeTab, setActiveTab] = useState('home'); // home | posts | products | opportunities | people
  const [loading, setLoading] = useState(true);
  const [company, setCompany] = useState(null);
  const [products, setProducts] = useState([]);
  const [people, setPeople] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [opportunities, setOpportunities] = useState([]);

  // Join confirmation banner inside company page
  const [joinReceipt, setJoinReceipt] = useState(null);

  // Composer for LinkedIn Posts
  const [newPostText, setNewPostText] = useState('');
  const [postingUpdate, setPostingUpdate] = useState(false);

  // Add Product inline form for owner
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [prodDraft, setProdDraft] = useState({ name: '', category: '', price: '', description: '' });

  let currentUserId = null;
  try {
    const u = JSON.parse(localStorage.getItem('fortaa_user') || '{}');
    currentUserId = u?.id || u?._id || null;
  } catch {
    currentUserId = null;
  }

  const loadDetail = useCallback(async () => {
    setLoading(true);
    const res = await fetchCompanyByIdApi(id);
    if (res?.success) {
      setCompany(res.company);
      setProducts(res.products || []);
      setPeople(res.people || []);
      setUpdates(res.updates || []);
      setOpportunities(res.opportunities || []);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const isOwner = Boolean(
    company && currentUserId && Number(company.ownerId) === Number(currentUserId)
  );

  const handleFollow = async () => {
    const res = await toggleFollowCompanyApi(id);
    if (!res?.success) {
      toast.error('Please log in first.');
      return;
    }
    setCompany((c) => ({
      ...c,
      isFollowing: res.isFollowing,
      followersCount: res.followersCount,
    }));
  };

  const handleJoin = async () => {
    const res = await joinCompanyApi(id);
    if (!res?.success) {
      toast.error(res?.message || 'Unable to join.');
      return;
    }
    setJoinReceipt(res.confirmation);
    toast.success(`Joined ${company?.name}!`);
    loadDetail();
  };

  const handleInterest = async () => {
    const res = await toggleInterestCompanyApi(id);
    if (!res?.success) return;
    setCompany((c) => ({ ...c, isInterested: res.isInterested }));
    toast.success(res.isInterested ? 'Saved to Interested Companies' : 'Removed from Saved');
  };

  const handleShare = () => {
    const shareUrl = window.location.href;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl);
      toast.success('Company link copied!');
    }
  };

  const handlePostUpdate = async (e) => {
    e.preventDefault();
    if (!newPostText.trim()) return;
    setPostingUpdate(true);
    const res = await createCompanyUpdateApi(id, { content: newPostText });
    setPostingUpdate(false);
    if (!res?.success) {
      toast.error(res?.message || 'Failed to post update.');
      return;
    }
    setUpdates((prev) => [res.update, ...prev]);
    setNewPostText('');
    toast.success('Company update posted!');
  };

  const handleToggleLikeUpdate = async (updateId) => {
    const res = await toggleCompanyUpdateLikeApi(id, updateId);
    if (!res?.success) return;
    setUpdates((prev) =>
      prev.map((u) =>
        u.id === updateId ? { ...u, is_liked: res.isLiked, likes_count: res.likesCount } : u
      )
    );
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!prodDraft.name.trim()) {
      toast.error('Product name is required.');
      return;
    }
    const res = await addCompanyProductApi(id, prodDraft);
    if (!res?.success) {
      toast.error(res?.message || 'Failed to add product.');
      return;
    }
    setProducts((prev) => [res.product, ...prev]);
    setProdDraft({ name: '', category: '', price: '', description: '' });
    setShowAddProduct(false);
    toast.success('Product added!');
  };

  return (
    <div className="cd-page-root">
      <UserHeader onMenuToggle={() => setMobileMenuOpen((v) => !v)} />
      <div className="cd-main-wrapper">
        <UserSidebar
          activeTab="Companies"
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        <main className="cd-scroll-container">
          <div className="cd-body-wrapper">
            <button
              type="button"
              className="cd-back-link"
              onClick={() => navigate('/companies')}
            >
              <FiArrowLeft size={15} />
              <span>Back to Companies</span>
            </button>

            {loading ? (
              <div className="cd-card">Loading company profile...</div>
            ) : !company ? (
              <div className="cd-card">Company not found.</div>
            ) : (
              <>
                {/* LinkedIn-Style Company Header Card */}
                <section className="cd-header-card">
                  <div className="cd-cover-banner">
                    <img
                      src={company.coverUrl || oppVictorySkyline}
                      alt={company.name}
                      className="cd-cover-img"
                    />
                  </div>

                  <div className="cd-header-content">
                    <div className="cd-logo-wrap">
                      <img
                        src={company.logoUrl || buildInitialsAvatarDataUri(company.name)}
                        alt={company.name}
                        className="cd-company-logo"
                        referrerPolicy="no-referrer"
                        onError={(e) => handleAvatarImageError(e, company.name)}
                      />
                      <span className="cd-status-badge">{company.status || 'Active'}</span>
                    </div>

                    <div className="cd-title-row">
                      <h1 className="cd-company-title">{company.name}</h1>
                      <FiCheckCircle size={18} color="#7135EE" title="Verified Company" />
                    </div>

                    <p className="cd-tagline">
                      {company.category || company.businessType} · {company.businessType}
                    </p>

                    <div className="cd-meta-strip">
                      <span className="cd-meta-item">
                        <FiMapPin size={14} /> {company.location || 'India'}
                      </span>
                      <span className="cd-meta-item">
                        <FiUsers size={14} /> {company.followersCount || 0} followers ·{' '}
                        {company.membersCount || 0} team members
                      </span>
                      {company.teamSize && (
                        <span className="cd-meta-item">
                          <FiBriefcase size={14} /> {company.teamSize}
                        </span>
                      )}
                      {company.startDate && (
                        <span className="cd-meta-item">
                          <FiCalendar size={14} /> Since {company.startDate}
                        </span>
                      )}
                    </div>

                    <div className="cd-actions-row">
                      <button
                        type="button"
                        className={`cd-btn-follow ${company.isFollowing ? 'active' : ''}`}
                        onClick={handleFollow}
                      >
                        {company.isFollowing ? <FiCheck size={15} /> : <FiPlus size={15} />}
                        <span>{company.isFollowing ? 'Following' : 'Follow'}</span>
                      </button>

                      <button
                        type="button"
                        className={`cd-btn-join ${company.isJoined ? 'joined' : ''}`}
                        onClick={handleJoin}
                      >
                        {company.isJoined ? <FiCheck size={15} /> : <FiUsers size={15} />}
                        <span>{company.isJoined ? 'Joined Member' : 'Join Company'}</span>
                      </button>

                      <button
                        type="button"
                        className={`cd-btn-outline ${company.isInterested ? 'active' : ''}`}
                        onClick={handleInterest}
                      >
                        <FiBookmark size={14} />
                        <span>{company.isInterested ? 'Interested' : 'Save'}</span>
                      </button>

                      <button type="button" className="cd-btn-outline" onClick={handleShare}>
                        <FiShare2 size={14} />
                        <span>Share</span>
                      </button>
                    </div>
                  </div>

                  {/* LinkedIn Tabs */}
                  <nav className="cd-tabs-bar" aria-label="Company sections">
                    {[
                      { key: 'home', label: 'Home' },
                      { key: 'posts', label: `Posts (${updates.length})` },
                      { key: 'products', label: `Products & Services (${products.length})` },
                      { key: 'opportunities', label: `Opportunities (${opportunities.length})` },
                      { key: 'people', label: `People (${people.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        className={`cd-tab-item ${activeTab === tab.key ? 'active' : ''}`}
                        onClick={() => setActiveTab(tab.key)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </nav>
                </section>

                {/* Inline Join Confirmation Strip if just joined */}
                {joinReceipt && (
                  <div
                    className="cd-card"
                    style={{
                      background: 'linear-gradient(90deg, #FAF5FF 0%, #EDE9FE 100%)',
                      borderColor: '#C4B5FD',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                      <div>
                        <strong style={{ fontSize: 16, color: '#4C1D95' }}>
                          You&apos;re in! Joined {joinReceipt.companyName}
                        </strong>
                        <div style={{ fontSize: 13.5, color: '#334155', marginTop: 4 }}>
                          Member ID: <strong>{joinReceipt.memberId}</strong> · Joined{' '}
                          <strong>{joinReceipt.joinDate}</strong> · Placement:{' '}
                          <strong>{joinReceipt.placement}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="cd-btn-follow"
                        onClick={() => navigate('/companies/my')}
                      >
                        View My Companies
                      </button>
                    </div>
                  </div>
                )}

                {/* ── TAB 1: HOME (LinkedIn Overview + Sidebar Highlights) ── */}
                {activeTab === 'home' && (
                  <div className="cd-content-grid">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <div className="cd-card">
                        <h2 className="cd-card-title">About</h2>
                        <p className="cd-prose">
                          {company.about ||
                            `${company.name} operates in ${company.category} with verified Fortaa leaders and partners.`}
                        </p>

                        {(company.mission || company.vision) && (
                          <div className="cd-mv-grid">
                            {company.mission && (
                              <div className="cd-mv-box">
                                <h4>Our Mission</h4>
                                <p className="cd-prose" style={{ fontSize: 13.5 }}>
                                  {company.mission}
                                </p>
                              </div>
                            )}
                            {company.vision && (
                              <div className="cd-mv-box">
                                <h4>Our Vision</h4>
                                <p className="cd-prose" style={{ fontSize: 13.5 }}>
                                  {company.vision}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Recent Page Posts Preview */}
                      <div className="cd-card">
                        <h2 className="cd-card-title">
                          <span>Recent Page Updates</span>
                          <button
                            type="button"
                            className="cd-btn-outline"
                            style={{ height: 32, fontSize: 12.5 }}
                            onClick={() => setActiveTab('posts')}
                          >
                            View all posts <FiArrowRight size={13} />
                          </button>
                        </h2>
                        {updates.length === 0 ? (
                          <p className="cd-prose" style={{ color: '#64748B' }}>
                            No updates posted yet.
                          </p>
                        ) : (
                          updates.slice(0, 2).map((u) => (
                            <div key={u.id} className="cd-update-card">
                              <div className="cd-update-author">
                                <img
                                  src={u.author_avatar || buildInitialsAvatarDataUri(u.author_name)}
                                  alt={u.author_name}
                                />
                                <div>
                                  <strong style={{ display: 'block', fontSize: 14 }}>
                                    {u.author_name}
                                  </strong>
                                  <span style={{ fontSize: 12, color: '#64748B' }}>
                                    {u.author_role || 'Company Team'} ·{' '}
                                    {new Date(u.created_at).toLocaleDateString('en-IN')}
                                  </span>
                                </div>
                              </div>
                              <p className="cd-prose">{u.content}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Right Sidebar Card: Company Info */}
                    <aside className="cd-card">
                      <h2 className="cd-card-title">Company Details</h2>
                      <div className="cd-info-list">
                        <div className="cd-info-item">
                          <strong>Industry</strong>
                          <span>{company.category}</span>
                        </div>
                        <div className="cd-info-item">
                          <strong>Business Type</strong>
                          <span>{company.businessType}</span>
                        </div>
                        <div className="cd-info-item">
                          <strong>Headquarters</strong>
                          <span>{company.location || 'India'}</span>
                        </div>
                        <div className="cd-info-item">
                          <strong>Company Size</strong>
                          <span>{company.teamSize || '11-50 members'}</span>
                        </div>
                        {company.website && (
                          <div className="cd-info-item">
                            <strong>Website</strong>
                            <a href={company.website} target="_blank" rel="noreferrer">
                              <FiGlobe size={13} style={{ marginRight: 4 }} />
                              {company.website}
                            </a>
                          </div>
                        )}
                        {company.memberCode && (
                          <div className="cd-info-item">
                            <strong>Your Member ID</strong>
                            <span style={{ color: '#229578' }}>{company.memberCode}</span>
                          </div>
                        )}
                      </div>
                    </aside>
                  </div>
                )}

                {/* ── TAB 2: POSTS / UPDATES ── */}
                {activeTab === 'posts' && (
                  <div className="cd-card">
                    <h2 className="cd-card-title">Company Posts &amp; Updates</h2>
                    {(isOwner || company.isJoined) && (
                      <form className="cd-composer-box" onSubmit={handlePostUpdate}>
                        <textarea
                          placeholder={`Share an announcement, launch, or milestone from ${company.name}...`}
                          value={newPostText}
                          onChange={(e) => setNewPostText(e.target.value)}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            type="submit"
                            className="cd-btn-follow"
                            disabled={postingUpdate || !newPostText.trim()}
                          >
                            {postingUpdate ? 'Posting...' : 'Post Update'}
                          </button>
                        </div>
                      </form>
                    )}

                    {updates.length === 0 ? (
                      <p className="cd-prose" style={{ color: '#64748B', marginTop: 12 }}>
                        No updates shared yet.
                      </p>
                    ) : (
                      updates.map((u) => (
                        <div key={u.id} className="cd-update-card">
                          <div className="cd-update-author">
                            <img
                              src={u.author_avatar || buildInitialsAvatarDataUri(u.author_name)}
                              alt={u.author_name}
                            />
                            <div>
                              <strong style={{ display: 'block', fontSize: 14.5 }}>
                                {u.author_name}
                              </strong>
                              <span style={{ fontSize: 12, color: '#64748B' }}>
                                {u.author_role || 'Member'} ·{' '}
                                {new Date(u.created_at).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>
                          </div>
                          <p className="cd-prose">{u.content}</p>
                          <button
                            type="button"
                            className={`cd-like-btn ${u.is_liked ? 'liked' : ''}`}
                            onClick={() => handleToggleLikeUpdate(u.id)}
                          >
                            <FiHeart size={13} />
                            <span>
                              {u.likes_count || 0} {u.is_liked ? 'Liked' : 'Like'}
                            </span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* ── TAB 3: PRODUCTS & SERVICES ── */}
                {activeTab === 'products' && (
                  <div className="cd-card">
                    <div className="cd-card-title">
                      <span>Products &amp; Services</span>
                      {isOwner && (
                        <button
                          type="button"
                          className="cd-btn-follow"
                          style={{ height: 34, fontSize: 12.5 }}
                          onClick={() => setShowAddProduct((v) => !v)}
                        >
                          <FiPlus size={14} /> Add Product / Service
                        </button>
                      )}
                    </div>

                    {showAddProduct && isOwner && (
                      <form
                        onSubmit={handleAddProduct}
                        style={{
                          marginBottom: 18,
                          padding: 14,
                          borderRadius: 12,
                          background: '#FAF8FF',
                          border: '1px solid #DDD6FE',
                          display: 'grid',
                          gap: 10,
                        }}
                      >
                        <input
                          type="text"
                          placeholder="Product or Service Name *"
                          value={prodDraft.name}
                          onChange={(e) => setProdDraft((p) => ({ ...p, name: e.target.value }))}
                          style={{ height: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #CBD5E1' }}
                        />
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <input
                            type="text"
                            placeholder="Category"
                            value={prodDraft.category}
                            onChange={(e) =>
                              setProdDraft((p) => ({ ...p, category: e.target.value }))
                            }
                            style={{ flex: 1, minWidth: 160, height: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #CBD5E1' }}
                          />
                          <input
                            type="text"
                            placeholder="Price (Optional)"
                            value={prodDraft.price}
                            onChange={(e) => setProdDraft((p) => ({ ...p, price: e.target.value }))}
                            style={{ flex: 1, minWidth: 160, height: 40, padding: '0 12px', borderRadius: 8, border: '1px solid #CBD5E1' }}
                          />
                        </div>
                        <textarea
                          placeholder="Description"
                          value={prodDraft.description}
                          onChange={(e) =>
                            setProdDraft((p) => ({ ...p, description: e.target.value }))
                          }
                          style={{ minHeight: 70, padding: 10, borderRadius: 8, border: '1px solid #CBD5E1' }}
                        />
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="cd-btn-outline"
                            onClick={() => setShowAddProduct(false)}
                          >
                            Cancel
                          </button>
                          <button type="submit" className="cd-btn-follow">
                            Save Product
                          </button>
                        </div>
                      </form>
                    )}

                    {products.length === 0 ? (
                      <p className="cd-prose" style={{ color: '#64748B' }}>
                        No products or services listed yet.
                      </p>
                    ) : (
                      <div className="cd-products-grid">
                        {products.map((p) => (
                          <div key={p.id} className="cd-product-card">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <img
                                src={p.image_url || buildInitialsAvatarDataUri(p.name)}
                                alt={p.name}
                                style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover' }}
                              />
                              <div>
                                <strong style={{ fontSize: 15, color: '#111A45' }}>{p.name}</strong>
                                <div style={{ fontSize: 12, color: '#7135EE', fontWeight: 600 }}>
                                  {p.category || 'Service'} {p.price ? `· ${p.price}` : ''}
                                </div>
                              </div>
                            </div>
                            {p.description && (
                              <p className="cd-prose" style={{ fontSize: 13 }}>
                                {p.description}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ── TAB 4: OPPORTUNITIES ── */}
                {activeTab === 'opportunities' && (
                  <div className="cd-card">
                    <div className="cd-card-title">
                      <span>Company &amp; Industry Opportunities</span>
                      <button
                        type="button"
                        className="cd-btn-outline"
                        style={{ height: 34, fontSize: 12.5 }}
                        onClick={() => navigate('/opportunities')}
                      >
                        Browse All Opportunities
                      </button>
                    </div>
                    {opportunities.length === 0 ? (
                      <p className="cd-prose" style={{ color: '#64748B' }}>
                        No open opportunities linked right now.
                      </p>
                    ) : (
                      <div className="cd-products-grid">
                        {opportunities.map((opp) => (
                          <div
                            key={opp.id}
                            className="cd-product-card"
                            style={{ cursor: 'pointer' }}
                            onClick={() => navigate(`/opportunities/${opp.id}`)}
                          >
                            <strong style={{ fontSize: 15, color: '#111A45' }}>{opp.title}</strong>
                            <span style={{ fontSize: 12.5, color: '#7135EE', fontWeight: 600 }}>
                              {opp.category} · {opp.is_free ? 'Free Entry' : opp.price || 'Open'}
                            </span>
                            <p className="cd-prose" style={{ fontSize: 13 }}>
                              {opp.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ── TAB 5: PEOPLE / TEAM (LinkedIn People Tab) ── */}
                {activeTab === 'people' && (
                  <div className="cd-card">
                    <h2 className="cd-card-title">People &amp; Community Members</h2>
                    {people.length === 0 ? (
                      <p className="cd-prose" style={{ color: '#64748B' }}>
                        Be the first to join {company.name}!
                      </p>
                    ) : (
                      <div className="cd-people-grid">
                        {people.map((person) => (
                          <div
                            key={person.id}
                            className="cd-person-card"
                            onClick={() => navigate(`/leaders/${person.user_id}`)}
                          >
                            <div className="cd-person-left">
                              <img
                                src={
                                  person.avatar_url || buildInitialsAvatarDataUri(person.name)
                                }
                                alt={person.name}
                                onError={(e) => handleAvatarImageError(e, person.name)}
                              />
                              <div style={{ minWidth: 0 }}>
                                <strong style={{ display: 'block', fontSize: 14.5 }}>
                                  {person.name}
                                </strong>
                                <span style={{ fontSize: 12.5, color: '#64748B' }}>
                                  {person.role_title || person.designation || 'Member'}
                                  {person.location ? ` · ${person.location}` : ''}
                                </span>
                              </div>
                            </div>
                            <span className="cd-status-badge">
                              {person.is_joined ? 'Joined' : 'Follower'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <UserMobileBottomNav active="Menu" />
    </div>
  );
}
