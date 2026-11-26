'use client'

import Link from 'next/link'
import { Activity, ArrowDownRight, ArrowRight, Bot, Brain, Check, ChevronRight, Clock3, FileText, Plus, Search, ShieldCheck, Sparkles, Target, Wrench } from 'lucide-react'
import { MetricCard, PageFrame, Panel, StatusPill } from '@/components/workspace-ui'

const actions = [
  { title: 'Start a conversation', detail: 'Open your chat workspace', href: '/chat', icon: Bot },
  { title: 'Create a task', detail: 'Capture something to do', href: '/tasks', icon: Target },
  { title: 'Search knowledge', detail: 'Explore saved research', href: '/research', icon: Search },
]

export function DashboardHome() {
  return (
    <PageFrame eyebrow="YOUR COMMAND CENTER" title={<>Good morning, boss<span className="cyan">.</span></>} description="A clear view of what is moving, what is remembered, and what comes next." actions={<StatusPill tone="blue">PREVIEW WORKSPACE</StatusPill>}>
      <div className="dashboard-summary-grid">
        <MetricCard icon={Target} label="OPEN TASKS" value="03" detail="1 in progress" />
        <MetricCard icon={Brain} label="MEMORY NOTES" value="04" detail="Across 3 categories" />
        <MetricCard icon={FileText} label="RECENT FILES" value="04" detail="2 added this week" />
        <MetricCard icon={Activity} label="WORKSPACE" value="Ready" detail="Frontend preview" />
      </div>

      <div className="home-main-grid">
        <div className="home-column">
          <Panel eyebrow="IN MOTION" title="Active task" action={<Link className="text-button" href="/tasks">All tasks <ChevronRight size={14} /></Link>}>
            <div className="home-task-card">
              <div className="home-task-top"><span className="task-icon"><Search size={16} /></span><div><strong>Map out the next build</strong><small>Workspace setup · Updated recently</small></div><StatusPill tone="good">IN PROGRESS</StatusPill></div>
              <div className="progress-meta"><span>Progress</span><span>3 of 5 steps</span></div><div className="progress-track"><span /></div>
              <div className="home-task-steps"><span className="step done"><i><Check size={10} /></i>Review product direction</span><span className="step done"><i><Check size={10} /></i>Define navigation</span><span className="step current"><i />Build workspace pages</span></div>
              <Link className="task-link" href="/tasks">Open task details <ChevronRight size={14} /></Link>
            </div>
          </Panel>
          <Panel eyebrow="START HERE" title="Quick actions">
            <div className="home-actions-grid">{actions.map(({ title, detail, href, icon: Icon }) => <Link className="home-action-card" key={title} href={href}><span className="action-icon"><Icon size={17} /></span><strong>{title}</strong><small>{detail}</small><ArrowRight className="home-action-arrow" size={15} /></Link>)}</div>
          </Panel>
          <Panel eyebrow="RECENT ACTIVITY" title="Your workspace, lately" action={<StatusPill>DEMO DATA</StatusPill>}>
            <div className="activity-list"><div className="activity-item"><span className="activity-icon"><Check size={14} /></span><div><strong>Workspace navigation updated</strong><small>Today · Product</small></div><ArrowDownRight size={14} /></div><div className="activity-item"><span className="activity-icon"><Brain size={14} /></span><div><strong>A preference was added to memory</strong><small>Yesterday · Memory</small></div><ArrowDownRight size={14} /></div><div className="activity-item"><span className="activity-icon"><FileText size={14} /></span><div><strong>Project notes were reviewed</strong><small>Monday · Files</small></div><ArrowDownRight size={14} /></div></div>
          </Panel>
        </div>
        <div className="home-column">
          <Panel eyebrow="AT A GLANCE" title="System status">
            <div className="home-status-list"><div><span className="home-status-symbol"><Sparkles size={16} /></span><span><strong>AI provider</strong><small>Not connected</small></span><StatusPill>NOT SET UP</StatusPill></div><div><span className="home-status-symbol"><ShieldCheck size={16} /></span><span><strong>Permissions</strong><small>Default preview policy</small></span><StatusPill tone="blue">PREVIEW</StatusPill></div><div><span className="home-status-symbol"><Clock3 size={16} /></span><span><strong>Last activity</strong><small>Workspace opened today</small></span></div></div>
            <Link className="panel-footer-link" href="/settings">Review settings <ChevronRight size={14} /></Link>
          </Panel>
          <Panel eyebrow="GETTING TO KNOW YOU" title="Memory snapshot" action={<Link className="text-button" href="/memory">View all <ChevronRight size={14} /></Link>}>
            <div className="home-memory-note"><span className="memory-mark"><Brain size={15} /></span><p>You prefer thoughtful answers, a dark workspace, and getting straight to the point.</p></div><span className="home-memory-meta">PROFILE MEMORY <span>·</span> ADDED RECENTLY</span>
          </Panel>
          <Panel eyebrow="CAPABILITY FABRIC" title="Available tools">
            <div className="home-tool-preview"><span className="home-status-symbol"><Wrench size={16} /></span><span><strong>4 capability groups</strong><small>Browse tools and their current state</small></span><Link href="/tools" className="icon-button" aria-label="Browse tools"><ChevronRight size={16} /></Link></div>
            <div className="home-note">This is a frontend preview. Live AI, integrations, and persistent storage are not connected.</div>
          </Panel>
        </div>
      </div>
    </PageFrame>
  )
}
