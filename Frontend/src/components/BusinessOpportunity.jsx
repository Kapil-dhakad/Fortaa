import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import iconNetwork from '../assets/figma/icon_network.png';
import iconRightArrow from '../assets/figma/icon_right_arrow.png';
import handshakeBusiness from '../assets/figma/handshake_business.jpg';
import megaphoneGrowth3d from '../assets/figma/megaphone_growth_3d.png';
import iconCatMedical from '../assets/figma/icon_cat_medical.png';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import './BusinessOpportunity.css';

export default function BusinessOpportunity({
  opportunities = [],
  leaders = [],
  services = [],
  loading = false,
}) {
  const navigate = useNavigate();
  const productsScrollRef = useRef(null);
  const [activeLeaderIdx, setActiveLeaderIdx] = useState(0);
  const [activeOppIdx, setActiveOppIdx] = useState(0);

  useEffect(() => {
    if (productsScrollRef.current) {
      productsScrollRef.current.scrollLeft = 0;
    }
  }, []);

  const safeLeaderIdx = leaders.length > 0 ? activeLeaderIdx % leaders.length : 0;
  const safeOppIdx = opportunities.length > 0 ? activeOppIdx % opportunities.length : 0;

  const handlePrevLeader = () => {
    if (leaders.length === 0) return;
    setActiveLeaderIdx((prev) => (prev === 0 ? leaders.length - 1 : prev - 1));
  };

  const handleNextLeader = () => {
    if (leaders.length === 0) return;
    setActiveLeaderIdx((prev) => (prev === leaders.length - 1 ? 0 : prev + 1));
  };

  const scrollProductsNext = () => {
    if (productsScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = productsScrollRef.current;
      const tileWidth = 140;
      if (scrollLeft + clientWidth >= scrollWidth - 10) {
        productsScrollRef.current.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        productsScrollRef.current.scrollBy({ left: tileWidth, behavior: 'smooth' });
      }
    }
  };

  const currentLeader = leaders[safeLeaderIdx] || null;
  const currentOpp = opportunities[safeOppIdx] || null;

  const oppChecklist = currentOpp
    ? Array.isArray(currentOpp.highlights) && currentOpp.highlights.length > 0
      ? currentOpp.highlights.slice(0, 4)
      : [
          currentOpp.host_name ? `Host: ${currentOpp.host_name}` : 'Verified Host',
          currentOpp.price || (currentOpp.is_free ? 'Free Entry' : 'Direct Opportunity'),
          currentOpp.duration || 'Flexible Schedule',
          currentOpp.eligibility || 'Open to All',
        ]
    : [];

  return (
    <section className="figma-mid-sections-wrap">
      {/* ================= ROW 1: Opportunities (Left) & Leaders (Right) ================= */}
      <div className="figma-two-col-container">
        {/* LEFT BOX: Find Your Next Business Opportunity */}
        <div className="figma-biz-box figma-box-opp" id="opportunities">
          <div className="figma-box-header">
            <div className="figma-box-tag">
              <img src={iconNetwork} alt="" className="figma-box-tag-icon" />
              <span>EXPLORE FORTAA</span>
            </div>
            <h2 className="figma-box-title">Find Your Next Business Opportunity</h2>
            <p className="figma-box-subtitle">
              Browse live opportunities shared by businesses, leaders and hosts on Fortaa.
            </p>
          </div>

          {loading && !currentOpp ? (
            <div className="figma-opp-inner-card" style={{ justifyContent: 'center', minHeight: 200 }}>
              <span style={{ color: '#64748B', fontSize: 13, fontWeight: 600 }}>
                Loading live opportunities...
              </span>
            </div>
          ) : !currentOpp ? (
            <div className="figma-opp-inner-card" style={{ flexDirection: 'column', gap: 12, padding: 20 }}>
              <h3 className="figma-opp-heading" style={{ margin: 0 }}>No Active Opportunities Yet</h3>
              <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
                Join Fortaa to publish or apply for upcoming business opportunities.
              </p>
              <button
                type="button"
                onClick={() => navigate('/opportunities')}
                className="figma-btn-purple figma-action-btn"
              >
                <span>Browse Opportunities</span>
                <img src={iconRightArrow} alt="" />
              </button>
            </div>
          ) : (
            <div className="figma-opp-inner-card">
              <div className="figma-opp-img-wrap">
                <img
                  src={currentOpp.image_url || handshakeBusiness}
                  alt={currentOpp.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = handshakeBusiness;
                  }}
                />
                <span className="figma-hot-badge">
                  {currentOpp.badge || (currentOpp.is_free ? 'Free' : 'Featured')}
                </span>
              </div>

              <div className="figma-opp-info-wrap">
                <div className="figma-opp-tags-line">
                  <span className="figma-opp-tag">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                    </svg>
                    {currentOpp.location || 'Online'}
                  </span>
                  <span className="figma-opp-tag">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2">
                      <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                    {currentOpp.category || 'Opportunity'}
                  </span>
                </div>

                <h3 className="figma-opp-heading">{currentOpp.title}</h3>
                <div className="figma-opp-find-title">Key Details:</div>

                <div className="figma-opp-checklist">
                  {oppChecklist.map((item, idx) => (
                    <div key={idx} className="figma-opp-check-item">
                      <span className="figma-check-mark">✓</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>

                <div className="figma-opp-action-row">
                  <button
                    type="button"
                    onClick={() => navigate(`/opportunities/${currentOpp.id}`)}
                    className="figma-btn-purple figma-action-btn"
                  >
                    <span>View Opportunity</span>
                    <img src={iconRightArrow} alt="" />
                  </button>
                  {opportunities.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setActiveOppIdx((prev) => (prev + 1) % opportunities.length)}
                      className="figma-link-arrow figma-action-link"
                    >
                      <span>Next Opportunity ({safeOppIdx + 1}/{opportunities.length})</span>
                      <img src={iconRightArrow} alt="" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/opportunities')}
                      className="figma-link-arrow figma-action-link"
                    >
                      <span>Explore All Opportunities</span>
                      <img src={iconRightArrow} alt="" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT BOX: Industry Leaders */}
        <div className="figma-biz-box figma-box-leaders" id="leaders">
          <div className="figma-box-header">
            <div className="figma-box-tag">
              <img src={iconNetwork} alt="" className="figma-box-tag-icon" />
              <span>INDUSTRY LEADERS</span>
            </div>
            <h2 className="figma-box-title">People Behind the Network</h2>
            <p className="figma-box-subtitle">
              Meet real professionals, entrepreneurs and leaders building businesses on Fortaa.
            </p>
          </div>

          {loading && !currentLeader ? (
            <div className="figma-leader-inner-card" style={{ justifyContent: 'center', minHeight: 200 }}>
              <span style={{ color: '#64748B', fontSize: 13, fontWeight: 600 }}>
                Loading industry leaders...
              </span>
            </div>
          ) : !currentLeader ? (
            <div className="figma-leader-inner-card" style={{ justifyContent: 'center', minHeight: 200 }}>
              <button
                type="button"
                onClick={() => navigate('/leaders')}
                className="figma-btn-purple figma-action-btn"
              >
                <span>Browse Leaders</span>
                <img src={iconRightArrow} alt="" />
              </button>
            </div>
          ) : (
            <div className="figma-leader-inner-card">
              <div className="figma-leader-avatar-wrap">
                <img
                  key={currentLeader.id}
                  src={currentLeader.avatarUrl || buildInitialsAvatarDataUri(currentLeader.name)}
                  alt={currentLeader.name}
                  className="figma-leader-avatar-animated"
                  referrerPolicy="no-referrer"
                  onError={(e) => handleAvatarImageError(e, currentLeader.name)}
                />
              </div>

              <div className="figma-leader-info-wrap" key={safeLeaderIdx}>
                <h3 className="figma-leader-name">{currentLeader.name}</h3>

                <div className="figma-leader-meta">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3B128D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="2" y1="12" x2="22" y2="12" />
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                  </svg>
                  <span>{currentLeader.role}</span>
                </div>

                <div className="figma-leader-meta">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3B128D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="21 8 21 21 3 21 3 8" />
                    <rect x="1" y="3" width="22" height="5" />
                    <line x1="10" y1="12" x2="14" y2="12" />
                  </svg>
                  <span>{currentLeader.exp}</span>
                </div>

                <div className="figma-leader-actions-row">
                  <button
                    type="button"
                    onClick={() => navigate(`/leaders/${currentLeader.id}`)}
                    className="figma-btn-purple figma-action-btn"
                  >
                    <span>View Profile</span>
                    <img src={iconRightArrow} alt="" />
                  </button>

                  <div className="figma-carousel-arrows">
                    <button
                      type="button"
                      aria-label="Previous leader"
                      onClick={handlePrevLeader}
                      className="figma-leader-nav-arrow"
                      title="Previous leader"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#750192" strokeWidth="2.5">
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      aria-label="Next leader"
                      onClick={handleNextLeader}
                      className="figma-leader-nav-arrow"
                      title="Next leader"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#750192" strokeWidth="2.5">
                        <path d="M9 18l6-6-6-6" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="figma-dots-and-link">
                  <div className="figma-carousel-dots">
                    {leaders.slice(0, 6).map((ldr, idx) => (
                      <span
                        key={ldr.id}
                        onClick={() => setActiveLeaderIdx(idx)}
                        className={`dot ${safeLeaderIdx === idx ? 'active' : ''}`}
                        title={ldr.name}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/leaders')}
                    className="figma-link-arrow figma-action-link"
                  >
                    <span>Explore All Leaders</span>
                    <img src={iconRightArrow} alt="" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ================= ROW 2: Featured Services (Left) & Spotlight/Promotions (Right) ================= */}
      <div className="figma-two-col-container">
        {/* LEFT BOX: Featured Services */}
        <div className="figma-biz-box figma-box-products" id="services">
          <div className="figma-box-header">
            <div className="figma-box-tag">
              <img src={iconNetwork} alt="" className="figma-box-tag-icon" />
              <span>FEATURED SERVICES</span>
            </div>
            <h2 className="figma-box-title figma-title-pink">Discover Featured Services</h2>
            <p className="figma-box-subtitle">
              Real services, consulting and solutions offered by verified providers on Fortaa.
            </p>
          </div>

          <div className="figma-products-outer-wrap">
            <div className="figma-products-inner-card" ref={productsScrollRef}>
              {loading && services.length === 0 ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748B', fontWeight: 600 }}>
                  Loading featured services...
                </div>
              ) : services.length === 0 ? (
                <div style={{ padding: 20, fontSize: 13, color: '#64748B' }}>
                  No service offerings published yet.{' '}
                  <button
                    type="button"
                    onClick={() => navigate('/services')}
                    style={{ border: 'none', background: 'none', color: '#6220FE', fontWeight: 700, cursor: 'pointer' }}
                  >
                    Become a Service Provider →
                  </button>
                </div>
              ) : (
                services.map((item, idx) => (
                  <div
                    key={item.id}
                    onClick={() => navigate(item.targetRoute || '/services')}
                    className={`figma-prod-tile ${item.isFeatured || idx === 0 ? 'active-tile' : ''}`}
                    style={{ cursor: 'pointer' }}
                  >
                    {(item.isFeatured || idx === 0) && (
                      <span className="figma-prod-hot-pill">{item.price || 'Featured'}</span>
                    )}
                    <div className="figma-prod-img-box">
                      <img
                        src={item.imageUrl || buildInitialsAvatarDataUri(item.providerName || item.title)}
                        alt={item.title}
                        className="figma-prod-img"
                        referrerPolicy="no-referrer"
                        onError={(e) => handleAvatarImageError(e, item.providerName || item.title)}
                      />
                    </div>
                    <div className="figma-prod-label-box">
                      <div className="figma-prod-cat-circle">
                        <img src={iconCatMedical} alt="" className="figma-prod-cat-icon" />
                      </div>
                      <span className="figma-prod-label" title={`${item.title} — ${item.providerName}`}>
                        {item.title}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {services.length > 1 && (
              <button
                type="button"
                className="figma-prod-next-arrow"
                aria-label="Next services"
                onClick={scrollProductsNext}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.5">
                  <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* RIGHT BOX: Put Your Business in the Spotlight / Promotions */}
        <div className="figma-biz-box figma-box-spotlight" id="promotions">
          <div className="figma-spotlight-left-content">
            <h2 className="figma-spotlight-title">
              Put your Business
              <br />
              in the spotlight
            </h2>
            <p className="figma-spotlight-desc">
              Reach a relevant audience and increase visibility for your company,
              services and business opportunities.
            </p>

            {/* 3 mini benefit cards */}
            <div className="figma-spotlight-cards-row">
              <div className="figma-spotlight-mini-card">
                <span className="figma-spotlight-card-heading">Featured Placement</span>
                <span className="figma-spotlight-card-sub">Gain trust across our active network</span>
              </div>
              <div className="figma-spotlight-mini-card">
                <span className="figma-spotlight-card-heading">Brand Visibility</span>
                <span className="figma-spotlight-card-sub">Showcase your brand and premium services.</span>
              </div>
              <div className="figma-spotlight-mini-card">
                <span className="figma-spotlight-card-heading">Targeted Promotion</span>
                <span className="figma-spotlight-card-sub">Connect with verified entrepreneurs.</span>
              </div>
            </div>

            <div className="figma-spotlight-actions-row">
              <button
                type="button"
                onClick={() => navigate('/promotions')}
                className="figma-btn-magenta figma-action-btn"
              >
                <span>Advertise With Fortaa</span>
                <img src={iconRightArrow} alt="" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/promotions')}
                className="figma-spotlight-underline-link figma-action-link"
              >
                View Advertising Plans
              </button>
            </div>
          </div>

          <div className="figma-spotlight-illustration-wrap">
            <img src={megaphoneGrowth3d} alt="Megaphone & Growth 3D" />
          </div>
        </div>
      </div>
    </section>
  );
}
