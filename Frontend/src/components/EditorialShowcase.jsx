import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiBookOpen, FiClock, FiStar, FiUser, FiX } from 'react-icons/fi';
import { EDITORIAL_ARTICLES } from '../data/resourcesData';
import './EditorialShowcase.css';

function formatBlogDate(dateStr) {
  if (!dateStr) return 'Latest';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Public Blogs & Knowledge Hub on the Landing Page.
 * Displays Admin-published blogs first (from Postgres `blogs`),
 * alongside Fortaa business insights & editorial guides.
 */
export default function EditorialShowcase({ blogs = [], loading = false }) {
  const [activeBlog, setActiveBlog] = useState(null);

  const cards = useMemo(() => {
    const adminBlogs = Array.isArray(blogs)
      ? blogs.map((b) => ({
          id: `blog-${b.id}`,
          isAdminBlog: true,
          slug: b.slug,
          title: b.title,
          category: b.category || 'Blog',
          summary: b.summary || String(b.content || '').slice(0, 150),
          content: b.content || '',
          coverImage: b.cover_image || null,
          authorName: b.author_name || 'Fortaa Editorial',
          readTime: b.read_time || '4 min read',
          dateLabel: formatBlogDate(b.created_at),
          isFeatured: Boolean(b.is_featured),
        }))
      : [];

    const fallbackGuides = EDITORIAL_ARTICLES.slice(0, Math.max(0, 6 - adminBlogs.length)).map((a) => ({
      id: `ed-${a.slug}`,
      isAdminBlog: false,
      slug: a.slug,
      title: a.title,
      category: a.category,
      summary: a.summary,
      content: '',
      coverImage: null,
      authorName: a.author || 'Fortaa Editorial',
      readTime: a.readTime,
      dateLabel: a.date,
      isFeatured: false,
    }));

    return [...adminBlogs, ...fallbackGuides].slice(0, 6);
  }, [blogs]);

  const adminBlogsCount = Array.isArray(blogs) ? blogs.length : 0;

  return (
    <section className="fl-editorial-section" id="blogs" aria-label="Fortaa Blogs and Business Insights">
      <div id="articles" />
      <div className="fl-editorial-container">
        <div className="fl-editorial-head">
          <div>
            <span className="fl-editorial-kicker">
              <FiBookOpen size={13} />
              <span>{adminBlogsCount > 0 ? 'Fortaa Official Blogs' : 'Fortaa Blogs & Insights'}</span>
            </span>
            <h2 className="fl-editorial-title">Latest Blogs &amp; Business Insights</h2>
            <p className="fl-editorial-sub">
              Read expert articles, direct-selling strategies, leader playbooks, and official Fortaa updates.
            </p>
          </div>
          <div className="fl-editorial-head-actions">
            <Link to="/guides" className="fl-editorial-outline-btn">
              Business Guides
            </Link>
            <Link to="/articles" className="fl-editorial-primary-btn">
              <span>View All Blogs &amp; Articles</span>
              <FiArrowRight size={14} />
            </Link>
          </div>
        </div>

        {loading && cards.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 32, color: '#645B8C', fontWeight: 600 }}>
            Loading latest blogs...
          </div>
        ) : (
          <div className="fl-editorial-grid">
            {cards.map((item) => (
              <article
                key={item.id}
                className={`fl-editorial-card ${item.isAdminBlog ? 'is-admin-blog' : ''}`}
                onClick={item.isAdminBlog ? () => setActiveBlog(item) : undefined}
                style={item.isAdminBlog ? { cursor: 'pointer' } : undefined}
              >
                {item.isAdminBlog && (
                  <div className="fl-blog-cover-box">
                    {item.coverImage ? (
                      <img src={item.coverImage} alt={item.title} />
                    ) : (
                      <div className="fl-blog-cover-gradient">
                        <FiBookOpen size={26} color="#FFFFFF" />
                      </div>
                    )}
                    {item.isFeatured && (
                      <span className="fl-blog-featured-pill">
                        <FiStar size={11} /> Featured
                      </span>
                    )}
                  </div>
                )}

                <div className="fl-editorial-card-inner">
                  <div className="fl-editorial-card-top">
                    <span className="fl-editorial-badge">{item.category}</span>
                    <span className="fl-editorial-readtime">
                      <FiClock size={12} />
                      <span>{item.readTime}</span>
                    </span>
                  </div>

                  <h3 className="fl-editorial-card-title">
                    {item.isAdminBlog ? (
                      <button
                        type="button"
                        className="fl-blog-title-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveBlog(item);
                        }}
                      >
                        {item.title}
                      </button>
                    ) : (
                      <Link to={`/articles/${item.slug}`}>{item.title}</Link>
                    )}
                  </h3>

                  <p className="fl-editorial-card-summary">{item.summary}</p>

                  <div className="fl-editorial-card-foot">
                    <span className="fl-editorial-date">
                      {item.isAdminBlog ? `${item.authorName} · ${item.dateLabel}` : item.dateLabel}
                    </span>
                    {item.isAdminBlog ? (
                      <button
                        type="button"
                        className="fl-editorial-read-link fl-blog-read-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveBlog(item);
                        }}
                      >
                        <span>Read Blog</span>
                        <FiArrowRight size={13} />
                      </button>
                    ) : (
                      <Link to={`/articles/${item.slug}`} className="fl-editorial-read-link">
                        <span>Read Article</span>
                        <FiArrowRight size={13} />
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Public Blog Reader Modal for Admin Blogs */}
      {activeBlog && (
        <div className="fl-blog-reader-backdrop" onClick={() => setActiveBlog(null)}>
          <div className="fl-blog-reader-modal" onClick={(e) => e.stopPropagation()}>
            <div className="fl-blog-reader-head">
              <span className="fl-editorial-badge">{activeBlog.category}</span>
              <button
                type="button"
                className="fl-blog-reader-close"
                onClick={() => setActiveBlog(null)}
                aria-label="Close blog"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="fl-blog-reader-body">
              {activeBlog.coverImage && (
                <img
                  src={activeBlog.coverImage}
                  alt={activeBlog.title}
                  className="fl-blog-reader-cover"
                />
              )}
              <h2 className="fl-blog-reader-title">{activeBlog.title}</h2>
              <div className="fl-blog-reader-meta">
                <span>
                  <FiUser size={13} /> {activeBlog.authorName}
                </span>
                <span>·</span>
                <span>{activeBlog.dateLabel}</span>
                <span>·</span>
                <span>
                  <FiClock size={13} /> {activeBlog.readTime}
                </span>
              </div>
              {activeBlog.summary && (
                <p className="fl-blog-reader-summary">{activeBlog.summary}</p>
              )}
              <div className="fl-blog-reader-content">
                {String(activeBlog.content || '')
                  .split(/\n+/)
                  .filter(Boolean)
                  .map((para, pIdx) => (
                    <p key={pIdx}>{para}</p>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
