import { useNavigate } from 'react-router-dom';
import { FaBullhorn } from 'react-icons/fa';
import { FiArrowRight } from 'react-icons/fi';
import oppVictorySkyline from '../assets/landing/opp_victory_skyline.jpg';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import { navigateProtected } from '../utils/auth';
import './BusinessOpportunity.css';

export default function BusinessOpportunity({
  opportunities = [],
  leaders = [],
  loading = false,
  onOpenDirectory,
}) {
  const navigate = useNavigate();
  const visibleLeaders = Array.isArray(leaders) ? leaders.slice(0, 4) : [];
  const latestOpp = Array.isArray(opportunities) && opportunities.length > 0 ? opportunities[0] : null;

  return (
    <section className="fl-bento-row-section">
      <div className="fl-bento-row-container">
        {/* LEFT CARD: Business Opportunities Banner */}
        <div className="fl-opp-banner-card" id="opportunities">
          <img
            src={oppVictorySkyline}
            alt="Business leader celebrating growth over city skyline"
            className="fl-opp-banner-bg"
          />
          <div className="fl-opp-banner-scrim" />

          <div className="fl-opp-banner-content">
            <div className="fl-opp-heading-row">
              <div className="fl-opp-megaphone-badge">
                <FaBullhorn size={22} />
              </div>
              <h2 className="fl-opp-banner-title">
                Business
                <br />
                Opportunities
              </h2>
            </div>

            <p className="fl-opp-banner-desc">
              Discover new opportunities and take your business to the next level.
            </p>

            {latestOpp && (
              <button
                type="button"
                className="fl-opp-live-chip"
                onClick={() => navigateProtected(navigate, `/opportunities/${latestOpp.id}`)}
                title={latestOpp.title}
              >
                <span className="fl-opp-live-dot" />
                <span className="fl-opp-live-text">Featured: {latestOpp.title}</span>
              </button>
            )}

            <button
              type="button"
              className="fl-opp-banner-btn"
              onClick={() =>
                onOpenDirectory
                  ? onOpenDirectory('opportunities')
                  : navigateProtected(navigate, '/opportunities')
              }
            >
              <span>Explore Opportunities</span>
              <FiArrowRight size={15} />
            </button>
          </div>
        </div>

        {/* RIGHT CARD: Industry Leaders */}
        <div className="fl-leaders-panel" id="leaders">
          <div className="fl-leaders-header">
            <div>
              <h2 className="fl-leaders-title">Industry Leaders</h2>
              <p className="fl-leaders-subtitle">
                Learn from the best, follow top leaders and grow together.
              </p>
            </div>
            <button
              type="button"
              className="fl-leaders-view-all"
              onClick={() =>
                onOpenDirectory
                  ? onOpenDirectory('leaders')
                  : navigateProtected(navigate, '/leaders')
              }
            >
              <span>View All Leaders</span>
              <FiArrowRight size={14} />
            </button>
          </div>

          {loading && visibleLeaders.length === 0 ? (
            <div className="fl-leaders-empty">Loading industry leaders...</div>
          ) : visibleLeaders.length === 0 ? (
            <div className="fl-leaders-empty">
              <span>No leaders listed yet.</span>
              <button
                type="button"
                className="fl-leader-follow-btn is-solid"
                onClick={() => navigateProtected(navigate, '/leaders')}
              >
                Explore Network
              </button>
            </div>
          ) : (
            <div className="fl-leaders-grid">
              {visibleLeaders.map((leader) => (
                <div
                  key={leader.id}
                  className="fl-leader-card"
                  onClick={() => navigateProtected(navigate, `/leaders/${leader.id}`)}
                >
                  <div className="fl-leader-avatar-ring">
                    <img
                      src={leader.avatarUrl || buildInitialsAvatarDataUri(leader.name)}
                      alt={leader.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => handleAvatarImageError(e, leader.name)}
                    />
                  </div>
                  <h3 className="fl-leader-name" title={leader.name}>
                    {leader.name}
                  </h3>
                  <p className="fl-leader-role" title={leader.role}>
                    {leader.role || 'Network Leader'}
                  </p>
                  <button
                    type="button"
                    className="fl-leader-follow-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigateProtected(navigate, `/leaders/${leader.id}`);
                    }}
                  >
                    Follow
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
