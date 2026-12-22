import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { TrendingUp } from 'lucide-react';
import { fetchBallsSince } from '../api/client.ts';
import type { BallEvent, MatchDetailsResponse } from '../types/match.ts';
import styles from './ChaseGraph.module.css';

interface ChaseGraphProps {
  details: MatchDetailsResponse;
  recentBalls: BallEvent[];
}

interface CurvePoint {
  overProgress: number;
  runs: number;
  wickets: number;
}

interface WicketMarker {
  seq: number;
  innings: 1 | 2;
  overProgress: number;
  runs: number;
  wickets: number;
  overLabel: string;
  batterName: string;
  bowlerName: string;
  wicketType: string | null;
}

interface InningsSeries {
  points: CurvePoint[];
  wickets: WicketMarker[];
  totalRuns: number;
  totalWickets: number;
  maxOverProgress: number;
}

const matchBallsCache = new Map<string, BallEvent[]>();

function mergeBallsBySeq(base: BallEvent[], incoming: BallEvent[]): BallEvent[] {
  const bySeq = new Map<number, BallEvent>();
  for (const b of base) bySeq.set(b.seq, b);
  for (const b of incoming) bySeq.set(b.seq, b);
  return Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);
}

function buildInningsSeries(balls: BallEvent[], innings: 1 | 2, maxOvers: number): InningsSeries {
  const innBalls = balls
    .filter((b) => b.innings === innings)
    .sort((a, b) => a.seq - b.seq);

  const points: CurvePoint[] = [{ overProgress: 0, runs: 0, wickets: 0 }];
  const wickets: WicketMarker[] = [];

  let cumRuns = 0;
  let cumWickets = 0;
  let legalCount = 0;

  for (const ball of innBalls) {
    if (ball.isLegal) {
      legalCount += 1;
    }
    cumRuns += ball.totalRuns;
    if (ball.isWicket) {
      cumWickets += 1;
    }

    const overProgress = Math.min(maxOvers, legalCount / 6);
    points.push({ overProgress, runs: cumRuns, wickets: cumWickets });

    if (ball.isWicket) {
      wickets.push({
        seq: ball.seq,
        innings,
        overProgress,
        runs: cumRuns,
        wickets: cumWickets,
        overLabel: `${ball.over}.${ball.ballInOver}`,
        batterName: ball.striker.name,
        bowlerName: ball.bowler.name,
        wicketType: ball.wicketType,
      });
    }
  }

  return {
    points,
    wickets,
    totalRuns: cumRuns,
    totalWickets: cumWickets,
    maxOverProgress: points[points.length - 1]?.overProgress ?? 0,
  };
}

function getScoreAtOver(points: CurvePoint[], targetOver: number): CurvePoint | null {
  if (points.length <= 1) return null;
  const maxAvailable = points[points.length - 1].overProgress;
  if (targetOver > maxAvailable + 0.001 && targetOver > 0) {
    return null;
  }
  let best = points[0];
  for (const pt of points) {
    if (pt.overProgress <= targetOver + 0.0001) {
      best = pt;
    } else {
      break;
    }
  }
  return best;
}

function computeNiceYMax(rawMax: number): { yMax: number; ticks: number[] } {
  const safeMax = Math.max(20, rawMax);
  const step = safeMax <= 60 ? 10 : safeMax <= 140 ? 25 : safeMax <= 260 ? 50 : 75;
  const yMax = Math.ceil((safeMax * 1.08) / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= yMax; v += step) {
    ticks.push(v);
  }
  return { yMax, ticks };
}

export function ChaseGraph({ details, recentBalls }: ChaseGraphProps) {
  const { match, scoreboard } = details;
  const [loadedBalls, setLoadedBalls] = useState<BallEvent[]>(() =>
    mergeBallsBySeq(matchBallsCache.get(match.id) ?? [], recentBalls)
  );
  const [loading, setLoading] = useState<boolean>(() => !matchBallsCache.has(match.id));
  const [hoverOver, setHoverOver] = useState<number | null>(null);
  const [activeWicket, setActiveWicket] = useState<WicketMarker | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cached = matchBallsCache.get(match.id) ?? [];
    setLoadedBalls(mergeBallsBySeq(cached, recentBalls));
    setHoverOver(null);
    setActiveWicket(null);

    async function loadFullHistory() {
      const existing = matchBallsCache.get(match.id) ?? [];
      let since = existing.length > 0 ? existing[existing.length - 1].seq : 0;
      let acc = existing;

      // Skip network fetch if cache already reaches match.lastSeq
      if (since >= match.lastSeq && acc.length > 0) {
        setLoading(false);
        return;
      }

      if (acc.length === 0) setLoading(true);
      try {
        while (!cancelled) {
          const { balls } = await fetchBallsSince(match.id, since, 500);
          if (cancelled || balls.length === 0) break;
          acc = mergeBallsBySeq(acc, balls);
          since = balls[balls.length - 1].seq;
          if (balls.length < 500) break;
        }
        if (!cancelled) {
          matchBallsCache.set(match.id, acc);
          setLoadedBalls((prev) => mergeBallsBySeq(prev, acc));
        }
      } catch {
        // Keep whatever balls we already have from recentBalls/cache
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadFullHistory();
    return () => {
      cancelled = true;
    };
    // Only re-fetch full history when match changes or a gap appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.id]);

  // Continuously merge live WebSocket balls into the graph & module cache
  useEffect(() => {
    if (recentBalls.length === 0) return;
    setLoadedBalls((prev) => {
      const merged = mergeBallsBySeq(prev, recentBalls);
      matchBallsCache.set(match.id, merged);
      return merged;
    });
  }, [match.id, recentBalls]);

  const inn1Team =
    match.currentInnings === 2
      ? (scoreboard.bowlingTeam ?? match.teamA)
      : (scoreboard.battingTeam ?? match.teamA);
  const inn2Team =
    match.currentInnings === 2
      ? (scoreboard.battingTeam ?? match.teamB)
      : (scoreboard.bowlingTeam ?? match.teamB);

  const maxOvers = Math.max(1, match.oversPerInnings);

  const series1 = useMemo(
    () => buildInningsSeries(loadedBalls, 1, maxOvers),
    [loadedBalls, maxOvers]
  );
  const series2 = useMemo(
    () => buildInningsSeries(loadedBalls, 2, maxOvers),
    [loadedBalls, maxOvers]
  );

  const hasInn1 = series1.points.length > 1;
  const hasInn2 = series2.points.length > 1;

  const targetRuns =
    hasInn1 && (match.currentInnings === 2 || scoreboard.innings1.legalBalls >= maxOvers * 6 || match.status === 'completed')
      ? (scoreboard.target ?? series1.totalRuns + 1)
      : null;

  const rawMaxRuns = Math.max(
    series1.totalRuns,
    series2.totalRuns,
    targetRuns ?? 0,
    scoreboard.innings1.runs,
    scoreboard.innings2.runs
  );
  const { yMax, ticks: yTicks } = computeNiceYMax(rawMaxRuns);

  // SVG viewport geometry
  const width = 760;
  const height = 310;
  const padLeft = 44;
  const padRight = 22;
  const padTop = 22;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const toX = (overVal: number) => padLeft + (Math.min(maxOvers, Math.max(0, overVal)) / maxOvers) * plotW;
  const toY = (runsVal: number) => padTop + plotH - (Math.min(yMax, Math.max(0, runsVal)) / yMax) * plotH;

  const xStep = maxOvers <= 10 ? 2 : maxOvers <= 25 ? 4 : 10;
  const xTicks: number[] = [];
  for (let o = 0; o <= maxOvers; o += xStep) xTicks.push(o);
  if (xTicks[xTicks.length - 1] !== maxOvers) xTicks.push(maxOvers);

  const pathInn1 = series1.points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.overProgress).toFixed(1)} ${toY(p.runs).toFixed(1)}`)
    .join(' ');
  const pathInn2 = series2.points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.overProgress).toFixed(1)} ${toY(p.runs).toFixed(1)}`)
    .join(' ');

  function handleChartMouseMove(e: MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    const rawOver = ((svgX - padLeft) / plotW) * maxOvers;
    const clamped = Math.max(0, Math.min(maxOvers, Math.round(rawOver)));
    setHoverOver(clamped);
    setActiveWicket(null);
  }

  const inspectedOver = hoverOver;
  const snap1 = inspectedOver !== null && hasInn1 ? getScoreAtOver(series1.points, inspectedOver) : null;
  const snap2 = inspectedOver !== null && hasInn2 ? getScoreAtOver(series2.points, inspectedOver) : null;

  return (
    <section className={styles.card} aria-label="Innings run comparison chase graph">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h3 className={styles.title}>
            <TrendingUp size={17} color="var(--primary)" aria-hidden="true" />
            Chase Graph
          </h3>
          <p className={styles.subtitle}>
            Cumulative runs per over — wickets marked with W along each curve
          </p>
        </div>

        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.legendSwatchGreen}`} aria-hidden="true" />
            <span>{inn1Team.code}</span>
            <span className={styles.legendScore}>
              {scoreboard.innings1.runs}/{scoreboard.innings1.wickets} ({scoreboard.innings1.overs})
            </span>
          </span>
          {(hasInn2 || match.currentInnings === 2) && (
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendSwatchChase}`} aria-hidden="true" />
              <span>{inn2Team.code}</span>
              <span className={styles.legendScore}>
                {scoreboard.innings2.runs}/{scoreboard.innings2.wickets} ({scoreboard.innings2.overs})
              </span>
            </span>
          )}
          <span className={styles.legendItem}>
            <span className={styles.legendWicketBadge} aria-hidden="true">W</span>
            <span>Wicket</span>
          </span>
        </div>
      </div>

      {!hasInn1 && !hasInn2 ? (
        <div className={styles.emptyState}>
          {loading ? 'Loading ball-by-ball progression…' : 'Chase graph will appear once deliveries are bowled.'}
        </div>
      ) : (
        <>
          <div className={styles.chartWrap}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={styles.svg}
              role="img"
              aria-label={`Chase graph comparing ${inn1Team.name} and ${inn2Team.name}`}
              onMouseMove={handleChartMouseMove}
              onMouseLeave={() => setHoverOver(null)}
            >
              {/* Horizontal gridlines & Y labels */}
              {yTicks.map((tick) => {
                const y = toY(tick);
                return (
                  <g key={`y-${tick}`}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      className={tick === 0 ? styles.axisLine : styles.gridLine}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className={styles.axisText}
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* X-axis over ticks */}
              {xTicks.map((ov) => {
                const x = toX(ov);
                return (
                  <g key={`x-${ov}`}>
                    <line
                      x1={x}
                      y1={padTop + plotH}
                      x2={x}
                      y2={padTop + plotH + 4}
                      className={styles.axisLine}
                    />
                    <text
                      x={x}
                      y={padTop + plotH + 18}
                      textAnchor="middle"
                      className={styles.axisText}
                    >
                      {ov}
                    </text>
                  </g>
                );
              })}

              {/* Target line for chase */}
              {targetRuns !== null && targetRuns <= yMax && (
                <g>
                  <line
                    x1={padLeft}
                    y1={toY(targetRuns)}
                    x2={width - padRight}
                    y2={toY(targetRuns)}
                    className={styles.targetLine}
                  />
                  <text
                    x={width - padRight - 4}
                    y={Math.max(12, toY(targetRuns) - 5)}
                    textAnchor="end"
                    className={styles.targetLabel}
                  >
                    Target {targetRuns}
                  </text>
                </g>
              )}

              {/* Hover crosshair */}
              {inspectedOver !== null && (
                <line
                  x1={toX(inspectedOver)}
                  y1={padTop}
                  x2={toX(inspectedOver)}
                  y2={padTop + plotH}
                  className={styles.crosshair}
                />
              )}

              {/* Innings 1 curve */}
              {hasInn1 && <path d={pathInn1} className={styles.lineInn1} />}

              {/* Innings 2 curve */}
              {hasInn2 && <path d={pathInn2} className={styles.lineInn2} />}

              {/* Wicket markers on Innings 1 line */}
              {series1.wickets.map((w) => {
                const cx = toX(w.overProgress);
                const cy = toY(w.runs);
                const isSelected = activeWicket?.seq === w.seq;
                return (
                  <g
                    key={`w1-${w.seq}`}
                    onMouseEnter={() => setActiveWicket(w)}
                    onClick={() => setActiveWicket(w)}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 8.5 : 6.5}
                      className={styles.wicketCircleInn1}
                    />
                    <text
                      x={cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className={styles.wicketLetterInn1}
                    >
                      W
                    </text>
                    <title>
                      {`${inn1Team.code} ${w.runs}/${w.wickets} (${w.overLabel} ov) — ${w.batterName} b ${w.bowlerName}`}
                    </title>
                  </g>
                );
              })}

              {/* Wicket markers on Innings 2 line */}
              {series2.wickets.map((w) => {
                const cx = toX(w.overProgress);
                const cy = toY(w.runs);
                const isSelected = activeWicket?.seq === w.seq;
                return (
                  <g
                    key={`w2-${w.seq}`}
                    onMouseEnter={() => setActiveWicket(w)}
                    onClick={() => setActiveWicket(w)}
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 8.5 : 6.5}
                      className={styles.wicketCircleInn2}
                    />
                    <text
                      x={cx}
                      y={cy}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className={styles.wicketLetterInn2}
                    >
                      W
                    </text>
                    <title>
                      {`${inn2Team.code} ${w.runs}/${w.wickets} (${w.overLabel} ov) — ${w.batterName} b ${w.bowlerName}`}
                    </title>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className={styles.inspectStrip} aria-live="polite">
            {activeWicket ? (
              <>
                <span className={styles.inspectTitle}>
                  Wicket {activeWicket.wickets} · Ov {activeWicket.overLabel}
                </span>
                <div className={styles.inspectTeams}>
                  <span className={styles.inspectTeamStat}>
                    <span
                      className={`${styles.legendSwatch} ${
                        activeWicket.innings === 1
                          ? styles.legendSwatchGreen
                          : styles.legendSwatchChase
                      }`}
                    />
                    {activeWicket.innings === 1 ? inn1Team.code : inn2Team.code}{' '}
                    {activeWicket.runs}/{activeWicket.wickets} — {activeWicket.batterName} (b{' '}
                    {activeWicket.bowlerName})
                  </span>
                </div>
              </>
            ) : inspectedOver !== null && (snap1 || snap2) ? (
              <>
                <span className={styles.inspectTitle}>After Over {inspectedOver}</span>
                <div className={styles.inspectTeams}>
                  {snap1 && (
                    <span className={styles.inspectTeamStat}>
                      <span className={`${styles.legendSwatch} ${styles.legendSwatchGreen}`} />
                      {inn1Team.code} {snap1.runs}/{snap1.wickets}
                    </span>
                  )}
                  {snap2 && (
                    <span className={styles.inspectTeamStat}>
                      <span className={`${styles.legendSwatch} ${styles.legendSwatchChase}`} />
                      {inn2Team.code} {snap2.runs}/{snap2.wickets}
                    </span>
                  )}
                  {snap1 && snap2 && (
                    <span className={styles.inspectDelta}>
                      {snap2.runs === snap1.runs
                        ? 'Scores level'
                        : snap2.runs > snap1.runs
                          ? `${inn2Team.code} +${snap2.runs - snap1.runs} ahead`
                          : `${inn2Team.code} ${snap1.runs - snap2.runs} behind`}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <span className={styles.inspectHint}>
                Hover over the graph to compare scores at any over, or hover any W marker for dismissal details.
              </span>
            )}
          </div>

          {(series1.wickets.length > 0 || series2.wickets.length > 0) && (
            <div className={styles.fowSection}>
              {series1.wickets.length > 0 && (
                <div>
                  <h4 className={styles.fowColTitle}>
                    <span className={`${styles.legendSwatch} ${styles.legendSwatchGreen}`} />
                    {inn1Team.code} Fall of Wickets
                  </h4>
                  <div className={styles.fowList}>
                    {series1.wickets.map((w) => (
                      <span key={w.seq} className={styles.fowPill}>
                        <span className={styles.fowScore}>
                          {w.runs}-{w.wickets}
                        </span>
                        {w.batterName} ({w.overLabel})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {series2.wickets.length > 0 && (
                <div>
                  <h4 className={styles.fowColTitle}>
                    <span className={`${styles.legendSwatch} ${styles.legendSwatchChase}`} />
                    {inn2Team.code} Fall of Wickets
                  </h4>
                  <div className={styles.fowList}>
                    {series2.wickets.map((w) => (
                      <span key={w.seq} className={styles.fowPill}>
                        <span className={styles.fowScore}>
                          {w.runs}-{w.wickets}
                        </span>
                        {w.batterName} ({w.overLabel})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
