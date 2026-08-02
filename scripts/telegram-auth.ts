import { TelegramClient } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'
import * as readline from 'readline'
import * as dotenv from 'dotenv'
import * as path from 'path'

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })

const apiId = Number(process.env.TELEGRAM_API_ID)
const apiHash = process.env.TELEGRAM_API_HASH!
const phone = process.env.TELEGRAM_PHONE!

function ask(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(answer.trim())
    })
  })
}

async function main() {
  if (!apiId || !apiHash || !phone) {
    console.error('Missing TELEGRAM_API_ID, TELEGRAM_API_HASH, or TELEGRAM_PHONE in .env.local')
    process.exit(1)
  }

  console.log(`\nAuthenticating as ${phone}...`)

  const client = new TelegramClient(new StringSession(''), apiId, apiHash, {
    connectionRetries: 5,
  })

  await client.start({
    phoneNumber: phone,
    phoneCode: () => ask('Enter the code Telegram sent you: '),
    password: () => ask('Enter your 2FA password (or press Enter if none): '),
    onError: (err) => { console.error(err); process.exit(1) },
  })

  const session = client.session.save() as unknown as string

  console.log('\n✅ Success! Add this line to your .env.local:\n')
  console.log(`TELEGRAM_SESSION=${session}`)
  console.log()

  await client.disconnect()
  process.exit(0)
}

main().catch((err) => { console.error(err); process.exit(1) })
