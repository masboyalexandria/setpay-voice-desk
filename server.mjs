// SetPay Voice Desk — server.
// - GET  /voice        -> TwiML that connects the call to Conversation Relay.
// - WS   /relay        -> Conversation Relay websocket (Twilio sends JSON events:
//                         setup / prompt / dtmf / interrupt / error). We reply with
//                         {"type":"text","token":"...","last":true} frames.
// - GET  /health       -> liveness for judges/hosting.
// - POST /simulate     -> text-only demo of the same brain (no phone needed):
//                         {"text":"check SP-1042"} -> {"reply":"..."}.
// The conversation brain lives in voice-desk.js and is unit-tested. An LLM can be
// layered in front of handleTurn later; the deterministic core already completes
// every task end-to-end, which keeps the demo reliable and the cost at zero.

import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { createLedger, DEMO_SEED, handleTurn, GREETING } from "./voice-desk.js";

const ledger = createLedger(DEMO_SEED);
const port = process.env.PORT || 3000;
const publicHost = process.env.PUBLIC_HOST || `localhost:${port}`;

const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="wss://${publicHost}/relay" welcomeGreeting="${GREETING}" />
  </Connect>
</Response>`;

const server = createServer((req, res) => {
  if (req.url === "/voice") {
    res.writeHead(200, { "content-type": "text/xml" });
    return res.end(twiml);
  }
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ ok: true, payments: ledger.size() }));
  }
  if (req.url === "/simulate" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      try {
        const { text, state } = JSON.parse(body || "{}");
        const out = handleTurn(ledger, state || {}, text || "", "simulate");
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(out));
      } catch {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "bad json" }));
      }
    });
    return;
  }
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("SetPay Voice Desk — POST /simulate or call the Twilio number.");
});

const wss = new WebSocketServer({ server, path: "/relay" });
wss.on("connection", (ws) => {
  let state = {};
  let callId = "call";
  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === "setup") {
      callId = msg.callSid || callId;
      return; // welcomeGreeting already spoken by Twilio
    }
    if (msg.type === "prompt") {
      const out = handleTurn(ledger, state, msg.voicePrompt || "", callId);
      state = out.state;
      ws.send(JSON.stringify({ type: "text", token: out.reply, last: true }));
    }
    if (msg.type === "interrupt") {
      // Caller barged in: stop speaking, keep state, wait for the next prompt.
      ws.send(JSON.stringify({ type: "text", token: "", last: true }));
    }
  });
});

server.listen(port, () => console.log(`SetPay Voice Desk on http://localhost:${port} (relay wss://${publicHost}/relay)`));
