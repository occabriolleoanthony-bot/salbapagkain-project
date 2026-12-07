import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import DonorPickups from './DonorPickups.jsx'
import DashboardHeader from './DashboardHeader.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import useConfirmation from './useConfirmation.js'
import useDashboardNavigation from './useDashboardNavigation.js'
import Toast from './Toast.jsx'
import useToast from './useToast.js'

const emptyForm = {
  item: '',
  quantity: '',
  best_before: '',
  description: '',
}

const donorNav = [
  { label: 'Dashboard', href: '#donor-dashboard', icon: 'home' },
  { label: 'Food Posts', href: '#food-posts', icon: 'package' },
  { label: 'Pickups', href: '#pickups', icon: 'truck' },
]

function formatDate(value) {
  if (!value) return 'Not scheduled'

  const date = new Date(String(value).replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function formatDateInput(value) {
  return String(value).replace(' ', 'T').slice(0, 16)
}

function foodEmoji(item = '') {
  const name = item.toLowerCase()
  if (/banana/.test(name)) return '🍌'
  if (/bread|pandesal|bun|pastr|cake/.test(name)) return '🥖'
  if (/rice|meal|viand/.test(name)) return '🍚'
  if (/water|drink|juice/.test(name)) return '🥤'
  if (/vegetable|gulay|fruit/.test(name)) return '🥬'
  return '🍱'
}

function StatusBadge({ status }) {
  return <span className={`suite-status suite-status-${status}`}>{status}</span>
}

export default function DonorDashboard({ user, onLogout }) {
  const { activeHref, navigateTo } = useDashboardNavigation(donorNav, '#donor-dashboard')
  const { confirmation, confirm, cancel, accept } = useConfirmation()
  const { toast, showToast, dismissToast } = useToast()
  const [posts, setPosts] = useState([])
  const [dashboardPosts, setDashboardPosts] = useState([])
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

  const isVerified = Number(user.is_verified) === 1

  function handleNavigate(href) {
    if (href !== '#food-posts') {
      setSearch('')
      setPage(1)
    }
    navigateTo(href)
  }

  // Load this donor's food posts from the PHP API.
  const loadPosts = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const result = await api.get(
        `food_posts.php?search=${encodeURIComponent(search)}&page=${page}`
      )

      const loadedPosts = result.data || []
      const loadedPagination = result.pagination || {
        page: 1,
        total: 0,
        total_pages: 1,
      }

      setPosts(loadedPosts)
      setPagination(loadedPagination)

      // Dashboard statistics must cover every page, not only the first 20 records.
      // The full paginated list is fetched only for the Dashboard overview.
      if (activeHref === '#donor-dashboard') {
        const remainingPages = Array.from(
          { length: Math.max(0, loadedPagination.total_pages - 1) },
          (_, index) => index + 2
        )

        const remainingResults = await Promise.all(
          remainingPages.map(dashboardPage =>
            api.get(
              `food_posts.php?search=${encodeURIComponent(search)}&page=${dashboardPage}`
            )
          )
        )

        const allDonorPosts = [
          ...loadedPosts,
          ...remainingResults.flatMap(pageResult => pageResult.data || []),
        ]

        setDashboardPosts(allDonorPosts)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [search, page, activeHref])

  useEffect(() => {
    loadPosts()
  }, [loadPosts])

  function openCreateForm() {
    setEditingId(null)
    setForm(emptyForm)
    setShowForm(true)
    setError('')
  }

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
  }

  // Save a new food post or update the selected post.
  async function handleSubmit(e) {
    e.preventDefault()

    if (!isVerified) {
      showToast('Your donor account must be verified first.', 'error')
      return
    }

    setSaving(true)
    setError('')

    const payload = {
      item: form.item.trim(),
      quantity: Number(form.quantity),
      best_before: `${form.best_before.replace('T', ' ')}:00`,
      description: form.description.trim(),
    }

    try {
      if (editingId !== null) {
        await api.put(`food_posts.php?id=${editingId}`, payload)
        showToast('Food post updated successfully.', 'success')
      } else {
        await api.post('food_posts.php', payload)
        showToast('Food post created successfully.', 'success')
        setPage(1)
      }

      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)
      await loadPosts()
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  // Food posts use soft deletion in the PHP API.
  async function handleRemove(id) {
    const confirmed = await confirm({
      title: 'Remove this food post?',
      message: 'This food post will be removed from available listings. Its record will remain in your history.',
      confirmLabel: 'Remove food post',
      cancelLabel: 'Keep post',
      variant: 'danger',
    })
    if (!confirmed) return

    setError('')

    try {
      await api.del(`food_posts.php?id=${id}`)
      showToast('Food post removed.', 'success')
      await loadPosts()
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  const availableCount = dashboardPosts.filter(post => post.status === 'available').length
  const claimedCount = dashboardPosts.filter(post => post.status === 'claimed').length
  const recentDashboardPosts = [...dashboardPosts]
    .filter(post => post.status !== 'removed')
    .sort((a, b) => {
      const statusPriority = { available: 0, claimed: 1, expired: 2 }
      const priorityDifference =
        (statusPriority[a.status] ?? 3) - (statusPriority[b.status] ?? 3)

      if (priorityDifference !== 0) return priorityDifference

      const dateA = new Date(String(a.created_at || '').replace(' ', 'T')).getTime() || 0
      const dateB = new Date(String(b.created_at || '').replace(' ', 'T')).getTime() || 0
      return dateB - dateA
    })
    .slice(0, 3)

  const isDashboardPage = activeHref === '#donor-dashboard'
  const isFoodPostsPage = activeHref === '#food-posts'
  const isPickupsPage = activeHref === '#pickups'
  const pageTitle = isFoodPostsPage ? 'Food posts' : isPickupsPage ? 'Pickup management' : 'Your surplus food'
  const pageDescription = isFoodPostsPage
    ? 'View and manage all surplus food you have shared.'
    : isPickupsPage
      ? 'Schedule, confirm, and monitor food collection with partner groups.'
      : 'Share your unsold food and help feed your community.'
  const visiblePosts = isDashboardPage ? posts.slice(0, 3) : posts

  return (
    <main className="suite-page donor-suite-page">
      <DashboardHeader
        user={user}
        roleLabel="Food Donor"
        navItems={donorNav}
        activeHref={activeHref}
        onNavigate={handleNavigate}
        onLogout={onLogout}
      />

      <div className="suite-main">
        <section className="suite-heading donor-suite-heading">
          <div>
            <span className="suite-eyebrow">FOOD DONOR WORKSPACE</span>
            <h1>{pageTitle}</h1>
            <p>{pageDescription}</p>
          </div>
          {!isPickupsPage && (
            <button
              className="suite-primary-button"
              onClick={openCreateForm}
              disabled={!isVerified}
            >
              <span aria-hidden="true">＋</span> Create food post
            </button>
          )}
        </section>

        {!isVerified && (
          <div className="verification-notice">
            Your account is awaiting verification. You can view your posts,
            but you cannot create new ones yet.
          </div>
        )}

        {error && <p className="error-message suite-alert">{error}</p>}

        {isDashboardPage && (
          <section className="suite-stat-grid donor-stat-grid" aria-label="Food post summary">
            <article className="suite-stat-card">
              <span className="suite-stat-icon icon-green">▦</span>
              <div><span>Total food posts</span><strong>{pagination.total}</strong></div>
            </article>
            <article className="suite-stat-card">
              <span className="suite-stat-icon icon-green">✓</span>
              <div><span>Available posts</span><strong>{availableCount}</strong></div>
            </article>
            <article className="suite-stat-card">
              <span className="suite-stat-icon icon-orange">◇</span>
              <div><span>Claimed posts</span><strong>{claimedCount}</strong></div>
            </article>
          </section>
        )}

        {isDashboardPage && (
          <div className="suite-workspace donor-workspace">
            <section className="suite-panel suite-overview-panel">
              <div className="suite-panel-heading">
                <div>
                  <h2><span className="suite-heading-symbol">▦</span> Recent food posts</h2>
                  <p>A quick look at the food you have shared.</p>
                </div>
                <button
                  type="button"
                  className="suite-text-link"
                  onClick={() => handleNavigate('#food-posts')}
                >
                  View all <span aria-hidden="true">→</span>
                </button>
              </div>

              {loading ? (
                <p className="suite-muted">Loading food posts...</p>
              ) : recentDashboardPosts.length === 0 ? (
                <div className="suite-empty-state">
                  <span aria-hidden="true">▦</span>
                  <h3>No active food posts to highlight</h3>
                  <p>Create a new food post or review your full post history.</p>
                </div>
              ) : (
                <div className="suite-overview-list">
                  {recentDashboardPosts.map(post => (
                    <article className="suite-overview-item" key={post.id}>
                      <div className="suite-food-thumb" aria-hidden="true">{foodEmoji(post.item)}</div>
                      <div className="suite-overview-copy">
                        <h3>{post.item}</h3>
                        <p>{post.quantity} pieces · Best before {formatDate(post.best_before)}</p>
                      </div>
                      <StatusBadge status={post.status} />
                    </article>
                  ))}
                </div>
              )}

            </section>

            <DonorPickups compact onViewAll={() => handleNavigate('#pickups')} />
          </div>
        )}

        {isFoodPostsPage && (
          <div className="suite-workspace suite-workspace-single">
            <section className="suite-panel">
              <div className="suite-panel-heading">
                <div>
                  <h2><span className="suite-heading-symbol">▦</span> Your food posts</h2>
                  <p>Manage the surplus food you have shared.</p>
                </div>
                <label className="suite-search">
                  <span className="sr-only">Search food posts</span>
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    placeholder="Search food post..."
                    value={search}
                    onChange={e => {
                      setSearch(e.target.value)
                      setPage(1)
                    }}
                  />
                </label>
              </div>

              {loading ? (
                <p className="suite-muted">Loading food posts...</p>
              ) : visiblePosts.length === 0 ? (
                <div className="suite-empty-state">
                  <span aria-hidden="true">▦</span>
                  <h3>No food posts found</h3>
                  <p>Create your first food post to get started.</p>
                </div>
              ) : (
                <div className="suite-list">
                  {visiblePosts.map(post => (
                    <article className="suite-food-row donor-food-row" key={post.id}>
                      <div className="suite-food-thumb" aria-hidden="true">{foodEmoji(post.item)}</div>
                      <div className="suite-food-copy">
                        <h3>{post.item}</h3>
                        <p>{post.description || 'No description provided.'}</p>
                      </div>
                      <div className="suite-food-meta">
                        <span>▣ Quantity: <strong>{post.quantity}</strong></span>
                        <span>◷ Best before: <strong>{formatDate(post.best_before)}</strong></span>
                      </div>
                      <div className="suite-food-actions">
                        <StatusBadge status={post.status} />
                        {post.status === 'available' && (
                          <button className="suite-button suite-button-soft" onClick={() => openEditForm(post)}>Edit</button>
                        )}
                        {post.status !== 'claimed' && post.status !== 'removed' && (
                          <button className="suite-button suite-button-danger" onClick={() => handleRemove(post.id)}>Remove</button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {!loading && pagination.total_pages > 1 && (
                <div className="suite-pagination">
                  <span>Page {page} of {pagination.total_pages}</span>
                  <div>
                    <button disabled={page <= 1} onClick={() => setPage(current => current - 1)} aria-label="Previous page">‹</button>
                    <strong>{page}</strong>
                    <button disabled={page >= pagination.total_pages} onClick={() => setPage(current => current + 1)} aria-label="Next page">›</button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
        {isPickupsPage && (
          <div className="suite-workspace suite-workspace-single">
            <DonorPickups />
          </div>
        )}
      </div>

      {/* Existing create/edit form behavior is preserved. */}
      {showForm && (
        <div className="modal-overlay">
          <section className="food-modal">
            <div className="modal-heading">
              <h2>{editingId ? 'Edit food post' : 'Create food post'}</h2>
              <button type="button" className="modal-close" onClick={() => setShowForm(false)} aria-label="Close form">×</button>
            </div>

            <form onSubmit={handleSubmit}>
              <label htmlFor="item">Food name</label>
              <input id="item" value={form.item} onChange={e => setForm({ ...form, item: e.target.value })} placeholder="e.g. Fresh bread" maxLength={160} required />

              <label htmlFor="quantity">Quantity</label>
              <input id="quantity" type="number" min="1" step="1" value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} placeholder="e.g. 20" required />

              <label htmlFor="best-before">Best-before date and time</label>
              <input id="best-before" type="datetime-local" value={form.best_before} onChange={e => setForm({ ...form, best_before: e.target.value })} required />

              <label htmlFor="description">Description</label>
              <textarea id="description" rows="4" maxLength={2000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Describe the food and its condition..." />

              <div className="modal-actions">
                <button type="button" className="ghost-button" onClick={() => setShowForm(false)}>Cancel</button>
                <button type="submit" className="login-button" disabled={saving}>{saving ? 'Saving...' : 'Save food post'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
      <Toast toast={toast} onDismiss={dismissToast} />
      <ConfirmDialog
        open={Boolean(confirmation)}
        {...(confirmation || {})}
        onCancel={cancel}
        onConfirm={accept}
      />
    </main>
  )
}
