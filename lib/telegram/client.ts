import { TelegramClient } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'

let client: TelegramClient | null = null
let dialogsLoaded = false

async function getClient(): Promise<TelegramClient> {
  if (client?.connected) return client

  const apiId = Number(process.env.TELEGRAM_API_ID)
  const apiHash = process.env.TELEGRAM_API_HASH!
  const session = process.env.TELEGRAM_SESSION ?? ''

  if (!apiId || !apiHash) throw new Error('TELEGRAM_API_ID / TELEGRAM_API_HASH not set')

  client = new TelegramClient(new StringSession(session), apiId, apiHash, {
    connectionRetries: 5,
  })

  await client.connect()
  dialogsLoaded = false
  return client
}

async function ensureEntity(groupId: bigint): Promise<void> {
  if (dialogsLoaded) return
  const tg = client!
  try {
    // Quick check — if session cache has the entity, this resolves instantly
    await tg.getEntity(groupId)
    dialogsLoaded = true
  } catch {
    // Entity not in cache — load dialogs to populate it
    await tg.getDialogs({ limit: 100 })
    dialogsLoaded = true
  }
}

function toPeer(chatId: string): bigint {
  return BigInt(chatId)
}

export async function sendTextToGroup(groupId: string, message: string): Promise<void> {
  const tg = await getClient()
  const peer = toPeer(groupId)
  await ensureEntity(peer)
  await tg.sendMessage(peer, { message })
}

export async function sendPhotoToGroup(
  groupId: string,
  imageBuffer: Buffer,
  caption: string
): Promise<void> {
  const tg = await getClient()
  const peer = toPeer(groupId)
  await ensureEntity(peer)
  await tg.sendFile(peer, { file: imageBuffer, caption })
}
