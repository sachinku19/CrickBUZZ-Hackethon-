import { useState } from 'react';
import type { CricketNewsItem } from '../types/match.ts';
import { Avatar } from './Avatar.tsx';
import styles from './NewsHeroMedia.module.css';

interface MediaItem {
  src: string;
  alt: string;
}

export function upgradeFlagResolution(url: string): string {
  return url.replace(/(flagcdn\.com\/)w\d+\//i, '$1w640/');
}

/**
 * Collects unique complementary player photos from the same team/match
 * so small portraits and team briefs form a rich, gap-free editorial collage.
 */
function collectSupportingMedia(
  item: CricketNewsItem,
  allArticles: CricketNewsItem[],
  excludeSrc: string | null,
  limit: number
): MediaItem[] {
  const seen = new Set<string>();
  if (excludeSrc) seen.add(excludeSrc);

  const sameMatch: MediaItem[] = [];
  const sameTeam: MediaItem[] = [];
  const others: MediaItem[] = [];

  for (const candidate of allArticles) {
    if (candidate.id === item.id) continue;
    const url = candidate.player?.imageUrl;
    if (!url || seen.has(url)) continue;
    seen.add(url);

    const media: MediaItem = {
      src: url,
      alt: candidate.player?.name ?? candidate.team.name,
    };

    if (item.matchId && candidate.matchId === item.matchId) {
      sameMatch.push(media);
    } else if (candidate.team.code === item.team.code) {
      sameTeam.push(media);
    } else {
      others.push(media);
    }
  }

  const ordered =
    item.subjectType === 'team'
      ? [...sameTeam, ...sameMatch, ...others]
      : [...sameMatch, ...sameTeam, ...others];

  return ordered.slice(0, limit);
}

function HeroFlagBadge({ src, alt, label }: { src: string; alt: string; label: string }) {
  const hiResSrc = upgradeFlagResolution(src);
  const [fallbackSrc, setFallbackSrc] = useState<string | null>(null);
  const activeSrc = fallbackSrc ?? hiResSrc;

  return (
    <div className={styles.flagBadge}>
      <img
        src={activeSrc}
        alt={alt}
        className={styles.flagBadgeImg}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          if (activeSrc !== src) setFallbackSrc(src);
        }}
      />
      <span>{label}</span>
    </div>
  );
}

interface NewsHeroMediaProps {
  item: CricketNewsItem;
  allArticles: CricketNewsItem[];
  variant?: 'hero' | 'compact' | 'article';
  showBadgeCaption?: boolean;
}

export function NewsHeroMedia({
  item,
  allArticles,
  variant = 'hero',
  showBadgeCaption = true,
}: NewsHeroMediaProps) {
  const [useWideSingle, setUseWideSingle] = useState(false);
  const [flagFallback, setFlagFallback] = useState<string | null>(null);
  const isPlayer = item.subjectType === 'player' && Boolean(item.player?.imageUrl);

  const primaryMedia: MediaItem | null =
    isPlayer && item.player?.imageUrl
      ? { src: item.player.imageUrl, alt: item.player.name }
      : null;

  const supporting = collectSupportingMedia(
    item,
    allArticles,
    primaryMedia?.src ?? null,
    primaryMedia ? 2 : 3
  );

  const tiles: MediaItem[] = primaryMedia ? [primaryMedia, ...supporting] : supporting;
  const frameClass =
    variant === 'article'
      ? styles.frameArticle
      : variant === 'compact'
        ? styles.frameCompact
        : styles.frameHero;

  // Fallback when no player photos exist: clean uncropped team flag showcase
  if (tiles.length === 0) {
    if (item.team.logoUrl) {
      const hiResFlag = upgradeFlagResolution(item.team.logoUrl);
      const activeFlag = flagFallback ?? hiResFlag;
      return (
        <div className={`${styles.media} ${frameClass}`}>
          <div className={styles.flagStage}>
            <img
              src={activeFlag}
              alt=""
              aria-hidden="true"
              className={styles.flagBackdrop}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
            <img
              src={activeFlag}
              alt={`${item.team.name} flag`}
              className={styles.flagMain}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => {
                if (activeFlag !== item.team.logoUrl) setFlagFallback(item.team.logoUrl);
              }}
            />
          </div>
        </div>
      );
    }

    return (
      <div className={`${styles.media} ${frameClass}`}>
        <div className={styles.fallback}>
          <Avatar
            name={item.player?.name ?? item.team.code}
            size={variant === 'compact' ? 76 : 112}
            tone="tertiary"
          />
        </div>
      </div>
    );
  }

  // Only switch to a single full-bleed shot if the source image is truly high-res landscape
  if (useWideSingle && primaryMedia) {
    return (
      <div className={`${styles.media} ${frameClass}`}>
        <img
          src={primaryMedia.src}
          alt={primaryMedia.alt}
          className={styles.collageImg}
          loading={variant === 'article' ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
        />
      </div>
    );
  }

  const collageClass =
    tiles.length >= 3
      ? styles.collageTriple
      : tiles.length === 2
        ? styles.collageDouble
        : styles.collageSingle;

  const handlePrimaryLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (!primaryMedia) return;
    const img = e.currentTarget;
    if (img.naturalWidth >= 880 && img.naturalWidth / Math.max(1, img.naturalHeight) >= 1.45) {
      setUseWideSingle(true);
    }
  };

  return (
    <div className={`${styles.media} ${frameClass}`}>
      <div className={`${styles.collageGrid} ${collageClass}`}>
        <div className={styles.collageMain}>
          <img
            src={tiles[0].src}
            alt={tiles[0].alt}
            className={styles.collageImg}
            loading={variant === 'article' ? 'eager' : 'lazy'}
            referrerPolicy="no-referrer"
            onLoad={handlePrimaryLoad}
          />
        </div>

        {tiles.length === 2 && (
          <div className={styles.collageSub}>
            <img
              src={tiles[1].src}
              alt={tiles[1].alt}
              className={styles.collageImg}
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          </div>
        )}

        {tiles.length >= 3 && (
          <div className={styles.collageStack}>
            <div className={styles.collageSub}>
              <img
                src={tiles[1].src}
                alt={tiles[1].alt}
                className={styles.collageImg}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className={styles.collageSub}>
              <img
                src={tiles[2].src}
                alt={tiles[2].alt}
                className={styles.collageImg}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        )}
      </div>

      {showBadgeCaption && !isPlayer && item.team.logoUrl && (
        <HeroFlagBadge
          src={item.team.logoUrl}
          alt={`${item.team.name} flag`}
          label={item.team.name}
        />
      )}
    </div>
  );
}
