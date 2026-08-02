'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { PawPrint, Send, Check, ExternalLink, Users } from 'lucide-react'
import DogLoader from '@/components/DogLoader'

export default function ConnectPage() {
  const { user, refresh } = useAuth()

  const [telegramChatId, setTelegramChatId] = useState('')
  const [groupId, setGroupId]               = useState('')
  const [xConnected, setXConnected]         = useState(false)
  const [saving, setSaving]                 = useState(false)
  const [savingGroup, setSavingGroup]       = useState(false)
  const [registering, setRegistering]       = useState(false)
  const [message, setMessage]               = useState('')
  const [error, setError]                   = useState('')

  const BOT_USERNAME = 'bingooaibot'

  useEffect(() => {
    if (!user) return
    setTelegramChatId(user.telegramChatId ?? '')
    fetch('/api/workspace')
      .then(r => r.json())
      .then(json => {
        setGroupId(json.data?.platforms?.telegram?.channelId ?? '')
      })
      .catch(() => {})
    fetch('/api/x/status')
      .then(r => r.json())
      .then(j => setXConnected(!!j.connected))
      .catch(() => {})
  }, [user])

  async function saveChatId() {
    setSaving(true)
    setMessage('')
    setError('')
    try {
      const res = await fetch('/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telegramChatId }),
      })
      if (!res.ok) throw new Error('Failed to save')
      await refresh()
      setMessage('Personal Chat ID saved.')
    } catch {
      setError('Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  async function saveGroup() {
    setSavingGroup(true)
    setMessage('')
    setError('')
    try {
      const res = await fetch('/api/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          'platforms.telegram.channelId': groupId.trim(),
          'platforms.telegram.enabled': !!groupId.trim(),
        }),
      })
      if (!res.ok) throw new Error('Failed to save')
      setMessage('Telegram group saved! Posts will auto-send here.')
    } catch {
      setError('Failed to save group settings')
    } finally {
      setSavingGroup(false)
    }
  }

  async function registerWebhook() {
    setRegistering(true)
    setMessage('')
    setError('')
    try {
      const res  = await fetch('/api/telegram/setup', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Failed')
      setMessage('Telegram webhook registered successfully.')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to register webhook')
    } finally {
      setRegistering(false)
    }
  }

  return (
    <div className="space-y-8 max-w-xl page-enter">
      <div>
        <h1 className="font-display font-800 text-3xl" style={{ color: 'var(--text)' }}>Pack Setup</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
          Connect your Telegram so Bingo can auto-post to your group on schedule.
        </p>
      </div>

      {message && <div className="alert-success flex items-center gap-2"><Check size={15} /> {message}</div>}
      {error   && <div className="alert-error">{error}</div>}

      {/* Telegram Group — auto-posting */}
      <div className="card space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
               style={{ background: 'rgba(14,165,233,0.15)' }}>
            <Users size={18} style={{ color: '#38bdf8' }} />
          </div>
          <div>
            <h2 className="font-display font-700 text-lg" style={{ color: 'var(--text)' }}>Telegram Group</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Auto-posts your approved content directly to the group
            </p>
          </div>
          {groupId && (
            <span className="ml-auto badge bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
              <Check size={10} className="mr-1" /> Connected
            </span>
          )}
        </div>

        <div className="rounded-xl p-4 space-y-2 text-sm"
             style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <p className="font-semibold" style={{ color: 'var(--text)' }}>How to get your group ID:</p>
          <ol className="space-y-1.5 list-decimal list-inside" style={{ color: 'var(--text-muted)' }}>
            <li>Forward any message from the group to <span className="font-semibold" style={{ color: 'var(--primary)' }}>@userinfobot</span> on Telegram</li>
            <li>It replies with the group ID — it starts with <code className="px-1.5 py-0.5 rounded text-xs" style={{ background: 'var(--border)' }}>-100...</code></li>
            <li>Paste it below and save</li>
          </ol>
        </div>

        <div>
          <label className="label">Group Chat ID</label>
          <input
            className="input"
            placeholder="e.g. -1003348513658"
            value={groupId}
            onChange={e => setGroupId(e.target.value)}
          />
        </div>

        <button onClick={saveGroup} disabled={savingGroup} className="btn-primary">
          {savingGroup
            ? <DogLoader label="Saving..." />
            : <><PawPrint size={14} /> Save Group</>}
        </button>
      </div>

      {/* Personal Telegram — X post drafts */}
      <div className="card space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
               style={{ background: 'rgba(14,165,233,0.15)' }}>
            <Send size={18} style={{ color: '#38bdf8' }} />
          </div>
          <div>
            <h2 className="font-display font-700 text-lg" style={{ color: 'var(--text)' }}>Personal Telegram</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Receives X post drafts in your Saved Messages
            </p>
          </div>
          {user?.telegramChatId && (
            <span className="ml-auto badge bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
              <Check size={10} className="mr-1" /> Connected
            </span>
          )}
        </div>

        <div className="rounded-xl p-4 space-y-2 text-sm"
             style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <p className="font-semibold" style={{ color: 'var(--text)' }}>Get your personal Chat ID:</p>
          <ol className="space-y-1.5 list-decimal list-inside" style={{ color: 'var(--text-muted)' }}>
            <li>
              Message{' '}
              <a href={`https://t.me/${BOT_USERNAME}`} target="_blank" rel="noreferrer"
                 className="font-semibold inline-flex items-center gap-1"
                 style={{ color: 'var(--primary)' }}>
                @{BOT_USERNAME} <ExternalLink size={11} />
              </a>
            </li>
            <li>Send <code className="px-1.5 py-0.5 rounded text-xs" style={{ background: 'var(--border)' }}>/start</code></li>
            <li>Copy the Chat ID it replies with</li>
          </ol>
        </div>

        <div>
          <label className="label">Your Personal Chat ID</label>
          <input
            className="input"
            placeholder="e.g. 123456789"
            value={telegramChatId}
            onChange={e => setTelegramChatId(e.target.value)}
          />
        </div>

        <div className="flex gap-3">
          <button onClick={saveChatId} disabled={saving} className="btn-primary">
            {saving
              ? <DogLoader label="Saving..." />
              : <><PawPrint size={14} /> Save Chat ID</>}
          </button>
          <button onClick={registerWebhook} disabled={registering} className="btn-secondary text-sm">
            {registering ? 'Registering...' : 'Register webhook (production)'}
          </button>
        </div>
      </div>

      {/* X / Twitter — auto-posting */}
      <div className="card space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-display font-800 text-sm"
               style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--text)' }}>
            X
          </div>
          <div>
            <h2 className="font-display font-700 text-lg" style={{ color: 'var(--text)' }}>X / Twitter</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Auto-posts directly to your delegated X account
            </p>
          </div>
          {xConnected && (
            <span className="ml-auto badge bg-emerald-500/20 text-emerald-300 border-emerald-500/30">
              <Check size={10} className="mr-1" /> Configured
            </span>
          )}
        </div>

        <div className="rounded-xl p-4 space-y-2 text-sm"
             style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <p className="font-semibold" style={{ color: 'var(--text)' }}>Get your X API credentials:</p>
          <ol className="space-y-1.5 list-decimal list-inside" style={{ color: 'var(--text-muted)' }}>
            <li>Go to <span className="font-semibold" style={{ color: 'var(--primary)' }}>developer.x.com</span> → sign in with the delegated account</li>
            <li>Create a project + app → set permissions to <strong>Read and Write</strong></li>
            <li>Generate <strong>API Key & Secret</strong> and <strong>Access Token & Secret</strong></li>
            <li>Paste all four values in your <code className="px-1.5 py-0.5 rounded text-xs" style={{ background: 'var(--border)' }}>.env.local</code> file</li>
          </ol>
          <div className="mt-3 rounded-lg p-3 text-xs font-mono" style={{ background: 'var(--border)' }}>
            X_API_KEY=...<br/>
            X_API_SECRET=...<br/>
            X_ACCESS_TOKEN=...<br/>
            X_ACCESS_SECRET=...
          </div>
          <p className="text-xs pt-1" style={{ color: 'var(--text-dim)' }}>
            These go in .env.local, not in the database. Restart the worker after adding them.
          </p>
        </div>

        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          The free X API tier allows up to 500 posts/month — enough for daily scheduling.
        </p>
      </div>
    </div>
  )
}

