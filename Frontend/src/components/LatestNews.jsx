import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import iconNetwork from '../assets/figma/icon_network.png';
import iconRightArrow from '../assets/figma/icon_right_arrow.png';
import newsMeeting from '../assets/figma/news_meeting.png';
import { EDITORIAL_ARTICLES } from '../data/resourcesData';
import { buildInitialsAvatarDataUri, handleAvatarImageError } from '../utils/avatarFallback';
import './LatestNews.css';

export default function LatestNews({ stories = [], events = [], loading = false }) {
  const navigate = useNavigate();
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);

  const newsArticles = EDITORIAL_ARTICLES.slice(0, 3);
  const safeStoryIdx = stories.length > 0 ? activeStoryIdx % stories.length : 0;
  const currentStory = stories[safeStoryIdx] || null;

  const handleOpenRoute = (route) => {
    navigate(route);
  };

  return (
    <section className="figma-three-block-section" id="news">
      <div className="figma-three-block-container">
        {/* ================= COLUMN 1 (~50% width): Latest News & Updates ================= */}
        <div className="figma-col-news">
          <div className="figma-news-header">
            <span className="figma-news-tag">LATEST FROM THE INDUSTRY</span>
            <h2 className="figma-news-title">Latest News &amp; Updates</h2>
            <p className="figma-news-subtitle">
              Insights, trends and updates from the world of direct selling and network marketing.
            </p>
          </div>

          <div className="figma-news-cards-row">
            {newsArticles.map((art) => (
              <div key={art.slug} className="figma-article-card">
                <div className="figma-article-thumb-box">
                  <img src={newsMeeting} alt={art.title} className="figma-article-img" />
                </div>

                <div className="figma-article-body">
                  <span className="figma-article-badge">{art.category}</span>
                  <h4 className="figma-article-title">{art.title}</h4>
                  <span className="figma-article-date">{art.date}</span>
                  <button
                    type="button"
                    onClick={() => handleOpenRoute(`/articles/${art.slug}`)}
                    className="figma-article-read-btn"
                  >
                    <span>Read Article</span>
                    <img src={iconRightArrow} alt="" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ================= COLUMN 2 (~25% width): SUCCESS STORIES ================= */}
        <div className="figma-col-success" id="growth">
          <div className="figma-subcol-header">
            <div className="figma-subcol-tag">
              <img src={iconNetwork} alt="" className="figma-tag-network-icon" />
              <span>SUCCESS STORIES</span>
            </div>
            <h2 className="figma-growth-main-title">Stories of Growth</h2>
            <p className="figma-growth-sub-desc">
              Real experiences, reviews and member journeys from professionals on Fortaa.
            </p>
          </div>

          <div className="figma-growth-card-container">
            {loading && !currentStory ? (
              <div className="figma-growth-testimonial-box" style={{ justifyContent: 'center', minHeight: 110 }}>
                <span style={{ fontSize: 12.5, color: '#64748B', fontWeight: 600 }}>
                  Loading member stories...
                </span>
              </div>
            ) : !currentStory ? (
              <div className="figma-growth-testimonial-box" style={{ justifyContent: 'center', minHeight: 110 }}>
                <p className="figma-growth-quote" style={{ margin: 0 }}>
                  No verified member stories or reviews shared yet.
                </p>
              </div>
            ) : (
              <div className="figma-growth-testimonial-box">
                <div className="figma-growth-avatar-wrap">
                  <img
                    src={currentStory.avatarUrl || buildInitialsAvatarDataUri(currentStory.author)}
                    alt={currentStory.author}
                    referrerPolicy="no-referrer"
                    onError={(e) => handleAvatarImageError(e, currentStory.author)}
                  />
                </div>
                <div className="figma-growth-quote-info">
                  <p className="figma-growth-quote">&ldquo;{currentStory.quote}&rdquo;</p>
                  <h4 className="figma-growth-author-name">{currentStory.author}</h4>
                  <span className="figma-growth-author-role">{currentStory.role}</span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleOpenRoute('/success-stories')}
              className="figma-btn-success-story"
            >
              <span>Read Success Stories</span>
              <img src={iconRightArrow} alt="" />
            </button>

            {stories.length > 1 && (
              <div className="figma-growth-dots">
                {stories.slice(0, 6).map((st, idx) => (
                  <span
                    key={st.id}
                    onClick={() => setActiveStoryIdx(idx)}
                    className={`growth-dot ${safeStoryIdx === idx ? 'active' : ''}`}
                    style={{ cursor: 'pointer' }}
                    title={st.author}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ================= COLUMN 3 (~25% width): UPCOMING EVENTS ================= */}
        <div className="figma-col-events" id="events">
          <div className="figma-subcol-header">
            <div className="figma-events-tag-row">
              <div className="figma-subcol-tag">
                <img src={iconNetwork} alt="" className="figma-tag-network-icon" />
                <span>UPCOMING EVENTS</span>
              </div>
              <button
                type="button"
                onClick={() => handleOpenRoute('/articles')}
                className="figma-growth-view-all"
                style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
              >
                <span>View All Articles</span>
                <img src={iconRightArrow} alt="" />
              </button>
            </div>
            <p className="figma-growth-sub-desc events-desc">
              Be part of industry Events, workshops and Networking meets.
            </p>
          </div>

          <div className="figma-events-cards-container">
            {loading && events.length === 0 ? (
              <div className="figma-growth-event-card" style={{ justifyContent: 'center' }}>
                <span style={{ fontSize: 12.5, color: '#64748B', fontWeight: 600 }}>
                  Loading upcoming events...
                </span>
              </div>
            ) : events.length === 0 ? (
              <div className="figma-growth-event-card" style={{ justifyContent: 'center' }}>
                <span style={{ fontSize: 12.5, color: '#64748B' }}>
                  No upcoming events scheduled right now.
                </span>
              </div>
            ) : (
              events.slice(0, 3).map((ev) => (
                <div key={ev.id} className="figma-growth-event-card">
                  <div className="figma-event-date-badge">
                    <span className="event-date-num">{ev.date}</span>
                    <span className="event-date-month">{ev.month}</span>
                  </div>

                  <div className="figma-event-info-col">
                    <h5 className="figma-event-name">{ev.title}</h5>
                    <span className="figma-event-location">
                      <span className="event-loc-circle" />
                      {ev.type || 'Online'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenRoute('/events')}
                    className="figma-event-action-pill"
                  >
                    <span>View Event</span>
                    <img src={iconRightArrow} alt="" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
