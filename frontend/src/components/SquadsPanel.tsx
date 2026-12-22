import { useState } from 'react';
import { Users } from 'lucide-react';
import type { BatterStat, BowlerStat, MatchDetailsResponse, PlayerInfo } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './SquadsPanel.module.css';

interface SquadsPanelProps {
  details: MatchDetailsResponse;
  onSelectPlayer?: (playerId: number) => void;
}

type RoleKey = 'batter' | 'wicket_keeper' | 'all_rounder' | 'bowler';
type RoleFilter = 'all' | RoleKey;

const ROLE_ORDER: RoleKey[] = ['batter', 'wicket_keeper', 'all_rounder', 'bowler'];

const ROLE_LABELS: Record<RoleKey, string> = {
  batter: 'Batter',
  wicket_keeper: 'Wicket-Keeper',
  all_rounder: 'All-Rounder',
  bowler: 'Bowler',
};

const ROLE_GROUP_LABELS: Record<RoleKey, string> = {
  batter: 'Batters',
  wicket_keeper: 'Wicket-Keepers',
  all_rounder: 'All-Rounders',
  bowler: 'Bowlers',
};

const ROLE_FILTERS: Array<{ value: RoleFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'batter', label: 'Batters' },
  { value: 'wicket_keeper', label: 'Keepers' },
  { value: 'all_rounder', label: 'All-Rounders' },
  { value: 'bowler', label: 'Bowlers' },
];

export function SquadsPanel({ details, onSelectPlayer }: SquadsPanelProps) {
  const { match, scoreboard } = details;
  const [selectedTeamId, setSelectedTeamId] = useState<number>(match.teamA.id);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const activeTeam = selectedTeamId === match.teamB.id ? match.teamB : match.teamA;
  const tone = activeTeam.id === match.teamA.id ? 'tertiary' : 'primary';

  const batMap = new Map<number, BatterStat>();
  for (const stat of [...scoreboard.innings1.batterStats, ...scoreboard.innings2.batterStats]) {
    batMap.set(stat.playerId, stat);
  }
  const bowlMap = new Map<number, BowlerStat>();
  for (const stat of [...scoreboard.innings1.bowlerStats, ...scoreboard.innings2.bowlerStats]) {
    bowlMap.set(stat.playerId, stat);
  }

  const countByRole = (filter: RoleFilter): number =>
    filter === 'all'
      ? activeTeam.players.length
      : activeTeam.players.filter((p) => p.role === filter).length;

  const groupedSections: Array<{ role: RoleKey; players: PlayerInfo[] }> = ROLE_ORDER
    .filter((r) => roleFilter === 'all' || r === roleFilter)
    .map((role) => ({
      role,
      players: activeTeam.players.filter((p) => p.role === role),
    }))
    .filter((section) => section.players.length > 0);

  return (
    <section className={styles.card} aria-label="Playing squads">
      <div className={styles.header}>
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
                size={20}
                tone={team.id === match.teamA.id ? 'tertiary' : 'primary'}
              />
              <span>
                {team.name} ({team.players.length})
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className={styles.roleBar} role="group" aria-label="Filter players by role">
        {ROLE_FILTERS.map((rf) => {
          const count = countByRole(rf.value);
          return (
            <button
              key={rf.value}
              type="button"
              className={`${styles.roleBtn} ${roleFilter === rf.value ? styles.roleBtnActive : ''}`}
              onClick={() => setRoleFilter(rf.value)}
              aria-pressed={roleFilter === rf.value}
            >
              <span>{rf.label}</span>
              <span className={styles.roleCount}>{count}</span>
            </button>
          );
        })}
      </div>

      {groupedSections.length === 0 ? (
        <div className={styles.empty}>No players match this role filter.</div>
      ) : (
        <div className={styles.groups} aria-label={`${activeTeam.name} squad`}>
          {groupedSections.map(({ role, players }) => (
            <div key={role} className={styles.groupBlock}>
              <div className={styles.groupHeader}>
                <span className={styles.groupTitle}>{ROLE_GROUP_LABELS[role]}</span>
                <span className={styles.groupCount}>{players.length}</span>
              </div>

              <div className={styles.rosterGrid}>
                {players.map((player) => {
                  const bat = batMap.get(player.id);
                  const bowl = bowlMap.get(player.id);
                  return (
                    <button
                      key={player.id}
                      type="button"
                      className={styles.playerRow}
                      onClick={() => onSelectPlayer?.(player.id)}
                      title={`Open ${player.name} profile`}
                    >
                      <div className={styles.playerIdentity}>
                        <Avatar
                          name={player.name}
                          imageUrl={player.imageUrl}
                          size={40}
                          tone={tone}
                        />
                        <div className={styles.playerMeta}>
                          <div className={styles.nameLine}>
                            <span className={styles.playerName} title={player.name}>
                              {player.name}
                            </span>
                            {player.jerseyNumber !== null && (
                              <span className={styles.jersey}>#{player.jerseyNumber}</span>
                            )}
                          </div>
                          <span className={styles.roleSubtitle}>
                            {ROLE_LABELS[player.role as RoleKey] ?? player.role}
                          </span>
                        </div>
                      </div>

                      <div className={styles.statsCol}>
                        {bat && (
                          <span className={styles.statLine}>
                            <span className={styles.statTagBat}>BAT</span>
                            <span className={styles.statVal}>
                              {bat.runs} ({bat.balls}){bat.isOut ? '' : '*'}
                            </span>
                          </span>
                        )}
                        {bowl && (
                          <span className={styles.statLine}>
                            <span className={styles.statTagBowl}>BOWL</span>
                            <span className={styles.statVal}>
                              {bowl.wickets}/{bowl.runsConceded} ({bowl.overs})
                            </span>
                          </span>
                        )}
                        {!bat && !bowl && (
                          <span className={styles.statIdle}>In squad</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
