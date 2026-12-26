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
  FiEdit2,
  FiTrash2,
  FiDownload,
  FiUpload,
} from 'react-icons/fi';
import UserHeader from '../../components/layout/UserHeader';
import UserSidebar from '../../components/layout/UserSidebar';
import UserMobileBottomNav from '../../components/layout/UserMobileBottomNav';
import AuthGateModal from '../../components/auth/AuthGateModal';
import ShareModal from '../../components/posts/ShareModal';
import {
  fetchOpportunitiesOverview,
  fetchOpportunityDetailApi,
  toggleOpportunityInterestApi,
  toggleOpportunityBookmarkApi,
  updateOpportunityApi,
  deleteOpportunityApi,
} from '../../services/dashboard.service';
import { uploadDocument, uploadSingleImage } from '../../services/upload.service';
import { processWebPayment, fetchPaymentCheckoutEnabled } from '../../services/payment.service';
import {
  COUNTRY_OPTIONS,
  getDistrictOptions,
  getCityOptions,
  toDateInputValue,
  formatDisplayDate,
  parseLocationFields,
  composeLocationValue,
} from '../../utils/locationOptions';
import oppDetailThumbDefault from '../../assets/dashboard/opp_detail_thumb_default.png';
import userAvatarImg from '../../assets/dashboard/user_avatar_rahul.png';
import './OpportunityDetailPage.css';
import './OpportunitiesPage.css';

const DETAIL_TABS = ['Business Plan', 'Details', 'Requirements', 'Plans', 'Gallery', 'FAQS'];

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
  const [activeSectionTab, setActiveSectionTab] = useState('Business Plan');
  const [joining, setJoining] = useState(false);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  // Edit Opportunity Modal State
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [editForm, setEditForm] = useState({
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
  });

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

    if (platform === 'native') {
      setShareModalOpen(true);
      return;
    }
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

  const canManageOpportunity = Boolean(
    isUserAuthenticated &&
      opportunity &&
      (!opportunity.host_id || Number(opportunity.host_id) === Number(currentUserId))
  );

  const openEditModal = () => {
    if (!opportunity) return;
    const parsedLocation = parseLocationFields(opportunity.location);
    setEditForm({
      title: opportunity.title || '',
      category: opportunity.category || 'Business',
      badge: opportunity.badge || 'New',
      location: opportunity.location || '',
      ...parsedLocation,
      startDate: toDateInputValue(opportunity.start_date),
      eventDate: toDateInputValue(opportunity.event_date),
      minInvestment:
        opportunity.min_investment ||
        (opportunity.is_free ? '' : String(opportunity.price || '')),
      isFree: Boolean(opportunity.is_free),
      priceAmount: opportunity.price_amount ? String(opportunity.price_amount) : '',
      whatsappGroupUrl: opportunity.whatsapp_group_url || '',
      documentUrl: opportunity.document_url || '',
      documentName: opportunity.document_name || '',
      description: opportunity.description || '',
      highlights: Array.isArray(opportunity.highlights) ? opportunity.highlights.join('\n') : '',
      imageUrl: opportunity.image_url || '',
    });
    setEditOpen(true);
  };

  const handleSaveEditSubmit = async (e) => {
    e.preventDefault();
    if (!opportunity?.id || !editForm.title.trim()) {
      toast.error('Opportunity title is required');
      return;
    }
    setSavingEdit(true);
    try {
      const updated = await updateOpportunityApi(opportunity.id, {
        title: editForm.title.trim(),
        category: editForm.category,
        badge: editForm.badge,
        location: composeLocationValue(editForm),
        startDate: formatDisplayDate(editForm.startDate),
        eventDate: formatDisplayDate(editForm.eventDate) || 'Upcoming',
        minInvestment: editForm.minInvestment.trim(),
        isFree: editForm.isFree,
        priceAmount: editForm.isFree ? 0 : Number(editForm.priceAmount) || 0,
        price: editForm.isFree
          ? 'Free'
          : (Number(editForm.priceAmount) || 0).toLocaleString('en-IN'),
        whatsappGroupUrl: editForm.whatsappGroupUrl.trim(),
        documentUrl: editForm.documentUrl.trim(),
        documentName: editForm.documentName.trim(),
        description: editForm.description.trim(),
        highlights: editForm.highlights,
        imageUrl: editForm.imageUrl.trim() || undefined,
        userId: currentUserId,
      });
      setOpportunity((prev) => (prev ? { ...prev, ...updated } : updated));
      setEditOpen(false);
      toast.success('Opportunity updated!');
    } catch (err) {
      toast.error(err.message || 'Failed to update opportunity');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteOpportunity = async () => {
    if (!opportunity?.id) return;
    if (typeof window !== 'undefined' && !window.confirm(`Delete "${opportunity.title}"?`)) return;
    try {
      await deleteOpportunityApi(opportunity.id, currentUserId);
      toast.success('Opportunity deleted');
      navigate('/opportunities');
    } catch (err) {
      toast.error(err.message || 'Failed to delete opportunity');
    }
  };

  const isFree =
    !opportunity ||
    opportunity.is_free ||
    Number(opportunity.price_amount) === 0 ||
    String(opportunity.price || '').toLowerCase() === 'free';

  const investmentText =
    opportunity?.min_investment ||
    (isFree ? 'Not specified' : `₹${opportunity?.price || opportunity?.price_amount}`);
  const startDateText = opportunity?.start_date || opportunity?.event_date || 'Not specified';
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
                            {canManageOpportunity && (
                              <>
                                <button
                                  type="button"
                                  className="oppd-hero-action-btn"
                                  onClick={openEditModal}
                                >
                                  <FiEdit2 size={15} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  className="oppd-hero-action-btn"
                                  style={{ background: '#FEF2F2', color: '#DC2626', borderColor: '#FECACA' }}
                                  onClick={handleDeleteOpportunity}
                                >
                                  <FiTrash2 size={15} />
                                  <span>Delete</span>
                                </button>
                              </>
                            )}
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
                            Plan Type: {opportunity.category}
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
                            <span>Start Date: {startDateText}</span>
                          </span>
                          <span className="oppd-hero-meta-item">
                            <FiShield size={16} />
                            <span>Mini Investment: {investmentText}</span>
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
                            <div className="oppd-stat-lbl">Visits</div>
                          </div>
                        </div>

                        <div className="oppd-stat-pill">
                          <div className="oppd-stat-icon-box" style={{ background: '#FEE2E2', color: '#DC2626' }}>
                            <FiCalendar size={17} />
                          </div>
                          <div>
                            <div className="oppd-stat-val">{opportunity.event_date || 'Upcoming'}</div>
                            <div className="oppd-stat-lbl">Upcoming Date</div>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`oppd-join-cta-btn ${opportunity.is_interested ? 'joined' : ''}`}
                          disabled={joining}
                          onClick={handleJoinOpportunity}
                        >
                          <span>
                            {opportunity.is_interested
                              ? 'Registered ✓'
                              : checkoutEnabled && !isFree
                              ? `Pay ₹${opportunity.price || opportunity.price_amount} & Register`
                              : 'Register Now'}
                          </span>
                          {!opportunity.is_interested && <FiArrowRight size={17} />}
                        </button>
                        {!!opportunity.whatsapp_group_url && (
                          <a
                            href={opportunity.whatsapp_group_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              height: 44,
                              padding: '0 16px',
                              borderRadius: 10,
                              background: '#16A34A',
                              color: '#FFFFFF',
                              fontSize: 13.5,
                              fontWeight: 700,
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 7,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <span>💬 Join WhatsApp Group</span>
                          </a>
                        )}
                      </div>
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

                          {activeSectionTab === 'Business Plan' && (
                            <>
                              <div className="oppd-subheading-row">
                                <FiTarget size={21} color="#232356" />
                                <h3 className="oppd-subheading-text">About This Business Plan</h3>
                              </div>

                              <p className="oppd-overview-para">
                                {opportunity.description || 'No business plan description provided by the host yet.'}
                              </p>

                              {!!opportunity.document_url && (
                                <div
                                  style={{
                                    marginTop: 10,
                                    marginBottom: 10,
                                    padding: '12px 14px',
                                    borderRadius: 10,
                                    background: '#F5F0FF',
                                    border: '1px solid #DDD6FE',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                    <FiFileText size={20} color="#6220FE" />
                                    <div>
                                      <strong style={{ fontSize: 13.5, color: '#140744', display: 'block' }}>
                                        {opportunity.document_name || 'Business Plan PDF / Brochure'}
                                      </strong>
                                      <span style={{ fontSize: 11.5, color: '#64748B' }}>
                                        Official attached document
                                      </span>
                                    </div>
                                  </div>
                                  <a
                                    href={opportunity.document_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                      padding: '7px 13px',
                                      borderRadius: 7,
                                      background: '#6220FE',
                                      color: '#FFFFFF',
                                      fontSize: 12.5,
                                      fontWeight: 700,
                                      textDecoration: 'none',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 5,
                                    }}
                                  >
                                    <FiDownload size={13} />
                                    <span>View / Download PDF</span>
                                  </a>
                                </div>
                              )}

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
                                <span>Plan Type</span>
                                <strong>{opportunity.category || 'Business'}</strong>
                              </div>
                              <div className="oppd-info-row">
                                <span>Mode / Location</span>
                                <strong>{opportunity.location || 'Online'}</strong>
                              </div>
                              <div className="oppd-info-row">
                                <span>Start Date</span>
                                <strong>{startDateText}</strong>
                              </div>
                              <div className="oppd-info-row">
                                <span>Upcoming Date</span>
                                <strong>{opportunity.event_date || 'Upcoming'}</strong>
                              </div>
                              <div className="oppd-info-row">
                                <span>Mini Investment</span>
                                <strong>{investmentText}</strong>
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
                        <span className="oppd-detail-key">Plan Type</span>
                        <span className="oppd-detail-val">{opportunity.category || 'Business'}</span>
                      </div>
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Location</span>
                        <span className="oppd-detail-val">{opportunity.location || 'Online'}</span>
                      </div>
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Start Date</span>
                        <span className="oppd-detail-val">{startDateText}</span>
                      </div>
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Mini Investment</span>
                        <span className="oppd-detail-val">{investmentText}</span>
                      </div>
                      <div className="oppd-detail-row">
                        <span className="oppd-detail-key">Upcoming Date</span>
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

        {/* EDIT OPPORTUNITY MODAL */}
        {editOpen && (
          <div className="opp-modal-backdrop" onClick={() => setEditOpen(false)}>
            <div className="opp-modal-dialog" onClick={(e) => e.stopPropagation()}>
              <div className="opp-form-header">
                <h3>Edit Opportunity</h3>
                <button
                  type="button"
                  className="opp-form-close"
                  onClick={() => setEditOpen(false)}
                >
                  ✕
                </button>
              </div>
              <form className="opp-form-body" onSubmit={handleSaveEditSubmit}>
                <div className="opp-field">
                  <label>Opportunity Title *</label>
                  <input
                    required
                    value={editForm.title}
                    onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                  />
                </div>
                <div className="opp-form-row-2">
                  <div className="opp-field">
                    <label>Plan Type</label>
                    <select
                      value={editForm.category}
                      onChange={(e) => setEditForm((p) => ({ ...p, category: e.target.value }))}
                    >
                      {['Business', 'Digital', 'Leadership', 'Financial', 'Health & wellness', 'Tech'].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="opp-field">
                    <label>Badge</label>
                    <select
                      value={editForm.badge}
                      onChange={(e) => setEditForm((p) => ({ ...p, badge: e.target.value }))}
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
                    <label>Start Date</label>
                    <input
                      type="date"
                      value={editForm.startDate}
                      onChange={(e) => setEditForm((p) => ({ ...p, startDate: e.target.value }))}
                    />
                  </div>
                  <div className="opp-field">
                    <label>Upcoming Date</label>
                    <input
                      type="date"
                      value={editForm.eventDate}
                      onChange={(e) => setEditForm((p) => ({ ...p, eventDate: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="opp-form-row-2">
                  <div className="opp-field">
                    <label>Location (Online / Country)</label>
                    <select
                      value={editForm.country}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditForm((p) => ({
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
                    <label>Mini Investment</label>
                    <input
                      value={editForm.minInvestment}
                      onChange={(e) => setEditForm((p) => ({ ...p, minInvestment: e.target.value }))}
                    />
                  </div>
                </div>
                {Boolean(editForm.country && editForm.country !== 'Online') && (
                  <>
                    {editForm.country === 'Other' && (
                      <div className="opp-field">
                        <label>Country Name</label>
                        <input
                          type="text"
                          placeholder="Enter country name"
                          value={editForm.customCountry}
                          onChange={(e) =>
                            setEditForm((p) => ({ ...p, customCountry: e.target.value }))
                          }
                        />
                      </div>
                    )}
                    <div className="opp-form-row-2">
                      <div className="opp-field">
                        <label>District</label>
                        <select
                          value={editForm.district}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditForm((p) => ({
                              ...p,
                              district: val,
                              customDistrict: val === 'Other' ? p.customDistrict : '',
                              city: '',
                              customCity: '',
                            }));
                          }}
                        >
                          <option value="">Select District</option>
                          {getDistrictOptions(editForm.country).map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                      </div>
                      <div className="opp-field">
                        <label>City</label>
                        <select
                          value={editForm.city}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditForm((p) => ({
                              ...p,
                              city: val,
                              customCity: val === 'Other' ? p.customCity : '',
                            }));
                          }}
                        >
                          <option value="">Select City</option>
                          {getCityOptions(editForm.country, editForm.district).map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {(editForm.district === 'Other' || editForm.city === 'Other') && (
                      <div className="opp-form-row-2">
                        {editForm.district === 'Other' && (
                          <div className="opp-field">
                            <label>Other District</label>
                            <input
                              type="text"
                              placeholder="Enter district name"
                              value={editForm.customDistrict}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, customDistrict: e.target.value }))
                              }
                            />
                          </div>
                        )}
                        {editForm.city === 'Other' && (
                          <div className="opp-field">
                            <label>Other City</label>
                            <input
                              type="text"
                              placeholder="Enter city name"
                              value={editForm.customCity}
                              onChange={(e) =>
                                setEditForm((p) => ({ ...p, customCity: e.target.value }))
                              }
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
                <div className="opp-field">
                  <label>WhatsApp Group Link</label>
                  <input
                    value={editForm.whatsappGroupUrl}
                    onChange={(e) => setEditForm((p) => ({ ...p, whatsappGroupUrl: e.target.value }))}
                    placeholder="https://chat.whatsapp.com/..."
                  />
                </div>
                <div className="opp-form-row-2">
                  <div className="opp-field">
                    <label>Documents / PDF Upload</label>
                    <label
                      htmlFor="edit-opp-doc"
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
                      <span>{uploadingDoc ? 'Uploading...' : editForm.documentName || 'Upload PDF / Doc'}</span>
                    </label>
                    <input
                      id="edit-opp-doc"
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
                            setEditForm((p) => ({ ...p, documentUrl: url, documentName: file.name }));
                            toast.success('Document uploaded!');
                          }
                        } finally {
                          setUploadingDoc(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </div>
                  <div className="opp-field">
                    <label>Cover Image</label>
                    <label
                      htmlFor="edit-opp-cover"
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
                      <span>{uploadingCover ? 'Uploading...' : 'Change Cover'}</span>
                    </label>
                    <input
                      id="edit-opp-cover"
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
                            setEditForm((p) => ({ ...p, imageUrl: url }));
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
                <div className="opp-field">
                  <label>Business Plan</label>
                  <textarea
                    rows={3}
                    value={editForm.description}
                    onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                  />
                </div>
                <div className="opp-field">
                  <label>Key Highlights (one per line)</label>
                  <textarea
                    rows={2}
                    value={editForm.highlights}
                    onChange={(e) => setEditForm((p) => ({ ...p, highlights: e.target.value }))}
                  />
                </div>
                <div className="opp-modal-actions">
                  <button type="button" className="opp-modal-secondary-btn" onClick={() => setEditOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="opp-modal-primary-btn" disabled={savingEdit}>
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <UserMobileBottomNav active="Opportunity" />

        <ShareModal
          isOpen={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          currentUser={storedUser}
          shareEntity={
            opportunity
              ? {
                  kind: 'opportunity',
                  sheetTitle: 'Share Opportunity',
                  badgeName: 'Shared Opportunity',
                  entityId: opportunity.id || id,
                  title: opportunity.title,
                  path: `/opportunities/${id}`,
                  url: window.location.href,
                  shareText: `Check out "${opportunity.title}" (${opportunity.category || 'Business'}) on FORTAA`,
                  mediaUrl: opportunity.image_url || opportunity.host_avatar || null,
                  mediaType: 'image',
                  authorName: opportunity.title || 'Fortaa Opportunity',
                  authorAvatar: opportunity.host_avatar || null,
                  caption: `${opportunity.category || 'Business'} • ${opportunity.location || 'Online'}`,
                }
              : null
          }
        />
      </div>
    </>
  );
}
