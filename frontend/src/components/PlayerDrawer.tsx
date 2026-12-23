import { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import { useMatchBalls } from '../hooks/useMatchBalls.ts';
import type { BallEvent, BatterStat, BowlerStat, MatchDetailsResponse } from '../types/match.ts';
import { formatBallOver } from '../utils/formatOver.ts';
import { Avatar } from './Avatar.tsx';
import styles from './PlayerDrawer.module.css';

interface PlayerDrawerProps {
  playerId: number;
  details: MatchDetailsResponse;
  recentBalls: BallEvent[];
  onClose: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  batter: 'Batter',
  bowler: 'Bowler',
  all_rounder: 'All-Rounder',
  wicket_keeper: 'Wicket-Keeper',
};

export function PlayerDrawer({
  playerId,
  details,
  recentBalls,
  onClose,
}: PlayerDrawerProps) {
  const { match, scoreboard } = details;
  const { balls } = useMatchBalls(match.id, match.lastSeq, recentBalls);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const found = useMemo(() => {
    const pA = match.teamA.players.find((p) => p.id === playerId);
    if (pA) return { player: pA, team: match.teamA };
    const pB = match.teamB.players.find((p) => p.id === playerId);
    if (pB) return { player: pB, team: match.teamB };
    return null;
  }, [match.teamA, match.teamB, playerId]);

  const batStat: BatterStat | null = useMemo(() => {
    return (
      [...scoreboard.innings1.batterStats, ...scoreboard.innings2.batterStats].find(
        (b) => b.playerId === playerId
      ) ?? null
    );
  }, [playerId, scoreboard.innings1.batterStats, scoreboard.innings2.batterStats]);

  const bowlStat: BowlerStat | null = useMemo(() => {
    return (
      [...scoreboard.innings1.bowlerStats, ...scoreboard.innings2.bowlerStats].find(
        (b) => b.playerId === playerId
      ) ?? null
    );
  }, [playerId, scoreboard.innings1.bowlerStats, scoreboard.innings2.bowlerStats]);

  const battingSplit = useMemo(() => {
    let dots = 0;
    let onesTwosThrees = 0;
    let fours = 0;
    let sixes = 0;
    for (const b of balls) {
      if (b.striker.id !== playerId || b.extraType === 'wide') continue;
      if (b.runsOffBat === 6) sixes += 1;
      else if (b.runsOffBat === 4) fours += 1;
      else if (b.runsOffBat === 0) dots += 1;
      else onesTwosThrees += 1;
    }
    const total = dots + onesTwosThrees + fours + sixes;
    return { dots, onesTwosThrees, fours, sixes, total };
  }, [balls, playerId]);

  const bowlingWickets = useMemo(
    () =>
      balls
        .filter((b) => b.bowler.id === playerId && b.isWicket)
        .map((b) => ({
          seq: b.seq,
          batterName: b.striker.name,
          overLabel: formatBallOver(b.over, b.ballInOver),
          wicketType: b.wicketType ?? 'out',
        })),
    [balls, playerId]
  );

  const bowlDots = useMemo(
    () =>
      balls.filter(
        (b) => b.bowler.id === playerId && b.isLegal && b.totalRuns === 0
      ).length,
    [balls, playerId]
  );

  if (!found) return null;
  const { player, team } = found;
  const dotPct =
    battingSplit.total > 0
      ? Math.round((battingSplit.dots / battingSplit.total) * 100)
      : 0;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label={`${player.name} match profile`}
      onClick={onClose}
    >
      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <div className={styles.identity}>
            <Avatar
              name={player.name}
              imageUrl={player.imageUrl}
              size={52}
              tone={team.id === match.teamA.id ? 'tertiary' : 'primary'}
            />
            <div className={styles.nameBlock}>
              <h3 className={styles.playerName}>{player.name}</h3>
              <div className={styles.metaRow}>
                <Avatar name={team.code} imageUrl={team.logoUrl} size={16} tone="secondary" />
                <span>{team.name}</span>
                {player.jerseyNumber !== null && <span>#{player.jerseyNumber}</span>}
                <span className={styles.roleBadge}>
                  {ROLE_LABELS[player.role] ?? player.role}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close player profile"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.body}>
          <section className={styles.section}>
            <h4 className={styles.sectionTitle}>
              <span>Batting Performance</span>
              {batStat && (
                <span>{batStat.isOut ? 'Out' : 'Not Out *'}</span>
              )}
            </h4>
            {batStat ? (
              <>
                <div className={styles.kpiGrid}>
                  <div className={styles.kpiBox}>
                    <span className={styles.kpiVal}>
                      {batStat.runs}
                      {batStat.isOut ? '' : '*'}
                    </span>
                    <span className={styles.kpiLabel}>Runs</span>
                  </div>
                  <div className={styles.kpiBox}>
                    <span className={styles.kpiVal}>{batStat.balls}</span>
                    <span className={styles.kpiLabel}>Balls</span>
                  </div>
                  <div className={styles.kpiBox}>
                    <span className={styles.kpiVal}>{batStat.strikeRate.toFixed(1)}</span>
                    <span className={styles.kpiLabel}>SR</span>
                  </div>
                  <div className={styles.kpiBox}>
                    <span className={styles.kpiVal}>
                      {batStat.fours}/{batStat.sixes}
                    </span>
                    <span className={styles.kpiLabel}>4s / 6s</span>
                  </div>
                </div>

                {battingSplit.total > 0 && (
                  <div className={styles.breakdownWrap}>
                    <div className={styles.breakdownBar} aria-label="Ball-by-ball scoring distribution">
                      <div
                        className={styles.segDot}
                        style={{ width: `${(battingSplit.dots / battingSplit.total) * 100}%` }}
                      />
                      <div
                        className={styles.segRun}
                        style={{ width: `${(battingSplit.onesTwosThrees / battingSplit.total) * 100}%` }}
                      />
                      <div
                        className={styles.segFour}
                        style={{ width: `${(battingSplit.fours / battingSplit.total) * 100}%` }}
                      />
                      <div
                        className={styles.segSix}
                        style={{ width: `${(battingSplit.sixes / battingSplit.total) * 100}%` }}
                      />
                    </div>
                    <div className={styles.breakdownLegend}>
                      <span className={styles.legendChip}>
                        <span className={`${styles.swatch} ${styles.segDot}`} />
                        Dots {battingSplit.dots} ({dotPct}%)
                      </span>
                      <span className={styles.legendChip}>
                        <span className={`${styles.swatch} ${styles.segRun}`} />
                        1–3s {battingSplit.onesTwosThrees}
                      </span>
                      <span className={styles.legendChip}>
                        <span className={`${styles.swatch} ${styles.segFour}`} />
                        4s {battingSplit.fours}
                      </span>
                      <span className={styles.legendChip}>
                        <span className={`${styles.swatch} ${styles.segSix}`} />
                        6s {battingSplit.sixes}
                      </span>
                    </div>
                  </div>
                )}

                {batStat.isOut && batStat.dismissalText && (
                  <p className={styles.dismissalText}>{batStat.dismissalText}</p>
                )}
              </>
            ) : (
              <p className={styles.empty}>Has not batted in this match yet.</p>
            )}
          </section>

          <section className={styles.section}>
            <h4 className={styles.sectionTitle}>
              <span>Bowling Performance</span>
              {bowlDots > 0 && <span>{bowlDots} dot balls</span>}
            </h4>
            {bowlStat ? (
              <>
                <div className={styles.kpiGrid}>
                  <div className={styles.kpiBox}>
                    <span className={styles.kpiVal}>{bowlStat.overs}</span>
                    <span className={styles.kpiLabel}>Overs</span>
                  </div>
                  <div className={styles.kpiBox}>
                    <span className={styles.kpiVal}>{bowlStat.runsConceded}</span>
                    <span className={styles.kpiLabel}>Runs</span>
                  </div>
                  <div className={styles.kpiBox}>
                    <span className={styles.kpiVal}>{bowlStat.wickets}</span>
                    <span className={styles.kpiLabel}>Wkts</span>
                  </div>
                  <div className={styles.kpiBox}>
                    <span className={styles.kpiVal}>{bowlStat.economy.toFixed(2)}</span>
                    <span className={styles.kpiLabel}>Econ</span>
                  </div>
                </div>

                {bowlingWickets.length > 0 && (
                  <ul className={styles.wicketList} aria-label="Wickets taken">
                    {bowlingWickets.map((w) => (
                      <li key={w.seq} className={styles.wicketItem}>
                        <span>{w.batterName}</span>
                        <span className={styles.wicketMeta}>
                          {w.wicketType.replace('_', ' ')} · {w.overLabel}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className={styles.empty}>Has not bowled in this match yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
