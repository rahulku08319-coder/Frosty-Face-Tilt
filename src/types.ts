export type GameScreen = 'title' | 'playing' | 'levelcomplete' | 'gameover';

export type GameMode = 'levels' | 'endless' | 'blizzard' | 'daily';

export type SoundpackId = 'classic' | 'retro8bit' | 'cartoon';

export interface SoundpackConfig {
  id: SoundpackId;
  name: string;
  shortName: string;
  icon: string;
  description: string;
}

export const SOUNDPACK_CATALOG: readonly SoundpackConfig[] = [
  {
    id: 'classic',
    name: 'Classic Winter',
    shortName: 'Winter',
    icon: '❄️',
    description: 'Icy groans, arctic wind & lake splashes',
  },
  {
    id: 'retro8bit',
    name: 'Retro 8-Bit Arcade',
    shortName: '8-Bit',
    icon: '👾',
    description: 'Chiptune square waves & arcade bleeps',
  },
  {
    id: 'cartoon',
    name: 'Goofy Cartoon',
    shortName: 'Cartoon',
    icon: '🎺',
    description: 'Boings, slide whistles, honks & splats',
  },
] as const;

export type MemeFilterId = 'none' | 'floating_tears' | 'laser_eyes' | 'epic_sunglasses';

export type DailyWindModifierId =
  | 'double_gusts'
  | 'crosswind_reversals'
  | 'slippery_squalls'
  | 'hyper_gales';

export interface DailyWindModifierConfig {
  id: DailyWindModifierId;
  name: string;
  shortName: string;
  badge: string;
  description: string;
  scoreMultiplier: number;
}

export interface DailyChallengeSeedConfig {
  dateKey: string;
  seedNumber: number;
  seedCode: string;
  title: string;
  modifier: DailyWindModifierConfig;
  atmosphere: LevelAtmosphere;
  scoreMultiplier: number;
}

export interface DailyLeaderboardEntry {
  id: string;
  name: string;
  score: number;
  survivalSeconds: number;
  hatId: HatId;
  isPlayer: boolean;
  dateKey: string;
}

export interface BlizzardLeaderboardEntry {
  id: string;
  score: number;
  survivalSeconds: number;
  hatId: HatId;
  dateKey: string;
}

export interface FrostShakeState {
  active: boolean;
  crystalsRemaining: number;
  crystalsTotal: number;
  timeLeft: number;
  maxTime: number;
  progress: number;
  bonusEarned: number;
  completed: boolean;
  justShatteredTimer: number;
  shakeImpulse: number;
}

export interface ControlSettings {
  /** Tilt steering sensitivity multiplier in [0.5, 2.0], default 1.0 */
  sensitivity: number;
  /** Center deadzone in [0.0, 0.25], default 0.06 */
  deadzone: number;
  /** Whether the side scrolling live stream chat overlay is enabled */
  liveChatEnabled: boolean;
}

export type RaiderPhase = 'approaching' | 'waddling' | 'bumping' | 'sliding_off';

export interface PenguinRaider {
  id: number;
  side: -1 | 1;
  /** Normalized floe X position (-1..1 is on floe, beyond is water/bank) */
  x: number;
  /** Floe-local Z position (-2.6 forward to 0.1 near player's boots) */
  z: number;
  targetX: number;
  phase: RaiderPhase;
  timer: number;
  duration: number;
  weight: number;
  snatchedItem: boolean;
  splashed: boolean;
}

export interface PenguinRaidState {
  active: boolean;
  raiders: PenguinRaider[];
  netTorque: number;
  bumpImpulse: number;
  snatchTimer: number;
  totalRaidsSurvived: number;
}

export type LiveChatEvent =
  | 'start'
  | 'wobble'
  | 'crack'
  | 'wind_gust'
  | 'wind_survived'
  | 'extreme_storm'
  | 'slippery'
  | 'penguin_raid'
  | 'penguin_bump'
  | 'penguin_survived'
  | 'frost_shake'
  | 'frost_clear'
  | 'clutch_save'
  | 'level_clear'
  | 'fall'
  | 'ambient'
  | 'meme_airhorn'
  | 'meme_bruh'
  | 'meme_vine_boom';

export type MemeSoundId = 'airhorn' | 'bruh' | 'vine_boom';

export interface MemeSoundboardState {
  clutchPromptTimer: number;
  lastTriggered: MemeSoundId | null;
  lastTriggeredTimer: number;
  totalTriggersRun: number;
}

export type LevelTier = 'early' | 'mid' | 'high' | 'master';

export type LevelAtmosphere = 'sunny' | 'crisp' | 'twilight' | 'aurora' | 'blizzard' | 'vortex';

export interface LevelConfig {
  level: number;
  name: string;
  chapter: number;
  chapterName: string;
  tier: LevelTier;
  atmosphere: LevelAtmosphere;
  isChapterBoss: boolean;
  targetSeconds: number;
  targetScore: number;
  gravityScale: number;
  swellAmplitude: number;
  tiltBiasStrength: number;
  windIntervalMin: number;
  windIntervalMax: number;
  windStrength: number;
  extremeStormChance: number;
  doubleGustChance: number;
  telegraphDuration: number;
  crackIntervalMin: number;
  crackIntervalMax: number;
  crackImpulse: number;
  crackDamage: number;
  safeBalanceLimit: number;
  centerBuoyancy: number;
  frostBoost: number;
  blizzardIntensity: number;
  slipperyIntervalMin: number;
  slipperyIntervalMax: number;
  slipperyDuration: number;
  slipperyIntensity: number;
  /** 1..5 difficulty tier pips for clear UI feedback */
  difficultyRating: number;
  /** Accent hex color matching the chapter's arctic atmosphere */
  chapterAccent: string;
  /** Short English hazard summary for level preview cards */
  hazardSummary: string;
}

export interface LevelProgressData {
  highestUnlockedLevel: number;
  selectedLevel: number;
  levelStars: Record<number, number>;
  gameMode: GameMode;
}

export type HatId =
  | 'icicle_crown'
  | 'wool_beanie'
  | 'viking_helmet'
  | 'top_hat'
  | 'propeller_cap';

export interface HatConfig {
  id: HatId;
  name: string;
  shortName: string;
  description: string;
  price: number;
  unlockScore: number;
  unlockSeconds: number;
  requirementLabel: string;
}

export const HAT_CATALOG: readonly HatConfig[] = [
  {
    id: 'icicle_crown',
    name: 'Frozen Icicle Crown',
    shortName: 'Icicle Crown',
    description: 'Sparkling glacial crown for true frost royalty.',
    price: 0,
    unlockScore: 0,
    unlockSeconds: 0,
    requirementLabel: 'Starter Hat',
  },
  {
    id: 'wool_beanie',
    name: 'Warm Wool Beanie',
    shortName: 'Wool Beanie',
    description: 'Cozy knit dome with a wildly bouncing pom-pom.',
    price: 15,
    unlockScore: 1000,
    unlockSeconds: 15,
    requirementLabel: '15 Crystals or 1,000 pts',
  },
  {
    id: 'viking_helmet',
    name: 'Viking Helmet',
    shortName: 'Viking Helmet',
    description: 'Horned Norse steel helm built for arctic gales.',
    price: 35,
    unlockScore: 2500,
    unlockSeconds: 30,
    requirementLabel: '35 Crystals or 2,500 pts',
  },
  {
    id: 'top_hat',
    name: 'Fancy Top Hat',
    shortName: 'Top Hat',
    description: 'Dapper silk topper with a gleaming crimson ribbon.',
    price: 55,
    unlockScore: 0,
    unlockSeconds: 0,
    requirementLabel: '55 Ice Crystals',
  },
  {
    id: 'propeller_cap',
    name: 'Propeller Cap',
    shortName: 'Propeller Cap',
    description: 'Rainbow beanie with a turbo-spinning propeller!',
    price: 80,
    unlockScore: 0,
    unlockSeconds: 0,
    requirementLabel: '80 Ice Crystals',
  },
] as const;

export type BadgeId =
  | 'storm_icicle_crown'
  | 'storm_wool_beanie'
  | 'storm_viking_helmet'
  | 'hat_trifecta'
  | 'clutch_saviour'
  | 'extreme_save'
  | 'daily_champ'
  | 'streak_3';

export interface BadgeConfig {
  id: BadgeId;
  name: string;
  description: string;
  category: 'storm' | 'skill' | 'streak';
  accent: string;
}

export const BADGE_CATALOG: readonly BadgeConfig[] = [
  {
    id: 'storm_icicle_crown',
    name: 'Icicle Gale Master',
    description: 'Survive an Extreme Windstorm wearing the Frozen Icicle Crown.',
    category: 'storm',
    accent: '#38bdf8',
  },
  {
    id: 'storm_wool_beanie',
    name: 'Cozy Storm Rider',
    description: 'Survive an Extreme Windstorm wearing the Warm Wool Beanie.',
    category: 'storm',
    accent: '#f97316',
  },
  {
    id: 'storm_viking_helmet',
    name: 'Norse Gale Legend',
    description: 'Survive an Extreme Windstorm wearing the Viking Helmet.',
    category: 'storm',
    accent: '#f59e0b',
  },
  {
    id: 'hat_trifecta',
    name: 'Arctic Fashionista',
    description: 'Survive an Extreme Windstorm with all 3 hats equipped.',
    category: 'storm',
    accent: '#a855f7',
  },
  {
    id: 'extreme_save',
    name: 'Miracle Balance',
    description: 'Recover to centre from an extreme tilt (82%+ edge lean).',
    category: 'skill',
    accent: '#22c55e',
  },
  {
    id: 'clutch_saviour',
    name: 'Edge of the Abyss',
    description: 'Pull off 3 Clutch Saves in a single run.',
    category: 'skill',
    accent: '#eab308',
  },
  {
    id: 'daily_champ',
    name: 'Daily Challenger',
    description: 'Complete a Daily Streak Challenge.',
    category: 'streak',
    accent: '#ec4899',
  },
  {
    id: 'streak_3',
    name: '3-Day Frost Streak',
    description: 'Reach a 3-day consecutive play streak.',
    category: 'streak',
    accent: '#ef4444',
  },
] as const;

export type DailyChallengeKind =
  | 'survive_extreme_storm_hat'
  | 'score_with_hat'
  | 'clutch_saves'
  | 'survive_seconds';

export interface DailyChallengeDef {
  id: string;
  dateKey: string;
  kind: DailyChallengeKind;
  title: string;
  description: string;
  target: number;
  requiredHat: HatId | null;
  rewardBonus: number;
}

export interface ProgressionState {
  currentStreak: number;
  bestStreak: number;
  lastPlayedDate: string | null;
  lastChallengeCompletedDate: string | null;
  totalDailyCompleted: number;
  dailyProgress: number;
  dailyCompletedToday: boolean;
  dailyChallenge: DailyChallengeDef;
  unlockedBadges: BadgeId[];
  stormsSurvivedByHat: Record<HatId, number>;
}

export interface ToastNotice {
  id: number;
  eyebrow: string;
  title: string;
  detail: string;
  kind: 'badge' | 'daily' | 'streak';
}

export type PenguinMood = 'waddle' | 'cheer' | 'gasp' | 'tumble';

export type ReactionMood =
  | 'chill'
  | 'relieved'
  | 'focused'
  | 'nervous'
  | 'panicked'
  | 'shocked'
  | 'splashed'
  | 'clutch';

export interface CrackRecord {
  id: number;
  side: -1 | 1;
  angleOffset: number;
  severity: number;
  age: number;
}

export type WindPhase = 'calm' | 'telegraph' | 'gust' | 'subsiding';

export interface PlayerState {
  /** Normalized balance angle in [-1, 1]; |tilt| >= safeBalanceLimit means falling into water */
  tilt: number;
  /** Angular velocity (units / sec) */
  tiltVel: number;
  /** Current combined player steering input in [-1, 1] */
  steerInput: number;
  /** Safe balance threshold (1.0 in early levels, tighter down to 0.82 in master levels) */
  safeBalanceLimit: number;
  /** Ice sheet structural integrity from 100 down to 0 */
  iceIntegrity: number;
  /** Current active wind gust force (-1 to 1, 0 when calm) */
  windForce: number;
  /** Current wind gust envelope phase for telegraphing & UI */
  windPhase: WindPhase;
  /** Incoming or active wind direction (-1 left, 0 calm, 1 right) */
  windDir: -1 | 0 | 1;
  /** Telegraph anticipation / gust intensity in [0, 1] */
  windWarning: number;
  /** Whether the active or incoming gust is an Extreme Windstorm */
  isExtremeWindstorm: boolean;
  /** Number of Extreme Windstorms survived this run */
  extremeStormsSurvived: number;
  /** Number of Clutch Saves pulled off this run */
  clutchSavesRun: number;
  /** Smoothed precariousness frost danger level in [0, 1] */
  frostDanger: number;
  /** Whether a glossy slippery ice patch hazard is currently active on the floe */
  slipperyActive: boolean;
  /** Smoothed slippery ice blend in [0, 1] for physics & wet-ice visuals */
  slipperyIntensity: number;
  /** Remaining duration of the active slippery patch in seconds */
  slipperyTimeLeft: number;
  /** Level blizzard intensity in [0, 1] driving snow & mist */
  blizzardIntensity: number;
  /** Current atmospheric preset for 3D lighting & sky transitions */
  atmosphere: LevelAtmosphere;
  /** Ice floe scale factor (1.0 normal, shrinks down to 0.44 in Endless Blizzard) */
  floeScale: number;
  /** Radial/directional motion blur intensity in [0, 1] during extreme storms, swoops, & close falls */
  motionBlurIntensity: number;
  /** Directional motion blur vector (-1 left, 0 radial, +1 right) */
  motionBlurDir: number;
  /** Frost Crystal Shake-Off bonus mini-game state */
  frostShake: FrostShakeState;
  /** Chaotic Penguin Raid wildcard event state */
  penguinRaid: PenguinRaidState;
  /** Reaction cam mood */
  mood: ReactionMood;
  /** Active viral meme filter on the reaction cam */
  activeMemeFilter: MemeFilterId;
  /** Spectator penguins collective mood */
  penguinMood: PenguinMood;
  /** Live reaction caption text */
  caption: string;
  /** Simulated viral viewer count */
  viewers: number;
  /** Current combo multiplier (1..4) */
  multiplier: number;
  /** Number of cracks survived */
  cracksSurvived: number;
  /** Survival time in seconds */
  elapsed: number;
  /** Cause of game over */
  failReason: 'tipped' | 'shattered' | null;
}

export type GraphicsQuality = 'ultra8k' | 'high';

export interface ReplayFrame {
  tilt: number;
  tiltVel: number;
  steerInput: number;
  windForce: number;
  windDir: -1 | 0 | 1;
  iceIntegrity: number;
  floeScale: number;
  frostDanger: number;
  mood: ReactionMood;
  activeMemeFilter: MemeFilterId;
  penguinMood: PenguinMood;
  caption: string;
  shattered: boolean;
  fallProgress: number;
  crackSide: -1 | 0 | 1;
}

export interface InstantReplayState {
  active: boolean;
  cinemaFullView: boolean;
  speed: number;
  progress: number;
  totalFrames: number;
  shatterFrameIndex: number;
  tipSide: -1 | 1;
  failReason: 'tipped' | 'shattered' | null;
}

export interface GameState {
  screen: GameScreen;
  gameMode: GameMode;
  currentLevel: number;
  highestUnlockedLevel: number;
  levelTargetSeconds: number;
  levelProgress: number;
  levelStars: Record<number, number>;
  lastClearedStars: number;
  score: number;
  bestScore: number;
  bestSurvival: number;
  lives: number;
  webcamEnabled: boolean;
  webcamStatus: string;
  muted: boolean;
  soundpack: SoundpackId;
  memeFiltersEnabled: boolean;
  memeFilterPreview: MemeFilterId;
  voiceEnabled: boolean;
  voiceTauntCaption: string;
  graphicsQuality: GraphicsQuality;
  rendererMode: 'webgl' | 'canvas2d';
  controlSettings: ControlSettings;
  equippedHat: HatId;
  unlockedHats: HatId[];
  iceCrystals: number;
  lastRunCrystalsEarned: number;
  lastRunCrystalBreakdown: string;
  progression: ProgressionState;
  blizzardLeaderboard: BlizzardLeaderboardEntry[];
  lastBlizzardEntryId: string | null;
  dailyChallengeSeed: DailyChallengeSeedConfig;
  dailyLeaderboard: DailyLeaderboardEntry[];
  lastDailyEntryId: string | null;
  badgesModalOpen: boolean;
  levelsModalOpen: boolean;
  controlsModalOpen: boolean;
  hatShopModalOpen: boolean;
  soundboard: MemeSoundboardState;
  replay: InstantReplayState;
  player: PlayerState;
}

export interface GameHandle {
  state: GameState;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startGame(): void;
  startLevel(level: number): void;
  nextLevel(): void;
  setGameMode(mode: GameMode): void;
  setSoundpack(pack: SoundpackId): void;
  toggleMemeFilters(): void;
  setMemeFilterPreview(filter: MemeFilterId): void;
  triggerMemeFilter(filter: MemeFilterId): void;
  selectLevel(level: number): boolean;
  unlockAllLevels(): void;
  completeCurrentLevel(): void;
  openLevelsModal(): void;
  closeLevelsModal(): void;
  openControlsModal(): void;
  closeControlsModal(): void;
  openHatShop(): void;
  closeHatShop(): void;
  buyOrEquipHat(hatId: HatId): boolean;
  addIceCrystals(amount: number): void;
  triggerMemeSound(soundId: MemeSoundId): void;
  setControlSettings(partial: Partial<ControlSettings>): void;
  toggleLiveChat(): void;
  pushChatEvent(event: LiveChatEvent, burstCount?: number): void;
  triggerCrack(side?: -1 | 1): void;
  triggerWindGust(dir?: -1 | 1, extreme?: boolean): void;
  triggerExtremeWindstorm(dir?: -1 | 1): void;
  triggerSlipperyPatch(duration?: number, intensity?: number): void;
  triggerPenguinRaid(count?: number, side?: -1 | 1): void;
  triggerAuroraTrail(duration?: number): void;
  triggerCameraSwoop(dir?: -1 | 1, intensity?: number): void;
  triggerFrostShakeOff(): void;
  shakeFrostCrystal(power?: number): void;
  triggerPenguinCheer(): void;
  triggerPenguinGasp(): void;
  triggerPenguinLaugh(): void;
  triggerVoiceTaunt(kind?: 'edge' | 'save' | 'splash' | 'frost'): void;
  toggleVoice(): void;
  watchInstantReplay(): void;
  closeInstantReplay(): void;
  selectHat(hatId: HatId): boolean;
  unlockAllHats(): void;
  openBadgesModal(): void;
  closeBadgesModal(): void;
  setGraphicsQuality(quality: GraphicsQuality): void;
  setSteer(value: number): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
