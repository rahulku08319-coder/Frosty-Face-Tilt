import type {
  DailyChallengeSeedConfig,
  DailyLeaderboardEntry,
  DailyWindModifierConfig,
  DailyWindModifierId,
  HatId,
  LevelAtmosphere,
} from './types';

const MODIFIERS: readonly DailyWindModifierConfig[] = [
  {
    id: 'double_gusts',
    name: 'Double Gusts',
    shortName: 'DOUBLE GUSTS',
    badge: '💨💨',
    description: 'Every gust snaps back with a surprise counter-gust!',
    scoreMultiplier: 1.25,
  },
  {
    id: 'crosswind_reversals',
    name: 'Crosswind Reversals',
    shortName: 'REVERSAL WIND',
    badge: '🔄',
    description: 'Gusts flip direction mid-blow — stay light on your toes!',
    scoreMultiplier: 1.3,
  },
  {
    id: 'slippery_squalls',
    name: 'Slippery Squalls',
    shortName: 'SLIPPERY SQUALLS',
    badge: '🧊',
    description: 'Frequent wet-ice glazes combine with brisk arctic gusts!',
    scoreMultiplier: 1.25,
  },
  {
    id: 'hyper_gales',
    name: 'Hyper Gales',
    shortName: 'HYPER GALES',
    badge: '⚡',
    description: 'Extreme windstorms hit early & hard for 1.4x score!',
    scoreMultiplier: 1.4,
  },
] as const;

const DAILY_TITLES: readonly string[] = [
  'Frostbite Express',
  'Glacier Whiplash',
  'Polar Slipstream',
  'Arctic Cyclone',
  'Icicle Gauntlet',
  'Permafrost Rush',
  'Aurora Drift',
  'Subzero Sprint',
  'Tundra Tempest',
  'Cryo Cascade',
] as const;

const DAILY_ATMOSPHERES: readonly LevelAtmosphere[] = [
  'crisp',
  'twilight',
  'aurora',
  'blizzard',
] as const;

const RIVAL_NAMES: readonly string[] = [
  'FrostyPenguin',
  'GlacierGuru',
  'SirWobbles',
  'ArcticFox88',
  'SnowDriftPro',
  'YetiTilt',
  'IceBreakerZ',
  'ChillVibes',
  'PolarBearPop',
  'BlizzardKid',
  'IcicleAce',
  'TundraTango',
] as const;

const HATS: readonly HatId[] = ['icicle_crown', 'wool_beanie', 'viking_helmet'] as const;

/** FNV-1a 32-bit hash for deterministic daily seed generation. */
export function hashDailyDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deterministic Mulberry32 PRNG returning values in [0, 1). */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailyChillConfig(dateKey: string): DailyChallengeSeedConfig {
  const seedNumber = hashDailyDateKey(`daily_chill_${dateKey}`);
  const rng = createSeededRng(seedNumber);
  const modIdx = Math.floor(rng() * MODIFIERS.length);
  const titleIdx = Math.floor(rng() * DAILY_TITLES.length);
  const atmoIdx = Math.floor(rng() * DAILY_ATMOSPHERES.length);
  const shortCode = String((seedNumber % 9000) + 1000);
  const modifier = MODIFIERS[modIdx] ?? MODIFIERS[0];

  return {
    dateKey,
    seedNumber,
    seedCode: `#${shortCode}`,
    title: DAILY_TITLES[titleIdx] ?? 'Arctic Trial',
    modifier,
    atmosphere: DAILY_ATMOSPHERES[atmoIdx] ?? 'aurora',
    scoreMultiplier: modifier.scoreMultiplier,
  };
}

export function getDailyWindModifierById(id: DailyWindModifierId): DailyWindModifierConfig {
  return MODIFIERS.find((m) => m.id === id) ?? MODIFIERS[0];
}

/**
 * Generates deterministic daily rival entries so the Daily Leaderboard feels lively right away,
 * with identical rivals for everyone playing on the same calendar date.
 */
export function createSeededDailyRivals(dateKey: string): DailyLeaderboardEntry[] {
  const seed = hashDailyDateKey(`daily_rivals_${dateKey}`);
  const rng = createSeededRng(seed);
  const usedNames = new Set<string>();
  const rivals: DailyLeaderboardEntry[] = [];

  // 4 tiered rivals ranging from approachable (~680) to strong (~2450)
  const scoreBands: Array<[number, number, number, number]> = [
    [1850, 2550, 34, 48],
    [1350, 1820, 26, 36],
    [920, 1320, 19, 28],
    [580, 890, 13, 21],
  ];

  for (let i = 0; i < scoreBands.length; i++) {
    let name = RIVAL_NAMES[Math.floor(rng() * RIVAL_NAMES.length)];
    let guard = 0;
    while (usedNames.has(name) && guard < 20) {
      name = RIVAL_NAMES[(Math.floor(rng() * RIVAL_NAMES.length) + guard) % RIVAL_NAMES.length];
      guard++;
    }
    usedNames.add(name);

    const [minS, maxS, minT, maxT] = scoreBands[i];
    const score = Math.round((minS + rng() * (maxS - minS)) / 10) * 10;
    const survivalSeconds = Math.round((minT + rng() * (maxT - minT)) * 10) / 10;
    const hatId = HATS[Math.floor(rng() * HATS.length)] ?? 'icicle_crown';

    rivals.push({
      id: `rival_${dateKey}_${i}`,
      name,
      score,
      survivalSeconds,
      hatId,
      isPlayer: false,
      dateKey,
    });
  }

  return rivals.sort((a, b) => b.score - a.score || b.survivalSeconds - a.survivalSeconds);
}

export function mergeDailyLeaderboard(
  dateKey: string,
  playerEntries: DailyLeaderboardEntry[],
): DailyLeaderboardEntry[] {
  const rivals = createSeededDailyRivals(dateKey);
  const validPlayers = playerEntries.filter((e) => e.dateKey === dateKey && e.isPlayer);
  const seen = new Set<string>();
  const combined: DailyLeaderboardEntry[] = [];

  for (const entry of [...validPlayers, ...rivals]) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    combined.push(entry);
  }

  combined.sort((a, b) => b.score - a.score || b.survivalSeconds - a.survivalSeconds);
  return combined.slice(0, 8);
}
