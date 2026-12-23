import { useState } from 'react';
import { ArrowRight, ChevronDown, Clock, Newspaper } from 'lucide-react';
import type { CricketNewsItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import { NewsHeroMedia, upgradeFlagResolution } from './NewsHeroMedia.tsx';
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

/**
 * Distributes articles across an asymmetric 3-column (17.5% | 50% | 32.5%) layout:
 * - Item 0 is always the large flagship story in the center column (50%).
 * - Left column (17.5%, 30% narrower): 2 tall double-height 50/50 split cards.
 * - Right column (32.5%, wider): 4 compact horizontal cards.
 * - Additional loaded items cycle to keep all three columns balanced.
 */
function distributeArticles(items: CricketNewsItem[]): {
  left: CricketNewsItem[];
  center: CricketNewsItem[];
  right: CricketNewsItem[];
} {
  const left: CricketNewsItem[] = [];
  const center: CricketNewsItem[] = [];
  const right: CricketNewsItem[] = [];

  items.forEach((item, idx) => {
    if (idx === 0) {
      center.push(item);
    } else if (idx === 1 || idx === 3) {
      left.push(item);
    } else if (idx === 2 || idx === 4 || idx === 5 || idx === 6) {
      right.push(item);
    } else {
      const slot = (idx - 7) % 6;
      if (slot === 0 || slot === 4) left.push(item);
      else if (slot === 3) center.push(item);
      else right.push(item);
    }
  });

  return { left, center, right };
}

function getCategoryTextClass(category: CricketNewsItem['category']): string {
  if (category === 'PLAYER SPOTLIGHT') return styles.sideKickerPlayer;
  if (category === 'MATCH REPORT') return styles.sideKickerReport;
  return '';
}

const INITIAL_VISIBLE_COUNT = 7; // 2 tall left + 1 large center + 4 wide right
const LOAD_MORE_STEP = 6;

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
  const { left, center, right } = distributeArticles(visibleArticles);
  const onlyCenter = left.length === 0 && right.length === 0 && center.length > 0;

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLElement>, articleId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpenArticle(articleId);
    }
  };

  const renderLeftCard = (item: CricketNewsItem) => {
    const isPlayer = item.subjectType === 'player' && item.player;
    const flagUrl = item.team.logoUrl ? upgradeFlagResolution(item.team.logoUrl) : null;

    return (
      <article
        key={item.id}
        role="button"
        tabIndex={0}
        className={styles.leftCard}
        onClick={() => onOpenArticle(item.id)}
        onKeyDown={(e) => handleCardKeyDown(e, item.id)}
      >
        {/* Top 50% — Image */}
        <div className={styles.leftMedia}>
          {isPlayer && item.player ? (
            item.player.imageUrl ? (
              <img
                src={item.player.imageUrl}
                alt={item.player.name}
                className={styles.sidePlayerImg}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className={styles.sideFallback}>
                <Avatar name={item.player.name} size={58} tone="secondary" />
              </div>
            )
          ) : flagUrl ? (
            <div className={styles.sideFlagStage}>
              <img
                src={flagUrl}
                alt=""
                aria-hidden="true"
                className={styles.sideFlagBackdrop}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              <img
                src={flagUrl}
                alt={`${item.team.name} flag`}
                className={styles.sideFlagMain}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </div>
          ) : (
            <div className={styles.sideFallback}>
              <Avatar name={item.team.code} size={52} tone="tertiary" />
            </div>
          )}
        </div>

        {/* Bottom 50% — Title, Description & Footer */}
        <div className={styles.leftBody}>
          <div className={styles.sideKickerRow}>
            <span className={`${styles.sideKicker} ${getCategoryTextClass(item.category)}`}>
              {isPlayer && item.player ? item.player.name : item.category}
            </span>
            {item.team.logoUrl && (
              <img
                src={item.team.logoUrl}
                alt={item.team.code}
                className={styles.miniFlag}
                referrerPolicy="no-referrer"
              />
            )}
          </div>

          <h4 className={styles.leftHeadline}>{item.headline}</h4>
          <p className={styles.leftSummary}>{item.summary}</p>

          <div className={styles.sideFooter}>
            <span className={styles.metaTime}>
              <Clock size={11} aria-hidden="true" />
              {formatRelativeTime(item.publishedAt)}
            </span>
            <span className={styles.readMoreCompact}>
              Read <ArrowRight size={12} aria-hidden="true" />
            </span>
          </div>
        </div>
      </article>
    );
  };

  const renderRightCard = (item: CricketNewsItem) => {
    const isPlayer = item.subjectType === 'player' && item.player;

    return (
      <article
        key={item.id}
        role="button"
        tabIndex={0}
        className={styles.rightCard}
        onClick={() => onOpenArticle(item.id)}
        onKeyDown={(e) => handleCardKeyDown(e, item.id)}
      >
        <div className={styles.rightTop}>
          {isPlayer && item.player ? (
            <div className={styles.rightPlayerFrame}>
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
            <div className={styles.rightFlagFrame}>
              {item.team.logoUrl ? (
                <img
                  src={item.team.logoUrl}
                  alt={`${item.team.name} flag`}
                  className={styles.rightFlagImg}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Avatar name={item.team.code} size={34} tone="tertiary" />
              )}
            </div>
          )}

          <div className={styles.rightMeta}>
            <div className={styles.rightKickerLine}>
              <span className={`${styles.sideKicker} ${getCategoryTextClass(item.category)}`}>
                {item.category}
              </span>
              {isPlayer && item.team.logoUrl && (
                <img
                  src={item.team.logoUrl}
                  alt={item.team.code}
                  className={styles.miniFlag}
                  referrerPolicy="no-referrer"
                />
              )}
            </div>
            <div className={styles.rightSubject}>
              {isPlayer && item.player
                ? `${item.player.name} · ${item.team.code}`
                : `${item.team.name} (${item.team.code})`}
            </div>
            <h4 className={styles.rightHeadline}>{item.headline}</h4>
          </div>
        </div>

        <p className={styles.rightSummary}>{item.summary}</p>

        <div className={styles.sideFooter}>
          <span className={styles.metaTime}>
            <Clock size={11} aria-hidden="true" />
            {formatRelativeTime(item.publishedAt)} · {item.readTime}
          </span>
          <span className={styles.readMoreCompact}>
            Read <ArrowRight size={12} aria-hidden="true" />
          </span>
        </div>
      </article>
    );
  };

  const renderHeroCard = (item: CricketNewsItem, isPrimary: boolean) => {
    const isPlayer = item.subjectType === 'player' && item.player;
    const kickerText =
      isPlayer && item.player
        ? `${item.player.name} · ${item.team.name}`
        : `${item.team.name} · ${item.category}`;

    return (
      <article
        key={item.id}
        role="button"
        tabIndex={0}
        className={`${styles.heroCard} ${isPrimary ? styles.heroPrimary : styles.heroSecondary}`}
        onClick={() => onOpenArticle(item.id)}
        onKeyDown={(e) => handleCardKeyDown(e, item.id)}
      >
        <div className={styles.heroKicker}>{kickerText}</div>

        <NewsHeroMedia
          item={item}
          allArticles={articles}
          variant={isPrimary ? 'hero' : 'compact'}
        />

        <div className={styles.heroBody}>
          <h4 className={isPrimary ? styles.heroHeadline : styles.heroHeadlineCompact}>
            {item.headline}
          </h4>
          <p className={isPrimary ? styles.heroSummary : styles.heroSummaryCompact}>
            {item.summary}
          </p>

          <div className={styles.heroFooter}>
            <span className={styles.metaTime}>
              <Clock size={12} aria-hidden="true" />
              {formatRelativeTime(item.publishedAt)} · {item.readTime}
            </span>
            <span className={styles.readMore}>
              Read Story <ArrowRight size={13} aria-hidden="true" />
            </span>
          </div>
        </div>
      </article>
    );
  };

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
        <div className={styles.editorialGrid} aria-label="Loading cricket stories" aria-busy="true">
          <div className={styles.colSide}>
            {[0, 1].map((i) => (
              <div key={i} className={`${styles.leftCard} ${styles.skeletonLeft}`}>
                <span className="skeletonBlock" style={{ width: '100%', height: '100%', borderRadius: 0 }} />
                <div className={styles.leftBody}>
                  <span className="skeletonBlock" style={{ width: '58%', height: 11 }} />
                  <span className="skeletonBlock" style={{ width: '92%', height: 15 }} />
                  <span className="skeletonBlock" style={{ width: '74%', height: 12 }} />
                  <span className="skeletonBlock" style={{ width: '36%', height: 10, marginTop: 'auto' }} />
                </div>
              </div>
            ))}
          </div>

          <div className={styles.colCenter}>
            <div className={`${styles.heroCard} ${styles.heroPrimary} ${styles.skeletonHero}`}>
              <span className="skeletonBlock" style={{ width: '38%', height: 12 }} />
              <span className="skeletonBlock" style={{ width: '100%', flex: 1, minHeight: 380, borderRadius: 6 }} />
              <div className={styles.heroBody}>
                <span className="skeletonBlock" style={{ width: '88%', height: 22 }} />
                <span className="skeletonBlock" style={{ width: '94%', height: 14 }} />
                <span className="skeletonBlock" style={{ width: '62%', height: 14 }} />
                <span className="skeletonBlock" style={{ width: '40%', height: 12, marginTop: 4 }} />
              </div>
            </div>
          </div>

          <div className={styles.colSide}>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={`${styles.rightCard} ${styles.skeletonRight}`}>
                <span className="skeletonBlock" style={{ width: '64%', height: 13 }} />
                <span className="skeletonBlock" style={{ width: '92%', height: 16 }} />
                <span className="skeletonBlock" style={{ width: '78%', height: 12 }} />
                <span className="skeletonBlock" style={{ width: '38%', height: 10, marginTop: 'auto' }} />
              </div>
            ))}
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className={styles.empty}>No news stories match this filter.</div>
      ) : (
        <>
          <div className={`${styles.editorialGrid} ${onlyCenter ? styles.editorialGridSingle : ''}`}>
            {!onlyCenter && (
              <div className={styles.colSide}>{left.map((item) => renderLeftCard(item))}</div>
            )}

            <div className={`${styles.colCenter} ${center.length === 1 ? styles.colCenterSingle : ''}`}>
              {center.map((item, idx) => renderHeroCard(item, idx === 0))}
            </div>

            {!onlyCenter && (
              <div className={styles.colSide}>{right.map((item) => renderRightCard(item))}</div>
            )}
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
