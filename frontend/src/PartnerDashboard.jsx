import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import DashboardHeader from './DashboardHeader.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import useConfirmation from './useConfirmation.js'
import useDashboardNavigation from './useDashboardNavigation.js'
import Toast from './Toast.jsx'
import useToast from './useToast.js'

const partnerNav = [
  { label: 'Dashboard', href: '#partner-dashboard', icon: 'home' },
  { label: 'Available Food', href: '#available-food', icon: 'package' },
  { label: 'My Claims', href: '#my-claims', icon: 'bookmark' },
  { label: 'Pickups', href: '#partner-pickups', icon: 'truck' },
]

function formatDate(value) {
  if (!value) return 'Not scheduled'
  const date = new Date(String(value).replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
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

export default function PartnerDashboard({ user, onLogout }) {
  const { activeHref, navigateTo } = useDashboardNavigation(partnerNav, '#partner-dashboard')
  const { confirmation, confirm, cancel, accept } = useConfirmation()
  const { toast, showToast, dismissToast } = useToast()
  const [foodPosts, setFoodPosts] = useState([])
  const [claims, setClaims] = useState([])
  const [pickups, setPickups] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, total_pages: 1 })
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  const isVerified = Number(user.is_verified) === 1

  function handleNavigate(href) {
    if (href !== '#available-food') {
      setSearch('')
      setPage(1)
    }
    navigateTo(href)
  }

  // Load available food, the partner's claims, and pickup records.
  const loadDashboard = useCallback(async () => {
    try {
      setError('')
      const [foodResult, claimResult, pickupResult] = await Promise.all([
        api.get(`food_posts.php?search=${encodeURIComponent(search)}&page=${page}`),
        api.get('claims.php'),
        api.get('pickups.php'),
      ])

      setFoodPosts(foodResult.data || [])
      setPagination(foodResult.pagination || { page: 1, total: 0, total_pages: 1 })
      setClaims(claimResult.data || [])
      setPickups(pickupResult.data || [])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [search, page])

  // Keep the available-food list refreshed every five seconds.
  useEffect(() => {
    loadDashboard()
    const interval = window.setInterval(loadDashboard, 5000)
    return () => window.clearInterval(interval)
  }, [loadDashboard])

  async function handleClaim(post) {
    const confirmed = await confirm({
      title: 'Claim this food?',
      message: `You're about to claim ${post.item}. The first partner to claim it gets the post, so it may become unavailable to others.`,
      confirmLabel: 'Claim food',
      cancelLabel: 'Not now',
      variant: 'success',
    })
    if (!confirmed) return

    setBusyId(post.id)
    setError('')

    try {
      await api.post('claims.php', { food_post_id: Number(post.id) })
      showToast(`You successfully claimed ${post.item}.`, 'success')
      await loadDashboard()
    } catch (e) {
      showToast(e.message, 'error')
      await loadDashboard()
    } finally {
      setBusyId(null)
    }
  }

  async function handleClaimStatus(claim, status) {
    const action = status === 'cancelled' ? 'cancel' : 'complete'
    const confirmed = await confirm({
      title: status === 'cancelled' ? 'Cancel this claim?' : 'Complete this claim?',
      message: status === 'cancelled'
        ? `Are you sure you want to cancel your claim for ${claim.item}? The food may become available again.`
        : `Are you sure you want to mark the claim for ${claim.item} as completed?`,
      confirmLabel: status === 'cancelled' ? 'Cancel claim' : 'Mark completed',
      cancelLabel: 'Go back',
      variant: status === 'cancelled' ? 'danger' : 'success',
    })
    if (!confirmed) return

    setBusyId(claim.id)
    setError('')

    try {
      await api.put(`claims.php?id=${claim.id}`, { status })
      showToast(
        status === 'cancelled'
          ? 'Claim cancelled. The food may become available again.'
          : 'Claim marked as completed.',
        'success'
      )
      await loadDashboard()
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeleteClaim(claim) {
    const confirmed = await confirm({
      title: 'Delete this claim permanently?',
      message: `Delete the claim for ${claim.item}? Its pickup record will also be deleted, and the food may become available again. This action cannot be undone.`,
      confirmLabel: 'Delete claim',
      cancelLabel: 'Keep claim',
      variant: 'danger',
    })
    if (!confirmed) return

    setBusyId(claim.id)
    setError('')

    try {
      await api.del(`claims.php?id=${claim.id}`)
      showToast(`Claim for ${claim.item} deleted successfully.`, 'success')
      await loadDashboard()
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyId(null)
    }
  }

  const pendingClaims = claims.filter(claim => claim.status === 'pending').length
  const completedClaims = claims.filter(claim => claim.status === 'completed').length
  const isDashboardPage = activeHref === '#partner-dashboard'
  const isAvailableFoodPage = activeHref === '#available-food'
  const isMyClaimsPage = activeHref === '#my-claims'
  const isPickupsPage = activeHref === '#partner-pickups'
  const pageTitle = isAvailableFoodPage
    ? 'Available surplus food'
    : isMyClaimsPage
      ? 'My food claims'
      : isPickupsPage
        ? 'Pickup tracking'
        : 'Rescue surplus food'
  const pageDescription = isAvailableFoodPage
    ? 'Browse and claim available food shared by verified donors.'
    : isMyClaimsPage
      ? 'Review and manage the food your organization has claimed.'
      : isPickupsPage
        ? 'Monitor pickup schedules and collection details for your claims.'
        : 'Find and claim surplus food from verified donors.'

  function renderAvailableFoodPanel() {

    return (
      <section className="suite-panel">
        <div className="suite-panel-heading">
          <div>
            <h2><span className="suite-heading-symbol">▦</span> Available surplus food</h2>
            <p>Browse food shared by verified donors.</p>
          </div>
          <label className="suite-search">
            <span className="sr-only">Search available food</span>
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              placeholder="Search food..."
              value={search}
              onChange={e => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </label>
        </div>

        {loading ? (
          <p className="suite-muted">Loading available food...</p>
        ) : foodPosts.length === 0 ? (
          <div className="suite-empty-state">
            <span aria-hidden="true">▦</span>
            <h3>No available food found</h3>
            <p>Check again later for new surplus food.</p>
          </div>
        ) : (
          <div className="suite-list">
            {foodPosts.map(post => (
              <article className="suite-food-row partner-food-row" key={post.id}>
                <div className="suite-food-thumb" aria-hidden="true">{foodEmoji(post.item)}</div>
                <div className="suite-food-copy">
                  <h3>{post.item}</h3>
                  <p>Donor: <strong>{post.donor_name}</strong></p>
                  <p>Quantity: <strong>{post.quantity}</strong></p>
                  <p>Best before: <strong>{formatDate(post.best_before)}</strong></p>
                </div>
                <div className="suite-food-actions partner-food-actions">
                  <StatusBadge status="available" />
                  <button
                    className="suite-button suite-button-primary"
                    disabled={!isVerified || busyId === post.id}
                    onClick={() => handleClaim(post)}
                  >
                    {busyId === post.id ? 'Processing...' : 'Claim this food'}
                  </button>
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
    )
  }

  function renderClaimsPanel() {
    return (
      <section className="suite-panel">
        <div className="suite-panel-heading">
          <div>
            <h2><span className="suite-heading-symbol">♧</span> My food claims</h2>
            <p>Track the food your organization has claimed.</p>
          </div>
        </div>

        {claims.length === 0 ? (
          <div className="suite-empty-state compact-empty">
            <h3>No claims yet</h3>
            <p>Your claimed food will appear here.</p>
          </div>
        ) : (
          <div className="suite-compact-list">
            {claims.map(claim => (
              <article className="suite-compact-card" key={claim.id}>
                <div className="suite-compact-card-top">
                  <div className="suite-food-thumb suite-small-thumb" aria-hidden="true">{foodEmoji(claim.item)}</div>
                  <div className="suite-food-copy">
                    <h3>{claim.item}</h3>
                    <p>Quantity: {claim.quantity}</p>
                    <p>Claimed: {formatDate(claim.claimed_at)}</p>
                    <p>Best before: {formatDate(claim.best_before)}</p>
                  </div>
                  <StatusBadge status={claim.status} />
                </div>
                {claim.status === 'pending' && (
                  <div className="suite-inline-actions">
                    <button
                      className="suite-button suite-button-danger"
                      disabled={busyId === claim.id}
                      onClick={() => handleClaimStatus(claim, 'cancelled')}
                    >
                      Cancel claim
                    </button>
                    <button
                      className="suite-button suite-button-outline-danger"
                      disabled={busyId === claim.id}
                      onClick={() => handleDeleteClaim(claim)}
                    >
                      Delete claim
                    </button>

                  </div>
                )}
              </article>
            ))}
          </div>
        )}

      </section>
    )
  }

  function renderPickupsPanel() {
    return (
      <section className="suite-panel">
        <div className="suite-panel-heading">
          <div>
            <h2><span className="suite-heading-symbol">♧</span> Pickup tracking</h2>
            <p>Monitor pickup arrangements for your claims.</p>
          </div>
        </div>

        {pickups.length === 0 ? (
          <div className="suite-empty-state compact-empty">
            <h3>No pickup records yet</h3>
            <p>Pickup records appear when partners claim food.</p>
          </div>
        ) : (
          <div className="suite-compact-list">
            {pickups.map(pickup => (
              <article className="suite-compact-card" key={pickup.id}>
                <div className="suite-compact-card-top">
                  <div className="suite-food-thumb suite-small-thumb" aria-hidden="true">{foodEmoji(pickup.item)}</div>
                  <div className="suite-food-copy">
                    <h3>{pickup.item}</h3>
                    <p>Donor: {pickup.donor_name}</p>
                    <p>Quantity: {pickup.quantity}</p>
                    <p>Pickup time: {formatDate(pickup.pickup_time)}</p>
                    <p>Notes: {pickup.notes || 'No notes yet.'}</p>
                  </div>
                  <StatusBadge status={pickup.pickup_status} />
                </div>
              </article>
            ))}
          </div>
        )}

      </section>
    )
  }

  function renderDashboardClaimsPreview() {
    const recentClaims = claims.slice(0, 3)

    return (
      <section className="suite-panel suite-overview-panel">
        <div className="suite-panel-heading">
          <div>
            <h2><span className="suite-heading-symbol">♧</span> Recent claims</h2>
            <p>A quick look at food your organization has claimed.</p>
          </div>
          <button type="button" className="suite-text-link" onClick={() => handleNavigate('#my-claims')}>
            View all <span aria-hidden="true">→</span>
          </button>
        </div>

        {loading ? (
          <p className="suite-muted">Loading recent claims...</p>
        ) : recentClaims.length === 0 ? (
          <div className="suite-empty-state compact-empty">
            <h3>No claims yet</h3>
            <p>When your organization claims food, the records will appear here.</p>
          </div>
        ) : (
          <div className="suite-overview-list">
            {recentClaims.map(claim => (
              <article className="suite-overview-item" key={claim.id}>
                <div className="suite-food-thumb" aria-hidden="true">{foodEmoji(claim.item)}</div>
                <div className="suite-overview-copy">
                  <h3>{claim.item}</h3>
                  <p>{claim.quantity} pieces · Claimed {formatDate(claim.claimed_at)}</p>
                </div>
                <StatusBadge status={claim.status} />
              </article>
            ))}
          </div>
        )}

      </section>
    )
  }

  function renderDashboardPickupPreview() {
    const recentPickups = [...pickups]
      .sort((a, b) => {
        const priority = { pending: 0, confirmed: 1, missed: 2, completed: 3, cancelled: 4 }
        return (priority[a.pickup_status] ?? 5) - (priority[b.pickup_status] ?? 5)
      })
      .slice(0, 3)

    return (
      <section className="suite-panel suite-overview-panel">
        <div className="suite-panel-heading">
          <div>
            <h2><span className="suite-heading-symbol">♧</span> Pickup updates</h2>
            <p>Check collection schedules and pickup progress.</p>
          </div>
          <button type="button" className="suite-text-link" onClick={() => handleNavigate('#partner-pickups')}>
            View all <span aria-hidden="true">→</span>
          </button>
        </div>

        {loading ? (
          <p className="suite-muted">Loading pickup updates...</p>
        ) : recentPickups.length === 0 ? (
          <div className="suite-empty-state compact-empty">
            <h3>No pickup records yet</h3>
            <p>Pickup details will appear after your organization claims food.</p>
          </div>
        ) : (
          <div className="suite-overview-list">
            {recentPickups.map(pickup => (
              <article className="suite-overview-item" key={pickup.id}>
                <div className="suite-food-thumb" aria-hidden="true">{foodEmoji(pickup.item)}</div>
                <div className="suite-overview-copy">
                  <h3>{pickup.item}</h3>
                  <p>Donor: {pickup.donor_name}</p>
                  <p>{pickup.quantity} pieces · {formatDate(pickup.pickup_time)}</p>
                </div>
                <StatusBadge status={pickup.pickup_status} />
              </article>
            ))}
          </div>
        )}

      </section>
    )
  }

  return (
    <main className="suite-page partner-suite-page">
      <DashboardHeader
        user={user}
        roleLabel="Partner Group"
        navItems={partnerNav}
        activeHref={activeHref}
        onNavigate={handleNavigate}
        onLogout={onLogout}
      />

      <div className="suite-main">
        <section className="suite-heading">
          <div>
            <span className="suite-eyebrow">PARTNER GROUP WORKSPACE</span>
            <h1>{pageTitle}</h1>
            <p>{pageDescription}</p>
          </div>
          {(isDashboardPage || isAvailableFoodPage) && (
            <div className="suite-live-indicator"><span /> Live updates · Every 5 seconds</div>
          )}
        </section>

        {!isVerified && (
          <div className="verification-notice">
            Your partner account is awaiting verification. You can browse food,
            but claiming is disabled until your account is verified.
          </div>
        )}
        {error && <p className="error-message suite-alert">{error}</p>}

        {isDashboardPage && (
          <section className="suite-stat-grid partner-stat-grid" aria-label="Partner activity summary">
            <article className="suite-stat-card">
              <span className="suite-stat-icon icon-orange">♨</span>
              <div><span>Available food</span><strong>{pagination.total}</strong></div>
            </article>
            <article className="suite-stat-card">
              <span className="suite-stat-icon icon-green">▣</span>
              <div><span>Pending claims</span><strong>{pendingClaims}</strong></div>
            </article>
            <article className="suite-stat-card">
              <span className="suite-stat-icon icon-green">✓</span>
              <div><span>Completed claims</span><strong>{completedClaims}</strong></div>
            </article>
          </section>
        )}

        {isDashboardPage && (
          <div className="partner-dashboard-overview">
            <section className="suite-panel partner-browse-panel">
              <div className="partner-browse-copy">
                <span className="partner-browse-icon" aria-hidden="true">♧</span>
                <div>
                  <h2>Find surplus food to rescue</h2>
                  <p>Browse available donations from verified food donors and claim food your organization can collect.</p>
                  <span className="partner-browse-count">{pagination.total} available {pagination.total === 1 ? 'food post' : 'food posts'} right now</span>
                </div>
              </div>
              <button type="button" className="suite-primary-button" onClick={() => handleNavigate('#available-food')}>
                Browse available food <span aria-hidden="true">→</span>
              </button>
            </section>

            <div className="partner-overview-grid">
              {renderDashboardClaimsPreview()}
              {renderDashboardPickupPreview()}
            </div>
          </div>
        )}

        {isAvailableFoodPage && (
          <div className="suite-workspace suite-workspace-single">
            {renderAvailableFoodPanel()}
          </div>
        )}

        {isMyClaimsPage && (
          <div className="suite-workspace suite-workspace-single">
            {renderClaimsPanel()}
          </div>
        )}

        {isPickupsPage && (
          <div className="suite-workspace suite-workspace-single">
            {renderPickupsPanel()}
          </div>
        )}
      </div>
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
