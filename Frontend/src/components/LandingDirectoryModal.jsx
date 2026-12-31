import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiArrowRight,
  FiCheckCircle,
  FiLock,
  FiMapPin,
  FiSearch,
  FiX,
} from 'react-icons/fi';
import { FaTrophy } from 'react-icons/fa';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import { isAuthenticated } from '../utils/auth';
import './LandingDirectoryModal.css';

const TYPE_META = {
  companies: {
    title: 'Featured Companies Directory',
    subtitle: 'Browse trusted companies & partners. Click any company to view full details.',
  },
  leaders: {
    title: 'Industry Leaders & Network',
    subtitle: 'Explore top Fortaa leaders ranked by profile visits, followers & network activity.',
  },
  opportunities: {
    title: 'Business Opportunities Directory',
    subtitle: 'Browse active business & partnership opportunities across Fortaa.',
  },
  services: {
    title: 'Business Services Directory',
    subtitle: 'Discover verified services, consultants & growth partners.',
  },
  events: {
    title: 'Upcoming Events & Workshops',
    subtitle: 'Explore upcoming summits, training sessions & networking meets.',
  },
  stories: {
    title: 'Leader Achievements & Milestones',
    subtitle: 'Real achievements, ranks and growth journeys of Fortaa leaders.',
  },
};

export default function LandingDirectoryModal({
  isOpen,
  type = 'companies',
  items = [],
  onClose,
}) {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [loginPromptTarget, setLoginPromptTarget] = useState(null);

  const meta = TYPE_META[type] || TYPE_META.companies;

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

  if (!isOpen) return null;

  const handleItemAction = (targetRoute, label) => {
    if (isAuthenticated()) {
      onClose();
      navigate(targetRoute);
      return;
    }
    setLoginPromptTarget({ route: targetRoute, label });
  };

  return (
    <div className="fl-dir-backdrop" onClick={onClose}>
      <div className="fl-dir-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fl-dir-header">
          <div>
            <h2 className="fl-dir-title">{meta.title}</h2>
            <p className="fl-dir-sub">{meta.subtitle}</p>
          </div>
          <button type="button" className="fl-dir-close" onClick={onClose} aria-label="Close directory">
            <FiX size={18} />
          </button>
        </div>

        <div className="fl-dir-toolbar">
          <div className="fl-dir-search-box">
            <FiSearch size={15} color="#64748B" />
            <input
              type="text"
              placeholder={`Search ${type}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <span className="fl-dir-count">{filteredItems.length} Listed</span>
        </div>

        {loginPromptTarget && (
          <div className="fl-dir-login-banner" role="alert">
            <div className="fl-dir-login-msg">
              <FiLock size={16} color="#5B21B6" />
              <span>
                Please log in to view &amp; connect with <strong>{loginPromptTarget.label}</strong>
              </span>
            </div>
            <div className="fl-dir-login-actions">
              <button
                type="button"
                className="fl-dir-btn-login"
                onClick={() =>
                  navigate(`/login?redirect=${encodeURIComponent(loginPromptTarget.route)}`)
                }
              >
                Login Now
              </button>
              <button
                type="button"
                className="fl-dir-btn-signup"
                onClick={() => navigate('/signup')}
              >
                Register Free
              </button>
            </div>
          </div>
        )}

        <div className="fl-dir-body">
          {filteredItems.length === 0 ? (
            <div className="fl-dir-empty">No items found matching your search.</div>
          ) : (
            filteredItems.map((item, idx) => {
              if (type === 'companies') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dir-item-card"
                    onClick={() => handleItemAction(item.targetRoute || '/services', item.name)}
                  >
                    <div className="fl-dir-item-top">
                      <img
                        src={item.avatarUrl || buildInitialsAvatarDataUri(item.name)}
                        alt={item.name}
                        className="fl-dir-item-avatar"
                        onError={(e) => handleAvatarImageError(e, item.name)}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="fl-dir-item-title-row">
                          <h3 className="fl-dir-item-title">{item.name}</h3>
                          <FiCheckCircle size={14} color="#6D28D9" />
                          {item.badge && <span className="fl-dir-item-badge">{item.badge}</span>}
                        </div>
                        <p className="fl-dir-item-sub">{item.category || 'Business Partner'}</p>
                      </div>
                    </div>
                    <p className="fl-dir-item-desc">{item.description}</p>
                    <div className="fl-dir-item-foot">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <FiMapPin size={12} /> {item.location || 'India'}
                      </span>
                      <span className="fl-dir-item-cta">
                        View Company <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              if (type === 'leaders') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dir-item-card"
                    onClick={() => handleItemAction(`/leaders/${item.id}`, item.name)}
                  >
                    <div className="fl-dir-item-top">
                      <img
                        src={item.avatarUrl || buildInitialsAvatarDataUri(item.name)}
                        alt={item.name}
                        className="fl-dir-item-avatar round"
                        onError={(e) => handleAvatarImageError(e, item.name)}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="fl-dir-item-title-row">
                          <h3 className="fl-dir-item-title">{item.name}</h3>
                          {item.companyBrand && (
                            <span className="fl-dir-item-badge">{item.companyBrand}</span>
                          )}
                        </div>
                        <p className="fl-dir-item-sub">{item.role || 'Industry Leader'}</p>
                      </div>
                    </div>
                    <p className="fl-dir-item-desc">
                      {item.bio || item.exp || 'Active Fortaa leader expanding network & mentoring teams.'}
                    </p>
                    <div className="fl-dir-item-foot">
                      <span>
                        {item.followersCount || 0} Followers · {item.postsCount || 0} Posts
                      </span>
                      <span className="fl-dir-item-cta">
                        Connect <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              if (type === 'stories') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dir-item-card"
                    onClick={() =>
                      handleItemAction(
                        item.leaderId ? `/leaders/${item.leaderId}` : '/leaders',
                        item.author
                      )
                    }
                  >
                    <div className="fl-dir-item-top">
                      <img
                        src={item.avatarUrl || buildInitialsAvatarDataUri(item.author)}
                        alt={item.author}
                        className="fl-dir-item-avatar round"
                        onError={(e) => handleAvatarImageError(e, item.author)}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="fl-dir-item-title-row">
                          <h3 className="fl-dir-item-title">{item.author}</h3>
                          <span className="fl-dir-item-badge">
                            <FaTrophy size={10} style={{ marginRight: 4 }} />
                            {item.role || 'Leader'}
                          </span>
                        </div>
                        <p className="fl-dir-item-sub">{item.companyBrand || 'Fortaa Network'}</p>
                      </div>
                    </div>
                    <p className="fl-dir-item-desc">{item.achievement}</p>
                    <div className="fl-dir-item-foot">
                      <span>{item.highlightMetric}</span>
                      <span className="fl-dir-item-cta">
                        View Leader <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              if (type === 'opportunities') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dir-item-card"
                    onClick={() => handleItemAction(`/opportunities/${item.id}`, item.title)}
                  >
                    <div className="fl-dir-item-top">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="fl-dir-item-title-row">
                          <h3 className="fl-dir-item-title">{item.title}</h3>
                          <span className="fl-dir-item-badge">{item.category || 'Business'}</span>
                        </div>
                        <p className="fl-dir-item-sub">
                          {item.is_free ? 'Free Entry' : item.price || 'Open Partnership'}
                        </p>
                      </div>
                    </div>
                    <p className="fl-dir-item-desc">
                      {item.description || 'Explore business growth and partnership terms inside Fortaa.'}
                    </p>
                    <div className="fl-dir-item-foot">
                      <span>{item.location || 'India / Remote'}</span>
                      <span className="fl-dir-item-cta">
                        View Opportunity <FiArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              }

              if (type === 'services') {
                return (
                  <div
                    key={item.id || idx}
                    className="fl-dir-item-card"
                    onClick={() => handleItemAction(item.targetRoute || '/services', item.title)}
                  >
                    <div className="fl-dir-item-top">
                      <img
                        src={item.imageUrl || buildInitialsAvatarDataUri(item.providerName || item.title)}
                        alt={item.title}
                        className="fl-dir-item-avatar"
                        onError={(e) => handleAvatarImageError(e, item.providerName || item.title)}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div className="fl-dir-item-title-row">
                          <h3 className="fl-dir-item-title">{item.title}</h3>
                          <span className="fl-dir-item-badge">{item.category || 'Service'}</span>
                        </div>
                        <p className="fl-dir-item-sub">By {item.providerName}</p>
                      </div>
                    </div>
                    <p className="fl-dir-item-desc">
                      {item.description || `Professional ${item.category || 'business'} service available on Fortaa.`}
                    </p>
                    <div className="fl-dir-item-foot">
                      <span>{item.price || 'Contact for quote'}</span>
                      <span className="fl-dir-item-cta">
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
                  className="fl-dir-item-card"
                  onClick={() => handleItemAction('/opportunities', item.title)}
                >
                  <div className="fl-dir-item-top">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="fl-dir-item-title-row">
                        <h3 className="fl-dir-item-title">{item.title}</h3>
                        <span className="fl-dir-item-badge">
                          {item.month || 'SOON'} {item.date || ''}
                        </span>
                      </div>
                      <p className="fl-dir-item-sub">{item.type || 'Live Session'}</p>
                    </div>
                  </div>
                  <div className="fl-dir-item-foot">
                    <span>Fortaa Official Event</span>
                    <span className="fl-dir-item-cta">
                      Register <FiArrowRight size={13} />
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
