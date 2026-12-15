import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FiArrowLeft,
  FiBookmark,
  FiShare2,
  FiGlobe,
  FiCalendar,
  FiShield,
  FiLayers,
  FiUsers,
  FiEye,
  FiArrowRight,
  FiCheck,
  FiMapPin,
  FiCopy,
  FiChevronRight,
  FiFileText,
  FiTarget,
  FiKey,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import {
  fetchOpportunitiesOverview,
  fetchOpportunityDetailApi,
  toggleOpportunityInterestApi,
  toggleOpportunityBookmarkApi,
} from '../../services/dashboard.service';
import { processWebPayment, fetchPaymentCheckoutEnabled } from '../../services/payment.service';
import oppDetailThumbDefault from '../../assets/dashboard/opp_detail_thumb_default.png';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './OpportunityDetailPage.css';

const DETAIL_TABS = ['Overview', 'Details', 'Requirements', 'Plans', 'Gallery', 'FAQS'];

function getBadgeColor(badge) {
  const b = String(badge || 'Trending').toLowerCase();
  if (b === 'hot') return '#F60808';
  if (b === 'new') return '#D946EF';
  if (b === 'popular') return '#F97316';
  return '#4F24FF';
}

export default function OpportunityDetailPage() {
  const { id } = useParams();
  const location = useLocation();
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
  const [opportunity, setOpportunity] = useState(location.state?.opportunity || null);
  const [allOpportunities, setAllOpportunities] = useState([]);
  const [loading, setLoading] = useState(!location.state?.opportunity);
  const [activeSectionTab, setActiveSectionTab] = useState('Overview');
  const [joining, setJoining] = useState(false);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);

  useEffect(() => {
    fetchPaymentCheckoutEnabled().then(setCheckoutEnabled);
  }, []);
  const [followingLeader, setFollowingLeader] = useState(false);
  const [savedIds, setSavedIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('fortaa_saved_opps') || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([
      fetchOpportunityDetailApi(id, currentUserId),
      fetchOpportunitiesOverview(currentUserId),
    ])
      .then(([detailRes, overviewRes]) => {
        if (!mounted) return;
        if (detailRes.status === 'fulfilled' && detailRes.value?.opportunity) {
          setOpportunity(detailRes.value.opportunity);
        }
        if (overviewRes.status === 'fulfilled') {
          const rows = Array.isArray(overviewRes.value?.opportunities)
            ? overviewRes.value.opportunities
            : [];
          setAllOpportunities(rows);
          if (detailRes.status !== 'fulfilled') {
            const match = rows.find((item) => String(item.id) === String(id));
            if (match) setOpportunity(match);
            else if (rows.length > 0) setOpportunity((prev) => prev || rows[0]);
          }
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id, currentUserId]);

  const isSaved = Boolean(
    opportunity && (opportunity.is_saved || savedIds.includes(String(opportunity.id)))
  );

  const handleToggleSave = async () => {
    if (!opportunity) return;
    const key = String(opportunity.id);
    const next = isSaved ? savedIds.filter((x) => x !== key) : [...savedIds, key];
    setSavedIds(next);
    try {
      localStorage.setItem('fortaa_saved_opps', JSON.stringify(next));
    } catch {}

    if (currentUserId) {
      try {
        const res = await toggleOpportunityBookmarkApi(opportunity.id, currentUserId);
        setOpportunity((prev) => (prev ? { ...prev, is_saved: res.saved } : prev));
        toast.success(res.saved ? 'Opportunity saved!' : 'Removed from saved opportunities');
        return;
      } catch {
        // fallback toast below
      }
    }
    toast.success(isSaved ? 'Removed from saved opportunities' : 'Opportunity saved!');
  };

  const handleShare = async (platform = 'native') => {
    if (!opportunity) return;
    const url = window.location.href;
    const text = `Check out "${opportunity.title}" on Fortaa!`;

    if (platform === 'whatsapp') {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener');
      return;
    }
    if (platform === 'telegram') {
      window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      return;
    }
    if (platform === 'facebook') {
      window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, '_blank', 'noopener');
      return;
    }
    try {
      if (platform === 'native' && navigator.share) {
        await navigator.share({ title: opportunity.title, text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success('Opportunity link copied!');
    } catch {
      toast.success('Link ready to share!');
    }
  };

  const handleJoinOpportunity = async () => {
    if (!opportunity || joining) return;
    setJoining(true);
    try {
      if (!isFree && !opportunity.is_interested) {
        const outcome = await processWebPayment({
          orderPayload: {
            entityType: 'opportunity',
            opportunityId: opportunity.id,
            userId: currentUserId,
            customerName: storedUser?.name || '',
            customerEmail: storedUser?.email || '',
            customerPhone: storedUser?.mobile || storedUser?.phone || '',
          },
          onDirectFree: () => toggleOpportunityInterestApi(opportunity.id, currentUserId),
        });
        if (outcome.cancelled) {
          toast('Payment cancelled.');
          return;
        }
        const paidResult = outcome.mode === 'razorpay' ? outcome.verified?.entityResult : outcome.result;
        setOpportunity((prev) =>
          prev
            ? {
                ...prev,
                is_interested: true,
                interested_count:
                  paidResult?.interested_count ?? (Number(prev.interested_count) || 0) + 1,
              }
            : prev
        );
        toast.success(`Payment successful! Joined "${opportunity.title}"!`);
        return;
      }

      const res = await toggleOpportunityInterestApi(opportunity.id, currentUserId);
      setOpportunity((prev) =>
        prev
          ? { ...prev, is_interested: res.interested, interested_count: res.interested_count }
          : prev
      );
      toast.success(
        res.interested
          ? `Successfully joined "${opportunity.title}"!`
          : `Left "${opportunity.title}".`
      );
    } catch (err) {
      toast.error(err.message || 'Could not update status');
    } finally {
      setJoining(false);
    }
  };

  const relatedOpportunities = useMemo(() => {
    const others = allOpportunities.filter((o) => String(o.id) !== String(opportunity?.id));
    return [...others]
      .sort((a, b) => (Number(b.interested_count) || 0) - (Number(a.interested_count) || 0))
      .slice(0, 4);
  }, [allOpportunities, opportunity?.id]);

  const displayTags = useMemo(() => {
    return Array.isArray(opportunity?.tags) ? opportunity.tags.slice(0, 4) : [];
  }, [opportunity]);

  const checklistItems = useMemo(() => {
    return Array.isArray(opportunity?.highlights) ? opportunity.highlights : [];
  }, [opportunity]);

  const isFree =
    !opportunity ||
    opportunity.is_free ||
    Number(opportunity.price_amount) === 0 ||
    String(opportunity.price || '').toLowerCase() === 'free';

  const investmentText = isFree ? 'No Investment' : `₹${opportunity?.price || opportunity?.price_amount}`;
  const registeredNum = Number(opportunity?.interested_count) || 0;
  const viewsNum = Number(opportunity?.views_count) || 0;

  return (
    <>
      {!isUserAuthenticated && <AuthGateModal type="post" />}
      <div className={`oppd-page-root ${!isUserAuthenticated ? 'auth-gated-blur' : ''}`}>
        <UserHeader
          user={storedUser}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
        />

        <div className="oppd-main-wrapper">
          <UserSidebar
            activeTab="Opportunities"
            mobileMenuOpen={mobileMenuOpen}
            setMobileMenuOpen={setMobileMenuOpen}
          />

          <div className="oppd-content-scroll">
            <div className="oppd-body-wrapper">
              {/* MAIN LEFT / CENTER COLUMN */}
              <main className="oppd-main-column">
                <div className="oppd-back-bar">
                  <button
                    type="button"
                    className="oppd-back-btn"
                    onClick={() => navigate('/opportunities')}
                  >
                    <FiArrowLeft size={14} />
                    <span>Back to Opportunities</span>
                  </button>
                </div>

                {loading && !opportunity ? (
                  <div className="oppd-overview-card">
                    <p style={{ margin: 0, color: '#64748B' }}>Loading opportunity details...</p>
                  </div>
                ) : !opportunity ? (
                  <div className="oppd-overview-card">
                    <h2 className="oppd-overview-heading">Opportunity Not Found</h2>
                    <p className="oppd-overview-para">
                      This opportunity may have been removed or closed by its host.
                    </p>
                    <button
                      type="button"
                      className="oppd-join-cta-btn"
                      onClick={() => navigate('/opportunities')}
                    >
                      <span>Back to Opportunities</span>
                      <FiArrowRight size={17} />
                    </button>
                  </div>
                ) : (
                  <>
                    {/* HERO CARD */}
                    <section className="oppd-hero-card">
                      <div className="oppd-hero-thumb-wrap">
                        <img
                          src={opportunity.image_url || oppDetailThumbDefault}
                          alt={opportunity.title}
                          className="oppd-hero-thumb"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = oppDetailThumbDefault;
                          }}
                        />
                        {opportunity.badge && (
                          <span className="oppd-hero-thumb-badge">
                            <span>⚡</span>
                            <span>{opportunity.badge}</span>
                          </span>
                        )}
                      </div>

                      <div className="oppd-hero-center">
                        <div className="oppd-hero-top-row">
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <h1 className="oppd-hero-title">{opportunity.title}</h1>
                            {(opportunity.host_handle || opportunity.host_name) && (
                              <div className="oppd-hero-org-pill">
                                <span className="oppd-org-medal">🏅</span>
                                <span>{opportunity.host_name || opportunity.host_handle}</span>
                                {opportunity.host_handle && opportunity.host_name && (
                                  <>
                                    <span>|</span>
                                    <span>{opportunity.host_handle}</span>
                                  </>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="oppd-hero-actions">
                            <button
                              type="button"
                              className={`oppd-hero-action-btn ${isSaved ? 'saved' : ''}`}
                              onClick={handleToggleSave}
                            >
                              <FiBookmark size={16} />
                              <span>{isSaved ? 'Saved' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              className="oppd-hero-action-btn"
                              onClick={() => handleShare('native')}
                            >
                              <FiShare2 size={16} />
                              <span>Share</span>
                            </button>
                          </div>
                        </div>

                        {opportunity.category && (
                          <p className="oppd-hero-tagline">
                            Category: {opportunity.category}
                          </p>
                        )}

                        <div className="oppd-hero-meta-row">
                          <span className="oppd-hero-meta-item">
                            <FiLayers size={16} />
                            <span>{opportunity.category || 'Business'}</span>
                          </span>
                          <span className="oppd-hero-meta-item">
                            <FiGlobe size={16} />
                            <span>{opportunity.location || 'Online'}</span>
                          </span>
                          <span className="oppd-hero-meta-item">
                            <FiCalendar size={16} />
                            <span>{opportunity.duration || opportunity.event_date || 'Flexible'}</span>
                          </span>
                          <span className="oppd-hero-meta-item">
                            <FiShield size={16} />
                            <span>{investmentText}</span>
                          </span>
                        </div>

                        {displayTags.length > 0 && (
                          <div className="oppd-hero-tags-row">
                            {displayTags.map((tag) => (
                              <span key={tag} className="oppd-hero-tag">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </section>

                    {/* STATS STRIP + JOIN CTA */}
                    <section className="oppd-stats-cta-row">
                      <div className="oppd-stats-cards-group">
                        <div className="oppd-stat-pill">
                          <div className="oppd-stat-icon-box" style={{ background: '#EDE9FE', color: '#6220FE' }}>
                            <FiUsers size={17} />
                          </div>
                          <div>
                            <div className="oppd-stat-val">{registeredNum.toLocaleString('en-IN')}</div>
                            <div className="oppd-stat-lbl">Registered</div>
                          </div>
                        </div>

                        <div className="oppd-stat-pill">
                          <div className="oppd-stat-icon-box" style={{ background: '#FCE7F3', color: '#DB2777' }}>
                            <FiEye size={17} />
                          </div>
                          <div>
                            <div className="oppd-stat-val">{viewsNum.toLocaleString('en-IN')}</div>
                            <div className="oppd-stat-lbl">Views</div>
                          </div>
                        </div>

                        <div className="oppd-stat-pill">
                          <div className="oppd-stat-icon-box" style={{ background: '#FEE2E2', color: '#DC2626' }}>
                            <FiCalendar size={17} />
                          </div>
                          <div>
                            <div className="oppd-stat-val">{opportunity.event_date || 'Upcoming'}</div>
                            <div className="oppd-stat-lbl">Schedule</div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={`oppd-join-cta-btn ${opportunity.is_interested ? 'joined' : ''}`}
                        disabled={joining}
                        onClick={handleJoinOpportunity}
                      >
                        <span>
                          {opportunity.is_interested
                            ? 'Joined Opportunity ✓'
                            : checkoutEnabled && !isFree
                            ? `Pay ₹${opportunity.price || opportunity.price_amount} & Join`
                            : 'Join Opportunity'}
                        </span>
                        {!opportunity.is_interested && <FiArrowRight size={17} />}
                      </button>
                    </section>

                    {/* SECTION TABS */}
                    <div className="oppd-tabs-row">
                      {DETAIL_TABS.map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          className={`oppd-section-tab ${activeSectionTab === tab ? 'active' : ''}`}
                          onClick={() => setActiveSectionTab(tab)}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>

                    {/* LOWER 2-COLUMN SPLIT */}
                    <div className="oppd-lower-grid">
                      {/* LEFT OVERVIEW / TAB PANEL + QUOTE BANNER */}
                      <div className="oppd-overview-col">
                        <div className="oppd-overview-card">
                          <h2 className="oppd-overview-heading">{activeSectionTab}</h2>

                          {activeSectionTab === 'Overview' && (
                            <>
                              <div className="oppd-subheading-row">
                                <FiTarget size={21} color="#232356" />
                                <h3 className="oppd-subheading-text">About This Opportunity</h3>
                              </div>

                              <p className="oppd-overview-para">
                                {opportunity.description || 'No additional description provided by the host.'}
                              </p>

                              {checklistItems.length > 0 && (
                                <>
                                  <div className="oppd-subheading-row" style={{ marginTop: 4 }}>
                                    <FiKey size={20} color="#232356" />
                                    <h3 className="oppd-subheading-text">Key Highlights</h3>
                                  </div>

                                  <div className="oppd-checklist-grid">
                                    {checklistItems.map((line) => (
                                      <div key={line} className="oppd-check-item">
                                        <span className="oppd-check-badge">
                                          <FiCheck size={12} strokeWidth={3} />
                                        </span>
                                        <span>{line}</span>
                                      </div>
                                    ))}
                                  </div>
                                </>
                              )}
                            </>
                          )}

                          {activeSectionTab === 'Details' && (
                            <div className="oppd-info-list">
                              <div className="oppd-info-row">
                                <span>Program Title</span>
                                <strong>{opportunity.title}</strong>
                              </div>
                              <div className="oppd-info-row">
                                <span>Category</span>
                                <strong>{opportunity.category || 'Business'}</strong>
                              </div>
                              <div className="oppd-info-row">
                                <span>Mode / Location</span>
                                <strong>{opportunity.location || 'Online'}</strong>
                              </div>
                              <div className="oppd-info-row">
                                <span>Schedule Date</span>
                                <strong>{opportunity.event_date || 'Upcoming'}</strong>
                              </div>
                              <div className="oppd-info-row">
                                <span>Entry Fee</span>
                                <strong>{isFree ? 'Free' : `₹${opportunity.price}`}</strong>
                              </div>
                            </div>
                          )}

                          {activeSectionTab === 'Requirements' && (
                            Array.isArray(opportunity.requirements) && opportunity.requirements.length > 0 ? (
                              <div className="oppd-checklist-grid">
                                {opportunity.requirements.map((req) => (
                                  <div key={req} className="oppd-check-item">
                                    <span className="oppd-check-badge">
                                      <FiCheck size={12} strokeWidth={3} />
                                    </span>
                                    <span>{req}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="oppd-overview-para">No specific requirements listed by host.</p>
                            )
                          )}

                          {activeSectionTab === 'Plans' && (
                            Array.isArray(opportunity.benefits) && opportunity.benefits.length > 0 ? (
                              <div className="oppd-checklist-grid">
                                {opportunity.benefits.map((b) => (
                                  <div key={b} className="oppd-check-item">
                                    <span className="oppd-check-badge">
                                      <FiCheck size={12} strokeWidth={3} />
                                    </span>
                                    <span>{b}</span>
                                  </div>
                                ))}
                              </div>
                            ) : checklistItems.length > 0 ? (
                              <div className="oppd-checklist-grid">
                                {checklistItems.map((b) => (
                                  <div key={b} className="oppd-check-item">
                                    <span className="oppd-check-badge">
                                      <FiCheck size={12} strokeWidth={3} />
                                    </span>
                                    <span>{b}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="oppd-overview-para">No plans listed yet.</p>
                            )
                          )}

                          {activeSectionTab === 'Gallery' && (
                            <div className="oppd-gallery-grid">
                              {(Array.isArray(opportunity.gallery) && opportunity.gallery.length > 0
                                ? opportunity.gallery
                                : opportunity.image_url
                                  ? [opportunity.image_url]
                                  : []
                              ).length > 0 ? (
                                (Array.isArray(opportunity.gallery) && opportunity.gallery.length > 0
                                  ? opportunity.gallery
                                  : [opportunity.image_url]
                                ).map((gUrl, i) => (
                                  <img
                                    key={i}
                                    src={gUrl}
                                    alt={opportunity.title}
                                    className="oppd-gallery-img"
                                  />
                                ))
                              ) : (
                                <p className="oppd-overview-para">No gallery images uploaded.</p>
                              )}
                            </div>
                          )}

                          {activeSectionTab === 'FAQS' && (
                            Array.isArray(opportunity.faqs) && opportunity.faqs.length > 0 ? (
                              <div className="oppd-info-list">
                                {opportunity.faqs.map((f, i) => (
                                  <div key={i} className="oppd-faq-item">
                                    <p className="oppd-faq-q">{f.q}</p>
                                    <p className="oppd-faq-a">{f.a}</p>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="oppd-overview-para">No FAQs added for this opportunity yet.</p>
                            )
                          )}
                        </div>
                      </div>

                      {/* MIDDLE SUB-COLUMN (Opportunity Leader + Share + Already Joined) */}
                      <div className="oppd-mid-col">
                        {/* Opportunity Leader Card */}
                        <div className="oppd-box-card">
                          <div className="oppd-box-header">
                            <span>👑</span>
                            <span>Opportunity Leader</span>
                          </div>

                          <div className="oppd-leader-profile-row">
                            <img
                              src={opportunity.host_avatar || userAvatarImg}
                              alt={opportunity.host_name || 'Host'}
                              className="oppd-leader-avatar"
                            />
                            <div>
                              <div className="oppd-leader-name">
                                {opportunity.host_name || 'Fortaa Member'}
                              </div>
                              {opportunity.host_handle && (
                                <div className="oppd-leader-role">{opportunity.host_handle}</div>
                              )}
                              <div className="oppd-leader-loc">
                                <FiMapPin size={11} />
                                <span>{opportunity.location || 'Online'}</span>
                              </div>
                            </div>
                          </div>

                          <div className="oppd-leader-btns">
                            <button
                              type="button"
                              className="oppd-btn-connect"
                              onClick={() => {
                                if (opportunity.host_id) {
                                  navigate(`/messages?userId=${opportunity.host_id}&name=${encodeURIComponent(opportunity.host_name || '')}`);
                                } else {
                                  toast.success(`Connection request sent to ${opportunity.host_name || 'Host'}!`);
                                }
                              }}
                            >
                              Connect
                            </button>
                            <button
                              type="button"
                              className={`oppd-btn-follow ${followingLeader ? 'following' : ''}`}
                              onClick={() => {
                                setFollowingLeader((prev) => !prev);
                                toast.success(
                                  followingLeader
                                    ? `Unfollowed ${opportunity.host_name || 'Leader'}`
                                    : `Following ${opportunity.host_name || 'Leader'} ✓`
                                );
                              }}
                            >
                              {followingLeader ? 'Following ✓' : 'Follow'}
                            </button>
                          </div>
                        </div>

                        {/* Share Responsibility Card */}
                        <div className="oppd-box-card">
                          <div className="oppd-box-header">
                            <FiShare2 size={15} color="#232356" />
                            <span>Share Opportunity</span>
                          </div>
                          <div className="oppd-share-icons-grid">
                            <button
                              type="button"
                              className="oppd-share-item-btn"
                              onClick={() => handleShare('whatsapp')}
                            >
                              <span className="oppd-share-circle" style={{ background: '#25D366' }}>W</span>
                              <span className="oppd-share-lbl">Whatsapp</span>
                            </button>
                            <button
                              type="button"
                              className="oppd-share-item-btn"
                              onClick={() => handleShare('telegram')}
                            >
                              <span className="oppd-share-circle" style={{ background: '#0088CC' }}>T</span>
                              <span className="oppd-share-lbl">Telegram</span>
                            </button>
                            <button
                              type="button"
                              className="oppd-share-item-btn"
                              onClick={() => handleShare('facebook')}
                            >
                              <span className="oppd-share-circle" style={{ background: '#1877F2' }}>f</span>
                              <span className="oppd-share-lbl">Facebook</span>
                            </button>
                            <button
                              type="button"
                              className="oppd-share-item-btn"
                              onClick={() => handleShare('copy')}
                            >
                              <span className="oppd-share-circle" style={{ background: '#475569' }}>
                                <FiCopy size={13} />
                              </span>
                              <span className="oppd-share-lbl">Copy Link</span>
                            </button>
                          </div>
                        </div>

                        {/* Already Joined Card */}
                        <div className="oppd-box-card">
                          <div className="oppd-box-header">
                            <FiUsers size={15} color="#232356" />
                            <span>Already Joined</span>
                          </div>
                          <p className="oppd-joined-sub">
                            {registeredNum.toLocaleString('en-IN')} {registeredNum === 1 ? 'Person' : 'People'} joined this opportunity
                          </p>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </main>

              {/* RIGHT SIDEBAR (325px) */}
              <aside className="oppd-sidebar-right">
                {opportunity && (
                  <div className="oppd-box-card">
                    <div className="oppd-box-header">
                      <FiFileText size={16} color="#232356" />
                      <span>Opportunity Details</span>
                    </div>
                    <div className="oppd-detail-table">
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Category</span>
                        <span className="oppd-detail-val">{opportunity.category || 'Business'}</span>
                      </div>
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Location</span>
                        <span className="oppd-detail-val">{opportunity.location || 'Online'}</span>
                      </div>
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Duration</span>
                        <span className="oppd-detail-val">{opportunity.duration || 'Flexible'}</span>
                      </div>
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Investment</span>
                        <span className="oppd-detail-val">{investmentText}</span>
                      </div>
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Start Date</span>
                        <span className="oppd-detail-val">{opportunity.event_date || 'Upcoming'}</span>
                      </div>
                    </div>
                  </div>
                )}

                {relatedOpportunities.length > 0 && (
                  <div className="oppd-box-card">
                    <div className="oppd-box-header">
                      <FiTarget size={16} color="#232356" />
                      <span>Related Opportunities</span>
                    </div>
                    <div className="oppd-related-list">
                      {relatedOpportunities.map((rel) => (
                        <div
                          key={rel.id}
                          className="oppd-related-card"
                          onClick={() => navigate(`/opportunities/${rel.id}`, { state: { opportunity: rel } })}
                        >
                          <img
                            src={rel.image_url || oppDetailThumbDefault}
                            alt={rel.title}
                            className="oppd-related-thumb"
                          />
                          <div className="oppd-related-info">
                            <div className="oppd-related-title-row">
                              <span className="oppd-related-title">{rel.title}</span>
                              <span
                                className="oppd-related-badge"
                                style={{ background: getBadgeColor(rel.badge) }}
                              >
                                {rel.badge || 'Popular'}
                              </span>
                            </div>
                            <span className="oppd-related-meta">
                              {rel.location || 'Online'} • {rel.is_free ? 'Free' : `₹${rel.price}`}
                            </span>
                          </div>
                          <FiChevronRight size={15} color="#6220FE" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. More Opportunities More Growth CTA Card */}
                <div className="oppd-more-cta-card">
                  <h3 className="oppd-more-cta-title">More Opportunities More Growth</h3>
                  <p className="oppd-more-cta-sub">
                    Stay connected, Explore more opportunities and grow your success
                  </p>
                  <button
                    type="button"
                    className="oppd-more-cta-btn"
                    onClick={() => navigate('/opportunities')}
                  >
                    <span>View All Opportunities</span>
                    <FiChevronRight size={15} />
                  </button>
                </div>
              </aside>
            </div>
          </div>
        </div>

        <UserMobileBottomNav active="Opportunity" />
      </div>
    </>
  );
}
