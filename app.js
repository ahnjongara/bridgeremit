/* BridgeRemit — frontend logic.
 * Part 1: cost comparison calculator (indicative demo rates).
 * Part 2: a real Stellar TESTNET payment, executed entirely in the browser
 *         against the public Horizon testnet API via the Stellar JS SDK.
 */

// ---------- Part 1: comparison calculator ----------
// One FX table for the whole world: approximate IDR per 1 unit of the
// currency (indicative demo rates, Dec 2026 — NOT live quotes).
// The same table drives both directions: pick any currency to send FROM,
// and any destination currency to send TO.
const FX = {
  IDR: { name: "Indonesia",        ccy: "IDR", idrPerUnit: 1 },
  MYR: { name: "Malaysia",         ccy: "MYR", idrPerUnit: 3950 },
  SGD: { name: "Singapore",        ccy: "SGD", idrPerUnit: 12900 },
  SAR: { name: "Saudi Arabia",     ccy: "SAR", idrPerUnit: 4450 },
  AED: { name: "United Arab Emirates", ccy: "AED", idrPerUnit: 4550 },
  QAR: { name: "Qatar",            ccy: "QAR", idrPerUnit: 4590 },
  KWD: { name: "Kuwait",           ccy: "KWD", idrPerUnit: 54500 },
  OMR: { name: "Oman",             ccy: "OMR", idrPerUnit: 43400 },
  BHD: { name: "Bahrain",          ccy: "BHD", idrPerUnit: 44300 },
  JOD: { name: "Jordan",           ccy: "JOD", idrPerUnit: 23550 },
  HKD: { name: "Hong Kong",        ccy: "HKD", idrPerUnit: 2140 },
  TWD: { name: "Taiwan",           ccy: "TWD", idrPerUnit: 540 },
  JPY: { name: "Japan",            ccy: "JPY", idrPerUnit: 108 },
  KRW: { name: "South Korea",      ccy: "KRW", idrPerUnit: 11.4 },
  CNY: { name: "China",            ccy: "CNY", idrPerUnit: 2360 },
  THB: { name: "Thailand",         ccy: "THB", idrPerUnit: 520 },
  PHP: { name: "Philippines",      ccy: "PHP", idrPerUnit: 285 },
  VND: { name: "Vietnam",          ccy: "VND", idrPerUnit: 0.64 },
  INR: { name: "India",            ccy: "INR", idrPerUnit: 188 },
  PKR: { name: "Pakistan",         ccy: "PKR", idrPerUnit: 60 },
  BDT: { name: "Bangladesh",       ccy: "BDT", idrPerUnit: 137 },
  NPR: { name: "Nepal",            ccy: "NPR", idrPerUnit: 120 },
  LKR: { name: "Sri Lanka",        ccy: "LKR", idrPerUnit: 55 },
  MMK: { name: "Myanmar",          ccy: "MMK", idrPerUnit: 8 },
  KHR: { name: "Cambodia",         ccy: "KHR", idrPerUnit: 4.2 },
  LAK: { name: "Laos",             ccy: "LAK", idrPerUnit: 0.78 },
  BND: { name: "Brunei",           ccy: "BND", idrPerUnit: 12900 },
  MOP: { name: "Macau",            ccy: "MOP", idrPerUnit: 2080 },
  MNT: { name: "Mongolia",         ccy: "MNT", idrPerUnit: 4.7 },
  ILS: { name: "Israel",           ccy: "ILS", idrPerUnit: 5150 },
  IQD: { name: "Iraq",             ccy: "IQD", idrPerUnit: 12.8 },
  UZS: { name: "Uzbekistan",       ccy: "UZS", idrPerUnit: 1.4 },
  USD: { name: "United States",    ccy: "USD", idrPerUnit: 16700 },
  CAD: { name: "Canada",           ccy: "CAD", idrPerUnit: 11900 },
  GBP: { name: "United Kingdom",   ccy: "GBP", idrPerUnit: 22400 },
  EUR: { name: "Eurozone (Germany, Netherlands, …)", ccy: "EUR", idrPerUnit: 19500 },
  CHF: { name: "Switzerland",      ccy: "CHF", idrPerUnit: 20800 },
  AUD: { name: "Australia",        ccy: "AUD", idrPerUnit: 11000 },
  NZD: { name: "New Zealand",      ccy: "NZD", idrPerUnit: 9600 },
  TRY: { name: "Türkiye",          ccy: "TRY", idrPerUnit: 390 },
  EGP: { name: "Egypt",            ccy: "EGP", idrPerUnit: 350 },
  ZAR: { name: "South Africa",     ccy: "ZAR", idrPerUnit: 970 },
  BRL: { name: "Brazil",           ccy: "BRL", idrPerUnit: 3050 },
  RUB: { name: "Russia",           ccy: "RUB", idrPerUnit: 210 },
  PLN: { name: "Poland",           ccy: "PLN", idrPerUnit: 4650 },
  SEK: { name: "Sweden",           ccy: "SEK", idrPerUnit: 1780 },
  NOK: { name: "Norway",           ccy: "NOK", idrPerUnit: 1650 },
  DKK: { name: "Denmark",          ccy: "DKK", idrPerUnit: 2610 },
  MXN: { name: "Mexico",           ccy: "MXN", idrPerUnit: 920 },
  ARS: { name: "Argentina",        ccy: "ARS", idrPerUnit: 11.5 },
  CLP: { name: "Chile",            ccy: "CLP", idrPerUnit: 17.5 },
  COP: { name: "Colombia",         ccy: "COP", idrPerUnit: 4.4 },
  PEN: { name: "Peru",             ccy: "PEN", idrPerUnit: 4900 },
  NGN: { name: "Nigeria",          ccy: "NGN", idrPerUnit: 11 },
  KES: { name: "Kenya",            ccy: "KES", idrPerUnit: 129 },
  GHS: { name: "Ghana",            ccy: "GHS", idrPerUnit: 1050 },
  MAD: { name: "Morocco",          ccy: "MAD", idrPerUnit: 1800 },
  DZD: { name: "Algeria",          ccy: "DZD", idrPerUnit: 128 }
};
// Destinations = every currency in the table except IDR itself.
const DESTINATIONS = Object.keys(FX).filter((k) => k !== "IDR");

// Fill both dropdowns from the one FX table, so the lists can never drift.
function fillSelect(el, codes, def) {
  el.innerHTML = codes.map((k) => {
    const f = FX[k];
    const label = k === "IDR" ? "Indonesia (IDR)" : `${f.name} (${f.ccy})`;
    return `<option value="${k}"${k === def ? " selected" : ""}>${label}</option>`;
  }).join("");
}
fillSelect(document.getElementById("sendCcy"), Object.keys(FX), "IDR");
fillSelect(document.getElementById("corridor"), DESTINATIONS, "MYR");

const XLM_IDR = 4000; // indicative demo rate: 1 XLM ≈ Rp 4,000
const TRAD_PCT_FEE = 0.05;      // 5% traditional fee
const TRAD_FLAT_IDR = 50000;    // + Rp 50,000 flat (converted to IDR)
const TRAD_FX_MARGIN = 0.015;   // 1.5% FX margin on top
const STELLAR_FEE_XLM = 0.00001; // base fee for 1 operation (100 stroops)

const fmtIdr = (n) => "Rp " + Math.round(n).toLocaleString("id-ID");
const fmtCcy = (n, ccy) => n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + ccy;

function recalc() {
  const send = FX[document.getElementById("sendCcy").value];
  const dest = FX[document.getElementById("corridor").value];
  const amount = Math.max(0, Number(document.getElementById("amountIdr").value || 0));
  const idr = amount * send.idrPerUnit; // everything is compared in IDR terms

  // Traditional
  const tradFeeIdr = idr * TRAD_PCT_FEE + TRAD_FLAT_IDR;
  const tradGetsDest = Math.max(0, (idr - tradFeeIdr) / dest.idrPerUnit * (1 - TRAD_FX_MARGIN));

  // Stellar
  const stelFeeIdr = STELLAR_FEE_XLM * XLM_IDR;
  const stelGetsDest = Math.max(0, (idr - stelFeeIdr) / dest.idrPerUnit);

  document.getElementById("amountLabel").textContent = `Amount to send (${send.ccy})`;
  document.getElementById("idrEquiv").textContent =
    send.ccy === "IDR" ? "" : `≈ ${fmtIdr(idr)} at the indicative demo rate`;
  document.getElementById("tradFee").textContent = `${fmtIdr(tradFeeIdr)} (${(TRAD_PCT_FEE * 100).toFixed(0)}% + flat + FX margin)`;
  document.getElementById("stelFee").textContent = `${fmtIdr(stelFeeIdr)} (0.00001 XLM network fee)`;
  document.getElementById("tradGets").textContent = fmtCcy(tradGetsDest, dest.ccy);
  document.getElementById("stelGets").textContent = fmtCcy(stelGetsDest, dest.ccy);
}
document.getElementById("amountIdr").addEventListener("input", recalc);
document.getElementById("sendCcy").addEventListener("change", recalc);
document.getElementById("corridor").addEventListener("change", recalc);
recalc();

// ---------- Part 2: live testnet payment ----------
const HORIZON = "https://horizon-testnet.stellar.org";
const DEMO_AMOUNT = "10"; // XLM (testnet)
const statusEl = document.getElementById("status");
const log = (line) => { statusEl.textContent += (statusEl.textContent ? "\n" : "") + line; };

async function fundWithFriendbot(pub) {
  const r = await fetch("https://friendbot.stellar.org?addr=" + encodeURIComponent(pub));
  if (!r.ok) throw new Error("friendbot failed: HTTP " + r.status);
}

async function runDemo() {
  const btn = document.getElementById("runDemo");
  btn.disabled = true;
  statusEl.textContent = "";
  try {
    if (typeof StellarSdk === "undefined") throw new Error("Stellar SDK failed to load from CDN — check your connection and reload.");
    const server = new StellarSdk.Horizon.Server(HORIZON);

    log("Generating two throwaway testnet accounts in your browser…");
    const sender = StellarSdk.Keypair.random();
    const receiver = StellarSdk.Keypair.random();
    log("Sender:   " + sender.publicKey());
    log("Receiver: " + receiver.publicKey());

    log("Funding both accounts with friendbot (10,000 test XLM each)…");
    await fundWithFriendbot(sender.publicKey());
    await fundWithFriendbot(receiver.publicKey());

    const source = await server.loadAccount(sender.publicKey());
    const fee = await server.fetchBaseFee();
    const tx = new StellarSdk.TransactionBuilder(source, {
      fee: String(fee),
      networkPassphrase: StellarSdk.Networks.TESTNET
    })
      .addOperation(StellarSdk.Operation.payment({
        destination: receiver.publicKey(),
        asset: StellarSdk.Asset.native(),
        amount: DEMO_AMOUNT
      }))
      .addMemo(StellarSdk.Memo.text("BridgeRemit demo"))
      .setTimeout(120)
      .build();
    tx.sign(sender);

    log(`Sending ${DEMO_AMOUNT} XLM (testnet)…`);
    // Submit via raw Horizon REST with a long timeout (same envelope the SDK built & signed).
    const res = await fetch(HORIZON + "/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ tx: tx.toXDR() }),
      signal: AbortSignal.timeout(120000)
    });
    const result = await res.json();
    if (!res.ok) throw new Error("Horizon rejected the transaction: " + JSON.stringify(result?.extras?.result_codes || result));

    const link = "https://stellar.expert/explorer/testnet/tx/" + result.hash;
    log("✅ Payment confirmed in ledger " + result.ledger);
    log("Tx hash: " + result.hash);
    statusEl.innerHTML = statusEl.textContent.replace(/Tx hash: .*/, "") +
      `Verify it yourself: <a href="${link}" target="_blank" rel="noopener">${link}</a>`;
  } catch (e) {
    log("❌ Demo failed: " + (e.message || e));
  } finally {
    btn.disabled = false;
  }
}
document.getElementById("runDemo").addEventListener("click", runDemo);
