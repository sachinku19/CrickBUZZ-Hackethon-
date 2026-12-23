import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Search,
  Shield,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { PlayerCareerEntry, RankingsResponse, TeamRankingEntry } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './RankingsPage.module.css';

type RankingTab = 'teams' | 'batting' | 'bowling' | 'allrounders';
type FormatFilter = 'ALL' | 'T20' | 'ODI';

interface RankingsPageProps {
  data: RankingsResponse | null;
  loading: boolean;
  error: string | null;
  format: FormatFilter;
  onChangeFormat: (fmt: FormatFilter) => void;
  onRefresh: () => void;
  onOpenMatch?: (matchId: string) => void;
}

function formatRole(role: string): string {
  return role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatNrr(nrr: number): string {
  if (nrr === 0) return '0.000';
  return `${nrr > 0 ? '+' : ''}${nrr.toFixed(3)}`;
}

function getRankClass(rank: number): string {
  if (rank === 1) return styles.rankGold;
  if (rank === 2) return styles.rankSilver;
  if (rank === 3) return styles.rankBronze;
  return '';
}

export function RankingsPage({
  data,
  loading,
  error,
  format,
  onChangeFormat,
  onRefresh,
  onOpenMatch,
}: RankingsPageProps) {
  const [tab, setTab] = useState<RankingTab>('teams');
  const [expandedTeamId, setExpandedTeamId] = useState<number | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerCareerEntry | null>(null);
  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState<string>('ALL');

  useEffect(() => {
    if (!selectedPlayer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPlayer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPlayer]);

  const playerLookup = useMemo(() => {
    const map = new Map<number, PlayerCareerEntry>();
    if (!data) return map;
    for (const p of data.batting) map.set(p.playerId, p);
    return map;
  }, [data]);

  const filteredPlayers = useMemo(() => {
    if (!data) return [];
    const base =
      tab === 'batting' ? data.batting : tab === 'bowling' ? data.bowling : data.allRounders;
    const q = search.trim().toLowerCase();
    return base.filter((p) => {
      if (teamFilter !== 'ALL' && p.team.code !== teamFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.team.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, tab, search, teamFilter]);

  const teamSquadMap = useMemo(() => {
    const map = new Map<number, PlayerCareerEntry[]>();
    if (!data) return map;
    for (const p of data.batting) {
      const list = map.get(p.team.id) ?? [];
      list.push(p);
      map.set(p.team.id, list);
    }
    return map;
  }, [data]);

  const renderExpandedTeam = (row: TeamRankingEntry) => {
    const squad = (teamSquadMap.get(row.team.id) ?? []).sort(
      (a, b) => b.runs + b.wickets * 20 - (a.runs + a.wickets * 20)
    );
    const lossPct = row.played > 0 ? Math.max(0, 100 - row.winPct) : 0;

    return (
      <div className={styles.expandedPanel}>
        <div className={styles.expandedTop}>
          <div className={styles.teamStatsGrid}>
            <div className={styles.statBox}>
              <span className={styles.statLabel}>Win / Loss Split</span>
              <span className={styles.statValue}>
                {row.wins}W · {row.losses}L{row.ties > 0 ? ` · ${row.ties}T` : ''}
              </span>
              <div className={styles.splitBar} aria-hidden="true">
                <div className={styles.splitWin} style={{ width: `${row.winPct}%` }} />
                <div className={styles.splitLoss} style={{ width: `${lossPct}%` }} />
              </div>
            </div>

            <div className={styles.statBox}>
              <span className={styles.statLabel}>Runs For / Against</span>
              <span className={styles.statValue}>
                {row.runsFor} ({row.oversFor}) / {row.runsAgainst} ({row.oversAgainst})
              </span>
            </div>

            <div className={styles.statBox}>
              <span className={styles.statLabel}>All-Time Output</span>
              <span className={styles.statValue}>
                {row.totalRunsScored} runs · {row.totalWicketsTaken} wkts
              </span>
            </div>

            <div className={styles.statBox}>
              <span className={styles.statLabel}>Squad &amp; Schedule</span>
              <span className={styles.statValue}>
                {row.squadCount} players · {row.liveCount} live · {row.upcomingCount} upcoming
              </span>
            </div>
          </div>

          <div className={styles.leadersRow}>
            {row.bestBatter && (
              <button
                type="button"
                className={styles.leaderChip}
                onClick={() => {
                  const full = playerLookup.get(row.bestBatter!.playerId);
                  if (full) setSelectedPlayer(full);
                }}
              >
                <Avatar
                  name={row.bestBatter.name}
                  imageUrl={row.bestBatter.imageUrl}
                  size={34}
                  tone="tertiary"
                />
                <div className={styles.leaderText}>
                  <span className={styles.leaderRole}>Top Batter</span>
                  <span className={styles.leaderName}>{row.bestBatter.name}</span>
                  <span className={styles.leaderVal}>{row.bestBatter.valueLabel}</span>
                </div>
              </button>
            )}

            {row.bestBowler && (
              <button
                type="button"
                className={styles.leaderChip}
                onClick={() => {
                  const full = playerLookup.get(row.bestBowler!.playerId);
                  if (full) setSelectedPlayer(full);
                }}
              >
                <Avatar
                  name={row.bestBowler.name}
                  imageUrl={row.bestBowler.imageUrl}
                  size={34}
                  tone="primary"
                />
                <div className={styles.leaderText}>
                  <span className={styles.leaderRole}>Top Bowler</span>
                  <span className={styles.leaderName}>{row.bestBowler.name}</span>
                  <span className={styles.leaderVal}>{row.bestBowler.valueLabel}</span>
                </div>
              </button>
            )}
          </div>
        </div>

        {row.results && row.results.length > 0 && (
          <div className={styles.resultsSection}>
            <div className={styles.squadMiniTitle}>
              <Trophy size={13} aria-hidden="true" />
              Match Results &amp; Opponents ({row.results.length})
            </div>
            <div className={styles.resultsList}>
              {row.results.map((res) => (
                <button
                  key={`${row.team.id}-${res.matchId}`}
                  type="button"
                  className={styles.resultRow}
                  onClick={() => onOpenMatch?.(res.matchId)}
                >
                  <span
                    className={`${styles.resultOutcomeBadge} ${
                      res.outcome === 'W'
                        ? styles.formW
                        : res.outcome === 'L'
                          ? styles.formL
                          : styles.formT
                    }`}
                  >
                    {res.outcome === 'W' ? 'WIN' : res.outcome === 'L' ? 'LOSS' : 'TIE'}
                  </span>

                  <div className={styles.resultOpp}>
                    {res.opponent.logoUrl && (
                      <img
                        src={res.opponent.logoUrl}
                        alt={res.opponent.code}
                        className={styles.resultOppFlag}
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <span className={styles.resultOppText}>
                      vs {res.opponent.name} ({res.opponent.code})
                    </span>
                    <span className={styles.resultFormat}>{res.format}</span>
                  </div>

                  <div className={styles.resultScores}>
                    <span className={styles.resultScoreMain}>
                      {row.team.code} {res.teamScore} · {res.opponent.code} {res.opponentScore}
                    </span>
                    <span
                      className={`${styles.resultMargin} ${
                        res.outcome === 'W' ? styles.winText : res.outcome === 'L' ? styles.lossText : ''
                      }`}
                    >
                      {res.resultText}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {squad.length > 0 && (
          <div className={styles.squadMiniWrap}>
            <div className={styles.squadMiniTitle}>
              <Users size={13} aria-hidden="true" />
              {row.team.name} Squad Career Stats ({squad.length}) — click any player for full career
            </div>
            <div className={styles.squadMiniGrid}>
              {squad.map((p) => (
                <button
                  key={p.playerId}
                  type="button"
                  className={styles.squadMiniCard}
                  onClick={() => setSelectedPlayer(p)}
                >
                  <Avatar name={p.name} imageUrl={p.imageUrl} size={28} tone="tertiary" />
                  <div className={styles.squadMiniInfo}>
                    <span className={styles.squadMiniName}>{p.name}</span>
                    <span className={styles.squadMiniSub}>
                      {p.runs}r ({p.strikeRate} SR) · {p.wickets}w
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={styles.page}>
      <section className={styles.heroCard}>
        <div className={styles.heroTop}>
          <div className={styles.titleBlock}>
            <div className={styles.titleRow}>
              <Trophy size={20} color="var(--primary)" aria-hidden="true" />
              <h2 className={styles.title}>ICC-Style Team &amp; Player Rankings</h2>
            </div>
            <p className={styles.subtitle}>
              Live standings updated automatically after every win, loss, and delivery across all matches.
            </p>
          </div>

          <div className={styles.heroControls}>
            <div className={styles.segmented} role="group" aria-label="Format filter">
              {(['ALL', 'T20', 'ODI'] as FormatFilter[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  className={`${styles.segBtn} ${format === fmt ? styles.segActive : ''}`}
                  onClick={() => onChangeFormat(fmt)}
                  aria-pressed={format === fmt}
                >
                  {fmt === 'ALL' ? 'All Formats' : fmt}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={styles.refreshBtn}
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh rankings"
            >
              <RefreshCw size={14} className={loading ? styles.spin : ''} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        {data && (
          <div className={styles.summaryStrip}>
            <div className={styles.summaryItem}>
              <span className={styles.summaryVal}>{data.totals.teams}</span>
              <span className={styles.summaryLabel}>Teams</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryVal}>{data.totals.players}</span>
              <span className={styles.summaryLabel}>Players</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryVal}>{data.totals.completedMatches}</span>
              <span className={styles.summaryLabel}>Completed</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={`${styles.summaryVal} ${styles.summaryLive}`}>
                {data.totals.liveMatches}
              </span>
              <span className={styles.summaryLabel}>Live Now</span>
            </div>
          </div>
        )}
      </section>

      <div className={styles.tabsRow} role="tablist" aria-label="Ranking categories">
        {(
          [
            { key: 'teams', label: 'Teams', icon: <Trophy size={14} aria-hidden="true" /> },
            { key: 'batting', label: 'Batters', icon: <Award size={14} aria-hidden="true" /> },
            { key: 'bowling', label: 'Bowlers', icon: <Shield size={14} aria-hidden="true" /> },
            { key: 'allrounders', label: 'All-Rounders', icon: <Users size={14} aria-hidden="true" /> },
          ] as Array<{ key: RankingTab; label: string; icon: React.ReactNode }>
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={`${styles.catTab} ${tab === item.key ? styles.catTabActive : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {error && !data && (
        <div className={styles.errorCard}>
          <span>{error}</span>
          <button type="button" className={styles.refreshBtn} onClick={onRefresh}>
            Retry
          </button>
        </div>
      )}

      {loading && !data ? (
        <section className={styles.tableCard} aria-label="Loading rankings" aria-busy="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={styles.skeletonRow}>
              <span className="skeletonBlock" style={{ width: 26, height: 22, borderRadius: 6 }} />
              <span className="skeletonBlock" style={{ width: 32, height: 24, borderRadius: 4 }} />
              <span className="skeletonBlock" style={{ flex: 1, maxWidth: 220, height: 16 }} />
              <span className="skeletonBlock" style={{ width: 64, height: 16, marginLeft: 'auto' }} />
            </div>
          ))}
        </section>
      ) : data && tab === 'teams' ? (
        <section className={styles.tableCard} aria-label="Team rankings table">
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.colRank}>Rank</th>
                  <th>Team</th>
                  <th className={styles.num}>M</th>
                  <th className={styles.num}>W</th>
                  <th className={styles.num}>L</th>
                  <th className={styles.num}>T</th>
                  <th className={styles.num}>Win%</th>
                  <th className={styles.num}>Pts</th>
                  <th className={styles.num}>NRR</th>
                  <th className={styles.num}>Rating</th>
                  <th className={styles.colExpand} aria-label="Expand details" />
                </tr>
              </thead>
              <tbody>
                {data.teams.map((row) => {
                  const isOpen = expandedTeamId === row.team.id;
                  return (
                    <Fragment key={row.team.id}>
                      <tr
                        className={`${styles.clickableRow} ${isOpen ? styles.rowActive : ''}`}
                        onClick={() => setExpandedTeamId(isOpen ? null : row.team.id)}
                      >
                        <td className={styles.colRank}>
                          <span className={`${styles.rankBadge} ${getRankClass(row.rank)}`}>
                            {row.rank}
                          </span>
                        </td>
                        <td>
                          <div className={styles.entityCell}>
                            <Avatar
                              name={row.team.code}
                              imageUrl={row.team.logoUrl}
                              size={26}
                              tone="tertiary"
                            />
                            <div className={styles.entityMeta}>
                              <span className={styles.entityName}>
                                {row.team.name}
                                <span className={styles.entityCode}>{row.team.code}</span>
                              </span>
                              {row.results && row.results.length > 0 ? (
                                <div className={styles.formDots} aria-label="Match results vs opponents">
                                  {row.results.slice(0, 4).map((res, idx) => (
                                    <span
                                      key={idx}
                                      title={`${res.outcome === 'W' ? 'Won' : res.outcome === 'L' ? 'Lost' : 'Tied'} vs ${res.opponent.name} — ${res.resultText}`}
                                      className={`${styles.formOppPill} ${
                                        res.outcome === 'W'
                                          ? styles.formOppW
                                          : res.outcome === 'L'
                                            ? styles.formOppL
                                            : styles.formOppT
                                      }`}
                                    >
                                      {res.outcome} vs {res.opponent.code}
                                    </span>
                                  ))}
                                </div>
                              ) : row.form.length > 0 ? (
                                <div className={styles.formDots} aria-label="Recent form">
                                  {row.form.map((res, idx) => (
                                    <span
                                      key={idx}
                                      className={`${styles.formDot} ${
                                        res === 'W'
                                          ? styles.formW
                                          : res === 'L'
                                            ? styles.formL
                                            : styles.formT
                                      }`}
                                    >
                                      {res}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className={styles.num}>{row.played}</td>
                        <td className={`${styles.num} ${styles.winText}`}>{row.wins}</td>
                        <td className={`${styles.num} ${styles.lossText}`}>{row.losses}</td>
                        <td className={styles.num}>{row.ties}</td>
                        <td className={styles.num}>{row.winPct.toFixed(0)}%</td>
                        <td className={`${styles.num} ${styles.ptsBold}`}>{row.points}</td>
                        <td
                          className={`${styles.num} ${
                            row.nrr > 0 ? styles.winText : row.nrr < 0 ? styles.lossText : ''
                          }`}
                        >
                          {formatNrr(row.nrr)}
                        </td>
                        <td className={`${styles.num} ${styles.ratingBold}`}>{row.rating}</td>
                        <td className={styles.colExpand}>
                          {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className={styles.expandedRow}>
                          <td colSpan={11}>{renderExpandedTeam(row)}</td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={styles.hint}>
            Click any team row to view win/loss breakdown, net run rate details, top performers, and full squad career stats.
          </p>
        </section>
      ) : data ? (
        <section className={styles.tableCard} aria-label="Player career rankings">
          <div className={styles.filterBar}>
            <div className={styles.searchWrap}>
              <Search size={14} className={styles.searchIcon} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player or country…"
                className={styles.searchInput}
                aria-label="Search player"
              />
            </div>

            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className={styles.teamSelect}
              aria-label="Filter by team"
            >
              <option value="ALL">All Teams</option>
              {data.teams.map((t) => (
                <option key={t.team.id} value={t.team.code}>
                  {t.team.name} ({t.team.code})
                </option>
              ))}
            </select>
          </div>

          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                {tab === 'batting' ? (
                  <tr>
                    <th className={styles.colRank}>Rank</th>
                    <th>Player</th>
                    <th className={styles.num}>M</th>
                    <th className={styles.num}>Runs</th>
                    <th className={styles.num}>HS</th>
                    <th className={styles.num}>Avg</th>
                    <th className={styles.num}>SR</th>
                    <th className={styles.num}>4s/6s</th>
                    <th className={styles.num}>50s</th>
                    <th className={styles.num}>Rating</th>
                  </tr>
                ) : tab === 'bowling' ? (
                  <tr>
                    <th className={styles.colRank}>Rank</th>
                    <th>Player</th>
                    <th className={styles.num}>M</th>
                    <th className={styles.num}>Wkts</th>
                    <th className={styles.num}>Best</th>
                    <th className={styles.num}>Overs</th>
                    <th className={styles.num}>Econ</th>
                    <th className={styles.num}>Avg</th>
                    <th className={styles.num}>SR</th>
                    <th className={styles.num}>Rating</th>
                  </tr>
                ) : (
                  <tr>
                    <th className={styles.colRank}>Rank</th>
                    <th>Player</th>
                    <th className={styles.num}>M</th>
                    <th className={styles.num}>Runs</th>
                    <th className={styles.num}>SR</th>
                    <th className={styles.num}>Wkts</th>
                    <th className={styles.num}>Econ</th>
                    <th className={styles.num}>Rating</th>
                  </tr>
                )}
              </thead>
              <tbody>
                {filteredPlayers.length === 0 ? (
                  <tr>
                    <td colSpan={10} className={styles.emptyCell}>
                      No players match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredPlayers.map((p) => (
                    <tr
                      key={`${tab}-${p.playerId}`}
                      className={styles.clickableRow}
                      onClick={() => setSelectedPlayer(p)}
                    >
                      <td className={styles.colRank}>
                        <span className={`${styles.rankBadge} ${getRankClass(p.rank)}`}>
                          {p.rank}
                        </span>
                      </td>
                      <td>
                        <div className={styles.entityCell}>
                          <Avatar name={p.name} imageUrl={p.imageUrl} size={30} tone="secondary" />
                          <div className={styles.entityMeta}>
                            <span className={styles.entityName}>{p.name}</span>
                            <span className={styles.entitySub}>
                              {p.team.logoUrl && (
                                <img
                                  src={p.team.logoUrl}
                                  alt={p.team.code}
                                  className={styles.miniFlag}
                                  referrerPolicy="no-referrer"
                                />
                              )}
                              <span>{p.team.code}</span>
                              <span>·</span>
                              <span>{formatRole(p.role)}</span>
                            </span>
                          </div>
                        </div>
                      </td>
                      {tab === 'batting' ? (
                        <>
                          <td className={styles.num}>{p.matches}</td>
                          <td className={`${styles.num} ${styles.ptsBold}`}>{p.runs}</td>
                          <td className={styles.num}>
                            {p.highestScore}
                            {p.highestNotOut && p.highestScore > 0 ? '*' : ''}
                          </td>
                          <td className={styles.num}>{p.battingAvg.toFixed(1)}</td>
                          <td className={styles.num}>{p.strikeRate.toFixed(1)}</td>
                          <td className={styles.num}>
                            {p.fours}/{p.sixes}
                          </td>
                          <td className={styles.num}>{p.fifties}</td>
                          <td className={`${styles.num} ${styles.ratingBold}`}>{p.battingRating}</td>
                        </>
                      ) : tab === 'bowling' ? (
                        <>
                          <td className={styles.num}>{p.matches}</td>
                          <td className={`${styles.num} ${styles.ptsBold}`}>{p.wickets}</td>
                          <td className={styles.num}>{p.bestFigures}</td>
                          <td className={styles.num}>{p.oversBowled}</td>
                          <td className={styles.num}>{p.economy.toFixed(2)}</td>
                          <td className={styles.num}>
                            {p.bowlingAvg > 0 ? p.bowlingAvg.toFixed(1) : '—'}
                          </td>
                          <td className={styles.num}>
                            {p.bowlingStrikeRate > 0 ? p.bowlingStrikeRate.toFixed(1) : '—'}
                          </td>
                          <td className={`${styles.num} ${styles.ratingBold}`}>{p.bowlingRating}</td>
                        </>
                      ) : (
                        <>
                          <td className={styles.num}>{p.matches}</td>
                          <td className={`${styles.num} ${styles.ptsBold}`}>{p.runs}</td>
                          <td className={styles.num}>{p.strikeRate.toFixed(1)}</td>
                          <td className={`${styles.num} ${styles.ptsBold}`}>{p.wickets}</td>
                          <td className={styles.num}>
                            {p.legalBallsBowled > 0 ? p.economy.toFixed(2) : '—'}
                          </td>
                          <td className={`${styles.num} ${styles.ratingBold}`}>
                            {p.allRounderRating}
                          </td>
                        </>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className={styles.hint}>Click any player row to inspect their complete batting &amp; bowling career profile.</p>
        </section>
      ) : null}

      {selectedPlayer && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedPlayer.name} career profile`}
          onClick={() => setSelectedPlayer(null)}
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={styles.modalClose}
              onClick={() => setSelectedPlayer(null)}
              aria-label="Close player career modal"
            >
              <X size={16} />
            </button>

            <div className={styles.modalHeader}>
              <div className={styles.modalPhotoWrap}>
                {selectedPlayer.imageUrl ? (
                  <img
                    src={selectedPlayer.imageUrl}
                    alt={selectedPlayer.name}
                    className={styles.modalPhoto}
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Avatar name={selectedPlayer.name} size={74} tone="secondary" />
                )}
              </div>

              <div className={styles.modalTitleBlock}>
                <h3 className={styles.modalName}>{selectedPlayer.name}</h3>
                <div className={styles.modalMetaRow}>
                  {selectedPlayer.team.logoUrl && (
                    <img
                      src={selectedPlayer.team.logoUrl}
                      alt={selectedPlayer.team.name}
                      className={styles.modalFlag}
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <strong>{selectedPlayer.team.name}</strong>
                  <span>·</span>
                  <span>{formatRole(selectedPlayer.role)}</span>
                  {selectedPlayer.jerseyNumber != null && (
                    <>
                      <span>·</span>
                      <span>#{selectedPlayer.jerseyNumber}</span>
                    </>
                  )}
                </div>
                <div className={styles.modalRatingRow}>
                  <span className={styles.modalRatingChip}>
                    BAT {selectedPlayer.battingRating}
                  </span>
                  <span className={styles.modalRatingChip}>
                    BOWL {selectedPlayer.bowlingRating}
                  </span>
                  <span className={styles.modalRatingChip}>
                    AR {selectedPlayer.allRounderRating}
                  </span>
                </div>
              </div>
            </div>

            <div className={styles.modalSection}>
              <h4 className={styles.modalSectionTitle}>Batting Career ({format === 'ALL' ? 'All Formats' : format})</h4>
              <div className={styles.careerGrid}>
                <div className={styles.careerTile}>
                  <span>Matches</span>
                  <strong>{selectedPlayer.matches}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Innings</span>
                  <strong>{selectedPlayer.battingInnings}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Runs</span>
                  <strong className={styles.winText}>{selectedPlayer.runs}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Highest</span>
                  <strong>
                    {selectedPlayer.highestScore}
                    {selectedPlayer.highestNotOut && selectedPlayer.highestScore > 0 ? '*' : ''}
                  </strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Average</span>
                  <strong>{selectedPlayer.battingAvg.toFixed(1)}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Strike Rate</span>
                  <strong>{selectedPlayer.strikeRate.toFixed(1)}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>4s / 6s</span>
                  <strong>
                    {selectedPlayer.fours} / {selectedPlayer.sixes}
                  </strong>
                </div>
                <div className={styles.careerTile}>
                  <span>50s / 100s</span>
                  <strong>
                    {selectedPlayer.fifties} / {selectedPlayer.hundreds}
                  </strong>
                </div>
              </div>
            </div>

            <div className={styles.modalSection}>
              <h4 className={styles.modalSectionTitle}>Bowling Career ({format === 'ALL' ? 'All Formats' : format})</h4>
              <div className={styles.careerGrid}>
                <div className={styles.careerTile}>
                  <span>Innings</span>
                  <strong>{selectedPlayer.bowlingInnings}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Overs</span>
                  <strong>{selectedPlayer.oversBowled}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Wickets</span>
                  <strong className={styles.winText}>{selectedPlayer.wickets}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Best</span>
                  <strong>{selectedPlayer.bestFigures}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Economy</span>
                  <strong>{selectedPlayer.economy.toFixed(2)}</strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Average</span>
                  <strong>
                    {selectedPlayer.bowlingAvg > 0 ? selectedPlayer.bowlingAvg.toFixed(1) : '—'}
                  </strong>
                </div>
                <div className={styles.careerTile}>
                  <span>Strike Rate</span>
                  <strong>
                    {selectedPlayer.bowlingStrikeRate > 0
                      ? selectedPlayer.bowlingStrikeRate.toFixed(1)
                      : '—'}
                  </strong>
                </div>
                <div className={styles.careerTile}>
                  <span>3W Hauls</span>
                  <strong>{selectedPlayer.threeWickets}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
