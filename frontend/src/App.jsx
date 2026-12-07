
import { useEffect, useState } from 'react'
import { api } from './api.js'
import DonorDashboard from './DonorDashboard.jsx'
import PartnerDashboard from './PartnerDashboard.jsx'
import AdminDashboard from './AdminDashboard.jsx'

const demoAccounts = [
  {
    role: 'Food Donor',
    email: 'donor@salbapagkain.test',
    purpose: 'Share surplus food',
  },
  {
    role: 'Partner Group',
    email: 'partner1@salbapagkain.test',
    purpose: 'Find and claim food',
  },
  {
    role: 'Administrator',
    email: 'admin@salbapagkain.test',
    purpose: 'Manage and verify accounts',
  },
]

const roleNames = {
  food_donor: 'Food Donor',
  partner_group: 'Partner Group',
  admin: 'Administrator',
}

const isStaging = window.location.hostname.includes('-dev.')

export default function App() {
  const [user, setUser] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [checkingSession, setCheckingSession] = useState(true)

  // Check if a user is already logged in.
  useEffect(() => {
    let cancelled = false

    async function checkSession() {
      try {
        const result = await api.get('auth.php')
        if (!cancelled) setUser(result.user)
      } catch (e) {
        if (!cancelled) setError(e.message)
      } finally {
        if (!cancelled) setCheckingSession(false)
      }
    }

    checkSession()

    return () => {
      cancelled = true
    }
  }, [])

  // Log in using the PHP authentication API.
  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const result = await api.post('auth.php', {
        email: email.trim(),
        password,
      })

      setUser(result.user)
      setPassword('')
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  // Fill the login form with a demo account.
  function selectDemo(account) {
    setEmail(account.email)
    setPassword('password')
    setError('')
  }

  // Log out and clear the current PHP session.
  async function handleLogout() {
    setError('')

    try {
      await api.del('auth.php')
      setUser(null)
      setPassword('')
    } catch (e) {
      setError(e.message)
    }
  }

  if (checkingSession) {
    return (
      <main className="loading-screen">
        <p>Checking your account...</p>
      </main>
    )
  }

  // Show a temporary welcome page after successful login.
  if (user) {

    if (user.role === 'food_donor') {
  return (
    <DonorDashboard
      user={user}
      onLogout={handleLogout}
    />
  )
}

if (user.role === 'partner_group') {
  return (
    <PartnerDashboard
      user={user}
      onLogout={handleLogout}
    />
  )
}

if (user.role === 'admin') {
  return (
    <AdminDashboard
      user={user}
      onLogout={handleLogout}
    />
  )
}

    return (
      <main className="dashboard-shell">
        {isStaging && (
          <div className="staging-banner">
            DEVELOPMENT VERSION — DEV BRANCH
          </div>
        )}

        <header className="dashboard-header">
          <a className="brand" href="/">
            <span className="brand-part brand-symbol" aria-hidden="true">
  <img
    src={`${import.meta.env.BASE_URL}salbapagkain-logo.png`}
    alt=""
  />
</span>

<span className="brand-part brand-wordmark" aria-hidden="true">
  <img
    src={`${import.meta.env.BASE_URL}salbapagkain-logo.png`}
    alt=""
  />
</span>
          </a>

          <button className="logout-button" onClick={handleLogout}>
            Log out
          </button>
        </header>

        <section className="welcome-card">
          <span className="welcome-label">YOUR ACCOUNT</span>

          <h1>Welcome, {user.name}!</h1>

          <p>
            You are successfully signed in to SalbaPagkain.
          </p>

          <div className="role-tag">
            {roleNames[user.role] || user.role}
          </div>

          <p className="placeholder-message">
            Your role-specific dashboard will be built in the next steps.
          </p>
        </section>

        {error && <p className="error-message">{error}</p>}
      </main>
    )
  }

  // Show the login screen when nobody is logged in.
  return (
    <main className="site-shell">
      {isStaging && (
        <div className="staging-banner">
          DEVELOPMENT VERSION — DEV BRANCH
        </div>
      )}

      <header className="site-header">
  <span className="header-tagline">
    Surplus food. Shared hope.
  </span>
</header>

      <section className="login-layout">
        <div className="intro-panel">
          <a className="brand login-brand" href="/" aria-label="SalbaPagkain">
  <img
    className="brand-symbol-image"
    src={`${import.meta.env.BASE_URL}salbapagkain-emblem.png`}
    alt=""
  />

  <img
    className="brand-wordmark-image"
    src={`${import.meta.env.BASE_URL}salbapagkain-wordmark.png`}
    alt="SalbaPagkain - Surplus Food Rescue"
  />
</a>


          <h1>
            Good food deserves
            <span> another chance.</span>
          </h1>

          <p className="intro-description">
            Connect food donors with partner groups.
            Rescue surplus food and help feed more people.
          </p>

          <div className="demo-panel">
            <h2>Demo accounts</h2>
            <p className="demo-instruction">
              Choose an account to fill in the login form.
            </p>

            <div className="demo-list">
              {demoAccounts.map((account) => (
                <button
                  type="button"
                  className="demo-account"
                  key={account.role}
                  onClick={() => selectDemo(account)}
                >

                 <span className="demo-role-icon" aria-hidden="true">
  {account.role === 'Food Donor'
    ? '📦'
    : account.role === 'Partner Group'
      ? '👥'
      : '🛡️'}
</span>

                  <span className="demo-account-info">
                    <strong>{account.role}</strong>
                    <small>{account.purpose}</small>
                  </span>
                  <span className="demo-arrow">→</span>
                </button>
              ))}
            </div>

            <p className="demo-password">
              Demo password: <strong>password</strong>
            </p>
          </div>
        </div>

        <section className="login-card">
          <div className="login-heading">
            <span className="eyebrow">WELCOME BACK</span>
            <h2>Sign in to your account</h2>
            <p>Enter your account details to continue.</p>
          </div>

          <form onSubmit={handleLogin}>
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            {error && (
              <p className="error-message">{error}</p>
            )}

            <button
              className="login-button"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign in'}
              {!loading && <span>→</span>}
            </button>
          </form>

          <p className="login-note">
            Secure login powered by SalbaPagkain.
          </p>
        </section>
      </section>

      <footer className="site-footer">
        SalbaPagkain · Saving surplus food, one meal at a time.
      </footer>
    </main>
  )
}
