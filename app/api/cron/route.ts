import { NextRequest, NextResponse } from 'next/server'
import { connectDB } from '@/lib/db'
import { Post } from '@/models/Post'
import { Workspace } from '@/models/Workspace'
import { sendTextToGroup, sendPhotoToGroup } from '@/lib/telegram/client'
import OpenAI from 'openai'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  await connectDB()

  const duePosts = await Post.find({
    status: 'approved',
    scheduledAt: { $lte: new Date() },
  }).limit(3)

  if (duePosts.length === 0) {
    return NextResponse.json({ processed: 0 })
  }

  const results: { id: string; status: string; error?: string }[] = []

  for (const post of duePosts) {
    try {
      await Post.findByIdAndUpdate(post._id, { status: 'generating' })

      const workspace = await Workspace.findById(post.workspaceId)
      if (!workspace) throw new Error('Workspace not found')

      let caption: string = post.caption ?? ''

      if (!caption) {
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
        const res = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: `Social media copywriter. Tone: ${workspace.tone}. Niche: ${workspace.niche}. Under ${post.wordLimit ?? 120} words.`,
            },
            { role: 'user', content: post.contentBrief || post.topic },
          ],
        })
        caption = res.choices[0].message.content ?? post.topic
      }

      if (post.platform === 'telegram') {
        const channelId = workspace.platforms?.telegram?.channelId
        if (!channelId) throw new Error('Telegram group ID not set in workspace')

        if (post.imageData) {
          const buf = Buffer.from(
            post.imageData.replace(/^data:image\/\w+;base64,/, ''),
            'base64'
          )
          await sendPhotoToGroup(channelId, buf, caption)
        } else {
          await sendTextToGroup(channelId, caption)
        }
      } else if (post.platform === 'x') {
        const { postToX } = await import('@/lib/twitter/client')
        await postToX(caption)
      }

      await Post.findByIdAndUpdate(post._id, {
        status: 'sent',
        sentAt: new Date(),
        caption,
      })

      results.push({ id: post._id.toString(), status: 'sent' })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      await Post.findByIdAndUpdate(post._id, { status: 'failed', error: message })
      results.push({ id: post._id.toString(), status: 'failed', error: message })
    }
  }

  return NextResponse.json({ processed: results.length, results })
}
