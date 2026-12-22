import { useState } from 'react';
import { Award, Shield, Sparkles, UserCheck, Users } from 'lucide-react';
import type { BatterStat, BowlerStat, MatchDetailsResponse, PlayerInfo } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './SquadsPanel.module.css';

interface SquadsPanelProps {
  details: MatchDetailsResponse;
}

type RoleFilter = 'all' | 'batter' | 'all_rounder' | 'wicket_keeper' | 'bowler';

const ROLE_LABELS: Record<string, string> = {
  batter: 'Batter',
  bowler: 'Bowler',
  all_rounder: 'All-Rounder',
  wicket_keeper: 'Wicket-Keeper',
};

const ROLE_FILTERS: Array<{ value: RoleFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'batter', label: 'Batters' },
  { value: 'all_rounder', label: 'All-Rounders' },
  { value: 'wicket_keeper', label: 'Keepers' },
  { value: 'bowler', label: 'Bowlers' },
];

function roleIcon(role: string) {
  if (role === 'bowler') return <Shield size={11} aria-hidden="true" />;
  if (role === 'all_rounder') return <Sparkles size={11} aria-hidden="true" />;
  if (role === 'wicket_keeper') return <UserCheck size={11} aria-hidden="true" />;
  return <Award size={11} aria-hidden="true" />;
}

export function SquadsPanel({ details }: SquadsPanelProps) {
  const { match, scoreboard } = details;
  const [selectedTeamId, setSelectedTeamId] = useState<number>(match.teamA.id);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const activeTeam = selectedTeamId === match.teamB.id ? match.teamB : match.teamA;
  const tone = activeTeam.id === match.teamA.id ? 'tertiary' : 'primary';

  // Aggregate real match batting & bowling stats across both innings by playerId.
  const batMap = new Map<number, BatterStat>();
  for (const stat of [...scoreboard.innings1.batterStats, ...scoreboard.innings2.batterStats]) {
    batMap.set(stat.playerId, stat);
  }
  const bowlMap = new Map<number, BowlerStat>();
  for (const stat of [...scoreboard.innings1.bowlerStats, ...scoreboard.innings2.bowlerStats]) {
    bowlMap.set(stat.playerId, stat);
  }

  const filteredPlayers: PlayerInfo[] = activeTeam.players.filter(
    (p) => roleFilter === 'all' || p.role === roleFilter
  );

  return (
    <div className={styles.wrapper}>
      <section className={styles.controlsCard} aria-label="Team squad controls">
        <div className={styles.headerRow}>
          <h3 className={styles.title}>
            <Users size={18} color="var(--primary)" aria-hidden="true" />
            Playing Squads
          </h3>

          <div className={styles.teamSwitch} role="tablist" aria-label="Select team squad">
            {[match.teamA, match.teamB].map((team) => (
              <button
                key={team.id}
                type="button"
                role="tab"
                aria-selected={activeTeam.id === team.id}
                className={`${styles.teamBtn} ${activeTeam.id === team.id ? styles.teamBtnActive : ''}`}
                onClick={() => setSelectedTeamId(team.id)}
              >
                <Avatar
                  name={team.code}
                  imageUrl={team.logoUrl}
                  size={22}
                  tone={team.id === match.teamA.id ? 'tertiary' : 'primary'}
                />
                <span>
                  {team.name} ({team.players.length})
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className={styles.roleFilters} role="group" aria-label="Filter players by role">
          {ROLE_FILTERS.map((rf) => (
            <button
              key={rf.value}
              type="button"
              className={`${styles.rolePill} ${roleFilter === rf.value ? styles.rolePillActive : ''}`}
              onClick={() => setRoleFilter(rf.value)}
              aria-pressed={roleFilter === rf.value}
            >
              {rf.label}
            </button>
          ))}
        </div>
      </section>

      {filteredPlayers.length === 0 ? (
        <div className={styles.empty}>No players match this role filter.</div>
      ) : (
        <div className={styles.grid} aria-label={`${activeTeam.name} squad`}>
          {filteredPlayers.map((player) => {
            const bat = batMap.get(player.id);
            const bowl = bowlMap.get(player.id);
            return (
              <article key={player.id} className={styles.playerCard}>
                <div className={styles.cardTop}>
                  <Avatar name={player.name} imageUrl={player.imageUrl} size={46} tone={tone} />
                  <div className={styles.playerInfo}>
                    <div className={styles.nameRow}>
                      <span className={styles.playerName} title={player.name}>
                        {player.name}
                      </span>
                      {player.jerseyNumber !== null && (
                        <span className={styles.jersey}>#{player.jerseyNumber}</span>
                      )}
                    </div>
                    <span className={styles.roleTag}>
                      {roleIcon(player.role)}
                      {ROLE_LABELS[player.role] ?? player.role}
                    </span>
                  </div>
                </div>

                <div className={styles.statsRow}>
                  {bat && (
                    <span className={styles.statBat}>
                      {bat.runs}({bat.balls}){bat.isOut ? '' : '*'}
                    </span>
                  )}
                  {bowl && (
                    <span className={styles.statBowl}>
                      {bowl.wickets}/{bowl.runsConceded} ({bowl.overs})
                    </span>
                  )}
                  {!bat && !bowl && (
                    <span className={styles.statIdle}>In squad · Ready</span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
