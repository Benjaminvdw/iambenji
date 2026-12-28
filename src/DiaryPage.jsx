import { Link } from 'react-router-dom'
import DiaryFeed from './DiaryFeed'

export default function DiaryPage() {
  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="relative z-10 mx-auto w-full max-w-2xl">
        <div className="retro-panel">
          <div className="window-bar">
            <span>diary.html</span>
            <span className="window-bar-domain">iambenji.net</span>
          </div>
          <header className="blog-hero">
            <p className="eyebrow">all entries</p>
            <h2>Diary</h2>
            <div className="ticker"><span>every thought that made it to the page</span></div>
          </header>
          <DiaryFeed />
        </div>
        <Link className="diary-back-link" to="/">← back home</Link>
      </div>
    </main>
  )
}
