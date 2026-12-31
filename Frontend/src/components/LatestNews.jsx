import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiArrowRight, FiChevronLeft, FiChevronRight, FiClock, FiGlobe, FiAward } from 'react-icons/fi';
import { FaTrophy, FaRocket } from 'react-icons/fa';
import promoteWomanBlazer from '../assets/landing/promote_woman_blazer.jpg';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import { navigateProtected } from '../utils/auth';
import './LatestNews.css';

export default function LatestNews({
  stories = [],
  events = [],
  loading = false,
  onOpenDirectory,
}) {
  const navigate = useNavigate();
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);
  const [activeEventIdx, setActiveEventIdx] = useState(0);
  const [storyPaused, setStoryPaused] = useState(false);
  const [eventPaused, setEventPaused] = useState(false);

  const safeStoryIdx = stories.length > 0 ? activeStoryIdx % stories.length : 0;
  const currentStory = stories[safeStoryIdx] || null;

  const safeEventIdx = events.length > 0 ? activeEventIdx % events.length : 0;
  const currentEvent = events[safeEventIdx] || null;

  // Automatic carousel slide for Leader Achievements
  useEffect(() => {
    if (storyPaused || stories.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveStoryIdx((prev) => (prev + 1) % stories.length);
    }, 4200);
    return () => clearInterval(timer);
  }, [storyPaused, stories.length]);

  // Automatic carousel slide for Upcoming Events
  useEffect(() => {
    if (eventPaused || events.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveEventIdx((prev) => (prev + 1) % events.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [eventPaused, events.length]);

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
        {/* COL 1: Success Stories -> Leader Achievements */}
        <div className="fl-triple-col" id="stories">
          <div className="fl-triple-head">
            <div>
              <h2 className="fl-triple-title">Leader Achievements</h2>
              <p className="fl-triple-sub">Milestones, ranks &amp; real leadership growth.</p>
            </div>
            <button
              type="button"
              className="fl-triple-link"
              onClick={() => (onOpenDirectory ? onOpenDirectory('stories') : navigate('/success-stories'))}
            >
              <span>View All Stories</span>
              <FiArrowRight size={13} />
            </button>
          </div>

          <div
            className="fl-story-card"
            onMouseEnter={() => setStoryPaused(true)}
            onMouseLeave={() => setStoryPaused(false)}
          >
            {loading && !currentStory ? (
              <div className="fl-story-loading">Loading leader achievements...</div>
            ) : !currentStory ? (
              <div className="fl-story-loading">
                Leader achievements and milestones will appear here as members grow.
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="fl-story-arrow left"
                  onClick={handlePrevStory}
                  aria-label="Previous achievement"
                >
                  <FiChevronLeft size={16} />
                </button>

                <div
                  key={currentStory.id || safeStoryIdx}
                  className="fl-story-body fl-story-animate"
                  onClick={() =>
                    onOpenDirectory
                      ? onOpenDirectory('stories')
                      : navigateProtected(navigate, `/leaders/${currentStory.leaderId}`)
                  }
                  style={{ cursor: 'pointer' }}
                >
                  <div className="fl-story-avatar-ring">
                    <div className="fl-story-avatar-box">
                      <img
                        src={currentStory.avatarUrl || buildInitialsAvatarDataUri(currentStory.author)}
                        alt={currentStory.author}
                        referrerPolicy="no-referrer"
                        onError={(e) => handleAvatarImageError(e, currentStory.author)}
                      />
                    </div>
                  </div>
                  <div className="fl-story-content">
                    <span className="fl-story-milestone-pill">
                      <FaTrophy size={11} />
                      <span>{currentStory.highlightMetric || 'Verified Leader Achievement'}</span>
                    </span>
                    <div className="fl-story-author-line">
                      <strong>{currentStory.author}</strong>
                      <span>
                        {currentStory.role || 'Fortaa Leader'}
                        {currentStory.companyBrand ? ` · ${currentStory.companyBrand}` : ''}
                      </span>
                    </div>
                    <p className="fl-story-quote">
                      {currentStory.achievement || currentStory.quote}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="fl-story-arrow right"
                  onClick={handleNextStory}
                  aria-label="Next achievement"
                >
                  <FiChevronRight size={16} />
                </button>
              </>
            )}

            {stories.length > 1 && (
              <div className="fl-story-dots">
                {stories.slice(0, 6).map((st, idx) => (
                  <button
                    key={st.id || idx}
                    type="button"
                    aria-label={`Achievement ${idx + 1}`}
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
              onClick={() => (onOpenDirectory ? onOpenDirectory('events') : navigate('/events'))}
            >
              <span>View All Events</span>
              <FiArrowRight size={13} />
            </button>
          </div>

          <div
            className="fl-event-card"
            onMouseEnter={() => setEventPaused(true)}
            onMouseLeave={() => setEventPaused(false)}
          >
            {loading && !currentEvent ? (
              <div className="fl-story-loading">Loading upcoming events...</div>
            ) : !currentEvent ? (
              <div className="fl-event-empty">
                <span>No upcoming events scheduled right now.</span>
                <button
                  type="button"
                  className="fl-event-register-btn"
                  onClick={() =>
                    onOpenDirectory
                      ? onOpenDirectory('opportunities')
                      : navigateProtected(navigate, '/opportunities')
                  }
                >
                  <span>Explore Opportunities</span>
                  <FiArrowRight size={14} />
                </button>
              </div>
            ) : (
              <>
                <div key={currentEvent.id || safeEventIdx} className="fl-event-main fl-story-animate">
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
                    <span className="fl-event-live-pill">
                      <FiAward size={12} /> Open Registration
                    </span>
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
