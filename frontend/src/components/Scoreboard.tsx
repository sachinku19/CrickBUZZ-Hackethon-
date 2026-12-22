import { Bell, BellOff, Radio, RefreshCw, Sparkles, Trophy, WifiOff } from 'lucide-react';
import type { BallEvent, MatchDetailsResponse } from '../types/match.ts';
import type { SocketStatus } from '../hooks/useMatchSocket.ts';
import { Avatar } from './Avatar.tsx';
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
  celebration: ScoreboardCelebration | null;
  onToggleNotifications: () => void;
  onSimulateReconnect: () => void;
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
  return styles.pill;
}

export function Scoreboard({
  details,
  recentBalls,
  wsStatus,
  lastSeq,
  isOfflineCached,
  notificationsEnabled,
  celebration,
  onToggleNotifications,
  onSimulateReconnect,
}: ScoreboardProps) {
  const { match, scoreboard } = details;
  const activeSummary =
    match.currentInnings === 2 ? match.innings2Summary : match.innings1Summary;

  const lastEight = recentBalls.slice(0, 8).reverse();
  const latestBall = recentBalls[0];
  const activeInn =
    match.currentInnings === 2 ? scoreboard.innings2 : scoreboard.innings1;

  const strikerStat = latestBall
    ? activeInn.batterStats.find((b) => b.playerId === latestBall.striker.id)
    : null;
  const nonStrikerStat = latestBall
    ? activeInn.batterStats.find((b) => b.playerId === latestBall.nonStriker.id)
    : null;
  const bowlerStat = latestBall
    ? activeInn.bowlerStats.find((b) => b.playerId === latestBall.bowler.id)
    : null;

  return (
    <section className={styles.card} aria-label="Live scoreboard">
      <div className={styles.accentBar} aria-hidden="true" />
      <div className={styles.body}>
        <div className={styles.topRow}>
          <div className={styles.titleBlock}>
            <div className={styles.eyebrow}>
              <Radio size={13} aria-hidden="true" />
              {match.teamA.code} vs {match.teamB.code} · {match.format}
            </div>
            <h2>{match.title}</h2>
            <div className={styles.meta}>
              {match.oversPerInnings} overs · Innings {match.currentInnings} · SEQ {lastSeq}
            </div>
          </div>

          <div className={styles.badges}>
            {isOfflineCached && (
              <span className={styles.offlineBadge} role="status">
                <WifiOff size={12} aria-hidden="true" />
                Offline Cache
              </span>
            )}
            {wsStatus === 'open' ? (
              <span className={styles.liveBadge} role="status" aria-live="polite">
                <span className={styles.liveDot} aria-hidden="true" />
                LIVE · WS
              </span>
            ) : (
              <span className={styles.offlineBadge} role="status" aria-live="polite">
                <RefreshCw size={11} aria-hidden="true" />
                {wsStatus === 'reconnecting' ? 'Reconnecting' : 'Connecting'}
              </span>
            )}
            <span className={styles.statusBadge}>{match.status.replace('_', ' ')}</span>
          </div>
        </div>

        <div className={styles.scoreRow}>
          <div className={styles.teamScore}>
            <Avatar
              name={scoreboard.battingTeam?.code ?? 'TM'}
              imageUrl={scoreboard.battingTeam?.logoUrl}
              size={52}
              tone="tertiary"
            />
            <div>
              <div className={styles.teamCode}>
                <span>{scoreboard.battingTeam?.name ?? 'Batting'}</span>
                {scoreboard.bowlingTeam && (
                  <span className={styles.vsPill}>vs {scoreboard.bowlingTeam.code}</span>
                )}
              </div>
              <div className={styles.scoreLine}>
                <span
                  key={`${scoreboard.runs}-${scoreboard.wickets}-${lastSeq}`}
                  className={`${styles.bigScore} ${styles.scorePop}`}
                  aria-live="polite"
                >
                  {scoreboard.runs}/{scoreboard.wickets}
                </span>
                <span className={styles.overs}>({scoreboard.overs} ov)</span>
              </div>
            </div>
          </div>

          <div className={styles.eventStage} aria-live="assertive" aria-atomic="true">
            {celebration && (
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
                      : `OV ${celebration.ball.over}.${celebration.ball.ballInOver}`}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className={styles.statsGrid}>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>CRR</span>
              <span className={styles.statValue}>{scoreboard.runRate.toFixed(2)}</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statLabel}>Innings</span>
              <span className={styles.statValue}>{match.currentInnings}/2</span>
            </div>
            {match.currentInnings === 2 && (
              <div className={styles.statCard}>
                <span className={styles.statLabel}>Inn 1</span>
                <span className={styles.statValue}>
                  {scoreboard.innings1.runs}/{scoreboard.innings1.wickets}
                </span>
              </div>
            )}
          </div>
        </div>

        {scoreboard.resultText && (
          <div
            className={`${styles.resultBanner} ${
              match.status === 'completed' || /won by|tied/i.test(scoreboard.resultText)
                ? styles.resultBannerWon
                : ''
            }`}
            role="status"
            aria-live="polite"
          >
            <Trophy size={15} aria-hidden="true" />
            <span>{scoreboard.resultText}</span>
          </div>
        )}

        {latestBall && (
          <div className={styles.creaseRow} aria-label="Players currently on the field">
            <div className={styles.creaseCard}>
              <div className={styles.creaseLeft}>
                <Avatar name={latestBall.striker.name} imageUrl={latestBall.striker.imageUrl} size={30} tone="tertiary" />
                <div>
                  <span className={styles.creaseRole}>Striker</span>
                  <div className={styles.creaseName}>{latestBall.striker.name}</div>
                </div>
              </div>
              <span className={styles.creaseFig}>
                {strikerStat ? `${strikerStat.runs}(${strikerStat.balls})` : '0(0)'}
              </span>
            </div>

            <div className={styles.creaseCard}>
              <div className={styles.creaseLeft}>
                <Avatar name={latestBall.nonStriker.name} imageUrl={latestBall.nonStriker.imageUrl} size={30} tone="tertiary" />
                <div>
                  <span className={styles.creaseRole}>Non-Striker</span>
                  <div className={styles.creaseName}>{latestBall.nonStriker.name}</div>
                </div>
              </div>
              <span className={styles.creaseFig}>
                {nonStrikerStat ? `${nonStrikerStat.runs}(${nonStrikerStat.balls})` : '0(0)'}
              </span>
            </div>

            <div className={styles.creaseCard}>
              <div className={styles.creaseLeft}>
                <Avatar name={latestBall.bowler.name} imageUrl={latestBall.bowler.imageUrl} size={30} tone="primary" />
                <div>
                  <span className={styles.creaseRole}>Bowling</span>
                  <div className={styles.creaseName}>{latestBall.bowler.name}</div>
                </div>
              </div>
              <span className={styles.creaseFig}>
                {bowlerStat ? `${bowlerStat.wickets}/${bowlerStat.runsConceded} (${bowlerStat.overs})` : '0/0 (0.0)'}
              </span>
            </div>
          </div>
        )}

        <div className={styles.recentStrip}>
          <div className={styles.balls} aria-label="Recent deliveries">
            <span className={styles.stripLabel}>This spell</span>
            {lastEight.length === 0 ? (
              <span className={styles.meta}>Waiting for first delivery…</span>
            ) : (
              lastEight.map((ball) => (
                <span
                  key={ball.seq}
                  className={ballBadgeClass(ball)}
                  title={`Seq #${ball.seq}: ${ball.bowler.name} to ${ball.striker.name}`}
                >
                  {ballBadgeLabel(ball)}
                </span>
              ))
            )}
          </div>

          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.actionBtn} ${notificationsEnabled ? styles.actionBtnActive : ''}`}
              onClick={onToggleNotifications}
              aria-pressed={notificationsEnabled}
            >
              {notificationsEnabled ? (
                <Bell size={14} aria-hidden="true" />
              ) : (
                <BellOff size={14} aria-hidden="true" />
              )}
              {notificationsEnabled ? 'Wicket Alerts On' : 'Wicket Alerts'}
            </button>
            <button
              type="button"
              className={styles.actionBtn}
              onClick={onSimulateReconnect}
              disabled={wsStatus !== 'open'}
            >
              <RefreshCw size={13} aria-hidden="true" />
              Test Replay
            </button>
          </div>
        </div>

        {activeSummary && (
          <div className={styles.summaryBox} role="region" aria-label="Innings highlights">
            <div className={styles.summaryTitle}>
              <Sparkles size={13} aria-hidden="true" />
              AI Innings Highlights
            </div>
            {activeSummary}
          </div>
        )}
      </div>
    </section>
  );
}
