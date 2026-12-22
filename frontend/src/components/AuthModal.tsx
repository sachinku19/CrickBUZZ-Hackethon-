import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, LogIn, UserPlus, X } from 'lucide-react';
import styles from './Panel.module.css';

interface AuthModalProps {
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<unknown>;
  onSignup: (name: string, email: string, password: string) => Promise<unknown>;
}

export function AuthModal({ onClose, onLogin, onSignup }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'signup') {
        await onSignup(name, email, password);
      } else {
        await onLogin(email, password);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <div className={styles.modal}>
        <div className={styles.modalHeader}>
          <h2 id="auth-title">{mode === 'login' ? 'Sign In' : 'Create Fan Account'}</h2>
          <button type="button" className={styles.secondaryBtn} onClick={onClose} aria-label="Close modal">
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          {mode === 'signup' && (
            <div className={styles.field}>
              <label htmlFor="auth-name">Name</label>
              <input
                id="auth-name"
                className={styles.input}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
              />
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              className={styles.input}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              className={styles.input}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
            />
          </div>

          <button type="submit" className={styles.primaryBtn} style={{ width: '100%' }} disabled={busy}>
            {mode === 'login' ? <LogIn size={15} aria-hidden="true" /> : <UserPlus size={15} aria-hidden="true" />}
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        {error && (
          <div className={styles.noticeError} role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <p className={styles.sub} style={{ marginTop: 14, textAlign: 'center', marginBottom: 0 }}>
          {mode === 'login' ? 'New fan? ' : 'Already have an account? '}
          <button
            type="button"
            className={styles.chip}
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login');
              setError(null);
            }}
          >
            {mode === 'login' ? 'Create account' : 'Sign in instead'}
          </button>
        </p>
      </div>
    </div>
  );
}
