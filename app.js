/* BridgeRemit — frontend logic.
 * Part 1: cost comparison calculator (indicative demo rates).
 * Part 2: a real Stellar TESTNET payment, executed entirely in the browser
 *         against the public Horizon testnet API via the Stellar JS SDK.
 */

// ---------- Part 1: comparison calculator ----------
const XLM_IDR = 4000; // indicative demo rate: 1 XLM ≈ Rp 4,000
const CORRIDORS = {
  MY: { name: "Malaysia", ccy: "MYR", perIdr: 0.00028 },   // 1 IDR ≈ 0.00028 MYR (indicative)
  SG: { name: "Singapore", ccy: "SGD", perIdr: 0.000084 }, // 1 IDR ≈ 0.000084 SGD (indicative)
  SA: { name: "Saudi Arabia", ccy: "SAR", perIdr: 0.00023 }, // 1 IDR ≈ 0.00023 SAR (indicative)
  AE: { name: "United Arab Emirates", ccy: "AED", perIdr: 0.00022 },
  QA: { name: "Qatar", ccy: "QAR", perIdr: 0.00022 },
  KW: { name: "Kuwait", ccy: "KWD", perIdr: 0.0000185 },
  HK: { name: "Hong Kong", ccy: "HKD", perIdr: 0.00047 },
  TW: { name: "Taiwan", ccy: "TWD", perIdr: 0.0019 },
  JP: { name: "Japan", ccy: "JPY", perIdr: 0.0095 },
  KR: { name: "South Korea", ccy: "KRW", perIdr: 0.088 },
  CN: { name: "China", ccy: "CNY", perIdr: 0.00043 },
  TH: { name: "Thailand", ccy: "THB", perIdr: 0.0020 },
  PH: { name: "Philippines", ccy: "PHP", perIdr: 0.0035 },
  VN: { name: "Vietnam", ccy: "VND", perIdr: 1.6 },
  IN: { name: "India", ccy: "INR", perIdr: 0.0054 },
  PK: { name: "Pakistan", ccy: "PKR", perIdr: 0.017 },
  BD: { name: "Bangladesh", ccy: "BDT", perIdr: 0.0073 },
  US: { name: "United States", ccy: "USD", perIdr: 0.000060 },
  CA: { name: "Canada", ccy: "CAD", perIdr: 0.000084 },
  GB: { name: "United Kingdom", ccy: "GBP", perIdr: 0.000047 },
  EU: { name: "Eurozone (Germany, Netherlands, …)", ccy: "EUR", perIdr: 0.000055 },
  CH: { name: "Switzerland", ccy: "CHF", perIdr: 0.000053 },
  AU: { name: "Australia", ccy: "AUD", perIdr: 0.000092 },
  NZ: { name: "New Zealand", ccy: "NZD", perIdr: 0.00010 },
  TR: { name: "Türkiye", ccy: "TRY", perIdr: 0.0026 },
  EG: { name: "Egypt", ccy: "EGP", perIdr: 0.0029 },
  ZA: { name: "South Africa", ccy: "ZAR", perIdr: 0.0011 },
  BR: { name: "Brazil", ccy: "BRL", perIdr: 0.00032 }
};
const TRAD_PCT_FEE = 0.05;      // 5% traditional fee
const TRAD_FLAT_IDR = 50000;    // + Rp 50,000 flat
const TRAD_FX_MARGIN = 0.015;   // 1.5% FX margin on top
const STELLAR_FEE_XLM = 0.00001; // base fee for 1 operation (100 stroops)

const fmtIdr = (n) => "Rp " + Math.round(n).toLocaleString("id-ID");
const fmtCcy = (n, ccy) => n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + ccy;

function recalc() {
  const idr = Math.max(0, Number(document.getElementById("amountIdr").value || 0));
  const c = CORRIDORS[document.getElementById("corridor").value];

  // Traditional
  const tradFeeIdr = idr * TRAD_PCT_FEE + TRAD_FLAT_IDR;
  const tradGetsDest = Math.max(0, (idr - tradFeeIdr) * c.perIdr * (1 - TRAD_FX_MARGIN));

  // Stellar
  const stelFeeIdr = STELLAR_FEE_XLM * XLM_IDR;
  const stelGetsDest = Math.max(0, (idr - stelFeeIdr) * c.perIdr);

  document.getElementById("tradFee").textContent = `${fmtIdr(tradFeeIdr)} (${(TRAD_PCT_FEE * 100).toFixed(0)}% + flat + FX margin)`;
  document.getElementById("stelFee").textContent = `${fmtIdr(stelFeeIdr)} (0.00001 XLM network fee)`;
  document.getElementById("tradGets").textContent = fmtCcy(tradGetsDest, c.ccy);
  document.getElementById("stelGets").textContent = fmtCcy(stelGetsDest, c.ccy);
}
document.getElementById("amountIdr").addEventListener("input", recalc);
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
