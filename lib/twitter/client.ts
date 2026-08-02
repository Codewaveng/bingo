import { TwitterApi } from 'twitter-api-v2'

let client: TwitterApi | null = null

function getXClient(): TwitterApi {
  if (client) return client

  const { X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET } = process.env

  if (!X_API_KEY || !X_API_SECRET || !X_ACCESS_TOKEN || !X_ACCESS_SECRET) {
    throw new Error('X API credentials not set (X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET)')
  }

  client = new TwitterApi({
    appKey: X_API_KEY,
    appSecret: X_API_SECRET,
    accessToken: X_ACCESS_TOKEN,
    accessSecret: X_ACCESS_SECRET,
  })

  return client
}

export async function postToX(text: string, imageBuffer?: Buffer): Promise<string> {
  const xClient = getXClient()

  if (imageBuffer) {
    const mediaId = await xClient.v1.uploadMedia(imageBuffer, { mimeType: 'image/png' })
    const { data } = await xClient.v2.tweet({ text, media: { media_ids: [mediaId] } })
    return data.id
  }

  const { data } = await xClient.v2.tweet({ text })
  return data.id
}
