import {
  Activity,
  Bell,
  BellOff,
  RefreshCw,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import type { BallEvent, MatchDetailsResponse } from '../types/match.ts';
import { formatBallOver } from '../utils/formatOver.ts';
import type { SocketStatus } from '../hooks/useMatchSocket.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { Avatar } from './Avatar.tsx';
import { LiveReactionsBar } from './LiveReactions.tsx';
import { computePlayerOfTheMatch } from '../utils/playerOfTheMatch.ts';
import styles from './Scoreboard.module.css';

export interface ScoreboardCelebration {
  kind: 'four' | 'six' | 'wicket';
  ball: BallEvent;
  key: number;
}

interface ScoreboardProps {
  details: MatchDetailsResponse;
  recentBalls: BallEvent[];
  wsStatus: SocketStatus;
  lastSeq: number;
  isOfflineCached: boolean;
  notificationsEnabled: boolean;
  voiceEnabled: boolean;
  voiceSupported: boolean;
  celebration: ScoreboardCelebration | null;
  onToggleNotifications: () => void;
  onToggleVoice: () => void;
  onReact: (emoji: string) => void;
  onSelectPlayer?: (playerId: number) => void;
}

function cleanBallCommentary(text: string): string {
  return text.replace(/^\d+\.\d+\s*[—–-]\s*/, '');
}

export function ballBadgeLabel(ball: BallEvent): string {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return `${ball.totalRuns}wd`;
  if (ball.extraType === 'no_ball') return `${ball.totalRuns}nb`;
  if (ball.extraType === 'leg_bye') return `${ball.extraRuns}lb`;
  if (ball.extraType === 'bye') return `${ball.extraRuns}b`;
  return String(ball.runsOffBat);
}

export function ballBadgeClass(ball: BallEvent): string {
  if (ball.isWicket) return `${styles.pill} ${styles.pillWicket}`;
  if (ball.runsOffBat === 6) return `${styles.pill} ${styles.pillSix}`;
  if (ball.runsOffBat === 4) return `${styles.pill} ${styles.pillFour}`;
  if (ball.extraType !== 'none') return `${styles.pill} ${styles.pillExtra}`;
  if (ball.runsOffBat === 0) return `${styles.pill} ${styles.pillDot}`;
  return `${styles.pill} ${styles.pillRun}`;
}

export function Scoreboard({
  details,
  recentBalls,
  wsStatus,
  lastSeq: _lastSeq,
  isOfflineCached,
  notificationsEnabled,
  voiceEnabled,
  voiceSupported,
  celebration,
  onToggleNotifications,
  onToggleVoice,
  onReact,
  onSelectPlayer,
}: ScoreboardProps) {
  const { match, scoreboard } = details;
  const activeInn =
    match.currentInnings === 2 ? scoreboard.innings2 : scoreboard.innings1;

  const latestBall = recentBalls[0];
  const inningsBalls = recentBalls
    .filter((b) => b.innings === match.currentInnings)
    .slice()
    .sort((a, b) => a.seq - b.seq);

  const overMap = new Map<number, BallEvent[]>();
  for (const ball of inningsBalls) {
    const arr = overMap.get(ball.over) ?? [];
    arr.push(ball);
    overMap.set(ball.over, arr);
  }
  const MAX_RECENT_BALLS = 8;
  const rawLastTwo = Array.from(overMap.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(-2)
    .map(([overNumber, balls]) => ({
      overNumber,
      balls,
      runs: balls.reduce((sum, b) => sum + b.totalRuns, 0),
    }));

  // Progressively trim oldest balls from the previous over as the current over fills
  // so both recent overs and Live Reactions stay on a single clean row.
  const lastTwoOvers = (() => {
    if (rawLastTwo.length < 2) {
      return rawLastTwo.map((ov) => ({ ...ov, trimmed: false }));
    }
    const prev = rawLastTwo[0]!;
    const curr = rawLastTwo[1]!;
    const budgetForPrev = MAX_RECENT_BALLS - curr.balls.length;
    if (budgetForPrev <= 0) {
      return [{ ...curr, trimmed: false }];
    }
    const trimmed = prev.balls.length > budgetForPrev;
    return [
      { ...prev, balls: trimmed ? prev.balls.slice(-budgetForPrev) : prev.balls, trimmed },
      { ...curr, trimmed: false },
    ];
  })();

  const strikerStat = latestBall
    ? activeInn.batterStats.find((b) => b.playerId === latestBall.striker.id)
    : null;
  const nonStrikerStat = latestBall
    ? activeInn.batterStats.find((b) => b.playerId === latestBall.nonStriker.id)
    : null;
  const bowlerStat = latestBall
    ? activeInn.bowlerStats.find((b) => b.playerId === latestBall.bowler.id)
    : null;

  const recentInningsDesc = recentBalls.filter(
    (b) => b.innings === match.currentInnings
  );
  const prevOverBall = latestBall
    ? recentInningsDesc.find(
        (b) => b.over < latestBall.over && b.bowler.id !== latestBall.bowler.id
      ) ?? recentInningsDesc.find((b) => b.bowler.id !== latestBall.bowler.id)
    : undefined;
  const fallbackPrevStat =
    latestBall && !prevOverBall
      ? activeInn.bowlerStats.find((b) => b.playerId !== latestBall.bowler.id) ?? null
      : null;
  const prevBowlerStat = prevOverBall
    ? activeInn.bowlerStats.find((b) => b.playerId === prevOverBall.bowler.id) ?? null
    : fallbackPrevStat;
  const prevBowler = prevOverBall
    ? {
        id: prevOverBall.bowler.id,
        name: prevOverBall.bowler.name,
        imageUrl: prevOverBall.bowler.imageUrl,
      }
    : fallbackPrevStat
      ? {
          id: fallbackPrevStat.playerId,
          name: fallbackPrevStat.name,
          imageUrl: fallbackPrevStat.imageUrl,
        }
      : null;

  const isLive = match.status === 'live' || match.status === 'innings_break';
  const projectedScore =
    match.currentInnings === 1 && scoreboard.legalBalls > 0
      ? Math.round(scoreboard.runRate * match.oversPerInnings)
      : null;

  const targetRuns =
    match.currentInnings === 2 ? scoreboard.innings1.runs + 1 : null;
  const potm = match.status === 'completed' ? computePlayerOfTheMatch(details) : null;
  const ballsRemaining =
    match.currentInnings === 2
      ? Math.max(0, match.oversPerInnings * 6 - scoreboard.innings2.legalBalls)
      : 0;
  const runsNeeded =
    targetRuns !== null ? Math.max(0, targetRuns - scoreboard.innings2.runs) : 0;
  const requiredRate =
    targetRuns !== null && ballsRemaining > 0
      ? ((runsNeeded * 6) / ballsRemaining).toFixed(2)
      : null;

  const eventBannerTone = latestBall?.isWicket
    ? styles.eventPillWicket
    : latestBall?.runsOffBat === 6
      ? styles.eventPillSix
      : latestBall?.runsOffBat === 4
        ? styles.eventPillFour
        : styles.eventPillNeutral;

  const team1 =
    match.currentInnings === 2
      ? (scoreboard.bowlingTeam ?? match.teamA)
      : (scoreboard.battingTeam ?? match.teamA);
  const team2 =
    match.currentInnings === 2
      ? (scoreboard.battingTeam ?? match.teamB)
      : (scoreboard.bowlingTeam ?? match.teamB);
  const team2HasBatted =
    match.currentInnings === 2 ||
    scoreboard.innings2.legalBalls > 0 ||
    scoreboard.innings2.runs > 0;

  const ordinalOver = (n: number) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
  };

  const eventBannerText = latestBall
    ? latestBall.isWicket
      ? `OUT! · ${ordinalOver(latestBall.over)} Over`
      : latestBall.runsOffBat === 6
        ? `SIX! · ${ordinalOver(latestBall.over)} Over`
        : latestBall.runsOffBat === 4
          ? `FOUR! · ${ordinalOver(latestBall.over)} Over`
          : `Over ${latestBall.over} · Ball ${latestBall.ballInOver} · ${ballBadgeLabel(latestBall)} run${latestBall.totalRuns === 1 ? '' : 's'}`
    : null;

  return (
    <section className={styles.card} aria-label="Live scoreboard">
      <div className={styles.body}>
        {/* Unified Match Header inside Scoreboard */}
        <div className={styles.matchHeader}>
          <div className={styles.matchTitleRow}>
            <Avatar name={match.teamA.code} imageUrl={match.teamA.logoUrl} size={28} tone="tertiary" />
            <h2 className={styles.matchTitle}>{match.title}</h2>
            <Avatar name={match.teamB.code} imageUrl={match.teamB.logoUrl} size={28} tone="primary" />
          </div>

          <div className={styles.matchEyebrow}>
            {isLive ? (
              <span className={styles.headerLiveTag}>
                <span className={styles.headerLiveDot} aria-hidden="true" />
                LIVE
              </span>
            ) : (
              <span className={styles.statusBadge}>{match.status.replace('_', ' ')}</span>
            )}
            <span>·</span>
            <span>{match.format}</span>
            <span>·</span>
            <span>Innings {match.currentInnings} of 2</span>
            <span>·</span>
            <span>{match.oversPerInnings} Overs</span>
            {wsStatus !== 'open' && (
              <span className={styles.offlineBadge} role="status" aria-live="polite">
                <RefreshCw size={11} aria-hidden="true" />
                {wsStatus === 'reconnecting' ? 'Reconnecting…' : 'Connecting…'}
              </span>
            )}
            {isOfflineCached && (
              <span className={styles.offlineBadge} role="status">
                <WifiOff size={12} aria-hidden="true" />
                Offline Cache
              </span>
            )}
          </div>
        </div>

        <div className={styles.scoreRow}>
          <div className={styles.dualScoreStack} aria-live="polite">
            <div
              className={`${styles.dualTeamRow} ${
                match.currentInnings === 1 ? styles.dualTeamActive : styles.dualTeamDim
              }`}
            >
              <div className={styles.dualTeamLeft}>
                <Avatar name={team1.code} imageUrl={team1.logoUrl} size={22} tone="tertiary" />
                <span className={styles.dualTeamName}>{team1.name}</span>
              </div>
              <div className={styles.dualTeamScore}>
                <span className={styles.dualScoreNum}>
                  <AnimatedNumber value={scoreboard.innings1.runs} resetKey={`${match.id}-inn1`} />
                  /
                  <AnimatedNumber value={scoreboard.innings1.wickets} resetKey={`${match.id}-inn1`} />
                </span>
                <span className={styles.dualOvers}>({scoreboard.innings1.overs} ov)</span>
              </div>
            </div>

            <div
              className={`${styles.dualTeamRow} ${
                match.currentInnings === 2 ? styles.dualTeamActive : styles.dualTeamDim
              }`}
            >
              <div className={styles.dualTeamLeft}>
                <Avatar name={team2.code} imageUrl={team2.logoUrl} size={22} tone="primary" />
                <span className={styles.dualTeamName}>{team2.name}</span>
              </div>
              <div className={styles.dualTeamScore}>
                {team2HasBatted ? (
                  <>
                    <span className={styles.dualScoreNum}>
                      <AnimatedNumber value={scoreboard.innings2.runs} resetKey={`${match.id}-inn2`} />
                      /
                      <AnimatedNumber value={scoreboard.innings2.wickets} resetKey={`${match.id}-inn2`} />
                    </span>
                    <span className={styles.dualOvers}>({scoreboard.innings2.overs} ov)</span>
                  </>
                ) : (
                  <span className={styles.dualYetToBat}>Yet to bat</span>
                )}
              </div>
            </div>

            <div className={styles.subRates}>
              <span>
                CRR:{' '}
                <AnimatedNumber
                  value={scoreboard.runRate}
                  decimals={2}
                  resetKey={`${match.id}-${match.currentInnings}`}
                />
              </span>
              {projectedScore !== null && (
                <span>
                  {' '}
                  · Proj:{' '}
                  <AnimatedNumber
                    value={projectedScore}
                    resetKey={`${match.id}-${match.currentInnings}`}
                  />
                </span>
              )}
              {targetRuns !== null && (
                <span>
                  {' '}
                  · Target: {targetRuns}
                  {match.status !== 'completed' && runsNeeded > 0 && requiredRate
                    ? ` · RRR: ${requiredRate}`
                    : ''}
                </span>
              )}
            </div>
          </div>

            <div className={styles.eventStage} aria-live="polite" aria-atomic="true">
              {celebration ? (
                <div
                  key={celebration.key}
                  className={`${styles.event3dWrap} ${celebration.kind === 'wicket' ? styles.eventWicketWrap : ''}`}
                >
                  <span
                    className={`${styles.ring} ${
                      celebration.kind === 'wicket'
                        ? styles.ringWicket
                        : celebration.kind === 'six'
                          ? styles.ringSix
                          : styles.ringFour
                    }`}
                    aria-hidden="true"
                  />
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <span key={idx} className={styles.sparkDot} aria-hidden="true" />
                  ))}
                  <div
                    className={`${styles.cubeBadge} ${
                      celebration.kind === 'wicket'
                        ? styles.cubeWicket
                        : celebration.kind === 'six'
                          ? styles.cubeSix
                          : styles.cubeFour
                    }`}
                  >
                    {celebration.kind === 'wicket' ? 'W' : celebration.kind === 'six' ? '6' : '4'}
                  </div>
                  <div className={styles.eventTextBlock}>
                    <span
                      className={`${styles.eventWord} ${
                        celebration.kind === 'wicket'
                          ? styles.wordWicket
                          : celebration.kind === 'six'
                            ? styles.wordSix
                            : styles.wordFour
                      }`}
                    >
                      {celebration.kind === 'wicket'
                        ? 'OUT!'
                        : celebration.kind === 'six'
                          ? 'SIX!'
                          : 'FOUR!'}
                    </span>
                    <span className={styles.eventSub}>
                      {celebration.kind === 'wicket'
                        ? celebration.ball.wicketType?.replace('_', ' ') ?? 'wicket'
                        : `OV ${formatBallOver(celebration.ball.over, celebration.ball.ballInOver)}`}
                    </span>
                  </div>
                </div>
              ) : latestBall && eventBannerText ? (
                <div key={latestBall.seq} className={styles.centerEventStack}>
                  <span className={`${styles.eventPill} ${eventBannerTone}`}>
                    <Activity size={13} aria-hidden="true" />
                    {eventBannerText}
                  </span>
                  <span className={styles.eventCaption}>
                    {latestBall.commentary
                      ? cleanBallCommentary(latestBall.commentary)
                      : `${latestBall.bowler.name} to ${latestBall.striker.name}`}
                  </span>
                </div>
              ) : null}
            </div>

            <div className={styles.actions}>
              {voiceSupported && (
                <button
                  type="button"
                  className={`${styles.actionBtn} ${voiceEnabled ? styles.actionBtnActive : ''}`}
                  onClick={onToggleVoice}
                  aria-pressed={voiceEnabled}
                  title="Toggle spoken live ball commentary"
                >
                  {voiceEnabled ? (
                    <Volume2 size={13} aria-hidden="true" />
                  ) : (
                    <VolumeX size={13} aria-hidden="true" />
                  )}
                  {voiceEnabled ? 'Voice On' : 'Voice'}
                </button>
              )}
              <button
                type="button"
                className={`${styles.actionBtn} ${notificationsEnabled ? styles.actionBtnActive : ''}`}
                onClick={onToggleNotifications}
                aria-pressed={notificationsEnabled}
              >
                {notificationsEnabled ? (
                  <Bell size={13} aria-hidden="true" />
                ) : (
                  <BellOff size={13} aria-hidden="true" />
                )}
                {notificationsEnabled ? 'Wicket Alerts On' : 'Wicket Alerts'}
              </button>
            </div>
          </div>

          {match.status === 'innings_break' && (
            <p className={styles.inningsBreakText} role="status" aria-live="polite">
              Innings Break
            </p>
          )}

          {scoreboard.resultText && match.status !== 'innings_break' && (
            <p
              className={`${styles.resultBanner} ${
                match.status === 'completed' || /won by|tied/i.test(scoreboard.resultText)
                  ? styles.resultBannerWon
                  : ''
              }`}
              role="status"
              aria-live="polite"
            >
              {scoreboard.resultText}
            </p>
          )}

          {potm && (
            <button
              type="button"
              className={styles.potmCard}
              onClick={() => onSelectPlayer?.(potm.playerId)}
              title={`View ${potm.name} career profile`}
              aria-label={`Player of the Match: ${potm.name}`}
            >
              <div className={styles.potmAvatarWrap}>
                <Avatar name={potm.name} imageUrl={potm.imageUrl} size={46} tone="secondary" />
                <span className={styles.potmTrophyPin} aria-hidden="true">
                  <Trophy size={10} />
                </span>
              </div>

              <div className={styles.potmContent}>
                <span className={styles.potmKicker}>
                  <Trophy size={11} aria-hidden="true" />
                  Player of the Match
                </span>
                <div className={styles.potmNameRow}>
                  <span className={styles.potmName}>{potm.name}</span>
                  {potm.team?.logoUrl && (
                    <img
                      src={potm.team.logoUrl}
                      alt={potm.team.code}
                      className={styles.potmFlag}
                      referrerPolicy="no-referrer"
                    />
                  )}
                  {potm.team && <span className={styles.potmTeamCode}>{potm.team.code}</span>}
                </div>
                <div className={styles.potmStatRow}>
                  {potm.batLine && (
                    <span className={styles.potmStatChip}>
                      <span className={styles.potmStatKey}>BAT</span>
                      {potm.batLine}
                    </span>
                  )}
                  {potm.bowlLine && (
                    <span className={styles.potmStatChip}>
                      <span className={styles.potmStatKey}>BOWL</span>
                      {potm.bowlLine}
                    </span>
                  )}
                </div>
              </div>

              <div className={styles.potmImpactBox}>
                <span className={styles.potmImpactLabel}>MVP Index</span>
                <span className={styles.potmImpactValue}>{potm.impactScore}</span>
              </div>
            </button>
          )}

          {latestBall && (
            <div className={styles.creaseRow} aria-label="Batters and bowlers on the field">
              {/* Left: Two current batters (2 rows) */}
              <div className={styles.creaseSide}>
                <div className={`${styles.batterGrid} ${styles.creaseHead}`}>
                  <span>Batter</span>
                  <span className={styles.numHeader}>R</span>
                  <span className={styles.numHeader}>B</span>
                  <span className={styles.numHeader}>4s</span>
                  <span className={styles.numHeader}>6s</span>
                  <span className={styles.numHeader}>SR</span>
                </div>

                <div className={`${styles.batterGrid} ${styles.creaseDataRow}`}>
                  <button
                    type="button"
                    className={styles.creasePlayerBtn}
                    onClick={() => onSelectPlayer?.(latestBall.striker.id)}
                    title={`View ${latestBall.striker.name} profile`}
                  >
                    <Avatar
                      name={latestBall.striker.name}
                      imageUrl={latestBall.striker.imageUrl}
                      size={24}
                      tone="tertiary"
                    />
                    <span
                      key={latestBall.striker.id}
                      className={`${styles.creasePlayerName} ${styles.creasePlayerActive} ${styles.smoothGlide}`}
                    >
                      {latestBall.striker.name}
                      <span className={styles.activeStar} aria-label="On strike">*</span>
                    </span>
                  </button>
                  <span className={`${styles.creaseNum} ${styles.creaseNumBold}`}>
                    <AnimatedNumber
                      value={strikerStat?.runs ?? 0}
                      resetKey={`${match.id}-${latestBall.striker.id}`}
                    />
                  </span>
                  <span className={styles.creaseNum}>
                    <AnimatedNumber
                      value={strikerStat?.balls ?? 0}
                      resetKey={`${match.id}-${latestBall.striker.id}`}
                    />
                  </span>
                  <span className={`${styles.creaseNum} ${styles.creaseMuted}`}>
                    <AnimatedNumber
                      value={strikerStat?.fours ?? 0}
                      resetKey={`${match.id}-${latestBall.striker.id}`}
                    />
                  </span>
                  <span className={`${styles.creaseNum} ${styles.creaseMuted}`}>
                    <AnimatedNumber
                      value={strikerStat?.sixes ?? 0}
                      resetKey={`${match.id}-${latestBall.striker.id}`}
                    />
                  </span>
                  <span className={`${styles.creaseNum} ${styles.creaseMuted}`}>
                    <AnimatedNumber
                      value={strikerStat?.strikeRate ?? 0}
                      decimals={1}
                      resetKey={`${match.id}-${latestBall.striker.id}`}
                    />
                  </span>
                </div>

                <div className={`${styles.batterGrid} ${styles.creaseDataRow}`}>
                  <button
                    type="button"
                    className={styles.creasePlayerBtn}
                    onClick={() => onSelectPlayer?.(latestBall.nonStriker.id)}
                    title={`View ${latestBall.nonStriker.name} profile`}
                  >
                    <Avatar
                      name={latestBall.nonStriker.name}
                      imageUrl={latestBall.nonStriker.imageUrl}
                      size={24}
                      tone="tertiary"
                    />
                    <span
                      key={latestBall.nonStriker.id}
                      className={`${styles.creasePlayerName} ${styles.smoothGlide}`}
                    >
                      {latestBall.nonStriker.name}
                    </span>
                  </button>
                  <span className={`${styles.creaseNum} ${styles.creaseNumBold}`}>
                    <AnimatedNumber
                      value={nonStrikerStat?.runs ?? 0}
                      resetKey={`${match.id}-${latestBall.nonStriker.id}`}
                    />
                  </span>
                  <span className={styles.creaseNum}>
                    <AnimatedNumber
                      value={nonStrikerStat?.balls ?? 0}
                      resetKey={`${match.id}-${latestBall.nonStriker.id}`}
                    />
                  </span>
                  <span className={`${styles.creaseNum} ${styles.creaseMuted}`}>
                    <AnimatedNumber
                      value={nonStrikerStat?.fours ?? 0}
                      resetKey={`${match.id}-${latestBall.nonStriker.id}`}
                    />
                  </span>
                  <span className={`${styles.creaseNum} ${styles.creaseMuted}`}>
                    <AnimatedNumber
                      value={nonStrikerStat?.sixes ?? 0}
                      resetKey={`${match.id}-${latestBall.nonStriker.id}`}
                    />
                  </span>
                  <span className={`${styles.creaseNum} ${styles.creaseMuted}`}>
                    <AnimatedNumber
                      value={nonStrikerStat?.strikeRate ?? 0}
                      decimals={1}
                      resetKey={`${match.id}-${latestBall.nonStriker.id}`}
                    />
                  </span>
                </div>
              </div>

              {/* Right: Current bowler + previous over bowler (2 rows) */}
              <div className={styles.creaseSide}>
                <div className={`${styles.bowlerGrid} ${styles.creaseHead}`}>
                  <span>Bowler</span>
                  <span className={styles.numHeader}>O</span>
                  <span className={styles.numHeader}>R</span>
                  <span className={styles.numHeader}>W</span>
                  <span className={styles.numHeader}>ECO</span>
                </div>

                <div className={`${styles.bowlerGrid} ${styles.creaseDataRow}`}>
                  <button
                    type="button"
                    className={styles.creasePlayerBtn}
                    onClick={() => onSelectPlayer?.(latestBall.bowler.id)}
                    title={`View ${latestBall.bowler.name} profile`}
                  >
                    <Avatar
                      name={latestBall.bowler.name}
                      imageUrl={latestBall.bowler.imageUrl}
                      size={24}
                      tone="primary"
                    />
                    <span
                      key={latestBall.bowler.id}
                      className={`${styles.creasePlayerName} ${styles.creasePlayerActive} ${styles.smoothGlide}`}
                    >
                      {latestBall.bowler.name}
                      <span className={styles.activeStar} aria-label="Currently bowling">*</span>
                    </span>
                  </button>
                  <span className={styles.creaseNum}>{bowlerStat?.overs ?? '0.0'}</span>
                  <span className={styles.creaseNum}>
                    <AnimatedNumber
                      value={bowlerStat?.runsConceded ?? 0}
                      resetKey={`${match.id}-${latestBall.bowler.id}`}
                    />
                  </span>
                  <span className={`${styles.creaseNum} ${styles.creaseNumBold}`}>
                    <AnimatedNumber
                      value={bowlerStat?.wickets ?? 0}
                      resetKey={`${match.id}-${latestBall.bowler.id}`}
                    />
                  </span>
                  <span className={`${styles.creaseNum} ${styles.creaseMuted}`}>
                    <AnimatedNumber
                      value={bowlerStat?.economy ?? 0}
                      decimals={2}
                      resetKey={`${match.id}-${latestBall.bowler.id}`}
                    />
                  </span>
                </div>

                {prevBowler && (
                  <div className={`${styles.bowlerGrid} ${styles.creaseDataRow}`}>
                    <button
                      type="button"
                      className={styles.creasePlayerBtn}
                      onClick={() => onSelectPlayer?.(prevBowler.id)}
                      title={`View ${prevBowler.name} profile`}
                    >
                      <Avatar
                        name={prevBowler.name}
                        imageUrl={prevBowler.imageUrl}
                        size={24}
                        tone="primary"
                      />
                      <span
                        key={prevBowler.id}
                        className={`${styles.creasePlayerName} ${styles.smoothGlide}`}
                      >
                        {prevBowler.name}
                      </span>
                    </button>
                    <span className={styles.creaseNum}>{prevBowlerStat?.overs ?? '0.0'}</span>
                    <span className={styles.creaseNum}>
                      <AnimatedNumber
                        value={prevBowlerStat?.runsConceded ?? 0}
                        resetKey={`${match.id}-${prevBowler.id}`}
                      />
                    </span>
                    <span className={`${styles.creaseNum} ${styles.creaseNumBold}`}>
                      <AnimatedNumber
                        value={prevBowlerStat?.wickets ?? 0}
                        resetKey={`${match.id}-${prevBowler.id}`}
                      />
                    </span>
                    <span className={`${styles.creaseNum} ${styles.creaseMuted}`}>
                      <AnimatedNumber
                        value={prevBowlerStat?.economy ?? 0}
                        decimals={2}
                        resetKey={`${match.id}-${prevBowler.id}`}
                      />
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className={styles.recentStrip}>
            <div className={styles.balls} aria-label="Last two overs">
              <span className={styles.stripLabel}>Last 2 Overs</span>
              {lastTwoOvers.length === 0 ? (
                <span className={styles.meta}>Waiting for first delivery…</span>
              ) : (
                lastTwoOvers.map((ov, idx) => {
                  const isCurrent = idx === lastTwoOvers.length - 1;
                  return (
                    <div
                      key={ov.overNumber}
                      className={`${styles.overGroup} ${isCurrent ? styles.overGroupCurrent : ''}`}
                    >
                      <span className={styles.overHeader}>
                        <span>Ov {ov.overNumber}</span>
                        <span className={styles.overRuns}>{ov.runs}r</span>
                      </span>
                      <div className={styles.overBalls}>
                        {ov.trimmed && (
                          <span className={styles.trimEllipsis} aria-hidden="true" title="Earlier balls hidden">
                            …
                          </span>
                        )}
                        {ov.balls.map((ball) => (
                          <span
                            key={ball.seq}
                            className={ballBadgeClass(ball)}
                            title={`Ov ${formatBallOver(ball.over, ball.ballInOver)} · ${ball.bowler.name} to ${ball.striker.name}`}
                          >
                            {ballBadgeLabel(ball)}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <LiveReactionsBar disabled={wsStatus !== 'open'} onReact={onReact} />
          </div>
        </div>
      </section>
  );
}
