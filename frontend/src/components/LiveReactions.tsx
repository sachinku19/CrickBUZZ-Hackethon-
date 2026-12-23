import { useState, type CSSProperties, type ReactNode } from 'react';
import styles from './LiveReactions.module.css';

export const REACTION_EMOJIS = ['🔥', '👏', '🎉', '😱', '6️⃣', '4️⃣', '💔'] as const;

type ReactionKey = (typeof REACTION_EMOJIS)[number];

interface ReactionMeta {
  key: ReactionKey;
  label: string;
  hint?: string;
  color: string;
  icon: ReactNode;
}

const REACTION_ITEMS: ReactionMeta[] = [
  {
    key: '🔥',
    label: 'Fire',
    color: '#f97316',
    icon: (
      <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" aria-hidden="true">
        <path
          d="M12.7 2.2c.4 2.4-1.2 4.1-2.5 5.6-1.6 1.8-3.2 3.7-3.2 6.4a5 5 0 0 0 10 0c0-1.9-.9-3.6-2-4.8-.2 1.2-.8 2.1-1.6 2.5.4-2.8-.2-6.5-.7-9.7Z"
          fill="url(#kbFlameOuter)"
        />
        <path
          d="M12 10.6c-1.1 1.1-2.2 2.4-2.2 4a2.2 2.2 0 0 0 4.4 0c0-1.6-1.1-2.9-2.2-4Z"
          fill="#fef08a"
        />
        <defs>
          <linearGradient id="kbFlameOuter" x1="12" y1="2" x2="12" y2="20" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fbbf24" />
            <stop offset="0.55" stopColor="#f97316" />
            <stop offset="1" stopColor="#dc2626" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
  {
    key: '👏',
    label: 'Applause',
    color: '#10b981',
    icon: (
      <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" aria-hidden="true">
        <path d="M5 10.5 2.5 8M19 10.5 21.5 8M12 3.5V6" stroke="#10b981" strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M8.5 19.5c-2.2-1.8-3.1-4.8-1.9-7.1l2.8-5.2a1.4 1.4 0 0 1 2.4 1.3l-1.1 2.2 3.2-3a1.4 1.4 0 0 1 1.9 2l-2.3 2.3 2.9-1.6a1.35 1.35 0 0 1 1.3 2.4l-4.1 2.4 1.9 1.1c-.9 2.4-3.7 4-6.9 3.2Z"
          fill="url(#kbClapGrad)"
        />
        <defs>
          <linearGradient id="kbClapGrad" x1="6" y1="6" x2="18" y2="20" gradientUnits="userSpaceOnUse">
            <stop stopColor="#34d399" />
            <stop offset="1" stopColor="#059669" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
  {
    key: '🎉',
    label: 'Celebrate',
    color: '#eab308',
    icon: (
      <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" aria-hidden="true">
        <path
          d="M12 2.5l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 8.8l6.1-.7L12 2.5Z"
          fill="url(#kbStarGrad)"
        />
        <defs>
          <linearGradient id="kbStarGrad" x1="4" y1="3" x2="20" y2="19" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fde047" />
            <stop offset="1" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
  {
    key: '😱',
    label: 'Electric',
    color: '#8b5cf6',
    icon: (
      <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" aria-hidden="true">
        <path
          d="M13.6 2 5 13h6l-1.2 9L19 10.6h-6.2L13.6 2Z"
          fill="url(#kbBoltGrad)"
        />
        <defs>
          <linearGradient id="kbBoltGrad" x1="6" y1="2" x2="18" y2="22" gradientUnits="userSpaceOnUse">
            <stop stopColor="#c084fc" />
            <stop offset="1" stopColor="#7c3aed" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
  {
    key: '6️⃣',
    label: 'Six',
    hint: 'SIX',
    color: '#f59e0b',
    icon: (
      <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10.5" fill="url(#kbSixGrad)" />
        <text
          x="12"
          y="12.6"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#ffffff"
          fontSize="12.5"
          fontWeight="900"
          fontFamily="'Plus Jakarta Sans', 'Inter', system-ui, sans-serif"
        >
          6
        </text>
        <defs>
          <linearGradient id="kbSixGrad" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fbbf24" />
            <stop offset="1" stopColor="#d97706" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
  {
    key: '4️⃣',
    label: 'Four',
    hint: 'FOUR',
    color: '#0284c7',
    icon: (
      <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10.5" fill="url(#kbFourGrad)" />
        <text
          x="12"
          y="12.6"
          textAnchor="middle"
          dominantBaseline="central"
          fill="#ffffff"
          fontSize="12.5"
          fontWeight="900"
          fontFamily="'Plus Jakarta Sans', 'Inter', system-ui, sans-serif"
        >
          4
        </text>
        <defs>
          <linearGradient id="kbFourGrad" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop stopColor="#38bdf8" />
            <stop offset="1" stopColor="#0369a1" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
  {
    key: '💔',
    label: 'Wicket',
    color: '#dc2626',
    icon: (
      <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" aria-hidden="true">
        <rect x="6.5" y="7" width="2.2" height="13.5" rx="1.1" fill="#dc2626" />
        <rect x="10.9" y="7" width="2.2" height="13.5" rx="1.1" fill="#ef4444" transform="rotate(-10 12 14)" />
        <rect x="15.3" y="7" width="2.2" height="13.5" rx="1.1" fill="#dc2626" />
        <path d="M5.5 5.2 10.2 3.2" stroke="#b91c1c" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M13.5 3.6 18.6 5.6" stroke="#b91c1c" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    ),
  },
];

const REACTION_MAP = new Map<string, ReactionMeta>(
  REACTION_ITEMS.map((item) => [item.key, item])
);

export interface FloatingReaction {
  id: string;
  emoji: string;
  leftPercent: number;
  driftPx: number;
}

interface LiveReactionsBarProps {
  disabled: boolean;
  onReact: (emoji: string) => void;
}

export function LiveReactionsBar({ disabled, onReact }: LiveReactionsBarProps) {
  const [pulsingKey, setPulsingKey] = useState<string | null>(null);

  function handleClick(key: string) {
    setPulsingKey(key);
    window.setTimeout(() => {
      setPulsingKey((curr) => (curr === key ? null : curr));
    }, 460);
    onReact(key);
  }

  return (
    <div className={styles.bar} role="group" aria-label="Send live match reaction">
      {REACTION_ITEMS.map((item) => (
        <button
          key={item.key}
          type="button"
          className={`${styles.emojiBtn} ${pulsingKey === item.key ? styles.pulse : ''}`}
          style={{ '--rx-color': item.color } as CSSProperties}
          onClick={() => handleClick(item.key)}
          disabled={disabled}
          aria-label={`React: ${item.label}`}
          title={`Send live ${item.label} reaction`}
        >
          <span className={styles.iconWrap}>{item.icon}</span>
          {item.hint && <span className={styles.btnHint}>{item.hint}</span>}
        </button>
      ))}
    </div>
  );
}

interface FloatingReactionsLayerProps {
  reactions: FloatingReaction[];
}

export function FloatingReactionsLayer({ reactions }: FloatingReactionsLayerProps) {
  if (reactions.length === 0) return null;
  return (
    <div className={styles.overlay} aria-hidden="true">
      {reactions.map((item) => {
        const meta = REACTION_MAP.get(item.emoji) ?? REACTION_ITEMS[0]!;
        // Keep strictly inside the right-edge margin lane (8%..56% of the 84px lane)
        const laneLeft = 8 + (item.leftPercent % 48);
        const style = {
          left: `${laneLeft}%`,
          '--drift-x': `${Math.max(-14, Math.min(14, item.driftPx * 0.4))}px`,
          '--rx-color': meta.color,
        } as CSSProperties;
        return (
          <span key={item.id} className={styles.floater} style={style}>
            <span className={styles.floaterSpark} />
            <span className={styles.floaterIcon}>{meta.icon}</span>
          </span>
        );
      })}
    </div>
  );
}
