'use client'

import { useState, useEffect, useCallback } from 'react'
import { formatDate, formatTime, getStatusColor } from '@/lib/utils'
import {
  PawPrint, Plus, Check, Trash2, Pencil, X as XIcon,
  CalendarDays, Copy, Zap,
} from 'lucide-react'
import { format, addDays } from 'date-fns'
import DogLoader from '@/components/DogLoader'

type Pillar = 'educational' | 'engagement' | 'ragebait' | 'value'

const PILLAR_COLORS: Record<Pillar, string> = {
  educational: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  engagement:  'bg-violet-500/20 text-violet-300 border-violet-500/30',
  ragebait:    'bg-rose-500/20 text-rose-300 border-rose-500/30',
  value:       'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
}

const ALL_PILLARS: { id: Pillar; label: string }[] = [
  { id: 'educational', label: 'Educational' },
  { id: 'engagement',  label: 'Engagement' },
  { id: 'ragebait',    label: 'Ragebait' },
  { id: 'value',       label: 'Value' },
]

interface Post {
  _id: string
  platform: string
  topic: string
  contentBrief: string
  contentPillar?: Pillar
  imagePrompt?: string
  caption?: string
  scheduledAt: string
  status: string
}

interface CalendarWeek {
  _id: string
  weekStart: string
  weekEnd: string
  status: string
  overallStrategy: string
}

export default function CalendarPage() {
  const [calendars, setCalendars]         = useState<CalendarWeek[]>([])
  const [selected, setSelected]           = useState<string | null>(null)
  const [posts, setPosts]                 = useState<Post[]>([])
  const [loading, setLoading]             = useState(true)
  const [generating, setGenerating]       = useState(false)
  const [approving, setApproving]         = useState(false)
  const [error, setError]                 = useState('')
  const [showGenModal, setShowGenModal]   = useState(false)
  const [editPost, setEditPost]           = useState<Post | null>(null)

  // Caption state per post
  const [captionLoading, setCaptionLoading] = useState<string | null>(null)
  const [captions, setCaptions]             = useState<Record<string, string>>({})
  const [copied, setCopied]                 = useState<string | null>(null)

  // Generate modal state
  const today    = format(new Date(), 'yyyy-MM-dd')
  const nextWeek = format(addDays(new Date(), 6), 'yyyy-MM-dd')
  const [startDate, setStartDate]   = useState(today)
  const [endDate, setEndDate]       = useState(nextWeek)
  const [postsPerDay, setPostsPerDay] = useState(1)
  const [postTimes, setPostTimes]   = useState(['10:00', '18:00', '21:00'])
  const [selectedPillars, setSelectedPillars] = useState<Pillar[]>(['educational','engagement','value','ragebait'])
  const [voiceType, setVoiceType]             = useState<'personal' | 'brand' | null>(null)
  const [wordLimit, setWordLimit]             = useState(120)
  const [platform, setPlatform]               = useState<'x' | 'telegram' | 'discord'>('telegram')

  // Manual post state
  const [showManualModal, setShowManualModal] = useState(false)
  const [manualPlatform, setManualPlatform]   = useState<'x' | 'telegram' | 'discord'>('telegram')
  const [manualDate, setManualDate]           = useState('')
  const [manualTime, setManualTime]           = useState('10:00')
  const [manualCaption, setManualCaption]     = useState('')
  const [manualImage, setManualImage]         = useState<string | null>(null)
  const [savingManual, setSavingManual]       = useState(false)

  const loadCalendars = useCallback(async () => {
    const res  = await fetch('/api/calendar')
    const json = await res.json()
    const list: CalendarWeek[] = json.data ?? []
    setCalendars(list)
    if (list.length > 0 && !selected) {
      const stored = sessionStorage.getItem('selectedCalendarId')
      sessionStorage.removeItem('selectedCalendarId')
      const found = stored && list.find(c => c._id === stored)
      setSelected(found ? stored : list[0]._id)
    }
    setLoading(false)
  }, [selected])

  const loadPosts = useCallback(async (id: string) => {
    const res  = await fetch(`/api/calendar/${id}`)
    const json = await res.json()
    const fetched: Post[] = json.data?.posts ?? []
    setPosts(fetched)
    // Restore any already-generated captions
    const map: Record<string, string> = {}
    fetched.forEach(p => { if (p.caption) map[p._id] = p.caption })
    setCaptions(prev => ({ ...prev, ...map }))
  }, [])

  useEffect(() => { loadCalendars() }, [loadCalendars])
  useEffect(() => { if (selected) loadPosts(selected) }, [selected, loadPosts])

  const selectedCal = calendars.find(c => c._id === selected)

  function updateTime(index: number, value: string) {
    setPostTimes(prev => prev.map((t, i) => i === index ? value : t))
  }

  function togglePillar(p: Pillar) {
    setSelectedPillars(prev =>
      prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p]
    )
  }

  async function generateCalendar() {
    if (!voiceType) { setError('Please select account type first'); return }
    if (selectedPillars.length === 0) { setError('Select at least one content pillar'); return }
    setGenerating(true); setError(''); setShowGenModal(false)
    try {
      const res  = await fetch('/api/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startDate, endDate,
          postTimes: postTimes.slice(0, postsPerDay),
          postsPerDay,
          pillars: selectedPillars,
          voiceType,
          wordLimit,
          platform,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Failed')
      await loadCalendars()
      setSelected(json.data.calendar._id)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to generate')
    } finally {
      setGenerating(false)
    }
  }

  function handleImageFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => setManualImage(reader.result as string)
    reader.readAsDataURL(file)
  }

  async function saveManualPost() {
    if (!manualCaption.trim()) { setError('Caption is required'); return }
    if (!manualDate) { setError('Select a date'); return }
    setSavingManual(true); setError('')
    try {
      const scheduledAt = new Date(`${manualDate}T${manualTime}:00`)
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: manualPlatform,
          scheduledAt: scheduledAt.toISOString(),
          caption: manualCaption,
          imageData: manualImage,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Failed')
      setShowManualModal(false)
      setManualCaption(''); setManualImage(null); setManualDate('')
      await loadCalendars()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to save post')
    } finally { setSavingManual(false) }
  }

  async function approveCalendar() {
    if (!selected) return
    setApproving(true); setError('')
    try {
      const res  = await fetch(`/api/calendar/${selected}/approve`, { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? 'Failed')
      await loadCalendars()
      await loadPosts(selected)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to approve')
    } finally { setApproving(false) }
  }

  async function deleteCalendar(id: string) {
    if (!confirm('Delete this calendar and all its posts?')) return
    await fetch(`/api/calendar/${id}`, { method: 'DELETE' })
    setCalendars(prev => prev.filter(c => c._id !== id))
    if (selected === id) setSelected(calendars.filter(c => c._id !== id)[0]?._id ?? null)
  }

  async function generateCaption(postId: string) {
    setCaptionLoading(postId)
    try {
      const res  = await fetch(`/api/posts/${postId}/caption`, { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error)
      setCaptions(prev => ({ ...prev, [postId]: json.data.caption }))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to generate caption')
    } finally { setCaptionLoading(null) }
  }

  async function copyText(text: string, key: string) {
    await navigator.clipboard.writeText(text)
    setCopied(key)
    setTimeout(() => setCopied(null), 2000)
  }

  async function savePostEdit() {
    if (!editPost) return
    await fetch(`/api/posts/${editPost._id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: editPost.topic,
        contentBrief: editPost.contentBrief,
        imagePrompt: editPost.imagePrompt,
        scheduledAt: editPost.scheduledAt,
      }),
    })
    setEditPost(null)
    if (selected) loadPosts(selected)
  }

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-64 gap-3">
      <PawPrint size={30} className="animate-paw-bounce" style={{ color: 'var(--primary)' }} />
      <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Fetching your calendars...</p>
    </div>
  )

  return (
    <div className="space-y-5 md:space-y-6 page-enter">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-800 text-3xl" style={{ color: 'var(--text)' }}>Content Calendar</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>Plan, preview captions, and approve your X posts.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowManualModal(true)} className="btn-secondary text-sm">
            <Plus size={14} /> Add post
          </button>
          <button onClick={() => { setVoiceType(null); setShowGenModal(true) }} className="btn-primary" disabled={generating}>
            {generating ? <DogLoader label="Generating..." /> : <><Plus size={14} /> New calendar</>}
          </button>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {/* ── Generate modal ── */}
      {showGenModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowGenModal(false)}>
          <div className="modal-sheet space-y-5">
            <div className="flex items-center justify-between sticky top-0 pb-3 -mx-1 px-1"
                 style={{ background: 'var(--bg-card)', zIndex: 1 }}>
              <h2 className="font-display font-700 text-xl" style={{ color: 'var(--text)' }}>Generate calendar</h2>
              <button onClick={() => setShowGenModal(false)} style={{ color: 'var(--text-muted)' }}><XIcon size={18} /></button>
            </div>

            {/* Account type — must pick first */}
            <div>
              <label className="label">Account type</label>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'personal', label: 'Personal', sub: 'I / me / my' },
                  { id: 'brand',    label: 'Brand / Company', sub: 'We / our / us' },
                ] as const).map(v => (
                  <button
                    key={v.id}
                    onClick={() => setVoiceType(v.id)}
                    className="text-left px-4 py-3 rounded-xl border transition-all"
                    style={{
                      background:  voiceType === v.id ? 'rgba(245,158,11,0.15)' : 'var(--bg)',
                      borderColor: voiceType === v.id ? 'rgba(245,158,11,0.6)'  : 'var(--border)',
                      color:       voiceType === v.id ? 'var(--primary)'         : 'var(--text-muted)',
                    }}
                  >
                    <div className="font-semibold text-sm">{v.label}</div>
                    <div className="text-xs mt-0.5 opacity-70">{v.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Platform */}
            <div>
              <label className="label">Platform</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'telegram', label: 'Telegram', sub: 'Group auto-post' },
                  { id: 'x',        label: 'X / Twitter', sub: 'Auto-tweet' },
                  { id: 'discord',  label: 'Discord', sub: 'Channel post' },
                ] as const).map(v => (
                  <button
                    key={v.id}
                    onClick={() => setPlatform(v.id)}
                    className="text-left px-3 py-3 rounded-xl border transition-all"
                    style={{
                      background:  platform === v.id ? 'rgba(245,158,11,0.15)' : 'var(--bg)',
                      borderColor: platform === v.id ? 'rgba(245,158,11,0.6)'  : 'var(--border)',
                      color:       platform === v.id ? 'var(--primary)'         : 'var(--text-muted)',
                    }}
                  >
                    <div className="font-semibold text-sm">{v.label}</div>
                    <div className="text-xs mt-0.5 opacity-70">{v.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Date range */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Start date</label>
                <input type="date" className="input" value={startDate} onChange={e => setStartDate(e.target.value)} />
              </div>
              <div>
                <label className="label">End date</label>
                <input type="date" className="input" value={endDate} onChange={e => setEndDate(e.target.value)} />
              </div>
            </div>

            {/* Posts per day */}
            <div>
              <label className="label">Posts per day</label>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map(n => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => setPostsPerDay(n)}
                    className="py-3 rounded-xl text-sm font-semibold border transition-all"
                    style={{
                      background:  postsPerDay === n ? 'rgba(245,158,11,0.2)' : 'var(--bg)',
                      borderColor: postsPerDay === n ? 'var(--primary)'        : 'var(--border)',
                      color:       postsPerDay === n ? 'var(--primary)'        : 'var(--text-muted)',
                      boxShadow:   postsPerDay === n ? '0 0 0 1px var(--primary)' : 'none',
                    }}>
                    {n} {n === 1 ? 'post' : 'posts'}
                  </button>
                ))}
              </div>
            </div>

            {/* Per-slot times */}
            <div>
              <label className="label">Posting times</label>
              <div className="space-y-2">
                {Array.from({ length: postsPerDay }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs font-semibold w-14 shrink-0 text-right"
                          style={{ color: 'var(--text-muted)' }}>
                      Slot {i + 1}
                    </span>
                    <input type="time" className="input flex-1"
                           value={postTimes[i] ?? '10:00'}
                           onChange={e => updateTime(i, e.target.value)} />
                  </div>
                ))}
              </div>
            </div>

            {/* Pillars */}
            <div>
              <label className="label">Content pillars</label>
              <div className="flex flex-wrap gap-2 mt-1">
                {ALL_PILLARS.map(p => (
                  <button key={p.id} onClick={() => togglePillar(p.id)}
                          className={`badge cursor-pointer transition-all ${selectedPillars.includes(p.id) ? PILLAR_COLORS[p.id] : 'bg-transparent border-gray-700 text-gray-500'}`}>
                    {selectedPillars.includes(p.id) && <Check size={10} className="mr-1" />}
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Word limit */}
            <div>
              <label className="label">
                Word limit per post: <span style={{ color: 'var(--primary)' }}>{wordLimit} words</span>
              </label>
              <input
                type="range" min={60} max={300} step={10}
                value={wordLimit}
                onChange={e => setWordLimit(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
              <div className="flex justify-between text-xs mt-1" style={{ color: 'var(--text-dim)' }}>
                <span>60</span><span>120</span><span>180</span><span>240</span><span>300</span>
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button onClick={generateCalendar} className="btn-primary flex-1 justify-center">
                <PawPrint size={14} /> Fetch calendar
              </button>
              <button onClick={() => setShowGenModal(false)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {calendars.length === 0 ? (
        <div className="card text-center py-16">
          <CalendarDays size={44} className="mx-auto mb-4" style={{ color: 'var(--primary)', opacity: 0.4 }} />
          <h2 className="font-display font-700 text-xl mb-2" style={{ color: 'var(--text)' }}>No calendar yet</h2>
          <p className="text-sm mb-6" style={{ color: 'var(--text-muted)' }}>Set your strategy first, then generate.</p>
          <button onClick={() => { setVoiceType(null); setShowGenModal(true) }} className="btn-primary">
            <Plus size={14} /> Generate first calendar
          </button>
        </div>
      ) : (
        <>
          {/* Calendar tabs */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {calendars.map(cal => (
              <button key={cal._id} onClick={() => setSelected(cal._id)}
                      className="shrink-0 px-4 py-2 rounded-xl text-sm font-semibold border transition-all"
                      style={{
                        background:  selected === cal._id ? 'rgba(245,158,11,0.12)' : 'var(--bg-card)',
                        borderColor: selected === cal._id ? 'rgba(245,158,11,0.4)'  : 'var(--border)',
                        color:       selected === cal._id ? 'var(--primary)'         : 'var(--text-muted)',
                      }}>
                {formatDate(cal.weekStart)}
                <span className={`ml-2 badge text-xs ${
                  cal.status === 'approved'         ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' :
                  cal.status === 'pending_approval' ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' :
                  'bg-zinc-500/20 text-zinc-400 border-zinc-500/30'
                }`}>{cal.status.replace('_', ' ')}</span>
              </button>
            ))}
          </div>

          {selectedCal && (
            <>
              {/* Actions bar */}
              <div className="card flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: 'var(--text-muted)' }}>Period focus</p>
                  <p className="text-sm" style={{ color: 'var(--text)' }}>{selectedCal.overallStrategy}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedCal.status === 'pending_approval' && (
                    <button onClick={approveCalendar} disabled={approving} className="btn-primary text-sm">
                      {approving ? <DogLoader label="Approving..." /> : <><Check size={13} /> Approve week</>}
                    </button>
                  )}
                  <button onClick={() => deleteCalendar(selectedCal._id)} className="btn-danger text-sm">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {/* Posts */}
              <div className="space-y-3">
                {posts.map(post => (
                  <div key={post._id} className="card space-y-0 p-0 overflow-hidden">
                    {/* Post header row */}
                    <div className="flex items-center gap-3 px-5 py-4">
                      {post.contentPillar && (
                        <span className={`badge shrink-0 ${PILLAR_COLORS[post.contentPillar]}`}>
                          {post.contentPillar}
                        </span>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold" style={{ color: 'var(--text)' }}>{post.topic}</p>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {formatDate(post.scheduledAt)} · {formatTime(post.scheduledAt)}
                        </p>
                      </div>
                      <span className={`badge shrink-0 ${getStatusColor(post.status)}`}>{post.status}</span>
                      <button onClick={() => setEditPost({ ...post })}
                              className="shrink-0 p-1.5 rounded-lg transition-colors"
                              style={{ color: 'var(--text-dim)' }}
                              onMouseEnter={e => (e.currentTarget.style.color = 'var(--text)')}
                              onMouseLeave={e => (e.currentTarget.style.color = 'var(--text-dim)')}>
                        <Pencil size={13} />
                      </button>
                    </div>

                    {/* Caption section */}
                    <div style={{ borderTop: '1px solid var(--border)' }} className="px-5 py-3">
                      {captions[post._id] ? (
                        <div className="space-y-2">
                          <p className="text-sm leading-7 whitespace-pre-wrap"
                             style={{ color: 'var(--text)', fontFamily: 'Nunito, sans-serif' }}>
                            {captions[post._id]}
                          </p>
                          <button
                            onClick={() => copyText(captions[post._id], post._id)}
                            className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                          >
                            {copied === post._id
                              ? <><Check size={12} /> Copied</>
                              : <><Copy size={12} /> Copy caption</>}
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => generateCaption(post._id)}
                          disabled={captionLoading === post._id}
                          className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                        >
                          {captionLoading === post._id
                            ? <DogLoader size="xs" label="Writing..." />
                            : <><Zap size={12} /> Generate caption</>}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* Edit post modal */}
      {editPost && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setEditPost(null)}>
          <div className="modal-sheet space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-700 text-lg" style={{ color: 'var(--text)' }}>Edit post</h3>
              <button onClick={() => setEditPost(null)} style={{ color: 'var(--text-muted)' }}><XIcon size={18} /></button>
            </div>
            <div>
              <label className="label">Topic</label>
              <input className="input" value={editPost.topic}
                     onChange={e => setEditPost({ ...editPost, topic: e.target.value })} />
            </div>
            <div>
              <label className="label">Content brief</label>
              <textarea className="input min-h-[80px] resize-none" value={editPost.contentBrief}
                        onChange={e => setEditPost({ ...editPost, contentBrief: e.target.value })} />
            </div>
            <div>
              <label className="label">Image prompt</label>
              <textarea className="input min-h-[70px] resize-none" value={editPost.imagePrompt ?? ''}
                        onChange={e => setEditPost({ ...editPost, imagePrompt: e.target.value })} />
            </div>
            <div>
              <label className="label">Scheduled time</label>
              <input type="datetime-local" className="input"
                     value={new Date(editPost.scheduledAt).toISOString().slice(0, 16)}
                     onChange={e => setEditPost({ ...editPost, scheduledAt: new Date(e.target.value).toISOString() })} />
            </div>
            <div className="flex gap-3 pt-1">
              <button onClick={savePostEdit} className="btn-primary"><Check size={14} /> Save</button>
              <button onClick={() => setEditPost(null)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Manual post modal ── */}
      {showManualModal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowManualModal(false)}>
          <div className="modal-sheet space-y-5">
            <div className="flex items-center justify-between sticky top-0 pb-3 -mx-1 px-1"
                 style={{ background: 'var(--bg-card)', zIndex: 1 }}>
              <h3 className="font-display font-700 text-xl" style={{ color: 'var(--text)' }}>Add post manually</h3>
              <button type="button" onClick={() => setShowManualModal(false)} style={{ color: 'var(--text-muted)' }}><XIcon size={18} /></button>
            </div>

            {/* Platform */}
            <div>
              <label className="label">Platform</label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'telegram', label: 'Telegram' },
                  { id: 'x',        label: 'X / Twitter' },
                  { id: 'discord',  label: 'Discord' },
                ] as const).map(v => (
                  <button
                    type="button"
                    key={v.id}
                    onClick={() => setManualPlatform(v.id)}
                    className="py-2.5 rounded-xl text-sm font-semibold border transition-all"
                    style={{
                      background:  manualPlatform === v.id ? 'rgba(245,158,11,0.2)' : 'var(--bg)',
                      borderColor: manualPlatform === v.id ? 'var(--primary)'        : 'var(--border)',
                      color:       manualPlatform === v.id ? 'var(--primary)'        : 'var(--text-muted)',
                      boxShadow:   manualPlatform === v.id ? '0 0 0 1px var(--primary)' : 'none',
                    }}>
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Schedule */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Date</label>
                <input type="date" className="input" value={manualDate} onChange={e => setManualDate(e.target.value)} />
              </div>
              <div>
                <label className="label">Time</label>
                <input type="time" className="input" value={manualTime} onChange={e => setManualTime(e.target.value)} />
              </div>
            </div>

            {/* Caption */}
            <div>
              <label className="label">Caption / Text</label>
              <textarea
                className="input min-h-[120px] resize-none"
                placeholder="Write your post here..."
                value={manualCaption}
                onChange={e => setManualCaption(e.target.value)}
              />
            </div>

            {/* Image upload (optional) */}
            <div>
              <label className="label">Image <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>(optional)</span></label>
              {manualImage ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={manualImage} alt="preview" className="w-full rounded-xl object-cover max-h-48" />
                  <button
                    type="button"
                    onClick={() => setManualImage(null)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg"
                    style={{ background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                    <XIcon size={14} />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed cursor-pointer py-6 transition-colors"
                       style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  <Plus size={20} />
                  <span className="text-sm">Click to upload image</span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageFile} />
                </label>
              )}
            </div>

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={saveManualPost} disabled={savingManual} className="btn-primary flex-1 justify-center">
                {savingManual ? <DogLoader label="Scheduling..." /> : <><Check size={14} /> Schedule post</>}
              </button>
              <button type="button" onClick={() => setShowManualModal(false)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
