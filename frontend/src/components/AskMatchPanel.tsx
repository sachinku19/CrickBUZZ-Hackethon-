import { useState, type FormEvent } from 'react';
import { AlertCircle, Mic, MicOff, Sparkles } from 'lucide-react';
import { askMatch } from '../api/client.ts';
import styles from './Panel.module.css';

interface AskMatchPanelProps {
  matchId: string;
}

const QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'Who has the most wickets?',
  'What is the current run rate?',
  'How many fours and sixes?',
  'Who won the toss?',
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function AskMatchPanel({ matchId }: AskMatchPanelProps) {
  const [question, setQuestion] = useState('Who is the top scorer?');
  const [answer, setAnswer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);

  async function ask(q: string) {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setBusy(true);
    setError(null);
    try {
      const res = await askMatch(matchId, trimmed);
      setAnswer(res.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to answer question');
    } finally {
      setBusy(false);
    }
  }

  function handleVoiceAsk() {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser (try Chrome or Edge).');
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setError(null);
    setListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        void ask(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError('Could not capture voice input. Please try typing your question.');
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognition.start();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(question);
  }

  return (
    <section className={styles.card} aria-label="Ask the match AI assistant">
      <div className={styles.cardHeader}>
        <h3 className={styles.cardTitle}>
          <Sparkles size={17} color="var(--tertiary)" aria-hidden="true" />
          Ask the Match
        </h3>
        <span className={styles.muted}>GROUNDED DATA</span>
      </div>
      <p className={styles.sub}>
        Answers strictly from stored MySQL match records. Refuses questions outside the live data.
      </p>

      <div className={styles.chips}>
        {QUICK_QUESTIONS.map((q) => (
          <button key={q} type="button" className={styles.chip} onClick={() => void ask(q)}>
            {q}
          </button>
        ))}
      </div>

      <form className={styles.row} onSubmit={handleSubmit}>
        <label htmlFor="ask-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-input"
          className={styles.input}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, top scorer, run rate…"
          maxLength={300}
        />
        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={handleVoiceAsk}
          disabled={listening || busy}
          aria-label="Ask by voice"
        >
          {listening ? <MicOff size={14} aria-hidden="true" /> : <Mic size={14} aria-hidden="true" />}
          {listening ? 'Listening…' : 'Voice'}
        </button>
        <button type="submit" className={styles.primaryBtn} disabled={busy}>
          <Sparkles size={14} aria-hidden="true" />
          {busy ? 'Checking…' : 'Ask'}
        </button>
      </form>

      {error && (
        <div className={styles.noticeError} role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {answer && (
        <div className={styles.answerBox} role="status" aria-live="polite">
          {answer}
        </div>
      )}
    </section>
  );
}
