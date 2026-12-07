import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import ConfirmDialog from './ConfirmDialog.jsx'
import useConfirmation from './useConfirmation.js'
import Toast from './Toast.jsx'
import useToast from './useToast.js'

function toInputDate(value) {
  return value ? String(value).replace(' ', 'T').slice(0, 16) : ''
}

function formatDate(value) {
  if (!value) return 'Not scheduled'
  const date = new Date(String(value).replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function StatusBadge({ status }) {
  return <span className={`suite-status suite-status-${status}`}>{status}</span>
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

export default function DonorPickups({ compact = false, onViewAll }) {
  const { confirmation, confirm, cancel, accept } = useConfirmation()
  const { toast, showToast, dismissToast } = useToast()
  const [pickups, setPickups] = useState([])
  const [drafts, setDrafts] = useState({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  const loadPickups = useCallback(async () => {
    try {
      const result = await api.get('pickups.php')
      const rows = result.data || []
      setPickups(rows)

      setDrafts(current => {
        const next = { ...current }
        rows.forEach(pickup => {
          if (!next[pickup.id]) {
            next[pickup.id] = {
              pickup_time: toInputDate(pickup.pickup_time),
              notes: pickup.notes || '',
            }
          }
        })
        return next
      })
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPickups()
  }, [loadPickups])

  function updateDraft(id, field, value) {
    setDrafts(current => ({
      ...current,
      [id]: { ...current[id], [field]: value },
    }))
  }

  // Schedule or update a pickup using the existing PHP endpoint.
  async function handleSchedule(pickup) {
    const draft = drafts[pickup.id]
    if (!draft?.pickup_time) {
      showToast('Please select a pickup date and time.', 'error')
      return
    }

    setBusyId(pickup.id)
    setError('')

    try {
      await api.post('pickups.php', {
        food_post_id: Number(pickup.food_post_id),
        pickup_time: `${draft.pickup_time.replace('T', ' ')}:00`,
        notes: draft.notes.trim(),
      })
      showToast(`Pickup scheduled for ${pickup.item}.`, 'success')
      await loadPickups()
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyId(null)
    }
  }

  // Update pickup status using the existing API operation.
  async function handleStatus(pickup, status) {
    setBusyId(pickup.id)
    setError('')

    try {
      await api.put(`pickups.php?id=${pickup.id}`, {
        pickup_status: status,
      })
      showToast(`Pickup marked as ${status}.`, 'success')
      await loadPickups()
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(pickup) {
    const confirmed = await confirm({
      title: 'Delete this pickup record?',
      message: `Delete the cancelled pickup record for ${pickup.item}? This action cannot be undone.`,
      confirmLabel: 'Delete record',
      cancelLabel: 'Keep record',
      variant: 'danger',
    })
    if (!confirmed) return

    setBusyId(pickup.id)
    setError('')

    try {
      await api.del(`pickups.php?id=${pickup.id}`)
      showToast('Pickup record deleted.', 'success')
      await loadPickups()
    } catch (e) {
      showToast(e.message, 'error')
    } finally {
      setBusyId(null)
    }
  }

  const visiblePickups = compact
    ? [...pickups]
        .sort((a, b) => {
          const priority = { pending: 0, confirmed: 1, missed: 2, completed: 3, cancelled: 4 }
          return (priority[a.pickup_status] ?? 5) - (priority[b.pickup_status] ?? 5)
        })
        .slice(0, 3)
    : pickups

  // The dashboard shows read-only pickup highlights. All scheduling and status
  // actions remain on the dedicated Pickups page below.
  if (compact) {
    return (
      <section className="suite-panel suite-pickup-panel suite-overview-panel">
        <div className="suite-panel-heading">
          <div>
            <h2><span className="suite-heading-symbol">♧</span> Pickup activity</h2>
            <p>Keep an eye on food collections that need attention.</p>
          </div>
          <button type="button" className="suite-text-link" onClick={onViewAll}>
            Manage <span aria-hidden="true">→</span>
          </button>
        </div>

        {error && <p className="error-message suite-alert">{error}</p>}

        {loading ? (
          <p className="suite-muted">Loading pickup activity...</p>
        ) : pickups.length === 0 ? (
          <div className="suite-empty-state compact-empty">
            <h3>No pickup activity yet</h3>
            <p>Pickup records will appear here when partners claim your food.</p>
          </div>
        ) : (
          <div className="suite-overview-list">
            {visiblePickups.map(pickup => (
              <article className="suite-overview-item suite-overview-pickup-item" key={pickup.id}>
                <div className="suite-food-thumb" aria-hidden="true">{foodEmoji(pickup.item)}</div>
                <div className="suite-overview-copy">
                  <h3>{pickup.item}</h3>
                  <p>Partner: {pickup.partner_name}</p>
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
    <section className="suite-panel suite-pickup-panel">
      <div className="suite-panel-heading suite-pickup-heading">
        <div>
          <h2><span className="suite-heading-symbol">♧</span> Pickup management</h2>
          <p>Schedule and manage food collection with partner groups.</p>
        </div>
      </div>

      {error && <p className="error-message suite-alert">{error}</p>}

      {loading ? (
        <p className="suite-muted">Loading pickup records...</p>
      ) : pickups.length === 0 ? (
        <div className="suite-empty-state">
          <span aria-hidden="true">♧</span>
          <h3>No pickup records yet</h3>
          <p>Pickup records appear when partners claim your food.</p>
        </div>
      ) : (
        <>
          <div className="suite-pickup-list">
          {visiblePickups.map(pickup => {
            const draft = drafts[pickup.id] || { pickup_time: '', notes: '' }
            const closed = ['completed', 'cancelled', 'missed'].includes(pickup.pickup_status)

            return (
              <article className="suite-pickup-card" key={pickup.id}>
                <div className="suite-pickup-summary">
                  <div className="suite-food-thumb suite-pickup-thumb" aria-hidden="true">
                    {foodEmoji(pickup.item)}
                  </div>
                  <div className="suite-pickup-item">
                    <h3>{pickup.item}</h3>
                    <p>Partner: <strong>{pickup.partner_name}</strong></p>
                    <p>Quantity: <strong>{pickup.quantity}</strong></p>
                  </div>
                  <div className="suite-pickup-facts">
                    <p><span aria-hidden="true">◷</span> <strong>Pickup time:</strong> {formatDate(pickup.pickup_time)}</p>
                    <p><span aria-hidden="true">✓</span> <strong>Confirmed at:</strong> {formatDate(pickup.confirmed_at)}</p>
                    <p><span aria-hidden="true">◉</span> <strong>Status:</strong> <StatusBadge status={pickup.pickup_status} /></p>
                  </div>
                </div>

                {!closed && (
                  <div className="suite-pickup-form">
                    <div className="suite-field-group">
                      <label htmlFor={`time-${pickup.id}`}>Schedule pickup</label>
                      <input
                        id={`time-${pickup.id}`}
                        type="datetime-local"
                        value={draft.pickup_time}
                        onChange={e => updateDraft(pickup.id, 'pickup_time', e.target.value)}
                      />
                    </div>
                    <div className="suite-field-group suite-notes-field">
                      <label htmlFor={`notes-${pickup.id}`}>Pickup notes</label>
                      <textarea
                        id={`notes-${pickup.id}`}
                        rows="2"
                        value={draft.notes}
                        onChange={e => updateDraft(pickup.id, 'notes', e.target.value)}
                        placeholder="Add pickup instructions..."
                      />
                    </div>
                  </div>
                )}

                <div className="suite-pickup-actions">
                  {!closed && (
                    <button
                      className="suite-button suite-button-primary"
                      disabled={busyId === pickup.id}
                      onClick={() => handleSchedule(pickup)}
                    >
                      {busyId === pickup.id ? 'Saving...' : '▣ Save schedule'}
                    </button>
                  )}
                  {pickup.pickup_status === 'pending' && (
                    <button
                      className="suite-button suite-button-soft"
                      disabled={busyId === pickup.id}
                      onClick={() => handleStatus(pickup, 'confirmed')}
                    >
                      ✓ Confirm pickup
                    </button>
                  )}
                  {pickup.pickup_status === 'confirmed' && (
                    <button
                      className="suite-button suite-button-soft"
                      disabled={busyId === pickup.id}
                      onClick={() => handleStatus(pickup, 'completed')}
                    >
                      ✓ Mark completed
                    </button>
                  )}
                  {pickup.pickup_status === 'cancelled' && (
                    <button
                      className="suite-button suite-button-danger"
                      disabled={busyId === pickup.id}
                      onClick={() => handleDelete(pickup)}
                    >
                      Delete record
                    </button>
                  )}
                </div>
              </article>
            )
          })}
          </div>
        </>
      )}
      <Toast toast={toast} onDismiss={dismissToast} />
      <ConfirmDialog
        open={Boolean(confirmation)}
        {...(confirmation || {})}
        onCancel={cancel}
        onConfirm={accept}
      />
    </section>
  )
}
