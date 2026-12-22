import { useEffect, useState, type CSSProperties } from 'react';

interface AvatarProps {
  name: string;
  imageUrl?: string | null;
  size?: number;
  tone?: 'primary' | 'secondary' | 'tertiary';
}

const TONE_MAP = {
  primary: { bg: 'var(--primary-soft)', color: 'var(--primary)', border: 'var(--outline-variant)' },
  secondary: { bg: 'var(--secondary-container)', color: 'var(--on-secondary-container)', border: 'var(--outline-variant)' },
  tertiary: { bg: 'var(--tertiary-container)', color: 'var(--on-tertiary-container)', border: 'var(--outline-variant)' },
};

export function Avatar({ name, imageUrl, size = 32, tone = 'tertiary' }: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const palette = TONE_MAP[tone];
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const style: CSSProperties = {
    width: size,
    height: size,
    borderRadius: '50%',
    objectFit: 'cover',
    objectPosition: 'center top',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    fontSize: Math.max(10, Math.round(size * 0.36)),
    fontWeight: 700,
    fontFamily: 'var(--font-display)',
    letterSpacing: '0.03em',
    background: palette.bg,
    color: palette.color,
    border: `1px solid ${palette.border}`,
  };

  if (imageUrl && !imgFailed) {
    return (
      <img
        src={imageUrl}
        alt={name}
        style={style}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
      />
    );
  }

  return (
    <span aria-hidden="true" style={style}>
      {initials || '?'}
    </span>
  );
}
