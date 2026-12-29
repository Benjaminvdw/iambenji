import { useEffect, useState, useRef } from 'react'
import html2canvas from 'html2canvas'

// Colors for the exported share image. html2canvas renders off-screen,
// so the card keeps its styles inline instead of relying on CSS variables.
const SHARE_THEMES = {
  site: {
    label: 'Chrome LCD',
    bg: '#f7f8fa', fg: '#111319', fg2: '#474d5b', fg3: '#687080',
    accent: '#d42660', line: '#b9c0cb', radius: 3,
  },
  dark: {
    label: 'Obsidian',
    bg: '#0b0b0e', fg: '#f3f3f6', fg2: '#a1a1ab', fg3: '#676773',
    accent: '#e62e6b', line: 'rgba(255, 255, 255, 0.12)', radius: 3,
  },
  light: {
    label: 'Olive LCD',
    bg: '#d9e2c7', fg: '#171f11', fg2: '#435237', fg3: '#5a684d',
    accent: '#171f11', line: '#8e9a7d', radius: 3,
  },
}

const SERIF = '"UnifrakturMaguntia", Georgia, "Times New Roman", serif'
const BODY = '"Inter", Verdana, Geneva, Tahoma, sans-serif'
const MONO = '"IBM Plex Mono", "Courier New", ui-monospace, monospace'

function ScoreRing({ rating, color }) {
  const radius = 24
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (rating / 10) * circumference
  return (
    <div className="review-score" aria-label={`${rating} out of 10`} style={color ? { color } : undefined}>
      <svg width="56" height="56" aria-hidden="true">
        <circle cx="28" cy="28" r={radius} stroke="currentColor" strokeWidth="2" fill="none" opacity="0.2" />
        <circle
          cx="28" cy="28" r={radius}
          stroke="currentColor" strokeWidth="2" fill="none"
          strokeDasharray={circumference} strokeDashoffset={strokeDashoffset}
          strokeLinecap="round" transform="rotate(-90 28 28)"
        />
      </svg>
      <span aria-hidden="true">{rating}</span>
    </div>
  )
}

function ShareCard({ review, theme }) {
  const t = SHARE_THEMES[theme]
  return (
    <div style={{
      width: 400, boxSizing: 'border-box', padding: 24,
      background: t.bg, color: t.fg, border: `1px solid ${t.line}`, borderRadius: t.radius,
      fontFamily: BODY, display: 'flex', flexDirection: 'column', gap: 20,
    }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        {review.image && (
          <img
            src={review.image} alt="" crossOrigin="anonymous"
            style={{ width: 84, height: 84, objectFit: 'cover', border: `1px solid ${t.line}`, borderRadius: t.radius, flexShrink: 0 }}
          />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: SERIF, fontSize: 22, fontWeight: 400, lineHeight: 1.15 }}>{review.album}</div>
          <div style={{ fontSize: 13, color: t.fg2, marginTop: 4 }}>{review.artist}</div>
        </div>
        <div style={{ textAlign: 'right', fontFamily: MONO, flexShrink: 0 }}>
          <span style={{ fontSize: 24, fontWeight: 500, color: t.accent }}>{review.rating}</span>
          <span style={{ fontSize: 12, color: t.fg3 }}>/10</span>
        </div>
      </div>
      {review.description && (
        <div style={{ fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{review.description}</div>
      )}
      <div style={{
        borderTop: `1px dotted ${t.line}`, paddingTop: 12,
        display: 'flex', justifyContent: 'space-between',
        fontFamily: MONO, fontSize: 12, color: t.fg3,
      }}>
        <span>iambenji.net</span>
        <span>{review.date}</span>
      </div>
    </div>
  )
}

function ShareModal({ review, onClose }) {
  const [theme, setTheme] = useState('site')
  const [previewData, setPreviewData] = useState(null)
  const nodeRef = useRef(null)

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (!nodeRef.current) return
    let isCancelled = false
    const renderPreview = async () => {
      setPreviewData(null)
      await new Promise(r => setTimeout(r, 200)) // give images a tick to render
      if (isCancelled) return
      try {
        const canvas = await html2canvas(nodeRef.current, { backgroundColor: null, useCORS: true, scale: 2 })
        if (!isCancelled) setPreviewData(canvas.toDataURL('image/png'))
      } catch (err) {
        console.error(err)
      }
    }
    renderPreview()
    return () => { isCancelled = true }
  }, [theme, review])

  return (
    <div className="share-overlay" onClick={onClose}>
      <div
        aria-label="Share review"
        aria-modal="true"
        className="retro-panel share-window"
        onClick={e => e.stopPropagation()}
        role="dialog"
      >
        <div className="window-bar">
          <span>share_review.png</span>
          <button className="window-close" onClick={onClose} type="button">close</button>
        </div>

        <div className="share-body">
          <div className="segmented" role="group" aria-label="Card style">
            {Object.entries(SHARE_THEMES).map(([id, t]) => (
              <button aria-pressed={theme === id} key={id} onClick={() => setTheme(id)} type="button">
                {t.label}
              </button>
            ))}
          </div>

          {/* Hidden render target */}
          <div style={{ position: 'absolute', left: '-9999px', top: '-9999px' }}>
            <div ref={nodeRef}>
              <ShareCard review={review} theme={theme} />
            </div>
          </div>

          <div className="share-preview">
            {previewData ? <img alt="Share card preview" src={previewData} /> : <p>rendering…</p>}
          </div>

          <a
            aria-disabled={!previewData}
            className="share-save"
            download={`${review.album}-review.png`}
            href={previewData || undefined}
          >
            Save image
          </a>
        </div>
      </div>
    </div>
  )
}

export default function MusicReviewsFeed() {
  const [reviews, setReviews] = useState([])
  const [status, setStatus] = useState('loading')
  const [shareReview, setShareReview] = useState(null)

  useEffect(() => {
    fetch('/api/music-reviews')
      .then((r) => r.json())
      .then((data) => { setReviews(Array.isArray(data) ? data : []); setStatus('ready') })
      .catch(() => setStatus('error'))
  }, [])

  if (status === 'loading') return <div className="diary-feed"><p className="diary-feed-empty">loading reviews…</p></div>
  if (status === 'error') return <div className="diary-feed"><p className="diary-feed-empty">could not load reviews</p></div>
  if (reviews.length === 0) return <div className="diary-feed"><p className="diary-feed-empty">no reviews yet</p></div>

  return (
    <div className="diary-feed">
      {reviews.map((r) => (
        <article className="diary-entry" key={r.id}>
          <div className="diary-entry-meta">
            <time className="diary-entry-date">{r.date}</time>
            <button className="btn-small" onClick={() => setShareReview(r)} type="button">share</button>
          </div>

          <div className="review-head">
            {r.image && <img alt={r.album} className="review-cover" crossOrigin="anonymous" src={r.image} />}
            <div style={{ minWidth: 0 }}>
              <h3 className="diary-entry-title">{r.album}</h3>
              <p className="review-artist">{r.artist}</p>
            </div>
            <ScoreRing rating={r.rating} />
          </div>

          {r.description && <p className="review-text">{r.description}</p>}
        </article>
      ))}

      {shareReview && <ShareModal review={shareReview} onClose={() => setShareReview(null)} />}
    </div>
  )
}
