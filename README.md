# SetPay Voice Desk

A phone hotline where anyone can **check a payment's status** or **create a
payment request** just by talking — no app, no smartphone, no typing. Built for
the **Twilio Voice AI Hackathon (Track 1: The Voice AI Agent)** with Twilio
Conversation Relay.

Voice matters for payments: many people in Indonesia run small businesses from
basic phones and shared devices. A number you can call — "check SP-1042" — is
the most accessible payment interface there is.

## What the agent does on a live call

1. **Check status** — say a reference ("SP-1042"); the agent reads back amount,
   payee, and status from the ledger. Unknown references get an honest
   "not found", never an invented status.
2. **Create a payment request** — say "pay 25 to Sari"; the agent **reads the
   amount and payee back and waits for a spoken yes** before recording anything.
3. **No double payments** — confirming twice (or a dropped-and-retried call)
   cannot create a duplicate: creation is idempotent per call + payee + amount.
   This carries SetPay's anti-double-payment design into voice.
4. **Barge-in friendly** — callers can interrupt; the agent stops, keeps state,
   and listens.

## Architecture

```
Caller ──► Twilio number ──► POST /voice (TwiML <ConversationRelay>)
                                  │  websocket
                                  ▼
                            /relay handler ──► voice-desk.js (tested brain)
                                  │                 ├─ intent parsing
                                  │                 ├─ confirmation state machine
                                  │                 └─ idempotent ledger
                                  ▼
                            spoken reply (Conversation Relay TTS)
```

The brain (`voice-desk.js`) is a deterministic, unit-tested core: every task
completes end-to-end with zero LLM cost, so the demo never dies on an API quota.
An LLM layer can be added in front of `handleTurn` for freer phrasing; the
confirmation + idempotency guarantees stay in the core either way.

## Run it

```bash
npm install
npm test            # 5 tests: intents, honest status, confirmation, idempotency, cancel
PUBLIC_HOST=your-public-host PORT=3000 npm start
```

Then point a Twilio number's Voice webhook at `https://your-public-host/voice`.
No phone handy? `POST /simulate {"text":"check SP-1042"}` runs the same brain
over HTTP.

## Judging access

Call the number in the Devpost submission, or use `/simulate`. Try:
"check SP-1041" (settled), "check SP-1042" (pending), then
"pay 30 to Dewi" → "yes" → call again and check the new reference.

## License

MIT — see `LICENSE`.
