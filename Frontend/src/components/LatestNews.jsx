import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowRight, FiChevronLeft, FiChevronRight, FiClock, FiGlobe } from 'react-icons/fi';
import { FaStar, FaRocket } from 'react-icons/fa';
import promoteWomanBlazer from '../assets/landing/promote_woman_blazer.jpg';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import { navigateProtected } from '../utils/auth';
import './LatestNews.css';

export default function LatestNews({ stories = [], events = [], loading = false }) {
  const navigate = useNavigate();
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);
  const [activeEventIdx, setActiveEventIdx] = useState(0);

  const safeStoryIdx = stories.length > 0 ? activeStoryIdx % stories.length : 0;
  const currentStory = stories[safeStoryIdx] || null;

  const safeEventIdx = events.length > 0 ? activeEventIdx % events.length : 0;
  const currentEvent = events[safeEventIdx] || null;

  const handlePrevStory = () => {
    if (stories.length <= 1) return;
    setActiveStoryIdx((prev) => (prev === 0 ? stories.length - 1 : prev - 1));
  };

  const handleNextStory = () => {
    if (stories.length <= 1) return;
    setActiveStoryIdx((prev) => (prev + 1) % stories.length);
  };

  return (
    <section className="fl-triple-section">
      <div className="fl-triple-container">
        {/* COL 1: Success Stories */}
        <div className="fl-triple-col" id="stories">
          <div className="fl-triple-head">
            <div>
              <h2 className="fl-triple-title">Success Stories</h2>
              <p className="fl-triple-sub">Real People. Real Growth.</p>
            </div>
            <button
              type="button"
              className="fl-triple-link"
              onClick={() => navigate('/success-stories')}
            >
              <span>View All Stories</span>
              <FiArrowRight size={13} />
            </button>
          </div>

          <div className="fl-story-card">
            {loading && !currentStory ? (
              <div className="fl-story-loading">Loading member stories...</div>
            ) : !currentStory ? (
              <div className="fl-story-loading">
                No verified member stories yet. Share your Fortaa journey!
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="fl-story-arrow left"
                  onClick={handlePrevStory}
                  aria-label="Previous story"
                >
                  <FiChevronLeft size={16} />
                </button>

                <div className="fl-story-body">
                  <div className="fl-story-avatar-box">
                    <img
                      src={currentStory.avatarUrl || buildInitialsAvatarDataUri(currentStory.author)}
                      alt={currentStory.author}
                      referrerPolicy="no-referrer"
                      onError={(e) => handleAvatarImageError(e, currentStory.author)}
                    />
                  </div>
                  <div className="fl-story-content">
                    <div className="fl-story-stars" aria-label="5 out of 5 stars">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <FaStar key={s} size={13} color="#F59E0B" />
                      ))}
                    </div>
                    <p className="fl-story-quote">&ldquo;{currentStory.quote}&rdquo;</p>
                    <div className="fl-story-author-line">
                      <strong>&ndash; {currentStory.author}</strong>
                      <span>{currentStory.role || 'Fortaa Member'}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="fl-story-arrow right"
                  onClick={handleNextStory}
                  aria-label="Next story"
                >
                  <FiChevronRight size={16} />
                </button>
              </>
            )}

            {stories.length > 1 && (
              <div className="fl-story-dots">
                {stories.slice(0, 5).map((st, idx) => (
                  <button
                    key={st.id || idx}
                    type="button"
                    aria-label={`Story ${idx + 1}`}
                    className={`fl-story-dot ${safeStoryIdx === idx ? 'active' : ''}`}
                    onClick={() => setActiveStoryIdx(idx)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* COL 2: Upcoming Events */}
        <div className="fl-triple-col" id="events">
          <div className="fl-triple-head">
            <div>
              <h2 className="fl-triple-title">Upcoming Events</h2>
              <p className="fl-triple-sub">Be a part of our exclusive events &amp; workshops.</p>
            </div>
            <button
              type="button"
              className="fl-triple-link"
              onClick={() => navigate('/events')}
            >
              <span>View All Events</span>
              <FiArrowRight size={13} />
            </button>
          </div>

          <div className="fl-event-card">
            {loading && !currentEvent ? (
              <div className="fl-story-loading">Loading upcoming events...</div>
            ) : !currentEvent ? (
              <div className="fl-event-empty">
                <span>No upcoming events scheduled right now.</span>
                <button
                  type="button"
                  className="fl-event-register-btn"
                  onClick={() => navigateProtected(navigate, '/opportunities')}
                >
                  <span>Explore Opportunities</span>
                  <FiArrowRight size={14} />
                </button>
              </div>
            ) : (
              <>
                <div className="fl-event-main">
                  <div className="fl-event-date-box">
                    <span className="fl-event-month">{currentEvent.month || 'SOON'}</span>
                    <strong className="fl-event-day">{currentEvent.date || 'LIVE'}</strong>
                    <span className="fl-event-year">{currentEvent.year || '2026'}</span>
                  </div>

                  <div className="fl-event-info">
                    <h3 className="fl-event-title" title={currentEvent.title}>
                      {currentEvent.title}
                    </h3>
                    <div className="fl-event-meta-row">
                      <FiClock size={13} color="#5B21B6" />
                      <span>{currentEvent.time || 'Scheduled Session'}</span>
                    </div>
                    <div className="fl-event-meta-row">
                      <FiGlobe size={13} color="#5B21B6" />
                      <span>{currentEvent.type || 'Online Event'}</span>
                    </div>
                  </div>
                </div>

                <div className="fl-event-footer">
                  {events.length > 1 ? (
                    <div className="fl-event-pager">
                      <button
                        type="button"
                        className="fl-event-pager-btn"
                        onClick={() =>
                          setActiveEventIdx((p) => (p === 0 ? events.length - 1 : p - 1))
                        }
                        aria-label="Previous event"
                      >
                        <FiChevronLeft size={14} />
                      </button>
                      <span className="fl-event-pager-count">
                        {safeEventIdx + 1}/{events.length}
                      </span>
                      <button
                        type="button"
                        className="fl-event-pager-btn"
                        onClick={() => setActiveEventIdx((p) => (p + 1) % events.length)}
                        aria-label="Next event"
                      >
                        <FiChevronRight size={14} />
                      </button>
                    </div>
                  ) : (
                    <span />
                  )}

                  <button
                    type="button"
                    className="fl-event-register-btn"
                    onClick={() =>
                      navigateProtected(
                        navigate,
                        currentEvent.id ? `/opportunities/${currentEvent.id}` : '/opportunities'
                      )
                    }
                  >
                    <span>Register Now</span>
                    <FiArrowRight size={14} />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* COL 3: Promote Your Business Card */}
        <div className="fl-promote-card" id="promotions">
          <img
            src={promoteWomanBlazer}
            alt="Promote your business on Fortaa"
            className="fl-promote-bg-img"
          />
          <div className="fl-promote-scrim" />

          <div className="fl-promote-content">
            <div className="fl-promote-rocket-icon">
              <FaRocket size={24} />
            </div>

            <h2 className="fl-promote-title">
              Promote Your
              <br />
              Business on Fortaa
            </h2>

            <p className="fl-promote-desc">
              Reach thousands of potential customers and partners. Grow faster with Fortaa.
            </p>

            <button
              type="button"
              className="fl-promote-btn"
              onClick={() => navigateProtected(navigate, '/promotions')}
            >
              <span>Start Promotion</span>
              <FiArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
