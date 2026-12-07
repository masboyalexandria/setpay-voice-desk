import { test } from "node:test";
import assert from "node:assert/strict";
import { createLedger, DEMO_SEED, parseIntent, handleTurn } from "../voice-desk.js";

test("parseIntent reads references, amounts, and confirmations", () => {
  assert.deepEqual(parseIntent("check SP-1042"), { intent: "check_status", ref: "SP-1042" });
  assert.equal(parseIntent("pay 25 to Sari").intent, "create_payment");
  assert.equal(parseIntent("pay 25 to Sari").amount, 25);
  assert.equal(parseIntent("pay 25 to Sari").payee, "Sari");
  assert.equal(parseIntent("yes").intent, "confirm");
});

test("status check answers from the ledger, never invents", () => {
  const ledger = createLedger(DEMO_SEED);
  const hit = handleTurn(ledger, {}, "what is the status of SP-1041");
  assert.match(hit.reply, /settled/);
  const miss = handleTurn(ledger, {}, "check SP-9999");
  assert.match(miss.reply, /cannot find/);
});

test("create flow requires read-back confirmation before recording", () => {
  const ledger = createLedger(DEMO_SEED);
  const before = ledger.size();
  const ask = handleTurn(ledger, {}, "pay 30 to Dewi", "call-1");
  assert.match(ask.reply, /confirm/i);
  assert.equal(ledger.size(), before, "nothing recorded before confirmation");
  const done = handleTurn(ledger, ask.state, "yes", "call-1");
  assert.match(done.reply, /SP-1043/);
  assert.equal(ledger.size(), before + 1);
});

test("confirming twice does not double-create (idempotency)", () => {
  const ledger = createLedger(DEMO_SEED);
  const ask = handleTurn(ledger, {}, "pay 30 to Dewi", "call-9");
  handleTurn(ledger, ask.state, "yes", "call-9");
  const again = handleTurn(ledger, ask.state, "yes", "call-9");
  assert.match(again.reply, /already exists|did not create a duplicate/);
  assert.equal(ledger.size(), DEMO_SEED.length + 1);
});

test("cancel records nothing", () => {
  const ledger = createLedger(DEMO_SEED);
  const ask = handleTurn(ledger, {}, "pay 30 to Dewi", "call-2");
  const out = handleTurn(ledger, ask.state, "no", "call-2");
  assert.match(out.reply, /Cancelled/);
  assert.equal(ledger.size(), DEMO_SEED.length);
});
