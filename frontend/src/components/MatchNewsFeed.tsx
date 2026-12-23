import { useMemo, useState } from 'react';
import { ArrowRight, Clock, Newspaper } from 'lucide-react';
import type { CricketNewsItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import { upgradeFlagResolution } from './NewsHeroMedia.tsx';
import styles from './MatchNewsFeed.module.css';

interface MatchNewsFeedProps {
  articles: CricketNewsItem[];
  loading: boolean;
  matchId: string;
  teamCodes: string[];
  onOpenArticle: (articleId: string) => void;
}

type FeedScope = 'match' | 'all';

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function getCategoryClass(category: CricketNewsItem['category']): string {
  if (category === 'PLAYER SPOTLIGHT') return styles.kickerPlayer;
  if (category === 'MATCH REPORT') return styles.kickerReport;
  return '';
}

export function MatchNewsFeed({
  articles,
  loading,
  matchId,
  teamCodes,
  onOpenArticle,
}: MatchNewsFeedProps) {
  const [scope, setScope] = useState<FeedScope>('match');

  const { matchRelated, orderedAll } = useMemo(() => {
    const codeSet = new Set(teamCodes.map((c) => c.toUpperCase()));
    const byMatch: CricketNewsItem[] = [];
    const byTeam: CricketNewsItem[] = [];
    const others: CricketNewsItem[] = [];

    for (const item of articles) {
      if (item.matchId && item.matchId === matchId) {
        byMatch.push(item);
      } else if (codeSet.has(item.team.code.toUpperCase())) {
        byTeam.push(item);
      } else {
        others.push(item);
      }
    }

    return {
      matchRelated: [...byMatch, ...byTeam],
      orderedAll: [...byMatch, ...byTeam, ...others],
    };
  }, [articles, matchId, teamCodes]);

  const effectiveScope: FeedScope =
    scope === 'match' && matchRelated.length > 0 ? 'match' : 'all';
  const items = effectiveScope === 'match' ? matchRelated : orderedAll;
  const featured = items[0] ?? null;
  const rest = items.slice(1, 8);

  return (
    <section className={styles.card} aria-label="Match cricket news">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Newspaper size={16} color="var(--primary)" aria-hidden="true" />
          <h3 className={styles.title}>
            {effectiveScope === 'match' ? 'Match News' : 'Latest Cricket News'}
          </h3>
        </div>

        {matchRelated.length > 0 && orderedAll.length > matchRelated.length && (
          <div className={styles.toggle} role="group" aria-label="News scope">
            <button
              type="button"
              className={`${styles.toggleBtn} ${scope === 'match' ? styles.toggleActive : ''}`}
              onClick={() => setScope('match')}
              aria-pressed={scope === 'match'}
            >
              This Match
            </button>
            <button
              type="button"
              className={`${styles.toggleBtn} ${scope === 'all' ? styles.toggleActive : ''}`}
              onClick={() => setScope('all')}
              aria-pressed={scope === 'all'}
            >
              All
            </button>
          </div>
        )}
      </div>

      {loading && articles.length === 0 ? (
        <div className={styles.skeletonList} aria-label="Loading cricket news" aria-busy="true">
          <div className={styles.skeletonLead}>
            <span className="skeletonBlock" style={{ width: '100%', height: 150, borderRadius: 6 }} />
            <span className="skeletonBlock" style={{ width: '88%', height: 18 }} />
            <span className="skeletonBlock" style={{ width: '70%', height: 13 }} />
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className={styles.skeletonRow}>
              <span className="skeletonBlock" style={{ width: 52, height: 52, borderRadius: 6, flexShrink: 0 }} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span className="skeletonBlock" style={{ width: '48%', height: 10 }} />
                <span className="skeletonBlock" style={{ width: '92%', height: 14 }} />
                <span className="skeletonBlock" style={{ width: '65%', height: 11 }} />
              </div>
            </div>
          ))}
        </div>
      ) : !featured ? (
        <p className={styles.empty}>No news stories available yet.</p>
      ) : (
        <>
          <article
            role="button"
            tabIndex={0}
            className={styles.leadCard}
            onClick={() => onOpenArticle(featured.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpenArticle(featured.id);
              }
            }}
          >
            <div className={styles.leadMedia}>
              {featured.subjectType === 'player' && featured.player?.imageUrl ? (
                <img
                  src={featured.player.imageUrl}
                  alt={featured.player.name}
                  className={styles.leadPlayerImg}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ) : featured.team.logoUrl ? (
                <div className={styles.flagStage}>
                  <img
                    src={upgradeFlagResolution(featured.team.logoUrl)}
                    alt=""
                    aria-hidden="true"
                    className={styles.flagBackdrop}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <img
                    src={upgradeFlagResolution(featured.team.logoUrl)}
                    alt={`${featured.team.name} flag`}
                    className={styles.flagMain}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : (
                <div className={styles.fallback}>
                  <Avatar
                    name={featured.player?.name ?? featured.team.code}
                    size={56}
                    tone="tertiary"
                  />
                </div>
              )}
            </div>

            <div className={styles.leadBody}>
              <div className={styles.kickerRow}>
                <span className={`${styles.kicker} ${getCategoryClass(featured.category)}`}>
                  {featured.subjectType === 'player' && featured.player
                    ? `${featured.player.name} · ${featured.team.code}`
                    : `${featured.team.name} · ${featured.category}`}
                </span>
                {featured.team.logoUrl && featured.subjectType === 'player' && (
                  <img
                    src={featured.team.logoUrl}
                    alt={featured.team.code}
                    className={styles.miniFlag}
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>

              <h4 className={styles.leadHeadline}>{featured.headline}</h4>
              <p className={styles.leadSummary}>{featured.summary}</p>

              <div className={styles.leadFooter}>
                <span className={styles.metaTime}>
                  <Clock size={11} aria-hidden="true" />
                  {formatRelativeTime(featured.publishedAt)} · {featured.readTime}
                </span>
                <span className={styles.readLink}>
                  Read Story <ArrowRight size={12} aria-hidden="true" />
                </span>
              </div>
            </div>
          </article>

          {rest.length > 0 && (
            <div className={styles.list}>
              {rest.map((item) => {
                const isPlayer = item.subjectType === 'player' && item.player;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={styles.row}
                    onClick={() => onOpenArticle(item.id)}
                  >
                    {isPlayer && item.player ? (
                      <div className={styles.thumbPlayer}>
                        {item.player.imageUrl ? (
                          <img
                            src={item.player.imageUrl}
                            alt={item.player.name}
                            className={styles.thumbImg}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <Avatar name={item.player.name} size={46} tone="secondary" />
                        )}
                      </div>
                    ) : (
                      <div className={styles.thumbFlag}>
                        {item.team.logoUrl ? (
                          <img
                            src={item.team.logoUrl}
                            alt={`${item.team.name} flag`}
                            className={styles.thumbFlagImg}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <Avatar name={item.team.code} size={32} tone="tertiary" />
                        )}
                      </div>
                    )}

                    <div className={styles.rowText}>
                      <div className={styles.kickerRow}>
                        <span className={`${styles.kicker} ${getCategoryClass(item.category)}`}>
                          {isPlayer && item.player
                            ? `${item.player.name} · ${item.team.code}`
                            : `${item.team.name} · ${item.category}`}
                        </span>
                      </div>
                      <h5 className={styles.rowHeadline}>{item.headline}</h5>
                      <span className={styles.metaTime}>
                        <Clock size={10} aria-hidden="true" />
                        {formatRelativeTime(item.publishedAt)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
