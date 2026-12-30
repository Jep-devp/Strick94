import { TeamData } from '../game/types';

interface Props {
  team: TeamData;
  size?: number;
  className?: string;
}

export function RetroJersey({ team, size = 44, className = '' }: Props) {
  const { kit } = team;
  const clipId = `jersey-clip-${team.id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-label={`${team.name} kit`}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M18 10 L26 8 H38 L46 10 L58 20 L51 30 L45 26 V54 H19 V26 L13 30 L6 20 Z" />
        </clipPath>
      </defs>

      {/* Base jersey silhouette */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="64" height="64" fill={kit.primary} />

        {kit.pattern === 'STRIPES' && (
          <>
            <rect x="19" y="0" width="5" height="64" fill={kit.secondary} />
            <rect x="29.5" y="0" width="5" height="64" fill={kit.secondary} />
            <rect x="40" y="0" width="5" height="64" fill={kit.secondary} />
          </>
        )}

        {kit.pattern === 'HOOPS' && (
          <>
            <rect x="0" y="21" width="64" height="7" fill={kit.secondary} />
            <rect x="0" y="36" width="64" height="7" fill={kit.secondary} />
          </>
        )}

        {kit.pattern === 'CHEST_STRIPE' && (
          <rect x="0" y="24" width="64" height="10" fill={kit.secondary} />
        )}

        {kit.pattern === 'SASH' && (
          <polygon points="10,0 24,0 56,64 42,64" fill={kit.secondary} />
        )}

        {kit.pattern === 'HALVES' && (
          <rect x="32" y="0" width="32" height="64" fill={kit.secondary} />
        )}

        {/* Collar trim */}
        <path d="M24 7 Q32 18 40 7" stroke={kit.collar} strokeWidth="5" fill="none" />
      </g>

      {/* Crisp dark outline */}
      <path
        d="M18 10 L26 8 H38 L46 10 L58 20 L51 30 L45 26 V54 H19 V26 L13 30 L6 20 Z"
        stroke="#0f172a"
        strokeWidth="3"
        strokeLinejoin="round"
        fill="none"
      />

      {/* Subtle retro squad crest & number */}
      <text
        x="32"
        y="44"
        textAnchor="middle"
        fill={kit.numberColor}
        fontSize="14"
        fontWeight="800"
        fontFamily="IBM Plex Mono, monospace"
        stroke={kit.primary}
        strokeWidth="0.6"
      >
        {team.shortName === 'BRA' ? '11' : '10'}
      </text>
    </svg>
  );
}
