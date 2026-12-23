import { useState } from 'react';
import { ArrowRight, ChevronDown, Clock, Newspaper } from 'lucide-react';
import type { CricketNewsItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './NewsSection.module.css';

interface NewsSectionProps {
  articles: CricketNewsItem[];
  loading: boolean;
  onOpenArticle: (articleId: string) => void;
}

type NewsFilter = 'all' | 'team' | 'player' | 'report';
type BentoVariant = 'wideLeft' | 'wideRight' | 'feature' | 'trio' | 'quad';

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

/**
 * Assigns zigzag editorial row patterns (2 -> 3 -> 2 reversed -> 4)
 * while guaranteeing every row totals 12 columns without gaps.
 */
function buildBentoLayouts(count: number): BentoVariant[] {
  const result: BentoVariant[] = new Array(count);
  const pattern = [2, 3, 2, 4];
  let idx = 0;
  let step = 0;
  let twoRowToggle = false;

  while (idx < count) {
    const remaining = count - idx;
    const target = pattern[step % pattern.length];

    if (remaining === 1) {
      result[idx] = twoRowToggle ? 'wideRight' : 'wideLeft';
      idx += 1;
      break;
    }

    if (remaining === 2 || target === 2) {
      if (!twoRowToggle) {
        result[idx] = 'wideLeft';
        result[idx + 1] = 'feature';
      } else {
        result[idx] = 'feature';
        result[idx + 1] = 'wideRight';
      }
      twoRowToggle = !twoRowToggle;
      idx += 2;
    } else if (remaining === 3 || target === 3) {
      result[idx] = 'trio';
      result[idx + 1] = 'trio';
      result[idx + 2] = 'trio';
      idx += 3;
    } else {
      result[idx] = 'quad';
      result[idx + 1] = 'quad';
      result[idx + 2] = 'quad';
      result[idx + 3] = 'quad';
      idx += 4;
    }

    step += 1;
  }

  return result;
}

const VARIANT_CLASS: Record<BentoVariant, string> = {
  wideLeft: styles.cardWideLeft,
  wideRight: styles.cardWideRight,
  feature: styles.cardFeature,
  trio: styles.cardTrio,
  quad: styles.cardQuad,
};

const INITIAL_VISIBLE_COUNT = 5; // First 2 editorial rows (2 + 3)
const LOAD_MORE_STEP = 6; // Adds 2 more rows (e.g. 2 + 4)

export function NewsSection({ articles, loading, onOpenArticle }: NewsSectionProps) {
  const [filter, setFilter] = useState<NewsFilter>('all');
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);

  const filtered = articles.filter((item) => {
    if (filter === 'team') return item.subjectType === 'team';
    if (filter === 'player') return item.subjectType === 'player';
    if (filter === 'report') return item.category === 'MATCH REPORT';
    return true;
  });

  const visibleArticles = filtered.slice(0, visibleCount);
  const remainingCount = Math.max(0, filtered.length - visibleArticles.length);
  const layouts = buildBentoLayouts(visibleArticles.length);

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
              onClick={() => {
                setFilter(f.key);
                setVisibleCount(INITIAL_VISIBLE_COUNT);
              }}
              aria-pressed={filter === f.key}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading && articles.length === 0 ? (
        <div className={styles.bentoGrid} aria-label="Loading cricket stories" aria-busy="true">
          {[styles.cardWideLeft, styles.cardFeature, styles.cardTrio, styles.cardTrio, styles.cardTrio].map(
            (spanClass, idx) => (
              <div
                key={idx}
                className={`${styles.card} ${styles.skeletonCard} ${spanClass}`}
              >
                <span className="skeletonBlock" style={{ width: 110, height: 18, borderRadius: 999 }} />
                <span className="skeletonBlock" style={{ width: '88%', height: 20 }} />
                <span className="skeletonBlock" style={{ width: '65%', height: 14 }} />
                <span className="skeletonBlock" style={{ width: '40%', height: 12, marginTop: 'auto' }} />
              </div>
            )
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className={styles.empty}>No news stories match this filter.</div>
      ) : (
        <>
          <div className={styles.bentoGrid}>
            {visibleArticles.map((item, idx) => {
            const isPlayer = item.subjectType === 'player' && item.player;
            const variant = layouts[idx] ?? 'trio';
            const isWide = variant === 'wideLeft' || variant === 'wideRight';
            const isFeature = variant === 'feature';

            const visualBox = isPlayer && item.player ? (
              <div className={isWide ? styles.widePlayerFrame : styles.playerFrame}>
                {item.player.imageUrl ? (
                  <img
                    src={item.player.imageUrl}
                    alt={item.player.name}
                    className={styles.playerImg}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Avatar name={item.player.name} size={isWide ? 72 : 46} tone="secondary" />
                )}
              </div>
            ) : (
              <div className={isWide ? styles.wideFlagFrame : styles.flagFrame}>
                {item.team.logoUrl ? (
                  <img
                    src={item.team.logoUrl}
                    alt={`${item.team.name} flag`}
                    className={styles.flagImg}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Avatar name={item.team.code} size={isWide ? 56 : 32} tone="tertiary" />
                )}
              </div>
            );

            return (
              <article
                key={item.id}
                role="button"
                tabIndex={0}
                className={`${styles.card} ${VARIANT_CLASS[variant]}`}
                onClick={() => onOpenArticle(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenArticle(item.id);
                  }
                }}
              >
                {isWide ? (
                  <div className={styles.wideLayout}>
                    <div
                      className={`${styles.wideMedia} ${
                        variant === 'wideRight' ? styles.wideMediaRight : ''
                      }`}
                    >
                      {visualBox}
                      <span className={styles.wideSubjectCaption}>
                        {isPlayer && item.player ? (
                          <>
                            {item.team.logoUrl && (
                              <img
                                src={item.team.logoUrl}
                                alt={item.team.code}
                                className={styles.miniFlag}
                                referrerPolicy="no-referrer"
                              />
                            )}
                            <span>
                              {item.player.name} · {item.team.code}
                            </span>
                          </>
                        ) : (
                          <span>
                            {item.team.name} ({item.team.code})
                          </span>
                        )}
                      </span>
                    </div>

                    <div className={styles.wideContent}>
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

                      <h4 className={`${styles.headline} ${styles.headlineWide}`}>
                        {item.headline}
                      </h4>
                      <p className={`${styles.summary} ${styles.summaryWide}`}>
                        {item.summary}
                      </p>

                      {item.highlights.length > 0 && (
                        <div className={styles.highlightRow}>
                          {item.highlights.slice(0, 2).map((h, hIdx) => (
                            <span key={hIdx} className={styles.highlightChip}>
                              {h}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className={styles.footer}>
                        <span className={styles.metaTime}>
                          <Clock size={12} aria-hidden="true" />
                          {formatRelativeTime(item.publishedAt)} · {item.readTime}
                        </span>
                        <span className={styles.readMore}>
                          Read Story <ArrowRight size={13} aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className={styles.subjectRow}>
                      {visualBox}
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
                              <span
                                style={{
                                  color: 'var(--outline)',
                                  fontWeight: 500,
                                  fontSize: '0.72rem',
                                }}
                              >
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

                    <h4 className={`${styles.headline} ${isFeature ? styles.headlineFeature : ''}`}>
                      {item.headline}
                    </h4>
                    <p className={styles.summary}>{item.summary}</p>

                    {isFeature && item.highlights[0] && (
                      <div className={styles.highlightRow}>
                        <span className={styles.highlightChip}>{item.highlights[0]}</span>
                      </div>
                    )}

                    <div className={styles.footer}>
                      <span className={styles.metaTime}>
                        <Clock size={12} aria-hidden="true" />
                        {formatRelativeTime(item.publishedAt)} · {item.readTime}
                      </span>
                      <span className={styles.readMore}>
                        Read Story <ArrowRight size={13} aria-hidden="true" />
                      </span>
                    </div>
                  </>
                )}
              </article>
            );
          })}
          </div>

          {(remainingCount > 0 || visibleArticles.length > INITIAL_VISIBLE_COUNT) && (
            <div className={styles.loadMoreRow}>
              {remainingCount > 0 && (
                <button
                  type="button"
                  className={styles.loadMoreBtn}
                  onClick={() =>
                    setVisibleCount((prev) => Math.min(filtered.length, prev + LOAD_MORE_STEP))
                  }
                >
                  Load More News ({remainingCount} more)
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              )}
              {visibleArticles.length > INITIAL_VISIBLE_COUNT && (
                <button
                  type="button"
                  className={styles.showLessBtn}
                  onClick={() => setVisibleCount(INITIAL_VISIBLE_COUNT)}
                >
                  Show Less
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
