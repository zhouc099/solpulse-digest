export type NarrativeSector = 'Core L1' | 'DeFi & DEX' | 'Liquid Staking' | 'Infrastructure' | 'Memecoins';

export interface SectorAssetQuote {
  id: string;
  symbol: string;
  name: string;
  sector: NarrativeSector;
  priceUsd: number;
  change24hPct: number;
  volume24hUsd: number;
  marketCapUsd: number;
}

export interface SectorRotationRow {
  sector: NarrativeSector;
  assetsCount: number;
  avgChange24hPct: number;
  relativeVsSolPct: number;
  totalVolume24hUsd: number;
  volumeSharePct: number;
  totalMarketCapUsd: number;
  topMoverSymbol: string;
  topMoverChange24hPct: number;
  signal: 'LEADING' | 'ROTATING_IN' | 'NEUTRAL' | 'LAGGING';
}

export interface RawLaunchPool {
  name: string;
  dex: string;
  reserveUsd: number;
  volume1hUsd: number;
  volume24hUsd: number;
  buys1h: number;
  sells1h: number;
  change1hPct: number;
}

export interface LaunchpadSurvivalReport {
  sampleSize: number;
  survivingAbove25kPct: number;
  subScaleBelow10kPct: number;
  balancedFlowPct: number;
  medianReserveUsd: number;
  medianTurnover1h: number;
  dexBreakdown: Array<{ dex: string; count: number; sharePct: number }>;
  headlineInsight: string;
}

export interface SolanaDailyDigest {
  generatedAt: string;
  solanaTps: number | null;
  solanaSlot: number | null;
  solPriceUsd: number;
  solChange24hPct: number;
  leadingSector: NarrativeSector;
  laggingSector: NarrativeSector;
  sectors: SectorRotationRow[];
  assets: SectorAssetQuote[];
  survival: LaunchpadSurvivalReport;
  markdownNewsletter: string;
  shareableXThread: string[];
  attribution: string;
}

export const SOLANA_UNIVERSE: Array<{
  id: string;
  symbol: string;
  name: string;
  sector: NarrativeSector;
}> = [
  { id: 'solana', symbol: 'SOL', name: 'Solana', sector: 'Core L1' },
  { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', sector: 'DeFi & DEX' },
  { id: 'raydium', symbol: 'RAY', name: 'Raydium', sector: 'DeFi & DEX' },
  { id: 'orca', symbol: 'ORCA', name: 'Orca', sector: 'DeFi & DEX' },
  { id: 'jito-governance-token', symbol: 'JTO', name: 'Jito', sector: 'Liquid Staking' },
  { id: 'marinade-staked-sol', symbol: 'mSOL', name: 'Marinade Staked SOL', sector: 'Liquid Staking' },
  { id: 'jito-staked-sol', symbol: 'JitoSOL', name: 'Jito Staked SOL', sector: 'Liquid Staking' },
  { id: 'pyth-network', symbol: 'PYTH', name: 'Pyth Network', sector: 'Infrastructure' },
  { id: 'render-token', symbol: 'RENDER', name: 'Render', sector: 'Infrastructure' },
  { id: 'helium', symbol: 'HNT', name: 'Helium', sector: 'Infrastructure' },
  { id: 'bonk', symbol: 'BONK', name: 'Bonk', sector: 'Memecoins' },
  { id: 'dogwifcoin', symbol: 'WIF', name: 'dogwifhat', sector: 'Memecoins' },
  { id: 'popcat', symbol: 'POPCAT', name: 'Popcat', sector: 'Memecoins' },
  { id: 'pudgy-penguins', symbol: 'PENGU', name: 'Pudgy Penguins', sector: 'Memecoins' },
];

export function computeNarrativeRotation(assets: SectorAssetQuote[]): {
  solPriceUsd: number;
  solChange24hPct: number;
  sectors: SectorRotationRow[];
  leadingSector: NarrativeSector;
  laggingSector: NarrativeSector;
} {
  const sol = assets.find((a) => a.symbol === 'SOL');
  const solPriceUsd = sol?.priceUsd ?? 0;
  const solChange24hPct = sol?.change24hPct ?? 0;

  const totalVol = assets.reduce((acc, a) => acc + Math.max(0, a.volume24hUsd), 0);
  const grouped = new Map<NarrativeSector, SectorAssetQuote[]>();
  for (const a of assets) {
    const list = grouped.get(a.sector) || [];
    list.push(a);
    grouped.set(a.sector, list);
  }

  const rows: SectorRotationRow[] = [];
  for (const [sector, list] of grouped.entries()) {
    const avgChange = list.reduce((acc, a) => acc + a.change24hPct, 0) / Math.max(1, list.length);
    const relativeVsSol = avgChange - solChange24hPct;
    const secVol = list.reduce((acc, a) => acc + Math.max(0, a.volume24hUsd), 0);
    const secMcap = list.reduce((acc, a) => acc + Math.max(0, a.marketCapUsd), 0);
    const sortedMovers = [...list].sort((a, b) => b.change24hPct - a.change24hPct);
    const top = sortedMovers[0];

    let signal: SectorRotationRow['signal'] = 'NEUTRAL';
    if (relativeVsSol >= 2.0 && avgChange > 0) signal = 'LEADING';
    else if (relativeVsSol >= 0.6) signal = 'ROTATING_IN';
    else if (relativeVsSol <= -1.5) signal = 'LAGGING';

    rows.push({
      sector,
      assetsCount: list.length,
      avgChange24hPct: Math.round(avgChange * 100) / 100,
      relativeVsSolPct: Math.round(relativeVsSol * 100) / 100,
      totalVolume24hUsd: Math.round(secVol),
      volumeSharePct: totalVol > 0 ? Math.round((secVol / totalVol) * 1000) / 10 : 0,
      totalMarketCapUsd: Math.round(secMcap),
      topMoverSymbol: top?.symbol || sector,
      topMoverChange24hPct: Math.round((top?.change24hPct ?? 0) * 100) / 100,
      signal,
    });
  }

  rows.sort((a, b) => b.avgChange24hPct - a.avgChange24hPct);
  const leadingSector = rows[0]?.sector || 'Core L1';
  const laggingSector = rows[rows.length - 1]?.sector || 'Core L1';

  return { solPriceUsd, solChange24hPct, sectors: rows, leadingSector, laggingSector };
}

export function computeLaunchpadSurvival(pools: RawLaunchPool[]): LaunchpadSurvivalReport {
  const n = pools.length;
  if (n === 0) {
    return {
      sampleSize: 0,
      survivingAbove25kPct: 0,
      subScaleBelow10kPct: 0,
      balancedFlowPct: 0,
      medianReserveUsd: 0,
      medianTurnover1h: 0,
      dexBreakdown: [],
      headlineInsight: 'No new Solana launch pools sampled yet.',
    };
  }

  const above25k = pools.filter((p) => p.reserveUsd >= 25_000).length;
  const below10k = pools.filter((p) => p.reserveUsd < 10_000).length;
  const balanced = pools.filter((p) => {
    const tot = p.buys1h + p.sells1h;
    if (tot < 10) return false;
    const buyPct = (p.buys1h / tot) * 100;
    return buyPct >= 30 && buyPct <= 75;
  }).length;

  const reserves = pools.map((p) => p.reserveUsd).sort((a, b) => a - b);
  const medianReserveUsd = Math.round(reserves[Math.floor(n / 2)]);

  const turnovers = pools
    .map((p) => (p.reserveUsd > 0 ? p.volume1hUsd / p.reserveUsd : 0))
    .sort((a, b) => a - b);
  const medianTurnover1h = Math.round(turnovers[Math.floor(n / 2)] * 100) / 100;

  const byDex = new Map<string, number>();
  for (const p of pools) {
    byDex.set(p.dex, (byDex.get(p.dex) || 0) + 1);
  }
  const dexBreakdown = [...byDex.entries()]
    .map(([dex, count]) => ({
      dex,
      count,
      sharePct: Math.round((count / n) * 1000) / 10,
    }))
    .sort((a, b) => b.count - a.count);

  const survivingAbove25kPct = Math.round((above25k / n) * 1000) / 10;
  const subScaleBelow10kPct = Math.round((below10k / n) * 1000) / 10;
  const balancedFlowPct = Math.round((balanced / n) * 1000) / 10;
  const topDex = dexBreakdown[0];

  const headlineInsight = `Only ${survivingAbove25kPct}% of the latest ${n} Solana launches hold ≥$25k liquidity (median TVL: $${medianReserveUsd.toLocaleString()}); ${topDex?.dex || 'Solana DEXs'} accounts for ${topDex?.sharePct || 0}% of new pools.`;

  return {
    sampleSize: n,
    survivingAbove25kPct,
    subScaleBelow10kPct,
    balancedFlowPct,
    medianReserveUsd,
    medianTurnover1h,
    dexBreakdown,
    headlineInsight,
  };
}

export function buildDailyDigestText(params: {
  generatedAt: string;
  solanaTps: number | null;
  solPriceUsd: number;
  solChange24hPct: number;
  sectors: SectorRotationRow[];
  survival: LaunchpadSurvivalReport;
}): { markdownNewsletter: string; shareableXThread: string[] } {
  const { generatedAt, solanaTps, solPriceUsd, solChange24hPct, sectors, survival } = params;
  const dateStr = generatedAt.slice(0, 10);
  const lead = sectors[0];
  const lag = sectors[sectors.length - 1];

  const sectorLines = sectors
    .map(
      (s) =>
        `| **${s.sector}** | ${s.avgChange24hPct >= 0 ? '+' : ''}${s.avgChange24hPct.toFixed(2)}% | ${s.relativeVsSolPct >= 0 ? '+' : ''}${s.relativeVsSolPct.toFixed(2)}% | ${s.volumeSharePct.toFixed(1)}% | ${s.topMoverSymbol} (${s.topMoverChange24hPct >= 0 ? '+' : ''}${s.topMoverChange24hPct.toFixed(1)}%) |`,
    )
    .join('\n');

  const markdownNewsletter = `# SolPulse Daily Solana Market Digest — ${dateStr}

*Powered by CoinGecko API & Solana Mainnet RPC*

## Market Snapshot
- **SOL Price:** $${solPriceUsd.toFixed(2)} (${solChange24hPct >= 0 ? '+' : ''}${solChange24hPct.toFixed(2)}% 24h)
- **Live Solana Mainnet Throughput:** ${solanaTps ? `${solanaTps.toLocaleString()} TPS` : 'Live RPC'}
- **Narrative Leader:** **${lead?.sector || 'N/A'}** (${lead ? `${lead.avgChange24hPct >= 0 ? '+' : ''}${lead.avgChange24hPct.toFixed(2)}%` : '—'} avg 24h, led by ${lead?.topMoverSymbol})
- **Narrative Laggard:** **${lag?.sector || 'N/A'}** (${lag ? `${lag.avgChange24hPct >= 0 ? '+' : ''}${lag.avgChange24hPct.toFixed(2)}%` : '—'} avg 24h)

## Solana Narrative Rotation (24h)
| Sector | Avg 24h | Rel vs SOL | Vol Share | Top Mover |
| :--- | ---: | ---: | ---: | :--- |
${sectorLines}

## Live Launchpad Survival Pulse
- ${survival.headlineInsight}
- **Sub-scale pools (<$10k TVL):** ${survival.subScaleBelow10kPct}%
- **Healthy two-sided order flow (30%–75% buys):** ${survival.balancedFlowPct}%
- **Median 1h Vol/TVL Turnover:** ${survival.medianTurnover1h}×

---
*Data provided by CoinGecko (https://www.coingecko.com/en/api)*`;

  const shareableXThread = [
    `Solana Daily Pulse (${dateStr}): SOL is at $${solPriceUsd.toFixed(2)} (${solChange24hPct >= 0 ? '+' : ''}${solChange24hPct.toFixed(2)}% 24h)${solanaTps ? ` while Mainnet processes ~${solanaTps.toLocaleString()} TPS` : ''}.\n\nHere is where capital rotated across Solana sectors & new launches (data via @coingecko):`,
    `Narrative Rotation (24h avg):\n${sectors
      .map((s) => `• ${s.sector}: ${s.avgChange24hPct >= 0 ? '+' : ''}${s.avgChange24hPct.toFixed(2)}% (leader: ${s.topMoverSymbol})`)
      .join('\n')}`,
    `Launchpad Survival Check (latest ${survival.sampleSize} new Solana pools):\n• Only ${survival.survivingAbove25kPct}% hold ≥$25k TVL\n• ${survival.subScaleBelow10kPct}% sit below $10k TVL\n• Median new-pool TVL: $${survival.medianReserveUsd.toLocaleString()}\n• Balanced flow: ${survival.balancedFlowPct}%`,
  ];

  return { markdownNewsletter, shareableXThread };
}
