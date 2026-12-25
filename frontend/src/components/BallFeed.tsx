import { Fragment } from 'react';
import { Activity, Sparkles } from 'lucide-react';
import type { BallEvent, MatchDetailsResponse } from '../types/match.ts';
import { formatBallOver } from '../utils/formatOver.ts';
import styles from './BallFeed.module.css';

interface BallFeedProps {
  balls: BallEvent[];
  details?: MatchDetailsResponse;
}

interface OverSummaryInfo {
  key: string;
  overNumber: number;
  innings: number;
  runs: number;
  wickets: number;
  bowlerName: string;
  ballLabels: Array<{ seq: number; label: string; kind: 'four' | 'six' | 'wicket' | 'extra' | 'dot' | 'run' }>;
  teamCode: string | null;
  cumRuns: number | null;
  cumWickets: number | null;
  firstSeqInReverse: number;
}

function getBadgeInfo(ball: BallEvent): {
  label: string;
  kind: 'four' | 'six' | 'wicket' | 'extra' | 'dot' | 'run';
  className: string;
} {
  if (ball.isWicket) return { label: 'W', kind: 'wicket', className: `${styles.badge} ${styles.wicket}` };
  if (ball.runsOffBat === 6) return { label: '6', kind: 'six', className: `${styles.badge} ${styles.six}` };
  if (ball.runsOffBat === 4) return { label: '4', kind: 'four', className: `${styles.badge} ${styles.four}` };
  if (ball.extraType === 'wide') return { label: `${ball.totalRuns}wd`, kind: 'extra', className: `${styles.badge} ${styles.extra}` };
  if (ball.extraType === 'no_ball') return { label: `${ball.totalRuns}nb`, kind: 'extra', className: `${styles.badge} ${styles.extra}` };
  if (ball.extraType === 'leg_bye') return { label: `${ball.extraRuns}lb`, kind: 'extra', className: `${styles.badge} ${styles.extra}` };
  if (ball.extraType === 'bye') return { label: `${ball.extraRuns}b`, kind: 'extra', className: `${styles.badge} ${styles.extra}` };
  if (ball.runsOffBat === 0) return { label: '0', kind: 'dot', className: `${styles.badge} ${styles.dot}` };
  return { label: String(ball.runsOffBat), kind: 'run', className: styles.badge };
}

function buildEndOfOverMap(
  balls: BallEvent[],
  details?: MatchDetailsResponse
): Map<number, OverSummaryInfo> {
  const result = new Map<number, OverSummaryInfo>();
  if (balls.length === 0) return result;

  // balls is ordered newest-first (descending seq). Group contiguous runs of (innings, over)
  const groups: Array<{ innings: number; over: number; balls: BallEvent[] }> = [];
  for (const ball of balls) {
    const last = groups[groups.length - 1];
    if (last && last.innings === ball.innings && last.over === ball.over) {
      last.balls.push(ball);
    } else {
      groups.push({ innings: ball.innings, over: ball.over, balls: [ball] });
    }
  }

  const runningTotals = new Map<number, { runs: number; wickets: number }>();
  if (details) {
    runningTotals.set(1, {
      runs: details.scoreboard.innings1.runs,
      wickets: details.scoreboard.innings1.wickets,
    });
    runningTotals.set(2, {
      runs: details.scoreboard.innings2.runs,
      wickets: details.scoreboard.innings2.wickets,
    });
  }

  const seenHigherOverByInnings = new Map<number, number>();

  for (const group of groups) {
    const legalCount = group.balls.filter((b) => b.isLegal).length;
    const overRuns = group.balls.reduce((sum, b) => sum + b.totalRuns, 0);
    const overWickets = group.balls.filter((b) => b.isWicket).length;
    const higherSeen = seenHigherOverByInnings.get(group.innings);
    const isCompletedOver = legalCount >= 6 || (higherSeen !== undefined && higherSeen > group.over);
    seenHigherOverByInnings.set(
      group.innings,
      higherSeen !== undefined ? Math.max(higherSeen, group.over) : group.over
    );

    const tot = runningTotals.get(group.innings);
    const cumRuns = tot ? tot.runs : null;
    const cumWickets = tot ? tot.wickets : null;

    if (tot) {
      runningTotals.set(group.innings, {
        runs: Math.max(0, tot.runs - overRuns),
        wickets: Math.max(0, tot.wickets - overWickets),
      });
    }

    if (isCompletedOver) {
      const chronological = group.balls.slice().reverse();
      const firstSeq = group.balls[0].seq; // Top-most ball of this over in reverse order
      const teamCode = details
        ? group.innings === details.match.currentInnings
          ? details.scoreboard.battingTeam?.code ?? null
          : details.scoreboard.bowlingTeam?.code ?? null
        : null;

      result.set(firstSeq, {
        key: `${group.innings}-${group.over}`,
        overNumber: group.over,
        innings: group.innings,
        runs: overRuns,
        wickets: overWickets,
        bowlerName: chronological[0]?.bowler.name ?? '',
        ballLabels: chronological.map((b) => {
          const info = getBadgeInfo(b);
          return { seq: b.seq, label: info.label, kind: info.kind };
        }),
        teamCode,
        cumRuns,
        cumWickets,
        firstSeqInReverse: firstSeq,
      });
    }
  }

  return result;
}

/**
 * Keeps only deliveries from the latest contiguous match pass (newest-first).
 * If a match looped back from e.g. innings 2 over 18 -> innings 1 over 0.1,
 * older loop balls underneath 0.1 are stripped immediately.
 */
function prunePreviousLoopBalls(balls: BallEvent[]): BallEvent[] {
  if (balls.length <= 1) return balls;
  const result: BallEvent[] = [balls[0]!];
  for (let i = 1; i < balls.length; i += 1) {
    const prev = balls[i - 1]!;
    const curr = balls[i]!;
    if (curr.innings > prev.innings || (curr.innings === prev.innings && curr.over > prev.over)) {
      break;
    }
    result.push(curr);
  }
  return result;
}

export function BallFeed({ balls, details }: BallFeedProps) {
  const activeBalls = prunePreviousLoopBalls(balls);
  const endOfOverBeforeSeq = buildEndOfOverMap(activeBalls, details);

  return (
    <section className={styles.card} aria-label="Ball-by-ball commentary">
      <div className={styles.header}>
        <h3 className={styles.title}>
          <Activity size={14} color="var(--primary)" aria-hidden="true" />
          Ball-by-Ball Commentary
        </h3>
        <span className={styles.count}>{activeBalls.length} balls</span>
      </div>

      {activeBalls.length === 0 ? (
        <div className={styles.empty}>
          No deliveries yet. The live demo simulator emits a new ball every 2.5 seconds.
        </div>
      ) : (
        <ol className={styles.list}>
          {activeBalls.map((ball) => {
            const badge = getBadgeInfo(ball);
            const overEnd = endOfOverBeforeSeq.get(ball.seq);

            return (
              <Fragment key={ball.seq}>
                {overEnd && (
                  <li className={styles.endOfOverRow} aria-label={`End of over ${overEnd.overNumber}`}>
                    <div className={styles.endOfOverLeft}>
                      <span className={styles.endOfOverTag}>END OF OVER {overEnd.overNumber}</span>
                      <span className={styles.endOfOverStats}>
                        {overEnd.runs} run{overEnd.runs === 1 ? '' : 's'}
                        {overEnd.wickets > 0
                          ? ` · ${overEnd.wickets} wicket${overEnd.wickets === 1 ? '' : 's'}`
                          : ''}
                      </span>
                      <div className={styles.endOfOverPills}>
                        {overEnd.ballLabels.map((b) => (
                          <span
                            key={b.seq}
                            className={`${styles.miniBall} ${
                              b.kind === 'six'
                                ? styles.miniSix
                                : b.kind === 'four'
                                  ? styles.miniFour
                                  : b.kind === 'wicket'
                                    ? styles.miniWicket
                                    : b.kind === 'extra'
                                      ? styles.miniExtra
                                      : ''
                            }`}
                          >
                            {b.label}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className={styles.endOfOverRight}>
                      {overEnd.cumRuns !== null && overEnd.cumWickets !== null && (
                        <span className={styles.endOfOverScore}>
                          {overEnd.teamCode ? `${overEnd.teamCode} ` : ''}
                          {overEnd.cumRuns}/{overEnd.cumWickets}
                        </span>
                      )}
                      {overEnd.bowlerName && (
                        <span className={styles.endOfOverBowler}>{overEnd.bowlerName}</span>
                      )}
                    </div>
                  </li>
                )}

                <li className={styles.item}>
                  <div className={styles.left}>
                    <span className={styles.overText}>
                      {formatBallOver(ball.over, ball.ballInOver)}
                    </span>
                    <span className={badge.className}>{badge.label}</span>
                  </div>

                  <p
                    key={ball.commentary ? 'ready' : 'pending'}
                    className={`${styles.commentary} ${ball.commentary ? styles.commentaryFade : styles.pending}`}
                  >
                    <strong className={styles.matchupText}>
                      {ball.bowler.name} to {ball.striker.name},{' '}
                    </strong>
                    {ball.commentary ? (
                      ball.commentary.replace(/^\d+\.\d+\s*[—–-]\s*/, '')
                    ) : (
                      <span className={styles.pendingInline}>
                        <Sparkles size={12} aria-hidden="true" /> Generating commentary…
                      </span>
                    )}
                  </p>
                </li>
              </Fragment>
            );
          })}
        </ol>
      )}
    </section>
  );
}
