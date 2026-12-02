// Sends an alert to Telegram through the /api/alert serverless function, if enabled.
export async function sendTelegram(text) {
  if (import.meta.env.VITE_TELEGRAM_ENABLED !== '1') return { sent: false, reason: 'disabled' };
  try {
    const res = await fetch('/api/alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    return { sent: res.ok, reason: res.ok ? null : await res.text() };
  } catch (e) {
    return { sent: false, reason: String(e) };
  }
}
