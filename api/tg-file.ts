/**
 * Vercel Serverless Function: /api/tg-file?id=<telegram_file_id>
 * Proxy seguro de solo lectura para fotos y videos publicados en Telegram.
 * - Nunca expone TELEGRAM_BOT_TOKEN al navegador.
 * - Valida estrictamente el formato de file_id.
 * - Cachea los archivos 7 días en el CDN global de Vercel (costo $0 en Storage).
 */
export default async function handler(
  req: { query?: { id?: string | string[] } },
  res: {
    status: (code: number) => { json: (body: unknown) => void; send: (body: Buffer) => void };
    setHeader: (name: string, value: string) => void;
  }
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return res.status(500).json({ ok: false, error: 'Missing TELEGRAM_BOT_TOKEN' });
  }

  const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
  if (!rawId || !/^[A-Za-z0-9_-]{16,180}$/.test(rawId)) {
    return res.status(400).json({ ok: false, error: 'Invalid Telegram file id' });
  }

  try {
    const infoRes = await fetch(
      `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(rawId)}`
    );
    const info = (await infoRes.json()) as {
      ok?: boolean;
      result?: { file_path?: string };
    };

    const filePath = info.result?.file_path;
    if (!info.ok || !filePath || filePath.includes('..')) {
      return res.status(404).json({ ok: false, error: 'Media not found' });
    }

    const fileRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`);
    if (!fileRes.ok) {
      return res.status(502).json({ ok: false, error: 'Failed to fetch Telegram file' });
    }

    const lower = filePath.toLowerCase();
    const contentType = lower.endsWith('.mp4')
      ? 'video/mp4'
      : lower.endsWith('.png')
      ? 'image/png'
      : lower.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';

    const buf = Buffer.from(await fileRes.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(buf);
  } catch {
    return res.status(500).json({ ok: false, error: 'Media proxy error' });
  }
}
