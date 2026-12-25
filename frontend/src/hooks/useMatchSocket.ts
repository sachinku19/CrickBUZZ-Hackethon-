import { useCallback, useEffect, useRef, useState } from 'react';
import { getWebSocketUrl } from '../api/client.ts';
import type { WsFrame } from '../types/match.ts';

export type SocketStatus = 'connecting' | 'open' | 'reconnecting' | 'error';

export function useMatchSocket(
  matchId: string,
  onFrame: (frame: WsFrame) => void,
  initialSince = 0,
  enabled = true
) {
  const [status, setStatus] = useState<SocketStatus>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(initialSince);
  const lastSeqRef = useRef<number>(initialSince);
  const onFrameRef = useRef(onFrame);
  const socketRef = useRef<WebSocket | null>(null);
  const attemptRef = useRef<number>(0);

  onFrameRef.current = onFrame;

  const setBaselineSeq = useCallback((seq: number) => {
    if (seq > lastSeqRef.current) {
      lastSeqRef.current = seq;
      setLastSeq(seq);
    }
  }, []);

  const simulateReconnect = useCallback(() => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.close(4001, 'manual reconnect test');
    }
  }, []);

  const sendReaction = useCallback((emoji: string) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && matchId !== 'all') {
      ws.send(JSON.stringify({ type: 'reaction', emoji }));
    }
  }, [matchId]);

  useEffect(() => {
    lastSeqRef.current = initialSince;
    setLastSeq(initialSince);
  }, [matchId, initialSince]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let closed = false;
    let connectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (closed) return;
      setStatus(attemptRef.current > 0 ? 'reconnecting' : 'connecting');
      const ws = new WebSocket(getWebSocketUrl(matchId, lastSeqRef.current));
      socketRef.current = ws;

      ws.onopen = () => {
        if (closed) return;
        attemptRef.current = 0;
        setStatus('open');
      };

      ws.onmessage = (event) => {
        try {
          const frame = JSON.parse(String(event.data)) as WsFrame;
          if (closed) return;

          if (frame.type === 'ball') {
            if (matchId !== 'all') {
              if (frame.seq <= lastSeqRef.current) {
                return; // Deduplicate overlaps cleanly within a single match room.
              }
              lastSeqRef.current = frame.seq;
              setLastSeq(frame.seq);
            }
          }

          onFrameRef.current(frame);
        } catch {
          // Ignore non-JSON frames
        }
      };

      ws.onclose = () => {
        if (closed) return;
        setStatus('reconnecting');
        const baseDelay = Math.min(4000, 750 * 2 ** attemptRef.current);
        const jitter = Math.floor(Math.random() * 250);
        attemptRef.current += 1;
        retryTimer = setTimeout(connect, baseDelay + jitter);
      };

      ws.onerror = () => {
        if (!closed) setStatus('reconnecting');
      };
    }

    const triggerImmediateReconnect = () => {
      if (closed) return;
      if (document.visibilityState === 'hidden') return;
      const ws = socketRef.current;
      if (!ws || (ws.readyState !== WebSocket.OPEN && ws.readyState !== WebSocket.CONNECTING)) {
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        attemptRef.current = 0;
        connect();
      }
    };

    window.addEventListener('online', triggerImmediateReconnect);
    document.addEventListener('visibilitychange', triggerImmediateReconnect);

    connectTimer = setTimeout(connect, 0);

    return () => {
      closed = true;
      window.removeEventListener('online', triggerImmediateReconnect);
      document.removeEventListener('visibilitychange', triggerImmediateReconnect);
      if (connectTimer) clearTimeout(connectTimer);
      if (retryTimer) clearTimeout(retryTimer);
      const ws = socketRef.current;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close(1000, 'component unmounted');
      }
      socketRef.current = null;
    };
  }, [enabled, matchId, initialSince]);

  return { status, lastSeq, setBaselineSeq, simulateReconnect, sendReaction };
}
