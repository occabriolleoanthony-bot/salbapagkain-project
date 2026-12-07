import { useCallback, useEffect, useRef, useState } from 'react'

// Stores one short-lived notification for the current dashboard screen.
export default function useToast() {
  const [toast, setToast] = useState(null)
  const nextId = useRef(0)

  const showToast = useCallback((message, type = 'success') => {
    if (!message) return
    nextId.current += 1
    setToast({ id: nextId.current, message: String(message), type })
  }, [])

  const dismissToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    if (!toast) return undefined

    const timeoutId = window.setTimeout(() => {
      setToast(current => current?.id === toast.id ? null : current)
    }, 4200)

    return () => window.clearTimeout(timeoutId)
  }, [toast])

  return { toast, showToast, dismissToast }
}
