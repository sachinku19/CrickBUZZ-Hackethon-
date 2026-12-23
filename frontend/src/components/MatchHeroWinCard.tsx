import { useMemo } from 'react';
import { Award } from 'lucide-react';
import { useMatchBalls } from '../hooks/useMatchBalls.ts';
import type { BallEvent, BatterStat, BowlerStat, MatchDetailsResponse } from '../types/match.ts';
import { formatBallOver } from '../utils/formatOver.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import styles from './MatchHeroWinCard.module.css';

interface MatchHeroWinCardProps {
  details: MatchDetailsResponse;
  recentBalls: BallEvent[];
  topBatter: BatterStat | null;
  topBowler: BowlerStat | null;
  onSelectPlayer?: (playerId: number) => void;
}

export function MatchHeroWinCard({
  details,
  recentBalls,
  topBatter,
  topBowler,
  onSelectPlayer,
}: MatchHeroWinCardProps) {
  const { match, scoreboard } = details;
  const { balls: allBalls } = useMatchBalls(match.id, match.lastSeq, recentBalls);

  const activeInn =
    match.currentInnings === 2 ? scoreboard.innings2 : scoreboard.innings1;

  // Win probability calculation
  const totalOvers = match.oversPerInnings;
  let batProb = 50;
  if (match.status === 'completed') {
    if (scoreboard.resultText?.toLowerCase().includes(match.teamA.name.toLowerCase())) {
      batProb = scoreboard.battingTeam?.id === match.teamA.id ? 100 : 0;
    } else if (scoreboard.resultText?.toLowerCase().includes(match.teamB.name.toLowerCase())) {
      batProb = scoreboard.battingTeam?.id === match.teamB.id ? 100 : 0;
    }
  } else if (match.currentInnings === 2) {
    const target = scoreboard.innings1.runs + 1;
    const ballsLeft = Math.max(1, totalOvers * 6 - scoreboard.innings2.legalBalls);
    const needed = Math.max(0, target - scoreboard.innings2.runs);
    const rrr = (needed * 6) / ballsLeft;
    const wicketsLeft = Math.max(0, 10 - scoreboard.innings2.wickets);
    const delta = (scoreboard.runRate - rrr) * 6 + (wicketsLeft - 5) * 3.5;
    batProb = Math.min(95, Math.max(5, Math.round(52 + delta)));
  } else {
    const parRate = match.format === 'ODI' ? 5.6 : 8.2;
    const delta = (scoreboard.runRate - parRate) * 4.5 - scoreboard.wickets * 3.2;
    batProb = Math.min(84, Math.max(16, Math.round(50 + delta)));
  }

  const batTeam = scoreboard.battingTeam ?? match.teamA;
  const bowlTeam = scoreboard.bowlingTeam ?? match.teamB;
  const bowlProb = 100 - batProb;

  const inn1Team =
    match.currentInnings === 2
      ? (scoreboard.bowlingTeam ?? match.teamA)
      : (scoreboard.battingTeam ?? match.teamA);
  const inn2Team =
    match.currentInnings === 2
      ? (scoreboard.battingTeam ?? match.teamB)
      : (scoreboard.bowlingTeam ?? match.teamB);

  // Derive Partnership, Last Wkt, and Last 5 overs accurately from active innings deliveries
  const liveInsights = useMemo(() => {
    const rawInnBalls = allBalls
      .filter((b) => b.innings === match.currentInnings)
      .sort((a, b) => a.seq - b.seq);

    if (rawInnBalls.length === 0) {
      return {
        partnershipText: null as string | null,
        lastWktText: null as string | null,
        last5OversText: null as string | null,
      };
    }

    // If a looping demo match restarted an innings with higher seq, only keep the latest pass.
    let startIdx = 0;
    for (let i = 1; i < rawInnBalls.length; i += 1) {
      if (rawInnBalls[i]!.over < rawInnBalls[i - 1]!.over) {
        startIdx = i;
      }
    }
    const innBalls = rawInnBalls.slice(startIdx);

    // Current partnership (since last wicket, ascending)
    let pRuns = 0;
    let pBalls = 0;
    for (let i = innBalls.length - 1; i >= 0; i -= 1) {
      const b = innBalls[i]!;
      if (b.isWicket) break;
      pRuns += b.totalRuns;
      if (b.extraType !== 'wide') pBalls += 1;
    }

    // Last wicket details
    let cumRuns = 0;
    let cumWkts = 0;
    let lastWktText: string | null = null;
    for (const b of innBalls) {
      cumRuns += b.totalRuns;
      if (b.isWicket) {
        cumWkts += 1;
        const stat = activeInn.batterStats.find((s) => s.playerId === b.striker.id);
        const dismissal = stat?.dismissalText ?? `b ${b.bowler.name}`;
        const scorePart = stat ? `${stat.runs}(${stat.balls})` : '';
        lastWktText = `${b.striker.name} ${dismissal}${scorePart ? ` ${scorePart}` : ''} - ${cumRuns}/${cumWkts} in ${formatBallOver(b.over, b.ballInOver)} ov.`;
      }
    }

    // Last 5 overs (last 30 legal deliveries + any wides/no-balls in that window)
    let legalSeen = 0;
    let l5Runs = 0;
    let l5Wkts = 0;
    for (let i = innBalls.length - 1; i >= 0; i -= 1) {
      const b = innBalls[i]!;
      if (b.isLegal && legalSeen >= 30) break;
      l5Runs += b.totalRuns;
      if (b.isWicket) l5Wkts += 1;
      if (b.isLegal) legalSeen += 1;
    }

    return {
      partnershipText: `${pRuns}(${pBalls})`,
      lastWktText,
      last5OversText: `${l5Runs} runs, ${l5Wkts} wkt${l5Wkts === 1 ? '' : 's'}`,
    };
  }, [activeInn.batterStats, allBalls, match.currentInnings]);

  return (
    <section className={styles.card} aria-label="Win probability and match summary">
      <h3 className={styles.title}>
        <Award size={16} color="var(--primary)" aria-hidden="true" />
        Win Probability &amp; Info
      </h3>

      <div className={styles.winProbBox}>
        <div className={styles.winProbLabels}>
          <span className={styles.probBat}>
            {batTeam.name} <AnimatedNumber value={batProb} resetKey={match.id} />%
          </span>
          <span className={styles.probBowl}>
            {bowlTeam.name} <AnimatedNumber value={bowlProb} resetKey={match.id} />%
          </span>
        </div>
        <div
          className={styles.winProbTrack}
          role="img"
          aria-label={`${batTeam.name} ${batProb} percent, ${bowlTeam.name} ${bowlProb} percent`}
        >
          <div className={styles.winProbBat} style={{ width: `${batProb}%` }} />
          <div className={styles.winProbBowl} style={{ width: `${bowlProb}%` }} />
        </div>
      </div>

      <div className={styles.leadersGrid}>
        <button
          type="button"
          className={styles.leaderTile}
          onClick={() => topBatter && onSelectPlayer?.(topBatter.playerId)}
          disabled={!topBatter}
          title={topBatter ? `Open ${topBatter.name} profile` : undefined}
        >
          <span className={styles.leaderRole}>Top Scorer</span>
          <span className={styles.leaderName}>{topBatter?.name ?? 'TBD'}</span>
          <span className={styles.leaderVal}>
            {topBatter ? `${topBatter.runs} (${topBatter.balls})` : '—'}
          </span>
        </button>

        <button
          type="button"
          className={styles.leaderTile}
          onClick={() => topBowler && onSelectPlayer?.(topBowler.playerId)}
          disabled={!topBowler}
          title={topBowler ? `Open ${topBowler.name} profile` : undefined}
        >
          <span className={styles.leaderRole}>Best Bowler</span>
          <span className={styles.leaderName}>{topBowler?.name ?? 'TBD'}</span>
          <span className={styles.leaderVal}>
            {topBowler ? `${topBowler.wickets}/${topBowler.runsConceded}` : '—'}
          </span>
        </button>
      </div>

      <dl className={styles.infoList}>
        {liveInsights.partnershipText && (
          <div className={styles.infoRow}>
            <dt className={styles.infoLabel}>Partnership</dt>
            <dd className={styles.infoVal}>{liveInsights.partnershipText}</dd>
          </div>
        )}
        {liveInsights.lastWktText && (
          <div className={styles.infoRow}>
            <dt className={styles.infoLabel}>Last Wkt</dt>
            <dd className={styles.infoVal}>{liveInsights.lastWktText}</dd>
          </div>
        )}
        {liveInsights.last5OversText && (
          <div className={styles.infoRow}>
            <dt className={styles.infoLabel}>Last 5 overs</dt>
            <dd className={styles.infoVal}>{liveInsights.last5OversText}</dd>
          </div>
        )}
        <div className={styles.infoRow}>
          <dt className={styles.infoLabel}>First Innings</dt>
          <dd className={styles.infoVal}>
            {inn1Team.code} (Bat) · {inn2Team.code} (Bowl)
          </dd>
        </div>
      </dl>
    </section>
  );
}
