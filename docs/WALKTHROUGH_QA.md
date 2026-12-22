# Krikbuzz Live — Judge Walkthrough Q&A

Concise engineering answers to the 3 core walkthrough questions.

## 1. How does a reconnecting fan get every missed ball without gaps or duplicates?
- Every persisted ball has a **strictly monotonic `seq`** generated inside a MySQL transaction with `SELECT ... FROM matches WHERE id = ? FOR UPDATE` and enforced by `UNIQUE (match_id, seq)`.
- Even when the `demo` match loops after 2 innings, `match.last_seq` **keeps increasing forever** instead of resetting to `0`, so reconnecting clients never stall.
- The frontend tracks `lastSeq` and reconnects with exponential backoff + jitter to:
  `/ws?matchId=demo&since=<lastSeq>`
- On connect, [hub.ts](../backend/src/ws/hub.ts) executes a 3-step protocol:
  1. **Buffer mode**: immediately adds the socket to the room with `isReplaying = true`. Any live ball broadcast while the DB query is running goes into `pendingBuffer` instead of jumping ahead.
  2. **Ordered DB replay**: queries `WHERE match_id = ? AND seq > ? ORDER BY seq ASC` and sends each missed ball, advancing `lastSentSeq`.
  3. **Deduplicated flush → live mode**: drains `pendingBuffer`, skipping any ball where `seq <= lastSentSeq`, then flips `isReplaying = false`.
- **Verified by test**: [ws-replay.test.ts](../backend/tests/ws-replay.test.ts) proves mid-replay overlap deduplication (`[1, 2, 3]`), real MySQL replay (`[3, 4, 5, 6]`), and **50 concurrent clients receiving a live ball in ~61ms** (budget: `<1000ms`).

## 2. How do you stop the AI from inventing stats (hallucinating)?
- **Commentary (M6a)**: runs **asynchronously after** the ball is committed and broadcast over WebSocket (so LLM latency never stalls the live feed). Prompt receives **only** that single ball's structured JSON (`over`, `ballInOver`, `bowler`, `striker`, `runsOffBat`, `extraType`, `isWicket`, `wicketType`), with a deterministic grounded template fallback.
- **"Ask the Match" (M6b)**:
  1. **Pre-LLM refusal guardrails** block questions the database fundamentally cannot answer (weather, toss winner, pitch report, stadium, future win predictions, player salaries/ages) with an immediate refusal.
  2. **Deterministic SQL/Prisma ground truth**: builds a verified snapshot directly from MySQL (`runs`, `wickets`, `overs`, `runRate`, `topScorer`, `leadingWicketTaker`, `totalFours`, `totalSixes`, per-player batting/bowling figures).
  3. **Strict grounding prompt + fallback**: LLM is instructed to answer strictly from `MATCH_DATA` JSON at `temperature: 0`; if disabled or unavailable, our deterministic grounded engine answers directly from exact SQL calculations.
- **Chat Moderation (M5)**: fast rule-based pre-filter blocks obvious threats/abuse in `<1ms` before optional LLM escalation, returning **HTTP 422** and logging blocked messages to MySQL for admin review without broadcasting.

## 3. What breaks first at 100,000 concurrent fans (and how do we scale)?
1. **Single-node WebSocket fan-out & file descriptors**: One Node.js process hits CPU/memory limits serializing and flushing sockets around tens of thousands of connections.
   - *Implemented*: pre-serialize JSON once per broadcast (`fanOutLocal`) + **G1 Redis Pub/Sub adapter** ([pubsub.ts](../backend/src/ws/pubsub.ts)) so multiple WS gateway containers fan out horizontally behind a load balancer.
2. **Reconnect thundering herd on MySQL**: If 100k fans drop briefly and reconnect simultaneously, 100k `SELECT ... WHERE seq > ?` queries overwhelm MySQL connections.
   - *Mitigation*: client-side **exponential backoff with jitter** (implemented in [useMatchSocket.ts](../frontend/src/hooks/useMatchSocket.ts)); next step at 100k is caching the latest ~500 balls per match in Redis streams/ring buffers.
3. **Chat write IOPS & LLM rate limits**: 100k fans chatting hits DB write throughput and external LLM quotas.
   - *Implemented*: sliding-window rate limit (`5 msgs / 10s`), fast rule-based moderation pre-filter before LLM escalation.
   - *Next step at 100k*: move rate-limit counters to Redis sorted sets and batch/queue chat writes asynchronously.
