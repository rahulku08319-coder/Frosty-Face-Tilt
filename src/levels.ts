import type { LevelAtmosphere, LevelConfig, LevelTier } from './types';

export const TOTAL_LEVELS = 60;

interface ChapterSpec {
  chapter: number;
  name: string;
  tier: LevelTier;
  atmosphere: LevelAtmosphere;
  accent: string;
  levelNames: readonly string[];
}

const CHAPTERS: readonly ChapterSpec[] = [
  {
    chapter: 1,
    name: 'Sunlit Glacier Cove',
    tier: 'early',
    atmosphere: 'sunny',
    accent: '#0ea5e9',
    levelNames: [
      'First Footing',
      'Morning Frost',
      'Crystal Drift',
      'Glacier Breeze',
      'Penguin Parade',
      'Sunbeam Shelf',
      'Chilly Sway',
      'Shimmering Floe',
      'Icicle Balance',
      'Cove Crossing',
    ],
  },
  {
    chapter: 2,
    name: 'Frostbite Fjord',
    tier: 'mid',
    atmosphere: 'crisp',
    accent: '#06b6d4',
    levelNames: [
      'Fjord Gusts',
      'Cracking Edge',
      'Slanted Shelf',
      'Twin Ripples',
      'Arctic Crosswind',
      'Frost Fracture',
      'Glacial Swell',
      'Slippery Ridge',
      'Cold Snap',
      'Fjord Gauntlet',
    ],
  },
  {
    chapter: 3,
    name: 'Whispering Ice Ridge',
    tier: 'mid',
    atmosphere: 'twilight',
    accent: '#3b82f6',
    levelNames: [
      'Dusk on the Floe',
      'Double Gust',
      'Shifting Current',
      'Splintered Sheet',
      'Twilight Gale',
      'Iceberg Echo',
      'Swaying Abyss',
      'Rime Squall',
      'Whipback Wind',
      'Ridge Finale',
    ],
  },
  {
    chapter: 4,
    name: 'Aurora Gale Pass',
    tier: 'high',
    atmosphere: 'aurora',
    accent: '#10b981',
    levelNames: [
      'Northern Lights',
      'Aurora Surge',
      'Reversal Gust',
      'Shatter Point',
      'Emerald Squall',
      'Thin Ice Trial',
      'Polar Whiplash',
      'Frozen Tremor',
      'Gale Corridor',
      'Aurora Crown',
    ],
  },
  {
    chapter: 5,
    name: 'Polar Vortex Basin',
    tier: 'high',
    atmosphere: 'blizzard',
    accent: '#6366f1',
    levelNames: [
      'Whiteout Warning',
      'Blizzard Fury',
      'Vortex Twist',
      'Glacier Quake',
      'Zero Visibility',
      'Frostbite Rush',
      'Cyclone Gusts',
      'Brittle Basin',
      'Tempest Tilt',
      'Eye of the Storm',
    ],
  },
  {
    chapter: 6,
    name: 'Absolute Zero Summit',
    tier: 'master',
    atmosphere: 'vortex',
    accent: '#a855f7',
    levelNames: [
      'Subzero Ascent',
      'Cataclysm Crack',
      'Razor Balance',
      'Crimson Aurora',
      'Cryo Tempest',
      'Permafrost Fury',
      'Shatterstorm',
      'Glacial Apex',
      'Final Fracture',
      'Absolute Zero',
    ],
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function buildLevelConfig(level: number): LevelConfig {
  const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
  const chapterIdx = Math.floor((clamped - 1) / 10);
  const localIdx = (clamped - 1) % 10;
  const ch = CHAPTERS[chapterIdx] ?? CHAPTERS[CHAPTERS.length - 1];
  const p = (clamped - 1) / (TOTAL_LEVELS - 1); // 0..1 across all 60 levels
  const pSmooth = p * p * (3 - 2 * p);

  // Survival goal scales cleanly from 14s (Lv 1) to 38s (Lv 60) with mini-boss bumps every 10th level
  const isChapterBoss = localIdx === 9;
  const targetSeconds = Math.round(lerp(14, 36, p) + (isChapterBoss ? 4 : 0));
  const targetScore = Math.round(targetSeconds * lerp(26, 48, p));

  // Smooth level-by-level difficulty scaling across Early (1-10), Mid (11-30), High (31-50), Master (51-60)
  const gravityScale = lerp(0.76, 1.48, p);
  const swellAmplitude = lerp(0.09, 0.35, p);
  const tiltBiasStrength = clamped <= 8 ? 0 : lerp(0.025, 0.18, clamp01((clamped - 8) / 52));

  const windIntervalMin = lerp(5.4, 1.55, p);
  const windIntervalMax = lerp(7.4, 2.65, p);
  const windStrength = lerp(0.36, 1.06, p) + (isChapterBoss ? 0.06 : 0);
  const extremeStormChance =
    clamped <= 4 ? 0 : clamp01(lerp(0.12, 0.74, (clamped - 4) / 56) + (isChapterBoss ? 0.12 : 0));
  const doubleGustChance =
    clamped <= 10 ? 0 : clamp01(lerp(0.14, 0.65, (clamped - 10) / 50) + (isChapterBoss ? 0.1 : 0));
  const telegraphDuration = lerp(1.18, 0.62, p);

  const crackIntervalMin = lerp(5.2, 1.5, p);
  const crackIntervalMax = lerp(6.8, 2.4, p);
  const crackImpulse = lerp(0.28, 0.84, p) + (isChapterBoss ? 0.05 : 0);
  const crackDamage = lerp(6, 13.8, p);

  // Safe balance limit: forgiving 1.0 in early levels, tightening down to 0.80 in master levels
  const safeBalanceLimit = clamped <= 10 ? 1.0 : lerp(0.98, 0.80, clamp01((clamped - 10) / 50));
  const centerBuoyancy = lerp(0.56, 0.16, p);
  const frostBoost = clamped <= 10 ? 0 : lerp(0.05, 0.32, clamp01((clamped - 10) / 50));
  const blizzardIntensity = clamp01(lerp(0.05, 1.0, pSmooth));

  // Slippery ice patches: occasional and gentle in early levels, more frequent & slicker in later levels
  const slipperyIntervalMin = lerp(9.5, 3.9, p);
  const slipperyIntervalMax = lerp(13.2, 5.9, p);
  const slipperyDuration = lerp(3.1, 4.8, p) + (isChapterBoss ? 0.4 : 0);
  const slipperyIntensity = clamp01(lerp(0.45, 0.97, p) + (isChapterBoss ? 0.03 : 0));

  const difficultyRating = Math.min(5, Math.max(1, Math.ceil((clamped / TOTAL_LEVELS) * 5)));
  const windPct = Math.round(windStrength * 100);
  const tolPct = Math.round(safeBalanceLimit * 100);
  const hazardSummary = isChapterBoss
    ? `Chapter Boss · Wind ${windPct}% · Balance Zone ${tolPct}%`
    : clamped <= 10
      ? `Gentle Breeze (${windPct}%) · Forgiving Balance`
      : clamped <= 20
        ? `Crosswinds (${windPct}%) · Faster Cracks`
        : clamped <= 30
          ? `Double Gusts · Slippery Glaze · Zone ${tolPct}%`
          : clamped <= 40
            ? `Aurora Gales (${windPct}%) · Slick Ice · Zone ${tolPct}%`
            : clamped <= 50
              ? `Blizzard Storms (${windPct}%) · Rapid Fractures`
              : `Master Tempest (${windPct}%) · Razor Zone ${tolPct}%`;

  return {
    level: clamped,
    name: ch.levelNames[localIdx] ?? `Glacier Trial ${clamped}`,
    chapter: ch.chapter,
    chapterName: ch.name,
    tier: ch.tier,
    atmosphere: ch.atmosphere,
    isChapterBoss,
    targetSeconds,
    targetScore,
    gravityScale,
    swellAmplitude,
    tiltBiasStrength,
    windIntervalMin,
    windIntervalMax,
    windStrength,
    extremeStormChance,
    doubleGustChance,
    telegraphDuration,
    crackIntervalMin,
    crackIntervalMax,
    crackImpulse,
    crackDamage,
    safeBalanceLimit,
    centerBuoyancy,
    frostBoost,
    blizzardIntensity,
    slipperyIntervalMin,
    slipperyIntervalMax,
    slipperyDuration,
    slipperyIntensity,
    difficultyRating,
    chapterAccent: ch.accent,
    hazardSummary,
  };
}

export const LEVEL_CATALOG: readonly LevelConfig[] = Array.from(
  { length: TOTAL_LEVELS },
  (_, i) => buildLevelConfig(i + 1),
);

export function getLevelConfig(level: number): LevelConfig {
  const idx = Math.max(0, Math.min(TOTAL_LEVELS - 1, Math.floor(level) - 1));
  return LEVEL_CATALOG[idx];
}

export function getChapterSpecs(): ReadonlyArray<{
  chapter: number;
  name: string;
  tier: LevelTier;
  atmosphere: LevelAtmosphere;
  accent: string;
  startLevel: number;
  endLevel: number;
}> {
  return CHAPTERS.map((c) => ({
    chapter: c.chapter,
    name: c.name,
    tier: c.tier,
    atmosphere: c.atmosphere,
    accent: c.accent,
    startLevel: (c.chapter - 1) * 10 + 1,
    endLevel: c.chapter * 10,
  }));
}
