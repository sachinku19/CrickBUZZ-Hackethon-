import type { CSSProperties } from 'react';
import styles from './LiveReactions.module.css';

export const REACTION_EMOJIS = ['🔥', '👏', '🎉', '😱', '6️⃣', '4️⃣', '💔'] as const;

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
  return (
    <div className={styles.bar} role="group" aria-label="Send live match reaction">
      {REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          className={styles.emojiBtn}
          onClick={() => onReact(emoji)}
          disabled={disabled}
          aria-label={`React with ${emoji}`}
          title={`Send live ${emoji} reaction`}
        >
          {emoji}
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
        const style = {
          left: `${item.leftPercent}%`,
          '--drift-x': `${item.driftPx}px`,
        } as CSSProperties;
        return (
          <span key={item.id} className={styles.floater} style={style}>
            {item.emoji}
          </span>
        );
      })}
    </div>
  );
}
