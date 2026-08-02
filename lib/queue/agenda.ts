import Agenda from 'agenda'
import mongoose from 'mongoose'

let agendaInstance: Agenda | null = null

export function getAgenda(): Agenda {
  if (!agendaInstance) {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI not set')
    agendaInstance = new Agenda({
      db: { address: process.env.MONGODB_URI, collection: 'agendaJobs' },
      processEvery: '30 seconds',
      maxConcurrency: 5,
    })
  }
  return agendaInstance
}

export async function startAgenda() {
  const agenda = getAgenda()
  await agenda.start()
  return agenda
}

// Uses the existing Mongoose connection to insert directly — avoids Agenda's
// own async connection which isn't ready in Next.js API routes.
export async function schedulePost(postId: string, scheduledAt: Date): Promise<string> {
  const db = mongoose.connection.db
  if (!db) throw new Error('MongoDB not connected')

  const id = new mongoose.Types.ObjectId()
  await db.collection('agendaJobs').insertOne({
    _id: id,
    name: 'generate-and-post',
    data: { postId },
    type: 'normal',
    priority: 0,
    nextRunAt: scheduledAt,
    lockedAt: null,
    lastRunAt: null,
    lastFinishedAt: null,
    failReason: null,
    failCount: 0,
    failedAt: null,
    lastModifiedBy: null,
  })

  return id.toString()
}

export async function cancelJob(jobId: string) {
  const db = mongoose.connection.db
  if (!db) return
  await db.collection('agendaJobs').deleteOne({ _id: new mongoose.Types.ObjectId(jobId) })
}
