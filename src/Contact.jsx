import { useState } from 'react'
import { Link } from 'react-router-dom'

export default function Contact() {
  const [fields, setFields] = useState({ name: '', email: '', message: '' })
  const [status, setStatus] = useState('idle')

  const handleChange = (e) => {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setStatus('sending')

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      })
      if (!response.ok) throw new Error('Send failed')

      setStatus('sent')
      setFields({ name: '', email: '', message: '' })
    } catch {
      setStatus('error')
    }
  }

  return (
    <main className="min-h-screen overflow-hidden px-4 py-8 sm:px-6 lg:flex lg:items-start lg:px-8 lg:py-12">
      <section className="blog-shell relative z-10 mx-auto w-full max-w-2xl">
        <article className="retro-panel main-window">
          <div className="window-bar">
            <span>contact.html</span>
            <span className="window-bar-domain">iambenji.net</span>
          </div>

          <header className="blog-hero">
            <p className="eyebrow">get in touch</p>
            <h2>Email me</h2>
            <div className="ticker">
              <span>send a message // i'll get back to you</span>
            </div>
          </header>

          <div className="entry-card">
            {status === 'sent' ? (
              <div className="contact-success">
                <p className="small-label">message sent</p>
                <p>Thanks for reaching out — I'll get back to you soon.</p>
              </div>
            ) : (
              <form className="contact-form" onSubmit={handleSubmit}>
                <div className="contact-field">
                  <label htmlFor="name">name</label>
                  <input
                    id="name"
                    name="name"
                    onChange={handleChange}
                    placeholder="your name"
                    required
                    type="text"
                    value={fields.name}
                  />
                </div>

                <div className="contact-field">
                  <label htmlFor="email">email</label>
                  <input
                    id="email"
                    name="email"
                    onChange={handleChange}
                    placeholder="your@email.com"
                    required
                    type="email"
                    value={fields.email}
                  />
                </div>

                <div className="contact-field">
                  <label htmlFor="message">message</label>
                  <textarea
                    id="message"
                    name="message"
                    onChange={handleChange}
                    placeholder="say anything"
                    required
                    rows={6}
                    value={fields.message}
                  />
                </div>

                {status === 'error' && (
                  <p className="contact-error">something went wrong — try again</p>
                )}

                <button className="contact-submit" disabled={status === 'sending'} type="submit">
                  {status === 'sending' ? 'Sending…' : 'Send message'}
                </button>
              </form>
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
