
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'

function formatDate(value) {
  if (!value) return 'Not scheduled'

  const date = new Date(String(value).replace(' ', 'T'))

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString()
}

export default function PartnerDashboard({ user, onLogout }) {
  const [foodPosts, setFoodPosts] = useState([])
  const [claims, setClaims] = useState([])
  const [pickups, setPickups] = useState([])

  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    total_pages: 1,
  })

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState(null)

  const isVerified = Number(user.is_verified) === 1

  // Load available food, claims, and pickup records.
  const loadDashboard = useCallback(async () => {
    try {
      setError('')

      const [foodResult, claimResult, pickupResult] =
        await Promise.all([
          api.get(
            `food_posts.php?search=${encodeURIComponent(search)}&page=${page}`
          ),
          api.get('claims.php'),
          api.get('pickups.php'),
        ])

      setFoodPosts(foodResult.data || [])
      setPagination(foodResult.pagination || {
        page: 1,
        total: 0,
        total_pages: 1,
      })

      setClaims(claimResult.data || [])
      setPickups(pickupResult.data || [])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [search, page])

  // Refresh the lists every five seconds.
  useEffect(() => {
    loadDashboard()

    const interval = window.setInterval(loadDashboard, 5000)

    return () => window.clearInterval(interval)
  }, [loadDashboard])

  // Claim an available food post.
  async function handleClaim(post) {
    const confirmed = window.confirm(
      `Claim ${post.item}? Once another partner claims it, it will no longer be available.`
    )

    if (!confirmed) return

    setBusyId(post.id)
    setError('')
    setNotice('')

    try {
      await api.post('claims.php', {
        food_post_id: Number(post.id),
      })

      setNotice(`You successfully claimed ${post.item}.`)
      await loadDashboard()
    } catch (e) {
      setError(e.message)
      await loadDashboard()
    } finally {
      setBusyId(null)
    }
  }

  // Change the status of one of the partner's claims.
  async function handleClaimStatus(claim, status) {
    const action = status === 'cancelled' ? 'cancel' : 'complete'

    if (!window.confirm(
      `Are you sure you want to ${action} this claim?`
    )) {
      return
    }

    setBusyId(claim.id)
    setError('')
    setNotice('')

    try {
      await api.put(`claims.php?id=${claim.id}`, {
        status,
      })

      setNotice(
        status === 'cancelled'
          ? 'Claim cancelled. The food may become available again.'
          : 'Claim marked as completed.'
      )

      await loadDashboard()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  const pendingClaims = claims.filter(
    claim => claim.status === 'pending'
  ).length

  const completedClaims = claims.filter(
    claim => claim.status === 'completed'
  ).length

  return (
    <main className="partner-page">

      {/* Header */}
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

      <section className="partner-main">

        {/* Welcome */}
        <div className="partner-heading">
          <div>
            <span className="eyebrow">PARTNER GROUP WORKSPACE</span>
            <h1>Rescue surplus food</h1>
            <p>
              Discover available food and help reduce food waste
              in your community.
            </p>
          </div>
        </div>

        {!isVerified && (
          <div className="verification-notice">
            Your partner account is awaiting verification.
            You can browse food, but claiming is disabled until
            your account is verified.
          </div>
        )}

        {error && <p className="error-message">{error}</p>}
        {notice && <p className="success-message">{notice}</p>}

        {/* Summary */}
        <section className="partner-stats">
          <div className="stat-card">
            <span>Available food</span>
            <strong>{pagination.total}</strong>
          </div>

          <div className="stat-card">
            <span>Pending claims</span>
            <strong>{pendingClaims}</strong>
          </div>

          <div className="stat-card">
            <span>Completed claims</span>
            <strong>{completedClaims}</strong>
          </div>
        </section>

        {/* Available food */}
        <section className="partner-section">
          <div className="partner-toolbar">
            <div>
              <h2>Available surplus food</h2>
              <p>
                Browse food shared by verified donors.
              </p>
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
            <p className="muted">Loading available food...</p>
          ) : foodPosts.length === 0 ? (
            <div className="empty-posts">
              <h3>No available food found</h3>
              <p>Check again later for new surplus food.</p>
            </div>
          ) : (
            <div className="partner-food-grid">
              {foodPosts.map(post => (
                <article className="food-card" key={post.id}>
                  <div className="food-card-top">
                    <span className="status-tag status-available">
                      Available
                    </span>
                    <span className="food-id">#{post.id}</span>
                  </div>

                  <h3>{post.item}</h3>

                  <p className="food-description">
                    Donated by {post.donor_name}
                  </p>

                  <div className="food-details">
                    <p>
                      <strong>Quantity:</strong> {post.quantity}
                    </p>
                    <p>
                      <strong>Best before:</strong>{' '}
                      {formatDate(post.best_before)}
                    </p>
                  </div>

                  <button
                    className="partner-claim-button"
                    disabled={!isVerified || busyId === post.id}
                    onClick={() => handleClaim(post)}
                  >
                    {busyId === post.id
                      ? 'Processing...'
                      : 'Claim this food'}
                  </button>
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

        {/* My claims */}
        <section className="partner-section">
          <div className="partner-toolbar">
            <div>
              <h2>My food claims</h2>
              <p>Track the food your organization has claimed.</p>
            </div>
          </div>

          {claims.length === 0 ? (
            <div className="empty-posts">
              <h3>No claims yet</h3>
              <p>Your claimed food will appear here.</p>
            </div>
          ) : (
            <div className="partner-food-grid">
              {claims.map(claim => (
                <article className="food-card" key={claim.id}>
                  <div className="food-card-top">
                    <span className={`status-tag status-${claim.status}`}>
                      {claim.status}
                    </span>
                    <span className="food-id">
                      Claim #{claim.id}
                    </span>
                  </div>

                  <h3>{claim.item}</h3>

                  <div className="food-details">
                    <p>
                      <strong>Quantity:</strong> {claim.quantity}
                    </p>
                    <p>
                      <strong>Claimed:</strong>{' '}
                      {formatDate(claim.claimed_at)}
                    </p>
                    <p>
                      <strong>Best before:</strong>{' '}
                      {formatDate(claim.best_before)}
                    </p>
                  </div>

                  {claim.status === 'pending' && (
                    <div className="food-actions">
                      <button
                        className="remove-button"
                        disabled={busyId === claim.id}
                        onClick={() => handleClaimStatus(claim, 'cancelled')}
                      >
                        Cancel claim
                      </button>

                      <button
                        className="ghost-button"
                        disabled={busyId === claim.id}
                        onClick={() => handleClaimStatus(claim, 'completed')}
                      >
                        Mark completed
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Pickup records */}
        <section className="partner-section">
          <div className="partner-toolbar">
            <div>
              <h2>Pickup tracking</h2>
              <p>Monitor pickup arrangements for your claims.</p>
            </div>
          </div>

          {pickups.length === 0 ? (
            <div className="empty-posts">
              <h3>No pickup records yet</h3>
              <p>Pickup records are created automatically when food is claimed.</p>
            </div>
          ) : (
            <div className="partner-food-grid">
              {pickups.map(pickup => (
                <article className="food-card" key={pickup.id}>
                  <div className="food-card-top">
                    <span className={`status-tag status-${pickup.pickup_status}`}>
                      {pickup.pickup_status}
                    </span>
                    <span className="food-id">
                      Pickup #{pickup.id}
                    </span>
                  </div>

                  <h3>{pickup.item}</h3>

                  <div className="food-details">
                    <p>
                      <strong>Donor:</strong> {pickup.donor_name}
                    </p>
                    <p>
                      <strong>Quantity:</strong> {pickup.quantity}
                    </p>
                    <p>
                      <strong>Pickup time:</strong>{' '}
                      {formatDate(pickup.pickup_time)}
                    </p>
                    <p>
                      <strong>Notes:</strong> {pickup.notes || 'No notes yet.'}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

      </section>
    </main>
  )
}
