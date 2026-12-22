import { useState } from 'react';
import { ArrowRight, Globe, Radio, RefreshCw } from 'lucide-react';
import type { ExternalFeedResponse, MatchSummary } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './MatchesPage.module.css';

interface MatchesPageProps {
  matches: MatchSummary[];
  externalFeed: ExternalFeedResponse | null;
  loading: boolean;
  onSelectMatch: (matchId: string) => void;
  onRefresh: () => void;
}

type StatusFilter = 'all' | 'live' | 'upcoming' | 'completed';
type FormatFilter = 'ALL' | 'T20' | 'ODI' | 'TEST';

function getTeamInningsScore(match: MatchSummary, teamId: number) {
  const { innings1, innings2 } = match.scoreboard;
  if (innings1 && innings1.teamId === teamId && (innings1.legalBalls > 0 || innings1.runs > 0 || innings1.wickets > 0)) {
    return innings1;
  }
  if (innings2 && innings2.teamId === teamId && (innings2.legalBalls > 0 || innings2.runs > 0 || innings2.wickets > 0)) {
    return innings2;
  }
  if (match.lastSeq > 0 && match.scoreboard.battingTeam?.id === teamId) {
    return {
      teamId,
      runs: match.scoreboard.runs,
      wickets: match.scoreboard.wickets,
      overs: match.scoreboard.overs,
      legalBalls: 1,
    };
  }
  return null;
}

export function MatchesPage({
  matches,
  externalFeed,
  loading,
  onSelectMatch,
  onRefresh,
}: MatchesPageProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('ALL');

  const filtered = matches.filter((m) => {
    const okStatus =
      statusFilter === 'all' ||
      (statusFilter === 'live'
        ? m.status === 'live' || m.status === 'innings_break'
        : m.status === statusFilter);
    const okFormat = formatFilter === 'ALL' || m.format === formatFilter;
    return okStatus && okFormat;
  });

  const liveCount = matches.filter(
    (m) => m.status === 'live' || m.status === 'innings_break'
  ).length;

  return (
    <div className={styles.wrapper}>
      <section className={styles.hero} aria-label="Match centre hub">
        <div className={styles.heroTop}>
          <div>
            <div className={styles.eyebrow}>
              <Radio size={13} aria-hidden="true" />
              {liveCount} Live Now · {matches.length} Total Matches
            </div>
            <h2>Live &amp; Upcoming Matches</h2>
            <p className={styles.heroSub}>
              Pick any match to open live commentary, full scorecard, squads, predictions, fan chat, and grounded AI Q&amp;A.
            </p>
          </div>
          <button
            type="button"
            className={styles.filterBtn}
            style={{ border: '1px solid var(--outline-variant)', background: 'var(--surface-card)', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw size={13} aria-hidden="true" />
            Refresh
          </button>
        </div>

        <div className={styles.filtersRow}>
          <div className={styles.pillGroup} role="group" aria-label="Filter by status">
            {(['all', 'live', 'upcoming', 'completed'] as StatusFilter[]).map((s) => (
              <button
                key={s}
                type="button"
                className={`${styles.filterBtn} ${statusFilter === s ? styles.filterActive : ''}`}
                onClick={() => setStatusFilter(s)}
                aria-pressed={statusFilter === s}
              >
                {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>

          <div className={styles.pillGroup} role="group" aria-label="Filter by format">
            {(['ALL', 'T20', 'ODI', 'TEST'] as FormatFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                className={`${styles.filterBtn} ${formatFilter === f ? styles.filterActive : ''}`}
                onClick={() => setFormatFilter(f)}
                aria-pressed={formatFilter === f}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className={styles.empty}>
          No matches match your current filters. Try selecting &ldquo;All&rdquo;.
        </div>
      ) : (
        <section className={styles.grid} aria-label="Available matches">
          {filtered.map((m) => {
            const isLive = m.status === 'live' || m.status === 'innings_break';
            const teamAScore = getTeamInningsScore(m, m.teamA.id);
            const teamBScore = getTeamInningsScore(m, m.teamB.id);
            const hasScore = m.lastSeq > 0;
            const target =
              m.currentInnings === 2 && m.scoreboard.innings1
                ? m.scoreboard.innings1.runs + 1
                : null;

            return (
              <button
                key={m.id}
                type="button"
                className={`${styles.card} ${isLive ? styles.cardLive : ''}`}
                onClick={() => onSelectMatch(m.id)}
              >
                <div className={styles.cardTop}>
                  <span className={styles.formatBadge}>
                    {m.format} · {m.oversPerInnings} ov{m.isDemo ? ' · DEMO' : ''}
                  </span>
                  {isLive ? (
                    <span className={styles.livePill}>
                      <span className={styles.liveDot} aria-hidden="true" />
                      Live
                    </span>
                  ) : (
                    <span className={styles.statusPill}>{m.status}</span>
                  )}
                </div>

                <h3 className={styles.cardTitle}>{m.title}</h3>

                <div className={styles.teamsBlock}>
                  <div className={styles.teamRow}>
                    <span className={styles.teamLeft}>
                      <Avatar name={m.teamA.code} imageUrl={m.teamA.logoUrl} size={28} tone="tertiary" />
                      <span>{m.teamA.name}</span>
                    </span>
                    <span className={styles.scoreText}>
                      {teamAScore ? (
                        <>
                          {teamAScore.runs}/{teamAScore.wickets}
                          <span className={styles.overText}>({teamAScore.overs})</span>
                        </>
                      ) : (
                        <span className={styles.overText}>—</span>
                      )}
                    </span>
                  </div>

                  <div className={styles.teamRow}>
                    <span className={styles.teamLeft}>
                      <Avatar name={m.teamB.code} imageUrl={m.teamB.logoUrl} size={28} tone="primary" />
                      <span>{m.teamB.name}</span>
                    </span>
                    <span className={styles.scoreText}>
                      {teamBScore ? (
                        <>
                          {teamBScore.runs}/{teamBScore.wickets}
                          <span className={styles.overText}>({teamBScore.overs})</span>
                        </>
                      ) : (
                        <span className={styles.overText}>—</span>
                      )}
                    </span>
                  </div>
                </div>

                <div className={styles.cardFooter}>
                  <span>
                    {m.scoreboard.resultText
                      ? m.scoreboard.resultText
                      : hasScore
                        ? target
                          ? `Target ${target} · CRR ${m.scoreboard.runRate.toFixed(2)}`
                          : `CRR ${m.scoreboard.runRate.toFixed(2)} · Seq #${m.lastSeq}`
                        : 'Ready to start'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    Open Match <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </section>
      )}

      <section className={styles.sectionCard} aria-label="Real-world live cricket feed">
        <h3 className={styles.sectionTitle}>
          <Globe size={17} color="var(--tertiary)" aria-hidden="true" />
          Global Real-World Fixtures (Free CricketData API)
        </h3>
        {externalFeed?.configured && externalFeed.matches.length > 0 ? (
          <div className={styles.grid} style={{ marginTop: 12 }}>
            {externalFeed.matches.map((ext) => (
              <article key={ext.id} className={styles.card} style={{ cursor: 'default' }}>
                <div className={styles.cardTop}>
                  <span className={styles.formatBadge}>{ext.matchType}</span>
                  <span className={styles.statusPill}>{ext.date || 'LIVE'}</span>
                </div>
                <h4 className={styles.cardTitle} style={{ fontSize: '1.08rem' }}>
                  {ext.name}
                </h4>
                <div className={styles.heroSub} style={{ fontSize: '0.78rem' }}>
                  {ext.venue}
                </div>
                {ext.score.length > 0 && (
                  <div className={styles.teamsBlock}>
                    {ext.score.map((s, idx) => (
                      <div key={idx} className={styles.teamRow}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{s.inning}</span>
                        <span className={styles.scoreText} style={{ fontSize: '1.1rem' }}>
                          {s.r}/{s.w}
                          <span className={styles.overText}>({s.o})</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className={styles.cardFooter} style={{ color: 'var(--secondary)' }}>
                  <span>{ext.status}</span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className={styles.noteBox}>
            {externalFeed?.message ??
              'Optional: add a free CRICKET_DATA_API_KEY from https://cricketdata.org/ (100 free req/day) in backend/.env and restart the server to display real international live scores here.'}
          </div>
        )}
      </section>
    </div>
  );
}
