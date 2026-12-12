export interface BcvRateResult {
  rate: number;
  updatedAt: string;
  source: string;
}

/**
 * Fetches the official Banco Central de Venezuela (BCV) USD rate.
 * Uses Vercel's /api/bcv serverless endpoint in production and seamlessly
 * falls back to ve.dolarapi.com in local dev.
 */
export async function fetchOfficialBcvRate(): Promise<BcvRateResult | null> {
  // 1. Try our own Vercel API endpoint first
  try {
    const res = await fetch(`/api/bcv?t=${Date.now()}`, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = (await res.json()) as {
          ok?: boolean;
          rate?: number;
          updatedAt?: string;
          source?: string;
        };
        if (data.ok && typeof data.rate === 'number' && data.rate > 0) {
          return {
            rate: Number(data.rate.toFixed(4)),
            updatedAt: data.updatedAt || new Date().toISOString(),
            source: data.source || 'BCV Oficial',
          };
        }
      }
    }
  } catch {
    // Fallback below
  }

  // 2. Direct official BCV public JSON mirror (used in local dev or fallback)
  try {
    const res = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      promedio?: number;
      fechaActualizacion?: string;
    };
    if (typeof data.promedio === 'number' && data.promedio > 0) {
      return {
        rate: Number(data.promedio.toFixed(4)),
        updatedAt: data.fechaActualizacion || new Date().toISOString(),
        source: 'BCV Oficial',
      };
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Calculates milliseconds until the next official BCV update window in Venezuela time (UTC-4):
 * 9:05 AM VET (13:05 UTC) and 1:10 PM VET (17:10 UTC).
 */
export function msUntilNextBcvWindow(now = new Date()): number {
  const utcNow = now.getTime();
  const candidates: number[] = [];

  for (const dayOffset of [0, 1]) {
    for (const [utcHour, utcMin] of [
      [13, 5], // 9:05 AM Venezuela (UTC-4)
      [17, 10], // 1:10 PM Venezuela (UTC-4)
    ]) {
      const target = Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + dayOffset,
        utcHour,
        utcMin,
        0,
        0
      );
      if (target > utcNow + 1000) {
        candidates.push(target - utcNow);
      }
    }
  }

  return candidates.length > 0 ? Math.min(...candidates) : 30 * 60 * 1000;
}
