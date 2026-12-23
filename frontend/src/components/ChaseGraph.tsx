import { useEffect, useId, useMemo, useState, type MouseEvent } from 'react';
import { BarChart3, Gauge, TrendingUp, Users } from 'lucide-react';
import { useMatchBalls } from '../hooks/useMatchBalls.ts';
import type { BallEvent, MatchDetailsResponse } from '../types/match.ts';
import { formatBallOver } from '../utils/formatOver.ts';
import { CricketLoader } from './CricketLoader.tsx';
import styles from './ChaseGraph.module.css';

type ChartMode = 'curve' | 'manhattan' | 'partnerships' | 'winprob';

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

interface OverBarData {
  overNumber: number;
  inn1Runs: number;
  inn1Wickets: number;
  inn2Runs: number;
  inn2Wickets: number;
  hasInn1: boolean;
  hasInn2: boolean;
}

interface PartnershipItem {
  wicketNumber: number;
  label: string;
  runs: number;
  balls: number;
  extras: number;
  batterA: { id: number; name: string; runs: number; balls: number };
  batterB: { id: number; name: string; runs: number; balls: number };
  unbroken: boolean;
}

interface WinProbPoint {
  index: number;
  inn1Pct: number; // 0..100 for Innings 1 batting team
  overLabel: string;
  scoreLabel: string;
  isWicket: boolean;
  delta: number;
  summary: string;
}

function buildWinProbTimeline(
  balls: BallEvent[],
  maxOvers: number,
  format: string,
  inn1Code: string,
  inn2Code: string
): { points: WinProbPoint[]; turningPoint: WinProbPoint | null } {
  if (balls.length === 0) return { points: [], turningPoint: null };
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  const parRate = format === 'ODI' ? 5.6 : 8.2;

  const points: WinProbPoint[] = [
    {
      index: 0,
      inn1Pct: 50,
      overLabel: '0.0',
      scoreLabel: 'Match start',
      isWicket: false,
      delta: 0,
      summary: 'Even odds at first ball',
    },
  ];

  let inn1Runs = 0;
  let inn1Wkts = 0;
  let inn1Legal = 0;
  let inn2Runs = 0;
  let inn2Wkts = 0;
  let inn2Legal = 0;
  let prevPct = 50;
  let turningPoint: WinProbPoint | null = null;

  for (let i = 0; i < sorted.length; i += 1) {
    const b = sorted[i]!;
    let inn1Pct = prevPct;

    if (b.innings === 1) {
      inn1Runs += b.totalRuns;
      if (b.isWicket) inn1Wkts += 1;
      if (b.isLegal) inn1Legal += 1;
      const crr = inn1Legal > 0 ? (inn1Runs * 6) / inn1Legal : parRate;
      const deltaScore = (crr - parRate) * 4.2 - inn1Wkts * 4.1;
      inn1Pct = Math.min(86, Math.max(14, Math.round(50 + deltaScore)));
    } else {
      inn2Runs += b.totalRuns;
      if (b.isWicket) inn2Wkts += 1;
      if (b.isLegal) inn2Legal += 1;
      const target = inn1Runs + 1;
      const needed = target - inn2Runs;
      const ballsLeft = Math.max(0, maxOvers * 6 - inn2Legal);
      if (needed <= 0) {
        inn1Pct = 0;
      } else if (inn2Wkts >= 10 || ballsLeft === 0) {
        inn1Pct = 100;
      } else {
        const crr = inn2Legal > 0 ? (inn2Runs * 6) / inn2Legal : parRate;
        const rrr = (needed * 6) / Math.max(1, ballsLeft);
        const wktsLeft = Math.max(0, 10 - inn2Wkts);
        const chaseAdvantage = (crr - rrr) * 5.4 + (wktsLeft - 5) * 3.8;
        const inn2Pct = Math.min(96, Math.max(4, Math.round(52 + chaseAdvantage)));
        inn1Pct = 100 - inn2Pct;
      }
    }

    const delta = inn1Pct - prevPct;
    const isInn1 = b.innings === 1;
    const pt: WinProbPoint = {
      index: i + 1,
      inn1Pct,
      overLabel: `Inn ${b.innings} · ${formatBallOver(b.over, b.ballInOver)}`,
      scoreLabel: isInn1 ? `${inn1Code} ${inn1Runs}/${inn1Wkts}` : `${inn2Code} ${inn2Runs}/${inn2Wkts}`,
      isWicket: b.isWicket,
      delta,
      summary: b.isWicket
        ? `WICKET: ${b.striker.name} dismissed by ${b.bowler.name}`
        : b.runsOffBat === 6
          ? `SIX by ${b.striker.name}`
          : b.runsOffBat === 4
            ? `FOUR by ${b.striker.name}`
            : `${b.totalRuns} run${b.totalRuns === 1 ? '' : 's'}`,
    };
    points.push(pt);
    if (!turningPoint || Math.abs(delta) > Math.abs(turningPoint.delta)) {
      turningPoint = pt;
    }
    prevPct = inn1Pct;
  }

  return { points, turningPoint };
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
        overLabel: formatBallOver(ball.over, ball.ballInOver),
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

function buildManhattanData(balls: BallEvent[], maxOvers: number): OverBarData[] {
  const map = new Map<number, OverBarData>();
  const ensure = (ov: number): OverBarData => {
    let row = map.get(ov);
    if (!row) {
      row = {
        overNumber: ov,
        inn1Runs: 0,
        inn1Wickets: 0,
        inn2Runs: 0,
        inn2Wickets: 0,
        hasInn1: false,
        hasInn2: false,
      };
      map.set(ov, row);
    }
    return row;
  };

  for (const ball of balls) {
    const ov = Math.min(maxOvers, Math.max(1, ball.over));
    const row = ensure(ov);
    if (ball.innings === 1) {
      row.hasInn1 = true;
      row.inn1Runs += ball.totalRuns;
      if (ball.isWicket) row.inn1Wickets += 1;
    } else if (ball.innings === 2) {
      row.hasInn2 = true;
      row.inn2Runs += ball.totalRuns;
      if (ball.isWicket) row.inn2Wickets += 1;
    }
  }

  const maxPlayed = Math.max(1, ...Array.from(map.keys()));
  const rows: OverBarData[] = [];
  for (let ov = 1; ov <= maxPlayed; ov += 1) {
    rows.push(ensure(ov));
  }
  return rows;
}

function buildPartnerships(balls: BallEvent[], innings: 1 | 2, isComplete: boolean): PartnershipItem[] {
  const innBalls = balls
    .filter((b) => b.innings === innings)
    .sort((a, b) => a.seq - b.seq);
  if (innBalls.length === 0) return [];

  const result: PartnershipItem[] = [];
  let standRuns = 0;
  let standBalls = 0;
  let standExtras = 0;
  let wicketNum = 1;
  const batters = new Map<number, { id: number; name: string; runs: number; balls: number }>();

  const ensureBatter = (p: { id: number; name: string }) => {
    let entry = batters.get(p.id);
    if (!entry) {
      entry = { id: p.id, name: p.name, runs: 0, balls: 0 };
      batters.set(p.id, entry);
    }
    return entry;
  };

  const flush = (unbroken: boolean) => {
    const list = Array.from(batters.values());
    const a = list[0] ?? { id: -1, name: 'Batter 1', runs: 0, balls: 0 };
    const b = list[1] ?? { id: -2, name: 'Batter 2', runs: 0, balls: 0 };
    const ord =
      wicketNum === 1 ? '1st' : wicketNum === 2 ? '2nd' : wicketNum === 3 ? '3rd' : `${wicketNum}th`;
    result.push({
      wicketNumber: wicketNum,
      label: unbroken ? `${ord} Wicket · Unbroken` : `${ord} Wicket`,
      runs: standRuns,
      balls: standBalls,
      extras: standExtras,
      batterA: a,
      batterB: b,
      unbroken,
    });
  };

  for (const ball of innBalls) {
    const s = ensureBatter(ball.striker);
    ensureBatter(ball.nonStriker);
    standRuns += ball.totalRuns;
    standExtras += ball.extraRuns;
    if (ball.extraType !== 'wide') {
      standBalls += 1;
      s.balls += 1;
    }
    s.runs += ball.runsOffBat;

    if (ball.isWicket) {
      flush(false);
      standRuns = 0;
      standBalls = 0;
      standExtras = 0;
      wicketNum += 1;
      batters.clear();
    }
  }

  if (standBalls > 0 || standRuns > 0 || batters.size > 0) {
    flush(!isComplete || result.length === 0);
  }

  return result;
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
  const step = safeMax <= 60 ? 15 : safeMax <= 140 ? 25 : safeMax <= 260 ? 50 : 75;
  const yMax = Math.ceil((safeMax * 1.1) / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= yMax; v += step) {
    ticks.push(v);
  }
  return { yMax, ticks };
}

export function ChaseGraph({ details, recentBalls }: ChaseGraphProps) {
  const uid = useId().replace(/:/g, '');
  const { match, scoreboard } = details;
  const { balls: loadedBalls, loading } = useMatchBalls(match.id, match.lastSeq, recentBalls);
  const [mode, setMode] = useState<ChartMode>('curve');
  const [partnerInnings, setPartnerInnings] = useState<1 | 2>(match.currentInnings === 2 ? 2 : 1);
  const [hoverOver, setHoverOver] = useState<number | null>(null);
  const [hoverBarOver, setHoverBarOver] = useState<number | null>(null);
  const [activeWicket, setActiveWicket] = useState<WicketMarker | null>(null);
  const [hoverWpIdx, setHoverWpIdx] = useState<number | null>(null);

  useEffect(() => {
    setHoverOver(null);
    setHoverBarOver(null);
    setActiveWicket(null);
    setHoverWpIdx(null);
  }, [match.id]);

  const inn1Team =
    match.currentInnings === 2
      ? (scoreboard.bowlingTeam ?? match.teamA)
      : (scoreboard.battingTeam ?? match.teamA);
  const inn2Team =
    match.currentInnings === 2
      ? (scoreboard.battingTeam ?? match.teamB)
      : (scoreboard.bowlingTeam ?? match.teamB);

  const maxOvers = Math.max(1, match.oversPerInnings);
  const powerplayOvers = Math.min(maxOvers, match.format === 'ODI' ? 10 : 6);

  const series1 = useMemo(
    () => buildInningsSeries(loadedBalls, 1, maxOvers),
    [loadedBalls, maxOvers]
  );
  const series2 = useMemo(
    () => buildInningsSeries(loadedBalls, 2, maxOvers),
    [loadedBalls, maxOvers]
  );
  const manhattanRows = useMemo(
    () => buildManhattanData(loadedBalls, maxOvers),
    [loadedBalls, maxOvers]
  );
  const partnerships = useMemo(
    () =>
      buildPartnerships(
        loadedBalls,
        partnerInnings,
        partnerInnings === 1 ? scoreboard.innings1.isComplete : scoreboard.innings2.isComplete
      ),
    [loadedBalls, partnerInnings, scoreboard.innings1.isComplete, scoreboard.innings2.isComplete]
  );
  const winProbData = useMemo(
    () =>
      buildWinProbTimeline(
        loadedBalls,
        maxOvers,
        match.format,
        inn1Team.code,
        inn2Team.code
      ),
    [loadedBalls, maxOvers, match.format, inn1Team.code, inn2Team.code]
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

  // Crisp broadcast SVG canvas geometry
  const width = 680;
  const height = 296;
  const padLeft = 40;
  const padRight = 26;
  const padTop = 24;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baseY = padTop + plotH;

  const toX = (overVal: number) => padLeft + (Math.min(maxOvers, Math.max(0, overVal)) / maxOvers) * plotW;
  const toY = (runsVal: number) => baseY - (Math.min(yMax, Math.max(0, runsVal)) / yMax) * plotH;

  const xStep = maxOvers <= 10 ? 2 : maxOvers <= 25 ? 4 : 10;
  const xTicks: number[] = [];
  for (let o = 0; o <= maxOvers; o += xStep) xTicks.push(o);
  if (xTicks[xTicks.length - 1] !== maxOvers) xTicks.push(maxOvers);

  const buildCurvePaths = (pts: CurvePoint[]) => {
    const line = pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.overProgress).toFixed(1)} ${toY(p.runs).toFixed(1)}`)
      .join(' ');
    const last = pts[pts.length - 1];
    const area = last
      ? `${line} L ${toX(last.overProgress).toFixed(1)} ${baseY.toFixed(1)} L ${toX(0).toFixed(1)} ${baseY.toFixed(1)} Z`
      : '';
    return { line, area };
  };

  const curve1 = buildCurvePaths(series1.points);
  const curve2 = buildCurvePaths(series2.points);
  const end1 = series1.points[series1.points.length - 1];
  const end2 = series2.points[series2.points.length - 1];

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

  // Live comparison KPIs for header strip
  const liveOvers = match.currentInnings === 2 ? series2.maxOverProgress : series1.maxOverProgress;
  const parAtLive =
    hasInn1 && match.currentInnings === 2
      ? getScoreAtOver(series1.points, liveOvers)?.runs ?? null
      : null;
  const liveDelta =
    parAtLive !== null && hasInn2 ? series2.totalRuns - parAtLive : null;
  const inn1Rpo = scoreboard.innings1.runRate.toFixed(2);
  const inn2Rpo = scoreboard.innings2.runRate.toFixed(2);

  // Manhattan chart calculations
  const maxBarRuns = Math.max(12, ...manhattanRows.map((r) => Math.max(r.inn1Runs, r.inn2Runs)));
  const barYMax = Math.ceil((maxBarRuns * 1.2) / 6) * 6;
  const barYTicks = [0, Math.round(barYMax / 3), Math.round((barYMax * 2) / 3), barYMax];
  const barToY = (runs: number) => baseY - (runs / barYMax) * plotH;
  const slotW = plotW / Math.max(1, manhattanRows.length);
  const hoveredBar =
    hoverBarOver !== null ? manhattanRows.find((r) => r.overNumber === hoverBarOver) ?? null : null;

  const totalBarRuns = manhattanRows.reduce(
    (sum, r) => sum + (hasInn2 ? r.inn2Runs : r.inn1Runs),
    0
  );
  const activeBarCount = Math.max(
    1,
    manhattanRows.filter((r) => (hasInn2 ? r.hasInn2 : r.hasInn1)).length
  );
  const avgOverRuns = totalBarRuns / activeBarCount;
  const peakOver = manhattanRows.reduce<OverBarData | null>((best, r) => {
    const val = Math.max(r.inn1Runs, r.inn2Runs);
    const bestVal = best ? Math.max(best.inn1Runs, best.inn2Runs) : -1;
    return val > bestVal ? r : best;
  }, null);
  const wicketOversCount = manhattanRows.filter((r) => r.inn1Wickets > 0 || r.inn2Wickets > 0).length;

  return (
    <section className={styles.card} aria-label="Innings analytics and chase graph">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h3 className={styles.title}>
            {mode === 'curve' ? (
              <TrendingUp size={16} color="var(--primary)" aria-hidden="true" />
            ) : mode === 'manhattan' ? (
              <BarChart3 size={16} color="var(--primary)" aria-hidden="true" />
            ) : mode === 'winprob' ? (
              <Gauge size={16} color="var(--primary)" aria-hidden="true" />
            ) : (
              <Users size={16} color="var(--primary)" aria-hidden="true" />
            )}
            {mode === 'curve'
              ? 'Chase Graph'
              : mode === 'manhattan'
                ? 'Manhattan Chart'
                : mode === 'winprob'
                  ? 'Win Probability'
                  : 'Partnerships'}
          </h3>
          <p className={styles.subtitle}>
            {mode === 'curve'
              ? 'Run progression vs par rate · wickets pinned with W'
              : mode === 'manhattan'
                ? 'Runs per over with average run-rate benchmark & wicket dots'
                : mode === 'winprob'
                  ? 'Live ball-by-ball win % swing highlighting the turning point'
                  : 'Batter-by-batter contribution across every wicket stand'}
          </p>
        </div>

        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <span className={`${styles.legendSwatch} ${styles.legendSwatchGreen}`} aria-hidden="true" />
            <span>{inn1Team.code}</span>
            <span className={styles.legendScore}>
              {scoreboard.innings1.runs}/{scoreboard.innings1.wickets}
            </span>
          </span>
          {(hasInn2 || match.currentInnings === 2) && (
            <span className={styles.legendItem}>
              <span className={`${styles.legendSwatch} ${styles.legendSwatchChase}`} aria-hidden="true" />
              <span>{inn2Team.code}</span>
              <span className={styles.legendScore}>
                {scoreboard.innings2.runs}/{scoreboard.innings2.wickets}
              </span>
            </span>
          )}
        </div>
      </div>

      <div className={styles.modeRow}>
        <div className={styles.modeTabs} role="tablist" aria-label="Analytics view">
          {(
            [
              { key: 'curve', label: 'Worm' },
              { key: 'manhattan', label: 'Manhattan' },
              { key: 'partnerships', label: 'Partnerships' },
              { key: 'winprob', label: 'Win %' },
            ] as Array<{ key: ChartMode; label: string }>
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={mode === t.key}
              className={`${styles.modeBtn} ${mode === t.key ? styles.modeBtnActive : ''}`}
              onClick={() => setMode(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {mode === 'partnerships' && (
          <div className={styles.modeTabs} role="tablist" aria-label="Select innings partnerships">
            <button
              type="button"
              role="tab"
              aria-selected={partnerInnings === 1}
              className={`${styles.modeBtn} ${partnerInnings === 1 ? styles.modeBtnActive : ''}`}
              onClick={() => setPartnerInnings(1)}
            >
              {inn1Team.code} Inn 1
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={partnerInnings === 2}
              className={`${styles.modeBtn} ${partnerInnings === 2 ? styles.modeBtnActive : ''}`}
              onClick={() => setPartnerInnings(2)}
            >
              {inn2Team.code} Inn 2
            </button>
          </div>
        )}
      </div>

      {!hasInn1 && !hasInn2 ? (
        <div className={styles.emptyState}>
          {loading ? (
            <CricketLoader label="Loading ball-by-ball progression…" compact />
          ) : (
            'Analytics will appear once deliveries are bowled.'
          )}
        </div>
      ) : mode === 'manhattan' ? (
        <>
          <div className={styles.kpiRow}>
            <div className={styles.kpiTile}>
              <span className={styles.kpiLabel}>Avg / Over</span>
              <span className={styles.kpiValue}>{avgOverRuns.toFixed(1)}</span>
            </div>
            <div className={styles.kpiTile}>
              <span className={styles.kpiLabel}>Best Over</span>
              <span className={styles.kpiValue}>
                {peakOver ? `Ov ${peakOver.overNumber} (${Math.max(peakOver.inn1Runs, peakOver.inn2Runs)})` : '—'}
              </span>
            </div>
            <div className={styles.kpiTile}>
              <span className={styles.kpiLabel}>Wicket Overs</span>
              <span className={styles.kpiValue}>{wicketOversCount}</span>
            </div>
          </div>

          <div className={styles.chartWrap}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={styles.svg}
              role="img"
              aria-label={`Manhattan bar chart comparing runs per over for ${inn1Team.name} and ${inn2Team.name}`}
              onMouseLeave={() => setHoverBarOver(null)}
            >
              <defs>
                <linearGradient id={`bar1-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity="1" />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.62" />
                </linearGradient>
                <linearGradient id={`bar2-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="1" />
                  <stop offset="100%" stopColor="#b91c1c" stopOpacity="0.65" />
                </linearGradient>
              </defs>

              {/* Powerplay shade */}
              <rect
                x={padLeft}
                y={padTop}
                width={Math.min(plotW, (Math.min(powerplayOvers, manhattanRows.length) / Math.max(1, manhattanRows.length)) * plotW)}
                height={plotH}
                className={styles.ppBand}
              />

              {barYTicks.map((tick) => {
                const y = barToY(tick);
                return (
                  <g key={`by-${tick}`}>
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

              {/* Avg run-rate reference line */}
              {avgOverRuns > 0 && avgOverRuns < barYMax && (
                <g>
                  <line
                    x1={padLeft}
                    y1={barToY(avgOverRuns)}
                    x2={width - padRight}
                    y2={barToY(avgOverRuns)}
                    className={styles.avgLine}
                  />
                  <text
                    x={width - padRight - 2}
                    y={barToY(avgOverRuns) - 5}
                    textAnchor="end"
                    className={styles.avgLabel}
                  >
                    Avg {avgOverRuns.toFixed(1)}
                  </text>
                </g>
              )}

              {manhattanRows.map((row, idx) => {
                const groupX = padLeft + idx * slotW;
                const centerX = groupX + slotW / 2;
                const hasBoth = hasInn2;
                const barW = Math.min(hasBoth ? 13 : 22, Math.max(4, slotW * (hasBoth ? 0.36 : 0.6)));
                const gap = hasBoth ? 2 : 0;
                const x1 = hasBoth ? centerX - barW - gap / 2 : centerX - barW / 2;
                const x2 = centerX + gap / 2;
                const isHovered = hoverBarOver === row.overNumber;
                const isDimmed = hoverBarOver !== null && !isHovered;

                const h1 = (row.inn1Runs / barYMax) * plotH;
                const y1 = baseY - h1;
                const h2 = (row.inn2Runs / barYMax) * plotH;
                const y2 = baseY - h2;

                return (
                  <g
                    key={row.overNumber}
                    className={styles.barGroup}
                    onMouseEnter={() => setHoverBarOver(row.overNumber)}
                    onClick={() => setHoverBarOver(row.overNumber)}
                  >
                    {/* Wide invisible hover hit area */}
                    <rect x={groupX} y={padTop} width={slotW} height={plotH} fill="transparent" />

                    {isHovered && (
                      <rect
                        x={groupX + 1}
                        y={padTop}
                        width={Math.max(2, slotW - 2)}
                        height={plotH}
                        rx={4}
                        className={styles.hoverColumn}
                      />
                    )}

                    {row.hasInn1 && (
                      <>
                        <rect
                          x={x1}
                          y={y1}
                          width={barW}
                          height={Math.max(2, h1)}
                          rx={3}
                          fill={`url(#bar1-${uid})`}
                          className={`${styles.barAnim} ${isDimmed ? styles.barDim : ''}`}
                        />
                        {(isHovered || (manhattanRows.length <= 12 && row.inn1Wickets === 0 && row.inn1Runs > 0)) && (
                          <text
                            x={x1 + barW / 2}
                            y={Math.max(padTop + 9, y1 - 4)}
                            textAnchor="middle"
                            className={styles.barValueText}
                          >
                            {row.inn1Runs}
                          </text>
                        )}
                      </>
                    )}
                    {Array.from({ length: row.inn1Wickets }).map((_, wi) => (
                      <g key={`bw1-${row.overNumber}-${wi}`}>
                        <circle
                          cx={x1 + barW / 2}
                          cy={Math.max(10, y1 - 9 - wi * 12)}
                          r={5}
                          className={styles.barWicketDot}
                        />
                        <text
                          x={x1 + barW / 2}
                          y={Math.max(10, y1 - 9 - wi * 12)}
                          textAnchor="middle"
                          dominantBaseline="central"
                          className={styles.barWicketText}
                        >
                          W
                        </text>
                      </g>
                    ))}

                    {row.hasInn2 && (
                      <>
                        <rect
                          x={x2}
                          y={y2}
                          width={barW}
                          height={Math.max(2, h2)}
                          rx={3}
                          fill={`url(#bar2-${uid})`}
                          className={`${styles.barAnim} ${isDimmed ? styles.barDim : ''}`}
                        />
                        {(isHovered || (manhattanRows.length <= 12 && row.inn2Wickets === 0 && row.inn2Runs > 0)) && (
                          <text
                            x={x2 + barW / 2}
                            y={Math.max(padTop + 9, y2 - 4)}
                            textAnchor="middle"
                            className={styles.barValueText}
                          >
                            {row.inn2Runs}
                          </text>
                        )}
                      </>
                    )}
                    {Array.from({ length: row.inn2Wickets }).map((_, wi) => (
                      <g key={`bw2-${row.overNumber}-${wi}`}>
                        <circle
                          cx={x2 + barW / 2}
                          cy={Math.max(10, y2 - 9 - wi * 12)}
                          r={5}
                          className={styles.barWicketDot}
                        />
                        <text
                          x={x2 + barW / 2}
                          y={Math.max(10, y2 - 9 - wi * 12)}
                          textAnchor="middle"
                          dominantBaseline="central"
                          className={styles.barWicketText}
                        >
                          W
                        </text>
                      </g>
                    ))}

                    {(manhattanRows.length <= 20 || row.overNumber % 2 === 1 || row.overNumber === manhattanRows.length) && (
                      <text
                        x={centerX}
                        y={baseY + 18}
                        textAnchor="middle"
                        className={styles.axisText}
                      >
                        {row.overNumber}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className={styles.inspectStrip} aria-live="polite">
            {hoveredBar ? (
              <>
                <span className={styles.inspectTitle}>Over {hoveredBar.overNumber}</span>
                <div className={styles.inspectTeams}>
                  {hoveredBar.hasInn1 && (
                    <span className={styles.inspectTeamStat}>
                      <span className={`${styles.legendSwatch} ${styles.legendSwatchGreen}`} />
                      {inn1Team.code}: {hoveredBar.inn1Runs}r
                      {hoveredBar.inn1Wickets > 0 ? ` · ${hoveredBar.inn1Wickets}W` : ''}
                    </span>
                  )}
                  {hoveredBar.hasInn2 && (
                    <span className={styles.inspectTeamStat}>
                      <span className={`${styles.legendSwatch} ${styles.legendSwatchChase}`} />
                      {inn2Team.code}: {hoveredBar.inn2Runs}r
                      {hoveredBar.inn2Wickets > 0 ? ` · ${hoveredBar.inn2Wickets}W` : ''}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <span className={styles.inspectHint}>
                Hover or tap any over bar to compare runs and wickets taken.
              </span>
            )}
          </div>
        </>
      ) : mode === 'winprob' ? (
        winProbData.points.length <= 1 ? (
          <div className={styles.emptyState}>Win probability timeline will appear after the first ball.</div>
        ) : (
          (() => {
            const pts = winProbData.points;
            const maxIdx = Math.max(1, pts.length - 1);
            const wpX = (idx: number) => padLeft + (idx / maxIdx) * plotW;
            const wpY = (pct: number) => baseY - (pct / 100) * plotH;
            const midY = wpY(50);
            const lineD = pts
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${wpX(p.index).toFixed(1)} ${wpY(p.inn1Pct).toFixed(1)}`)
              .join(' ');
            const lastPt = pts[pts.length - 1]!;
            const areaD = `${lineD} L ${wpX(lastPt.index).toFixed(1)} ${midY.toFixed(1)} L ${wpX(0).toFixed(1)} ${midY.toFixed(1)} Z`;
            const activePt = hoverWpIdx !== null ? pts[hoverWpIdx] ?? lastPt : lastPt;
            const turnPt = winProbData.turningPoint;

            return (
              <>
                <div className={styles.kpiRow}>
                  <div className={styles.kpiTile}>
                    <span className={styles.kpiLabel}>{inn1Team.code} Live %</span>
                    <span className={`${styles.kpiValue} ${styles.kpiGreen}`}>{lastPt.inn1Pct}%</span>
                  </div>
                  <div className={styles.kpiTile}>
                    <span className={styles.kpiLabel}>{inn2Team.code} Live %</span>
                    <span className={`${styles.kpiValue} ${styles.kpiChase}`}>{100 - lastPt.inn1Pct}%</span>
                  </div>
                  <div className={styles.kpiTile}>
                    <span className={styles.kpiLabel}>Max Swing</span>
                    <span className={styles.kpiValue}>
                      {turnPt && Math.abs(turnPt.delta) > 0 ? `${turnPt.delta > 0 ? '+' : ''}${turnPt.delta}%` : '—'}
                    </span>
                  </div>
                </div>

                <div className={styles.chartWrap}>
                  <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className={styles.svg}
                    role="img"
                    aria-label="Ball-by-ball win probability timeline"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      if (rect.width <= 0) return;
                      const svgX = ((e.clientX - rect.left) / rect.width) * width;
                      const raw = Math.round(((svgX - padLeft) / plotW) * maxIdx);
                      setHoverWpIdx(Math.max(0, Math.min(maxIdx, raw)));
                    }}
                    onMouseLeave={() => setHoverWpIdx(null)}
                  >
                    <defs>
                      <clipPath id={`wpTop-${uid}`}>
                        <rect x={padLeft} y={padTop} width={plotW} height={midY - padTop} />
                      </clipPath>
                      <clipPath id={`wpBot-${uid}`}>
                        <rect x={padLeft} y={midY} width={plotW} height={baseY - midY} />
                      </clipPath>
                      <linearGradient id={`wpGradTop-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.34" />
                        <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.04" />
                      </linearGradient>
                      <linearGradient id={`wpGradBot-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ef4444" stopOpacity="0.04" />
                        <stop offset="100%" stopColor="#ef4444" stopOpacity="0.34" />
                      </linearGradient>
                    </defs>

                    {[100, 75, 50, 25, 0].map((tick) => {
                      const y = wpY(tick);
                      return (
                        <g key={`wp-${tick}`}>
                          <line
                            x1={padLeft}
                            y1={y}
                            x2={width - padRight}
                            y2={y}
                            className={tick === 50 ? styles.targetLine : styles.gridLine}
                          />
                          <text x={padLeft - 8} y={y + 3.5} textAnchor="end" className={styles.axisText}>
                            {tick === 50 ? '50%' : tick > 50 ? `${tick}%` : `${100 - tick}%`}
                          </text>
                        </g>
                      );
                    })}

                    {/* Dual-sided probability fills */}
                    <path d={areaD} fill={`url(#wpGradTop-${uid})`} clipPath={`url(#wpTop-${uid})`} />
                    <path d={areaD} fill={`url(#wpGradBot-${uid})`} clipPath={`url(#wpBot-${uid})`} />

                    <text x={padLeft + 8} y={padTop + 13} className={styles.wpTeamTagGreen}>
                      {inn1Team.code} favored ↑
                    </text>
                    <text x={padLeft + 8} y={baseY - 6} className={styles.wpTeamTagChase}>
                      {inn2Team.code} favored ↓
                    </text>

                    <path d={lineD} className={`${styles.lineInn1} ${styles.lineDraw}`} clipPath={`url(#wpTop-${uid})`} />
                    <path d={lineD} className={`${styles.lineInn2} ${styles.lineDraw}`} clipPath={`url(#wpBot-${uid})`} />

                    {pts
                      .filter((p) => p.isWicket)
                      .map((w) => (
                        <g key={`wpw-${w.index}`}>
                          <circle
                            cx={wpX(w.index)}
                            cy={wpY(w.inn1Pct)}
                            r={4.8}
                            className={styles.wpWicketPin}
                          />
                          <title>{`${w.overLabel} · ${w.summary} (${inn1Team.code} ${w.inn1Pct}%)`}</title>
                        </g>
                      ))}

                    <line
                      x1={wpX(activePt.index)}
                      y1={padTop}
                      x2={wpX(activePt.index)}
                      y2={baseY}
                      className={styles.crosshair}
                    />
                    <circle
                      cx={wpX(activePt.index)}
                      cy={wpY(activePt.inn1Pct)}
                      r={9}
                      className={activePt.inn1Pct >= 50 ? styles.pulseRingGreen : styles.pulseRingChase}
                    />
                    <circle
                      cx={wpX(activePt.index)}
                      cy={wpY(activePt.inn1Pct)}
                      r={5}
                      className={activePt.inn1Pct >= 50 ? styles.liveDotGreen : styles.liveDotChase}
                    />
                  </svg>
                </div>

                <div className={styles.inspectStrip} aria-live="polite">
                  <span className={styles.inspectTitle}>
                    {activePt.overLabel} · {activePt.scoreLabel}
                  </span>
                  <div className={styles.inspectTeams}>
                    <span className={styles.inspectTeamStat}>
                      <span className={`${styles.legendSwatch} ${styles.legendSwatchGreen}`} />
                      {inn1Team.code} {activePt.inn1Pct}%
                    </span>
                    <span className={styles.inspectTeamStat}>
                      <span className={`${styles.legendSwatch} ${styles.legendSwatchChase}`} />
                      {inn2Team.code} {100 - activePt.inn1Pct}%
                    </span>
                    <span className={styles.inspectDelta}>{activePt.summary}</span>
                  </div>
                </div>

                {turnPt && Math.abs(turnPt.delta) > 0 && (
                  <div className={styles.turningBox}>
                    <span className={styles.turningLabel}>Turning Point</span>
                    <span className={styles.turningText}>
                      {turnPt.overLabel} ({turnPt.scoreLabel}) — {turnPt.summary} (
                      {turnPt.delta > 0 ? '+' : ''}
                      {turnPt.delta}% for {inn1Team.code})
                    </span>
                  </div>
                )}
              </>
            );
          })()
        )
      ) : mode === 'partnerships' ? (
        partnerships.length === 0 ? (
          <div className={styles.emptyState}>
            No partnerships recorded for {partnerInnings === 1 ? inn1Team.name : inn2Team.name} yet.
          </div>
        ) : (
          <div className={styles.partnershipList} aria-label="Batting partnerships">
            {partnerships.map((p) => {
              const total = Math.max(1, p.runs);
              const pctA = (p.batterA.runs / total) * 100;
              const pctB = (p.batterB.runs / total) * 100;
              const pctExt = Math.max(0, 100 - pctA - pctB);
              return (
                <div key={p.wicketNumber} className={styles.partnershipRow}>
                  <div className={styles.partnerHead}>
                    <span className={styles.partnerWicketLabel}>{p.label}</span>
                    {p.extras > 0 && <span className={styles.partnerExtras}>{p.extras} extras</span>}
                  </div>
                  <div className={styles.partnershipTop}>
                    <div className={styles.partnerLeft}>
                      <span className={styles.partnerName}>{p.batterA.name}</span>
                      <span className={styles.partnerStat}>
                        {p.batterA.runs} ({p.batterA.balls})
                      </span>
                    </div>
                    <div className={styles.partnerCenter}>
                      {p.runs}
                      <span className={styles.partnerSub}>({p.balls}b)</span>
                    </div>
                    <div className={styles.partnerRight}>
                      <span className={styles.partnerStat}>
                        {p.batterB.runs} ({p.batterB.balls})
                      </span>
                      <span className={styles.partnerName}>{p.batterB.name}</span>
                    </div>
                  </div>
                  <div className={styles.partnerBarTrack} aria-hidden="true">
                    <div className={styles.partnerBarLeft} style={{ width: `${pctA}%` }} />
                    {pctExt > 0 && <div className={styles.partnerBarExtras} style={{ width: `${pctExt}%` }} />}
                    <div className={styles.partnerBarRight} style={{ width: `${pctB}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <>
          <div className={styles.kpiRow}>
            <div className={styles.kpiTile}>
              <span className={styles.kpiLabel}>{inn1Team.code} RR</span>
              <span className={`${styles.kpiValue} ${styles.kpiGreen}`}>{inn1Rpo}</span>
            </div>
            <div className={styles.kpiTile}>
              <span className={styles.kpiLabel}>
                {hasInn2 ? `${inn2Team.code} RR` : 'Powerplay'}
              </span>
              <span className={`${styles.kpiValue} ${hasInn2 ? styles.kpiChase : ''}`}>
                {hasInn2 ? inn2Rpo : `0–${powerplayOvers} ov`}
              </span>
            </div>
            <div className={styles.kpiTile}>
              <span className={styles.kpiLabel}>
                {liveDelta !== null ? 'vs Par' : targetRuns ? 'Target' : 'Overs'}
              </span>
              <span
                className={`${styles.kpiValue} ${
                  liveDelta !== null ? (liveDelta >= 0 ? styles.kpiGreen : styles.kpiChase) : ''
                }`}
              >
                {liveDelta !== null
                  ? liveDelta === 0
                    ? 'Level'
                    : `${liveDelta > 0 ? '+' : ''}${liveDelta}`
                  : targetRuns ?? maxOvers}
              </span>
            </div>
          </div>

          <div className={styles.chartWrap}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={styles.svg}
              role="img"
              aria-label={`Chase graph comparing ${inn1Team.name} and ${inn2Team.name}`}
              onMouseMove={handleChartMouseMove}
              onMouseLeave={() => setHoverOver(null)}
            >
              <defs>
                <linearGradient id={`area1-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id={`area2-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ef4444" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Subtle Powerplay zone band */}
              <rect
                x={padLeft}
                y={padTop}
                width={toX(powerplayOvers) - padLeft}
                height={plotH}
                className={styles.ppBand}
              />
              <text
                x={(padLeft + toX(powerplayOvers)) / 2}
                y={padTop + 12}
                textAnchor="middle"
                className={styles.ppLabel}
              >
                PP
              </text>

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
                      y1={baseY}
                      x2={x}
                      y2={baseY + 4}
                      className={styles.axisLine}
                    />
                    <text
                      x={x}
                      y={baseY + 18}
                      textAnchor="middle"
                      className={styles.axisText}
                    >
                      {ov}
                    </text>
                  </g>
                );
              })}

              {/* Target line & Required Rate par diagonal */}
              {targetRuns !== null && targetRuns <= yMax && (
                <g>
                  <line
                    x1={padLeft}
                    y1={baseY}
                    x2={toX(maxOvers)}
                    y2={toY(targetRuns)}
                    className={styles.parLine}
                  />
                  <line
                    x1={padLeft}
                    y1={toY(targetRuns)}
                    x2={width - padRight}
                    y2={toY(targetRuns)}
                    className={styles.targetLine}
                  />
                  <text
                    x={width - padRight - 2}
                    y={Math.max(12, toY(targetRuns) - 5)}
                    textAnchor="end"
                    className={styles.targetLabel}
                  >
                    Target {targetRuns}
                  </text>
                </g>
              )}

              {/* Gradient area fills under curves */}
              {hasInn1 && <path d={curve1.area} fill={`url(#area1-${uid})`} />}
              {hasInn2 && <path d={curve2.area} fill={`url(#area2-${uid})`} />}

              {/* Hover crosshair */}
              {inspectedOver !== null && (
                <line
                  x1={toX(inspectedOver)}
                  y1={padTop}
                  x2={toX(inspectedOver)}
                  y2={baseY}
                  className={styles.crosshair}
                />
              )}

              {/* Innings curves */}
              {hasInn1 && <path d={curve1.line} className={`${styles.lineInn1} ${styles.lineDraw}`} />}
              {hasInn2 && <path d={curve2.line} className={`${styles.lineInn2} ${styles.lineDraw}`} />}

              {/* Live pulsing endpoint dots */}
              {hasInn1 && end1 && match.currentInnings === 1 && match.status === 'live' && (
                <g>
                  <circle cx={toX(end1.overProgress)} cy={toY(end1.runs)} r={9} className={styles.pulseRingGreen} />
                  <circle cx={toX(end1.overProgress)} cy={toY(end1.runs)} r={4.2} className={styles.liveDotGreen} />
                </g>
              )}
              {hasInn2 && end2 && match.currentInnings === 2 && match.status === 'live' && (
                <g>
                  <circle cx={toX(end2.overProgress)} cy={toY(end2.runs)} r={9} className={styles.pulseRingChase} />
                  <circle cx={toX(end2.overProgress)} cy={toY(end2.runs)} r={4.2} className={styles.liveDotChase} />
                </g>
              )}

              {/* Interactive snap dots on hover */}
              {inspectedOver !== null && snap1 && (
                <circle cx={toX(inspectedOver)} cy={toY(snap1.runs)} r={4.5} className={styles.liveDotGreen} />
              )}
              {inspectedOver !== null && snap2 && (
                <circle cx={toX(inspectedOver)} cy={toY(snap2.runs)} r={4.5} className={styles.liveDotChase} />
              )}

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
                  W{activeWicket.wickets} · Ov {activeWicket.overLabel}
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
                <span className={styles.inspectTitle}>Over {inspectedOver}</span>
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
                          ? `${inn2Team.code} +${snap2.runs - snap1.runs}`
                          : `${inn2Team.code} -${snap1.runs - snap2.runs}`}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <span className={styles.inspectHint}>
                Hover the curve to compare scores · click any W pin or chip below for dismissal info.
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
                      <button
                        key={w.seq}
                        type="button"
                        className={`${styles.fowPill} ${
                          activeWicket?.seq === w.seq ? styles.fowPillActive : ''
                        }`}
                        onClick={() => setActiveWicket(w)}
                        onMouseEnter={() => setActiveWicket(w)}
                      >
                        <span className={styles.fowScore}>
                          {w.runs}-{w.wickets}
                        </span>
                        {w.batterName} ({w.overLabel})
                      </button>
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
                      <button
                        key={w.seq}
                        type="button"
                        className={`${styles.fowPill} ${
                          activeWicket?.seq === w.seq ? styles.fowPillActive : ''
                        }`}
                        onClick={() => setActiveWicket(w)}
                        onMouseEnter={() => setActiveWicket(w)}
                      >
                        <span className={styles.fowScore}>
                          {w.runs}-{w.wickets}
                        </span>
                        {w.batterName} ({w.overLabel})
                      </button>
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
