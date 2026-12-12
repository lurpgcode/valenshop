import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, '..', '.env');

if (fs.existsSync(ENV_PATH)) {
  for (const line of fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const eq = t.indexOf('=');
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const baseUrl = (process.argv[2] || '').replace(/\/$/, '');

if (!token || !secret || !baseUrl.startsWith('https://')) {
  console.error('\nUso: node scripts/register-telegram-webhook.mjs https://valenshopweb.vercel.app');
  console.error('Asegúrate de tener TELEGRAM_BOT_TOKEN y TELEGRAM_WEBHOOK_SECRET en tu .env\n');
  process.exit(1);
}

const webhookUrl = `${baseUrl}/api/telegram-webhook`;

const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ['channel_post', 'edited_channel_post'],
  }),
});

const data = await res.json();
console.log('Respuesta de Telegram setWebhook:', data);
