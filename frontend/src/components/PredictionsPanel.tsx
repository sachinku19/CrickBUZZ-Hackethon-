import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Lock, Target, Trophy } from 'lucide-react';
import { submitPrediction } from '../api/client.ts';
import type { LeaderboardEntry, PredictionBucket, PredictionItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './Panel.module.css';

interface PredictionsPanelProps {
  matchId: string;
  currentInnings: number;
  suggestedOver: number;
  maxOvers: number;
  token: string | null;
  myPredictions: PredictionItem[];
  leaderboard: LeaderboardEntry[];
  onRequireAuth: () => void;
  onSubmitted: () => void;
}

const BUCKETS: Array<{ value: PredictionBucket; label: string }> = [
  { value: '0-5', label: '0–5' },
  { value: '6-10', label: '6–10' },
  { value: '11+', label: '11+' },
];

export function PredictionsPanel({
  matchId,
  currentInnings,
  suggestedOver,
  maxOvers,
  token,
  myPredictions,
  leaderboard,
  onRequireAuth,
  onSubmitted,
}: PredictionsPanelProps) {
  const [over, setOver] = useState<number>(Math.min(maxOvers, suggestedOver));
  const [bucket, setBucket] = useState<PredictionBucket>('6-10');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await submitPrediction(matchId, { innings: currentInnings, over, bucket }, token);
      setFeedback({
        kind: 'ok',
        text: `Locked "${bucket}" runs for Innings ${currentInnings}, Over ${over}.`,
      });
      onSubmitted();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Prediction rejected' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-label="Next over prediction">
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>
            <Target size={17} color="var(--primary)" aria-hidden="true" />
            Predict Over Runs
          </h3>
          <span className={styles.muted}>+10 EXACT / +3 CLOSE</span>
        </div>
        <p className={styles.sub}>
          One prediction per over. Locks automatically once the first delivery is bowled.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div className={styles.row}>
            <label htmlFor="pred-over" className={styles.muted}>
              INN {currentInnings} · OVER
            </label>
            <input
              id="pred-over"
              type="number"
              className={styles.input}
              style={{ maxWidth: 92 }}
              min={1}
              max={maxOvers}
              value={over}
              onChange={(e) => setOver(Number(e.target.value))}
            />
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setOver(Math.min(maxOvers, suggestedOver))}
            >
              Next Over ({Math.min(maxOvers, suggestedOver)})
            </button>
          </div>

          <div className={styles.bucketGroup} role="radiogroup" aria-label="Runs bucket">
            {BUCKETS.map((b) => (
              <button
                key={b.value}
                type="button"
                role="radio"
                aria-checked={bucket === b.value}
                className={`${styles.bucketBtn} ${bucket === b.value ? styles.bucketSelected : ''}`}
                onClick={() => setBucket(b.value)}
              >
                {b.label}
              </button>
            ))}
          </div>

          <button type="submit" className={styles.primaryBtn} disabled={busy}>
            <Lock size={14} aria-hidden="true" />
            {token ? (busy ? 'Locking…' : 'Lock Prediction') : 'Sign in to Predict'}
          </button>
        </form>

        {feedback && (
          <div className={feedback.kind === 'ok' ? styles.noticeOk : styles.noticeError} role="status">
            {feedback.kind === 'ok' ? (
              <CheckCircle2 size={15} aria-hidden="true" />
            ) : (
              <AlertCircle size={15} aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </section>

      {token && (
        <section className={styles.card} aria-label="Your predictions">
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>My Predictions</h3>
            <span className={styles.muted}>{myPredictions.length} TOTAL</span>
          </div>
          {myPredictions.length === 0 ? (
            <p className={styles.empty}>No predictions submitted for this match yet.</p>
          ) : (
            <ul className={styles.list}>
              {myPredictions.map((p) => (
                <li key={p.id} className={styles.listItem}>
                  <span>
                    Inn {p.innings} · Over {p.over} — <strong>{p.bucket}</strong>
                  </span>
                  <span className={p.scoredAt ? styles.pointsBadge : styles.muted}>
                    {p.scoredAt ? `+${p.pointsAwarded ?? 0} pts (${p.actualRuns} runs)` : 'PENDING'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={styles.card} aria-label="Live leaderboard">
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>
            <Trophy size={17} color="var(--secondary)" aria-hidden="true" />
            Fan Leaderboard
          </h3>
          <span className={styles.muted}>{leaderboard.length} FANS</span>
        </div>
        {leaderboard.length === 0 ? (
          <p className={styles.empty}>No fans ranked yet. Lock in the first prediction!</p>
        ) : (
          <ol className={styles.list}>
            {leaderboard.map((entry) => (
              <li key={entry.userId} className={styles.listItem}>
                <div className={styles.row}>
                  <span className={`${styles.rankPill} ${entry.rank === 1 ? styles.rankFirst : ''}`}>
                    #{entry.rank}
                  </span>
                  <Avatar name={entry.name} imageUrl={entry.avatarUrl} size={28} tone="primary" />
                  <div>
                    <div style={{ fontWeight: 700 }}>{entry.name}</div>
                    <div className={styles.muted}>
                      {entry.exactHits} EXACT · {entry.closeHits} CLOSE
                    </div>
                  </div>
                </div>
                <span className={styles.pointsBadge}>{entry.points} pts</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
