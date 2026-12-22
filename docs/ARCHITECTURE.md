# Krikbuzz Live — Architecture & System Design (Phase 01)

## 1. High-Level Architecture

```text
Mobile-First React Client (TS + Vite)
   │  REST (HTTPS / Bearer JWT)              WebSocket (/ws?matchId=<id>&since=<seq>)
   ▼                                          ▼
Express API Server (TS)  ◄──────────────►  Native WS Hub (per-match rooms)
   │                                          │
   ├── Auth & RBAC Middleware (fan / admin)   ├── Replay Buffer Query (seq > since)
   ├── Zod Request Validation                 └── Optional Redis Pub/Sub (G1 scaling)
   ├── Domain Services (score, predictions, chat moderation, AI, Cloudinary)
   ├── Ball Simulator (always-live `demo`, <= 3s/ball)
   └── Prisma ORM  ──────────────────────►  MySQL 8.0
                                               ├── users
                                               ├── teams / players (Cloudinary URLs)
                                               ├── matches (atomic last_seq counter)
                                               ├── balls (UNIQUE match_id, seq)
                                               ├── predictions (UNIQUE user, match, innings, over)
                                               └── chat_messages
```

## 2. Why Native `ws` Instead of Socket.IO
The evaluation contract connects directly to:
`/ws?matchId=<id>&since=<seq>` and expects raw JSON frames (`{ "type": "ball", "seq": 12, ... }`).
Socket.IO uses a custom handshake and packet prefix protocol that breaks plain WebSocket test clients. Using native `ws` satisfies the contract cleanly with lower per-connection overhead.

## 3. Reconnect & Missed-Ball Replay Guarantee (M3)
1. Each client tracks `lastSeq` (highest ball `seq` processed locally).
2. On disconnect + reconnect, the client connects to `/ws?matchId=demo&since=<lastSeq>`.
3. Server joins the socket in **buffering mode** (holds any concurrent live balls arriving mid-replay).
4. Server queries MySQL: `SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC`.
5. Server streams every missed ball in strict ascending `seq` order, then flushes buffered live balls with `seq > lastReplayedSeq` (deduplicating overlaps), and switches to **live mode**.
6. Result: zero gaps, zero duplicates, strictly ordered delivery.

## 4. Database Guarantees (MySQL 8.0 + Prisma)
- **Monotonic ball sequence**: `matches.last_seq` incremented inside a Prisma transaction + `UNIQUE (match_id, seq)` on `balls`.
- **No double predictions**: `UNIQUE (user_id, match_id, innings, over_number)` on `predictions`.
- **Atomic over scoring**: Locking + awarding points (`10` exact, `3` adjacent) runs inside a single DB transaction.
- **Exact cricket math**: Legal balls only (`extra_type NOT IN ('wide', 'no_ball')`) advance overs and balls-faced counts.

## 5. Grounded, Non-Blocking AI (M6)
- **Commentary**: Ball is persisted and broadcast over WS *immediately*. AI commentary runs asynchronously afterward from structured ball facts only, then updates the ball and pushes a `commentary` patch event.
- **Ask the Match**: Server runs deterministic SQL/Prisma aggregations (runs, wickets, striker stats, top scorer, economy, current over), passes **only** that verified JSON snapshot to the LLM with strict instructions to refuse unanswerable questions and never invent numbers.

## 6. Player Media (Cloudinary)
- `teams.logo_url` / `teams.logo_public_id` and `players.image_url` / `players.image_public_id` store optimized HTTPS Cloudinary URLs and public IDs.
- Backend `cloudinaryService` stays safely disabled when env keys are empty, so the app runs cleanly without Cloudinary configured yet.

## 7. What Breaks First at 100,000 Concurrent Fans
1. **Single-node WebSocket fan-out**: One Node process hits CPU/event-loop saturation around serializing & sending JSON to 100k sockets + OS file descriptor limits. *Mitigation*: Horizontal WS gateways behind a load balancer + Redis pub/sub (`G1`) + pre-serialized payload buffers (serialize once per ball, send the same buffer to all sockets).
2. **Reconnect thundering herd**: After a brief blip, 100k clients hitting `WHERE seq > ?` on MySQL simultaneously spikes DB CPU/connections. *Mitigation*: Cache recent balls (e.g., last 500 per match) in Redis / in-memory ring buffer + client exponential backoff with jitter.
3. **Chat writes & moderation latency**: 100k fans sending messages hits MySQL write IOPS and LLM rate limits. *Mitigation*: Batch/queue chat persistence, Redis sliding-window rate limits, fast rule-based pre-filter before LLM moderation.
