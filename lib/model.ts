// Token launch radar model.
//
// Universe: every protocol that records no token on DefiLlama and is not a wrapped, staked or
// bridged product of a token that already trades. The snapshot watchlist is a floor inside that
// universe, never the whole board.
//
// Implied value: TVL priced at the market-cap-to-TVL multiple that already-trading protocols in
// the same category actually carry in this snapshot, blended toward the global median when a
// category has few traded peers, then adjusted for seven-day TVL growth, how long the protocol
// has run with no token recorded, and chain breadth. Every input is a snapshot figure.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface Row {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  multiple: number;
  peers: number;
  growth_factor: number;
  age_factor: number;
  breadth_factor: number;
  launch_factor: number;
  score: number;
  tier: string;
  watchlist: boolean;
  budget: string;
  horizon: string;
  signal: string;
}

const EXCLUDED = new Set([
  'Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Liquid Staking',
  'Liquid Restaking', 'Restaked BTC', 'CEX',
]);
const EXCHANGES = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text);
  return {
    as_of: String(raw.as_of ?? ''),
    floor_usd: Number(raw.floor_usd ?? 50_000_000),
    protocols: raw.protocols as Protocol[],
    watchlist: raw.watchlist as string[],
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A protocol still to launch: no token recorded, not a wrapper of one that trades. */
export function isPreToken(p: Protocol): boolean {
  if (p.gecko_id !== null || p.symbol !== null) return false;
  if (p.category !== null && EXCLUDED.has(p.category)) return false;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
  if (/\s(v\d+|\d+\.0)$/i.test(p.name)) return false;
  if (EXCHANGES.test(p.name)) return false;
  return true;
}

interface Multiple { value: number; peers: number }

/** Category market-cap/TVL multiples from protocols whose token already trades. */
function multiples(snapshot: Snapshot): { byCategory: Map<string, Multiple>; global: number; live: number } {
  const ratios = new Map<string, number[]>();
  const all: number[] = [];
  let live = 0;
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd < 5_000_000) continue;
    live += 1;
    const ratio = clamp(p.mcap_usd / p.tvl_usd, 0.01, 12);
    all.push(ratio);
    const key = p.category ?? 'Other';
    if (!ratios.has(key)) ratios.set(key, []);
    ratios.get(key)!.push(ratio);
  }
  const global = median(all);
  const byCategory = new Map<string, Multiple>();
  for (const [key, values] of ratios) {
    // Few traded peers: shrink toward the global median instead of trusting one print.
    const weight = values.length / (values.length + 3);
    const blended = Math.exp(weight * Math.log(median(values)) + (1 - weight) * Math.log(global));
    byCategory.set(key, { value: clamp(blended, 0.05, 3.2), peers: values.length });
  }
  return { byCategory, global, live };
}

function ageDays(p: Protocol, asOf: string): number | null {
  if (!p.listed_at) return null;
  const days = Math.floor((Date.parse(asOf) - Date.parse(p.listed_at)) / 86_400_000);
  return Number.isFinite(days) && days >= 0 ? days : null;
}

const money = (v: number) =>
  v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}K`;

/** Category playbooks: the concrete action, a working budget and a cadence. */
function playbook(category: string): { action: string; budget: string; horizon: string; cadence: string } {
  switch (category) {
    case 'Dexs':
      return { action: 'swap on the main pairs and provide liquidity in one stable and one volatile pool', budget: '$300-$1,500', horizon: '6-12 weeks', cadence: 'swap twice a week and keep the LP position open' };
    case 'Lending':
      return { action: 'supply a blue-chip asset, borrow a small amount against it and repay on schedule', budget: '$500-$2,500', horizon: '8-12 weeks', cadence: 'top up or repay once a week so the position stays active' };
    case 'Derivatives':
    case 'Basis Trading':
      return { action: 'open small hedged positions and close them cleanly, building realised volume without directional risk', budget: '$400-$2,000', horizon: '6-10 weeks', cadence: 'trade two or three sessions a week, small size, never chase a loss' };
    case 'Restaking':
    case 'Collateral Markets':
      return { action: 'stake or restake a liquid staking token and delegate to an operator with a clean record', budget: '$500-$3,000', horizon: '10-16 weeks', cadence: 'check operator performance weekly and compound any points or rewards' };
    case 'Yield':
    case 'Yield Aggregator':
    case 'Onchain Capital Allocator':
    case 'Risk Curators':
      return { action: 'deposit into a curated vault and let the strategy run, adding in tranches', budget: '$500-$3,000', horizon: '10-16 weeks', cadence: 'add a tranche every two weeks and log vault share growth' };
    case 'RWA':
      return { action: 'buy and hold a tokenised real-world asset position through the primary flow', budget: '$250-$1,500', horizon: '8-14 weeks', cadence: 'hold through at least two distribution cycles and reinvest payouts' };
    case 'Prediction Market':
      return { action: 'take small positions across several markets and settle them to resolution', budget: '$100-$600', horizon: '4-8 weeks', cadence: 'place two or three researched positions a week and keep a results log' };
    case 'CDP':
    case 'CDP Manager':
      return { action: 'open a collateralised position at a conservative ratio and manage it actively', budget: '$500-$2,500', horizon: '8-12 weeks', cadence: 'review the collateral ratio weekly and never let it drift near liquidation' };
    case 'Privacy':
      return { action: 'route ordinary transfers through the privacy flow so usage looks like a real user, not a test', budget: '$100-$500', horizon: '4-8 weeks', cadence: 'make a few genuine transfers a week in varied sizes' };
    case 'AI Agents':
      return { action: 'use the agent product for real tasks and publish or share the outputs it produces', budget: '$50-$300', horizon: '4-8 weeks', cadence: 'run tasks several times a week and keep the account visibly active' };
    default:
      return { action: 'use the core product flow end to end: deposit, transact, withdraw a part, then deposit again', budget: '$250-$1,500', horizon: '6-12 weeks', cadence: 'repeat the core flow once a week so activity spans many distinct weeks' };
  }
}

function farmSteps(p: Protocol, row: { budget: string; horizon: string; signal: string }): string[] {
  const play = playbook(p.category ?? 'Other');
  const chain = p.chains[0] ?? 'its home chain';
  const chainNote = p.chains.length > 1
    ? `Start on ${chain}, then repeat the same flow on one more of its ${p.chains.length} chains so activity is not single-chain.`
    : `Everything happens on ${chain}; keep a small gas buffer there so a fee spike never strands the position.`;
  return [
    `Set up a fresh wallet for ${p.name}, fund it with ${play.budget} of working capital plus gas on ${chain}, and write down the address and start date.`,
    `Use ${p.name} for real: ${play.action}. A first session that only connects a wallet earns nothing; value at risk is the signal.`,
    chainNote,
    `Stay active for ${play.horizon}: ${play.cadence}. Points systems reward distinct active weeks far more than one large day.`,
    `Watch the signal that matters here (${row.signal}) and the protocol's own channels weekly; screenshot balances and any points page so eligibility is provable later.`,
    `When a token or claim is announced, claim from the same wallet, check the allocation against your log, and decide hold or sell before the first unlock rather than during it.`,
  ];
}

function signalFor(p: Protocol, age: number | null): string {
  if (p.tvl_usd >= 250_000_000) return 'institutional-scale TVL with no token recorded';
  if ((p.change_7d ?? 0) >= 8) return `TVL up ${p.change_7d!.toFixed(1)}% in seven days`;
  if (age !== null && age >= 900) return `${Math.round(age / 365 * 10) / 10} years tracked with no token recorded`;
  if (p.chains.length >= 5) return `live on ${p.chains.length} chains already`;
  if (p.tvl_usd >= 50_000_000) return 'above the $50M watchlist floor';
  return 'early TVL, still below the watchlist floor';
}

export function buildRadar(snapshot: Snapshot) {
  const watch = new Set(snapshot.watchlist);
  const { byCategory, global, live } = multiples(snapshot);
  const rows: Row[] = [];

  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) continue;
    const category = p.category ?? 'Other';
    const multiple = byCategory.get(category) ?? { value: clamp(global, 0.05, 3.2), peers: 0 };
    const age = ageDays(p, snapshot.as_of);
    // Growth: seven-day TVL change, damped so one noisy week cannot dominate.
    const growth = clamp(1 + clamp(p.change_7d ?? 0, -40, 60) / 220, 0.82, 1.27);
    // Age: a long record with no token recorded reads as a launch still to come, with
    // diminishing returns; very young protocols carry a small uncertainty discount.
    const ageFactor = age === null ? 0.97 : clamp(0.9 + 0.16 * Math.log10(1 + age / 180), 0.9, 1.14);
    const breadth = clamp(1 + 0.012 * Math.min(p.chains.length - 1, 8), 1, 1.096);
    // Launch plausibility: curators and allocators manage other protocols' vaults, so their
    // TVL overstates what an own token could claim; consumer-facing categories keep full weight.
    const launch = category === 'Risk Curators' ? 0.22
      : category === 'Onchain Capital Allocator' ? 0.45
      : category === 'CDP' || category === 'CDP Manager' ? 0.7
      : category === 'Yield Aggregator' ? 0.85
      : 1;
    // Scale compression: market value grows slower than TVL at the top end.
    const scale = clamp(Math.pow(Math.max(p.tvl_usd, 1) / 1e8, -0.1), 0.72, 1.12);
    const implied = Math.max(1, Math.round(
      p.tvl_usd * multiple.value * growth * ageFactor * breadth * launch * scale,
    ));
    const play = playbook(category);
    const signal = signalFor(p, age);
    const score = Math.round(clamp(
      38 * clamp(Math.log10(Math.max(p.tvl_usd, 1) / 5e6) / 2.75, 0, 1) +
      22 * clamp(multiple.value, 0, 1.6) / 1.6 +
      16 * clamp((p.change_7d ?? 0) + 10, 0, 35) / 35 +
      12 * clamp((age ?? 180) / 1200, 0, 1) +
      11 * clamp(p.chains.length / 6, 0, 1),
      1, 99,
    ));
    rows.push({
      slug: p.slug, name: p.name, rank: 0, implied_value_usd: implied, farm_steps: [],
      category, chains: p.chains, tvl_usd: p.tvl_usd, change_7d: p.change_7d,
      listed_at: p.listed_at, age_days: age, multiple: Number(multiple.value.toFixed(3)),
      peers: multiple.peers, growth_factor: Number(growth.toFixed(3)),
      age_factor: Number(ageFactor.toFixed(3)), breadth_factor: Number(breadth.toFixed(3)),
      launch_factor: launch,
      score, tier: '', watchlist: watch.has(p.slug),
      budget: play.budget, horizon: play.horizon, signal,
    });
  }

  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || a.slug.localeCompare(b.slug));
  rows.forEach((row, i) => {
    row.rank = i + 1;
    row.tier = i < 12 ? 'S' : i < 40 ? 'A' : i < 100 ? 'B' : 'C';
    const p = snapshot.protocols.find((x) => x.slug === row.slug)!;
    row.farm_steps = farmSteps(p, row);
  });

  const radar = {
    as_of: snapshot.as_of,
    floor_usd: snapshot.floor_usd,
    universe: snapshot.protocols.length,
    live_size: live,
    watchlist_size: snapshot.watchlist.length,
    early_size: rows.filter((r) => !r.watchlist).length,
    global_multiple: Number(global.toFixed(3)),
    total_implied: rows.reduce((sum, r) => sum + r.implied_value_usd, 0),
    rows,
  };
  return { board: rows, radar };
}

export function boardIssue(rows: Row[], snapshot: Snapshot): string | null {
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  if (rows.length < 100) return `only ${rows.length} rows`;
  const seen = new Set<string>();
  let previous = Infinity;
  for (const [i, row] of rows.entries()) {
    if (!slugs.has(row.slug)) return `unknown slug ${row.slug}`;
    if (seen.has(row.slug)) return `duplicate slug ${row.slug}`;
    seen.add(row.slug);
    if (row.rank !== i + 1) return `rank ${row.rank} at position ${i + 1}`;
    if (!(row.implied_value_usd > 0) || row.implied_value_usd > previous) return `value order breaks at ${row.slug}`;
    previous = row.implied_value_usd;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `farm steps count at ${row.slug}`;
    for (const step of row.farm_steps) {
      if (step.trim().length < 20 || step.trim().length > 600) return `farm step length at ${row.slug}`;
    }
  }
  for (const slug of snapshot.watchlist) {
    if (!seen.has(slug)) return `watchlist protocol missing: ${slug}`;
  }
  return null;
}

export function dataScript(radar: ReturnType<typeof buildRadar>['radar']): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

export { money };
