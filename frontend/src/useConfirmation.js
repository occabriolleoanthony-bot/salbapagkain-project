import { useCallback, useEffect, useRef, useState } from 'react'

const defaultOptions = {
  title: 'Are you sure?',
  message: 'Please confirm that you want to continue.',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  variant: 'primary',
}

// Opens one reusable confirmation dialog and resolves to true or false.
export default function useConfirmation() {
  const [confirmation, setConfirmation] = useState(null)
  const resolveRef = useRef(null)

  const confirm = useCallback((options = {}) => {
    // Close any previous pending dialog safely before opening another one.
    if (resolveRef.current) {
      resolveRef.current(false)
      resolveRef.current = null
    }

    return new Promise(resolve => {
      resolveRef.current = resolve
      setConfirmation({ ...defaultOptions, ...options })
    })
  }, [])

  const settle = useCallback(result => {
    const resolve = resolveRef.current
    resolveRef.current = null
    setConfirmation(null)
    if (resolve) resolve(result)
  }, [])

  const cancel = useCallback(() => settle(false), [settle])
  const accept = useCallback(() => settle(true), [settle])

  useEffect(() => () => {
    if (resolveRef.current) resolveRef.current(false)
    resolveRef.current = null
  }, [])

  return { confirmation, confirm, cancel, accept }
}
