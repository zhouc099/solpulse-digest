import { describe, expect, it } from 'vitest';
import {
  type RawLaunchPool,
  type SectorAssetQuote,
  buildDailyDigestText,
  computeLaunchpadSurvival,
  computeNarrativeRotation,
} from './analytics.ts';

const MOCK_ASSETS: SectorAssetQuote[] = [
  { id: 'solana', symbol: 'SOL', name: 'Solana', sector: 'Core L1', priceUsd: 100, change24hPct: 2.0, volume24hUsd: 2_000_000_000, marketCapUsd: 50_000_000_000 },
  { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', sector: 'DeFi & DEX', priceUsd: 0.5, change24hPct: 8.0, volume24hUsd: 200_000_000, marketCapUsd: 1_500_000_000 },
  { id: 'raydium', symbol: 'RAY', name: 'Raydium', sector: 'DeFi & DEX', priceUsd: 2.0, change24hPct: 6.0, volume24hUsd: 150_000_000, marketCapUsd: 600_000_000 },
  { id: 'bonk', symbol: 'BONK', name: 'Bonk', sector: 'Memecoins', priceUsd: 0.00001, change24hPct: -4.0, volume24hUsd: 300_000_000, marketCapUsd: 900_000_000 },
];

describe('SolPulse Digest — Narrative Rotation Engine', () => {
  it('ranks sectors by equal-weighted 24h return and computes relative strength vs SOL', () => {
    const res = computeNarrativeRotation(MOCK_ASSETS);
    expect(res.leadingSector).toBe('DeFi & DEX');
    expect(res.laggingSector).toBe('Memecoins');
    const defi = res.sectors.find((s) => s.sector === 'DeFi & DEX')!;
    expect(defi.avgChange24hPct).toBeCloseTo(7.0, 2);
    expect(defi.relativeVsSolPct).toBeCloseTo(5.0, 2);
    expect(defi.signal).toBe('LEADING');
  });
});

describe('SolPulse Digest — Launchpad Survival Study', () => {
  it('computes survival rate ≥$25k TVL, sub-scale <$10k rate, and DEX venue breakdown', () => {
    const pools: RawLaunchPool[] = [
      { name: 'A/SOL', dex: 'Pump Fun', reserveUsd: 5_000, volume1hUsd: 2_000, volume24hUsd: 2_000, buys1h: 15, sells1h: 15, change1hPct: 10 },
      { name: 'B/SOL', dex: 'Pump Fun', reserveUsd: 8_000, volume1hUsd: 4_000, volume24hUsd: 4_000, buys1h: 20, sells1h: 2, change1hPct: 40 },
      { name: 'C/SOL', dex: 'Meteora', reserveUsd: 50_000, volume1hUsd: 25_000, volume24hUsd: 25_000, buys1h: 30, sells1h: 20, change1hPct: 12 },
      { name: 'D/SOL', dex: 'Raydium', reserveUsd: 120_000, volume1hUsd: 60_000, volume24hUsd: 60_000, buys1h: 40, sells1h: 35, change1hPct: 5 },
    ];
    const rep = computeLaunchpadSurvival(pools);
    expect(rep.survivingAbove25kPct).toBe(50);
    expect(rep.subScaleBelow10kPct).toBe(50);
    expect(rep.balancedFlowPct).toBe(75);
    expect(rep.dexBreakdown[0].dex).toBe('Pump Fun');
    expect(rep.dexBreakdown[0].sharePct).toBe(50);
  });
});

describe('SolPulse Digest — Automated Media Generator', () => {
  it('generates grounded Markdown newsletter and 3-post X thread with CoinGecko attribution', () => {
    const rot = computeNarrativeRotation(MOCK_ASSETS);
    const surv = computeLaunchpadSurvival([
      { name: 'A/SOL', dex: 'Meteora', reserveUsd: 40_000, volume1hUsd: 20_000, volume24hUsd: 20_000, buys1h: 25, sells1h: 20, change1hPct: 4 },
    ]);
    const out = buildDailyDigestText({
      generatedAt: '2026-12-02T18:00:00Z',
      solanaTps: 3420,
      solPriceUsd: rot.solPriceUsd,
      solChange24hPct: rot.solChange24hPct,
      sectors: rot.sectors,
      survival: surv,
    });
    expect(out.markdownNewsletter).toContain('Powered by CoinGecko');
    expect(out.markdownNewsletter).toContain('3,420 TPS');
    expect(out.shareableXThread).toHaveLength(3);
  });
});
