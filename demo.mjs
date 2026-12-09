#!/usr/bin/env node
/**
 * BridgeRemit — end-to-end demo payment on Stellar TESTNET.
 *
 * Flow:
 *  1. Load (or generate) two FRESH testnet keypairs, stored in ./keys.json (mode 600).
 *     These are throwaway demo keys for testnet only — never mainnet, never real funds.
 *  2. Fund both accounts with friendbot (10,000 test XLM each) if they are not funded yet.
 *  3. Send a payment of DEMO_AMOUNT_XLM from the "sender" account to the "receiver"
 *     account with memo "BridgeRemit demo".
 *  4. Print the transaction hash + Stellar Expert testnet explorer link,
 *     and write them to ./PROOF.md.
 *
 * Run:  node demo.mjs
 */
import * as StellarSdk from "@stellar/stellar-sdk";
import { readFileSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const KEYS_FILE = join(HERE, "keys.json");
const PROOF_FILE = join(HERE, "PROOF.md");

const HORIZON_URL = "https://horizon-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const DEMO_AMOUNT_XLM = "25"; // demo remittance amount in test XLM
const MEMO_TEXT = "BridgeRemit demo";

const server = new StellarSdk.Horizon.Server(HORIZON_URL);

function loadOrCreateKeys() {
  if (existsSync(KEYS_FILE)) {
    const keys = JSON.parse(readFileSync(KEYS_FILE, "utf8"));
    console.log("Loaded existing demo keypairs from keys.json");
    return keys;
  }
  const sender = StellarSdk.Keypair.random();
  const receiver = StellarSdk.Keypair.random();
  const keys = {
    network: "testnet",
    warning: "Throwaway TESTNET demo keys generated for BridgeRemit. No real funds. Never use on mainnet.",
    sender: { publicKey: sender.publicKey(), secret: sender.secret() },
    receiver: { publicKey: receiver.publicKey(), secret: receiver.secret() },
  };
  writeFileSync(KEYS_FILE, JSON.stringify(keys, null, 2), { mode: 0o600 });
  chmodSync(KEYS_FILE, 0o600);
  console.log("Generated fresh testnet demo keypairs -> keys.json (mode 600)");
  return keys;
}

async function ensureFunded(publicKey, label) {
  try {
    const account = await server.loadAccount(publicKey);
    const native = account.balances.find((b) => b.asset_type === "native");
    console.log(`${label} already funded: ${native ? native.balance : "0"} XLM (${publicKey})`);
    return;
  } catch (e) {
    if (e?.response?.status !== 404) throw e;
  }
  console.log(`${label} not funded yet — calling friendbot...`);
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) throw new Error(`friendbot failed for ${label}: HTTP ${res.status} ${await res.text()}`);
  const account = await server.loadAccount(publicKey);
  const native = account.balances.find((b) => b.asset_type === "native");
  console.log(`${label} funded: ${native.balance} XLM (${publicKey})`);
}

async function main() {
  console.log("=== BridgeRemit testnet demo payment ===\n");
  const keys = loadOrCreateKeys();
  const senderKeys = StellarSdk.Keypair.fromSecret(keys.sender.secret);
  const receiverPub = keys.receiver.publicKey;

  await ensureFunded(senderKeys.publicKey(), "Sender  ");
  await ensureFunded(receiverPub, "Receiver");

  const sourceAccount = await server.loadAccount(senderKeys.publicKey());
  const fee = await server.fetchBaseFee();

  const tx = new StellarSdk.TransactionBuilder(sourceAccount, {
    fee: String(fee),
    networkPassphrase: StellarSdk.Networks.TESTNET,
  })
    .addOperation(
      StellarSdk.Operation.payment({
        destination: receiverPub,
        asset: StellarSdk.Asset.native(),
        amount: DEMO_AMOUNT_XLM,
      })
    )
    .addMemo(StellarSdk.Memo.text(MEMO_TEXT))
    .setTimeout(120)
    .build();

  tx.sign(senderKeys);
  console.log(`\nSubmitting payment: ${DEMO_AMOUNT_XLM} XLM  ${senderKeys.publicKey()} -> ${receiverPub}`);

  // Submit via raw Horizon REST (fetch) with a generous timeout — the SDK's
  // built-in HTTP client timed out on this network before; the envelope is
  // still built and signed entirely by the Stellar SDK above.
  const envelope = tx.toXDR();
  const submitRes = await fetch(`${HORIZON_URL}/transactions`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ tx: envelope }),
    signal: AbortSignal.timeout(120_000),
  });
  const result = await submitRes.json();
  if (!submitRes.ok) {
    throw new Error(
      `Horizon submit failed: HTTP ${submitRes.status} ${JSON.stringify(result?.extras?.result_codes || result)}`
    );
  }

  const explorer = `https://stellar.expert/explorer/testnet/tx/${result.hash}`;
  console.log("\n✅ Payment successful on Stellar TESTNET");
  console.log(`Tx hash : ${result.hash}`);
  console.log(`Ledger  : ${result.ledger}`);
  console.log(`Explorer: ${explorer}`);

  const receiverAfter = await server.loadAccount(receiverPub);
  const recvNative = receiverAfter.balances.find((b) => b.asset_type === "native");
  console.log(`Receiver balance now: ${recvNative.balance} XLM`);

  const proof = `# BridgeRemit — Live Demo Proof (Stellar TESTNET)

One full demo payment executed end-to-end by \`node demo.mjs\`.

- **Network:** Stellar testnet (\`https://horizon-testnet.stellar.org\`)
- **Amount:** ${DEMO_AMOUNT_XLM} XLM (testnet)
- **Memo:** ${MEMO_TEXT}
- **From (demo sender):** \`${senderKeys.publicKey()}\`
- **To (demo receiver):** \`${receiverPub}\`
- **Transaction hash:** \`${result.hash}\`
- **Ledger:** ${result.ledger}
- **Explorer:** ${explorer}
- **Recorded:** ${new Date().toISOString()}

Verify it yourself: open the explorer link — it is a public testnet transaction,
independent of this repository.
`;
  writeFileSync(PROOF_FILE, proof);
  console.log("\nProof written to PROOF.md");
}

main().catch((err) => {
  console.error("\n❌ Demo failed:", err?.response?.data?.extras?.result_codes || err.message || err);
  process.exit(1);
});
