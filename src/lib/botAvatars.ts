export type BotAvatarId =
  | 'astra-orb'
  | 'nova-bot'
  | 'prism-core'
  | 'halo-guardian'
  | 'solar-spark'
  | 'echo-cube';

export interface BotAvatarDefinition {
  id: BotAvatarId;
  name: string;
  tagline: string;
  accent: string;
  svg: string;
}

export const DEFAULT_BOT_AVATAR: BotAvatarId = 'astra-orb';

export const BOT_AVATARS: BotAvatarDefinition[] = [
  {
    id: 'astra-orb',
    name: 'Astra Orb',
    tagline: 'Glass sphere',
    accent: '#7C3AED',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="ao-core" cx="35%" cy="28%" r="68%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="22%" stop-color="#DDD6FE"/>
          <stop offset="56%" stop-color="#7C3AED"/>
          <stop offset="100%" stop-color="#1E1B4B"/>
        </radialGradient>
        <linearGradient id="ao-ring" x1="8" y1="42" x2="56" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.15"/>
          <stop offset="48%" stop-color="#F0ABFC"/>
          <stop offset="100%" stop-color="#38BDF8"/>
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="22" fill="url(#ao-core)"/>
      <ellipse cx="32" cy="33" rx="28" ry="9.5" transform="rotate(-18 32 33)" stroke="url(#ao-ring)" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="24.5" cy="21.5" rx="7" ry="4" transform="rotate(-24 24.5 21.5)" fill="#FFFFFF" fill-opacity="0.62"/>
      <circle cx="48" cy="22" r="2.6" fill="#E0F2FE"/>
    </svg>`,
  },
  {
    id: 'nova-bot',
    name: 'Nova Bot',
    tagline: '3D assistant',
    accent: '#0EA5E9',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="nb-head" x1="12" y1="12" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="55%" stop-color="#E2E8F0"/>
          <stop offset="100%" stop-color="#94A3B8"/>
        </linearGradient>
        <linearGradient id="nb-visor" x1="18" y1="24" x2="46" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#0F172A"/>
          <stop offset="100%" stop-color="#1E293B"/>
        </linearGradient>
        <radialGradient id="nb-eye" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#E0F2FE"/>
          <stop offset="100%" stop-color="#38BDF8"/>
        </radialGradient>
      </defs>
      <rect x="29.5" y="7" width="5" height="9" rx="2.5" fill="#94A3B8"/>
      <circle cx="32" cy="7" r="4" fill="#38BDF8"/>
      <rect x="7" y="27" width="6" height="14" rx="3" fill="#64748B"/>
      <rect x="51" y="27" width="6" height="14" rx="3" fill="#64748B"/>
      <rect x="12" y="15" width="40" height="36" rx="14" fill="url(#nb-head)"/>
      <rect x="17" y="24" width="30" height="18" rx="8" fill="url(#nb-visor)"/>
      <circle cx="25.5" cy="33" r="3.6" fill="url(#nb-eye)"/>
      <circle cx="38.5" cy="33" r="3.6" fill="url(#nb-eye)"/>
      <path d="M27.5 38.2C29 39.8 35 39.8 36.5 38.2" stroke="#7DD3FC" stroke-width="1.8" stroke-linecap="round"/>
      <ellipse cx="22" cy="19.5" rx="6" ry="2.4" fill="#FFFFFF" fill-opacity="0.82"/>
    </svg>`,
  },
  {
    id: 'prism-core',
    name: 'Prism Core',
    tagline: 'Iridescent gem',
    accent: '#EC4899',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="pc-top" x1="32" y1="6" x2="54" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FDF4FF"/>
          <stop offset="55%" stop-color="#C084FC"/>
          <stop offset="100%" stop-color="#6366F1"/>
        </linearGradient>
        <linearGradient id="pc-left" x1="10" y1="28" x2="32" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#6366F1"/>
          <stop offset="100%" stop-color="#312E81"/>
        </linearGradient>
        <linearGradient id="pc-right" x1="32" y1="30" x2="54" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#F472B6"/>
          <stop offset="100%" stop-color="#F59E0B"/>
        </linearGradient>
      </defs>
      <polygon points="32,6 54,28 32,36 10,28" fill="url(#pc-top)"/>
      <polygon points="10,28 32,36 32,58" fill="url(#pc-left)"/>
      <polygon points="54,28 32,36 32,58" fill="url(#pc-right)"/>
      <polygon points="32,6 42,27 32,36 22,27" fill="#FFFFFF" fill-opacity="0.32"/>
      <circle cx="32" cy="27" r="3" fill="#FFFFFF" fill-opacity="0.85"/>
    </svg>`,
  },
  {
    id: 'halo-guardian',
    name: 'Halo Shield',
    tagline: 'Cyber sentinel',
    accent: '#2563EB',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="hg-outer" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#60A5FA"/>
          <stop offset="48%" stop-color="#2563EB"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </linearGradient>
        <radialGradient id="hg-inner" cx="42%" cy="32%" r="60%">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="40%" stop-color="#7DD3FC"/>
          <stop offset="100%" stop-color="#1D4ED8"/>
        </radialGradient>
      </defs>
      <path d="M32 6L52 14V31C52 44.5 43.4 54.4 32 58.5C20.6 54.4 12 44.5 12 31V14L32 6Z" fill="url(#hg-outer)"/>
      <path d="M32 13L46 18.6V30.5C46 40.2 39.8 47.4 32 50.6C24.2 47.4 18 40.2 18 30.5V18.6L32 13Z" fill="url(#hg-inner)" fill-opacity="0.9"/>
      <circle cx="32" cy="30" r="6" fill="#0F172A"/>
      <circle cx="32" cy="30" r="2.6" fill="#E0F2FE"/>
      <path d="M18 18.5L32 13L46 18.5" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'solar-spark',
    name: 'Solar Spark',
    tagline: 'Energy core',
    accent: '#F59E0B',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="ss-core" cx="35%" cy="30%" r="68%">
          <stop offset="0%" stop-color="#FFFBEB"/>
          <stop offset="28%" stop-color="#FDE047"/>
          <stop offset="65%" stop-color="#F97316"/>
          <stop offset="100%" stop-color="#7C2D12"/>
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="22" fill="url(#ss-core)"/>
      <path d="M32 14L35.8 27.6L49 32L35.8 36.4L32 50L28.2 36.4L15 32L28.2 27.6L32 14Z" fill="#FFFFFF" fill-opacity="0.82"/>
      <circle cx="32" cy="32" r="4.5" fill="#FFFBEB"/>
      <ellipse cx="24" cy="20" rx="6" ry="3.2" transform="rotate(-28 24 20)" fill="#FFFFFF" fill-opacity="0.5"/>
    </svg>`,
  },
  {
    id: 'echo-cube',
    name: 'Echo Cube',
    tagline: 'Isometric AI',
    accent: '#10B981',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ec-top" x1="16" y1="10" x2="48" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#A7F3D0"/>
          <stop offset="100%" stop-color="#34D399"/>
        </linearGradient>
        <linearGradient id="ec-left" x1="10" y1="22" x2="32" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#10B981"/>
          <stop offset="100%" stop-color="#064E3B"/>
        </linearGradient>
        <linearGradient id="ec-right" x1="32" y1="22" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#2DD4BF"/>
          <stop offset="100%" stop-color="#0F766E"/>
        </linearGradient>
      </defs>
      <path d="M32 8L54 20.5V43.5L32 56L10 43.5V20.5L32 8Z" fill="#064E3B"/>
      <polygon points="32,8 54,20.5 32,33 10,20.5" fill="url(#ec-top)"/>
      <polygon points="10,20.5 32,33 32,56 10,43.5" fill="url(#ec-left)"/>
      <polygon points="54,20.5 32,33 32,56 54,43.5" fill="url(#ec-right)"/>
      <circle cx="32" cy="20.5" r="4.5" fill="#FFFFFF" fill-opacity="0.72"/>
      <circle cx="22" cy="39" r="3" fill="#ECFDF5" fill-opacity="0.55"/>
      <circle cx="42" cy="39" r="3" fill="#ECFDF5" fill-opacity="0.55"/>
    </svg>`,
  },
];

export function getBotAvatar(id?: string | null): BotAvatarDefinition {
  return BOT_AVATARS.find((a) => a.id === id) ?? BOT_AVATARS[0];
}
