// Vercel serverless function: forwards an alert to a Telegram chat (the booth's demo group).
// Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the Vercel project's environment.
// The chat is fixed server-side, so callers can't message anyone else. Anyone with the URL
// can still post into that one chat, so remove or protect this before a real pilot.

const MAX_LEN = 1000;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).send('POST only');
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return res.status(503).send('Telegram not configured');

  const text = typeof req.body?.text === 'string' ? req.body.text.slice(0, MAX_LEN) : '';
  if (!text.startsWith('SampaiMana:')) return res.status(400).send('Bad message');

  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  if (!r.ok) return res.status(502).send('Telegram error');
  return res.status(200).json({ ok: true });
}
