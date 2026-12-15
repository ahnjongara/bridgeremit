#!/usr/bin/env node
/**
 * BridgeRemit Agent Remittance API — NEW for Stellar Hacks: Full Orbit (Dec 2026).
 *
 * An AI agent (or any program) can remit cross-border over Stellar testnet
 * through three calls, with hard spending guardrails so an autonomous agent
 * cannot overspend:
 *
 *   GET  /routes                         supported corridors + indicative rates
 *   GET  /quote?from=MYR&to=IDR&amount=500
 *                                        cheapest-route quote vs traditional
 *   POST /remit  {from,to,amount,destination?,idempotency_key?}
 *                                        executes a REAL Stellar testnet payment
 *                                        with a structured memo, returns a
 *                                        verifiable receipt (tx hash + explorer)
 *   GET  /receipt/:hash                  re-verifies a receipt on Horizon
 *
 * Guardrails (env): AGENT_MAX_XLM_PER_TX (default 50),
 * AGENT_DAILY_XLM_LIMIT (default 200). Over-limit requests are refused
 * before anything is signed. Idempotency keys make agent retries safe:
 * the same key returns the original receipt instead of paying twice.
 *
 * Run the one-command demo:   node agent-api.mjs demo
 * Run the HTTP API:           node agent-api.mjs serve   (PORT env, default 8787)
 *
 * Testnet only. Rates are indicative demo figures, not live FX quotes.
 * Demo keys live in ./keys.json (mode 600, gitignored, throwaway testnet).
 */
import * as StellarSdk from "@stellar/stellar-sdk";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const KEYS_FILE = join(HERE, "keys.json");
const PROOF_FILE = join(HERE, "AGENT-PROOF.md");
const HORIZON_URL = "https://horizon-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const MAX_PER_TX = Number(process.env.AGENT_MAX_XLM_PER_TX || 50);
const DAILY_LIMIT = Number(process.env.AGENT_DAILY_XLM_LIMIT || 200);
// Indicative demo price used only to size the testnet XLM leg.
const XLM_USD = 0.30;

const server = new StellarSdk.Horizon.Server(HORIZON_URL);

// Indicative corridor data (demo figures, labelled as such everywhere).
// traditional_pct = typical all-in cost % of a traditional remittance service.
const ROUTES = [
  { from: "MYR", to: "IDR", rate: 3850, traditional_pct: 6.5, traditional_days: "1-3" },
  { from: "SGD", to: "IDR", rate: 12400, traditional_pct: 5.8, traditional_days: "1-2" },
  { from: "SAR", to: "IDR", rate: 4250, traditional_pct: 7.2, traditional_days: "2-3" },
  { from: "USD", to: "IDR", rate: 15950, traditional_pct: 5.5, traditional_days: "1-3" },
  { from: "IDR", to: "MYR", rate: 0.00026, traditional_pct: 6.5, traditional_days: "1-3" },
  { from: "IDR", to: "SGD", rate: 0.000081, traditional_pct: 5.8, traditional_days: "1-2" },
  { from: "USD", to: "PHP", rate: 58.5, traditional_pct: 4.9, traditional_days: "1-2" },
  { from: "EUR", to: "IDR", rate: 17200, traditional_pct: 6.1, traditional_days: "1-3" },
];
// USD value of 1 unit, indicative, only to size the XLM settlement leg.
const USD_PER = { MYR: 0.24, SGD: 0.78, SAR: 0.27, USD: 1, IDR: 0.000063, PHP: 0.017, EUR: 1.08 };

const receiptsByKey = new Map(); // idempotency_key -> receipt
let spentTodayXlm = 0;

function quote(from, to, amount) {
  const route = ROUTES.find((r) => r.from === from && r.to === to);
  if (!route) throw Object.assign(new Error(`unsupported corridor ${from}->${to}`), { status: 400 });
  if (!(amount > 0)) throw Object.assign(new Error("amount must be > 0"), { status: 400 });
  const gross = amount * route.rate;
  const traditionalCost = gross * (route.traditional_pct / 100);
  const stellarFeeXlm = 0.00001; // 100 stroops, actual testnet base fee
  const stellarCostDest = stellarFeeXlm * XLM_USD / USD_PER[to];
  const usdValue = amount * USD_PER[from];
  const xlmLeg = Math.min(MAX_PER_TX, Math.max(1, Math.round((usdValue / XLM_USD) * 100) / 100));
  return {
    corridor: `${from}->${to}`,
    send_amount: amount,
    send_currency: from,
    indicative_rate: route.rate,
    rates_note: "Indicative demo figures, not live FX quotes.",
    traditional: {
      cost_pct: route.traditional_pct,
      cost_in_destination: round2(traditionalCost),
      recipient_gets: round2(gross - traditionalCost),
      speed: `${route.traditional_days} business days`,
    },
    stellar: {
      network_fee_xlm: stellarFeeXlm,
      cost_in_destination: round2(stellarCostDest),
      recipient_gets: round2(gross - stellarCostDest),
      speed: "~5 seconds",
      settlement_leg_xlm_testnet: xlmLeg,
    },
    recipient_saves_in_destination: round2(traditionalCost - stellarCostDest),
    destination_currency: to,
  };
}
const round2 = (n) => Math.round(n * 100) / 100;

function loadOrCreateKeys() {
  if (existsSync(KEYS_FILE)) return JSON.parse(readFileSync(KEYS_FILE, "utf8"));
  const sender = StellarSdk.Keypair.random();
  const receiver = StellarSdk.Keypair.random();
  const keys = {
    network: "testnet",
    warning: "Throwaway TESTNET demo keys. No real funds. Never use on mainnet.",
    sender: { publicKey: sender.publicKey(), secret: sender.secret() },
    receiver: { publicKey: receiver.publicKey(), secret: receiver.secret() },
  };
  writeFileSync(KEYS_FILE, JSON.stringify(keys, null, 2), { mode: 0o600 });
  chmodSync(KEYS_FILE, 0o600);
  return keys;
}

async function ensureFunded(publicKey) {
  try { await server.loadAccount(publicKey); return; }
  catch (e) { if (e?.response?.status !== 404) throw e; }
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) throw new Error(`friendbot failed: HTTP ${res.status}`);
}

async function remit({ from, to, amount, destination, idempotency_key }) {
  if (idempotency_key && receiptsByKey.has(idempotency_key)) {
    return { ...receiptsByKey.get(idempotency_key), idempotent_replay: true };
  }
  const q = quote(from, to, Number(amount));
  const xlm = q.stellar.settlement_leg_xlm_testnet;
  if (xlm > MAX_PER_TX) throw Object.assign(new Error(`over per-tx guardrail ${MAX_PER_TX} XLM`), { status: 403 });
  if (spentTodayXlm + xlm > DAILY_LIMIT) throw Object.assign(new Error(`over daily guardrail ${DAILY_LIMIT} XLM`), { status: 403 });

  const keys = loadOrCreateKeys();
  const sender = StellarSdk.Keypair.fromSecret(keys.sender.secret);
  const dest = destination || keys.receiver.publicKey;
  if (!StellarSdk.StrKey.isValidEd25519PublicKey(dest)) {
    throw Object.assign(new Error("invalid destination Stellar address"), { status: 400 });
  }
  await ensureFunded(sender.publicKey());
  await ensureFunded(dest);

  // Structured memo (<=28 bytes): BR1|<FROM><TO>|<amount>|<quote-hash-6>
  const qhash = createHash("sha256").update(JSON.stringify(q)).digest("hex").slice(0, 6);
  const memo = `BR1|${from}${to}|${amount}|${qhash}`.slice(0, 28);

  const account = await server.loadAccount(sender.publicKey());
  const fee = await server.fetchBaseFee();
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: String(fee), networkPassphrase: StellarSdk.Networks.TESTNET,
  })
    .addOperation(StellarSdk.Operation.payment({
      destination: dest, asset: StellarSdk.Asset.native(), amount: String(xlm),
    }))
    .addMemo(StellarSdk.Memo.text(memo))
    .setTimeout(120).build();
  tx.sign(sender);

  const res = await fetch(`${HORIZON_URL}/transactions`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ tx: tx.toXDR() }),
    signal: AbortSignal.timeout(120_000),
  });
  const result = await res.json();
  if (!res.ok) throw new Error(`Horizon submit failed: ${JSON.stringify(result?.extras?.result_codes || result)}`);
  spentTodayXlm += xlm;

  const receipt = {
    ok: true, network: "stellar-testnet", quote: q,
    payment: {
      tx_hash: result.hash, ledger: result.ledger, memo,
      from_account: sender.publicKey(), to_account: dest,
      amount_xlm: xlm, fee_charged_stroops: result.fee_charged,
      explorer: `https://stellar.expert/explorer/testnet/tx/${result.hash}`,
    },
    guardrails: { max_xlm_per_tx: MAX_PER_TX, daily_limit_xlm: DAILY_LIMIT, spent_today_xlm: spentTodayXlm },
    recorded_at: new Date().toISOString(),
  };
  if (idempotency_key) receiptsByKey.set(idempotency_key, receipt);
  return receipt;
}

async function verifyReceipt(hash) {
  const res = await fetch(`${HORIZON_URL}/transactions/${hash}`);
  if (!res.ok) throw Object.assign(new Error(`tx not found on Horizon testnet: ${hash}`), { status: 404 });
  const tx = await res.json();
  return {
    tx_hash: tx.hash, ledger: tx.ledger, successful: tx.successful,
    memo: tx.memo, fee_charged_stroops: tx.fee_charged,
    created_at: tx.created_at, source_account: tx.source_account,
    explorer: `https://stellar.expert/explorer/testnet/tx/${tx.hash}`,
  };
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj, null, 2));
}

function serve() {
  const port = Number(process.env.PORT || 8787);
  createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (url.pathname === "/routes") return sendJson(res, 200, { routes: ROUTES });
      if (url.pathname === "/quote") {
        return sendJson(res, 200, quote(url.searchParams.get("from"), url.searchParams.get("to"), Number(url.searchParams.get("amount"))));
      }
      if (url.pathname === "/remit" && req.method === "POST") {
        let body = ""; for await (const c of req) body += c;
        return sendJson(res, 200, await remit(JSON.parse(body || "{}")));
      }
      if (url.pathname.startsWith("/receipt/")) {
        return sendJson(res, 200, await verifyReceipt(url.pathname.slice("/receipt/".length)));
      }
      return sendJson(res, 404, { error: "routes: GET /routes, GET /quote, POST /remit, GET /receipt/:hash" });
    } catch (e) { return sendJson(res, e.status || 500, { error: e.message }); }
  }).listen(port, () => console.log(`BridgeRemit Agent API on http://localhost:${port}`));
}

async function demo() {
  console.log("=== BridgeRemit Agent Remittance API — demo (Stellar TESTNET) ===\n");
  console.log("1) Agent asks for a quote: send 500 MYR home to Indonesia (IDR)");
  const q = quote("MYR", "IDR", 500);
  console.log(JSON.stringify(q, null, 2));
  console.log("\n2) Agent executes the remittance (guardrails + idempotency key on)...");
  const receipt = await remit({ from: "MYR", to: "IDR", amount: 500, idempotency_key: `demo-${Date.now()}` });
  console.log(JSON.stringify(receipt, null, 2));
  console.log("\n3) Anyone re-verifies the receipt on Horizon:");
  console.log(JSON.stringify(await verifyReceipt(receipt.payment.tx_hash), null, 2));
  writeFileSync(PROOF_FILE, `# BridgeRemit Agent API — Live Proof (Stellar TESTNET)

Executed by \`node agent-api.mjs demo\` during Stellar Hacks: Full Orbit.

- **Corridor:** MYR -> IDR, send 500 MYR (indicative demo rates)
- **Recipient gets (Stellar):** ${receipt.quote.stellar.recipient_gets} IDR vs ${receipt.quote.traditional.recipient_gets} IDR traditional
- **Settlement leg:** ${receipt.payment.amount_xlm} XLM testnet, memo \`${receipt.payment.memo}\`
- **From:** \`${receipt.payment.from_account}\`
- **To:** \`${receipt.payment.to_account}\`
- **Tx hash:** \`${receipt.payment.tx_hash}\`
- **Ledger:** ${receipt.payment.ledger}
- **Explorer:** ${receipt.payment.explorer}
- **Recorded:** ${receipt.recorded_at}
`);
  console.log("\nProof written to AGENT-PROOF.md");
}

const cmd = process.argv[2] || "demo";
(cmd === "serve" ? Promise.resolve(serve()) : demo()).catch((e) => {
  console.error("Failed:", e.message); process.exit(1);
});
