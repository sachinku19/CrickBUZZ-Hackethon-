import { useState } from 'react';
import { ArrowRight, Clock, Newspaper } from 'lucide-react';
import type { CricketNewsItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './NewsSection.module.css';

interface NewsSectionProps {
  articles: CricketNewsItem[];
  loading: boolean;
  onOpenArticle: (articleId: string) => void;
}

type NewsFilter = 'all' | 'team' | 'player' | 'report';

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function NewsSection({ articles, loading, onOpenArticle }: NewsSectionProps) {
  const [filter, setFilter] = useState<NewsFilter>('all');

  const filtered = articles.filter((item) => {
    if (filter === 'team') return item.subjectType === 'team';
    if (filter === 'player') return item.subjectType === 'player';
    if (filter === 'report') return item.category === 'MATCH REPORT';
    return true;
  });

  return (
    <section className={styles.section} aria-label="Latest cricket news">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <Newspaper size={18} color="var(--primary)" aria-hidden="true" />
          <h3 className={styles.title}>Latest Cricket News</h3>
        </div>

        <div className={styles.filters} role="group" aria-label="Filter cricket news">
          {(
            [
              { key: 'all', label: 'All News' },
              { key: 'team', label: 'Teams' },
              { key: 'player', label: 'Players' },
              { key: 'report', label: 'Match Reports' },
            ] as Array<{ key: NewsFilter; label: string }>
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              className={`${styles.filterBtn} ${filter === f.key ? styles.filterActive : ''}`}
              onClick={() => setFilter(f.key)}
              aria-pressed={filter === f.key}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading && articles.length === 0 ? (
        <div className={styles.empty}>Loading latest cricket stories…</div>
      ) : filtered.length === 0 ? (
        <div className={styles.empty}>No news stories match this filter.</div>
      ) : (
        <div className={styles.grid}>
          {filtered.map((item) => {
            const isPlayer = item.subjectType === 'player' && item.player;

            return (
              <article
                key={item.id}
                role="button"
                tabIndex={0}
                className={styles.card}
                onClick={() => onOpenArticle(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenArticle(item.id);
                  }
                }}
              >
                <div className={styles.subjectRow}>
                  {isPlayer && item.player ? (
                    <div className={styles.playerFrame}>
                      {item.player.imageUrl ? (
                        <img
                          src={item.player.imageUrl}
                          alt={item.player.name}
                          className={styles.playerImg}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Avatar name={item.player.name} size={46} tone="secondary" />
                      )}
                    </div>
                  ) : (
                    <div className={styles.flagFrame}>
                      {item.team.logoUrl ? (
                        <img
                          src={item.team.logoUrl}
                          alt={`${item.team.name} flag`}
                          className={styles.flagImg}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Avatar name={item.team.code} size={32} tone="tertiary" />
                      )}
                    </div>
                  )}

                  <div className={styles.subjectMeta}>
                    <div className={styles.catRow}>
                      <span
                        className={`${styles.categoryTag} ${
                          item.category === 'PLAYER SPOTLIGHT'
                            ? styles.categoryPlayer
                            : item.category === 'MATCH REPORT'
                              ? styles.categoryReport
                              : ''
                        }`}
                      >
                        {item.category}
                      </span>
                    </div>

                    <div className={styles.subjectName}>
                      {isPlayer && item.player ? (
                        <>
                          <span>{item.player.name}</span>
                          {item.team.logoUrl && (
                            <img
                              src={item.team.logoUrl}
                              alt={item.team.code}
                              className={styles.miniFlag}
                              referrerPolicy="no-referrer"
                            />
                          )}
                          <span style={{ color: 'var(--outline)', fontWeight: 500, fontSize: '0.74rem' }}>
                            {item.team.code}
                          </span>
                        </>
                      ) : (
                        <span>
                          {item.team.name} ({item.team.code})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <h4 className={styles.headline}>{item.headline}</h4>
                <p className={styles.summary}>{item.summary}</p>

                <div className={styles.footer}>
                  <span className={styles.metaTime}>
                    <Clock size={12} aria-hidden="true" />
                    {formatRelativeTime(item.publishedAt)} · {item.readTime}
                  </span>
                  <span className={styles.readMore}>
                    Read Story <ArrowRight size={13} aria-hidden="true" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
