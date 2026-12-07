import { useCallback, useEffect, useState } from 'react'

/**
 * Small client-side page navigation for the role dashboards.
 * It uses the URL hash so refresh and browser Back/Forward keep the selected page,
 * but prevents the browser from scrolling to an in-page section.
 */
export default function useDashboardNavigation(navItems, defaultHref) {
  const allowedKey = navItems.map(item => item.href).join('|')

  const resolveHref = useCallback(() => {
    const allowed = allowedKey.split('|')
    return allowed.includes(window.location.hash)
      ? window.location.hash
      : defaultHref
  }, [allowedKey, defaultHref])

  const [activeHref, setActiveHref] = useState(resolveHref)

  useEffect(() => {
    const currentHref = resolveHref()
    window.scrollTo({ top: 0, behavior: 'auto' })

    // Normalize an old or role-incompatible hash to this dashboard's home page.
    if (window.location.hash !== currentHref) {
      const url = `${window.location.pathname}${window.location.search}${currentHref}`
      window.history.replaceState({ dashboardPage: currentHref }, '', url)
      setActiveHref(currentHref)
    }

    function syncFromHistory() {
      setActiveHref(resolveHref())
      window.scrollTo({ top: 0, behavior: 'auto' })
    }

    window.addEventListener('popstate', syncFromHistory)
    window.addEventListener('hashchange', syncFromHistory)

    return () => {
      window.removeEventListener('popstate', syncFromHistory)
      window.removeEventListener('hashchange', syncFromHistory)
    }
  }, [resolveHref])

  const navigateTo = useCallback((href) => {
    if (!allowedKey.split('|').includes(href)) return

    if (window.location.hash !== href) {
      const url = `${window.location.pathname}${window.location.search}${href}`
      window.history.pushState({ dashboardPage: href }, '', url)
    }

    setActiveHref(href)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [allowedKey])

  return { activeHref, navigateTo }
}
