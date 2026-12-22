import { useId } from 'react';
import styles from './CricketLoader.module.css';

interface CricketLoaderProps {
  label?: string;
  compact?: boolean;
}

export function CricketLoader({
  label = 'Loading…',
  compact = false,
}: CricketLoaderProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `kbBallGrad-${uid}`;
  const clipId = `kbBallClip-${uid}`;

  return (
    <div
      className={`${styles.wrap} ${compact ? styles.compact : ''}`}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className={styles.stage} aria-hidden="true">
        <div className={styles.ballBounce}>
          <svg
            viewBox="0 0 40 40"
            className={styles.ballSpin}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient id={gradId} cx="32%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#ef4444" />
                <stop offset="55%" stopColor="#b91c1c" />
                <stop offset="100%" stopColor="#6b0f0f" />
              </radialGradient>
              <clipPath id={clipId}>
                <circle cx="20" cy="20" r="18" />
              </clipPath>
            </defs>

            <circle cx="20" cy="20" r="18" fill={`url(#${gradId})`} />

            {/* Gloss highlight */}
            <ellipse
              cx="14"
              cy="12"
              rx="6"
              ry="3.6"
              transform="rotate(-28 14 12)"
              fill="rgba(255,255,255,0.22)"
            />

            {/* Leather seam + double white stitches */}
            <g clipPath={`url(#${clipId})`}>
              <path
                d="M -2 25 Q 20 15 42 15"
                stroke="#4a0909"
                strokeWidth="3.2"
                strokeLinecap="round"
                opacity="0.55"
              />
              <path
                d="M -2 23.2 Q 20 13.2 42 13.2"
                stroke="#f8fafc"
                strokeWidth="1.45"
                strokeDasharray="2.8 2.4"
                strokeLinecap="round"
              />
              <path
                d="M -2 26.8 Q 20 16.8 42 16.8"
                stroke="#f8fafc"
                strokeWidth="1.45"
                strokeDasharray="2.8 2.4"
                strokeLinecap="round"
              />
            </g>

            <circle
              cx="20"
              cy="20"
              r="18"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="0.8"
            />
          </svg>
        </div>
        <span className={styles.shadow} />
      </div>
      {label && <p className={styles.label}>{label}</p>}
    </div>
  );
}
