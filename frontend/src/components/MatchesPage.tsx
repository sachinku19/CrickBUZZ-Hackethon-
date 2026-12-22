import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Globe, RefreshCw } from 'lucide-react';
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
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const filtered = matches.filter((m) => {
    const okStatus =
      statusFilter === 'all' ||
      (statusFilter === 'live'
        ? m.status === 'live' || m.status === 'innings_break'
        : m.status === statusFilter);
    const okFormat = formatFilter === 'ALL' || m.format === formatFilter;
    return okStatus && okFormat;
  });

  const updateScrollArrows = useCallback(() => {
    const el = trackRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollArrows();
    window.addEventListener('resize', updateScrollArrows);
    return () => window.removeEventListener('resize', updateScrollArrows);
  }, [filtered.length, updateScrollArrows]);

  function scrollCarousel(direction: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 336, behavior: 'smooth' });
  }

  return (
    <div className={styles.wrapper}>
      <section className={styles.hero} aria-label="Match centre hub">
        <div className={styles.heroTop}>
          <h2>Matches</h2>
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

          <button
            type="button"
            className={styles.refreshBtn}
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw size={12} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className={styles.empty}>
          No matches match your current filters. Try selecting &ldquo;All&rdquo;.
        </div>
      ) : (
        <section className={styles.carouselWrap} aria-label="Available matches">
          {canScrollLeft && (
            <button
              type="button"
              className={`${styles.navArrow} ${styles.navArrowLeft}`}
              onClick={() => scrollCarousel(-1)}
              aria-label="Scroll matches left"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
          )}

          <div
            ref={trackRef}
            className={styles.carouselTrack}
            onScroll={updateScrollArrows}
          >
            {filtered.map((m) => {
              const isLive = m.status === 'live' || m.status === 'innings_break';
              const teamAScore = getTeamInningsScore(m, m.teamA.id);
              const teamBScore = getTeamInningsScore(m, m.teamB.id);
              const hasScore = m.lastSeq > 0;
              const target =
                m.currentInnings === 2 && m.scoreboard.innings1
                  ? m.scoreboard.innings1.runs + 1
                  : null;
              const ballsLeft =
                target && m.scoreboard.innings2
                  ? Math.max(0, m.oversPerInnings * 6 - m.scoreboard.innings2.legalBalls)
                  : 0;
              const runsNeeded =
                target && m.scoreboard.innings2
                  ? Math.max(0, target - m.scoreboard.innings2.runs)
                  : 0;
              const requiredRate =
                ballsLeft > 0 ? ((runsNeeded * 6) / ballsLeft).toFixed(1) : null;

              return (
                <article
                  key={m.id}
                  role="button"
                  tabIndex={0}
                  className={`${styles.card} ${styles.carouselCard} ${isLive ? styles.cardLive : ''}`}
                  onClick={() => onSelectMatch(m.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectMatch(m.id);
                    }
                  }}
                >
                  <div className={styles.cardTop}>
                    <span className={styles.formatBadge}>
                      {m.format} · {m.oversPerInnings} ov{m.isDemo ? ' · LIVE DEMO' : ''}
                    </span>
                    {isLive ? (
                      <span className={styles.livePill}>
                        <span className={styles.liveDot} aria-hidden="true" />
                        LIVE
                      </span>
                    ) : (
                      <span className={styles.statusPill}>{m.status}</span>
                    )}
                  </div>

                  <h3 className={styles.cardTitle} title={m.title}>
                    {m.title}
                  </h3>

                  <div className={styles.teamsBlock}>
                    <div className={styles.teamRow}>
                      <span className={styles.teamLeft}>
                        <Avatar name={m.teamA.code} imageUrl={m.teamA.logoUrl} size={24} tone="tertiary" />
                        <span>{m.teamA.name}</span>
                      </span>
                      <span className={styles.scoreText}>
                        {teamAScore ? (
                          <>
                            {teamAScore.runs}/{teamAScore.wickets}
                            <span className={styles.overText}>({teamAScore.overs} ov)</span>
                          </>
                        ) : (
                          <span className={styles.overText}>—</span>
                        )}
                      </span>
                    </div>

                    <div className={styles.teamRow}>
                      <span className={styles.teamLeft}>
                        <Avatar name={m.teamB.code} imageUrl={m.teamB.logoUrl} size={24} tone="primary" />
                        <span>{m.teamB.name}</span>
                      </span>
                      <span className={styles.scoreText}>
                        {teamBScore ? (
                          <>
                            {teamBScore.runs}/{teamBScore.wickets}
                            <span className={styles.overText}>({teamBScore.overs} ov)</span>
                          </>
                        ) : (
                          <span className={styles.overText}>—</span>
                        )}
                      </span>
                    </div>
                  </div>

                  {isLive ? (
                    <>
                      <div className={styles.liveInfoBar}>
                        <span>
                          {m.scoreboard.resultText
                            ? m.scoreboard.resultText
                            : hasScore
                              ? `Innings ${m.currentInnings} · Seq #${m.lastSeq}`
                              : 'Waiting for first ball'}
                        </span>
                        {hasScore && (
                          <span className={styles.liveRate}>
                            CRR: {m.scoreboard.runRate.toFixed(1)}
                            {requiredRate ? ` / RR: ${requiredRate}` : ''}
                          </span>
                        )}
                      </div>
                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.secondaryAction}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectMatch(m.id);
                          }}
                        >
                          View Commentary
                        </button>
                        <button
                          type="button"
                          className={styles.primaryAction}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectMatch(m.id);
                          }}
                        >
                          Open Match <ArrowRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      {m.scoreboard.resultText ? (
                        <div className={styles.resultPill}>{m.scoreboard.resultText}</div>
                      ) : (
                        <div className={styles.liveInfoBar}>
                          <span>{hasScore ? `Seq #${m.lastSeq}` : 'Ready to start'}</span>
                        </div>
                      )}
                      <div className={styles.cardActions}>
                        <button
                          type="button"
                          className={styles.linkAction}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectMatch(m.id);
                          }}
                        >
                          Open Match <ArrowRight size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>

          {canScrollRight && (
            <button
              type="button"
              className={`${styles.navArrow} ${styles.navArrowRight}`}
              onClick={() => scrollCarousel(1)}
              aria-label="Scroll matches right"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )}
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
