
import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'

function toInputDate(value) {
  return value ? String(value).replace(' ', 'T').slice(0, 16) : ''
}

function formatDate(value) {
  if (!value) return 'Not scheduled'

  const date = new Date(String(value).replace(' ', 'T'))

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString()
}

export default function DonorPickups() {
  const [pickups, setPickups] = useState([])
  const [drafts, setDrafts] = useState({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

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
      [id]: {
        ...current[id],
        [field]: value,
      },
    }))
  }

  // Schedule or update a pickup.
  async function handleSchedule(pickup) {
    const draft = drafts[pickup.id]

    if (!draft?.pickup_time) {
      setError('Please select a pickup date and time.')
      return
    }

    setBusyId(pickup.id)
    setError('')
    setNotice('')

    try {
      await api.post('pickups.php', {
        food_post_id: Number(pickup.food_post_id),
        pickup_time: `${draft.pickup_time.replace('T', ' ')}:00`,
        notes: draft.notes.trim(),
      })

      setNotice(`Pickup scheduled for ${pickup.item}.`)
      await loadPickups()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  // Update pickup status.
  async function handleStatus(pickup, status) {
    setBusyId(pickup.id)
    setError('')
    setNotice('')

    try {
      await api.put(`pickups.php?id=${pickup.id}`, {
        pickup_status: status,
      })

      setNotice(`Pickup marked as ${status}.`)
      await loadPickups()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  // Delete a pickup after its claim has been cancelled.
  async function handleDelete(pickup) {
    if (!window.confirm('Delete this cancelled pickup record?')) return

    setBusyId(pickup.id)
    setError('')

    try {
      await api.del(`pickups.php?id=${pickup.id}`)
      setNotice('Pickup record deleted.')
      await loadPickups()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className="posts-section pickup-manager">
      <div className="posts-toolbar">
        <div>
          <h2>Pickup management</h2>
          <p>Schedule and manage food collection with partner groups.</p>
        </div>
      </div>

      {error && <p className="error-message">{error}</p>}
      {notice && <p className="success-message">{notice}</p>}

      {loading ? (
        <p className="muted">Loading pickup records...</p>
      ) : pickups.length === 0 ? (
        <div className="empty-posts">
          <h3>No pickup records yet</h3>
          <p>Pickup records appear when partners claim your food.</p>
        </div>
      ) : (
        <div className="posts-grid">
          {pickups.map(pickup => {
            const draft = drafts[pickup.id] || {
              pickup_time: '',
              notes: '',
            }

            const closed = [
              'completed',
              'cancelled',
              'missed',
            ].includes(pickup.pickup_status)

            return (
              <article className="food-card" key={pickup.id}>
                <div className="food-card-top">
                  <span
                    className={`status-tag status-${pickup.pickup_status}`}
                  >
                    {pickup.pickup_status}
                  </span>

                  <span className="food-id">
                    Pickup #{pickup.id}
                  </span>
                </div>

                <h3>{pickup.item}</h3>

                <div className="food-details">
                  <p>
                    <strong>Partner:</strong> {pickup.partner_name}
                  </p>
                  <p>
                    <strong>Quantity:</strong> {pickup.quantity}
                  </p>
                  <p>
                    <strong>Pickup time:</strong>{' '}
                    {formatDate(pickup.pickup_time)}
                  </p>
                  <p>
                    <strong>Confirmed at:</strong>{' '}
                    {formatDate(pickup.confirmed_at)}
                  </p>
                </div>

                {!closed && (
                  <div className="pickup-fields">
                    <label htmlFor={`time-${pickup.id}`}>
                      Schedule pickup
                    </label>

                    <input
                      id={`time-${pickup.id}`}
                      type="datetime-local"
                      value={draft.pickup_time}
                      onChange={e =>
                        updateDraft(pickup.id, 'pickup_time', e.target.value)
                      }
                    />

                    <label htmlFor={`notes-${pickup.id}`}>
                      Pickup notes
                    </label>

                    <textarea
                      id={`notes-${pickup.id}`}
                      rows="2"
                      value={draft.notes}
                      onChange={e =>
                        updateDraft(pickup.id, 'notes', e.target.value)
                      }
                      placeholder="Add pickup instructions..."
                    />

                    <button
                      className="ghost-button"
                      disabled={busyId === pickup.id}
                      onClick={() => handleSchedule(pickup)}
                    >
                      Save schedule
                    </button>
                  </div>
                )}

                <div className="food-actions">
                  {pickup.pickup_status === 'pending' && (
                    <button
                      className="ghost-button"
                      disabled={busyId === pickup.id}
                      onClick={() => handleStatus(pickup, 'confirmed')}
                    >
                      Confirm pickup
                    </button>
                  )}

                  {pickup.pickup_status === 'confirmed' && (
                    <button
                      className="ghost-button"
                      disabled={busyId === pickup.id}
                      onClick={() => handleStatus(pickup, 'completed')}
                    >
                      Mark completed
                    </button>
                  )}

                  {pickup.pickup_status === 'cancelled' && (
                    <button
                      className="remove-button"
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
      )}
    </section>
  )
}
