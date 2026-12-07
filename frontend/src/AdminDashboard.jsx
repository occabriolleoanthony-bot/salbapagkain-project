import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import DashboardHeader from './DashboardHeader.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import useConfirmation from './useConfirmation.js'
import useDashboardNavigation from './useDashboardNavigation.js'
import Toast from './Toast.jsx'
import useToast from './useToast.js'

const roleNames = {
  food_donor: 'Food Donor',
  partner_group: 'Partner Group',
  admin: 'Administrator',
}

const adminNav = [
  { label: 'Dashboard', href: '#admin-dashboard', icon: 'home' },
  { label: 'Accounts', href: '#accounts', icon: 'users' },
]

function formatDate(value) {
  if (!value) return 'Unknown date'
  const date = new Date(String(value).replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

export default function AdminDashboard({ user, onLogout }) {
  const { activeHref, navigateTo } = useDashboardNavigation(adminNav, '#admin-dashboard')
  const { confirmation, confirm, cancel, accept } = useConfirmation()
  const { toast, showToast, dismissToast } = useToast()
  const [users, setUsers] = useState([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  // Load registered accounts from the admin API.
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

  // Verify or unverify a food donor or partner account.
  async function handleVerification(account) {
    const currentlyVerified = Number(account.is_verified) === 1
    const nextStatus = !currentlyVerified
    const action = nextStatus ? 'verify' : 'unverify'

    const confirmed = await confirm({
      title: nextStatus ? 'Verify this account?' : 'Unverify this account?',
      message: `Are you sure you want to ${action} ${account.name}'s account?`,
      confirmLabel: nextStatus ? 'Verify account' : 'Unverify account',
      cancelLabel: 'Keep account',
      variant: nextStatus ? 'success' : 'danger',
    })
    if (!confirmed) return

    setBusyId(account.id)
    setError('')

    try {
      const result = await api.put(`admin.php?id=${account.id}`, {
        is_verified: nextStatus,
      })

      setUsers(current => current.map(item =>
        item.id === account.id
          ? { ...item, is_verified: nextStatus ? 1 : 0 }
          : item
      ))
      showToast(result.message || 'Account verification updated.', 'success')
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyId(null)
    }
  }

  const filteredUsers = users.filter(account => {
    const searchText = search.toLowerCase()
    const matchesSearch =
      account.name.toLowerCase().includes(searchText) ||
      account.email.toLowerCase().includes(searchText)
    const matchesRole = roleFilter === 'all' || account.role === roleFilter
    const verified = Number(account.is_verified) === 1
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'verified' && verified) ||
      (statusFilter === 'pending' && !verified)

    return matchesSearch && matchesRole && matchesStatus
  })

  const donors = users.filter(account => account.role === 'food_donor')
  const partners = users.filter(account => account.role === 'partner_group')
  const pendingAccounts = users.filter(account =>
    account.role !== 'admin' && Number(account.is_verified) !== 1
  )
  const pendingCount = pendingAccounts.length
  const isDashboardPage = activeHref === '#admin-dashboard'
  const isAccountsPage = activeHref === '#accounts'
  const pageTitle = isAccountsPage ? 'Account management' : 'Administrator dashboard'
  const pageDescription = isAccountsPage
    ? 'Manage registered accounts and verify food donors and partner groups.'
    : 'Review platform activity and keep donor and partner accounts verified.'

  return (
    <main className="suite-page admin-suite-page">
      <DashboardHeader
        user={user}
        roleLabel="Administrator"
        navItems={adminNav}
        activeHref={activeHref}
        onNavigate={navigateTo}
        onLogout={onLogout}
      />

      <div className="suite-main">
        <section className="suite-heading admin-suite-heading">
          <div>
            <span className="suite-eyebrow">ADMINISTRATOR WORKSPACE</span>
            <h1>{pageTitle}</h1>
            <p>{pageDescription}</p>
          </div>
          <button className="suite-button suite-button-refresh" onClick={loadUsers} disabled={loading}>
            <span aria-hidden="true">↻</span> {loading ? 'Refreshing...' : 'Refresh accounts'}
          </button>
        </section>

        {error && <p className="error-message suite-alert">{error}</p>}

        {isDashboardPage && (
          <>
            <section className="suite-stat-grid admin-stat-grid" aria-label="Account summary">
              <article className="suite-stat-card">
                <span className="suite-stat-icon icon-green">♙</span>
                <div><span>Total accounts</span><strong>{users.length}</strong></div>
              </article>
              <article className="suite-stat-card">
                <span className="suite-stat-icon icon-orange">♟</span>
                <div><span>Food donors</span><strong>{donors.length}</strong></div>
              </article>
              <article className="suite-stat-card">
                <span className="suite-stat-icon icon-green">♧</span>
                <div><span>Partner groups</span><strong>{partners.length}</strong></div>
              </article>
              <article className="suite-stat-card">
                <span className="suite-stat-icon icon-orange">◷</span>
                <div><span>Pending verification</span><strong>{pendingCount}</strong></div>
              </article>
            </section>

            <section className="admin-overview-grid">
              <article className="suite-panel admin-overview-card">
                <div className="admin-overview-card-heading">
                  <span className="suite-stat-icon icon-orange">◷</span>
                  <div>
                    <h2>Account verification</h2>
                    <p>Donors and partner groups must be verified before using restricted features.</p>
                  </div>
                </div>
                <div className="admin-overview-count">
                  <strong>{pendingCount}</strong>
                  <span>{pendingCount === 1 ? 'account needs' : 'accounts need'} verification</span>
                </div>
                {pendingCount > 0 ? (
                  <div className="admin-pending-preview">
                    {pendingAccounts.slice(0, 3).map(account => (
                      <div className="admin-pending-row" key={account.id}>
                        <span className="suite-account-avatar" aria-hidden="true">{account.name?.charAt(0)?.toUpperCase() || 'U'}</span>
                        <div>
                          <strong>{account.name}</strong>
                          <span>{roleNames[account.role] || account.role}</span>
                        </div>
                        <span className="suite-status suite-status-pending">Pending</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="admin-all-clear">All donor and partner accounts are currently verified.</p>
                )}
                <button type="button" className="suite-button suite-button-primary" onClick={() => navigateTo('#accounts')}>
                  Review accounts <span aria-hidden="true">→</span>
                </button>
              </article>

              <article className="suite-panel admin-overview-card admin-role-summary">
                <div>
                  <h2>Registered account types</h2>
                  <p>Overview of the people using SalbaPagkain.</p>
                </div>
                <div className="admin-role-row">
                  <span className="suite-stat-icon icon-green">♟</span>
                  <div><strong>Food donors</strong><span>Accounts that share surplus food</span></div>
                  <b>{donors.length}</b>
                </div>
                <div className="admin-role-row">
                  <span className="suite-stat-icon icon-green">♧</span>
                  <div><strong>Partner groups</strong><span>Organizations that claim food</span></div>
                  <b>{partners.length}</b>
                </div>
                <div className="admin-role-row">
                  <span className="suite-stat-icon icon-orange">♙</span>
                  <div><strong>Administrators</strong><span>Accounts that manage verification</span></div>
                  <b>{users.filter(account => account.role === 'admin').length}</b>
                </div>
                <button type="button" className="suite-button suite-button-soft" onClick={() => navigateTo('#accounts')}>
                  Open account directory <span aria-hidden="true">→</span>
                </button>
              </article>
            </section>
          </>
        )}

        {isAccountsPage && (
          <section className="suite-panel suite-admin-panel">
            <div className="suite-panel-heading suite-admin-panel-heading">
              <div>
                <h2><span className="suite-heading-symbol">♧</span> Registered accounts</h2>
                <p>Verify accounts before allowing donors to post and partners to claim food.</p>
              </div>
              <label className="suite-search suite-admin-search">
                <span className="sr-only">Search name or email</span>
                <span aria-hidden="true">⌕</span>
                <input
                  type="search"
                  placeholder="Search name or email..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </label>
            </div>

            <div className="suite-admin-toolbar">
              <label>
                <span className="sr-only">Filter by role</span>
                <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
                  <option value="all">All roles</option>
                  <option value="food_donor">Food donors</option>
                  <option value="partner_group">Partner groups</option>
                  <option value="admin">Administrators</option>
                </select>
              </label>
              <label>
                <span className="sr-only">Filter by verification status</span>
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                  <option value="all">All verification statuses</option>
                  <option value="verified">Verified</option>
                  <option value="pending">Pending verification</option>
                </select>
              </label>
              <span className="suite-results-count">Showing {filteredUsers.length} of {users.length} accounts</span>
            </div>

            {loading ? (
              <p className="suite-muted">Loading accounts...</p>
            ) : filteredUsers.length === 0 ? (
              <div className="suite-empty-state">
                <span aria-hidden="true">♧</span>
                <h3>No accounts found</h3>
                <p>Try changing your search or filters.</p>
              </div>
            ) : (
              <div className="suite-table-wrap">
                <table className="suite-account-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Registered at</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map(account => {
                      const verified = Number(account.is_verified) === 1
                      const isAdmin = account.role === 'admin'

                      return (
                        <tr key={account.id}>
                          <td>
                            <div className="suite-account-name">
                              <span className="suite-account-avatar" aria-hidden="true">{account.name?.charAt(0)?.toUpperCase() || 'U'}</span>
                              <strong>{account.name}</strong>
                            </div>
                          </td>
                          <td className="suite-account-email">{account.email}</td>
                          <td><span className={`suite-role-pill suite-role-${account.role}`}>{roleNames[account.role] || account.role}</span></td>
                          <td>{formatDate(account.created_at)}</td>
                          <td>
                            <span className={`suite-status ${isAdmin || verified ? 'suite-status-verified' : 'suite-status-pending'}`}>
                              {isAdmin || verified ? '✓ Verified' : '◷ Pending'}
                            </span>
                          </td>
                          <td>
                            {isAdmin ? (
                              <span className="suite-protected-label">Protected</span>
                            ) : (
                              <button
                                className={`suite-button ${verified ? 'suite-button-outline-danger' : 'suite-button-primary'}`}
                                disabled={busyId === account.id}
                                onClick={() => handleVerification(account)}
                              >
                                {busyId === account.id
                                  ? 'Updating...'
                                  : verified ? 'Unverify account' : 'Verify account'}
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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
