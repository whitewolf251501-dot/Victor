import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function PageFrame({ eyebrow, title, description, actions, children }: { eyebrow: string; title: ReactNode; description: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="workspace-content">
      <header className="page-heading">
        <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>
        {actions && <div className="page-heading-actions">{actions}</div>}
      </header>
      {children}
      <footer className="footer"><span>VICTOR NOCTIS <span className="footer-dot">·</span> PERSONAL INTELLIGENCE</span><span className="footer-right">SYSTEMS ONLINE</span></footer>
    </div>
  )
}

export function Panel({ id, title, eyebrow, action, className = '', children }: { id?: string; title?: string; eyebrow?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return <section id={id} className={`panel workspace-panel ${className}`}>
    {(title || eyebrow || action) && <header className="workspace-panel-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}{title && <h2>{title}</h2>}</div>{action}</header>}
    {children}
  </section>
}

export function StatusPill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'blue' }) {
  return <span className={`status-pill status-${tone}`}><i />{children}</span>
}

export function MetricCard({ icon: Icon, label, value, detail }: { icon: LucideIcon; label: string; value: string; detail: string }) {
  return <article className="metric-card"><span className="metric-card-icon"><Icon size={16} /></span><div><span className="metric-card-label">{label}</span><strong>{value}</strong><small>{detail}</small></div></article>
}

export function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return <div className="empty-state"><span><Icon size={20} /></span><strong>{title}</strong><p>{description}</p></div>
}
