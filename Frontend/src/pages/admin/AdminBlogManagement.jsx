import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FiBookOpen,
  FiCheckCircle,
  FiClock,
  FiEdit2,
  FiFileText,
  FiPlus,
  FiSearch,
  FiStar,
  FiTrash2,
  FiUpload,
  FiX,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import AdminShell from '../../components/admin/AdminShell';
import {
  createAdminBlog,
  deleteAdminBlog,
  fetchAdminBlogs,
  updateAdminBlog,
} from '../../services/admin.service';
import { uploadSingleImage } from '../../services/upload.service';
import './AdminLeaderManagement.css';
import './AdminBlogManagement.css';

const BLOG_CATEGORIES = [
  'Business Growth',
  'Direct Selling',
  'Leadership',
  'Networking Tips',
  'Compliance & Trust',
  'Success Playbooks',
  'Platform Updates',
];

const EMPTY_BLOG_FORM = {
  title: '',
  category: 'Business Growth',
  authorName: 'Fortaa Editorial',
  readTime: '4 min read',
  coverImage: '',
  summary: '',
  content: '',
  status: 'published',
  isFeatured: false,
};

export default function AdminBlogManagement() {
  const [blogs, setBlogs] = useState([]);
  const [stats, setStats] = useState({ total: 0, published: 0, draft: 0, featured: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalMode, setModalMode] = useState(null); // null | 'create' | blog object
  const [form, setForm] = useState(EMPTY_BLOG_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverInputRef = useRef(null);

  const loadBlogs = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminBlogs();
    if (res?.success) {
      setBlogs(res.blogs || []);
      setStats(res.stats || { total: 0, published: 0, draft: 0, featured: 0 });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAdminBlogs().then((res) => {
      if (!active) return;
      if (res?.success) {
        setBlogs(res.blogs || []);
        setStats(res.stats || { total: 0, published: 0, draft: 0, featured: 0 });
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredBlogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return blogs.filter((b) => {
      if (statusFilter === 'published' && b.status !== 'published') return false;
      if (statusFilter === 'draft' && b.status === 'published') return false;
      if (q) {
        return (
          (b.title || '').toLowerCase().includes(q) ||
          (b.category || '').toLowerCase().includes(q) ||
          (b.summary || '').toLowerCase().includes(q) ||
          (b.author_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [blogs, searchQuery, statusFilter]);

  const openCreateModal = () => {
    setModalMode('create');
    setForm(EMPTY_BLOG_FORM);
  };

  const openEditModal = (blog) => {
    setModalMode(blog);
    setForm({
      title: blog.title || '',
      category: blog.category || 'Business Growth',
      authorName: blog.author_name || 'Fortaa Editorial',
      readTime: blog.read_time || '4 min read',
      coverImage: blog.cover_image || '',
      summary: blog.summary || '',
      content: blog.content || '',
      status: blog.status === 'draft' ? 'draft' : 'published',
      isFeatured: Boolean(blog.is_featured),
    });
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const url = await uploadSingleImage(file, 'blogs', { throwOnError: true });
      if (url) {
        setForm((prev) => ({ ...prev, coverImage: url }));
        toast.success('Cover image uploaded!');
      }
    } catch (err) {
      toast.error(err.message || 'Cover image upload failed');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleSaveBlog = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      toast.error('Please enter blog title and full content');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        authorName: form.authorName.trim() || 'Fortaa Editorial',
        readTime: form.readTime.trim() || '4 min read',
        coverImage: form.coverImage.trim() || null,
        summary: form.summary.trim(),
        content: form.content.trim(),
        status: form.status,
        isFeatured: form.isFeatured,
      };
      const res =
        modalMode === 'create'
          ? await createAdminBlog(payload)
          : await updateAdminBlog(modalMode.id, payload);
      if (!res?.success) {
        throw new Error(res?.message || 'Failed to save blog');
      }
      toast.success(modalMode === 'create' ? 'Blog published!' : 'Blog updated!');
      setModalMode(null);
      await loadBlogs();
    } catch (err) {
      toast.error(err.message || 'Could not save blog');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFeatured = async (blog) => {
    try {
      const res = await updateAdminBlog(blog.id, { isFeatured: !blog.is_featured });
      if (res?.success) {
        toast.success(!blog.is_featured ? 'Marked as Featured on Landing Page' : 'Removed from Featured');
        loadBlogs();
      }
    } catch {
      toast.error('Failed to update blog');
    }
  };

  const handleDelete = async (blog) => {
    if (!window.confirm(`Delete blog "${blog.title}"?`)) return;
    try {
      const res = await deleteAdminBlog(blog.id);
      if (res?.success) {
        toast.success('Blog deleted');
        loadBlogs();
      }
    } catch {
      toast.error('Could not delete blog');
    }
  };

  return (
    <AdminShell
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search blogs by title, category, author..."
    >
      <div className="alm-wrap">
        <div className="alm-header-row">
          <div className="alm-header-left">
            <div className="alm-header-icon">
              <FiBookOpen size={20} />
            </div>
            <div>
              <h1 className="alm-title">Blog Management</h1>
              <p className="alm-subtitle">
                Publish &amp; manage Fortaa blogs displayed directly on the public Landing Page.
              </p>
            </div>
          </div>
          <div className="alm-header-actions">
            <button type="button" className="alm-btn-primary" onClick={openCreateModal}>
              <FiPlus size={15} />
              <span>Write New Blog</span>
            </button>
          </div>
        </div>

        <div className="alm-stats-row">
          <div className="alm-stat-card" style={{ background: 'linear-gradient(135deg, #F5F3FF 0%, #EDE9FE 100%)' }}>
            <div className="alm-stat-icon-circle" style={{ background: '#6D28D9' }}>
              <FiBookOpen size={20} />
            </div>
            <div className="alm-stat-meta">
              <span className="alm-stat-label">Total Blogs</span>
              <div className="alm-stat-val-row">
                <strong className="alm-stat-val">{stats.total || 0}</strong>
              </div>
            </div>
            <FiBookOpen className="alm-stat-watermark" />
          </div>

          <div className="alm-stat-card" style={{ background: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)' }}>
            <div className="alm-stat-icon-circle" style={{ background: '#059669' }}>
              <FiCheckCircle size={20} />
            </div>
            <div className="alm-stat-meta">
              <span className="alm-stat-label">Published Live</span>
              <div className="alm-stat-val-row">
                <strong className="alm-stat-val">{stats.published || 0}</strong>
                <span className="alm-stat-sub">Live on Home</span>
              </div>
            </div>
            <FiCheckCircle className="alm-stat-watermark" />
          </div>

          <div className="alm-stat-card" style={{ background: 'linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)' }}>
            <div className="alm-stat-icon-circle" style={{ background: '#D97706' }}>
              <FiFileText size={20} />
            </div>
            <div className="alm-stat-meta">
              <span className="alm-stat-label">Drafts</span>
              <div className="alm-stat-val-row">
                <strong className="alm-stat-val">{stats.draft || 0}</strong>
              </div>
            </div>
            <FiFileText className="alm-stat-watermark" />
          </div>

          <div className="alm-stat-card" style={{ background: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)' }}>
            <div className="alm-stat-icon-circle" style={{ background: '#2563EB' }}>
              <FiStar size={20} />
            </div>
            <div className="alm-stat-meta">
              <span className="alm-stat-label">Featured</span>
              <div className="alm-stat-val-row">
                <strong className="alm-stat-val">{stats.featured || 0}</strong>
              </div>
            </div>
            <FiStar className="alm-stat-watermark" />
          </div>
        </div>

        <div className="alm-filter-card">
          <div className="adm-blog-toolbar-row">
            <div className="alm-pills-row">
              {[
                { id: 'all', label: `All (${blogs.length})` },
                { id: 'published', label: `Published (${stats.published || 0})` },
                { id: 'draft', label: `Drafts (${stats.draft || 0})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`alm-level-pill ${statusFilter === t.id ? 'active' : ''}`}
                  onClick={() => setStatusFilter(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="alm-search-box" style={{ minWidth: 240 }}>
              <FiSearch size={14} color="#64748B" />
              <input
                type="text"
                placeholder="Filter blogs by title or category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="alm-table-card" style={{ padding: 48, textAlign: 'center', color: '#64748B', fontWeight: 600 }}>
            Loading blogs...
          </div>
        ) : filteredBlogs.length === 0 ? (
          <div className="adm-blog-empty-card">
            <div className="adm-blog-empty-icon">
              <FiBookOpen size={28} color="#6326AE" />
            </div>
            <h3 className="adm-blog-empty-title">No blogs published yet</h3>
            <p className="adm-blog-empty-sub">
              Click &ldquo;Write New Blog&rdquo; to publish articles directly onto the Fortaa landing page.
            </p>
            <button type="button" className="alm-btn-primary" onClick={openCreateModal}>
              <FiPlus size={15} /> Create First Blog
            </button>
          </div>
        ) : (
          <div className="adm-blog-grid">
            {filteredBlogs.map((blog) => (
              <article key={blog.id} className="adm-blog-card">
                <div className="adm-blog-cover">
                  {blog.cover_image ? (
                    <img src={blog.cover_image} alt={blog.title} />
                  ) : (
                    <div className="adm-blog-cover-fallback">
                      <FiBookOpen size={34} />
                    </div>
                  )}
                  <div className="adm-blog-badges">
                    <span className="adm-blog-cat-pill">{blog.category}</span>
                    <span className={`adm-blog-status-pill ${blog.status === 'published' ? 'published' : 'draft'}`}>
                      {blog.status === 'published' ? 'Live' : 'Draft'}
                    </span>
                  </div>
                </div>

                <div className="adm-blog-body">
                  <h3 className="adm-blog-title">{blog.title}</h3>
                  <p className="adm-blog-summary">{blog.summary || blog.content}</p>
                  <div className="adm-blog-meta-row">
                    <span>By {blog.author_name || 'Fortaa Admin'}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <FiClock size={12} /> {blog.read_time || '4 min read'}
                    </span>
                  </div>
                </div>

                <div className="adm-blog-actions">
                  <button
                    type="button"
                    className={`adm-blog-btn featured ${blog.is_featured ? 'is-on' : ''}`}
                    onClick={() => handleToggleFeatured(blog)}
                    title="Highlight on Landing Page"
                  >
                    <FiStar size={12} /> {blog.is_featured ? 'Featured' : 'Feature'}
                  </button>
                  <button type="button" className="adm-blog-btn" onClick={() => openEditModal(blog)}>
                    <FiEdit2 size={12} /> Edit
                  </button>
                  <button
                    type="button"
                    className="adm-blog-btn danger"
                    onClick={() => handleDelete(blog)}
                    style={{ marginLeft: 'auto' }}
                  >
                    <FiTrash2 size={12} /> Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {modalMode && (
        <div className="adm-blog-modal-backdrop" onClick={() => setModalMode(null)}>
          <form className="adm-blog-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveBlog}>
            <div className="adm-blog-modal-head">
              <h2>{modalMode === 'create' ? 'Write New Blog' : 'Edit Blog Post'}</h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#475569' }}
              >
                <FiX size={20} />
              </button>
            </div>

            <div className="adm-blog-modal-body">
              <div className="adm-blog-field">
                <label>Blog Title *</label>
                <input
                  type="text"
                  placeholder="e.g. How to Build a High-Trust Direct Selling Team in 2027"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>

              <div className="adm-blog-grid-2">
                <div className="adm-blog-field">
                  <label>Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {BLOG_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="adm-blog-field">
                  <label>Publish Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="published">Published (Visible on Landing Page)</option>
                    <option value="draft">Draft (Hidden)</option>
                  </select>
                </div>
              </div>

              <div className="adm-blog-grid-2">
                <div className="adm-blog-field">
                  <label>Author Name</label>
                  <input
                    type="text"
                    value={form.authorName}
                    onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                  />
                </div>
                <div className="adm-blog-field">
                  <label>Read Time</label>
                  <input
                    type="text"
                    placeholder="e.g. 5 min read"
                    value={form.readTime}
                    onChange={(e) => setForm({ ...form, readTime: e.target.value })}
                  />
                </div>
              </div>

              <div className="adm-blog-field">
                <label>Cover Image (Upload or Paste URL)</label>
                <div className="adm-blog-upload-row">
                  <input
                    type="text"
                    style={{ flex: 1 }}
                    placeholder="https://... (optional)"
                    value={form.coverImage}
                    onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
                  />
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleCoverUpload}
                  />
                  <button
                    type="button"
                    className="adm-blog-btn"
                    onClick={() => coverInputRef.current?.click()}
                    disabled={uploadingCover}
                  >
                    <FiUpload size={13} />
                    <span>{uploadingCover ? 'Uploading...' : 'Upload Photo'}</span>
                  </button>
                </div>
                {form.coverImage && (
                  <img src={form.coverImage} alt="Blog cover preview" className="adm-blog-cover-preview" />
                )}
              </div>

              <div className="adm-blog-field">
                <label>Short Summary (Shown on Landing Card)</label>
                <textarea
                  rows={2}
                  placeholder="2-3 crisp lines summarizing the blog..."
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                />
              </div>

              <div className="adm-blog-field">
                <label>Full Blog Content *</label>
                <textarea
                  rows={6}
                  placeholder="Write the complete article here..."
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  required
                />
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                />
                <span>Feature this blog at the top of Landing Page</span>
              </label>
            </div>

            <div className="adm-blog-modal-foot">
              <button type="button" className="adm-blog-btn" onClick={() => setModalMode(null)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="alm-btn-primary" disabled={saving}>
                {saving ? 'Saving...' : modalMode === 'create' ? 'Publish Blog' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
