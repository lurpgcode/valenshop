/**
 * Vercel Serverless Function: /api/bcv
 * Consulta la tasa oficial del dólar del Banco Central de Venezuela (BCV)
 * y la sirve con caché en edge (15 min) para que toda la tienda muestre
 * el equivalente actualizado automáticamente (9:00 AM y 1:00 PM hora Venezuela).
 */
export default async function handler(
  _req: unknown,
  res: {
    status: (code: number) => { json: (body: unknown) => void };
    setHeader: (name: string, value: string) => void;
  }
) {
  try {
    const upstream = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
      headers: { Accept: 'application/json', 'User-Agent': 'ValenShopWeb/1.0' },
    });

    if (!upstream.ok) {
      return res.status(502).json({ ok: false, error: 'Upstream BCV API unavailable' });
    }

    const data = (await upstream.json()) as {
      promedio?: number;
      fechaActualizacion?: string;
    };

    const rate = typeof data.promedio === 'number' && data.promedio > 0 ? data.promedio : null;
    if (!rate) {
      return res.status(502).json({ ok: false, error: 'Invalid BCV rate payload' });
    }

    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=1800');
    return res.status(200).json({
      ok: true,
      rate: Number(rate.toFixed(4)),
      updatedAt: data.fechaActualizacion || new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      source: 'BCV Oficial',
    });
  } catch {
    return res.status(500).json({ ok: false, error: 'Failed to fetch BCV rate' });
  }
}
