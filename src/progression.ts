import {
  BADGE_CATALOG,
  HAT_CATALOG,
  type BadgeId,
  type DailyChallengeDef,
  type HatId,
  type ProgressionState,
} from './types';

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDateKey(date = new Date()): string {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return getLocalDateKey(prev);
}

function hashDateString(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getHatDisplayName(hatId: HatId): string {
  return HAT_CATALOG.find((h) => h.id === hatId)?.name ?? 'Frozen Icicle Crown';
}

export function getDailyChallengeForDate(
  dateKey: string,
  unlockedHats: HatId[] = ['icicle_crown'],
): DailyChallengeDef {
  const hash = hashDateString(dateKey);
  const pool: Array<() => DailyChallengeDef> = [
    () => {
      const hat: HatId = unlockedHats.includes('wool_beanie') && hash % 2 === 0
        ? 'wool_beanie'
        : 'icicle_crown';
      return {
        id: `storm_${hat}_${dateKey}`,
        dateKey,
        kind: 'survive_extreme_storm_hat',
        title: 'Gale Tamer',
        description: `Survive 1 Extreme Windstorm wearing the ${getHatDisplayName(hat)}.`,
        target: 1,
        requiredHat: hat,
        rewardBonus: 300,
      };
    },
    () => {
      const hat: HatId = unlockedHats.includes('viking_helmet') && hash % 3 === 0
        ? 'viking_helmet'
        : 'icicle_crown';
      return {
        id: `score_${hat}_${dateKey}`,
        dateKey,
        kind: 'score_with_hat',
        title: 'Glacial Poise',
        description: `Reach 800 stability score wearing the ${getHatDisplayName(hat)}.`,
        target: 800,
        requiredHat: hat,
        rewardBonus: 250,
      };
    },
    () => ({
      id: `clutch_${dateKey}`,
      dateKey,
      kind: 'clutch_saves',
      title: 'Slippery Reflexes',
      description: 'Pull off 2 Clutch Saves in a single run.',
      target: 2,
      requiredHat: null,
      rewardBonus: 300,
    }),
    () => ({
      id: `endure_${dateKey}`,
      dateKey,
      kind: 'survive_seconds',
      title: 'Arctic Endurance',
      description: 'Stay balanced on the cracking floe for 22 seconds.',
      target: 22,
      requiredHat: null,
      rewardBonus: 250,
    }),
  ];

  return pool[hash % pool.length]();
}

export function createDefaultProgression(unlockedHats: HatId[] = ['icicle_crown']): ProgressionState {
  const today = getLocalDateKey();
  return {
    currentStreak: 0,
    bestStreak: 0,
    lastPlayedDate: null,
    lastChallengeCompletedDate: null,
    totalDailyCompleted: 0,
    dailyProgress: 0,
    dailyCompletedToday: false,
    dailyChallenge: getDailyChallengeForDate(today, unlockedHats),
    unlockedBadges: [],
    stormsSurvivedByHat: {
      icicle_crown: 0,
      wool_beanie: 0,
      viking_helmet: 0,
      top_hat: 0,
      propeller_cap: 0,
    },
  };
}

export interface PersistedProgression {
  currentStreak: number;
  bestStreak: number;
  lastPlayedDate: string | null;
  lastChallengeCompletedDate: string | null;
  totalDailyCompleted: number;
  dailyProgressDate: string | null;
  dailyProgress: number;
  unlockedBadges: BadgeId[];
  stormsSurvivedByHat: Record<HatId, number>;
}

const VALID_BADGE_IDS = new Set<BadgeId>(BADGE_CATALOG.map((b) => b.id));

export function hydrateProgression(
  raw: unknown,
  unlockedHats: HatId[],
): ProgressionState {
  const today = getLocalDateKey();
  const yesterday = getPreviousDateKey();
  const base = createDefaultProgression(unlockedHats);

  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const r = raw as Partial<PersistedProgression>;
  const lastPlayed = typeof r.lastPlayedDate === 'string' ? r.lastPlayedDate : null;
  const lastCompleted =
    typeof r.lastChallengeCompletedDate === 'string' ? r.lastChallengeCompletedDate : null;

  // Preserve streak only if played today or yesterday
  const rawStreak =
    typeof r.currentStreak === 'number' && Number.isFinite(r.currentStreak)
      ? Math.max(0, Math.floor(r.currentStreak))
      : 0;
  const streakAlive = lastPlayed === today || lastPlayed === yesterday;
  const currentStreak = streakAlive ? rawStreak : 0;
  const bestStreak = Math.max(
    currentStreak,
    typeof r.bestStreak === 'number' && Number.isFinite(r.bestStreak)
      ? Math.max(0, Math.floor(r.bestStreak))
      : 0,
  );
  const totalDailyCompleted =
    typeof r.totalDailyCompleted === 'number' && Number.isFinite(r.totalDailyCompleted)
      ? Math.max(0, Math.floor(r.totalDailyCompleted))
      : 0;

  const dailyCompletedToday = lastCompleted === today;
  const dailyProgress =
    r.dailyProgressDate === today && typeof r.dailyProgress === 'number' && Number.isFinite(r.dailyProgress)
      ? Math.max(0, r.dailyProgress)
      : dailyCompletedToday
        ? base.dailyChallenge.target
        : 0;

  const unlockedBadges: BadgeId[] = [];
  if (Array.isArray(r.unlockedBadges)) {
    for (const id of r.unlockedBadges) {
      if (typeof id === 'string' && VALID_BADGE_IDS.has(id as BadgeId) && !unlockedBadges.includes(id as BadgeId)) {
        unlockedBadges.push(id as BadgeId);
      }
    }
  }

  const rawStorms =
    r.stormsSurvivedByHat && typeof r.stormsSurvivedByHat === 'object'
      ? r.stormsSurvivedByHat
      : ({} as Partial<Record<HatId, number>>);

  const cleanCount = (val: unknown): number =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.floor(val)) : 0;

  const stormsSurvivedByHat: Record<HatId, number> = {
    icicle_crown: cleanCount(rawStorms.icicle_crown),
    wool_beanie: cleanCount(rawStorms.wool_beanie),
    viking_helmet: cleanCount(rawStorms.viking_helmet),
    top_hat: cleanCount(rawStorms.top_hat),
    propeller_cap: cleanCount(rawStorms.propeller_cap),
  };

  return {
    currentStreak,
    bestStreak,
    lastPlayedDate: lastPlayed,
    lastChallengeCompletedDate: lastCompleted,
    totalDailyCompleted,
    dailyProgress,
    dailyCompletedToday,
    dailyChallenge: getDailyChallengeForDate(today, unlockedHats),
    unlockedBadges,
    stormsSurvivedByHat,
  };
}

export function serializeProgression(prog: ProgressionState): PersistedProgression {
  return {
    currentStreak: prog.currentStreak,
    bestStreak: prog.bestStreak,
    lastPlayedDate: prog.lastPlayedDate,
    lastChallengeCompletedDate: prog.lastChallengeCompletedDate,
    totalDailyCompleted: prog.totalDailyCompleted,
    dailyProgressDate: prog.dailyChallenge.dateKey,
    dailyProgress: prog.dailyProgress,
    unlockedBadges: [...prog.unlockedBadges],
    stormsSurvivedByHat: { ...prog.stormsSurvivedByHat },
  };
}

/**
 * Records that the player played a run today, advancing the daily streak if needed.
 * Returns true if the streak incremented today.
 */
export function recordDailyPlay(prog: ProgressionState): {
  streakIncremented: boolean;
  newStreak: number;
} {
  const today = getLocalDateKey();
  const yesterday = getPreviousDateKey();

  if (prog.lastPlayedDate === today) {
    return { streakIncremented: false, newStreak: prog.currentStreak };
  }

  if (prog.lastPlayedDate === yesterday) {
    prog.currentStreak += 1;
  } else {
    prog.currentStreak = 1;
  }
  prog.lastPlayedDate = today;
  prog.bestStreak = Math.max(prog.bestStreak, prog.currentStreak);
  return { streakIncremented: true, newStreak: prog.currentStreak };
}
