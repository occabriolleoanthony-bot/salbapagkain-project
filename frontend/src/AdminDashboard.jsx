
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'

const roleNames = {
  food_donor: 'Food Donor',
  partner_group: 'Partner Group',
  admin: 'Administrator',
}

function formatDate(value) {
  if (!value) return 'Unknown date'

  const date = new Date(String(value).replace(' ', 'T'))

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString()
}

export default function AdminDashboard({ user, onLogout }) {
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Load all registered accounts from the admin API.
  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const result = await api.get('admin.php')
      setUsers(result.data || [])
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  // Verify or unverify a donor or partner account.
  async function handleVerification(account) {
    const currentlyVerified = Number(account.is_verified) === 1
    const nextStatus = !currentlyVerified

    const action = nextStatus ? 'verify' : 'unverify'

    const confirmed = window.confirm(
      `Are you sure you want to ${action} ${account.name}'s account?`
    )

    if (!confirmed) return

    setBusyId(account.id)
    setError('')
    setNotice('')

    try {
      const result = await api.put(
        `admin.php?id=${account.id}`,
        { is_verified: nextStatus }
      )

      setUsers(current =>
        current.map(item =>
          item.id === account.id
            ? { ...item, is_verified: nextStatus ? 1 : 0 }
            : item
        )
      )

      setNotice(result.message || 'Account verification updated.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  // Search and filter the loaded accounts.
  const filteredUsers = users.filter(account => {
    const searchText = search.toLowerCase()

    const matchesSearch =
      account.name.toLowerCase().includes(searchText) ||
      account.email.toLowerCase().includes(searchText)

    const matchesRole =
      roleFilter === 'all' || account.role === roleFilter

    const verified = Number(account.is_verified) === 1

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'verified' && verified) ||
      (statusFilter === 'pending' && !verified)

    return matchesSearch && matchesRole && matchesStatus
  })

  const donors = users.filter(
    account => account.role === 'food_donor'
  )

  const partners = users.filter(
    account => account.role === 'partner_group'
  )

  const pendingCount = users.filter(
    account =>
      account.role !== 'admin' &&
      Number(account.is_verified) !== 1
  ).length

  const verifiedCount = users.filter(
    account =>
      account.role !== 'admin' &&
      Number(account.is_verified) === 1
  ).length

  return (
    <main className="admin-page">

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

      <section className="admin-main">

        {/* Welcome section */}
        <div className="admin-heading">
          <div>
            <span className="eyebrow">ADMINISTRATOR WORKSPACE</span>
            <h1>Account management</h1>
            <p>
              Manage registered accounts and verify food donors
              and partner groups.
            </p>
          </div>

          <button
            className="refresh-button"
            onClick={loadUsers}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh accounts'}
          </button>
        </div>

        {error && <p className="error-message">{error}</p>}
        {notice && <p className="success-message">{notice}</p>}

        {/* Account statistics */}
        <section className="admin-stats">
          <div className="stat-card">
            <span>Total accounts</span>
            <strong>{users.length}</strong>
          </div>

          <div className="stat-card">
            <span>Food donors</span>
            <strong>{donors.length}</strong>
          </div>

          <div className="stat-card">
            <span>Partner groups</span>
            <strong>{partners.length}</strong>
          </div>

          <div className="stat-card">
            <span>Pending verification</span>
            <strong>{pendingCount}</strong>
          </div>
        </section>

        {/* Account list */}
        <section className="admin-section">
          <div className="admin-toolbar">
            <div>
              <h2>Registered accounts</h2>
              <p>
                Verify accounts before allowing donors to post
                and partners to claim food.
              </p>
            </div>

            <input
              type="search"
              placeholder="Search name or email..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {/* Filters */}
          <div className="admin-filters">
            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
            >
              <option value="all">All roles</option>
              <option value="food_donor">Food donors</option>
              <option value="partner_group">Partner groups</option>
              <option value="admin">Administrators</option>
            </select>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
            >
              <option value="all">All verification statuses</option>
              <option value="verified">Verified</option>
              <option value="pending">Pending verification</option>
            </select>
          </div>

          {loading ? (
            <p className="muted">Loading accounts...</p>
          ) : filteredUsers.length === 0 ? (
            <div className="empty-posts">
              <h3>No accounts found</h3>
              <p>Try changing your search or filters.</p>
            </div>
          ) : (
            <div className="admin-users-grid">
              {filteredUsers.map(account => {
                const verified = Number(account.is_verified) === 1
                const isAdmin = account.role === 'admin'

                return (
                  <article className="admin-user-card" key={account.id}>
                    <div className="admin-user-top">
                      <span className="food-id">
                        Account #{account.id}
                      </span>

                      <span
                        className={`status-tag ${
                          isAdmin
                            ? 'status-available'
                            : verified
                              ? 'status-available'
                              : 'status-pending'
                        }`}
                      >
                        {isAdmin
                          ? 'Administrator'
                          : verified
                            ? 'Verified'
                            : 'Pending'}
                      </span>
                    </div>

                    <h3>{account.name}</h3>
                    <p className="admin-email">{account.email}</p>

                    <div className="admin-user-details">
                      <p>
                        <strong>Role:</strong>{' '}
                        {roleNames[account.role] || account.role}
                      </p>

                      <p>
                        <strong>Registered:</strong>{' '}
                        {formatDate(account.created_at)}
                      </p>
                    </div>

                    {isAdmin ? (
                      <p className="admin-protected">
                        Administrator account
                      </p>
                    ) : (
                      <button
                        className={
                          verified
                            ? 'unverify-button'
                            : 'verify-button'
                        }
                        disabled={busyId === account.id}
                        onClick={() => handleVerification(account)}
                      >
                        {busyId === account.id
                          ? 'Updating...'
                          : verified
                            ? 'Unverify account'
                            : 'Verify account'}
                      </button>
                    )}
                  </article>
                )
              })}
            </div>
          )}

          <p className="admin-results">
            Showing {filteredUsers.length} of {users.length} accounts
          </p>
        </section>

      </section>
    </main>
  )
}
