import {
  HAT_CATALOG,
  type BlizzardLeaderboardEntry,
  type ControlSettings,
  type DailyLeaderboardEntry,
  type GameMode,
  type GraphicsQuality,
  type HatId,
  type LevelProgressData,
  type ProgressionState,
  type SoundpackId,
} from './types';
import { TOTAL_LEVELS } from './levels';
import {
  hydrateProgression,
  serializeProgression,
  type PersistedProgression,
} from './progression';
import { mergeDailyLeaderboard } from './dailyChill';
import { getUtf8ByteLength, ytPlayables } from './ytPlayables';

const memStore = new Map<string, unknown>();

const KEYS = {
  BEST_SCORE: 'frosty_best_score',
  BEST_SURVIVAL: 'frosty_best_survival',
  MUTED: 'frosty_muted',
  SOUNDPACK: 'frosty_soundpack_v1',
  MEME_FILTERS: 'frosty_meme_filters_v1',
  VOICE_ENABLED: 'frosty_voice_enabled',
  GRAPHICS_QUALITY: 'frosty_graphics_quality',
  CONTROL_SETTINGS: 'frosty_control_settings_v1',
  UNLOCKED_HATS: 'frosty_unlocked_hats',
  EQUIPPED_HAT: 'frosty_equipped_hat',
  ICE_CRYSTALS: 'frosty_ice_crystals_v1',
  PROGRESSION: 'frosty_progression_v1',
  LEVEL_PROGRESS: 'frosty_level_progress_v1',
  BLIZZARD_LEADERBOARD: 'frosty_blizzard_leaderboard_v1',
  DAILY_LEADERBOARD: 'frosty_daily_leaderboard_v1',
} as const;

const VALID_HAT_IDS = new Set<HatId>(HAT_CATALOG.map((h) => h.id));
const VALID_SOUNDPACKS = new Set<SoundpackId>(['classic', 'retro8bit', 'cartoon']);
const MAX_CLOUD_SAVE_BYTES = 2.5 * 1024 * 1024; // Safety margin below 3 MiB ytgame.game.saveData limit

interface PersistedDailyBoards {
  byDate: Record<string, DailyLeaderboardEntry[]>;
}

interface FrostyCloudPayload {
  v: 1;
  bestScore: number;
  bestSurvival: number;
  muted: boolean;
  soundpack: SoundpackId;
  memeFiltersEnabled: boolean;
  voiceEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  controlSettings: ControlSettings;
  unlockedHats: HatId[];
  equippedHat: HatId;
  iceCrystals: number;
  progression: PersistedProgression | null;
  levelProgress: LevelProgressData;
  blizzardLeaderboard: BlizzardLeaderboardEntry[];
  dailyLeaderboards: PersistedDailyBoards;
}

let cloudSaveInFlight = false;
let cloudSavePendingPayload: string | null = null;
let cloudHydrationDone = false;

interface PillowfortStorage {
  get<T>(key: string, defaultValue: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  onAutoSave?: (
    getter: () => Record<string, unknown>,
    options?: { intervalMs?: number },
  ) => () => void;
}

function getPillowfortStorage(): PillowfortStorage | undefined {
  if (ytPlayables.isInPlayablesEnv()) return undefined;
  return (window as unknown as { pillowfort?: { storage?: PillowfortStorage } }).pillowfort?.storage;
}

function readLocalFallback<T>(key: string, fallback: T): T {
  if (memStore.has(key)) {
    return memStore.get(key) as T;
  }
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        const parsed = JSON.parse(raw) as T;
        memStore.set(key, parsed);
        return parsed;
      }
    } catch {
      // Sandboxed iframe — use in-memory fallback
    }
  }
  return fallback;
}

function writeLocalFallback(key: string, value: unknown): void {
  memStore.set(key, value);
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore SecurityError in sandboxed iframes
    }
  }
}

function sanitizeUnlockedHats(raw: unknown): HatId[] {
  const out = new Set<HatId>(['icicle_crown']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_HAT_IDS.has(item as HatId)) {
        out.add(item as HatId);
      }
    }
  }
  return Array.from(out);
}

function sanitizeLevelProgress(raw: unknown): LevelProgressData {
  const defaults: LevelProgressData = {
    highestUnlockedLevel: 1,
    selectedLevel: 1,
    levelStars: {},
    gameMode: 'levels',
  };
  if (!raw || typeof raw !== 'object') return defaults;
  const r = raw as Partial<LevelProgressData>;
  const highest =
    typeof r.highestUnlockedLevel === 'number' && Number.isFinite(r.highestUnlockedLevel)
      ? Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(r.highestUnlockedLevel)))
      : 1;
  const selected =
    typeof r.selectedLevel === 'number' && Number.isFinite(r.selectedLevel)
      ? Math.max(1, Math.min(highest, Math.floor(r.selectedLevel)))
      : highest;
  const gameMode: GameMode =
    r.gameMode === 'endless' || r.gameMode === 'blizzard' || r.gameMode === 'daily'
      ? r.gameMode
      : 'levels';
  const levelStars: Record<number, number> = {};
  if (r.levelStars && typeof r.levelStars === 'object') {
    for (const [k, v] of Object.entries(r.levelStars)) {
      const lvl = Number(k);
      if (
        Number.isInteger(lvl) &&
        lvl >= 1 &&
        lvl <= TOTAL_LEVELS &&
        typeof v === 'number' &&
        Number.isFinite(v)
      ) {
        levelStars[lvl] = Math.max(1, Math.min(3, Math.floor(v)));
      }
    }
  }
  return {
    highestUnlockedLevel: highest,
    selectedLevel: selected,
    levelStars,
    gameMode,
  };
}

export function sanitizeBlizzardLeaderboard(raw: unknown): BlizzardLeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: BlizzardLeaderboardEntry[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<BlizzardLeaderboardEntry>;
    const score = typeof r.score === 'number' && Number.isFinite(r.score) ? Math.max(0, Math.floor(r.score)) : 0;
    const survivalSeconds =
      typeof r.survivalSeconds === 'number' && Number.isFinite(r.survivalSeconds)
        ? Math.max(0, Math.round(r.survivalSeconds * 10) / 10)
        : 0;
    if (score <= 0 && survivalSeconds <= 0) continue;
    const hatId: HatId =
      typeof r.hatId === 'string' && VALID_HAT_IDS.has(r.hatId as HatId)
        ? (r.hatId as HatId)
        : 'icicle_crown';
    const id =
      typeof r.id === 'string' && r.id.length > 0
        ? r.id
        : `bliz_${score}_${survivalSeconds}_${entries.length}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const dateKey = typeof r.dateKey === 'string' && r.dateKey.length > 0 ? r.dateKey : '';
    entries.push({ id, score, survivalSeconds, hatId, dateKey });
  }
  entries.sort((a, b) => b.score - a.score || b.survivalSeconds - a.survivalSeconds);
  return entries.slice(0, 5);
}

function sanitizeDailyPlayerEntries(raw: unknown, dateKey: string): DailyLeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: DailyLeaderboardEntry[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<DailyLeaderboardEntry>;
    if (!r.isPlayer) continue;
    const score =
      typeof r.score === 'number' && Number.isFinite(r.score) ? Math.max(0, Math.floor(r.score)) : 0;
    const survivalSeconds =
      typeof r.survivalSeconds === 'number' && Number.isFinite(r.survivalSeconds)
        ? Math.max(0, Math.round(r.survivalSeconds * 10) / 10)
        : 0;
    if (score <= 0 && survivalSeconds <= 0) continue;
    const hatId: HatId =
      typeof r.hatId === 'string' && VALID_HAT_IDS.has(r.hatId as HatId)
        ? (r.hatId as HatId)
        : 'icicle_crown';
    const id =
      typeof r.id === 'string' && r.id.length > 0
        ? r.id
        : `daily_${dateKey}_${score}_${entries.length}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    entries.push({
      id,
      name: typeof r.name === 'string' && r.name.trim().length > 0 ? r.name.trim().slice(0, 16) : 'YOU',
      score,
      survivalSeconds,
      hatId,
      isPlayer: true,
      dateKey,
    });
  }
  entries.sort((a, b) => b.score - a.score || b.survivalSeconds - a.survivalSeconds);
  return entries.slice(0, 5);
}

function sanitizeDailyBoards(raw: unknown): PersistedDailyBoards {
  if (!raw || typeof raw !== 'object') return { byDate: {} };
  const candidate = (raw as Partial<PersistedDailyBoards>).byDate;
  if (!candidate || typeof candidate !== 'object') return { byDate: {} };
  const dateKeys = Object.keys(candidate).sort().slice(-7);
  const pruned: Record<string, DailyLeaderboardEntry[]> = {};
  for (const dk of dateKeys) {
    pruned[dk] = sanitizeDailyPlayerEntries(candidate[dk], dk);
  }
  return { byDate: pruned };
}

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  sensitivity: 1.0,
  deadzone: 0.06,
  liveChatEnabled: true,
};

export function sanitizeControlSettings(raw: unknown): ControlSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_CONTROL_SETTINGS };
  }
  const r = raw as Partial<ControlSettings>;
  const sensitivity =
    typeof r.sensitivity === 'number' && Number.isFinite(r.sensitivity)
      ? Math.round(Math.max(0.5, Math.min(2.0, r.sensitivity)) * 20) / 20
      : DEFAULT_CONTROL_SETTINGS.sensitivity;
  const deadzone =
    typeof r.deadzone === 'number' && Number.isFinite(r.deadzone)
      ? Math.round(Math.max(0.0, Math.min(0.25, r.deadzone)) * 100) / 100
      : DEFAULT_CONTROL_SETTINGS.deadzone;
  const liveChatEnabled =
    typeof r.liveChatEnabled === 'boolean'
      ? r.liveChatEnabled
      : DEFAULT_CONTROL_SETTINGS.liveChatEnabled;
  return { sensitivity, deadzone, liveChatEnabled };
}

function buildCloudPayload(): FrostyCloudPayload {
  const bestScoreRaw = readLocalFallback<number>(KEYS.BEST_SCORE, 0);
  const bestSurvRaw = readLocalFallback<number>(KEYS.BEST_SURVIVAL, 0);
  const unlockedHats = sanitizeUnlockedHats(readLocalFallback<HatId[]>(KEYS.UNLOCKED_HATS, ['icicle_crown']));
  const rawEquipped = readLocalFallback<HatId>(KEYS.EQUIPPED_HAT, 'icicle_crown');
  const equippedHat = unlockedHats.includes(rawEquipped) ? rawEquipped : 'icicle_crown';
  const crystalsRaw = readLocalFallback<number>(KEYS.ICE_CRYSTALS, 0);
  const soundpackRaw = readLocalFallback<string>(KEYS.SOUNDPACK, 'classic');
  const qualityRaw = readLocalFallback<string>(KEYS.GRAPHICS_QUALITY, 'ultra8k');
  const progRaw = readLocalFallback<PersistedProgression | null>(KEYS.PROGRESSION, null);

  return {
    v: 1,
    bestScore: typeof bestScoreRaw === 'number' && Number.isFinite(bestScoreRaw) ? Math.max(0, Math.floor(bestScoreRaw)) : 0,
    bestSurvival:
      typeof bestSurvRaw === 'number' && Number.isFinite(bestSurvRaw)
        ? Math.max(0, Math.round(bestSurvRaw * 10) / 10)
        : 0,
    muted: Boolean(readLocalFallback<boolean>(KEYS.MUTED, false)),
    soundpack: VALID_SOUNDPACKS.has(soundpackRaw as SoundpackId) ? (soundpackRaw as SoundpackId) : 'classic',
    memeFiltersEnabled: readLocalFallback<boolean>(KEYS.MEME_FILTERS, true) !== false,
    voiceEnabled: readLocalFallback<boolean>(KEYS.VOICE_ENABLED, true) !== false,
    graphicsQuality: qualityRaw === 'high' ? 'high' : 'ultra8k',
    controlSettings: sanitizeControlSettings(readLocalFallback<Partial<ControlSettings> | null>(KEYS.CONTROL_SETTINGS, null)),
    unlockedHats,
    equippedHat,
    iceCrystals: typeof crystalsRaw === 'number' && Number.isFinite(crystalsRaw) ? Math.max(0, Math.floor(crystalsRaw)) : 0,
    progression: progRaw && typeof progRaw === 'object' ? progRaw : null,
    levelProgress: sanitizeLevelProgress(readLocalFallback<LevelProgressData | null>(KEYS.LEVEL_PROGRESS, null)),
    blizzardLeaderboard: sanitizeBlizzardLeaderboard(readLocalFallback<BlizzardLeaderboardEntry[]>(KEYS.BLIZZARD_LEADERBOARD, [])),
    dailyLeaderboards: sanitizeDailyBoards(readLocalFallback<PersistedDailyBoards | null>(KEYS.DAILY_LEADERBOARD, null)),
  };
}

function buildCloudSaveString(): string {
  const payload = buildCloudPayload();
  let serialized = JSON.stringify(payload);
  if (getUtf8ByteLength(serialized) > MAX_CLOUD_SAVE_BYTES) {
    const trimmed: FrostyCloudPayload = {
      ...payload,
      blizzardLeaderboard: payload.blizzardLeaderboard.slice(0, 3),
      dailyLeaderboards: { byDate: {} },
    };
    serialized = JSON.stringify(trimmed);
  }
  return serialized;
}

async function flushCloudSaveString(serialized: string): Promise<void> {
  if (cloudSaveInFlight) {
    cloudSavePendingPayload = serialized;
    return;
  }
  cloudSaveInFlight = true;
  try {
    let next: string | null = serialized;
    while (next !== null) {
      cloudSavePendingPayload = null;
      await ytPlayables.saveData(next);
      next = cloudSavePendingPayload;
    }
  } catch {
    ytPlayables.logWarning();
  } finally {
    cloudSaveInFlight = false;
  }
}

function triggerCloudSaveIfSdkPresent(): void {
  if (!cloudHydrationDone && ytPlayables.isInPlayablesEnv()) {
    return;
  }
  if (ytPlayables.isSdkPresent()) {
    void flushCloudSaveString(buildCloudSaveString());
  }
}

export async function flushCloudSaveNow(): Promise<void> {
  if (ytPlayables.isSdkPresent()) {
    await flushCloudSaveString(buildCloudSaveString());
  }
}

function applyCloudSaveObject(raw: unknown): void {
  if (!raw || typeof raw !== 'object') return;
  const obj = raw as Partial<FrostyCloudPayload>;
  if (typeof obj.bestScore === 'number' && Number.isFinite(obj.bestScore)) {
    memStore.set(KEYS.BEST_SCORE, Math.max(0, Math.floor(obj.bestScore)));
  }
  if (typeof obj.bestSurvival === 'number' && Number.isFinite(obj.bestSurvival)) {
    memStore.set(KEYS.BEST_SURVIVAL, Math.max(0, Math.round(obj.bestSurvival * 10) / 10));
  }
  if (typeof obj.muted === 'boolean') {
    memStore.set(KEYS.MUTED, obj.muted);
  }
  if (typeof obj.soundpack === 'string' && VALID_SOUNDPACKS.has(obj.soundpack as SoundpackId)) {
    memStore.set(KEYS.SOUNDPACK, obj.soundpack);
  }
  if (typeof obj.memeFiltersEnabled === 'boolean') {
    memStore.set(KEYS.MEME_FILTERS, obj.memeFiltersEnabled);
  }
  if (typeof obj.voiceEnabled === 'boolean') {
    memStore.set(KEYS.VOICE_ENABLED, obj.voiceEnabled);
  }
  if (obj.graphicsQuality === 'high' || obj.graphicsQuality === 'ultra8k') {
    memStore.set(KEYS.GRAPHICS_QUALITY, obj.graphicsQuality);
  }
  if (obj.controlSettings) {
    memStore.set(KEYS.CONTROL_SETTINGS, sanitizeControlSettings(obj.controlSettings));
  }
  if (Array.isArray(obj.unlockedHats)) {
    const hats = sanitizeUnlockedHats(obj.unlockedHats);
    memStore.set(KEYS.UNLOCKED_HATS, hats);
    if (typeof obj.equippedHat === 'string' && hats.includes(obj.equippedHat as HatId)) {
      memStore.set(KEYS.EQUIPPED_HAT, obj.equippedHat);
    }
  } else if (typeof obj.equippedHat === 'string' && VALID_HAT_IDS.has(obj.equippedHat as HatId)) {
    memStore.set(KEYS.EQUIPPED_HAT, obj.equippedHat);
  }
  if (typeof obj.iceCrystals === 'number' && Number.isFinite(obj.iceCrystals)) {
    memStore.set(KEYS.ICE_CRYSTALS, Math.max(0, Math.floor(obj.iceCrystals)));
  }
  if (obj.progression && typeof obj.progression === 'object') {
    memStore.set(KEYS.PROGRESSION, obj.progression);
  }
  if (obj.levelProgress) {
    memStore.set(KEYS.LEVEL_PROGRESS, sanitizeLevelProgress(obj.levelProgress));
  }
  if (Array.isArray(obj.blizzardLeaderboard)) {
    memStore.set(KEYS.BLIZZARD_LEADERBOARD, sanitizeBlizzardLeaderboard(obj.blizzardLeaderboard));
  }
  if (obj.dailyLeaderboards) {
    memStore.set(KEYS.DAILY_LEADERBOARD, sanitizeDailyBoards(obj.dailyLeaderboards));
  }
}

/**
 * Hydrates all game progress from ytgame.game.loadData() when running in
 * YouTube Playables or the Test Suite.
 */
export async function hydrateCloudSave(): Promise<void> {
  const sdkRaw = await ytPlayables.loadData();
  if (sdkRaw) {
    try {
      applyCloudSaveObject(JSON.parse(sdkRaw) as unknown);
    } catch {
      ytPlayables.logWarning();
    }
  }
  cloudHydrationDone = true;
}

export async function loadBestScore(): Promise<number> {
  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<number>(KEYS.BEST_SCORE, 0),
        new Promise<number>((resolve) => setTimeout(() => resolve(0), 600)),
      ]);
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        const localVal = readLocalFallback<number>(KEYS.BEST_SCORE, 0);
        return Math.max(Math.floor(val), typeof localVal === 'number' && Number.isFinite(localVal) ? Math.floor(localVal) : 0);
      }
    } catch {
      // Fallback below
    }
  }
  const localVal = readLocalFallback<number>(KEYS.BEST_SCORE, 0);
  return typeof localVal === 'number' && Number.isFinite(localVal) ? Math.max(0, Math.floor(localVal)) : 0;
}

export function saveBestScore(score: number): void {
  const clean = Math.max(0, Math.floor(score));
  writeLocalFallback(KEYS.BEST_SCORE, clean);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.BEST_SCORE, clean).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadBestSurvival(): Promise<number> {
  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<number>(KEYS.BEST_SURVIVAL, 0),
        new Promise<number>((resolve) => setTimeout(() => resolve(0), 500)),
      ]);
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        return val;
      }
    } catch {
      // Fallback below
    }
  }
  const localVal = readLocalFallback<number>(KEYS.BEST_SURVIVAL, 0);
  return typeof localVal === 'number' && Number.isFinite(localVal) && localVal >= 0 ? localVal : 0;
}

export function saveBestSurvival(seconds: number): void {
  const clean = Math.max(0, Math.round(seconds * 10) / 10);
  writeLocalFallback(KEYS.BEST_SURVIVAL, clean);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.BEST_SURVIVAL, clean).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadHatProgress(): Promise<{
  unlockedHats: HatId[];
  equippedHat: HatId;
}> {
  let rawUnlocked: unknown = readLocalFallback<HatId[]>(KEYS.UNLOCKED_HATS, ['icicle_crown']);
  let rawEquipped: unknown = readLocalFallback<HatId>(KEYS.EQUIPPED_HAT, 'icicle_crown');

  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const [sUnlocked, sEquipped] = await Promise.race([
        Promise.all([
          storage.get<HatId[]>(KEYS.UNLOCKED_HATS, ['icicle_crown']),
          storage.get<HatId>(KEYS.EQUIPPED_HAT, 'icicle_crown'),
        ]),
        new Promise<[null, null]>((resolve) => setTimeout(() => resolve([null, null]), 500)),
      ]);
      if (Array.isArray(sUnlocked) && sUnlocked.length > 0) {
        rawUnlocked = [...(Array.isArray(rawUnlocked) ? rawUnlocked : []), ...sUnlocked];
      }
      if (typeof sEquipped === 'string' && VALID_HAT_IDS.has(sEquipped as HatId)) {
        rawEquipped = sEquipped;
      }
    } catch {
      // Keep local fallback
    }
  }

  const unlockedHats = sanitizeUnlockedHats(rawUnlocked);
  const candidate =
    typeof rawEquipped === 'string' && VALID_HAT_IDS.has(rawEquipped as HatId)
      ? (rawEquipped as HatId)
      : 'icicle_crown';
  const equippedHat = unlockedHats.includes(candidate) ? candidate : 'icicle_crown';
  return { unlockedHats, equippedHat };
}

export function saveHatProgress(unlockedHats: HatId[], equippedHat: HatId): void {
  const cleanUnlocked = sanitizeUnlockedHats(unlockedHats);
  const cleanEquipped = cleanUnlocked.includes(equippedHat) ? equippedHat : 'icicle_crown';
  writeLocalFallback(KEYS.UNLOCKED_HATS, cleanUnlocked);
  writeLocalFallback(KEYS.EQUIPPED_HAT, cleanEquipped);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.UNLOCKED_HATS, cleanUnlocked).catch(() => {});
    storage.set(KEYS.EQUIPPED_HAT, cleanEquipped).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadProgression(unlockedHats: HatId[]): Promise<ProgressionState> {
  const localRaw = readLocalFallback<PersistedProgression | null>(KEYS.PROGRESSION, null);
  let chosen: unknown = localRaw;

  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const remoteRaw = await Promise.race([
        storage.get<PersistedProgression | null>(KEYS.PROGRESSION, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (remoteRaw && typeof remoteRaw === 'object') {
        chosen = remoteRaw;
      }
    } catch {
      // Keep local fallback
    }
  }

  return hydrateProgression(chosen, unlockedHats);
}

export function saveProgression(prog: ProgressionState): void {
  const payload = serializeProgression(prog);
  writeLocalFallback(KEYS.PROGRESSION, payload);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.PROGRESSION, payload).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadMutedSetting(): Promise<boolean> {
  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<boolean>(KEYS.MUTED, false),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 400)),
      ]);
      return Boolean(val);
    } catch {
      return false;
    }
  }
  return Boolean(readLocalFallback<boolean>(KEYS.MUTED, false));
}

export function saveMutedSetting(muted: boolean): void {
  writeLocalFallback(KEYS.MUTED, Boolean(muted));
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.MUTED, Boolean(muted)).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadVoiceEnabledSetting(): Promise<boolean> {
  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<boolean>(KEYS.VOICE_ENABLED, true),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 400)),
      ]);
      return val !== false;
    } catch {
      return true;
    }
  }
  return readLocalFallback<boolean>(KEYS.VOICE_ENABLED, true) !== false;
}

export function saveVoiceEnabledSetting(enabled: boolean): void {
  writeLocalFallback(KEYS.VOICE_ENABLED, Boolean(enabled));
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.VOICE_ENABLED, Boolean(enabled)).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadGraphicsQuality(): Promise<GraphicsQuality> {
  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<string>(KEYS.GRAPHICS_QUALITY, 'ultra8k'),
        new Promise<string>((resolve) => setTimeout(() => resolve('ultra8k'), 400)),
      ]);
      if (val === 'high' || val === 'ultra8k') {
        return val;
      }
    } catch {
      // Fallback below
    }
  }
  const localVal = readLocalFallback<string>(KEYS.GRAPHICS_QUALITY, 'ultra8k');
  return localVal === 'high' ? 'high' : 'ultra8k';
}

export function saveGraphicsQuality(quality: GraphicsQuality): void {
  const clean: GraphicsQuality = quality === 'high' ? 'high' : 'ultra8k';
  writeLocalFallback(KEYS.GRAPHICS_QUALITY, clean);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.GRAPHICS_QUALITY, clean).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadLevelProgress(): Promise<LevelProgressData> {
  const localRaw = readLocalFallback<LevelProgressData | null>(KEYS.LEVEL_PROGRESS, null);
  let chosen: unknown = localRaw;

  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const remoteRaw = await Promise.race([
        storage.get<LevelProgressData | null>(KEYS.LEVEL_PROGRESS, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (remoteRaw && typeof remoteRaw === 'object') {
        const remote = sanitizeLevelProgress(remoteRaw);
        const local = sanitizeLevelProgress(localRaw);
        const mergedStars: Record<number, number> = { ...local.levelStars };
        for (const [k, v] of Object.entries(remote.levelStars)) {
          const lvl = Number(k);
          mergedStars[lvl] = Math.max(mergedStars[lvl] ?? 0, v);
        }
        chosen = {
          highestUnlockedLevel: Math.max(remote.highestUnlockedLevel, local.highestUnlockedLevel),
          selectedLevel: remote.selectedLevel,
          levelStars: mergedStars,
          gameMode: remote.gameMode,
        };
      }
    } catch {
      // Keep local fallback
    }
  }

  return sanitizeLevelProgress(chosen);
}

export function saveLevelProgress(data: LevelProgressData): void {
  const clean = sanitizeLevelProgress(data);
  writeLocalFallback(KEYS.LEVEL_PROGRESS, clean);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.LEVEL_PROGRESS, clean).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadBlizzardLeaderboard(): Promise<BlizzardLeaderboardEntry[]> {
  const localRaw = readLocalFallback<BlizzardLeaderboardEntry[]>(KEYS.BLIZZARD_LEADERBOARD, []);
  let merged = sanitizeBlizzardLeaderboard(localRaw);

  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const remoteRaw = await Promise.race([
        storage.get<BlizzardLeaderboardEntry[]>(KEYS.BLIZZARD_LEADERBOARD, []),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (Array.isArray(remoteRaw) && remoteRaw.length > 0) {
        merged = sanitizeBlizzardLeaderboard([...merged, ...remoteRaw]);
      }
    } catch {
      // Keep local fallback
    }
  }
  return merged;
}

export function saveBlizzardLeaderboard(entries: BlizzardLeaderboardEntry[]): void {
  const clean = sanitizeBlizzardLeaderboard(entries);
  writeLocalFallback(KEYS.BLIZZARD_LEADERBOARD, clean);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.BLIZZARD_LEADERBOARD, clean).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadSoundpack(): Promise<SoundpackId> {
  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<string>(KEYS.SOUNDPACK, 'classic'),
        new Promise<string>((resolve) => setTimeout(() => resolve('classic'), 400)),
      ]);
      if (typeof val === 'string' && VALID_SOUNDPACKS.has(val as SoundpackId)) {
        return val as SoundpackId;
      }
    } catch {
      // Fallback below
    }
  }
  const localVal = readLocalFallback<string>(KEYS.SOUNDPACK, 'classic');
  return typeof localVal === 'string' && VALID_SOUNDPACKS.has(localVal as SoundpackId)
    ? (localVal as SoundpackId)
    : 'classic';
}

export function saveSoundpack(pack: SoundpackId): void {
  const clean: SoundpackId = VALID_SOUNDPACKS.has(pack) ? pack : 'classic';
  writeLocalFallback(KEYS.SOUNDPACK, clean);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.SOUNDPACK, clean).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadMemeFiltersEnabled(): Promise<boolean> {
  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<boolean>(KEYS.MEME_FILTERS, true),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 400)),
      ]);
      return val !== false;
    } catch {
      return true;
    }
  }
  return readLocalFallback<boolean>(KEYS.MEME_FILTERS, true) !== false;
}

export function saveMemeFiltersEnabled(enabled: boolean): void {
  writeLocalFallback(KEYS.MEME_FILTERS, Boolean(enabled));
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.MEME_FILTERS, Boolean(enabled)).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadDailyLeaderboard(dateKey: string): Promise<DailyLeaderboardEntry[]> {
  const localBoard = readLocalFallback<PersistedDailyBoards | null>(KEYS.DAILY_LEADERBOARD, null);
  let playerEntries = sanitizeDailyPlayerEntries(localBoard?.byDate?.[dateKey], dateKey);

  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const remoteBoard = await Promise.race([
        storage.get<PersistedDailyBoards | null>(KEYS.DAILY_LEADERBOARD, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      if (remoteBoard?.byDate?.[dateKey]) {
        const remoteEntries = sanitizeDailyPlayerEntries(remoteBoard.byDate[dateKey], dateKey);
        playerEntries = sanitizeDailyPlayerEntries([...playerEntries, ...remoteEntries], dateKey);
      }
    } catch {
      // Keep local fallback
    }
  }
  return mergeDailyLeaderboard(dateKey, playerEntries);
}

export function saveDailyLeaderboard(dateKey: string, entries: DailyLeaderboardEntry[]): void {
  const existing = readLocalFallback<PersistedDailyBoards | null>(KEYS.DAILY_LEADERBOARD, null);
  const byDate: Record<string, DailyLeaderboardEntry[]> =
    existing?.byDate && typeof existing.byDate === 'object' ? { ...existing.byDate } : {};
  const playerOnly = sanitizeDailyPlayerEntries(entries, dateKey);
  byDate[dateKey] = playerOnly;
  const payload = sanitizeDailyBoards({ byDate });
  writeLocalFallback(KEYS.DAILY_LEADERBOARD, payload);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.DAILY_LEADERBOARD, payload).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadControlSettings(): Promise<ControlSettings> {
  const localRaw = readLocalFallback<Partial<ControlSettings> | null>(KEYS.CONTROL_SETTINGS, null);
  let chosen: unknown = localRaw;

  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const remoteRaw = await Promise.race([
        storage.get<Partial<ControlSettings> | null>(KEYS.CONTROL_SETTINGS, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 400)),
      ]);
      if (remoteRaw && typeof remoteRaw === 'object') {
        chosen = remoteRaw;
      }
    } catch {
      // Keep local fallback
    }
  }

  return sanitizeControlSettings(chosen);
}

export function saveControlSettings(settings: ControlSettings): void {
  const clean = sanitizeControlSettings(settings);
  writeLocalFallback(KEYS.CONTROL_SETTINGS, clean);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.CONTROL_SETTINGS, clean).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export async function loadIceCrystals(): Promise<number> {
  const localVal = readLocalFallback<number>(KEYS.ICE_CRYSTALS, 0);
  const cleanLocal =
    typeof localVal === 'number' && Number.isFinite(localVal) && localVal >= 0
      ? Math.floor(localVal)
      : 0;
  const storage = getPillowfortStorage();
  if (storage) {
    try {
      const val = await Promise.race([
        storage.get<number>(KEYS.ICE_CRYSTALS, cleanLocal),
        new Promise<number>((resolve) => setTimeout(() => resolve(cleanLocal), 500)),
      ]);
      if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
        return Math.floor(val);
      }
    } catch {
      // Fallback below
    }
  }
  return cleanLocal;
}

export function saveIceCrystals(amount: number): void {
  const clean = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  writeLocalFallback(KEYS.ICE_CRYSTALS, clean);
  const storage = getPillowfortStorage();
  if (storage) {
    storage.set(KEYS.ICE_CRYSTALS, clean).catch(() => {});
  }
  triggerCloudSaveIfSdkPresent();
}

export function registerAutoSave(getSnapshot: () => {
  bestScore: number;
  bestSurvival: number;
  unlockedHats: HatId[];
  equippedHat: HatId;
  iceCrystals: number;
  progression: ProgressionState;
  levelProgress: LevelProgressData;
  blizzardLeaderboard: BlizzardLeaderboardEntry[];
  soundpack: SoundpackId;
  memeFiltersEnabled: boolean;
  controlSettings: ControlSettings;
}): () => void {
  const storage = getPillowfortStorage();
  if (!storage?.onAutoSave) return () => {};
  return storage.onAutoSave(
    () => {
      const snap = getSnapshot();
      return {
        [KEYS.BEST_SCORE]: Math.max(0, Math.floor(snap.bestScore)),
        [KEYS.BEST_SURVIVAL]: Math.max(0, Math.round(snap.bestSurvival * 10) / 10),
        [KEYS.UNLOCKED_HATS]: sanitizeUnlockedHats(snap.unlockedHats),
        [KEYS.EQUIPPED_HAT]: snap.equippedHat,
        [KEYS.ICE_CRYSTALS]: Math.max(0, Math.floor(snap.iceCrystals)),
        [KEYS.PROGRESSION]: serializeProgression(snap.progression),
        [KEYS.LEVEL_PROGRESS]: sanitizeLevelProgress(snap.levelProgress),
        [KEYS.BLIZZARD_LEADERBOARD]: sanitizeBlizzardLeaderboard(snap.blizzardLeaderboard),
        [KEYS.SOUNDPACK]: snap.soundpack,
        [KEYS.MEME_FILTERS]: Boolean(snap.memeFiltersEnabled),
        [KEYS.CONTROL_SETTINGS]: sanitizeControlSettings(snap.controlSettings),
      };
    },
    { intervalMs: 12000 },
  );
}
