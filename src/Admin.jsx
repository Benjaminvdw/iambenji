import { useEffect, useRef, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import PostItBoard from './PostItBoard'

function useAdminPassword() {
  const [password, setPassword] = useState(() => sessionStorage.getItem('admin_pw') || '')
  const save = (pw) => { sessionStorage.setItem('admin_pw', pw); setPassword(pw) }
  const clear = () => { sessionStorage.removeItem('admin_pw'); setPassword('') }
  return [password, save, clear]
}

function authHeaders(password) {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${password}` }
}

async function compressImageForUpload(file, maxWidth = 1200) {
  if (!file || file.type === 'image/gif') return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82))
    if (blob && blob.size < file.size) {
      return new File([blob], file.name.replace(/\.[^.]+$/, '.webp'), { type: 'image/webp' })
    }
  } catch { }
  return file
}

function PasswordGate({ onAuth }) {
  const [input, setInput] = useState('')
  const [error, setError] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError(false)
    const res = await fetch('/api/auth-check', {
      method: 'POST',
      headers: authHeaders(input),
    })
    if (res.status === 401) { setError(true); return }
    onAuth(input)
  }

  return (
    <div className="admin-gate">
      <p className="small-label">admin access</p>
      <form className="admin-gate-form" onSubmit={submit}>
        <input
          autoFocus
          onChange={(e) => setInput(e.target.value)}
          placeholder="password"
          required
          type="password"
          value={input}
        />
        <button type="submit">enter</button>
      </form>
      {error && <p className="admin-error">wrong password</p>}
    </div>
  )
}

const FORMAT_BTNS = [
  { label: 'B',  title: 'Bold',          before: '**',   after: '**'   },
  { label: 'I',  title: 'Italic',         before: '*',    after: '*'    },
  { label: 'S',  title: 'Strikethrough',  before: '~~',   after: '~~'   },
  { label: '<>', title: 'Inline code',    before: '`',    after: '`'    },
  { label: '##', title: 'Heading',        before: '## ',  after: '',    line: true },
  { label: '❝',  title: 'Blockquote',    before: '> ',   after: '',    line: true },
  { label: '•',  title: 'Bullet list',   before: '- ',   after: '',    line: true },
  { label: 'rgb', title: 'Rainbow text',  before: '[r]',  after: '[/r]' },
]

function FormatToolbar({ contentRef, value, onChange, password }) {
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef(null)

  const handleImageFile = useCallback(async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    try {
      const optimized = await compressImageForUpload(file)
      const fd = new FormData()
      fd.append('image', optimized)
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${password}` },
        body: fd,
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        alert(err.error || 'Upload failed')
        return
      }
      const { url } = await res.json()
      const el = contentRef.current
      const pos = el ? el.selectionStart : value.length
      const insert = `![image](${url})`
      const newValue = value.slice(0, pos) + insert + value.slice(pos)
      onChange(newValue)
      requestAnimationFrame(() => {
        if (el) { el.focus(); el.setSelectionRange(pos + insert.length, pos + insert.length) }
      })
    } catch { alert('Upload failed') }
    setUploading(false)
    e.target.value = ''
  }, [contentRef, value, onChange, password])

  const apply = (before, after, line) => {
    const el = contentRef.current
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd

    let newValue, newStart, newEnd

    if (line) {
      const selected = value.slice(start, end)
      if (selected.includes('\n')) {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1
        const prefixed = value.slice(lineStart, end).split('\n').map((l) => before + l).join('\n')
        newValue = value.slice(0, lineStart) + prefixed + value.slice(end)
        newStart = start + before.length
        newEnd = start + prefixed.length
      } else {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1
        newValue = value.slice(0, lineStart) + before + value.slice(lineStart)
        newStart = start + before.length
        newEnd = end + before.length
      }
    } else {
      const sel = value.slice(start, end) || 'text'
      newValue = value.slice(0, start) + before + sel + after + value.slice(end)
      newStart = start + before.length
      newEnd = newStart + sel.length
    }

    onChange(newValue)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(newStart, newEnd)
    })
  }

  return (
    <div className="format-toolbar">
      {FORMAT_BTNS.map((btn) => (
        <button
          className="format-toolbar-btn"
          key={btn.label}
          onClick={() => apply(btn.before, btn.after, btn.line)}
          title={btn.title}
          type="button"
        >
          {btn.label}
        </button>
      ))}
      <span className="format-toolbar-sep" aria-hidden="true" />
      <input
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        onChange={handleImageFile}
        ref={fileInputRef}
        type="file"
      />
      <button
        className="format-toolbar-btn"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
        title="Insert image (PNG, JPEG, GIF — max 5 MB)"
        type="button"
      >
        {uploading ? '…' : 'img'}
      </button>
    </div>
  )
}

function DiaryAdmin({ password }) {
  const [entries, setEntries] = useState([])
  const [fields, setFields] = useState({ date: '', title: '', content: '', listeningTo: '' })
  const [submitStatus, setSubmitStatus] = useState('idle')
  const contentRef = useRef(null)

  useEffect(() => {
    fetch('/api/diary').then((r) => r.json()).then((d) => setEntries(Array.isArray(d) ? d : []))
  }, [])

  const handleChange = (e) => setFields((p) => ({ ...p, [e.target.name]: e.target.value }))
  const setContent = (val) => setFields((p) => ({ ...p, content: val }))

  const create = async (e) => {
    e.preventDefault()
    setSubmitStatus('sending')
    try {
      const res = await fetch('/api/diary', {
        method: 'POST',
        headers: authHeaders(password),
        body: JSON.stringify(fields),
      })
      if (!res.ok) throw new Error()
      const entry = await res.json()
      setEntries((p) => [entry, ...p])
      setFields({ date: '', title: '', content: '', listeningTo: '' })
      setSubmitStatus('idle')
    } catch { setSubmitStatus('error') }
  }

  const remove = async (id) => {
    await fetch('/api/diary', {
      method: 'DELETE',
      headers: authHeaders(password),
      body: JSON.stringify({ id }),
    })
    setEntries((p) => p.filter((e) => e.id !== id))
  }

  return (
    <div className="admin-panel">
      <div className="admin-panel-title">diary entries</div>

      <form className="admin-form" onSubmit={create}>
        <div className="admin-form-row">
          <div className="admin-field">
            <label>date</label>
            <input name="date" onChange={handleChange} placeholder="07.05.2026" required type="text" value={fields.date} />
          </div>
          <div className="admin-field">
            <label>listening to</label>
            <input name="listeningTo" onChange={handleChange} placeholder="Track - Artist" type="text" value={fields.listeningTo} />
          </div>
        </div>
        <div className="admin-field">
          <label>title</label>
          <input name="title" onChange={handleChange} placeholder="entry title" required type="text" value={fields.title} />
        </div>
        <div className="admin-field">
          <label>content</label>
          <FormatToolbar contentRef={contentRef} value={fields.content} onChange={setContent} password={password} />
          <textarea
            name="content"
            onChange={handleChange}
            placeholder="write your entry..."
            ref={contentRef}
            required
            rows={8}
            value={fields.content}
          />
        </div>
        {submitStatus === 'error' && <p className="admin-error">something went wrong</p>}
        <button className="admin-submit" disabled={submitStatus === 'sending'} type="submit">
          {submitStatus === 'sending' ? 'Posting…' : 'Post entry'}
        </button>
      </form>

      <div className="admin-list">
        {entries.map((e) => (
          <div className="admin-list-item" key={e.id}>
            <div>
              <span className="admin-list-date">{e.date}</span>
              <span className="admin-list-label">{e.title}</span>
            </div>
            <button className="admin-delete" onClick={() => remove(e.id)} type="button">delete</button>
          </div>
        ))}
        {entries.length === 0 && <p className="admin-empty">no entries yet</p>}
      </div>
    </div>
  )
}

function PostItsAdmin({ password }) {
  const [notes, setNotes] = useState([])

  useEffect(() => {
    fetch('/api/post-its').then((r) => r.json()).then((d) => setNotes(Array.isArray(d) ? d : []))
  }, [])

  const remove = async (id) => {
    await fetch('/api/post-its', {
      method: 'DELETE',
      headers: authHeaders(password),
      body: JSON.stringify({ id }),
    })
    setNotes((p) => p.filter((n) => n.id !== id))
  }

  return (
    <div className="admin-panel">
      <div className="admin-panel-title">post-its ({notes.length})</div>
      <div className="admin-list">
        {notes.map((n) => (
          <div className="admin-list-item" key={n.id}>
            <div>
              <span className="admin-list-label">{n.name}</span>
              <span className="admin-list-preview">{n.message}</span>
            </div>
            <button className="admin-delete" onClick={() => remove(n.id)} type="button">delete</button>
          </div>
        ))}
        {notes.length === 0 && <p className="admin-empty">no notes</p>}
      </div>
    </div>
  )
}

function PostItBoardAdmin({ password }) {
  return (
    <div className="admin-panel">
      <div className="admin-panel-title">post-its — arrange</div>
      <PostItBoard password={password} />
    </div>
  )
}

function MoodAdmin({ password }) {
  const [mood, setMood] = useState('')
  const [submitStatus, setSubmitStatus] = useState('idle')

  useEffect(() => {
    fetch('/api/mood')
      .then((r) => r.json())
      .then((d) => { if (d.mood) setMood(d.mood) })
  }, [])

  const save = async (e) => {
    e.preventDefault()
    setSubmitStatus('sending')
    try {
      const res = await fetch('/api/mood', {
        method: 'POST',
        headers: authHeaders(password),
        body: JSON.stringify({ mood }),
      })
      if (!res.ok) throw new Error()
      setSubmitStatus('saved')
      setTimeout(() => setSubmitStatus('idle'), 2000)
    } catch { setSubmitStatus('error') }
  }

  return (
    <div className="admin-panel">
      <div className="admin-panel-title">mood</div>
      <form className="admin-form" onSubmit={save}>
        <div className="admin-field">
          <label>current mood</label>
          <input
            maxLength={120}
            onChange={(e) => setMood(e.target.value)}
            placeholder="like sitting in a cafe on a friday night"
            required
            type="text"
            value={mood}
          />
        </div>
        {submitStatus === 'error' && <p className="admin-error">something went wrong</p>}
        <button className="admin-submit" disabled={submitStatus === 'sending'} type="submit">
          {submitStatus === 'saved' ? 'Saved' : submitStatus === 'sending' ? 'Saving…' : 'Update mood'}
        </button>
      </form>
    </div>
  )
}

function LinksAdmin({ password }) {
  const [links, setLinks] = useState([])
  const [fields, setFields] = useState({ label: '', href: '' })
  const [submitStatus, setSubmitStatus] = useState('idle')

  useEffect(() => {
    fetch('/api/links').then((r) => r.json()).then((d) => setLinks(Array.isArray(d) ? d : []))
  }, [])

  const handleChange = (e) => setFields((p) => ({ ...p, [e.target.name]: e.target.value }))

  const create = async (e) => {
    e.preventDefault()
    setSubmitStatus('sending')
    try {
      const res = await fetch('/api/links', {
        method: 'POST',
        headers: authHeaders(password),
        body: JSON.stringify(fields),
      })
      if (!res.ok) throw new Error()
      const link = await res.json()
      setLinks((p) => [...p, link])
      setFields({ label: '', href: '' })
      setSubmitStatus('idle')
    } catch { setSubmitStatus('error') }
  }

  const remove = async (id) => {
    await fetch('/api/links', {
      method: 'DELETE',
      headers: authHeaders(password),
      body: JSON.stringify({ id }),
    })
    setLinks((p) => p.filter((l) => l.id !== id))
  }

  return (
    <div className="admin-panel">
      <div className="admin-panel-title">links</div>

      <form className="admin-form" onSubmit={create}>
        <div className="admin-form-row">
          <div className="admin-field">
            <label>label</label>
            <input name="label" onChange={handleChange} placeholder="jjdebastos.com" required type="text" value={fields.label} />
          </div>
          <div className="admin-field">
            <label>url</label>
            <input name="href" onChange={handleChange} placeholder="https://..." required type="url" value={fields.href} />
          </div>
        </div>
        {submitStatus === 'error' && <p className="admin-error">something went wrong</p>}
        <button className="admin-submit" disabled={submitStatus === 'sending'} type="submit">
          {submitStatus === 'sending' ? 'Adding…' : 'Add link'}
        </button>
      </form>

      <div className="admin-list">
        {links.map((l) => (
          <div className="admin-list-item" key={l.id}>
            <div>
              <span className="admin-list-label">{l.label}</span>
              <span className="admin-list-preview">{l.href}</span>
            </div>
            <button className="admin-delete" onClick={() => remove(l.id)} type="button">delete</button>
          </div>
        ))}
        {links.length === 0 && <p className="admin-empty">no links yet</p>}
      </div>
    </div>
  )
}

function PinsAdmin({ password }) {
  const [pins, setPins] = useState([])

  useEffect(() => {
    fetch('/api/pins').then((r) => r.json()).then((d) => setPins(Array.isArray(d.pins) ? d.pins : []))
  }, [])

  const remove = async (id) => {
    await fetch('/api/pins', {
      method: 'DELETE',
      headers: authHeaders(password),
      body: JSON.stringify({ id }),
    })
    setPins((p) => p.filter((pin) => pin.id !== id))
  }

  return (
    <div className="admin-panel">
      <div className="admin-panel-title">globe pins ({pins.length})</div>
      <div className="admin-list">
        {pins.map((pin) => (
          <div className="admin-list-item" key={pin.id}>
            <div>
              <span className="admin-list-label">{pin.name}</span>
              <span className="admin-list-preview">{pin.track.title} — {pin.track.artist}</span>
            </div>
            <button className="admin-delete" onClick={() => remove(pin.id)} type="button">delete</button>
          </div>
        ))}
        {pins.length === 0 && <p className="admin-empty">no pins yet</p>}
      </div>
    </div>
  )
}

function ChalkboardAdmin({ password }) {
  const [entries, setEntries] = useState([])

  useEffect(() => {
    fetch('/api/chalkboard').then((r) => r.json()).then((d) => setEntries(Array.isArray(d) ? d : []))
  }, [])

  const remove = async (id) => {
    await fetch('/api/chalkboard', {
      method: 'DELETE',
      headers: authHeaders(password),
      body: JSON.stringify({ id }),
    })
    setEntries((p) => p.filter((e) => e.id !== id))
  }

  const clearAll = async () => {
    if (!window.confirm('Clear the entire chalkboard? This cannot be undone.')) return
    await fetch('/api/chalkboard', {
      method: 'DELETE',
      headers: authHeaders(password),
      body: JSON.stringify({}),
    })
    setEntries([])
  }

  return (
    <div className="admin-panel">
      <div className="admin-panel-title">chalkboard ({entries.length} drawings)</div>
      {entries.length > 0 && (
        <button className="admin-submit admin-danger" onClick={clearAll} type="button">Clear entire board</button>
      )}
      <div className="admin-list">
        {entries.map((e) => (
          <div className="admin-list-item" key={e.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              {e.imageData && (
                <img
                  alt=""
                  src={e.imageData}
                  style={{ width: 60, height: 34, objectFit: 'cover', border: '1px solid var(--border)', flexShrink: 0 }}
                />
              )}
              <div style={{ minWidth: 0 }}>
                <span className="admin-list-label">{e.name}</span>
                <span className="admin-list-preview">
                  {e.imageData ? `${e.w}×${e.h} @ (${e.x}, ${e.y})` : `${e.strokes?.length ?? 0} strokes`}
                </span>
              </div>
            </div>
            <button className="admin-delete" onClick={() => remove(e.id)} type="button">delete</button>
          </div>
        ))}
        {entries.length === 0 && <p className="admin-empty">board is empty</p>}
      </div>
    </div>
  )
}

function MusicReviewsAdmin({ password }) {
  const [reviews, setReviews] = useState([])
  const [fields, setFields] = useState({ artist: '', album: '', rating: '', description: '', image: '' })
  const [submitStatus, setSubmitStatus] = useState('idle')
  const [uploading, setUploading] = useState(false)
  
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  
  const fileInputRef = useRef(null)

  useEffect(() => {
    fetch('/api/music-reviews').then((r) => r.json()).then((d) => setReviews(Array.isArray(d) ? d : []))
  }, [])

  const handleChange = (e) => setFields((p) => ({ ...p, [e.target.name]: e.target.value }))

  const handleImageFile = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    try {
      const optimized = await compressImageForUpload(file, 800)
      const fd = new FormData()
      fd.append('image', optimized)
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${password}` },
        body: fd,
      })
      if (!res.ok) throw new Error()
      const { url } = await res.json()
      setFields((p) => ({ ...p, image: url }))
    } catch { alert('Upload failed') }
    setUploading(false)
    e.target.value = ''
  }

  const create = async (e) => {
    e.preventDefault()
    setSubmitStatus('sending')
    try {
      const res = await fetch('/api/music-reviews', {
        method: 'POST',
        headers: authHeaders(password),
        body: JSON.stringify(fields),
      })
      if (!res.ok) throw new Error()
      const entry = await res.json()
      setReviews((p) => [entry, ...p])
      setFields({ artist: '', album: '', rating: '', description: '', image: '' })
      setSubmitStatus('idle')
    } catch { setSubmitStatus('error') }
  }

  const remove = async (id) => {
    await fetch('/api/music-reviews', {
      method: 'DELETE',
      headers: authHeaders(password),
      body: JSON.stringify({ id }),
    })
    setReviews((p) => p.filter((e) => e.id !== id))
  }

  const handleSearch = async (e) => {
    e.preventDefault()
    if (!searchQuery.trim()) return
    setSearching(true)
    try {
      const res = await fetch(`/api/spotify-search?q=${encodeURIComponent(searchQuery)}`)
      const data = await res.json()
      if (data.tracks) setSearchResults(data.tracks)
    } catch { }
    setSearching(false)
  }

  const selectResult = (item) => {
    setFields((p) => ({
      ...p,
      artist: item.artist,
      album: item.album || item.title,
      image: item.image,
    }))
    setSearchResults([])
    setSearchQuery('')
  }

  return (
    <div className="admin-panel">
      <div className="admin-panel-title">music reviews</div>

      {/* Spotify Search Bar */}
      <form className="admin-form" onSubmit={handleSearch} style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="admin-field">
          <label>search spotify</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input 
              name="searchQuery" 
              onChange={(e) => setSearchQuery(e.target.value)} 
              placeholder="album or song name..." 
              type="text" 
              value={searchQuery} 
              style={{ flex: 1, minWidth: 0 }} 
            />
            <button className="admin-submit" disabled={searching} type="submit" >
              {searching ? 'Searching…' : 'Search'}
            </button>
          </div>
        </div>
        
        {searchResults.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, maxHeight: 300, overflowY: 'auto' }}>
            {searchResults.map((res, i) => (
              <div 
                key={i} 
                onClick={() => selectResult(res)}
                style={{ display: 'flex', gap: 12, padding: 8, backgroundColor: 'var(--panel-inset)', border: '1px solid var(--border)', cursor: 'pointer', alignItems: 'center' }}
              >
                {res.image && <img src={res.image} alt="" style={{ width: 40, height: 40, objectFit: 'cover', border: '1px solid var(--border)' }} />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{res.title}</div>
                  <div style={{ fontSize: '13px', color: 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {res.type === 'album' ? 'Album' : 'Song'} • {res.artist}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </form>

      <form className="admin-form" onSubmit={create}>
        <div className="admin-form-row">
          <div className="admin-field">
            <label>artist</label>
            <input name="artist" onChange={handleChange} placeholder="Artist Name" required type="text" value={fields.artist} />
          </div>
          <div className="admin-field">
            <label>album</label>
            <input name="album" onChange={handleChange} placeholder="Album Name" required type="text" value={fields.album} />
          </div>
        </div>
        <div className="admin-form-row">
          <div className="admin-field">
            <label>rating (1-10)</label>
            <input name="rating" onChange={handleChange} placeholder="9.4" required type="number" step="0.1" min="1" max="10" value={fields.rating} />
          </div>
          <div className="admin-field">
            <label>image url</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input name="image" onChange={handleChange} placeholder="/api/images/..." type="text" value={fields.image} style={{ flex: 1, minWidth: 0 }} />
              <input accept="image/png,image/jpeg,image/gif" hidden onChange={handleImageFile} ref={fileInputRef} type="file" />
              <button className="admin-submit" disabled={uploading} onClick={() => fileInputRef.current?.click()} type="button" >
                {uploading ? 'Uploading…' : 'Upload'}
              </button>
            </div>
          </div>
        </div>
        <div className="admin-field">
          <label>description</label>
          <textarea
            name="description"
            onChange={handleChange}
            placeholder="what do you think of this album?"
            required
            rows={4}
            value={fields.description}
          />
        </div>
        {submitStatus === 'error' && <p className="admin-error">something went wrong</p>}
        <button className="admin-submit" disabled={submitStatus === 'sending'} type="submit">
          {submitStatus === 'sending' ? 'Adding…' : 'Add review'}
        </button>
      </form>

      <div className="admin-list">
        {reviews.map((r) => (
          <div className="admin-list-item" key={r.id}>
            <div>
              <span className="admin-list-label">{r.album} by {r.artist}</span>
              <span className="admin-list-preview">{r.rating}/10</span>
            </div>
            <button className="admin-delete" onClick={() => remove(r.id)} type="button">delete</button>
          </div>
        ))}
        {reviews.length === 0 && <p className="admin-empty">no reviews yet</p>}
      </div>
    </div>
  )
}

export default function Admin() {
  const [password, savePassword, clearPassword] = useAdminPassword()
  const [authed, setAuthed] = useState(!!password)

  const onAuth = (pw) => { savePassword(pw); setAuthed(true) }
  const logout = () => { clearPassword(); setAuthed(false) }

  return (
    <main className="min-h-screen overflow-hidden px-4 py-8 sm:px-6 lg:flex lg:items-start lg:px-8 lg:py-12">
      <section className="blog-shell relative z-10 mx-auto w-full max-w-3xl">
        <article className="retro-panel main-window">
          <div className="window-bar">
            <span>admin.exe</span>
            <span className="window-bar-domain">iambenji.net</span>
          </div>

          <header className="blog-hero">
            <p className="eyebrow">restricted area</p>
            <h2>Admin</h2>
            <div className="ticker"><span>manage your site</span></div>
          </header>

          <div className="admin-body">
            {!authed ? (
              <PasswordGate onAuth={onAuth} />
            ) : (
              <>
                <DiaryAdmin password={password} />
                <MusicReviewsAdmin password={password} />
                <PostItBoardAdmin password={password} />
                <MoodAdmin password={password} />
                <LinksAdmin password={password} />
                <PostItsAdmin password={password} />
                <PinsAdmin password={password} />
                <ChalkboardAdmin password={password} />
                <div className="admin-footer">
                  <button className="admin-logout" onClick={logout} type="button">Log out</button>
                </div>
              </>
            )}
          </div>

          <div className="contact-back">
            <Link className="entry-link-button" to="/">← Back home</Link>
          </div>
        </article>
      </section>
    </main>
  )
}
