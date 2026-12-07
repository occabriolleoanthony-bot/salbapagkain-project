export default function Toast({ toast, onDismiss }) {
  if (!toast) return null

  const isError = toast.type === 'error'

  return (
    <div className={`suite-toast suite-toast-${isError ? 'error' : 'success'}`}>
      <span className="suite-toast-icon" aria-hidden="true">
        {isError ? '!' : '✓'}
      </span>
      <p>{toast.message}</p>
      <button type="button" onClick={onDismiss} aria-label="Dismiss notification">
        ×
      </button>
    </div>
  )
}
