# SolPulse Digest — Solana Narrative Rotation, Launchpad Survival Study & Embeddable Market Recap

> Built for the **Long Tail Solana / CoinGecko Hackathon** — **Track 1: Analytics, Data & Media with CoinGecko Data**.
> *"Is the insight original and accurate, and would people share it?"*

**SolPulse Digest** turns live **CoinGecko ecosystem markets**, **CoinGecko Onchain Solana new-pool launches**, and **Solana Mainnet RPC TPS telemetry** into an editorial-grade data story, an embeddable live rotation widget (`/embed/rotation`), and one-click shareable daily newsletters (`/api/digest.md`) & X threads.

---

## Screenshots

### Editorial Analytics Dashboard, Launchpad Survival Study & Embeddable Widget
![SolPulse Digest Dashboard](docs/screenshots/01-solpulse-analytics-media.png)

---

## Key Analytics & Media Features

1. **Solana Narrative Rotation Tracker**: Benchmarks 14 major Solana ecosystem assets across 5 narratives (**Core L1**, **DeFi & DEX**, **Liquid Staking**, **Infrastructure**, **Memecoins**) to compute equal-weighted 24h returns, relative strength vs. SOL, volume share, and sector leaders.
2. **Live Empirical Launchpad Survival Study**: Samples newly launched Solana DEX pools via CoinGecko Onchain to measure what percentage survive above `$25k` TVL vs. stay sub-scale below `$10k`, healthy two-sided order-flow share, median 1h Vol/TVL turnover, and DEX venue share.
3. **Real Solana Mainnet Throughput (`TPS`)**: Reads `getSlot` + `getRecentPerformanceSamples` directly from Solana Mainnet RPC alongside market rotation metrics.
4. **Shareable Media Outputs**:
   - `GET /api/digest.md` — Ready-to-publish Markdown daily newsletter
   - One-click **Copy X Thread** (3 data-grounded posts)
   - `GET /embed/rotation` — Zero-dependency live `<iframe>` rotation chart widget for Substack, Mirror, or crypto blogs.

---

## Quick Start (Runs Out of the Box — No API Key Required)

```bash
git clone <your-repo-url>
cd solpulse-digest
npm install
cp .env.example .env
npm test      # Runs Vitest unit tests (rotation math, survival metrics, media digest)
npm run dev   # Launches analytics & embed server at http://127.0.0.1:8794
```

---

## How CoinGecko API Is Used
- **`/coins/markets` (with `/simple/price` fallback)**: Pulls live USD prices, 24h changes, volumes, and market caps across 14 Solana ecosystem sector constituents.
- **`/onchain/networks/solana/new_pools`**: Samples live newly created Solana pools to compute real-time launchpad survival rates and DEX distribution.
- *Attribution:* Properly attributed as **Powered by CoinGecko** across the masthead, embeddable widget, generated Markdown newsletter, and footer.

## How Solana Is Used
- **Solana Mainnet RPC (`getSlot` + `getRecentPerformanceSamples`)**: Computes live on-chain Mainnet TPS (transactions per second) and current slot height directly from Solana validators.

## License
MIT
