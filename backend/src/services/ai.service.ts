import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  source: 'rule_filter' | 'llm' | 'fallback';
}

export interface BallCommentaryInput {
  innings: number;
  over: number;
  ballInOver: number;
  bowlerName: string;
  strikerName: string;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: 'none' | 'wide' | 'no_ball' | 'bye' | 'leg_bye';
  isWicket: boolean;
  wicketType: string | null;
}

export interface GroundedBatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
}

export interface GroundedBowlerStat {
  name: string;
  overs: string;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface GroundedMatchSnapshot {
  matchId: string;
  title: string;
  status: string;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  totalBallsRecorded: number;
  totalFours: number;
  totalSixes: number;
  topScorer: GroundedBatterStat | null;
  leadingWicketTaker: GroundedBowlerStat | null;
  batters: GroundedBatterStat[];
  bowlers: GroundedBowlerStat[];
  lastBallSummary: string | null;
  innings1Score: { runs: number; wickets: number; overs: string };
  innings2Score: { runs: number; wickets: number; overs: string };
}

// Fast rule-based pre-filter for obvious abuse/threats/slurs/harassment.
const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(kill\s+yourself|kys|i\s+will\s+kill\s+you|die\s+you\s+idiot)\b/i, reason: 'Violent threat or self-harm encouragement' },
  { pattern: /\b(fuck(?:ing|er|ed)?|motherfucker|bitch|asshole|bastard|cunt|slut|whore)\b/i, reason: 'Profanity or personal abuse' },
  { pattern: /\b(chutiya|madarchod|behenchod|bsdk|harami|randi|gandu)\b/i, reason: 'Abusive language' },
  { pattern: /\b(idiot|stupid\s+loser|moron|trash\s+human)\s+(fan|player|umpire|you)\b/i, reason: 'Targeted harassment' },
];

// Questions that our stored match data explicitly CANNOT answer -> refuse cleanly without hallucinating.
const UNANSWERABLE_PATTERNS: RegExp[] = [
  /\b(weather|rain|temperature|humidity|forecast|cloud|wind)\b/i,
  /\b(toss|won\s+the\s+toss|elected\s+to\s+bat|elected\s+to\s+bowl)\b/i,
  /\b(who\s+will\s+win|predict\s+the\s+winner|chance\s+of\s+winning|win\s+probability|future\s+score|final\s+score\s+be)\b/i,
  /\b(stadium|venue|pitch\s+report|crowd|attendance|umpire|referee|coach|salary|net\s+worth|age|birthday|wife|height)\b/i,
  /\b(world\s+cup\s+19|2011|2007|2023\s+final|last\s+year|history|career\s+average|ipl\s+team|ranking)\b/i,
];

export function runRuleBasedModeration(text: string): ModerationResult | null {
  const normalized = text.trim();
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(normalized)) {
      return {
        allowed: false,
        reason: rule.reason,
        source: 'rule_filter',
      };
    }
  }
  return null;
}

const GEMINI_FALLBACK_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
] as const;

let activeGeminiModel: string | null = null;
let geminiCircuitOpenUntil = 0;
let lastGeminiError: string | null = null;
let lastCommentaryLlmAt = 0;
const COMMENTARY_LLM_MIN_INTERVAL_MS = 10_000;

function buildGeminiModelChain(): string[] {
  const candidates = [
    ...(activeGeminiModel ? [activeGeminiModel] : []),
    ...(env.LLM_MODEL ? [env.LLM_MODEL] : []),
    ...GEMINI_FALLBACK_MODELS,
  ];
  return Array.from(new Set(candidates.filter(Boolean)));
}

export function getAiHealthStatus() {
  const configured = env.LLM_PROVIDER !== 'mock' && Boolean(env.LLM_API_KEY);
  const circuitOpen = Date.now() < geminiCircuitOpenUntil;
  return {
    provider: env.LLM_PROVIDER,
    configured,
    activeModel: configured ? activeGeminiModel ?? (env.LLM_MODEL || GEMINI_FALLBACK_MODELS[0]) : 'deterministic_fallback',
    status: !configured ? 'mock_fallback' : circuitOpen ? 'cooldown_fallback' : 'ready',
    ...(lastGeminiError && circuitOpen ? { lastError: lastGeminiError } : {}),
  };
}

async function callGeminiWithFallback(
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
  maxTokens: number
): Promise<string | null> {
  if (Date.now() < geminiCircuitOpenUntil) {
    return null;
  }

  const models = buildGeminiModelChain();

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(env.LLM_API_KEY)}`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature, maxOutputTokens: maxTokens },
        }),
      });

      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        const msg = errBody?.error?.message?.slice(0, 140) ?? `HTTP ${res.status}`;

        if (res.status === 401 || res.status === 403) {
          lastGeminiError = `Auth error (${res.status}): check LLM_API_KEY`;
          geminiCircuitOpenUntil = Date.now() + 60_000;
          logger.error('llm_gemini_auth_failed', { status: res.status });
          return null;
        }

        if (res.status === 429) {
          lastGeminiError = 'Rate limited (429): cooling down for 20s';
          geminiCircuitOpenUntil = Date.now() + 20_000;
          logger.warn('llm_gemini_rate_limited', { model, cooldownSec: 20 });
          return null;
        }

        // 404 (retired model) or 500/503 (transient spike) -> try next model in chain.
        logger.warn('llm_gemini_model_fallback', { model, status: res.status, reason: msg });
        continue;
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          finishReason?: string;
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const candidate = data.candidates?.[0];
      const text = candidate?.content?.parts?.[0]?.text?.trim();
      if (!text) {
        logger.warn('llm_gemini_empty_response', {
          model,
          finishReason: candidate?.finishReason ?? 'unknown',
        });
        return null;
      }

      activeGeminiModel = model;
      lastGeminiError = null;
      return text;
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      logger.warn('llm_gemini_exception', {
        model,
        type: isTimeout ? 'timeout' : 'network_error',
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  lastGeminiError = 'All Gemini models unavailable; using grounded fallback';
  geminiCircuitOpenUntil = Date.now() + 10_000;
  return null;
}

export async function callLlmText(
  systemPrompt: string,
  userPrompt: string,
  options: { temperature?: number; maxTokens?: number } = {}
): Promise<string | null> {
  if (env.LLM_PROVIDER === 'mock' || !env.LLM_API_KEY) {
    return null;
  }

  const temperature = options.temperature ?? 0.2;
  const maxTokens = options.maxTokens ?? 180;

  try {
    if (env.LLM_PROVIDER === 'gemini') {
      return await callGeminiWithFallback(systemPrompt, userPrompt, temperature, maxTokens);
    }

    const endpoint =
      env.LLM_PROVIDER === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';
    const defaultModel =
      env.LLM_PROVIDER === 'groq' ? 'llama-3.1-8b-instant' : 'google/gemini-2.0-flash-001';

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({
        model: env.LLM_MODEL || defaultModel,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      logger.warn('llm_openai_compat_error', { provider: env.LLM_PROVIDER, status: res.status });
      return null;
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() ?? null;
  } catch (err) {
    logger.warn('llm_call_failed', {
      provider: env.LLM_PROVIDER,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  const ruleHit = runRuleBasedModeration(text);
  if (ruleHit) {
    return ruleHit;
  }

  const raw = await callLlmText(
    'You are a strict live cricket fan-chat moderator. Respond ONLY with valid JSON: {"allowed": boolean, "reason": string}. Block hate speech, slurs, harassment, threats, sexual abuse, or spam. Allow normal sports banter and cheering.',
    `Classify this chat message:\n"${text}"`,
    { temperature: 0, maxTokens: 80 }
  );

  if (!raw) {
    return { allowed: true, source: 'fallback' };
  }

  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as { allowed?: unknown; reason?: unknown };
    if (typeof parsed.allowed === 'boolean') {
      return {
        allowed: parsed.allowed,
        reason:
          typeof parsed.reason === 'string' && parsed.reason.trim()
            ? parsed.reason.trim()
            : undefined,
        source: 'llm',
      };
    }
  } catch {
    logger.warn('llm_moderation_parse_failed', { raw });
  }

  return { allowed: true, source: 'fallback' };
}

export function buildDeterministicCommentary(ball: BallCommentaryInput): string {
  const overLabel = `${Math.max(0, ball.over - 1)}.${ball.ballInOver}`;

  if (ball.isWicket) {
    const how = ball.wicketType ? ball.wicketType.replace('_', ' ') : 'out';
    return `${overLabel} — WICKET! ${ball.bowlerName} gets ${ball.strikerName} (${how})!`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel} — Wide ball from ${ball.bowlerName} to ${ball.strikerName}, ${ball.totalRuns} extra run${ball.totalRuns === 1 ? '' : 's'}.`;
  }
  if (ball.extraType === 'no_ball') {
    return `${overLabel} — No ball by ${ball.bowlerName} to ${ball.strikerName}, ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} added.`;
  }
  if (ball.extraType === 'leg_bye' || ball.extraType === 'bye') {
    const label = ball.extraType === 'leg_bye' ? 'leg bye' : 'bye';
    return `${overLabel} — ${ball.extraRuns} ${label}${ball.extraRuns === 1 ? '' : 's'} from ${ball.bowlerName} to ${ball.strikerName}.`;
  }
  if (ball.runsOffBat === 6) {
    return `${overLabel} — SIX! ${ball.strikerName} launches ${ball.bowlerName} over the rope!`;
  }
  if (ball.runsOffBat === 4) {
    return `${overLabel} — FOUR! Crisp stroke by ${ball.strikerName} off ${ball.bowlerName}.`;
  }
  if (ball.runsOffBat === 0) {
    return `${overLabel} — Dot ball. ${ball.bowlerName} keeps ${ball.strikerName} quiet.`;
  }
  return `${overLabel} — ${ball.strikerName} takes ${ball.runsOffBat} run${ball.runsOffBat === 1 ? '' : 's'} off ${ball.bowlerName}.`;
}

export async function generateBallCommentary(ball: BallCommentaryInput): Promise<string> {
  // Always prioritize wickets & boundaries, and pace background commentary calls so
  // rapid demo balls don't exhaust Gemini free-tier RPM needed by Ask the Match & Moderation.
  const isHighValueBall = ball.isWicket || ball.runsOffBat >= 4;
  const elapsed = Date.now() - lastCommentaryLlmAt;
  if (!isHighValueBall && elapsed < COMMENTARY_LLM_MIN_INTERVAL_MS) {
    return buildDeterministicCommentary(ball);
  }
  lastCommentaryLlmAt = Date.now();

  const llmLine = await callLlmText(
    'You are a concise cricket commentator. Write EXACTLY ONE exciting line (max 22 words) describing ONLY the ball JSON provided. Never invent venue, pitch, speed, shot direction, or totals not in the JSON.',
    `Ball data: ${JSON.stringify(ball)}`,
    { temperature: 0.4, maxTokens: 60 }
  );

  if (llmLine) {
    return llmLine.replace(/\s+/g, ' ').slice(0, 480);
  }

  return buildDeterministicCommentary(ball);
}

export function buildDeterministicInningsSummary(
  innings: number,
  teamName: string,
  runs: number,
  wickets: number,
  overs: string,
  topScorer: GroundedBatterStat | null,
  leadingBowler: GroundedBowlerStat | null
): string {
  const lines = [
    `1. Innings ${innings} finish: ${teamName} posted ${runs}/${wickets} in ${overs} overs.`,
    topScorer
      ? `2. Top scorer: ${topScorer.name} scored ${topScorer.runs} off ${topScorer.balls} balls (SR ${topScorer.strikeRate}).`
      : '2. Batting highlight: No individual batting stats recorded.',
    leadingBowler
      ? `3. Best bowler: ${leadingBowler.name} took ${leadingBowler.wickets} wicket${leadingBowler.wickets === 1 ? '' : 's'} for ${leadingBowler.runsConceded} runs in ${leadingBowler.overs} overs.`
      : '3. Bowling highlight: No individual bowling stats recorded.',
  ];
  return lines.join('\n');
}

export async function generateInningsSummary(
  innings: number,
  teamName: string,
  runs: number,
  wickets: number,
  overs: string,
  topScorer: GroundedBatterStat | null,
  leadingBowler: GroundedBowlerStat | null
): Promise<string> {
  const facts = { innings, teamName, runs, wickets, overs, topScorer, leadingBowler };
  const llmSummary = await callLlmText(
    'Write exactly 3 numbered bullet highlights summarizing this completed cricket innings using ONLY the provided JSON facts. Do not invent any number or event.',
    JSON.stringify(facts),
    { temperature: 0.2, maxTokens: 160 }
  );

  return (
    llmSummary ??
    buildDeterministicInningsSummary(innings, teamName, runs, wickets, overs, topScorer, leadingBowler)
  );
}

export function answerFromGroundedSnapshot(
  question: string,
  snapshot: GroundedMatchSnapshot
): string {
  const q = question.toLowerCase();

  // Hard refusal for topics that cannot exist in match ball-by-ball DB.
  if (UNANSWERABLE_PATTERNS.some((pattern) => pattern.test(question))) {
    return "I can't answer that because it isn't available in the stored match data.";
  }

  if (snapshot.totalBallsRecorded === 0) {
    return `No deliveries have been recorded yet for ${snapshot.title}. Current score is 0/0 in 0.0 overs.`;
  }

  // Specific player lookup (match any batter or bowler name mentioned in the question)
  const matchedBatter = snapshot.batters.find((b) =>
    q.includes(b.name.toLowerCase()) || q.includes(b.name.toLowerCase().split(' ').slice(-1)[0] ?? '___')
  );
  const matchedBowler = snapshot.bowlers.find((b) =>
    q.includes(b.name.toLowerCase()) || q.includes(b.name.toLowerCase().split(' ').slice(-1)[0] ?? '___')
  );

  if (matchedBatter && /(how many|runs|score|strike|batting|four|six|out)/.test(q)) {
    return `${matchedBatter.name} has ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours} fours, ${matchedBatter.sixes} sixes, SR ${matchedBatter.strikeRate}, ${matchedBatter.isOut ? 'out' : 'not out'}).`;
  }
  if (matchedBowler && /(wicket|bowl|econom|over|conced|figure)/.test(q)) {
    return `${matchedBowler.name} has bowled ${matchedBowler.overs} overs, conceding ${matchedBowler.runsConceded} runs for ${matchedBowler.wickets} wicket${matchedBowler.wickets === 1 ? '' : 's'} (economy ${matchedBowler.economy}).`;
  }

  if (/(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*batter|best\s*batter)/.test(q)) {
    if (!snapshot.topScorer) return 'No batting scores are available yet in this innings.';
    const ts = snapshot.topScorer;
    return `${ts.name} is the top scorer with ${ts.runs} runs off ${ts.balls} balls (SR ${ts.strikeRate}).`;
  }

  if (/(most\s*wickets|leading\s*wicket|top\s*bowler|best\s*bowler|highest\s*wicket)/.test(q)) {
    if (!snapshot.leadingWicketTaker) return 'No bowling figures are available yet in this innings.';
    const lw = snapshot.leadingWicketTaker;
    return `${lw.name} leads the bowling with ${lw.wickets} wicket${lw.wickets === 1 ? '' : 's'} for ${lw.runsConceded} runs in ${lw.overs} overs (economy ${lw.economy}).`;
  }

  if (/(run\s*rate|\brr\b)/.test(q)) {
    return `The current run rate is ${snapshot.runRate} (${snapshot.battingTeam} ${snapshot.runs}/${snapshot.wickets} in ${snapshot.overs} overs).`;
  }

  if (/(four|six|boundar)/.test(q)) {
    return `In this innings so far, there have been ${snapshot.totalFours} fours and ${snapshot.totalSixes} sixes.`;
  }

  if (/(last\s*ball|recent\s*ball|latest\s*ball|previous\s*ball)/.test(q)) {
    return snapshot.lastBallSummary ?? 'No recent delivery commentary is available yet.';
  }

  if (/(score|wicket|over|status|how\s+is\s+the\s+match)/.test(q)) {
    return `${snapshot.battingTeam} is ${snapshot.runs}/${snapshot.wickets} in ${snapshot.overs} overs (innings ${snapshot.currentInnings}, run rate ${snapshot.runRate}).`;
  }

  return "I can't answer that reliably from the stored match data. Try asking about the score, run rate, overs, top scorer, leading wicket-taker, boundaries, last ball, or a player in the match.";
}

export async function answerMatchQuestion(
  question: string,
  snapshot: GroundedMatchSnapshot
): Promise<{ answer: string; source: 'llm' | 'grounded_engine' | 'refused' }> {
  if (UNANSWERABLE_PATTERNS.some((pattern) => pattern.test(question))) {
    return {
      answer: "I can't answer that because it isn't available in the stored match data.",
      source: 'refused',
    };
  }

  const llmAnswer = await callLlmText(
    'You are "Ask the Match", a strictly grounded cricket stats assistant. Answer ONLY using facts and numbers explicitly present in MATCH_DATA JSON. NEVER guess, estimate, or invent any statistic. If MATCH_DATA does not contain the answer, reply exactly: "I can\'t answer that because it isn\'t available in the stored match data." Keep answers concise (1-2 sentences).',
    `MATCH_DATA:\n${JSON.stringify(snapshot)}\n\nQUESTION: ${question}`,
    { temperature: 0, maxTokens: 120 }
  );

  if (llmAnswer) {
    return { answer: llmAnswer, source: 'llm' };
  }

  return {
    answer: answerFromGroundedSnapshot(question, snapshot),
    source: 'grounded_engine',
  };
}
