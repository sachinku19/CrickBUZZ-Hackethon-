import { useMemo, useState } from 'react';
import { useMatchBalls } from '../hooks/useMatchBalls.ts';
import type { BallEvent, MatchDetailsResponse } from '../types/match.ts';
import { formatBallOver } from '../utils/formatOver.ts';
import { Avatar } from './Avatar.tsx';
import { CricketLoader } from './CricketLoader.tsx';
import styles from './OversPanel.module.css';

interface OversPanelProps {
  details: MatchDetailsResponse;
  recentBalls: BallEvent[];
}

interface OverRowData {
  overNumber: number;
  cumRuns: number;
  cumWickets: number;
  overRuns: number;
  bowlerNames: string[];
  batterNames: string[];
  balls: BallEvent[];
}

function formatOverBall(ball: BallEvent): {
  label: string;
  toneClass: string;
} {
  if (ball.isWicket) {
    return { label: 'W', toneClass: styles.wicket };
  }
  if (ball.extraType === 'wide') {
    return { label: `${ball.totalRuns}wd`, toneClass: styles.extra };
  }
  if (ball.extraType === 'no_ball') {
    return { label: `${ball.totalRuns}nb`, toneClass: styles.extra };
  }
  if (ball.extraType === 'bye') {
    return { label: `B${ball.extraRuns}`, toneClass: styles.extra };
  }
  if (ball.extraType === 'leg_bye') {
    return { label: `LB${ball.extraRuns}`, toneClass: styles.extra };
  }
  if (ball.runsOffBat === 6) {
    return { label: '6', toneClass: styles.six };
  }
  if (ball.runsOffBat === 4) {
    return { label: '4', toneClass: styles.four };
  }
  if (ball.runsOffBat === 0) {
    return { label: '•', toneClass: styles.dot };
  }
  return { label: String(ball.runsOffBat), toneClass: '' };
}

function formatNamesList(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function OversPanel({ details, recentBalls }: OversPanelProps) {
  const { match, scoreboard } = details;
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(
    match.currentInnings === 2 ? 2 : 1
  );

  const { balls, loading } = useMatchBalls(match.id, match.lastSeq, recentBalls);

  const inn1Team =
    match.currentInnings === 2
      ? (scoreboard.bowlingTeam ?? match.teamA)
      : (scoreboard.battingTeam ?? match.teamA);
  const inn2Team =
    match.currentInnings === 2
      ? (scoreboard.battingTeam ?? match.teamB)
      : (scoreboard.bowlingTeam ?? match.teamB);

  const oversList = useMemo<OverRowData[]>(() => {
    const innBalls = balls
      .filter((b) => b.innings === selectedInnings)
      .sort((a, b) => a.seq - b.seq);

    if (innBalls.length === 0) return [];

    const byOver = new Map<
      number,
      {
        overNumber: number;
        cumRuns: number;
        cumWickets: number;
        overRuns: number;
        bowlers: string[];
        batters: string[];
        balls: BallEvent[];
      }
    >();

    let cumRuns = 0;
    let cumWickets = 0;

    for (const ball of innBalls) {
      cumRuns += ball.totalRuns;
      if (ball.isWicket) cumWickets += 1;

      let entry = byOver.get(ball.over);
      if (!entry) {
        entry = {
          overNumber: ball.over,
          cumRuns,
          cumWickets,
          overRuns: 0,
          bowlers: [],
          batters: [],
          balls: [],
        };
        byOver.set(ball.over, entry);
      }

      entry.cumRuns = cumRuns;
      entry.cumWickets = cumWickets;
      entry.overRuns += ball.totalRuns;
      if (!entry.bowlers.includes(ball.bowler.name)) {
        entry.bowlers.push(ball.bowler.name);
      }
      if (!entry.batters.includes(ball.striker.name)) {
        entry.batters.push(ball.striker.name);
      }
      entry.balls.push(ball);
    }

    return Array.from(byOver.values())
      .map((item) => ({
        overNumber: item.overNumber,
        cumRuns: item.cumRuns,
        cumWickets: item.cumWickets,
        overRuns: item.overRuns,
        bowlerNames: item.bowlers,
        batterNames: item.batters,
        balls: item.balls,
      }))
      .sort((a, b) => b.overNumber - a.overNumber);
  }, [balls, selectedInnings]);

  const inn2Started =
    match.currentInnings === 2 ||
    scoreboard.innings2.legalBalls > 0 ||
    scoreboard.innings2.runs > 0;

  return (
    <div className={styles.wrapper}>
      <div className={styles.toggleRow} role="tablist" aria-label="Select team innings overs">
        <button
          type="button"
          role="tab"
          aria-selected={selectedInnings === 1}
          className={`${styles.tabBtn} ${selectedInnings === 1 ? styles.tabActive : ''}`}
          onClick={() => setSelectedInnings(1)}
        >
          <Avatar name={inn1Team.code} imageUrl={inn1Team.logoUrl} size={18} tone="tertiary" />
          <span>
            {inn1Team.code} · {scoreboard.innings1.runs}/{scoreboard.innings1.wickets} ({scoreboard.innings1.overs})
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={selectedInnings === 2}
          className={`${styles.tabBtn} ${selectedInnings === 2 ? styles.tabActive : ''}`}
          onClick={() => setSelectedInnings(2)}
        >
          <Avatar name={inn2Team.code} imageUrl={inn2Team.logoUrl} size={18} tone="primary" />
          <span>
            {inn2Started
              ? `${inn2Team.code} · ${scoreboard.innings2.runs}/${scoreboard.innings2.wickets} (${scoreboard.innings2.overs})`
              : `${inn2Team.code} · Yet to bat`}
          </span>
        </button>
      </div>

      <section className={styles.card} aria-label="Over-by-over summary">
        {oversList.length === 0 ? (
          <div className={styles.emptyState}>
            {loading ? (
              <CricketLoader label="Loading over-by-over history…" compact />
            ) : selectedInnings === 2 && !inn2Started ? (
              `${inn2Team.name} have not started batting yet.`
            ) : (
              'No overs bowled in this innings yet.'
            )}
          </div>
        ) : (
          oversList.map((ov) => (
            <div key={ov.overNumber} className={styles.overRow}>
              <div className={styles.leftCell}>
                <span className={styles.overLabel}>Ov {ov.overNumber}</span>
                <span className={styles.cumScore}>
                  {ov.cumRuns}-{ov.cumWickets}
                </span>
              </div>

              <div className={styles.centerCell}>
                <div className={styles.matchupLine}>
                  {formatNamesList(ov.bowlerNames)} to {formatNamesList(ov.batterNames)}
                </div>
                <div className={styles.ballsRow} aria-label={`Balls in over ${ov.overNumber}`}>
                  {ov.balls.map((ball) => {
                    const fmt = formatOverBall(ball);
                    return (
                      <span
                        key={ball.seq}
                        className={`${styles.ballCircle} ${fmt.toneClass}`}
                        title={`Ov ${formatBallOver(ball.over, ball.ballInOver)} · ${ball.bowler.name} to ${ball.striker.name}`}
                      >
                        {fmt.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className={styles.rightCell} title={`${ov.overRuns} runs in over ${ov.overNumber}`}>
                <span className={styles.overRuns}>{ov.overRuns}</span>
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
