import { ArrowLeft, ArrowRight, Calendar, Clock } from 'lucide-react';
import type { CricketNewsItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import { NewsHeroMedia } from './NewsHeroMedia.tsx';
import styles from './NewsArticlePage.module.css';

interface NewsArticlePageProps {
  article: CricketNewsItem;
  relatedArticles: CricketNewsItem[];
  allArticles?: CricketNewsItem[];
  onBack: () => void;
  onSelectArticle: (articleId: string) => void;
  onOpenMatch: (matchId: string) => void;
}

function formatRole(role: string): string {
  return role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatPublishedDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export function NewsArticlePage({
  article,
  relatedArticles,
  allArticles,
  onBack,
  onSelectArticle,
  onOpenMatch,
}: NewsArticlePageProps) {
  const isPlayer = article.subjectType === 'player' && article.player;
  const mediaPool = allArticles && allArticles.length > 0 ? allArticles : [article, ...relatedArticles];
  const kicker = isPlayer && article.player
    ? `${article.category} · ${article.team.name}`
    : `${article.team.name} · ${article.category}`;

  return (
    <div className={styles.wrapper}>
      <div className={styles.topBar}>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />
          Back to Matches &amp; News
        </button>

        {article.matchId && (
          <button
            type="button"
            className={styles.topMatchCta}
            onClick={() => onOpenMatch(article.matchId!)}
          >
            Open Live Match <ArrowRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className={styles.layout}>
        <article className={styles.articleCard}>
          <header className={styles.articleHeader}>
            <div className={styles.kickerRow}>
              <span className={styles.kicker}>{kicker}</span>
            </div>

            <h1 className={styles.headline}>{article.headline}</h1>
            <p className={styles.deck}>{article.summary}</p>

            <div className={styles.bylineBar}>
              <div className={styles.bylineSubject}>
                {isPlayer && article.player ? (
                  <>
                    <div className={styles.bylineAvatar}>
                      {article.player.imageUrl ? (
                        <img
                          src={article.player.imageUrl}
                          alt={article.player.name}
                          className={styles.bylineAvatarImg}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Avatar name={article.player.name} size={42} tone="secondary" />
                      )}
                    </div>
                    <div className={styles.bylineMeta}>
                      <span className={styles.bylineName}>{article.player.name}</span>
                      <div className={styles.bylineDetails}>
                        {article.team.logoUrl && (
                          <img
                            src={article.team.logoUrl}
                            alt={article.team.code}
                            className={styles.inlineFlag}
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <span>{article.team.name}</span>
                        <span className={styles.dot}>·</span>
                        <span>{formatRole(article.player.role)}</span>
                        {article.player.jerseyNumber != null && (
                          <>
                            <span className={styles.dot}>·</span>
                            <span>#{article.player.jerseyNumber}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className={styles.bylineFlag}>
                      {article.team.logoUrl ? (
                        <img
                          src={article.team.logoUrl}
                          alt={`${article.team.name} flag`}
                          className={styles.bylineFlagImg}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Avatar name={article.team.code} size={32} tone="tertiary" />
                      )}
                    </div>
                    <div className={styles.bylineMeta}>
                      <span className={styles.bylineName}>{article.team.name}</span>
                      <div className={styles.bylineDetails}>
                        <span>National Cricket Desk</span>
                        <span className={styles.dot}>·</span>
                        <span>{article.team.code}</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className={styles.publishMeta}>
                <span className={styles.metaInfo}>
                  <Calendar size={13} aria-hidden="true" />
                  {formatPublishedDate(article.publishedAt)}
                </span>
                <span className={styles.metaInfo}>
                  <Clock size={13} aria-hidden="true" />
                  {article.readTime}
                </span>
              </div>
            </div>
          </header>

          <NewsHeroMedia
            key={article.id}
            item={article}
            allArticles={mediaPool}
            variant="article"
            showBadgeCaption={!isPlayer}
          />

          <div className={styles.bodyCopy}>
            {article.body.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          {article.highlights.length > 0 && (
            <section className={styles.highlightsBox} aria-label="Key takeaways">
              <h2 className={styles.highlightsTitle}>Key Takeaways</h2>
              <ul className={styles.highlightsList}>
                {article.highlights.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            </section>
          )}

          {article.matchId && (
            <div className={styles.bottomCtaBar}>
              <div>
                <div className={styles.bottomCtaLabel}>Follow live commentary &amp; scorecard</div>
                <div className={styles.bottomCtaTitle}>Jump straight into the match center</div>
              </div>
              <button
                type="button"
                className={styles.matchCta}
                onClick={() => onOpenMatch(article.matchId!)}
              >
                Open Live Match <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </article>

        <aside className={styles.railCard} aria-label="More cricket news">
          <h3 className={styles.railTitle}>More Cricket Stories</h3>
          <div className={styles.railList}>
            {relatedArticles.map((item) => {
              const relPlayer = item.subjectType === 'player' && item.player;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={styles.railItem}
                  onClick={() => onSelectArticle(item.id)}
                >
                  {relPlayer && item.player ? (
                    <div className={styles.railThumbPlayer}>
                      {item.player.imageUrl ? (
                        <img
                          src={item.player.imageUrl}
                          alt={item.player.name}
                          className={styles.railThumbImg}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Avatar name={item.player.name} size={52} tone="secondary" />
                      )}
                    </div>
                  ) : (
                    <div className={styles.railThumbFlag}>
                      {item.team.logoUrl ? (
                        <img
                          src={item.team.logoUrl}
                          alt={item.team.name}
                          className={styles.railFlagImg}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Avatar name={item.team.code} size={36} tone="tertiary" />
                      )}
                    </div>
                  )}

                  <div className={styles.railText}>
                    <span className={styles.railCat}>
                      {relPlayer && item.player
                        ? `${item.player.name} · ${item.team.code}`
                        : item.team.name}
                    </span>
                    <h4 className={styles.railHeadline}>{item.headline}</h4>
                    <span className={styles.railTime}>{formatRelativeTime(item.publishedAt)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
