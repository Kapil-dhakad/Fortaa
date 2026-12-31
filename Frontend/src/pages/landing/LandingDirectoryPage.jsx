import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  FiArrowLeft,
  FiArrowRight,
  FiCheckCircle,
  FiLock,
  FiMapPin,
  FiSearch,
  FiX,
} from 'react-icons/fi';
import { FaTrophy } from 'react-icons/fa';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { fetchLandingOverviewApi } from '../../services/dashboard.service';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../../utils/avatarFallback';
import { isAuthenticated } from '../../utils/auth';
import './LandingDirectoryPage.css';

const DIRECTORY_TABS = [
  { key: 'companies', label: 'Companies' },
  { key: 'leaders', label: 'Leaders & Network' },
  { key: 'opportunities', label: 'Opportunities' },
  { key: 'services', label: 'Services' },
  { key: 'events', label: 'Events' },
  { key: 'stories', label: 'Leader Achievements' },
];

const TYPE_META = {
  companies: {
    pill: 'Fortaa Companies Directory',
    title: 'Featured Companies Directory',
    subtitle: 'Browse trusted companies & business partners. Click any company to view full details.',
  },
  leaders: {
    pill: 'Fortaa Leadership Network',
    title: 'Industry Leaders & Network',
    subtitle: 'Explore top Fortaa leaders ranked by profile visits, followers & network activity.',
  },
  opportunities: {
    pill: 'Fortaa Opportunities',
    title: 'Business Opportunities Directory',
    subtitle: 'Browse active business & partnership opportunities across Fortaa.',
  },
  services: {
    pill: 'Fortaa Marketplace',
    title: 'Business Services Directory',
    subtitle: 'Discover verified services, consultants & growth partners.',
  },
  events: {
    pill: 'Fortaa Events & Training',
    title: 'Upcoming Events & Workshops',
    subtitle: 'Explore upcoming summits, training sessions & networking meets.',
  },
  stories: {
    pill: 'Leader Milestones',
    title: 'Leader Achievements & Milestones',
    subtitle: 'Real achievements, ranks and growth journeys of Fortaa leaders.',
  },
};

export default function LandingDirectoryPage() {
  const { type: routeType } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const activeType = TYPE_META[routeType] ? routeType : 'companies';
  const meta = TYPE_META[activeType];

  const [landingData, setLandingData] = useState(() => location.state?.landingData || null);
  const [loading, setLoading] = useState(!location.state?.landingData);
  const [searchQuery, setSearchQuery] = useState('');
  const [loginPromptTarget, setLoginPromptTarget] = useState(null);

  useEffect(() => {
    let active = true;
    fetchLandingOverviewApi()
      .then((res) => {
        if (active && res) setLandingData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const items = useMemo(() => {
    if (!landingData) return [];
    const map = {
      companies: landingData.companies || [],
      leaders: landingData.leaders || [],
      opportunities: landingData.opportunities || [],
      services: landingData.services || [],
      events: landingData.events || [],
      stories: landingData.stories || [],
    };
    return map[activeType] || [];
  }, [landingData, activeType]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = Array.isArray(items) ? items : [];
    if (!q) return list;
    return list.filter((it) =>
      [
        it.name,
        it.title,
        it.author,
        it.category,
        it.role,
        it.providerName,
        it.companyBrand,
        it.location,
        it.description,
        it.achievement,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [items, searchQuery]);

  const handleSwitchType = (nextType) => {
    setSearchQuery('');
    setLoginPromptTarget(null);
    navigate(`/directory/${nextType}`, {
      state: { landingData, fromLanding: true },
    });
  };

  const handleBackToLanding = () => {
    navigate('/');
  };

  const handleItemAction = (targetRoute, label) => {
    if (isAuthenticated()) {
      navigate(targetRoute);
      return;
    }
    setLoginPromptTarget({ route: targetRoute, label });
  };

  return (
    <div className="fl-dp-root">
      <Navbar />

      <section className="fl-dp-hero">
        <div className="fl-dp-hero-inner">
          <div className="fl-dp-top-row">
            <button
              type="button"
              className="fl-dp-back-btn"
              onClick={handleBackToLanding}
            >
              <FiArrowLeft size={16} />
              <span>Back to Landing Page</span>
            </button>
            <span className="fl-dp-kicker">{meta.pill}</span>
          </div>

          <h1 className="fl-dp-title">{meta.title}</h1>
          <p className="fl-dp-sub">{meta.subtitle}</p>
        </div>
      </section>

      <div className="fl-dp-tabs-wrap">
        <nav className="fl-dp-tabs-bar" aria-label="Directory categories">
          {DIRECTORY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`fl-dp-tab-btn ${tab.key === activeType ? 'active' : ''}`}
              onClick={() => handleSwitchType(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      <main className="fl-dp-main">
        <div className="fl-dp-toolbar">
          <div className="fl-dp-search-box">
            <FiSearch size={16} color="#64748B" />
            <input
              type="text"
              placeholder={`Search ${activeType}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B', display: 'flex' }}
                aria-label="Clear search"
              >
                <FiX size={15} />
              </button>
            )}
          </div>
          <span className="fl-dp-count">{filteredItems.length} Listed</span>
        </div>

        {loginPromptTarget && (
          <div className="fl-dp-login-banner" role="alert">
            <div className="fl-dp-login-msg">
              <FiLock size={16} color="#5B21B6" />
              <span>
                Please log in to view &amp; connect with <strong>{loginPromptTarget.label}</strong>
              </span>
            </div>
            <div className="fl-dp-login-actions">
              <button
                type="button"
                className="fl-dp-btn-login"
                onClick={() =>
                  navigate(`/login?redirect=${encodeURIComponent(loginPromptTarget.route)}`)
                }
              >
                Login Now
              </button>
              <button
                type="button"
                className="fl-dp-btn-signup"
                onClick={() => navigate('/signup')}
              >
                Register Free
              </button>
              <button
                type="button"
                className="fl-dp-btn-dismiss"
                onClick={() => setLoginPromptTarget(null)}
                aria-label="Dismiss login prompt"
              >
                <FiX size={15} />
              </button>
            </div>
          </div>
        )}

        <div className="fl-dp-grid">
          {loading && filteredItems.length === 0 ? (
            <div className="fl-dp-empty">Loading {activeType}...</div>
          ) : filteredItems.length === 0 ? (
            <div className="fl-dp-empty">No {activeType} found matching your search.</div>
          ) : (
            filteredItems.map((item, idx) => {
              if (activeType === 'companies') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dp-card"
                    onClick={() => handleItemAction(item.targetRoute || '/services', item.name)}
                  >
                    <div>
                      <div className="fl-dp-card-top">
                        <img
                          src={item.avatarUrl || buildInitialsAvatarDataUri(item.name)}
                          alt={item.name}
                          className="fl-dp-avatar"
                          referrerPolicy="no-referrer"
                          onError={(e) => handleAvatarImageError(e, item.name)}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="fl-dp-card-title-row">
                            <h2 className="fl-dp-card-title">{item.name}</h2>
                            <FiCheckCircle size={14} color="#6D28D9" />
                            {item.badge && <span className="fl-dp-card-badge">{item.badge}</span>}
                          </div>
                          <p className="fl-dp-card-sub">{item.category || 'Business Partner'}</p>
                        </div>
                      </div>
                      <p className="fl-dp-card-desc" style={{ marginTop: 10 }}>
                        {item.description || `${item.category || 'Trusted business'} operating on Fortaa.`}
                      </p>
                    </div>
                    <div className="fl-dp-card-foot">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <FiMapPin size={12} /> {item.location || 'India'}
                      </span>
                      <span className="fl-dp-card-cta">
                        View Company <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              if (activeType === 'leaders') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dp-card"
                    onClick={() => handleItemAction(`/leaders/${item.id}`, item.name)}
                  >
                    <div>
                      <div className="fl-dp-card-top">
                        <img
                          src={item.avatarUrl || buildInitialsAvatarDataUri(item.name)}
                          alt={item.name}
                          className="fl-dp-avatar round"
                          referrerPolicy="no-referrer"
                          onError={(e) => handleAvatarImageError(e, item.name)}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="fl-dp-card-title-row">
                            <h2 className="fl-dp-card-title">{item.name}</h2>
                            {item.companyBrand && (
                              <span className="fl-dp-card-badge">{item.companyBrand}</span>
                            )}
                          </div>
                          <p className="fl-dp-card-sub">{item.role || 'Industry Leader'}</p>
                        </div>
                      </div>
                      <p className="fl-dp-card-desc" style={{ marginTop: 10 }}>
                        {item.bio || item.exp || 'Active Fortaa leader expanding network & mentoring teams.'}
                      </p>
                    </div>
                    <div className="fl-dp-card-foot">
                      <span>
                        {item.followersCount || 0} Followers · {item.postsCount || 0} Posts
                      </span>
                      <span className="fl-dp-card-cta">
                        Connect <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              if (activeType === 'stories') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dp-card"
                    onClick={() =>
                      handleItemAction(
                        item.leaderId ? `/leaders/${item.leaderId}` : '/leaders',
                        item.author
                      )
                    }
                  >
                    <div>
                      <div className="fl-dp-card-top">
                        <img
                          src={item.avatarUrl || buildInitialsAvatarDataUri(item.author)}
                          alt={item.author}
                          className="fl-dp-avatar round"
                          referrerPolicy="no-referrer"
                          onError={(e) => handleAvatarImageError(e, item.author)}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="fl-dp-card-title-row">
                            <h2 className="fl-dp-card-title">{item.author}</h2>
                            <span className="fl-dp-card-badge">
                              <FaTrophy size={10} style={{ marginRight: 4 }} />
                              {item.role || 'Leader'}
                            </span>
                          </div>
                          <p className="fl-dp-card-sub">{item.companyBrand || 'Fortaa Network'}</p>
                        </div>
                      </div>
                      <p className="fl-dp-card-desc" style={{ marginTop: 10 }}>
                        {item.achievement || item.quote}
                      </p>
                    </div>
                    <div className="fl-dp-card-foot">
                      <span>{item.highlightMetric}</span>
                      <span className="fl-dp-card-cta">
                        View Leader <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              if (activeType === 'opportunities') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dp-card"
                    onClick={() => handleItemAction(`/opportunities/${item.id}`, item.title)}
                  >
                    <div>
                      <div className="fl-dp-card-top">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="fl-dp-card-title-row">
                            <h2 className="fl-dp-card-title">{item.title}</h2>
                            <span className="fl-dp-card-badge">{item.category || 'Business'}</span>
                          </div>
                          <p className="fl-dp-card-sub">
                            {item.is_free ? 'Free Entry' : item.price || 'Open Partnership'}
                          </p>
                        </div>
                      </div>
                      <p className="fl-dp-card-desc" style={{ marginTop: 10 }}>
                        {item.description || 'Explore business growth and partnership terms inside Fortaa.'}
                      </p>
                    </div>
                    <div className="fl-dp-card-foot">
                      <span>{item.location || 'India / Remote'}</span>
                      <span className="fl-dp-card-cta">
                        View Opportunity <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              if (activeType === 'services') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dp-card"
                    onClick={() => handleItemAction(item.targetRoute || '/services', item.title)}
                  >
                    <div>
                      <div className="fl-dp-card-top">
                        <img
                          src={item.imageUrl || buildInitialsAvatarDataUri(item.providerName || item.title)}
                          alt={item.title}
                          className="fl-dp-avatar"
                          referrerPolicy="no-referrer"
                          onError={(e) => handleAvatarImageError(e, item.providerName || item.title)}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="fl-dp-card-title-row">
                            <h2 className="fl-dp-card-title">{item.title}</h2>
                            <span className="fl-dp-card-badge">{item.category || 'Service'}</span>
                          </div>
                          <p className="fl-dp-card-sub">By {item.providerName}</p>
                        </div>
                      </div>
                      <p className="fl-dp-card-desc" style={{ marginTop: 10 }}>
                        {item.description ||
                          `Professional ${item.category || 'business'} service available on Fortaa.`}
                      </p>
                    </div>
                    <div className="fl-dp-card-foot">
                      <span>{item.price || 'Contact for quote'}</span>
                      <span className="fl-dp-card-cta">
                        View Service <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              // events
              return (
                <div
                  key={item.id || idx}
                  className="fl-dp-card"
                  onClick={() => handleItemAction('/opportunities', item.title)}
                >
                  <div>
                    <div className="fl-dp-card-top">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="fl-dp-card-title-row">
                          <h2 className="fl-dp-card-title">{item.title}</h2>
                          <span className="fl-dp-card-badge">
                            {item.month || 'SOON'} {item.date || ''}
                          </span>
                        </div>
                        <p className="fl-dp-card-sub">{item.type || 'Live Session'}</p>
                      </div>
                    </div>
                  </div>
                  <div className="fl-dp-card-foot">
                    <span>Fortaa Official Event</span>
                    <span className="fl-dp-card-cta">
                      Register <FiArrowRight size={13} />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="fl-dp-bottom-back">
          <button
            type="button"
            className="fl-dp-bottom-back-btn"
            onClick={handleBackToLanding}
          >
            <FiArrowLeft size={16} />
            <span>Back to Landing Page</span>
          </button>
        </div>
      </main>

      <Footer />
    </div>
  );
}
