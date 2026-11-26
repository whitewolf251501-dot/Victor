'use client'

import { useState } from 'react'
import { Bell, Check, ChevronRight, Globe2, KeyRound, Languages, Monitor, Moon, ShieldCheck, Sparkles, Volume2 } from 'lucide-react'
import { PageFrame, Panel, StatusPill } from '@/components/workspace-ui'

const initialPreferences = { notifications: true, darkWorkspace: true, voice: false }

export function SettingsPage() {
  const [preferences, setPreferences] = useState(initialPreferences)
  const [language, setLanguage] = useState('English')
  const [saved, setSaved] = useState(false)

  function toggle(key: keyof typeof preferences) {
    setPreferences((current) => ({ ...current, [key]: !current[key] }))
    setSaved(false)
  }

  return (
    <PageFrame eyebrow="CONTROL ROOM" title="Settings" description="Shape your workspace and review what is — and is not — connected.">
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections"><a href="#preferences" className="selected"><Monitor size={15} /> Preferences</a><a href="#integrations"><KeyRound size={15} /> Integrations</a><a href="#privacy"><ShieldCheck size={15} /> Privacy & permissions</a></nav>
        <div className="settings-content">
          <Panel id="preferences" className="settings-panel" eyebrow="YOUR WORKSPACE" title="Preferences" action={<StatusPill>PAGE PREVIEW</StatusPill>}>
            <div className="settings-row"><span className="settings-icon"><Moon size={16} /></span><div><strong>Dark workspace</strong><small>Use the focused dark interface.</small></div><button className={`switch ${preferences.darkWorkspace ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.darkWorkspace} aria-label="Toggle dark workspace" onClick={() => toggle('darkWorkspace')}><i /></button></div>
            <div className="settings-row"><span className="settings-icon"><Bell size={16} /></span><div><strong>Notifications</strong><small>Show reminders and task updates.</small></div><button className={`switch ${preferences.notifications ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.notifications} aria-label="Toggle notifications" onClick={() => toggle('notifications')}><i /></button></div>
            <div className="settings-row"><span className="settings-icon"><Volume2 size={16} /></span><div><strong>Voice responses</strong><small>Speak replies when voice mode is connected.</small></div><button className={`switch ${preferences.voice ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.voice} aria-label="Toggle voice responses" onClick={() => toggle('voice')}><i /></button></div>
            <label className="settings-row settings-select-row"><span className="settings-icon"><Languages size={16} /></span><span><strong>Language</strong><small>Preferred language for the workspace.</small></span><select value={language} onChange={(event) => { setLanguage(event.target.value); setSaved(false) }} aria-label="Workspace language"><option>English</option><option>Hinglish</option><option>Gujarati</option></select></label>
            <div className="settings-save-row"><span>{saved && <><Check size={14} /> Preferences updated in this session.</>}</span><button className="primary-button" type="button" onClick={() => setSaved(true)}>Save preferences</button></div>
          </Panel>

          <Panel id="integrations" className="settings-panel" eyebrow="CONNECTED SERVICES" title="Integrations" action={<StatusPill tone="warn">NOT CONFIGURED</StatusPill>}>
            <div className="integration-intro"><span className="settings-icon"><Sparkles size={16} /></span><p>Connect an AI provider and services to enable live capabilities. This frontend preview does not send or save credentials.</p></div>
            <article className="integration-card"><span className="integration-logo gemini-mark"><Sparkles size={17} /></span><div><strong>Google Gemini</strong><small>AI provider · Not connected</small></div><button className="secondary-button" type="button" disabled aria-label="Gemini setup is not connected">Set up <ChevronRight size={14} /></button></article>
            <article className="integration-card"><span className="integration-logo"><Globe2 size={17} /></span><div><strong>Web search</strong><small>Knowledge source · Not connected</small></div><button className="secondary-button" type="button" disabled>Set up <ChevronRight size={14} /></button></article>
            <article className="integration-card"><span className="integration-logo"><KeyRound size={17} /></span><div><strong>Supabase</strong><small>Memory and storage · Not connected</small></div><button className="secondary-button" type="button" disabled>Set up <ChevronRight size={14} /></button></article>
            <div className="settings-hint"><ShieldCheck size={15} /><span>Credential setup requires the secure backend flow; do not enter API keys in this preview.</span></div>
          </Panel>

          <Panel id="privacy" className="settings-panel" eyebrow="TRUST & CONTROL" title="Privacy and permissions">
            <div className="permission-summary"><span className="permission-lock"><ShieldCheck size={18} /></span><div><strong>Preview policy active</strong><p>Actions are not connected to external services. No permissions are being granted from this interface.</p></div><StatusPill tone="blue">L0 · OBSERVE</StatusPill></div>
            <button className="settings-link" type="button">Review permission levels <ChevronRight size={15} /></button>
          </Panel>
        </div>
      </div>
    </PageFrame>
  )
}
