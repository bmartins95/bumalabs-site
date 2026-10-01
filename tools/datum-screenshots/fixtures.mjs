// A fictional but consistent Datum account: price history, operations bought
// and sold at those historical prices, two wallet connections. Deterministic
// (seeded), so re-running the capture produces the same screenshots.
// All prices are USD, as the real backend returns them.

const TODAY = "2026-10-01";
const START = "2025-10-01";

const IMG = "https://coin-images.coingecko.com/coins/images";

export const COINS = {
  bitcoin: { symbol: "BTC", name: "Bitcoin", price: 96400, image: `${IMG}/1/large/bitcoin.png`, vol: 0.022 },
  ethereum: { symbol: "ETH", name: "Ethereum", price: 3720, image: `${IMG}/279/large/ethereum.png`, vol: 0.03 },
  solana: { symbol: "SOL", name: "Solana", price: 182.4, image: `${IMG}/4128/large/solana.png`, vol: 0.038 },
  binancecoin: { symbol: "BNB", name: "BNB", price: 640.5, image: `${IMG}/825/large/bnb-icon2_2x.png`, vol: 0.024 },
  chainlink: { symbol: "LINK", name: "Chainlink", price: 21.4, image: `${IMG}/877/large/chainlink-new-logo.png`, vol: 0.04 },
  "usd-coin": { symbol: "USDC", name: "USDC", price: 1, image: `${IMG}/6319/large/usdc.png`, vol: 0 },
};

// mulberry32: tiny seeded PRNG.
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function days(from, to) {
  const out = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

const DATES = days(START, TODAY);

// Random walk backwards from today's price, with a mild upward drift over the
// year so the portfolio ends in profit.
function history(coinId, seed) {
  const { price, vol } = COINS[coinId];
  const rand = rng(seed);
  const prices = new Array(DATES.length);
  prices[DATES.length - 1] = price;
  for (let i = DATES.length - 2; i >= 0; i--) {
    const shock = vol === 0 ? 0 : (rand() - 0.5) * 2 * vol;
    prices[i] = prices[i + 1] / (1 + 0.0012 + shock);
  }
  return Object.fromEntries(DATES.map((d, i) => [d, vol === 0 ? 1 : +prices[i].toFixed(price > 100 ? 2 : 4)]));
}

export const HISTORY = Object.fromEntries(Object.keys(COINS).map((id, i) => [id, history(id, 1000 + i * 97)]));

// "Last synced a few minutes ago", whenever the capture runs.
const syncedAt = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

export const CONNECTIONS = [
  {
    id: "conn-phantom",
    platformId: "phantom",
    kind: "extension",
    address: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
    label: "Phantom",
    autoSync: true,
    chains: ["solana"],
    status: "active",
    lastSyncedAt: syncedAt(12),
    createdAt: "2026-03-02T14:00:00Z",
    reviewedAt: "2026-03-02T14:05:00Z",
  },
  {
    id: "conn-metamask",
    platformId: "metamask",
    kind: "extension",
    address: "0x8ba1f109551bD432803012645Ac136ddd64DBA72",
    label: "MetaMask",
    autoSync: true,
    chains: ["base", "binance-smart-chain"],
    status: "active",
    lastSyncedAt: syncedAt(14),
    createdAt: "2026-02-11T10:00:00Z",
    reviewedAt: "2026-02-11T10:04:00Z",
  },
];

const PLATFORM_NAMES = { binance: "Binance", coinbase: "Coinbase", metamask: "MetaMask", phantom: "Phantom" };

// [date, coinId, type, qty, platformId, synced connection?]
const TRADES = [
  ["2025-11-04", "bitcoin", "Buy", 0.05, "binance"],
  ["2025-11-18", "ethereum", "Buy", 1.2, "binance"],
  ["2025-12-09", "usd-coin", "Buy", 2500, "coinbase"],
  ["2026-01-07", "solana", "Buy", 18, "coinbase"],
  ["2026-01-21", "bitcoin", "Buy", 0.03, "binance"],
  ["2026-02-12", "ethereum", "Buy", 0.6, "metamask", "conn-metamask", "base"],
  ["2026-02-26", "binancecoin", "Buy", 2.5, "metamask", "conn-metamask", "binance-smart-chain"],
  ["2026-03-03", "solana", "Buy", 12, "phantom", "conn-phantom", "solana"],
  ["2026-03-24", "chainlink", "Buy", 80, "binance"],
  ["2026-04-15", "bitcoin", "Sell", 0.02, "binance"],
  ["2026-05-06", "usd-coin", "Sell", 800, "coinbase"],
  ["2026-05-20", "ethereum", "Buy", 0.4, "binance"],
  ["2026-06-10", "solana", "Sell", 6, "phantom", "conn-phantom", "solana"],
  ["2026-07-01", "bitcoin", "Buy", 0.015, "binance"],
  ["2026-07-22", "chainlink", "Sell", 30, "binance"],
  ["2026-08-12", "binancecoin", "Buy", 1.2, "metamask", "conn-metamask", "binance-smart-chain"],
  ["2026-09-02", "ethereum", "Sell", 0.3, "metamask", "conn-metamask", "base"],
  ["2026-09-24", "solana", "Buy", 8, "phantom", "conn-phantom", "solana"],
];

export const OPS = TRADES.map(([date, coinId, type, qty, platformId, connectionId, chain], i) => {
  const price = HISTORY[coinId][date];
  const total = +(price * qty).toFixed(2);
  const fee = +(total * 0.001).toFixed(2);
  return {
    id: `op-${String(i + 1).padStart(2, "0")}`,
    date,
    coinId,
    symbol: COINS[coinId].symbol,
    name: COINS[coinId].name,
    type,
    qty,
    price,
    fee,
    total,
    platformId,
    platformName: PLATFORM_NAMES[platformId],
    currency: "USD",
    kind: "wallet",
    createdAt: `${date}T12:00:00Z`,
    ...(connectionId
      ? { source: "synced", connectionId, chain, txHash: `0x${(i + 1).toString(16).padStart(64, "a")}`, occurredAt: `${date}T12:00:00Z` }
      : { source: "manual" }),
  };
});

export const PRICES = Object.fromEntries(Object.entries(COINS).map(([id, c]) => [id, { price: c.price, image: c.image }]));

export const EXCHANGE_RATES = {
  rates: { USD: 1, BRL: 5.32, EUR: 0.92, GBP: 0.79, JPY: 148.2 },
  updatedAt: `${TODAY}T09:00:00Z`,
};

export const EXCHANGES = {
  exchanges: [
    { id: "binance", name: "Binance", logoUrl: null, kind: "exchange" },
    { id: "coinbase", name: "Coinbase", logoUrl: null, kind: "exchange" },
  ],
  updatedAt: `${TODAY}T09:00:00Z`,
};

export const USER = { email: "alex@example.com", name: "Alex" };
