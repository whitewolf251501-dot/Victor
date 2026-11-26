'use client'

import { FormEvent, useState } from 'react'
import { Bot, ChevronDown, Paperclip, Plus, Send, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import { PageFrame, Panel, StatusPill } from '@/components/workspace-ui'

type ChatMessage = { id: number; role: 'victor' | 'you' | 'note'; text: string; time: string }

const starterMessages: ChatMessage[] = [
  { id: 1, role: 'note', text: 'DEMO CONVERSATION · Live AI responses are not connected in this frontend preview.', time: 'NOW' },
  { id: 2, role: 'victor', text: 'Good to see you. What would you like to work on?', time: '9:42 AM' },
  { id: 3, role: 'you', text: 'Help me get organized for the week.', time: '9:43 AM' },
  { id: 4, role: 'victor', text: 'Start with the open tasks, then we can make room for anything new. I can keep the plan focused and easy to move through.', time: '9:43 AM' },
]

export function ChatPage() {
  const [messages, setMessages] = useState(starterMessages)
  const [draft, setDraft] = useState('')

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text) return
    const now = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    setMessages((current) => [...current, { id: Date.now(), role: 'you', text, time: now }, { id: Date.now() + 1, role: 'note', text: 'Preview only: connect the Victor backend to receive a live response.', time: 'PREVIEW' }])
    setDraft('')
  }

  return (
    <PageFrame eyebrow="CONVERSATION" title="Chat" description="A shared place for questions, plans, and follow-through." actions={<button className="secondary-button" type="button" onClick={() => setMessages([{ id: Date.now(), role: 'note', text: 'DEMO CONVERSATION · Live AI responses are not connected in this frontend preview.', time: 'NOW' }, { id: Date.now() + 1, role: 'victor', text: 'A fresh conversation is ready. What would you like to work on?', time: 'NOW' }])}><Plus size={15} /> New conversation</button>}>
      <div className="chat-layout">
        <Panel className="conversation-panel" title="Current conversation" eyebrow="PERSONAL · TODAY" action={<button className="select-button" type="button">Today <ChevronDown size={14} /></button>}>
          <div className="conversation-transcript" aria-live="polite">
            {messages.map((message) => message.role === 'note' ? <div className="conversation-note" key={message.id}><span><Sparkles size={13} /></span><p>{message.text}</p><small>{message.time}</small></div> : <article className={`conversation-message ${message.role}`} key={message.id}><span className="conversation-avatar">{message.role === 'victor' ? <Bot size={16} /> : <UserRound size={15} />}</span><div className="conversation-message-body"><div className="conversation-message-meta"><strong>{message.role === 'victor' ? 'Victor' : 'You'}</strong><time>{message.time}</time></div><p>{message.text}</p></div></article>)}
          </div>
          <form className="conversation-composer" onSubmit={sendMessage}><button type="button" className="composer-plus" aria-label="Attach a file"><Paperclip size={16} /></button><input aria-label="Write a message" placeholder="Message Victor..." value={draft} onChange={(event) => setDraft(event.target.value)} /><button type="submit" className="send-button" aria-label="Send message"><Send size={15} /></button></form>
          <div className="conversation-privacy"><ShieldCheck size={13} /> Frontend preview · messages reset when you leave this page</div>
        </Panel>
        <aside className="chat-aside">
          <Panel eyebrow="YOUR CONVERSATIONS" title="Recent threads"><div className="thread-list"><button className="thread-item selected"><span className="thread-symbol"><Bot size={15} /></span><span><strong>Weekly planning</strong><small>Today · 4 messages</small></span><i /></button><button className="thread-item"><span className="thread-symbol"><Sparkles size={15} /></span><span><strong>AI tools to explore</strong><small>Yesterday · 8 messages</small></span></button><button className="thread-item"><span className="thread-symbol"><ShieldCheck size={15} /></span><span><strong>Workspace setup</strong><small>Monday · 3 messages</small></span></button></div></Panel>
          <Panel eyebrow="SUGGESTED STARTERS" title="Pick up a thread"><div className="starter-list"><button type="button" onClick={() => setDraft('Help me plan my priorities for today.')}>Plan my priorities <span>↗</span></button><button type="button" onClick={() => setDraft('Summarize the notes I have saved.')}>Summarize my notes <span>↗</span></button><button type="button" onClick={() => setDraft('Help me break a big task into steps.')}>Break down a task <span>↗</span></button></div><StatusPill tone="warn">LIVE AI NOT CONNECTED</StatusPill></Panel>
        </aside>
      </div>
    </PageFrame>
  )
}
