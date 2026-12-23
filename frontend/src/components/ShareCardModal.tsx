import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import type { MatchDetailsResponse } from '../types/match.ts';
import styles from './ShareCardModal.module.css';

interface ShareCardModalProps {
  details: MatchDetailsResponse;
  onClose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function ShareCardModal({ details, onClose }: ShareCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  const { match, scoreboard } = details;
  const inn1Team =
    match.currentInnings === 2
      ? (scoreboard.bowlingTeam ?? match.teamA)
      : (scoreboard.battingTeam ?? match.teamA);
  const inn2Team =
    match.currentInnings === 2
      ? (scoreboard.battingTeam ?? match.teamB)
      : (scoreboard.bowlingTeam ?? match.teamB);

  const activeInn =
    match.currentInnings === 2 ? scoreboard.innings2 : scoreboard.innings1;
  const topBatter = activeInn.batterStats.length
    ? [...activeInn.batterStats].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
    : null;
  const topBowler = activeInn.bowlerStats.length
    ? [...activeInn.bowlerStats].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0]
    : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1200;
    const H = 630;
    canvas.width = W;
    canvas.height = H;

    // Broadcast stadium dark gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0b141a');
    bg.addColorStop(0.55, '#0f2320');
    bg.addColorStop(1, '#0d192b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle radial glow
    const glow = ctx.createRadialGradient(980, 120, 40, 980, 120, 480);
    glow.addColorStop(0, 'rgba(0, 153, 99, 0.25)');
    glow.addColorStop(1, 'rgba(0, 153, 99, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Accent bar
    ctx.fillStyle = '#00a86b';
    ctx.fillRect(0, 0, W, 10);

    // Brand header
    ctx.fillStyle = '#ffffff';
    ctx.font = "800 38px 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif";
    ctx.fillText('KrikBuzz', 64, 82);
    ctx.fillStyle = '#6ee7b7';
    ctx.font = "600 18px 'Inter', system-ui, sans-serif";
    ctx.fillText('LIVE MATCH CENTRE', 64, 112);

    // Status pill
    const statusLabel =
      match.status === 'live'
        ? '● LIVE'
        : match.status === 'completed'
          ? 'COMPLETED'
          : match.status.toUpperCase();
    const isLive = match.status === 'live' || match.status === 'innings_break';
    drawRoundedRect(ctx, W - 230, 52, 166, 44, 22);
    ctx.fillStyle = isLive ? '#dc2626' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(statusLabel, W - 147, 81);
    ctx.textAlign = 'left';

    // Match title
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.fillText(match.title, 64, 178);

    // Main score card box
    drawRoundedRect(ctx, 64, 210, W - 128, 224, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Team 1 row
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 42px Inter, system-ui, sans-serif';
    ctx.fillText(inn1Team.name, 108, 290);
    ctx.textAlign = 'right';
    ctx.font = '800 48px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${scoreboard.innings1.runs}/${scoreboard.innings1.wickets}`, W - 260, 292);
    ctx.font = '600 24px monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`(${scoreboard.innings1.overs} ov)`, W - 108, 288);
    ctx.textAlign = 'left';

    // Divider
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.moveTo(108, 322);
    ctx.lineTo(W - 108, 322);
    ctx.stroke();

    // Team 2 row
    const inn2Started =
      match.currentInnings === 2 ||
      scoreboard.innings2.legalBalls > 0 ||
      scoreboard.innings2.runs > 0;
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 42px Inter, system-ui, sans-serif';
    ctx.fillText(inn2Team.name, 108, 386);
    ctx.textAlign = 'right';
    if (inn2Started) {
      ctx.font = '800 48px monospace';
      ctx.fillStyle = '#6ee7b7';
      ctx.fillText(`${scoreboard.innings2.runs}/${scoreboard.innings2.wickets}`, W - 260, 388);
      ctx.font = '600 24px monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`(${scoreboard.innings2.overs} ov)`, W - 108, 384);
    } else {
      ctx.font = '600 28px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.fillText('Yet to bat', W - 108, 384);
    }
    ctx.textAlign = 'left';

    // Result / chase equation
    const footerStatus =
      scoreboard.resultText ?? `CRR ${scoreboard.runRate.toFixed(2)} · ${match.format} · ${match.oversPerInnings} Overs`;
    ctx.fillStyle = '#34d399';
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    ctx.fillText(footerStatus, 64, 488);

    // Key performers row
    drawRoundedRect(ctx, 64, 514, 520, 74, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 14px monospace';
    ctx.fillText('TOP SCORER', 88, 542);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(
      topBatter ? `${topBatter.name} — ${topBatter.runs} (${topBatter.balls})` : 'TBD',
      88,
      572
    );

    drawRoundedRect(ctx, 616, 514, 520, 74, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 14px monospace';
    ctx.fillText('BEST BOWLER', 640, 542);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText(
      topBowler ? `${topBowler.name} — ${topBowler.wickets}/${topBowler.runsConceded}` : 'TBD',
      640,
      572
    );
  }, [inn1Team.name, inn2Team.name, match, scoreboard, topBatter, topBowler]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `krikbuzz-${match.id}-scorecard.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Share match poster card"
      onClick={onClose}
    >
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3 className={styles.title}>Shareable Match Card</h3>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close share modal"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.previewWrap}>
          <canvas ref={canvasRef} className={styles.canvas} />
        </div>

        <div className={styles.actions}>
          <button type="button" className={styles.btnSecondary} onClick={() => void handleCopyLink()}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copied ? 'Link Copied' : 'Copy Link'}
          </button>
          <button type="button" className={styles.btnPrimary} onClick={handleDownload}>
            <Download size={14} aria-hidden="true" />
            Download PNG
          </button>
        </div>
      </div>
    </div>
  );
}
