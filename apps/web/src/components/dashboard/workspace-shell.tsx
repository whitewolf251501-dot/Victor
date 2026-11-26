'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Bot, Brain, ChevronDown, ChevronRight, Command, Folder, Home, Search, Settings2, Target, Wrench, X } from 'lucide-react'

const navigation = [
  { label: 'Home', href: '/', icon: Home },
  { label: 'Chat', href: '/chat', icon: Bot },
  { label: 'Tasks', href: '/tasks', icon: Target },
  { label: 'Memory', href: '/memory', icon: Brain },
  { label: 'Files', href: '/files', icon: Folder },
  { label: 'Research', href: '/research', icon: Search },
  { label: 'Tools', href: '/tools', icon: Wrench },
  { label: 'Settings', href: '/settings', icon: Settings2 },
]

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [commandOpen, setCommandOpen] = useState(false)
  const [query, setQuery] = useState('')
  const filteredNavigation = useMemo(
    () => navigation.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase())),
    [query],
  )
  const current = navigation.find((item) => item.href === pathname) ?? navigation[0]

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="Victor Noctis home">
          <span className="brand-mark"><span>V</span></span>
          <span><strong>VICTOR</strong><small>NOCTIS INTELLIGENCE</small></span>
        </Link>
        <div className="workspace-label">WORKSPACE <ChevronDown size={13} /></div>
        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map(({ label, href, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
            return (
              <Link key={href} href={href} className={`nav-link ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
                <Icon size={17} strokeWidth={1.7} /><span>{label}</span>
              </Link>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="side-status"><span className="online-dot" /><span>Frontend preview</span><span className="status-pulse" /></div>
          <div className="profile-button"><span className="profile-avatar">V</span><span className="profile-copy"><strong>Boss</strong><small>Personal workspace</small></span></div>
        </div>
      </aside>

      <section className="main-column">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark small"><span>V</span></span>VICTOR</div>
          <div className="breadcrumb"><Link href="/">Workspace</Link><ChevronRight size={13} /><strong>{current.label}</strong></div>
          <div className="topbar-right">
            <span className="date-label">PERSONAL INTELLIGENCE</span><span className="top-separator" />
            <button className="icon-button" aria-label="Open page navigation" onClick={() => setCommandOpen(true)}><Command size={17} /></button>
            <Link className="icon-button" href="/settings" aria-label="Settings"><Settings2 size={17} /></Link>
            <span className="mini-avatar" aria-label="Boss profile">B</span>
          </div>
        </header>
        {children}
      </section>

      {commandOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCommandOpen(false) }}>
          <section className="command-modal" role="dialog" aria-modal="true" aria-labelledby="command-title">
            <div className="modal-head"><span className="modal-symbol"><Command size={17} /></span><div><h2 id="command-title">Go to a page</h2><p>Navigate Victor&apos;s workspace</p></div><button className="icon-button" aria-label="Close navigation" onClick={() => setCommandOpen(false)}><X size={17} /></button></div>
            <label className="command-search"><Search size={17} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pages..." aria-label="Search pages" onKeyDown={(event) => { if (event.key === 'Escape') setCommandOpen(false) }} /><kbd>ESC</kbd></label>
            <p className="command-label">WORKSPACE PAGES</p>
            <nav className="command-list" aria-label="Workspace pages">
              {filteredNavigation.map(({ label, href, icon: Icon }) => <Link key={href} href={href} onClick={() => setCommandOpen(false)}><Icon size={16} /><span>{label}</span><ChevronRight size={14} /></Link>)}
              {filteredNavigation.length === 0 && <span className="command-empty">No pages match that search.</span>}
            </nav>
            <div className="modal-foot"><span>Select a page to navigate</span><span><kbd>ESC</kbd> Close</span></div>
          </section>
        </div>
      )}
    </main>
  )
}
