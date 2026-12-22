import { ArrowLeft, ArrowRight, Calendar, Clock } from 'lucide-react';
import type { CricketNewsItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './NewsArticlePage.module.css';

interface NewsArticlePageProps {
  article: CricketNewsItem;
  relatedArticles: CricketNewsItem[];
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

export function NewsArticlePage({
  article,
  relatedArticles,
  onBack,
  onSelectArticle,
  onOpenMatch,
}: NewsArticlePageProps) {
  const isPlayer = article.subjectType === 'player' && article.player;

  return (
    <div className={styles.wrapper}>
      <div className={styles.topBar}>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          Back to Matches &amp; News
        </button>
      </div>

      <div className={styles.layout}>
        <article className={styles.articleCard}>
          <div className={styles.metaRow}>
            <span className={styles.categoryPill}>{article.category}</span>
            <span className={styles.metaInfo}>
              <Clock size={13} aria-hidden="true" />
              {article.readTime}
            </span>
            <span className={styles.metaInfo}>
              <Calendar size={13} aria-hidden="true" />
              {formatPublishedDate(article.publishedAt)}
            </span>
          </div>

          <h2 className={styles.headline}>{article.headline}</h2>
          <p className={styles.deck}>{article.summary}</p>

          <div className={styles.heroFeature}>
            <div className={styles.heroIdentity}>
              {isPlayer && article.player ? (
                <>
                  <div className={styles.heroPlayerBox}>
                    {article.player.imageUrl ? (
                      <img
                        src={article.player.imageUrl}
                        alt={article.player.name}
                        className={styles.heroPlayerImg}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Avatar name={article.player.name} size={72} tone="secondary" />
                    )}
                  </div>
                  <div>
                    <h3 className={styles.heroTitle}>{article.player.name}</h3>
                    <div className={styles.heroSubRow}>
                      {article.team.logoUrl && (
                        <img
                          src={article.team.logoUrl}
                          alt={article.team.name}
                          className={styles.inlineFlag}
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <span>
                        <strong>{article.team.name}</strong> ({article.team.code})
                      </span>
                      <span className={styles.roleChip}>{formatRole(article.player.role)}</span>
                      {article.player.jerseyNumber != null && (
                        <span className={styles.roleChip}>#{article.player.jerseyNumber}</span>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className={styles.heroFlagBox}>
                    {article.team.logoUrl ? (
                      <img
                        src={article.team.logoUrl}
                        alt={`${article.team.name} flag`}
                        className={styles.heroFlagImg}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Avatar name={article.team.code} size={46} tone="tertiary" />
                    )}
                  </div>
                  <div>
                    <h3 className={styles.heroTitle}>{article.team.name}</h3>
                    <div className={styles.heroSubRow}>
                      <span className={styles.roleChip}>{article.team.code}</span>
                      <span>National Cricket Desk</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {article.matchId && (
              <button
                type="button"
                className={styles.matchCta}
                onClick={() => onOpenMatch(article.matchId!)}
              >
                Open Live Match <ArrowRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className={styles.bodyCopy}>
            {article.body.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          {article.highlights.length > 0 && (
            <div className={styles.highlightsBox}>
              <h4 className={styles.highlightsTitle}>Key Takeaways</h4>
              <ul className={styles.highlightsList}>
                {article.highlights.map((point, idx) => (
                  <li key={idx}>{point}</li>
                ))}
              </ul>
            </div>
          )}
        </article>

        <aside className={styles.railCard} aria-label="More cricket news">
          <h3 className={styles.railTitle}>More Cricket Stories</h3>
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
                        className={styles.heroPlayerImg}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Avatar name={item.player.name} size={42} tone="secondary" />
                    )}
                  </div>
                ) : (
                  <div className={styles.railThumbFlag}>
                    {item.team.logoUrl ? (
                      <img
                        src={item.team.logoUrl}
                        alt={item.team.name}
                        className={styles.heroFlagImg}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Avatar name={item.team.code} size={30} tone="tertiary" />
                    )}
                  </div>
                )}

                <div>
                  <span className={styles.railCat}>
                    {relPlayer && item.player ? `${item.player.name} · ${item.team.code}` : item.team.name}
                  </span>
                  <h4 className={styles.railHeadline}>{item.headline}</h4>
                </div>
              </button>
            );
          })}
        </aside>
      </div>
    </div>
  );
}
