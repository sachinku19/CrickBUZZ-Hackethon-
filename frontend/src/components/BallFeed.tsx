import { Activity, Sparkles } from 'lucide-react';
import type { BallEvent } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './BallFeed.module.css';

interface BallFeedProps {
  balls: BallEvent[];
}

function getBadgeInfo(ball: BallEvent): { label: string; className: string } {
  if (ball.isWicket) return { label: 'W', className: `${styles.badge} ${styles.wicket}` };
  if (ball.runsOffBat === 6) return { label: '6', className: `${styles.badge} ${styles.six}` };
  if (ball.runsOffBat === 4) return { label: '4', className: `${styles.badge} ${styles.four}` };
  if (ball.extraType === 'wide') return { label: `${ball.totalRuns}wd`, className: `${styles.badge} ${styles.extra}` };
  if (ball.extraType === 'no_ball') return { label: `${ball.totalRuns}nb`, className: `${styles.badge} ${styles.extra}` };
  if (ball.extraType === 'leg_bye') return { label: `${ball.extraRuns}lb`, className: `${styles.badge} ${styles.extra}` };
  if (ball.extraType === 'bye') return { label: `${ball.extraRuns}b`, className: `${styles.badge} ${styles.extra}` };
  return { label: String(ball.runsOffBat), className: styles.badge };
}

export function BallFeed({ balls }: BallFeedProps) {
  return (
    <section className={styles.card} aria-label="Ball-by-ball commentary">
      <div className={styles.header}>
        <h3 className={styles.title}>
          <Activity size={17} color="var(--primary)" aria-hidden="true" />
          Ball-by-Ball Commentary
        </h3>
        <span className={styles.count}>{balls.length} BALLS</span>
      </div>

      {balls.length === 0 ? (
        <div className={styles.empty}>
          No deliveries yet. The live demo simulator emits a new ball every 2.5 seconds.
        </div>
      ) : (
        <ol className={styles.list}>
          {balls.map((ball) => {
            const badge = getBadgeInfo(ball);
            const rowAccent = ball.isWicket
              ? styles.itemWicket
              : ball.runsOffBat === 6
                ? styles.itemSix
                : ball.runsOffBat === 4
                  ? styles.itemFour
                  : '';
            return (
              <li key={ball.seq} className={`${styles.item} ${rowAccent}`}>
                <div className={styles.left}>
                  <span className={badge.className}>{badge.label}</span>
                  <span className={styles.overText}>
                    {ball.over}.{ball.ballInOver}
                  </span>
                </div>
                <div>
                  <div className={styles.metaRow}>
                    <Avatar name={ball.bowler.name} imageUrl={ball.bowler.imageUrl} size={24} tone="primary" />
                    <span>{ball.bowler.name}</span>
                    <span className={styles.vsWord}>to</span>
                    <Avatar name={ball.striker.name} imageUrl={ball.striker.imageUrl} size={24} tone="tertiary" />
                    <span>{ball.striker.name}</span>
                  </div>
                  <p
                    key={ball.commentary ? 'ready' : 'pending'}
                    className={`${styles.commentary} ${ball.commentary ? styles.commentaryFade : styles.pending}`}
                  >
                    {ball.commentary ? (
                      ball.commentary
                    ) : (
                      <>
                        <Sparkles size={13} aria-hidden="true" /> Generating AI commentary…
                      </>
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
