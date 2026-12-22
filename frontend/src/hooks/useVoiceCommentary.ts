import { useCallback, useEffect, useRef, useState } from 'react';
import type { BallEvent } from '../types/match.ts';

function cleanSpokenText(text: string): string {
  return text.replace(/^\d+\.\d+\s*[—–-]\s*/, '').replace(/\*/g, '').trim();
}

export function useVoiceCommentary() {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  const [enabled, setEnabled] = useState(false);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    return () => {
      if (supported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [supported]);

  const speak = useCallback(
    (text: string, interrupt = false) => {
      if (!supported || !text.trim()) return;
      if (interrupt) {
        window.speechSynthesis.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.04;
      utterance.pitch = 1.0;
      utterance.volume = 0.95;
      window.speechSynthesis.speak(utterance);
    },
    [supported]
  );

  const toggle = useCallback(() => {
    if (!supported) return;
    setEnabled((prev) => {
      const next = !prev;
      if (next) {
        speak('Voice commentary enabled.', true);
      } else {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  }, [speak, supported]);

  const announceBall = useCallback(
    (ball: BallEvent) => {
      if (!enabledRef.current || !supported) return;
      const isBig = ball.isWicket || ball.runsOffBat >= 4;
      let text = '';

      if (ball.isWicket) {
        text = `Wicket! ${ball.striker.name} is out off ${ball.bowler.name}!`;
      } else if (ball.runsOffBat === 6) {
        text = `SIX! ${ball.striker.name} launches ${ball.bowler.name} for a maximum!`;
      } else if (ball.runsOffBat === 4) {
        text = `FOUR! ${ball.striker.name} finds the boundary off ${ball.bowler.name}!`;
      } else if (ball.commentary) {
        text = cleanSpokenText(ball.commentary);
      } else {
        text = `${ball.bowler.name} to ${ball.striker.name}, ${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'}.`;
      }

      speak(text, isBig);
    },
    [speak, supported]
  );

  return { enabled, supported, toggle, announceBall };
}
