import { useEffect, useState } from 'react';
import { Award, Shield, X } from 'lucide-react';
import type { TossEvent } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './TossOverlay.module.css';

interface TossOverlayProps {
  toss: TossEvent;
  onClose: () => void;
}

const SPARK_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

export function TossOverlay({ toss, onClose }: TossOverlayProps) {
  const [phase, setPhase] = useState<'flipping' | 'revealed'>('flipping');

  useEffect(() => {
    setPhase('flipping');
    const revealTimer = window.setTimeout(() => setPhase('revealed'), 2250);
    const closeTimer = window.setTimeout(() => onClose(), 6600);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(closeTimer);
    };
  }, [toss.timestamp, onClose]);

  const winnerIsA = toss.winner.id === toss.teamA.id;
  const landClass = winnerIsA ? styles.coinLandHeads : styles.coinLandTails;

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Match Coin Toss Ceremony"
      onClick={onClose}
    >
      <div
        className={`${styles.stage} ${phase === 'revealed' ? styles.stageImpact : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Atmospheric stadium floodlight glow & diagonal beams */}
        <div className={styles.spotlight} aria-hidden="true" />
        <div className={styles.lightBeamLeft} aria-hidden="true" />
        <div className={styles.lightBeamRight} aria-hidden="true" />

        {/* Subtle AAA broadcast corner brackets */}
        <span className={`${styles.corner} ${styles.cornerTL}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cornerTR}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cornerBL}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cornerBR}`} aria-hidden="true" />

        <button
          type="button"
          className={styles.closeBtn}
          onClick={onClose}
          aria-label="Dismiss toss overlay"
        >
          <X size={15} />
        </button>

        <span className={styles.eyebrow}>OFFICIAL TOSS</span>

        <div className={styles.teamsRow}>
          <div
            className={`${styles.teamChip} ${
              phase === 'revealed' && winnerIsA ? styles.teamChipWinner : ''
            } ${phase === 'revealed' && !winnerIsA ? styles.teamChipDim : ''}`}
          >
            <Avatar name={toss.teamA.code} imageUrl={toss.teamA.logoUrl} size={24} tone="tertiary" />
            <span>{toss.teamA.code}</span>
          </div>
          <span className={styles.vsTag}>VS</span>
          <div
            className={`${styles.teamChip} ${
              phase === 'revealed' && !winnerIsA ? styles.teamChipWinner : ''
            } ${phase === 'revealed' && winnerIsA ? styles.teamChipDim : ''}`}
          >
            <Avatar name={toss.teamB.code} imageUrl={toss.teamB.logoUrl} size={24} tone="tertiary" />
            <span>{toss.teamB.code}</span>
          </div>
        </div>

        {/* Multi-layer 3D metallic gold coin arena */}
        <div className={styles.coinArena}>
          {phase === 'revealed' && (
            <>
              <div className={styles.burstRing} aria-hidden="true" />
              <div className={styles.burstRingOuter} aria-hidden="true" />
              <div className={styles.sparkLayer} aria-hidden="true">
                {SPARK_ANGLES.map((deg) => (
                  <span
                    key={deg}
                    className={styles.spark}
                    style={{ ['--deg' as string]: `${deg}deg` }}
                  />
                ))}
              </div>
            </>
          )}

          <div
            className={`${styles.coinRig} ${
              phase === 'flipping' ? styles.coinTossing : landClass
            }`}
          >
            {/* Layered edge slices give true physical 3D coin thickness */}
            <div className={styles.coinEdge} style={{ transform: 'translateZ(-4px)' }} />
            <div className={styles.coinEdge} style={{ transform: 'translateZ(-2px)' }} />
            <div className={styles.coinEdge} style={{ transform: 'translateZ(0px)' }} />
            <div className={styles.coinEdge} style={{ transform: 'translateZ(2px)' }} />

            <div className={`${styles.coinFace} ${styles.coinHeads}`}>
              <div className={styles.coinInnerRing}>
                {toss.teamA.logoUrl ? (
                  <img
                    src={toss.teamA.logoUrl}
                    alt={toss.teamA.code}
                    className={styles.coinFlag}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className={styles.coinCode}>{toss.teamA.code}</span>
                )}
              </div>
              <span className={styles.coinSub}>HEADS</span>
              <span className={styles.coinGleam} aria-hidden="true" />
            </div>

            <div className={`${styles.coinFace} ${styles.coinTails}`}>
              <div className={styles.coinInnerRing}>
                {toss.teamB.logoUrl ? (
                  <img
                    src={toss.teamB.logoUrl}
                    alt={toss.teamB.code}
                    className={styles.coinFlag}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className={styles.coinCode}>{toss.teamB.code}</span>
                )}
              </div>
              <span className={styles.coinSub}>TAILS</span>
              <span className={styles.coinGleam} aria-hidden="true" />
            </div>
          </div>

          <div
            className={`${styles.floorShadow} ${
              phase === 'flipping' ? styles.shadowTossing : styles.shadowSettled
            }`}
            aria-hidden="true"
          />
        </div>

        {phase === 'flipping' ? (
          <div className={styles.statusBlock}>
            <h3 className={styles.statusTitle}>IN THE AIR</h3>
          </div>
        ) : (
          <div className={styles.resultBlock}>
            <h3 className={styles.winnerTitle}>{toss.winner.name}</h3>
            <div className={styles.decisionRow}>
              <span className={styles.decisionVerb}>WON TOSS ·</span>
              <strong className={styles.decisionBadge}>
                {toss.decision === 'bat' ? (
                  <>
                    <Award size={12} aria-hidden="true" />
                    BAT FIRST
                  </>
                ) : (
                  <>
                    <Shield size={12} aria-hidden="true" />
                    BOWL FIRST
                  </>
                )}
              </strong>
            </div>
            <div className={styles.orderLine}>
              <span>{toss.battingFirst.code} Bat</span>
              <span className={styles.sep}>·</span>
              <span>{toss.bowlingFirst.code} Bowl</span>
            </div>

            <button type="button" className={styles.ctaBtn} onClick={onClose}>
              {toss.startLive ? 'Go Live' : 'Done'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
