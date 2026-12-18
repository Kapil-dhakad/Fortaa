import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ResourcesLayout from './ResourcesLayout';
import {
  EDITORIAL_ARTICLES,
  SUCCESS_STORIES,
  UPCOMING_EVENTS,
} from '../../data/resourcesData';

const MODE_META = {
  articles: {
    pill: 'Fortaa Editorial & Knowledge Hub',
    title: 'Industry Insights, Trends & Networking Articles',
    subtitle:
      'In-depth educational articles on direct selling compliance, community growth, transparent service positioning, and ethical leadership in India.',
  },
  guides: {
    pill: 'Practical Business Guides',
    title: 'Due Diligence, Compliance & Strategy Playbooks',
    subtitle:
      'Step-by-step checklists and regulatory best practices to help independent professionals evaluate opportunities and scale responsibly.',
  },
  stories: {
    pill: 'Community Spotlights',
    title: 'Stories of Growth & Practical Execution',
    subtitle:
      'How independent leaders, consultants, and community moderators organize their services, mentorship, and transparent communication.',
  },
  events: {
    pill: 'Workshops & Meets',
    title: 'Upcoming Industry Events & Training Sessions',
    subtitle:
      'Explore scheduled summits, regional networking expos, and practical skill workshops across the Fortaa community.',
  },
};

function ArticleReader({ article }) {
  const related = useMemo(
    () => EDITORIAL_ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3),
    [article.slug]
  );

  return (
    <>
      <article className="res-reader-card">
        <div className="res-breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/articles">Articles &amp; Guides</Link>
          <span>/</span>
          <span>{article.category}</span>
        </div>

        <span className="res-badge">{article.category}</span>
        <h1 className="res-article-h1">{article.title}</h1>
        <div className="res-article-byline">
          By <strong>{article.author}</strong> · Published {article.date} · {article.readTime}
        </div>

        {article.keyTakeaways?.length > 0 && (
          <div className="res-takeaways-box">
            <h2>Key Takeaways</h2>
            <ul>
              {article.keyTakeaways.map((point, idx) => (
                <li key={idx}>{point}</li>
              ))}
            </ul>
          </div>
        )}

        {article.sections.map((sec, idx) => (
          <section key={idx} className="res-reader-section">
            <h2>{sec.heading}</h2>
            {sec.paragraphs.map((p, pIdx) => (
              <p key={pIdx}>{p}</p>
            ))}
          </section>
        ))}

        <div className="res-support-banner" style={{ marginTop: 28 }}>
          <div>
            <strong>Have questions about this guide or Fortaa policies?</strong>
            <div style={{ fontSize: 14, color: '#5b5375', marginTop: 4 }}>
              Read our FAQs or reach our team at{' '}
              <a href="mailto:support@fortaa.com">support@fortaa.com</a>.
            </div>
          </div>
          <Link to="/faq" className="res-support-btn">
            Visit FAQs &amp; Help Center
          </Link>
        </div>
      </article>

      <section className="res-related-box" aria-label="Related articles">
        <h2 className="res-related-title">More Articles &amp; Guides</h2>
        <div className="res-articles-grid">
          {related.map((item) => (
            <article key={item.slug} className="res-article-card">
              <div>
                <div className="res-card-top-meta">
                  <span className="res-badge">{item.category}</span>
                  <span className="res-read-time">{item.readTime}</span>
                </div>
                <h3 className="res-card-title">{item.title}</h3>
                <p className="res-card-summary">{item.summary}</p>
              </div>
              <div className="res-card-footer">
                <span>{item.date}</span>
                <Link to={`/articles/${item.slug}`} className="res-read-link">
                  Read Full Article →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

/** Public editorial hub for Fortaa articles, business guides, success stories, and events. */
export default function ArticlesHubPage({ mode = 'articles' }) {
  const { slug } = useParams();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const activeArticle = useMemo(() => {
    if (!slug) return null;
    return EDITORIAL_ARTICLES.find((a) => a.slug === slug) || EDITORIAL_ARTICLES[0];
  }, [slug]);

  const categories = useMemo(
    () => ['All', ...new Set(EDITORIAL_ARTICLES.map((a) => a.category))],
    []
  );

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return EDITORIAL_ARTICLES.filter((art) => {
      if (mode === 'guides' && selectedCategory === 'All') {
        const isGuideCat =
          art.category === 'Business Guides' ||
          art.category === 'Compliance & Policy' ||
          art.category === 'Leadership & Growth';
        if (!isGuideCat && !q) return false;
      }
      if (selectedCategory !== 'All' && art.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q)
      );
    });
  }, [mode, selectedCategory, searchQuery]);

  const meta = MODE_META[mode] || MODE_META.articles;

  useEffect(() => {
    if (activeArticle) {
      document.title = `${activeArticle.title} | Fortaa`;
    } else {
      document.title = `${meta.title} | Fortaa`;
    }
  }, [activeArticle, meta.title]);

  return (
    <ResourcesLayout
      activeTab={activeArticle ? 'articles' : mode}
      pillText={activeArticle ? activeArticle.category : meta.pill}
      title={activeArticle ? activeArticle.title : meta.title}
      subtitle={activeArticle ? activeArticle.summary : meta.subtitle}
    >
      {activeArticle ? (
        <ArticleReader article={activeArticle} />
      ) : mode === 'stories' ? (
        <div className="res-stories-list">
          {SUCCESS_STORIES.map((story) => (
            <article key={story.id} className="res-story-card">
              <div className="res-card-top-meta">
                <span className="res-badge">{story.city}</span>
                <span className="res-read-time">{story.role}</span>
              </div>
              <h2 className="res-card-title">{story.name}</h2>
              <p className="res-story-quote">&ldquo;{story.quote}&rdquo;</p>
              <div className="res-story-grid">
                <div className="res-story-col">
                  <h4>Challenge</h4>
                  <p>{story.challenge}</p>
                </div>
                <div className="res-story-col">
                  <h4>Approach</h4>
                  <p>{story.approach}</p>
                </div>
                <div className="res-story-col">
                  <h4>Key Takeaway</h4>
                  <p>{story.takeaway}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : mode === 'events' ? (
        <div className="res-articles-grid">
          {UPCOMING_EVENTS.map((ev) => (
            <article key={ev.id} className="res-article-card">
              <div>
                <div className="res-card-top-meta">
                  <span className="res-badge">
                    {ev.date} {ev.month}
                  </span>
                  <span className="res-read-time">{ev.timing}</span>
                </div>
                <h2 className="res-card-title">{ev.title}</h2>
                <p className="res-card-summary">{ev.description}</p>
                <ul
                  style={{
                    margin: '0 0 18px',
                    paddingLeft: 18,
                    fontSize: 13.5,
                    color: '#423959',
                    display: 'grid',
                    gap: 6,
                  }}
                >
                  {ev.highlights.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
              <div className="res-card-footer">
                <span>{ev.location}</span>
                <Link to="/signup" className="res-read-link">
                  Join Free →
                </Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <>
          <div className="res-filter-row">
            <div className="res-cat-chips" role="tablist" aria-label="Article Categories">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`res-cat-chip ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="search"
              className="res-search-input"
              placeholder="Search articles & guides..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search articles and guides"
            />
          </div>

          <div className="res-articles-grid">
            {filteredArticles.map((art) => (
              <article key={art.slug} className="res-article-card">
                <div>
                  <div className="res-card-top-meta">
                    <span className="res-badge">{art.category}</span>
                    <span className="res-read-time">{art.readTime}</span>
                  </div>
                  <h2 className="res-card-title">{art.title}</h2>
                  <p className="res-card-summary">{art.summary}</p>
                </div>
                <div className="res-card-footer">
                  <span>{art.date}</span>
                  <Link to={`/articles/${art.slug}`} className="res-read-link">
                    Read Article →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </ResourcesLayout>
  );
}
