import { NextRequest, NextResponse } from 'next/server'
import { connectDB } from '@/lib/db'
import { User } from '@/models/User'
import { Post } from '@/models/Post'
import { CalendarWeek } from '@/models/CalendarWeek'
import { getSession } from '@/lib/auth'
import { schedulePost } from '@/lib/queue/agenda'

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await req.json()
    const { platform, scheduledAt, caption, imageData } = body

    if (!platform || !scheduledAt || !caption?.trim()) {
      return NextResponse.json({ error: 'platform, scheduledAt, and caption are required' }, { status: 400 })
    }

    await connectDB()
    const user = await User.findById(session.userId)
    if (!user?.workspaceId) return NextResponse.json({ error: 'No workspace' }, { status: 404 })

    // Create a one-off calendar week entry to group manual posts
    const date = new Date(scheduledAt)
    const calendar = await CalendarWeek.create({
      workspaceId: user.workspaceId,
      weekStart: date,
      weekEnd: date,
      status: 'approved',
      overallStrategy: 'Manual post',
    })

    const post = await Post.create({
      workspaceId: user.workspaceId,
      calendarWeekId: calendar._id,
      platform,
      topic: caption.slice(0, 80),
      contentBrief: '',
      caption: caption.trim(),
      imageData: imageData ?? null,
      scheduledAt: date,
      status: 'approved',
    })

    const jobId = await schedulePost(post._id.toString(), date)
    await Post.findByIdAndUpdate(post._id, { agendaJobId: jobId })

    return NextResponse.json({ data: post }, { status: 201 })
  } catch (err) {
    console.error('[posts POST]', err)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
