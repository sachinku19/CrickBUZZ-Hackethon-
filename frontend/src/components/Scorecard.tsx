import { useState } from 'react';
import { Award, Shield } from 'lucide-react';
import type { BallEvent, MatchDetailsResponse } from '../types/match.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { Avatar } from './Avatar.tsx';
import styles from './Scorecard.module.css';

interface ScorecardProps {
  details: MatchDetailsResponse;
  recentBalls: BallEvent[];
}

export function Scorecard({ details, recentBalls }: ScorecardProps) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(
    details.match.currentInnings === 2 ? 2 : 1
  );

  const inn = selectedInnings === 2 ? details.scoreboard.innings2 : details.scoreboard.innings1;
  const isActiveInnings = details.match.currentInnings === selectedInnings;
  const latestBall = isActiveInnings ? recentBalls[0] : undefined;
  const activeBowlerId = latestBall?.bowler.id ?? null;
  const activeStrikerId = latestBall?.striker.id ?? null;

  return (
    <div className={styles.wrapper}>
      <div className={styles.toggleRow} role="tablist" aria-label="Innings selector">
        <button
          type="button"
          role="tab"
          aria-selected={selectedInnings === 1}
          className={`${styles.tabBtn} ${selectedInnings === 1 ? styles.tabActive : ''}`}
          onClick={() => setSelectedInnings(1)}
        >
          Innings 1 · {details.scoreboard.innings1.runs}/{details.scoreboard.innings1.wickets}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={selectedInnings === 2}
          className={`${styles.tabBtn} ${selectedInnings === 2 ? styles.tabActive : ''}`}
          onClick={() => setSelectedInnings(2)}
        >
          Innings 2 · {details.scoreboard.innings2.runs}/{details.scoreboard.innings2.wickets}
        </button>
      </div>

      <section className={styles.card} aria-label="Batting scorecard">
        <div className={styles.cardHeader}>
          <div className={styles.headerLeft}>
            <Award size={15} color="var(--primary)" aria-hidden="true" />
            <h3>Batting</h3>
          </div>
          {isActiveInnings && (
            <span className={styles.liveUpdateTag}>
              <span className={styles.activeDot} aria-hidden="true" />
              {inn.overs} ov · Live
            </span>
          )}
        </div>
        {inn.batterStats.length === 0 ? (
          <p className={styles.empty}>No batting stats recorded in innings {selectedInnings} yet.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Batter</th>
                <th className={styles.num}>R</th>
                <th className={styles.num}>B</th>
                <th className={styles.num}>4s</th>
                <th className={styles.num}>6s</th>
                <th className={styles.num}>SR</th>
              </tr>
            </thead>
            <tbody>
              {inn.batterStats.map((b) => {
                const onStrike = isActiveInnings && !b.isOut && b.playerId === activeStrikerId;
                return (
                <tr key={b.playerId} className={onStrike ? styles.activeRow : undefined}>
                  <td>
                    <div className={styles.playerCell}>
                      <Avatar name={b.name} imageUrl={b.imageUrl} size={22} tone="tertiary" />
                      <div className={styles.playerNameStack}>
                        <span>
                          {b.name}
                          {!b.isOut && (
                            <span className={onStrike ? styles.activeTag : styles.notOutTag}>
                              {onStrike ? 'on strike*' : 'not out'}
                            </span>
                          )}
                        </span>
                        {b.isOut && (
                          <span className={styles.dismissalText}>
                            {b.dismissalText ?? 'out'}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className={`${styles.num} ${styles.runsBold}`}>
                    <AnimatedNumber value={b.runs} resetKey={`${details.match.id}-${selectedInnings}-${b.playerId}`} />
                  </td>
                  <td className={styles.num}>
                    <AnimatedNumber value={b.balls} resetKey={`${details.match.id}-${selectedInnings}-${b.playerId}`} />
                  </td>
                  <td className={styles.num}>
                    <AnimatedNumber value={b.fours} resetKey={`${details.match.id}-${selectedInnings}-${b.playerId}`} />
                  </td>
                  <td className={styles.num}>
                    <AnimatedNumber value={b.sixes} resetKey={`${details.match.id}-${selectedInnings}-${b.playerId}`} />
                  </td>
                  <td className={styles.num}>
                    <AnimatedNumber value={b.strikeRate} decimals={1} resetKey={`${details.match.id}-${selectedInnings}-${b.playerId}`} />
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className={styles.card} aria-label="Bowling scorecard">
        <div className={styles.cardHeader}>
          <div className={styles.headerLeft}>
            <Shield size={15} color="var(--secondary)" aria-hidden="true" />
            <h3>Bowling</h3>
          </div>
          {isActiveInnings && (
            <span className={styles.liveUpdateTag}>
              <span className={styles.activeDot} aria-hidden="true" />
              Ball-by-Ball · {inn.overs} ov
            </span>
          )}
        </div>
        {inn.bowlerStats.length === 0 ? (
          <p className={styles.empty}>No bowling figures recorded in innings {selectedInnings} yet.</p>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Bowler</th>
                <th className={styles.num}>O</th>
                <th className={styles.num}>R</th>
                <th className={styles.num}>W</th>
                <th className={styles.num}>Econ</th>
              </tr>
            </thead>
            <tbody>
              {inn.bowlerStats.map((b) => {
                const isBowling = isActiveInnings && b.playerId === activeBowlerId;
                return (
                <tr key={b.playerId} className={isBowling ? styles.activeRow : undefined}>
                  <td>
                    <div className={styles.playerCell}>
                      <Avatar name={b.name} imageUrl={b.imageUrl} size={22} tone="primary" />
                      <span>
                        {b.name}
                        {isBowling && <span className={styles.activeTag}>bowling</span>}
                      </span>
                    </div>
                  </td>
                  <td className={styles.num}>{b.overs}</td>
                  <td className={styles.num}>
                    <AnimatedNumber value={b.runsConceded} resetKey={`${details.match.id}-${selectedInnings}-${b.playerId}`} />
                  </td>
                  <td className={`${styles.num} ${styles.runsBold}`}>
                    <AnimatedNumber value={b.wickets} resetKey={`${details.match.id}-${selectedInnings}-${b.playerId}`} />
                  </td>
                  <td className={styles.num}>
                    <AnimatedNumber value={b.economy} decimals={2} resetKey={`${details.match.id}-${selectedInnings}-${b.playerId}`} />
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
