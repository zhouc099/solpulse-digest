import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import {
  type RawLaunchPool,
  SOLANA_UNIVERSE,
  type SectorAssetQuote,
  type SolanaDailyDigest,
  buildDailyDigestText,
  computeLaunchpadSurvival,
  computeNarrativeRotation,
} from './analytics.ts';

const app = express();
app.use(cors());
app.use(express.static(path.resolve(process.cwd(), 'public')));

const cache = new Map<string, { expiresAt: number; data: unknown }>();
const inFlight = new Map<string, Promise<unknown>>();

function getCgConfig() {
  const key = (process.env.COINGECKO_API_KEY || '').trim();
  const tier = (process.env.COINGECKO_API_TIER || (key ? 'pro' : 'public')).toLowerCase();
  const isPro = Boolean(key) && tier === 'pro';
  const isDemo = Boolean(key) && tier === 'demo';
  const cgBase = isPro ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
  const onchainBase = isPro
    ? 'https://pro-api.coingecko.com/api/v3/onchain'
    : 'https://api.geckoterminal.com/api/v2';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'SolPulseDigest/1.0 (LongTailHackathon)',
  };
  if (isPro) headers['x-cg-pro-api-key'] = key;
  if (isDemo) headers['x-cg-demo-api-key'] = key;
  return { tier: isPro ? 'pro' : isDemo ? 'demo' : 'public', cgBase, onchainBase, headers };
}

function getRpcUrl() {
  return (process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com').trim();
}

async function cachedFetch<T>(url: string, headers: Record<string, string>, ttlMs = 60_000): Promise<T> {
  const now = Date.now();
  const hit = cache.get(url);
  if (hit && hit.expiresAt > now) return hit.data as T;
  const pending = inFlight.get(url);
  if (pending) return pending as Promise<T>;

  const task = (async (): Promise<T> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12_000);
      try {
        const res = await fetch(url, { headers, signal: ctrl.signal });
        if (res.status === 429 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
        const json = (await res.json()) as T;
        cache.set(url, { expiresAt: Date.now() + ttlMs, data: json });
        return json;
      } finally {
        clearTimeout(timer);
      }
    }
    throw new Error(`Rate limited: ${url}`);
  })();

  inFlight.set(url, task);
  try {
    return await task;
  } finally {
    inFlight.delete(url);
  }
}

async function fetchSolanaTelemetry(): Promise<{ slot: number | null; tps: number | null }> {
  const call = async <T,>(method: string, params: unknown[]) => {
    const r = await fetch(getRpcUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    const j = (await r.json()) as { result?: T };
    return j.result;
  };

  try {
    const [slot, samples] = await Promise.all([
      call<number>('getSlot', []),
      call<Array<{ numTransactions: number; samplePeriodSecs: number }>>('getRecentPerformanceSamples', [4]),
    ]);
    let tps: number | null = null;
    if (Array.isArray(samples) && samples.length > 0) {
      const totTx = samples.reduce((a, s) => a + (s.numTransactions || 0), 0);
      const totSec = samples.reduce((a, s) => a + (s.samplePeriodSecs || 0), 0);
      if (totSec > 0) tps = Math.round(totTx / totSec);
    }
    return { slot: slot ?? null, tps };
  } catch {
    return { slot: null, tps: null };
  }
}

async function fetchSolanaUniverseMarkets(): Promise<SectorAssetQuote[]> {
  const cfg = getCgConfig();
  const ids = SOLANA_UNIVERSE.map((u) => u.id).join(',');

  // Prefer /coins/markets for full market_cap + total_volume; fallback to /simple/price
  try {
    const url = `${cfg.cgBase}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}&price_change_percentage=24h`;
    const rows = await cachedFetch<any[]>(url, cfg.headers, 90_000);
    const byId = new Map(rows.map((r) => [r.id, r]));
    return SOLANA_UNIVERSE.map((u) => {
      const r = byId.get(u.id);
      return {
        id: u.id,
        symbol: u.symbol,
        name: u.name,
        sector: u.sector,
        priceUsd: Number(r?.current_price || 0),
        change24hPct: Number(r?.price_change_percentage_24h || 0),
        volume24hUsd: Number(r?.total_volume || 0),
        marketCapUsd: Number(r?.market_cap || 0),
      };
    }).filter((x) => x.priceUsd > 0);
  } catch {
    const url = `${cfg.cgBase}/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_market_cap=true&include_24hr_vol=true&include_24hr_change=true`;
    const data = await cachedFetch<Record<string, any>>(url, cfg.headers, 90_000);
    return SOLANA_UNIVERSE.map((u) => {
      const r = data[u.id];
      return {
        id: u.id,
        symbol: u.symbol,
        name: u.name,
        sector: u.sector,
        priceUsd: Number(r?.usd || 0),
        change24hPct: Number(r?.usd_24h_change || 0),
        volume24hUsd: Number(r?.usd_24h_vol || 0),
        marketCapUsd: Number(r?.usd_market_cap || 0),
      };
    }).filter((x) => x.priceUsd > 0);
  }
}

async function fetchNewLaunchPools(): Promise<RawLaunchPool[]> {
  const cfg = getCgConfig();
  const url = `${cfg.onchainBase}/networks/solana/new_pools?page=1`;
  const payload = await cachedFetch<{ data?: any[] }>(url, cfg.headers, 60_000);
  return (payload.data || [])
    .map((raw) => {
      const attr = raw?.attributes;
      if (!attr) return null;
      const dexId: string = raw?.relationships?.dex?.data?.id || 'solana-dex';
      return {
        name: String(attr.name || 'NEW / SOL'),
        dex: dexId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        reserveUsd: parseFloat(attr.reserve_in_usd || '0') || 0,
        volume1hUsd: parseFloat(attr.volume_usd?.h1 || '0') || 0,
        volume24hUsd: parseFloat(attr.volume_usd?.h24 || '0') || 0,
        buys1h: Number(attr.transactions?.h1?.buys || 0),
        sells1h: Number(attr.transactions?.h1?.sells || 0),
        change1hPct: parseFloat(attr.price_change_percentage?.h1 || '0') || 0,
      };
    })
    .filter((x): x is RawLaunchPool => x !== null);
}

async function buildLiveDigest(): Promise<SolanaDailyDigest> {
  const [assets, newPools, telemetry] = await Promise.all([
    fetchSolanaUniverseMarkets(),
    fetchNewLaunchPools(),
    fetchSolanaTelemetry(),
  ]);

  const rotation = computeNarrativeRotation(assets);
  const survival = computeLaunchpadSurvival(newPools);
  const generatedAt = new Date().toISOString();
  const text = buildDailyDigestText({
    generatedAt,
    solanaTps: telemetry.tps,
    solPriceUsd: rotation.solPriceUsd,
    solChange24hPct: rotation.solChange24hPct,
    sectors: rotation.sectors,
    survival,
  });

  return {
    generatedAt,
    solanaTps: telemetry.tps,
    solanaSlot: telemetry.slot,
    solPriceUsd: rotation.solPriceUsd,
    solChange24hPct: rotation.solChange24hPct,
    leadingSector: rotation.leadingSector,
    laggingSector: rotation.laggingSector,
    sectors: rotation.sectors,
    assets,
    survival,
    markdownNewsletter: text.markdownNewsletter,
    shareableXThread: text.shareableXThread,
    attribution: 'Data provided by CoinGecko',
  };
}

app.get('/api/digest', async (_req, res) => {
  try {
    const digest = await buildLiveDigest();
    res.json(digest);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to build Solana digest' });
  }
});

app.get('/api/digest.md', async (_req, res) => {
  try {
    const digest = await buildLiveDigest();
    res.type('text/markdown; charset=utf-8').send(digest.markdownNewsletter);
  } catch (err) {
    res.status(502).send(err instanceof Error ? err.message : 'Failed to generate markdown digest');
  }
});

// Embeddable live HTML widget for newsletters, blogs, and dashboards
app.get('/embed/rotation', async (_req, res) => {
  try {
    const d = await buildLiveDigest();
    const bars = d.sectors
      .map((s) => {
        const w = Math.min(100, Math.max(8, Math.abs(s.avgChange24hPct) * 8));
        const col = s.avgChange24hPct >= 0 ? '#0D9488' : '#DC2626';
        return `<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;font-size:13px;">
          <div style="width:120px;font-weight:700;color:#111827">${s.sector}</div>
          <div style="flex:1;background:#F1F5F9;border-radius:6px;height:14px;overflow:hidden">
            <div style="width:${w}%;height:100%;background:${col};border-radius:6px"></div>
          </div>
          <div style="width:68px;text-align:right;font-family:monospace;font-weight:700;color:${col}">${s.avgChange24hPct >= 0 ? '+' : ''}${s.avgChange24hPct.toFixed(2)}%</div>
        </div>`;
      })
      .join('');
    res.type('text/html').send(`<!doctype html><html><body style="margin:0;padding:16px;font-family:-apple-system,sans-serif;background:#FAFAF8;border:1px solid #E5E7EB;border-radius:12px;">
      <div style="display:flex;justify-content:space-between;margin-bottom:12px;align-items:baseline;">
        <strong style="font-size:15px;color:#111827">Solana 24h Narrative Rotation</strong>
        <span style="font-size:11px;color:#6B7280">SOL $${d.solPriceUsd.toFixed(2)} · Powered by CoinGecko</span>
      </div>
      ${bars}
    </body></html>`);
  } catch {
    res.status(502).send('Widget temporarily unavailable');
  }
});

const PORT = Number(process.env.PORT || 8794);
app.listen(PORT, '127.0.0.1', () => {
  console.log(`SolPulse Digest running at http://127.0.0.1:${PORT}`);
});
