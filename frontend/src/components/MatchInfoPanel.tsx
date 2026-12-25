import { Info } from 'lucide-react';
import type { MatchDetailsResponse, TossEvent } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './MatchInfoPanel.module.css';

interface MatchInfoPanelProps {
  details: MatchDetailsResponse;
  toss?: TossEvent | null;
  onSelectPlayer?: (playerId: number) => void;
}

function formatRole(role: string): string {
  return role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatStatusLabel(status: MatchDetailsResponse['match']['status']): string {
  switch (status) {
    case 'live':
      return 'Live';
    case 'innings_break':
      return 'Innings Break';
    case 'completed':
      return 'Completed';
    case 'upcoming':
    default:
      return 'Upcoming';
  }
}

export function MatchInfoPanel({ details, toss, onSelectPlayer }: MatchInfoPanelProps) {
  const { match, scoreboard } = details;
  const inn1 = scoreboard.innings1;
  const inn2 = scoreboard.innings2;
  const isInn2Active = match.currentInnings === 2;
  const inn1BatTeam = isInn2Active
    ? (scoreboard.bowlingTeam ?? match.teamA)
    : (scoreboard.battingTeam ?? match.teamA);
  const inn2BatTeam = isInn2Active
    ? (scoreboard.battingTeam ?? match.teamB)
    : (scoreboard.bowlingTeam ?? match.teamB);

  const hasInn1Play = inn1.legalBalls > 0 || inn1.runs > 0;
  const hasInn2Play = inn2.legalBalls > 0 || inn2.runs > 0;

  const tossText = toss
    ? `${toss.winner.name} won the toss and opted to ${toss.decision === 'bat' ? 'bat' : 'bowl'}`
    : match.status === 'upcoming' && !hasInn1Play
      ? 'Toss pending'
      : `Toss not recorded · ${inn1BatTeam.name} batting first`;

  return (
    <section className={styles.panel} aria-label="Match information">
      <div className={styles.header}>
        <Info size={16} color="var(--primary)" aria-hidden="true" />
        <h3 className={styles.title}>Match Info</h3>
      </div>

      {/* Flat hairline-divided key-value rows — zero nested boxes */}
      <dl className={styles.infoTable}>
        <div className={styles.row}>
          <dt className={styles.label}>Match</dt>
          <dd className={styles.valueStrong}>{match.title}</dd>
        </div>

        <div className={styles.row}>
          <dt className={styles.label}>Teams</dt>
          <dd className={styles.teamsInline}>
            <span className={styles.teamRef}>
              <Avatar name={match.teamA.code} imageUrl={match.teamA.logoUrl} size={20} tone="tertiary" />
              <span>{match.teamA.name}</span>
              <span className={styles.code}>{match.teamA.code}</span>
            </span>
            <span className={styles.vs}>vs</span>
            <span className={styles.teamRef}>
              <Avatar name={match.teamB.code} imageUrl={match.teamB.logoUrl} size={20} tone="tertiary" />
              <span>{match.teamB.name}</span>
              <span className={styles.code}>{match.teamB.code}</span>
            </span>
          </dd>
        </div>

        <div className={styles.row}>
          <dt className={styles.label}>Format</dt>
          <dd className={styles.value}>
            {match.format} · {match.oversPerInnings} Overs
          </dd>
        </div>

        <div className={styles.row}>
          <dt className={styles.label}>Status</dt>
          <dd
            className={`${styles.valueStrong} ${
              match.status === 'live'
                ? styles.statusLive
                : match.status === 'innings_break'
                  ? styles.statusBreak
                  : match.status === 'completed'
                    ? styles.statusDone
                    : ''
            }`}
          >
            {formatStatusLabel(match.status)}
          </dd>
        </div>

        <div className={styles.row}>
          <dt className={styles.label}>Toss</dt>
          <dd className={toss ? styles.valueStrong : styles.valueMuted}>
            {toss && (
              <span className={styles.tossInline}>
                {toss.winner.logoUrl && (
                  <img
                    src={toss.winner.logoUrl}
                    alt={toss.winner.code}
                    className={styles.tossFlag}
                    referrerPolicy="no-referrer"
                  />
                )}
                <span>{tossText}</span>
              </span>
            )}
            {!toss && tossText}
          </dd>
        </div>

        {hasInn1Play && (
          <div className={styles.row}>
            <dt className={styles.label}>1st Innings</dt>
            <dd className={styles.valueNum}>
              {inn1BatTeam.code} {inn1.runs}/{inn1.wickets} ({inn1.overs} ov · RR {inn1.runRate.toFixed(2)})
            </dd>
          </div>
        )}

        {hasInn2Play && (
          <div className={styles.row}>
            <dt className={styles.label}>2nd Innings</dt>
            <dd className={styles.valueNum}>
              {inn2BatTeam.code} {inn2.runs}/{inn2.wickets} ({inn2.overs} ov · RR {inn2.runRate.toFixed(2)})
            </dd>
          </div>
        )}

        {scoreboard.target != null && (
          <div className={styles.row}>
            <dt className={styles.label}>Target</dt>
            <dd className={styles.valueNum}>{scoreboard.target} runs</dd>
          </div>
        )}

        {scoreboard.resultText && match.status !== 'innings_break' && (
          <div className={styles.row}>
            <dt className={styles.label}>Result</dt>
            <dd className={`${styles.valueStrong} ${match.status === 'completed' ? styles.statusDone : ''}`}>
              {scoreboard.resultText}
            </dd>
          </div>
        )}
      </dl>

      {/* AI Innings Summaries when present */}
      {(match.innings1Summary || match.innings2Summary) && (
        <div className={styles.sectionBlock}>
          <h4 className={styles.subTitle}>Match Summary</h4>
          {match.innings1Summary && (
            <p className={styles.summaryLine}>
              <strong>{inn1BatTeam.code}:</strong> {match.innings1Summary}
            </p>
          )}
          {match.innings2Summary && (
            <p className={styles.summaryLine}>
              <strong>{inn2BatTeam.code}:</strong> {match.innings2Summary}
            </p>
          )}
        </div>
      )}

      {/* Flat 2-column squad lists — click any player for career drawer */}
      <div className={styles.sectionBlock}>
        <h4 className={styles.subTitle}>Playing Squads</h4>
        <div className={styles.squadColumns}>
          {[match.teamA, match.teamB].map((team) => (
            <div key={team.id} className={styles.squadCol}>
              <div className={styles.squadHead}>
                <Avatar name={team.code} imageUrl={team.logoUrl} size={20} tone="tertiary" />
                <span>{team.name}</span>
                <span className={styles.code}>({team.players.length})</span>
              </div>
              <ul className={styles.playerList}>
                {team.players.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={styles.playerRow}
                      onClick={() => onSelectPlayer?.(p.id)}
                    >
                      <Avatar name={p.name} imageUrl={p.imageUrl} size={26} tone="secondary" />
                      <span className={styles.playerName}>
                        {p.name}
                        {p.jerseyNumber != null && (
                          <span className={styles.jersey}>#{p.jerseyNumber}</span>
                        )}
                      </span>
                      <span className={styles.playerRole}>{formatRole(p.role)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
