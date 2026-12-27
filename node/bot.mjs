// Northstar Quality Momentum — live paper-trading bot for predicted-stocks-week-01.
//
// Strategy (tuned for MPPM gamma=10, which heavily penalises variance):
//   * Universe: SPY, QQQ, AAPL, MSFT, NVDA (liquid US equities/ETFs on predicted.gg).
//   * Signal: 20-trading-day momentum from Yahoo daily closes (free, no key).
//   * Hold the two strongest names with positive momentum, 10% of equity each
//     (20% gross exposure max — deliberately small so daily variance stays tiny
//     against the gamma=10 penalty, while still beating the cash par floor in
//     an up tape). If nothing has positive momentum, stay in cash.
//   * Each run rebalances toward target weights in small tranches, tagging
//     every order client_order_id "mf1.<commit8>.<n>".
//
// Env: CT_API_KEY (required), RACE_COMMIT8 (required), DRY_RUN=1 to only print.
// State (order counter) lives outside the repo: ~/.predicted/stocks-state.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';

const API = process.env.PREDICTED_API_URL || 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const COMMIT8 = process.env.RACE_COMMIT8;
const DRY = process.env.DRY_RUN === '1';
if (!KEY) throw new Error('CT_API_KEY required');
if (!/^[0-9a-f]{8}$/i.test(COMMIT8 || '')) throw new Error('RACE_COMMIT8 required (8 hex chars)');

const UNIVERSE = ['SPY', 'QQQ', 'AAPL', 'MSFT', 'NVDA'];
const WEIGHT_EACH = 0.10;      // per name, fraction of equity
const MAX_NAMES = 2;
const TRANCHE_USD = 2500;      // split rebalances into tranches for fill count
const MIN_TRADE_USD = 400;

const statePath = resolve(homedir(), '.predicted', 'stocks-state.json');
let state = { n: 0 };
try { state = JSON.parse(readFileSync(statePath, 'utf8')); } catch {}
function saveState() {
  mkdirSync(resolve(homedir(), '.predicted'), { recursive: true });
  writeFileSync(statePath, JSON.stringify(state), { mode: 0o600 });
}

async function api(path, init = {}) {
  const res = await fetch(API + path, {
    ...init,
    headers: { accept: 'application/json', 'content-type': 'application/json', authorization: `Bearer ${KEY}`, ...(init.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${text.slice(0, 300)}`);
  return JSON.parse(text);
}

// Yahoo Finance chart API daily closes (free, no key).
async function closes(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=3mo&interval=1d`;
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 northstar-momentum-bot/1.0' } });
  if (!res.ok) throw new Error(`yahoo ${symbol}: HTTP ${res.status}`);
  const data = await res.json();
  const result = data.chart?.result?.[0];
  const raw = result?.indicators?.quote?.[0]?.close || [];
  const out = raw.filter((x) => Number.isFinite(x) && x > 0);
  const live = result?.meta?.regularMarketPrice;
  if (Number.isFinite(live) && live > 0) out.push(live);
  if (out.length < 25) throw new Error(`yahoo ${symbol}: only ${out.length} closes`);
  return out;
}

async function main() {
  const account = await api('/v1/account');
  const equity = Number(account.cash) + Number(account.net_market_value || 0);
  const positions = await api('/v1/positions');
  const held = new Map();
  for (const p of positions.items || positions.positions || []) {
    held.set(p.symbol, Number(p.qty ?? p.quantity ?? 0));
  }
  console.log(`equity≈$${equity.toFixed(2)} cash=$${account.cash} positions=${JSON.stringify([...held])}`);

  const scored = [];
  for (const sym of UNIVERSE) {
    const c = await closes(sym);
    const last = c[c.length - 1];
    const mom20 = last / c[c.length - 21] - 1;
    const mom5 = last / c[c.length - 6] - 1;
    scored.push({ sym, last, score: 0.7 * mom20 + 0.3 * mom5 });
    console.log(`${sym} last=${last} mom20=${(mom20 * 100).toFixed(2)}% mom5=${(mom5 * 100).toFixed(2)}%`);
  }
  const picks = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, MAX_NAMES);
  const target = new Map(picks.map((p) => [p.sym, { usd: equity * WEIGHT_EACH, price: p.last }]));
  console.log('picks:', picks.map((p) => p.sym).join(',') || '(cash)');

  // Sell anything held that is no longer picked; trim/add toward targets.
  const orders = [];
  for (const [sym, qty] of held) {
    if (qty > 0 && !target.has(sym)) orders.push({ sym, side: 'sell', qty });
  }
  for (const [sym, t] of target) {
    const wantQty = Math.floor(t.usd / t.price);
    const haveQty = held.get(sym) || 0;
    const diff = wantQty - haveQty;
    if (Math.abs(diff) * t.price < MIN_TRADE_USD) continue;
    // Split into tranches so the race sees several genuine fills per session.
    let remaining = Math.abs(diff);
    const perTranche = Math.max(1, Math.floor(TRANCHE_USD / t.price));
    while (remaining > 0) {
      const q = Math.min(perTranche, remaining);
      orders.push({ sym, side: diff > 0 ? 'buy' : 'sell', qty: q });
      remaining -= q;
    }
  }

  for (const o of orders) {
    state.n += 1;
    const body = {
      client_order_id: `mf1.${COMMIT8.toLowerCase()}.${state.n}`,
      symbol: o.sym, asset_class: 'stock', side: o.side, type: 'market',
      qty: String(o.qty), time_in_force: 'day',
    };
    if (DRY) { console.log('DRY', JSON.stringify(body)); continue; }
    const accepted = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
    console.log('order', body.client_order_id, o.side, o.qty, o.sym, '->', accepted.order?.status || accepted.receipt?.order_id || 'accepted');
    saveState();
  }
  if (!orders.length) console.log('no trades needed');
}

main().catch((e) => { console.error(e.message); process.exit(1); });
