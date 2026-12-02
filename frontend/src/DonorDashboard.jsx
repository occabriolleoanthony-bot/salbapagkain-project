
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import DonorPickups from './DonorPickups.jsx'

const emptyForm = {
  item: '',
  quantity: '',
  best_before: '',
  description: '',
}

function formatDate(value) {
  return new Date(String(value).replace(' ', 'T')).toLocaleString()
}

function formatDateInput(value) {
  return String(value).replace(' ', 'T').slice(0, 16)
}

export default function DonorDashboard({ user, onLogout }) {
  const [posts, setPosts] = useState([])
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    total_pages: 1,
  })

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [showForm, setShowForm] = useState(false)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const isVerified = Number(user.is_verified) === 1

  // Get this donor's food posts from PHP.
  const loadPosts = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const result = await api.get(
        `food_posts.php?search=${encodeURIComponent(search)}&page=${page}`
      )

      setPosts(result.data || [])
      setPagination(result.pagination || {
        page: 1,
        total: 0,
        total_pages: 1,
      })
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [search, page])

  useEffect(() => {
    loadPosts()
  }, [loadPosts])

  // Prepare a blank form for a new food post.
  function openCreateForm() {
    setEditingId(null)
    setForm(emptyForm)
    setShowForm(true)
    setError('')
    setNotice('')
  }

  // Load an existing post into the form.
  function openEditForm(post) {
    setEditingId(post.id)

    setForm({
      item: post.item,
      quantity: String(post.quantity),
      best_before: formatDateInput(post.best_before),
      description: post.description || '',
    })

    setShowForm(true)
    setError('')
    setNotice('')
  }

  // Save a new post or update an existing one.
  async function handleSubmit(e) {
    e.preventDefault()

    if (!isVerified) {
      setError('Your donor account must be verified first.')
      return
    }

    setSaving(true)
    setError('')
    setNotice('')

    const payload = {
      item: form.item.trim(),
      quantity: Number(form.quantity),
      best_before: `${form.best_before.replace('T', ' ')}:00`,
      description: form.description.trim(),
    }

    try {
      if (editingId !== null) {
        await api.put(`food_posts.php?id=${editingId}`, payload)
        setNotice('Food post updated successfully.')
      } else {
        await api.post('food_posts.php', payload)
        setNotice('Food post created successfully.')
        setPage(1)
      }

      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)

      await loadPosts()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  // Remove a post. The PHP API uses soft deletion.
  async function handleRemove(id) {
    const confirmed = window.confirm(
      'Are you sure you want to remove this food post?'
    )

    if (!confirmed) return

    setError('')
    setNotice('')

    try {
      await api.del(`food_posts.php?id=${id}`)
      setNotice('Food post removed.')
      await loadPosts()
    } catch (e) {
      setError(e.message)
    }
  }

  const availableCount = posts.filter(
    post => post.status === 'available'
  ).length

  const claimedCount = posts.filter(
    post => post.status === 'claimed'
  ).length

  return (
    <main className="donor-page">

      {/* Dashboard header */}
      <header className="dashboard-header">
        <a className="brand" href="/">
          <span className="brand-icon">♥</span>
          SalbaPagkain
        </a>

        <div className="dashboard-user">
          <span>{user.name}</span>
          <button className="logout-button" onClick={onLogout}>
            Log out
          </button>
        </div>
      </header>

      <section className="donor-main">

        {/* Welcome section */}
        <div className="donor-heading">
          <div>
            <span className="eyebrow">FOOD DONOR WORKSPACE</span>
            <h1>Your surplus food</h1>
            <p>Share your unsold food and help feed your community.</p>
          </div>

          <button
            className="login-button create-post-button"
            onClick={openCreateForm}
            disabled={!isVerified}
          >
            + Create food post
          </button>
        </div>

        {!isVerified && (
          <div className="verification-notice">
            Your account is awaiting verification. You can view your
            posts, but you cannot create new ones yet.
          </div>
        )}

        {error && <p className="error-message">{error}</p>}
        {notice && <p className="success-message">{notice}</p>}

        {/* Summary cards */}
        <section className="donor-stats">
          <div className="stat-card">
            <span>Total posts</span>
            <strong>{pagination.total}</strong>
          </div>

          <div className="stat-card">
            <span>Available on this page</span>
            <strong>{availableCount}</strong>
          </div>

          <div className="stat-card">
            <span>Claimed on this page</span>
            <strong>{claimedCount}</strong>
          </div>
        </section>

        {/* Search */}
        <section className="posts-section">
          <div className="posts-toolbar">
            <div>
              <h2>Your food posts</h2>
              <p>Manage the surplus food you have shared.</p>
            </div>

            <input
              type="search"
              placeholder="Search food..."
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>

          {loading ? (
            <p className="muted">Loading food posts...</p>
          ) : posts.length === 0 ? (
            <div className="empty-posts">
              <h3>No food posts found</h3>
              <p>Create your first food post to get started.</p>
            </div>
          ) : (
            <div className="posts-grid">
              {posts.map(post => (
                <article className="food-card" key={post.id}>
                  <div className="food-card-top">
                    <span className={`status-tag status-${post.status}`}>
                      {post.status}
                    </span>
                    <span className="food-id">#{post.id}</span>
                  </div>

                  <h3>{post.item}</h3>

                  <p className="food-description">
                    {post.description || 'No description provided.'}
                  </p>

                  <div className="food-details">
                    <p><strong>Quantity:</strong> {post.quantity}</p>
                    <p><strong>Best before:</strong> {formatDate(post.best_before)}</p>
                  </div>

                  <div className="food-actions">
                    {post.status === 'available' && (
                      <button
                        className="ghost-button"
                        onClick={() => openEditForm(post)}
                      >
                        Edit
                      </button>
                    )}

                    {post.status !== 'claimed' &&
                      post.status !== 'removed' && (
                        <button
                          className="remove-button"
                          onClick={() => handleRemove(post.id)}
                        >
                          Remove
                        </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Pagination */}
          {!loading && pagination.total_pages > 1 && (
            <div className="pagination">
              <button
                disabled={page <= 1}
                onClick={() => setPage(current => current - 1)}
              >
                Previous
              </button>

              <span>
                Page {page} of {pagination.total_pages}
              </span>

              <button
                disabled={page >= pagination.total_pages}
                onClick={() => setPage(current => current + 1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
         <DonorPickups />
      </section>

      {/* Create and edit form */}
      {showForm && (
        <div className="modal-overlay">
          <section className="food-modal">
            <div className="modal-heading">
              <h2>{editingId ? 'Edit food post' : 'Create food post'}</h2>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowForm(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label htmlFor="item">Food name</label>
              <input
                id="item"
                value={form.item}
                onChange={e => setForm({ ...form, item: e.target.value })}
                placeholder="e.g. Fresh bread"
                maxLength={160}
                required
              />

              <label htmlFor="quantity">Quantity</label>
              <input
                id="quantity"
                type="number"
                min="1"
                step="1"
                value={form.quantity}
                onChange={e => setForm({ ...form, quantity: e.target.value })}
                placeholder="e.g. 20"
                required
              />

              <label htmlFor="best-before">Best-before date and time</label>
              <input
                id="best-before"
                type="datetime-local"
                value={form.best_before}
                onChange={e => setForm({
                  ...form,
                  best_before: e.target.value,
                })}
                required
              />

              <label htmlFor="description">Description</label>
              <textarea
                id="description"
                rows="4"
                maxLength={2000}
                value={form.description}
                onChange={e => setForm({
                  ...form,
                  description: e.target.value,
                })}
                placeholder="Describe the food and its condition..."
              />

              <div className="modal-actions">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="login-button"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save food post'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}
