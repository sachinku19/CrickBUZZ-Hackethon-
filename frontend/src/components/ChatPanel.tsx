import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { sendChat } from '../api/client.ts';
import type { ChatMessageItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './Panel.module.css';

interface ChatPanelProps {
  matchId: string;
  token: string | null;
  messages: ChatMessageItem[];
  onRequireAuth: () => void;
}

export function ChatPanel({ matchId, token, messages, onRequireAuth }: ChatPanelProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setBusy(true);
    setError(null);
    try {
      await sendChat(matchId, trimmed, token);
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Message rejected');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.card} aria-label="Realtime fan chat">
      <div className={styles.cardHeader}>
        <h3 className={styles.cardTitle}>
          <MessageSquare size={17} color="var(--tertiary)" aria-hidden="true" />
          Live Fan Chat
        </h3>
        <span className={styles.muted} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <ShieldCheck size={13} aria-hidden="true" />
          AI MODERATED
        </span>
      </div>
      <p className={styles.sub}>Limit: 5 messages / 10 seconds. Abuse is automatically blocked (HTTP 422).</p>

      <div className={styles.chatScroll} role="log" aria-live="polite">
        {messages.length === 0 ? (
          <p className={styles.empty}>No messages yet. Cheer your team on!</p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className={styles.chatBubble}>
              <div className={styles.chatUser}>
                <Avatar name={msg.user.name} imageUrl={msg.user.avatarUrl} size={18} tone="tertiary" />
                <span>{msg.user.name}</span>
              </div>
              <div>{msg.text}</div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <form className={styles.row} onSubmit={(e) => void handleSubmit(e)}>
        <label htmlFor="chat-input" className="sr-only">
          Chat message
        </label>
        <input
          id="chat-input"
          className={styles.input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={token ? 'Write a message…' : 'Sign in to join live chat…'}
          maxLength={500}
        />
        <button type="submit" className={styles.primaryBtn} disabled={busy}>
          <Send size={14} aria-hidden="true" />
          {token ? (busy ? 'Sending…' : 'Send') : 'Sign in'}
        </button>
      </form>

      {error && (
        <div className={styles.noticeError} role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}
