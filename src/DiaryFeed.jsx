import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

function RainbowText({ text }) {
  return (
    <span className="rainbow-wrap">
      {[...text].map((char, i) => (
        <span
          key={i}
          className="rainbow-char"
          style={{ animationDelay: `${-(i * 0.15) % 2.5}s` }}
        >
          {char}
        </span>
      ))}
    </span>
  )
}

function safeHref(url) {
  if (!url) return null
  if (url.startsWith('/') || /^https?:\/\//i.test(url) || /^mailto:/i.test(url)) return url
  return null
}

// Lightweight safe Markdown + [r]...[/r] inline parser (replaces react-markdown + rehype-raw/parse5)
const INLINE_SOURCE =
  '\\[r\\]([\\s\\S]*?)\\[\\/r\\]|!\\[([^\\]]*)\\]\\(([^)\\s]+)\\)|\\[([^\\]]+)\\]\\(([^)\\s]+)\\)|\\*\\*([^*]+)\\*\\*|~~([^~]+)~~|`([^`]+)`|\\*([^*]+)\\*'

function renderInline(text, imgState) {
  const re = new RegExp(INLINE_SOURCE, 'g')
  const nodes = []
  let lastIdx = 0
  let key = 0
  let match

  while ((match = re.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index))
    }

    const [, rainbow, imgAlt, imgSrc, linkText, linkHref, bold, strike, code, italic] = match
    if (rainbow !== undefined) {
      nodes.push(<RainbowText key={key++} text={rainbow} />)
    } else if (imgSrc !== undefined) {
      const src = safeHref(imgSrc)
      if (src) {
        const isFirst = !imgState.seen
        imgState.seen = true
        nodes.push(
          <img
            key={key++}
            alt={imgAlt || ''}
            decoding="async"
            fetchPriority={isFirst ? 'high' : undefined}
            loading={isFirst ? 'eager' : 'lazy'}
            src={src}
          />
        )
      }
    } else if (linkHref !== undefined) {
      const href = safeHref(linkHref)
      if (href) {
        const external = /^https?:\/\//i.test(href)
        nodes.push(
          <a
            key={key++}
            href={href}
            rel={external ? 'noreferrer' : undefined}
            target={external ? '_blank' : undefined}
          >
            {renderInline(linkText, imgState)}
          </a>
        )
      } else {
        nodes.push(linkText)
      }
    } else if (bold !== undefined) {
      nodes.push(<strong key={key++}>{renderInline(bold, imgState)}</strong>)
    } else if (strike !== undefined) {
      nodes.push(<del key={key++}>{renderInline(strike, imgState)}</del>)
    } else if (code !== undefined) {
      nodes.push(<code key={key++}>{code}</code>)
    } else if (italic !== undefined) {
      nodes.push(<em key={key++}>{renderInline(italic, imgState)}</em>)
    }

    lastIdx = match.index + match[0].length
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx))
  }

  return nodes
}

function renderContent(raw, imgState) {
  const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  let i = 0
  let key = 0

  while (i < lines.length) {
    const line = lines[i].trim()
    if (!line) {
      i++
      continue
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      const Tag = `h${heading[1].length}`
      blocks.push(<Tag key={key++}>{renderInline(heading[2], imgState)}</Tag>)
      i++
      continue
    }

    if (line.startsWith('> ')) {
      const quoteLines = []
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2))
        i++
      }
      blocks.push(
        <blockquote key={key++}>
          {quoteLines.map((ql, idx) => (
            <p key={idx}>{renderInline(ql, imgState)}</p>
          ))}
        </blockquote>
      )
      continue
    }

    if (/^[-*]\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''))
        i++
      }
      blocks.push(
        <ul key={key++}>
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, imgState)}</li>
          ))}
        </ul>
      )
      continue
    }

    if (/^\d+\.\s+/.test(line)) {
      const items = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i++
      }
      blocks.push(
        <ol key={key++}>
          {items.map((it, idx) => (
            <li key={idx}>{renderInline(it, imgState)}</li>
          ))}
        </ol>
      )
      continue
    }

    blocks.push(<p key={key++}>{renderInline(line, imgState)}</p>)
    i++
  }

  return blocks.map((b, idx) => <Fragment key={idx}>{b}</Fragment>)
}

let cachedDiaryPromise = null
function loadDiary() {
  if (typeof window !== 'undefined' && window.__diaryPromise) {
    const p = window.__diaryPromise
    window.__diaryPromise = null
    cachedDiaryPromise = p.then((data) => {
      if (Array.isArray(data)) return data
      return fetch('/api/diary').then((r) => r.json()).then((d) => (Array.isArray(d) ? d : []))
    })
    return cachedDiaryPromise
  }
  if (!cachedDiaryPromise) {
    cachedDiaryPromise = fetch('/api/diary')
      .then((r) => r.json())
      .then((data) => (Array.isArray(data) ? data : []))
  }
  return cachedDiaryPromise
}

export default function DiaryFeed({ limit }) {
  const [entries, setEntries] = useState([])
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    let active = true
    loadDiary()
      .then((data) => {
        if (!active) return
        setEntries(data)
        setStatus('ready')
      })
      .catch(() => {
        if (active) setStatus('error')
      })
    return () => { active = false }
  }, [])

  if (status === 'loading') {
    return (
      <div className="diary-feed">
        <p className="diary-feed-empty">loading entries…</p>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="diary-feed">
        <p className="diary-feed-empty">could not load entries</p>
      </div>
    )
  }

  if (entries.length === 0) {
    return (
      <div className="diary-feed">
        <p className="diary-feed-empty">no entries yet</p>
      </div>
    )
  }

  const visible = limit ? entries.slice(0, limit) : entries
  const hasMore = limit && entries.length > limit
  const imgState = { seen: false }

  return (
    <div className="diary-feed">
      {visible.map((entry) => (
        <article className="diary-entry" key={entry.id}>
          <div className="diary-entry-meta">
            <time className="diary-entry-date">{entry.date}</time>
          </div>
          <h3 className="diary-entry-title">{entry.title}</h3>
          <div className="diary-entry-body diary-md">
            {renderContent(entry.content, imgState)}
          </div>
          {entry.listeningTo && (
            <p className="diary-entry-listening">listening to {entry.listeningTo}</p>
          )}
        </article>
      ))}
      {hasMore && (
        <Link className="diary-see-all" to="/diary">
          see all {entries.length} entries →
        </Link>
      )}
    </div>
  )
}
