function NavIcon({ name }) {
  const common = {
    viewBox: '0 0 24 24',
    width: 20,
    height: 20,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  switch (name) {
    case 'home':
      return <svg {...common}><path d="m3 10 9-7 9 7" /><path d="M5 9.5V21h14V9.5M9 21v-7h6v7" /></svg>
    case 'package':
      return <svg {...common}><path d="m12 3 9 4.5v9L12 21l-9-4.5v-9L12 3Z" /><path d="m3.5 7.5 8.5 4.4 8.5-4.4M12 12v9M8 5l9 4.5" /></svg>
    case 'truck':
      return <svg {...common}><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z" /><circle cx="7.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></svg>
    case 'bookmark':
      return <svg {...common}><path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-3.8L6 21V4.5Z" /></svg>
    case 'users':
      return <svg {...common}><path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" /><circle cx="10" cy="8" r="3.5" /><path d="M17 4.7a3.5 3.5 0 0 1 0 6.7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35" /></svg>
    case 'user':
      return <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
    case 'logout':
      return <svg {...common}><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></svg>
    default:
      return null
  }
}

export default function DashboardHeader({ user, roleLabel, navItems, activeHref, onNavigate, onLogout }) {
  const homeHref = navItems[0]?.href || '#dashboard'

  function handleNavigation(event, href) {
    // Keep normal browser behavior for opening links in a new tab/window.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    onNavigate(href)
  }

  return (
    <header className="suite-topbar" id="top">
      <a
        className="suite-brand"
        href={homeHref}
        aria-label="SalbaPagkain dashboard"
        onClick={event => handleNavigation(event, homeHref)}
      >
        <img
          className="suite-brand-emblem"
          src={`${import.meta.env.BASE_URL}salbapagkain-emblem.png`}
          alt=""
        />
        <img
          className="suite-brand-wordmark"
          src={`${import.meta.env.BASE_URL}salbapagkain-wordmark.png`}
          alt="SalbaPagkain – Surplus Food Rescue"
        />
      </a>

      <nav className="suite-nav" aria-label="Dashboard navigation">
        {navItems.map(item => (
          <a
            key={item.href}
            href={item.href}
            className={activeHref === item.href ? 'is-active' : ''}
            aria-current={activeHref === item.href ? 'page' : undefined}
            onClick={event => handleNavigation(event, item.href)}
          >
            <NavIcon name={item.icon} />
            <span>{item.label}</span>
          </a>
        ))}
      </nav>

      <div className="suite-user-area">
        <div className="suite-user-icon"><NavIcon name="user" /></div>
        <div className="suite-user-copy">
          <strong>{user.name}</strong>
          <span>{roleLabel}</span>
        </div>
        <span className="suite-user-divider" aria-hidden="true" />
        <button className="suite-logout-button" onClick={onLogout}>
          <NavIcon name="logout" />
          <span>Log out</span>
        </button>
      </div>
    </header>
  )
}
