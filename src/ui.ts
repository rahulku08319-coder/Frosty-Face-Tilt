import {
  BADGE_CATALOG,
  HAT_CATALOG,
  type BadgeId,
  type ControlSettings,
  type GameMode,
  type GameState,
  type HatId,
  type MemeSoundId,
  type SoundpackId,
  type ToastNotice,
} from './types';
import { getChapterSpecs, getLevelConfig, TOTAL_LEVELS } from './levels';
import { FaceTiltTracker } from './faceTracker';

export interface UiCallbacks {
  onStart: () => void;
  onRetry: () => void;
  onNextLevel: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectSoundpack: (pack: SoundpackId) => void;
  onToggleMemeFilters: () => void;
  onSelectLevel: (level: number) => void;
  onOpenLevels: () => void;
  onCloseLevels: () => void;
  onOpenControls: () => void;
  onCloseControls: () => void;
  onOpenHatShop: () => void;
  onCloseHatShop: () => void;
  onBuyOrEquipHat: (hatId: HatId) => void;
  onRewardedSecondWind: () => void;
  onRewardedCrystals: () => void;
  onTriggerMemeSound: (soundId: MemeSoundId) => void;
  onUpdateControlSettings: (partial: Partial<ControlSettings>) => void;
  onResetControlSettings: () => void;
  onToggleLiveChat: () => void;
  onToggleWebcam: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onToggleQuality: () => void;
  onWatchReplay: () => void;
  onCloseReplay: () => void;
  onTouchLean: (dir: -1 | 0 | 1) => void;
  onSelectHat: (hatId: HatId) => void;
  onOpenBadges: () => void;
  onCloseBadges: () => void;
}

const HAT_SVG_ICONS: Record<HatId, string> = {
  icicle_crown: `<svg class="hat-icon" viewBox="0 0 44 32" aria-hidden="true"><polygon points="6,24 10,8 16,18 22,3 28,18 34,8 38,24" fill="#7dd3fc" stroke="#0b3b66" stroke-width="2.4" stroke-linejoin="round"/><rect x="5" y="21" width="34" height="7" rx="3" fill="#fde047" stroke="#0b3b66" stroke-width="2.2"/><polygon points="22,12 25,17 22,22 19,17" fill="#ffffff" stroke="#0284c7" stroke-width="1.4"/></svg>`,
  wool_beanie: `<svg class="hat-icon" viewBox="0 0 44 32" aria-hidden="true"><circle cx="22" cy="6" r="4.5" fill="#ffffff" stroke="#0b3b66" stroke-width="2"/><path d="M9,23 C9,11 35,11 35,23 Z" fill="#f97316" stroke="#0b3b66" stroke-width="2.4"/><rect x="6" y="21" width="32" height="7.5" rx="3.5" fill="#fef08a" stroke="#0b3b66" stroke-width="2.2"/></svg>`,
  viking_helmet: `<svg class="hat-icon" viewBox="0 0 44 32" aria-hidden="true"><path d="M12,18 C4,15 3,6 9,4 C7,9 9,12 14,13 Z" fill="#fef9c3" stroke="#0b3b66" stroke-width="2"/><path d="M32,18 C40,15 41,6 35,4 C37,9 35,12 30,13 Z" fill="#fef9c3" stroke="#0b3b66" stroke-width="2"/><path d="M10,24 C10,11 34,11 34,24 Z" fill="#94a3b8" stroke="#0b3b66" stroke-width="2.4"/><rect x="8" y="21" width="28" height="6.5" rx="3" fill="#f59e0b" stroke="#0b3b66" stroke-width="2.2"/></svg>`,
  top_hat: `<svg class="hat-icon" viewBox="0 0 44 32" aria-hidden="true"><path d="M12,24 L10,5 Q22,2 34,5 L32,24 Z" fill="#1e293b" stroke="#0b3b66" stroke-width="2.2" stroke-linejoin="round"/><rect x="11" y="18" width="22" height="5" rx="1.5" fill="#dc2626" stroke="#0b3b66" stroke-width="1.6"/><rect x="19" y="17.5" width="6" height="6" rx="1.2" fill="#fde047" stroke="#0b3b66" stroke-width="1.4"/><ellipse cx="22" cy="25" rx="18" ry="3.8" fill="#0f172a" stroke="#0b3b66" stroke-width="2.2"/></svg>`,
  propeller_cap: `<svg class="hat-icon" viewBox="0 0 44 32" aria-hidden="true"><rect x="20.5" y="5" width="3" height="7" rx="1" fill="#fde047" stroke="#0b3b66" stroke-width="1.6"/><ellipse cx="14" cy="6" rx="7" ry="2.4" fill="#f97316" stroke="#0b3b66" stroke-width="1.6"/><ellipse cx="30" cy="6" rx="7" ry="2.4" fill="#38bdf8" stroke="#0b3b66" stroke-width="1.6"/><circle cx="22" cy="6" r="2.6" fill="#fde047" stroke="#0b3b66" stroke-width="1.5"/><path d="M9,24 C9,11 35,11 35,24 Z" fill="#38bdf8" stroke="#0b3b66" stroke-width="2.3"/><path d="M9,24 C9,13 17,12 18,24 Z" fill="#facc15"/><path d="M26,24 C27,12 35,13 35,24 Z" fill="#22c55e"/><path d="M9,24 C9,11 35,11 35,24 Z" fill="none" stroke="#0b3b66" stroke-width="2.3"/><rect x="6" y="22" width="32" height="6" rx="3" fill="#2563eb" stroke="#0b3b66" stroke-width="2.2"/></svg>`,
};

const BADGE_SVG_ICONS: Record<BadgeId, string> = {
  storm_icicle_crown: `<svg class="badge-svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#e0f2fe" stroke="#0b3b66" stroke-width="3"/><polygon points="10,29 14,14 20,23 24,10 28,23 34,14 38,29" fill="#38bdf8" stroke="#0b3b66" stroke-width="2.4" stroke-linejoin="round"/><rect x="10" y="27" width="28" height="6" rx="3" fill="#fde047" stroke="#0b3b66" stroke-width="2.2"/><path d="M10,38 Q24,33 38,38" fill="none" stroke="#0284c7" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  storm_wool_beanie: `<svg class="badge-svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#ffedd5" stroke="#0b3b66" stroke-width="3"/><circle cx="24" cy="11" r="4.2" fill="#ffffff" stroke="#0b3b66" stroke-width="2.2"/><path d="M12,28 C12,16 36,16 36,28 Z" fill="#f97316" stroke="#0b3b66" stroke-width="2.4"/><rect x="10" y="26" width="28" height="7" rx="3.5" fill="#fef08a" stroke="#0b3b66" stroke-width="2.2"/><path d="M10,38 Q24,34 38,38" fill="none" stroke="#ea580c" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  storm_viking_helmet: `<svg class="badge-svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#fef3c7" stroke="#0b3b66" stroke-width="3"/><path d="M14,23 C6,20 6,11 12,9 C10,14 12,17 16,18 Z" fill="#fef9c3" stroke="#0b3b66" stroke-width="2.2"/><path d="M34,23 C42,20 42,11 36,9 C38,14 36,17 32,18 Z" fill="#fef9c3" stroke="#0b3b66" stroke-width="2.2"/><path d="M13,29 C13,17 35,17 35,29 Z" fill="#94a3b8" stroke="#0b3b66" stroke-width="2.4"/><rect x="11" y="26" width="26" height="6.5" rx="3" fill="#f59e0b" stroke="#0b3b66" stroke-width="2.2"/></svg>`,
  hat_trifecta: `<svg class="badge-svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#f3e8ff" stroke="#0b3b66" stroke-width="3"/><polygon points="24,8 28.5,18.5 40,19.5 31,27 33.8,38 24,32 14.2,38 17,27 8,19.5 19.5,18.5" fill="#c084fc" stroke="#0b3b66" stroke-width="2.4" stroke-linejoin="round"/><circle cx="24" cy="24" r="5" fill="#fde047" stroke="#0b3b66" stroke-width="2"/></svg>`,
  extreme_save: `<svg class="badge-svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#dcfce7" stroke="#0b3b66" stroke-width="3"/><path d="M12,30 L36,30" stroke="#0b3b66" stroke-width="3.2" stroke-linecap="round"/><polygon points="24,12 31,26 17,26" fill="#22c55e" stroke="#0b3b66" stroke-width="2.4" stroke-linejoin="round"/><circle cx="24" cy="34" r="3.5" fill="#fde047" stroke="#0b3b66" stroke-width="2"/></svg>`,
  clutch_saviour: `<svg class="badge-svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#fef9c3" stroke="#0b3b66" stroke-width="3"/><polygon points="26,8 14,26 23,26 20,40 34,21 25,21" fill="#f59e0b" stroke="#0b3b66" stroke-width="2.4" stroke-linejoin="round"/></svg>`,
  daily_champ: `<svg class="badge-svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#fce7f3" stroke="#0b3b66" stroke-width="3"/><rect x="12" y="13" width="24" height="22" rx="5" fill="#ffffff" stroke="#0b3b66" stroke-width="2.4"/><rect x="12" y="13" width="24" height="7" rx="3" fill="#ec4899" stroke="#0b3b66" stroke-width="2.2"/><path d="M18,27 L22.5,31 L31,22" fill="none" stroke="#16a34a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  streak_3: `<svg class="badge-svg" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="#fee2e2" stroke="#0b3b66" stroke-width="3"/><path d="M24,9 C31,16 35,22 35,28 C35,34.5 30,39 24,39 C18,39 13,34.5 13,28 C13,23 16,19 19,16 C19,20 21,21 22,21 C21,16 22,12 24,9 Z" fill="#ef4444" stroke="#0b3b66" stroke-width="2.4" stroke-linejoin="round"/><path d="M24,22 C27,25 29,28 29,31 C29,34 26.8,36 24,36 C21.2,36 19,34 19,31 C19,28 21,25 24,22 Z" fill="#fde047"/></svg>`,
};

export class GameUI {
  private hudTop = document.getElementById('hud-top') as HTMLElement;
  private titleModal = document.getElementById('title-modal') as HTMLElement;
  private levelCompleteModal = document.getElementById('levelcomplete-modal') as HTMLElement;
  private gameoverModal = document.getElementById('gameover-modal') as HTMLElement;
  private badgesModal = document.getElementById('badges-modal') as HTMLElement;
  private levelsModal = document.getElementById('levels-modal') as HTMLElement;
  private touchControls = document.getElementById('touch-controls') as HTMLElement;

  private hudScore = document.getElementById('hud-score') as HTMLElement;
  private hudBest = document.getElementById('hud-best') as HTMLElement;
  private hudMult = document.getElementById('hud-mult') as HTMLElement;
  private hudIntegrityPct = document.getElementById('hud-integrity-pct') as HTMLElement;
  private hudIntegrityFill = document.getElementById('hud-integrity-fill') as HTMLElement;
  private hudLevelLabel = document.getElementById('hud-level-label') as HTMLElement;
  private hudLevelName = document.getElementById('hud-level-name') as HTMLElement;
  private hudLevelTime = document.getElementById('hud-level-time') as HTMLElement;
  private hudLevelTrack = document.getElementById('hud-level-track') as HTMLElement;
  private hudLevelFill = document.getElementById('hud-level-fill') as HTMLElement;
  private balanceLimitLeft = document.getElementById('balance-limit-left') as HTMLElement;
  private balanceLimitRight = document.getElementById('balance-limit-right') as HTMLElement;
  private balanceNeedle = document.getElementById('balance-needle') as HTMLElement;
  private hudWindBar = document.getElementById('hud-wind-bar') as HTMLElement;
  private hudWindArrow = document.getElementById('hud-wind-arrow') as HTMLElement;
  private hudWindText = document.getElementById('hud-wind-text') as HTMLElement;
  private hudWindFill = document.getElementById('hud-wind-fill') as HTMLElement;
  private windEdgeLeft = document.getElementById('wind-edge-left') as HTMLElement;
  private windEdgeRight = document.getElementById('wind-edge-right') as HTMLElement;
  private hudAlert = document.getElementById('hud-alert') as HTMLElement;
  private hudViewers = document.getElementById('hud-viewers') as HTMLElement;
  private camLiveLabel = document.getElementById('cam-live-label') as HTMLElement;
  private camCaption = document.getElementById('cam-caption') as HTMLElement;
  private reactionCard = document.getElementById('reaction-cam-card') as HTMLElement;

  private btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
  private btnRetry = document.getElementById('btn-retry') as HTMLButtonElement;
  private btnWatchReplay = document.getElementById('btn-watch-replay') as HTMLButtonElement;
  private btnModeLevels = document.getElementById('btn-mode-levels') as HTMLButtonElement;
  private btnModeEndless = document.getElementById('btn-mode-endless') as HTMLButtonElement;
  private btnModeBlizzard = document.getElementById('btn-mode-blizzard') as HTMLButtonElement;
  private btnModeDaily = document.getElementById('btn-mode-daily') as HTMLButtonElement;
  private titleLevelCard = document.getElementById('title-level-card') as HTMLElement;
  private titleLevelEyebrow = document.getElementById('title-level-eyebrow') as HTMLElement;
  private titleLevelDiff = document.getElementById('title-level-diff') as HTMLElement;
  private titleLevelName = document.getElementById('title-level-name') as HTMLElement;
  private titleLevelGoal = document.getElementById('title-level-goal') as HTMLElement;
  private titleBlizzardCard = document.getElementById('title-blizzard-card') as HTMLElement;
  private titleBlizzardLbList = document.getElementById('title-blizzard-lb-list') as HTMLElement;
  private titleDailyCard = document.getElementById('title-daily-card') as HTMLElement;
  private titleDailyEyebrow = document.getElementById('title-daily-eyebrow') as HTMLElement;
  private titleDailySeed = document.getElementById('title-daily-seed') as HTMLElement;
  private titleDailyModName = document.getElementById('title-daily-mod-name') as HTMLElement;
  private titleDailyModDesc = document.getElementById('title-daily-mod-desc') as HTMLElement;
  private titleDailyLbList = document.getElementById('title-daily-lb-list') as HTMLElement;
  private goBlizzardLb = document.getElementById('go-blizzard-lb') as HTMLElement;
  private goBlizzardLbList = document.getElementById('go-blizzard-lb-list') as HTMLElement;
  private goDailyLb = document.getElementById('go-daily-lb') as HTMLElement;
  private goDailySeed = document.getElementById('go-daily-seed') as HTMLElement;
  private goDailyLbList = document.getElementById('go-daily-lb-list') as HTMLElement;

  // Soundpack & Viral Meme Filter controls
  private btnSoundpackClassic = document.getElementById('btn-sp-classic') as HTMLButtonElement;
  private btnSoundpackRetro = document.getElementById('btn-sp-retro8bit') as HTMLButtonElement;
  private btnSoundpackCartoon = document.getElementById('btn-sp-cartoon') as HTMLButtonElement;
  private btnTitleMeme = document.getElementById('btn-title-meme') as HTMLButtonElement;
  private btnHudMeme = document.getElementById('btn-hud-meme') as HTMLButtonElement;

  // Frost Crystal Shake-Off Bonus Mini-Game HUD
  private frostShakeHud = document.getElementById('frost-shake-hud') as HTMLElement;
  private frostShakePips = document.getElementById('frost-shake-pips') as HTMLElement;
  private frostShakeCount = document.getElementById('frost-shake-count') as HTMLElement;
  private frostShakeTime = document.getElementById('frost-shake-time') as HTMLElement;
  private frostShakeFill = document.getElementById('frost-shake-fill') as HTMLElement;
  private frostShakeHint = document.getElementById('frost-shake-hint') as HTMLElement;

  // Slow-Motion Instant Replay Broadcast HUD
  private replayHud = document.getElementById('replay-hud') as HTMLElement;
  private replayFill = document.getElementById('replay-fill') as HTMLElement;
  private replayShatterTick = document.getElementById('replay-shatter-tick') as HTMLElement;
  private btnReplayClose = document.getElementById('btn-replay-close') as HTMLButtonElement;

  private btnOpenLevels = document.getElementById('btn-open-levels') as HTMLButtonElement;
  private btnGoLevels = document.getElementById('btn-go-levels') as HTMLButtonElement;
  private btnLevelsClose = document.getElementById('btn-levels-close') as HTMLButtonElement;
  private levelsMasteryText = document.getElementById('levels-mastery-text') as HTMLElement;
  private levelsMasteryFill = document.getElementById('levels-mastery-fill') as HTMLElement;
  private levelsChapterTabs = document.getElementById('levels-chapter-tabs') as HTMLElement;
  private levelsChapterTitle = document.getElementById('levels-chapter-title') as HTMLElement;
  private levelsChapterTier = document.getElementById('levels-chapter-tier') as HTMLElement;
  private levelsStarsTotal = document.getElementById('levels-stars-total') as HTMLElement;
  private levelsGrid = document.getElementById('levels-grid') as HTMLElement;

  // Level Complete Celebration Modal elements
  private lcHeadline = document.getElementById('lc-headline') as HTMLElement;
  private lcStars = document.getElementById('lc-stars') as HTMLElement;
  private lcSubtitle = document.getElementById('lc-subtitle') as HTMLElement;
  private lcScore = document.getElementById('lc-score') as HTMLElement;
  private lcTime = document.getElementById('lc-time') as HTMLElement;
  private lcIce = document.getElementById('lc-ice') as HTMLElement;
  private lcNextPreview = document.getElementById('lc-next-preview') as HTMLElement;
  private lcNextEyebrow = document.getElementById('lc-next-eyebrow') as HTMLElement;
  private lcNextDetail = document.getElementById('lc-next-detail') as HTMLElement;
  private btnNextLevel = document.getElementById('btn-next-level') as HTMLButtonElement;
  private btnLcReplay = document.getElementById('btn-lc-replay') as HTMLButtonElement;
  private btnLcLevels = document.getElementById('btn-lc-levels') as HTMLButtonElement;

  private btnTitleWebcam = document.getElementById('btn-title-webcam') as HTMLButtonElement;
  private btnTitleBadges = document.getElementById('btn-title-badges') as HTMLButtonElement;
  private btnGoBadges = document.getElementById('btn-go-badges') as HTMLButtonElement;
  private btnBadgesClose = document.getElementById('btn-badges-close') as HTMLButtonElement;
  private titleWebcamStatus = document.getElementById('title-webcam-status') as HTMLElement;
  private controlsHint = document.getElementById('controls-hint') as HTMLElement;

  // Compact Daily Streak banner on title screen
  private titleStreakDays = document.getElementById('title-streak-days') as HTMLElement;
  private titleDailyGoal = document.getElementById('title-daily-goal') as HTMLElement;
  private titleDailyStatus = document.getElementById('title-daily-status') as HTMLElement;
  private titleBadgeCount = document.getElementById('title-badge-count') as HTMLElement;
  private goBadgeCount = document.getElementById('go-badge-count') as HTMLElement;

  // Badges & Daily Streak modal elements
  private modalStreakCount = document.getElementById('modal-streak-count') as HTMLElement;
  private modalBestStreak = document.getElementById('modal-best-streak') as HTMLElement;
  private modalStreakPips = document.getElementById('modal-streak-pips') as HTMLElement;
  private modalDailyTitle = document.getElementById('modal-daily-title') as HTMLElement;
  private modalDailyDesc = document.getElementById('modal-daily-desc') as HTMLElement;
  private modalDailyProgressFill = document.getElementById('modal-daily-progress-fill') as HTMLElement;
  private modalDailyProgressText = document.getElementById('modal-daily-progress-text') as HTMLElement;
  private modalBadgesSummary = document.getElementById('modal-badges-summary') as HTMLElement;
  private modalBadgesGrid = document.getElementById('modal-badges-grid') as HTMLElement;

  // Achievement / Daily Challenge Toast
  private toastEl = document.getElementById('achievement-toast') as HTMLElement;
  private toastEyebrow = document.getElementById('toast-eyebrow') as HTMLElement;
  private toastTitle = document.getElementById('toast-title') as HTMLElement;
  private toastDetail = document.getElementById('toast-detail') as HTMLElement;
  private toastQueue: ToastNotice[] = [];
  private activeToastTimer = 0;
  private nextToastId = 1;

  private btnHudWebcam = document.getElementById('btn-hud-webcam') as HTMLButtonElement;
  private btnHudVoice = document.getElementById('btn-hud-voice') as HTMLButtonElement;
  private btnHudMute = document.getElementById('btn-hud-mute') as HTMLButtonElement;
  private btnHudQuality = document.getElementById('btn-hud-quality') as HTMLButtonElement;
  private btnHudChat = document.getElementById('btn-hud-chat') as HTMLButtonElement;
  private btnHudControls = document.getElementById('btn-hud-controls') as HTMLButtonElement;
  private btnTitleQuality = document.getElementById('btn-title-quality') as HTMLButtonElement;
  private btnTitleControls = document.getElementById('btn-title-controls') as HTMLButtonElement;
  private btnChatHide = document.getElementById('btn-chat-hide') as HTMLButtonElement;

  // Controls / Tilt Sensitivity & Deadzone Modal elements
  private controlsModal = document.getElementById('controls-modal') as HTMLElement;
  private btnControlsClose = document.getElementById('btn-controls-close') as HTMLButtonElement;
  private btnControlsDone = document.getElementById('btn-controls-done') as HTMLButtonElement;
  private btnControlsReset = document.getElementById('btn-controls-reset') as HTMLButtonElement;
  private btnModalChatToggle = document.getElementById('btn-modal-chat-toggle') as HTMLButtonElement;
  private sliderSensitivity = document.getElementById('slider-sensitivity') as HTMLInputElement;
  private valSensitivity = document.getElementById('val-sensitivity') as HTMLElement;
  private sliderDeadzone = document.getElementById('slider-deadzone') as HTMLInputElement;
  private valDeadzone = document.getElementById('val-deadzone') as HTMLElement;
  private steerPreviewDeadzone = document.getElementById('steer-preview-deadzone') as HTMLElement;
  private steerPreviewDot = document.getElementById('steer-preview-dot') as HTMLElement;

  private btnLeanLeft = document.getElementById('btn-lean-left') as HTMLButtonElement;
  private btnLeanRight = document.getElementById('btn-lean-right') as HTMLButtonElement;

  private goHeadline = document.getElementById('go-headline') as HTMLElement;
  private goNewBest = document.getElementById('go-new-best') as HTMLElement;
  private goReaction = document.getElementById('go-reaction') as HTMLElement;
  private goScore = document.getElementById('go-score') as HTMLElement;
  private goBest = document.getElementById('go-best') as HTMLElement;
  private goCracks = document.getElementById('go-cracks') as HTMLElement;

  // Ice Crystals & Hat Shop elements
  private titleHatIcon = document.getElementById('title-hat-icon') as HTMLElement;
  private titleHatName = document.getElementById('title-hat-name') as HTMLElement;
  private titleCrystals = document.getElementById('title-crystals') as HTMLElement;
  private btnTitleHatShop = document.getElementById('btn-title-hat-shop') as HTMLButtonElement;
  private lcCrystalBanner = document.getElementById('lc-crystal-banner') as HTMLElement;
  private lcCrystalEarned = document.getElementById('lc-crystal-earned') as HTMLElement;
  private lcCrystalDetail = document.getElementById('lc-crystal-detail') as HTMLElement;
  private goCrystalBanner = document.getElementById('go-crystal-banner') as HTMLElement;
  private goCrystalEarned = document.getElementById('go-crystal-earned') as HTMLElement;
  private goCrystalDetail = document.getElementById('go-crystal-detail') as HTMLElement;
  private goHatIcon = document.getElementById('go-hat-icon') as HTMLElement;
  private goHatName = document.getElementById('go-hat-name') as HTMLElement;
  private goCrystals = document.getElementById('go-crystals') as HTMLElement;
  private btnGoHatShop = document.getElementById('btn-go-hat-shop') as HTMLButtonElement;
  private hatShopModal = document.getElementById('hat-shop-modal') as HTMLElement;
  private btnHatShopClose = document.getElementById('btn-hat-shop-close') as HTMLButtonElement;
  private shopCrystals = document.getElementById('shop-crystals') as HTMLElement;
  private hatShopGrid = document.getElementById('hat-shop-grid') as HTMLElement;
  private btnGoSecondWind = document.getElementById('btn-go-second-wind') as HTMLButtonElement;
  private goAdNotice = document.getElementById('go-ad-notice') as HTMLElement;
  private btnShopFreeCrystals = document.getElementById('btn-shop-free-crystals') as HTMLButtonElement;
  private shopAdNotice = document.getElementById('shop-ad-notice') as HTMLElement;

  // Viral Meme Soundboard HUD elements
  private memeSoundboard = document.getElementById('meme-soundboard') as HTMLElement;
  private btnMemeAirhorn = document.getElementById('btn-meme-airhorn') as HTMLButtonElement;
  private btnMemeBruh = document.getElementById('btn-meme-bruh') as HTMLButtonElement;
  private btnMemeVineBoom = document.getElementById('btn-meme-vineboom') as HTMLButtonElement;
  private soundboardShakeTimer = 0;

  private lastHatSignature = '';
  private lastProgressionSignature = '';
  private lastLevelsSignature = '';
  private lastBlizzardLbSignature = '';
  private lastDailyLbSignature = '';
  private activeChapterTab = 1;

  public readonly reactionCanvas = document.getElementById('reaction-canvas') as HTMLCanvasElement;

  private alertTimer = 0;
  private gameOverRevealTimer = 0;
  private wasGameOver = false;
  private isCoarsePointer = false;
  private leftPressed = false;
  private rightPressed = false;
  private onBuyOrEquipHat: (hatId: HatId) => void;
  private onSelectLevel: (level: number) => void;

  constructor(callbacks: UiCallbacks) {
    this.onBuyOrEquipHat = callbacks.onBuyOrEquipHat;
    this.onSelectLevel = callbacks.onSelectLevel;
    this.isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const cameraAvailable = FaceTiltTracker.isCameraSupported();
    if (!cameraAvailable) {
      this.btnTitleWebcam.classList.add('hidden');
      this.titleWebcamStatus.classList.add('hidden');
      this.btnHudWebcam.classList.add('hidden');
      this.controlsHint.innerHTML = this.isCoarsePointer
        ? 'Drag anywhere on screen or hold <strong>◀ LEAN / LEAN ▶</strong> to balance!'
        : 'Steer with <strong>A / D</strong>, <strong>Arrow Keys</strong>, or <strong>Mouse Drag</strong>.';
      this.frostShakeHint.textContent = this.isCoarsePointer
        ? 'SWIPE FAST OR TAP ◀ / ▶!'
        : 'TAP A / D, SPACE, OR SHAKE MOUSE FAST!';
    } else if (this.isCoarsePointer) {
      this.controlsHint.innerHTML =
        'Use <strong>Webcam Head Tilt</strong>, drag anywhere on screen, or hold <strong>◀ LEAN / LEAN ▶</strong>!';
      this.frostShakeHint.textContent = 'SHAKE PHONE/HEAD, SWIPE FAST, OR TAP ◀ / ▶!';
    }

    this.btnPlay.addEventListener('click', () => callbacks.onStart());
    this.btnRetry.addEventListener('click', () => callbacks.onRetry());
    this.btnWatchReplay.addEventListener('click', () => callbacks.onWatchReplay());
    this.btnReplayClose.addEventListener('click', () => callbacks.onCloseReplay());
    this.btnNextLevel.addEventListener('click', () => callbacks.onNextLevel());
    this.btnLcReplay.addEventListener('click', () => callbacks.onRetry());
    this.btnLcLevels.addEventListener('click', () => callbacks.onOpenLevels());
    this.btnModeLevels.addEventListener('click', () => callbacks.onSelectMode('levels'));
    this.btnModeEndless.addEventListener('click', () => callbacks.onSelectMode('endless'));
    this.btnModeBlizzard.addEventListener('click', () => callbacks.onSelectMode('blizzard'));
    this.btnModeDaily.addEventListener('click', () => callbacks.onSelectMode('daily'));
    this.btnSoundpackClassic.addEventListener('click', () => callbacks.onSelectSoundpack('classic'));
    this.btnSoundpackRetro.addEventListener('click', () => callbacks.onSelectSoundpack('retro8bit'));
    this.btnSoundpackCartoon.addEventListener('click', () => callbacks.onSelectSoundpack('cartoon'));
    this.btnTitleMeme.addEventListener('click', () => callbacks.onToggleMemeFilters());
    this.btnHudMeme.addEventListener('click', () => callbacks.onToggleMemeFilters());
    this.btnOpenLevels.addEventListener('click', () => callbacks.onOpenLevels());
    this.btnGoLevels.addEventListener('click', () => callbacks.onOpenLevels());
    this.btnLevelsClose.addEventListener('click', () => callbacks.onCloseLevels());
    this.levelsModal.addEventListener('click', (e) => {
      if (e.target === this.levelsModal) callbacks.onCloseLevels();
    });
    this.btnTitleWebcam.addEventListener('click', () => callbacks.onToggleWebcam());
    this.btnHudWebcam.addEventListener('click', () => callbacks.onToggleWebcam());
    this.btnHudVoice.addEventListener('click', () => callbacks.onToggleVoice());
    this.btnHudMute.addEventListener('click', () => callbacks.onToggleMute());
    this.btnHudQuality.addEventListener('click', () => callbacks.onToggleQuality());
    this.btnTitleQuality.addEventListener('click', () => callbacks.onToggleQuality());
    this.btnTitleBadges.addEventListener('click', () => callbacks.onOpenBadges());
    this.btnGoBadges.addEventListener('click', () => callbacks.onOpenBadges());
    this.btnBadgesClose.addEventListener('click', () => callbacks.onCloseBadges());
    this.badgesModal.addEventListener('click', (e) => {
      if (e.target === this.badgesModal) callbacks.onCloseBadges();
    });

    // Hat Shop Modal controls
    this.btnTitleHatShop.addEventListener('click', () => callbacks.onOpenHatShop());
    this.btnGoHatShop.addEventListener('click', () => callbacks.onOpenHatShop());
    this.btnHatShopClose.addEventListener('click', () => callbacks.onCloseHatShop());
    this.hatShopModal.addEventListener('click', (e) => {
      if (e.target === this.hatShopModal) callbacks.onCloseHatShop();
    });
    this.btnGoSecondWind.addEventListener('click', () => callbacks.onRewardedSecondWind());
    this.btnShopFreeCrystals.addEventListener('click', () => callbacks.onRewardedCrystals());

    // Viral Meme Soundboard buttons
    this.btnMemeAirhorn.addEventListener('click', () => callbacks.onTriggerMemeSound('airhorn'));
    this.btnMemeBruh.addEventListener('click', () => callbacks.onTriggerMemeSound('bruh'));
    this.btnMemeVineBoom.addEventListener('click', () => callbacks.onTriggerMemeSound('vine_boom'));

    // Controls Settings modal & Live Chat toggles
    this.btnTitleControls.addEventListener('click', () => callbacks.onOpenControls());
    this.btnHudControls.addEventListener('click', () => callbacks.onOpenControls());
    this.btnControlsClose.addEventListener('click', () => callbacks.onCloseControls());
    this.btnControlsDone.addEventListener('click', () => callbacks.onCloseControls());
    this.btnControlsReset.addEventListener('click', () => callbacks.onResetControlSettings());
    this.controlsModal.addEventListener('click', (e) => {
      if (e.target === this.controlsModal) callbacks.onCloseControls();
    });
    this.btnHudChat.addEventListener('click', () => callbacks.onToggleLiveChat());
    this.btnChatHide.addEventListener('click', () => callbacks.onToggleLiveChat());
    this.btnModalChatToggle.addEventListener('click', () => callbacks.onToggleLiveChat());

    this.sliderSensitivity.addEventListener('input', () => {
      const val = parseFloat(this.sliderSensitivity.value);
      if (Number.isFinite(val)) {
        callbacks.onUpdateControlSettings({ sensitivity: val });
      }
    });
    this.sliderDeadzone.addEventListener('input', () => {
      const val = parseFloat(this.sliderDeadzone.value);
      if (Number.isFinite(val)) {
        callbacks.onUpdateControlSettings({ deadzone: val });
      }
    });

    // Bind tactile touch lean buttons
    const syncTouch = () => {
      const dir: -1 | 0 | 1 =
        this.leftPressed && !this.rightPressed ? -1 : this.rightPressed && !this.leftPressed ? 1 : 0;
      this.btnLeanLeft.classList.toggle('pressed', this.leftPressed);
      this.btnLeanRight.classList.toggle('pressed', this.rightPressed);
      callbacks.onTouchLean(dir);
    };

    const bindLean = (btn: HTMLButtonElement, isLeft: boolean) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        if (isLeft) this.leftPressed = true;
        else this.rightPressed = true;
        syncTouch();
      });
      const release = () => {
        if (isLeft) this.leftPressed = false;
        else this.rightPressed = false;
        syncTouch();
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    };

    bindLean(this.btnLeanLeft, true);
    bindLean(this.btnLeanRight, false);
  }

  public triggerSoundboardPop(soundId: MemeSoundId): void {
    this.soundboardShakeTimer = 0.30;
    this.memeSoundboard.classList.remove('shake');
    void this.memeSoundboard.offsetWidth;
    this.memeSoundboard.classList.add('shake');

    const btn =
      soundId === 'airhorn'
        ? this.btnMemeAirhorn
        : soundId === 'bruh'
          ? this.btnMemeBruh
          : this.btnMemeVineBoom;
    btn.classList.add('pop');
    window.setTimeout(() => btn.classList.remove('pop'), 220);
  }

  public enqueueToast(
    eyebrow: string,
    title: string,
    detail: string,
    kind: 'badge' | 'daily' | 'streak',
  ): void {
    this.toastQueue.push({
      id: this.nextToastId++,
      eyebrow,
      title,
      detail,
      kind,
    });
    if (this.activeToastTimer <= 0) {
      this.presentNextToast();
    }
  }

  private presentNextToast(): void {
    const next = this.toastQueue.shift();
    if (!next) {
      this.toastEl.classList.remove('visible');
      return;
    }
    this.toastEyebrow.textContent = next.eyebrow;
    this.toastTitle.textContent = next.title;
    this.toastDetail.textContent = next.detail;
    this.toastEl.className = `achievement-toast visible kind-${next.kind}`;
    this.activeToastTimer = 3.2;
  }

  private renderHatSelectors(state: GameState): void {
    const sig = `${state.equippedHat}|${state.unlockedHats.join(',')}|${state.iceCrystals}|${state.hatShopModalOpen ? 1 : 0}`;
    if (sig === this.lastHatSignature) return;
    this.lastHatSignature = sig;

    const currentHat = HAT_CATALOG.find((h) => h.id === state.equippedHat) ?? HAT_CATALOG[0];
    const crystalStr = `💎 ${state.iceCrystals.toLocaleString()}`;

    this.titleHatIcon.innerHTML = HAT_SVG_ICONS[currentHat.id];
    this.titleHatName.textContent = currentHat.shortName;
    this.titleCrystals.textContent = crystalStr;

    this.goHatIcon.innerHTML = HAT_SVG_ICONS[currentHat.id];
    this.goHatName.textContent = currentHat.shortName;
    this.goCrystals.textContent = crystalStr;

    this.shopCrystals.textContent = crystalStr;

    this.hatShopGrid.innerHTML = '';
    for (const hat of HAT_CATALOG) {
      const unlocked = state.unlockedHats.includes(hat.id);
      const equipped = state.equippedHat === hat.id;
      const canAfford = !unlocked && state.iceCrystals >= hat.price;

      const card = document.createElement('div');
      card.className = `hat-shop-card${equipped ? ' equipped' : ''}`;

      const btnClass = equipped
        ? 'equipped'
        : unlocked
          ? ''
          : canAfford
            ? 'affordable'
            : 'locked';
      const btnText = equipped
        ? 'EQUIPPED ✓'
        : unlocked
          ? 'EQUIP'
          : `UNLOCK · 💎 ${hat.price}`;

      card.innerHTML = `
        <div class="hat-shop-card-top">
          <div class="hat-shop-icon-box">${HAT_SVG_ICONS[hat.id]}</div>
          <div class="hat-shop-card-info">
            <div class="hat-shop-card-name">${hat.name}</div>
            <div class="hat-shop-card-desc">${hat.description}</div>
          </div>
        </div>
        <button type="button" class="hat-shop-action-btn ${btnClass}" data-hat-id="${hat.id}" ${!unlocked && !canAfford ? 'disabled' : ''}>
          ${btnText}
        </button>
      `;

      const actionBtn = card.querySelector('button') as HTMLButtonElement | null;
      if (actionBtn && (unlocked || canAfford)) {
        actionBtn.addEventListener('click', () => this.onBuyOrEquipHat(hat.id));
      }
      this.hatShopGrid.appendChild(card);
    }
  }

  private renderProgressionPanels(state: GameState): void {
    const p = state.progression;
    const ch = p.dailyChallenge;
    const sig = [
      p.currentStreak,
      p.bestStreak,
      p.dailyCompletedToday ? 1 : 0,
      Math.floor(p.dailyProgress),
      ch.id,
      p.unlockedBadges.join(','),
      state.badgesModalOpen ? 1 : 0,
    ].join('|');

    if (sig === this.lastProgressionSignature) return;
    this.lastProgressionSignature = sig;

    const totalBadges = BADGE_CATALOG.length;
    const unlockedCount = p.unlockedBadges.length;
    const streakLabel =
      p.currentStreak === 1 ? '1 DAY STREAK' : `${p.currentStreak} DAY STREAK`;

    // Compact Title & Game Over indicators
    this.titleStreakDays.textContent = p.currentStreak > 0 ? streakLabel : '0 DAY STREAK';
    this.titleDailyGoal.textContent = ch.description;
    this.titleDailyStatus.textContent = p.dailyCompletedToday
      ? 'DONE ✓'
      : `${Math.min(ch.target, Math.floor(p.dailyProgress))}/${ch.target}`;
    this.titleDailyStatus.classList.toggle('done', p.dailyCompletedToday);

    const badgeCounterText = `${unlockedCount}/${totalBadges}`;
    this.titleBadgeCount.textContent = badgeCounterText;
    this.goBadgeCount.textContent = badgeCounterText;

    // Badges & Daily Streak Modal contents
    this.modalStreakCount.textContent = String(p.currentStreak);
    this.modalBestStreak.textContent = `BEST: ${p.bestStreak} ${p.bestStreak === 1 ? 'DAY' : 'DAYS'}`;

    this.modalStreakPips.innerHTML = '';
    const filledPips = Math.min(7, p.currentStreak);
    for (let i = 1; i <= 7; i++) {
      const pip = document.createElement('div');
      pip.className = `streak-pip${i <= filledPips ? ' filled' : ''}`;
      pip.textContent = `D${i}`;
      this.modalStreakPips.appendChild(pip);
    }

    this.modalDailyTitle.textContent = `TODAY'S CHALLENGE: ${ch.title.toUpperCase()}`;
    this.modalDailyDesc.textContent = ch.description;
    const pct = p.dailyCompletedToday
      ? 100
      : Math.min(100, Math.round((p.dailyProgress / Math.max(1, ch.target)) * 100));
    this.modalDailyProgressFill.style.width = `${pct}%`;
    this.modalDailyProgressFill.classList.toggle('done', p.dailyCompletedToday);
    this.modalDailyProgressText.textContent = p.dailyCompletedToday
      ? `COMPLETED (+${ch.rewardBonus} BONUS)`
      : `${Math.min(ch.target, Math.floor(p.dailyProgress))} / ${ch.target}`;

    this.modalBadgesSummary.textContent = `${unlockedCount} / ${totalBadges} UNLOCKED`;
    this.modalBadgesGrid.innerHTML = '';
    for (const badge of BADGE_CATALOG) {
      const unlocked = p.unlockedBadges.includes(badge.id);
      const card = document.createElement('div');
      card.className = `badge-card${unlocked ? ' unlocked' : ' locked'}`;
      card.innerHTML = `
        <div class="badge-icon-wrap">${BADGE_SVG_ICONS[badge.id]}</div>
        <div class="badge-meta">
          <div class="badge-name">${badge.name}</div>
          <div class="badge-desc">${badge.description}</div>
        </div>
        <span class="badge-tag">${unlocked ? 'EARNED' : 'LOCKED'}</span>
      `;
      this.modalBadgesGrid.appendChild(card);
    }
  }

  private renderBlizzardLeaderboard(state: GameState): void {
    const entries = state.blizzardLeaderboard;
    const sig =
      entries.map((e) => `${e.id}:${e.score}:${e.survivalSeconds}:${e.hatId}`).join('|') +
      `|${state.lastBlizzardEntryId ?? ''}`;
    if (sig === this.lastBlizzardLbSignature) return;
    this.lastBlizzardLbSignature = sig;

    const getHatShort = (hatId: HatId): string =>
      HAT_CATALOG.find((h) => h.id === hatId)?.shortName ?? 'Icicle Crown';

    const populate = (container: HTMLElement, maxRows: number) => {
      container.innerHTML = '';
      if (entries.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'blizzard-lb-empty';
        empty.textContent = 'No Endless Blizzard runs yet — claim the #1 spot!';
        container.appendChild(empty);
        return;
      }
      const slice = entries.slice(0, maxRows);
      slice.forEach((entry, idx) => {
        const row = document.createElement('div');
        row.className = `blizzard-lb-row${entry.id === state.lastBlizzardEntryId ? ' is-current' : ''}`;
        row.innerHTML = `
          <span class="blizzard-lb-rank">#${idx + 1}</span>
          <span class="blizzard-lb-score">${entry.score.toLocaleString()} pts</span>
          <span class="blizzard-lb-time">${entry.survivalSeconds.toFixed(1)}s</span>
          <span class="blizzard-lb-hat">${getHatShort(entry.hatId)}</span>
        `;
        container.appendChild(row);
      });
    };

    populate(this.titleBlizzardLbList, 3);
    populate(this.goBlizzardLbList, 5);
  }

  private renderDailyLeaderboard(state: GameState): void {
    const seed = state.dailyChallengeSeed;
    const entries = state.dailyLeaderboard;
    const sig =
      `${seed.dateKey}|${seed.seedCode}|${seed.modifier.id}|${state.lastDailyEntryId ?? ''}|` +
      entries.map((e) => `${e.id}:${e.score}:${e.survivalSeconds}`).join('|');
    if (sig === this.lastDailyLbSignature) return;
    this.lastDailyLbSignature = sig;

    this.titleDailyEyebrow.textContent = `☀ DAILY CHILL · ${seed.title.toUpperCase()}`;
    this.titleDailySeed.textContent = `${seed.dateKey} · ${seed.seedCode}`;
    this.titleDailyModName.textContent = `${seed.modifier.badge} ${seed.modifier.shortName}`;
    this.titleDailyModDesc.textContent = seed.modifier.description;
    this.goDailySeed.textContent = `${seed.dateKey} · ${seed.seedCode}`;

    const populate = (container: HTMLElement, maxRows: number) => {
      container.innerHTML = '';
      entries.slice(0, maxRows).forEach((entry, idx) => {
        const row = document.createElement('div');
        const isHighlight = entry.isPlayer || entry.id === state.lastDailyEntryId;
        row.className = `daily-lb-row${isHighlight ? ' is-player' : ''}`;
        row.innerHTML = `
          <span class="blizzard-lb-rank">#${idx + 1}</span>
          <span class="daily-lb-name">${entry.name}</span>
          <span class="blizzard-lb-score">${entry.score.toLocaleString()}</span>
          <span class="blizzard-lb-time">${entry.survivalSeconds.toFixed(1)}s</span>
        `;
        container.appendChild(row);
      });
    };

    populate(this.titleDailyLbList, 3);
    populate(this.goDailyLbList, 5);
  }

  private renderLevelPanels(state: GameState): void {
    const lvl = getLevelConfig(state.currentLevel);
    const isLevelMode = state.gameMode === 'levels';
    const isEndlessMode = state.gameMode === 'endless';
    const isBlizzardMode = state.gameMode === 'blizzard';
    const isDailyMode = state.gameMode === 'daily';

    // Mode switcher & Title mode preview cards
    this.btnModeLevels.classList.toggle('active', isLevelMode);
    this.btnModeEndless.classList.toggle('active', isEndlessMode);
    this.btnModeBlizzard.classList.toggle('active', isBlizzardMode);
    this.btnModeDaily.classList.toggle('active', isDailyMode);
    this.titleLevelCard.classList.toggle('hidden', !isLevelMode);
    this.titleBlizzardCard.classList.toggle('hidden', !isBlizzardMode);
    this.titleDailyCard.classList.toggle('hidden', !isDailyMode);
    this.btnPlay.textContent = isLevelMode
      ? `PLAY LEVEL ${lvl.level}`
      : isBlizzardMode
        ? 'BRAVE BLIZZARD'
        : isDailyMode
          ? 'PLAY DAILY CHILL'
          : 'PLAY ENDLESS';

    if (isLevelMode) {
      this.titleLevelEyebrow.textContent = `CHAPTER ${lvl.chapter} · ${lvl.chapterName.toUpperCase()}`;
      this.titleLevelEyebrow.style.color = lvl.chapterAccent;
      this.titleLevelDiff.textContent = '❄'.repeat(lvl.difficultyRating);
      this.titleLevelDiff.style.color = lvl.chapterAccent;
      this.titleLevelName.textContent = `LEVEL ${lvl.level} — ${lvl.name}${lvl.isChapterBoss ? ' 👑' : ''}`;
      this.titleLevelGoal.textContent = `Survive ${lvl.targetSeconds}s · ${lvl.hazardSummary} · ${state.highestUnlockedLevel}/${TOTAL_LEVELS}`;
    }

    // 60-Level Select Modal grid (re-rendered only when progress, chapter tab, or open state changes)
    const starsEntries = Object.entries(state.levelStars)
      .map(([k, v]) => `${k}:${v}`)
      .join(',');
    const wasClosed = !this.lastLevelsSignature.startsWith('1|');
    if (state.levelsModalOpen && wasClosed) {
      this.activeChapterTab = lvl.chapter;
    }
    const sig = `${state.levelsModalOpen ? 1 : 0}|${this.activeChapterTab}|${state.currentLevel}|${state.highestUnlockedLevel}|${starsEntries}`;
    if (sig === this.lastLevelsSignature) return;
    this.lastLevelsSignature = sig;

    if (!state.levelsModalOpen) return;

    const chapters = getChapterSpecs();
    const clearedCount = Object.values(state.levelStars).filter((s) => s > 0).length;
    const totalStars = Object.values(state.levelStars).reduce((sum, s) => sum + s, 0);
    this.levelsMasteryText.textContent = `PROGRESS: ${clearedCount} / ${TOTAL_LEVELS} CLEARED`;
    this.levelsMasteryFill.style.width = `${Math.max(2, Math.round((clearedCount / TOTAL_LEVELS) * 100))}%`;
    this.levelsStarsTotal.textContent = `★ ${totalStars} / ${TOTAL_LEVELS * 3}`;

    this.levelsChapterTabs.innerHTML = '';
    for (const ch of chapters) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `chapter-tab-btn${ch.chapter === this.activeChapterTab ? ' active' : ''}`;
      tab.textContent = `CH ${ch.chapter} (${ch.startLevel}-${ch.endLevel})`;
      if (ch.chapter === this.activeChapterTab) {
        tab.style.background = `linear-gradient(180deg, ${ch.accent} 0%, #0b3b66 100%)`;
      }
      tab.addEventListener('click', () => {
        this.activeChapterTab = ch.chapter;
        this.lastLevelsSignature = '';
        this.renderLevelPanels(state);
      });
      this.levelsChapterTabs.appendChild(tab);
    }

    const activeCh = chapters.find((c) => c.chapter === this.activeChapterTab) ?? chapters[0];
    this.levelsChapterTitle.textContent = `Chapter ${activeCh.chapter} · ${activeCh.name}`;
    this.levelsChapterTier.textContent =
      activeCh.tier === 'early'
        ? '❄ EARLY TRIALS'
        : activeCh.tier === 'mid'
          ? '❄❄ MID GALES'
          : activeCh.tier === 'high'
            ? '❄❄❄ HIGH STORMS'
            : '👑 MASTER SUMMIT';
    this.levelsChapterTier.style.color = activeCh.accent;

    this.levelsGrid.innerHTML = '';
    for (let num = activeCh.startLevel; num <= activeCh.endLevel; num++) {
      const cellCfg = getLevelConfig(num);
      const unlocked = num <= state.highestUnlockedLevel;
      const stars = state.levelStars[num] ?? 0;
      const isCurrent = num === state.currentLevel;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-cell-btn${isCurrent ? ' current' : stars > 0 ? ' cleared' : ''}${unlocked ? '' : ' locked'}${cellCfg.isChapterBoss ? ' boss' : ''}`;
      btn.title = `Level ${num}: ${cellCfg.name} (${cellCfg.hazardSummary})`;
      btn.disabled = !unlocked;
      const starStr = unlocked
        ? stars > 0
          ? '★'.repeat(stars) + '☆'.repeat(3 - stars)
          : 'PLAY'
        : '🔒';
      const bossTag = cellCfg.isChapterBoss ? '<span class="level-cell-boss-tag" aria-hidden="true">👑</span>' : '';
      btn.innerHTML = `
        ${bossTag}
        <span class="level-cell-num">${num}</span>
        <span class="level-cell-stars">${starStr}</span>
      `;
      if (unlocked) {
        btn.addEventListener('click', () => this.onSelectLevel(num));
      }
      this.levelsGrid.appendChild(btn);
    }
  }

  public showAlert(
    text: string,
    kind: 'crack' | 'wind' | 'clutch' | 'slippery' | 'raid',
    duration = 1.25,
  ): void {
    this.hudAlert.textContent = text;
    this.hudAlert.className = `alert-pill visible ${kind}`;
    this.alertTimer = duration;
  }

  public setSecondWindAdState(visible: boolean, label = '📺 SECOND WIND (AD)', disabled = false): void {
    this.btnGoSecondWind.classList.toggle('hidden', !visible);
    this.btnGoSecondWind.textContent = label;
    this.btnGoSecondWind.disabled = disabled;
  }

  public setSecondWindAdNotice(text: string): void {
    const trimmed = text.trim();
    this.goAdNotice.textContent = trimmed;
    this.goAdNotice.classList.toggle('hidden', trimmed.length === 0);
  }

  public setShopAdState(visible: boolean, label = '📺 +50 💎 FREE CRYSTALS (AD)', disabled = false): void {
    this.btnShopFreeCrystals.classList.toggle('hidden', !visible);
    this.btnShopFreeCrystals.textContent = label;
    this.btnShopFreeCrystals.disabled = disabled;
  }

  public setShopAdNotice(text: string): void {
    const trimmed = text.trim();
    this.shopAdNotice.textContent = trimmed;
    this.shopAdNotice.classList.toggle('hidden', trimmed.length === 0);
  }

  public sync(state: GameState, dt: number, isNewBest: boolean): void {
    const isTitle = state.screen === 'title';
    const isPlaying = state.screen === 'playing';
    const isLevelComplete = state.screen === 'levelcomplete';
    const isGameOver = state.screen === 'gameover';

    if (isGameOver) {
      if (!this.wasGameOver) {
        this.wasGameOver = true;
        this.gameOverRevealTimer = 0.85;
      } else {
        this.gameOverRevealTimer = Math.max(0, this.gameOverRevealTimer - dt);
      }
      if (state.replay.active) {
        this.gameOverRevealTimer = 0;
      }
      this.alertTimer = 0;
      this.hudAlert.classList.remove('visible');
    } else {
      this.wasGameOver = false;
      this.gameOverRevealTimer = 0;
    }

    const modalBlocking =
      state.badgesModalOpen ||
      state.levelsModalOpen ||
      state.controlsModalOpen ||
      state.hatShopModalOpen;
    const replayCinema = isGameOver && state.replay.active && state.replay.cinemaFullView;
    this.titleModal.classList.toggle('hidden', !isTitle || modalBlocking);
    this.levelCompleteModal.classList.toggle('hidden', !isLevelComplete || modalBlocking);
    this.gameoverModal.classList.toggle(
      'hidden',
      !isGameOver || this.gameOverRevealTimer > 0 || modalBlocking || replayCinema,
    );
    this.badgesModal.classList.toggle('hidden', !state.badgesModalOpen);
    this.levelsModal.classList.toggle('hidden', !state.levelsModalOpen);
    this.controlsModal.classList.toggle('hidden', !state.controlsModalOpen);
    this.hatShopModal.classList.toggle('hidden', !state.hatShopModalOpen);
    this.hudTop.classList.toggle('hidden', isTitle);
    this.touchControls.classList.toggle('show', isPlaying && this.isCoarsePointer && !state.controlsModalOpen);

    // Viral Meme Soundboard HUD bar visibility, clutch save highlight, and shake cleanup
    const showSoundboard = isPlaying && !modalBlocking;
    this.memeSoundboard.classList.toggle('hidden', !showSoundboard);
    this.memeSoundboard.classList.toggle('clutch-ready', showSoundboard && state.soundboard.clutchPromptTimer > 0);
    if (this.soundboardShakeTimer > 0) {
      this.soundboardShakeTimer = Math.max(0, this.soundboardShakeTimer - dt);
      if (this.soundboardShakeTimer === 0) {
        this.memeSoundboard.classList.remove('shake');
      }
    }

    // Sync Controls Settings sliders, live deadzone preview, and chat toggle state
    const cs = state.controlSettings;
    if (document.activeElement !== this.sliderSensitivity) {
      this.sliderSensitivity.value = cs.sensitivity.toFixed(2);
    }
    this.valSensitivity.textContent = `${Math.round(cs.sensitivity * 100)}%`;
    if (document.activeElement !== this.sliderDeadzone) {
      this.sliderDeadzone.value = cs.deadzone.toFixed(2);
    }
    this.valDeadzone.textContent = `${Math.round(cs.deadzone * 100)}%`;
    this.steerPreviewDeadzone.style.width = `${Math.max(0, Math.min(50, cs.deadzone * 200)).toFixed(1)}%`;
    const previewPct = Math.max(5, Math.min(95, 50 + state.player.steerInput * 45));
    this.steerPreviewDot.style.left = `${previewPct.toFixed(1)}%`;

    this.btnHudChat.classList.toggle('active', cs.liveChatEnabled);
    this.btnHudChat.textContent = cs.liveChatEnabled ? 'CHAT ON' : 'CHAT OFF';
    this.btnModalChatToggle.classList.toggle('active', cs.liveChatEnabled);
    this.btnModalChatToggle.textContent = cs.liveChatEnabled ? 'CHAT ON' : 'CHAT OFF';
    this.btnHudControls.classList.toggle('active', state.controlsModalOpen);

    // Slow-Motion Instant Replay Broadcast HUD
    const showReplayHud = isGameOver && state.replay.active && !modalBlocking;
    this.replayHud.classList.toggle('hidden', !showReplayHud);
    if (showReplayHud) {
      const pct = Math.max(0, Math.min(100, state.replay.progress * 100));
      this.replayFill.style.width = `${pct.toFixed(1)}%`;
      const shatterPct =
        state.replay.totalFrames > 1
          ? Math.max(8, Math.min(92, (state.replay.shatterFrameIndex / (state.replay.totalFrames - 1)) * 100))
          : 72;
      this.replayShatterTick.style.left = `${shatterPct.toFixed(1)}%`;
      this.btnReplayClose.classList.toggle('hidden', !replayCinema);
    }
    this.btnWatchReplay.classList.toggle('hidden', state.replay.totalFrames < 8);
    this.camLiveLabel.textContent = showReplayHud ? 'REPLAY 0.35x' : 'LIVE CAM';

    // Frost Crystal Shake-Off Bonus Mini-Game HUD
    const fs = state.player.frostShake;
    const showShakeHud = isPlaying && fs.active;
    this.frostShakeHud.classList.toggle('hidden', !showShakeHud);
    if (showShakeHud) {
      this.frostShakeCount.textContent = `CRYSTALS: ${fs.crystalsRemaining} / ${fs.crystalsTotal} LEFT`;
      this.frostShakeTime.textContent = `${Math.max(0, fs.timeLeft).toFixed(1)}s`;
      const timePct = Math.max(0, Math.min(100, (fs.timeLeft / Math.max(0.1, fs.maxTime)) * 100));
      this.frostShakeFill.style.width = `${timePct.toFixed(1)}%`;
      const pips = this.frostShakePips.children;
      for (let i = 0; i < pips.length; i++) {
        const isRemaining = i < fs.crystalsRemaining;
        const isTarget = i === fs.crystalsRemaining - 1;
        pips[i].classList.toggle('shattered', !isRemaining);
        pips[i].classList.toggle('target', isTarget);
      }
    }

    this.renderHatSelectors(state);
    this.renderProgressionPanels(state);
    this.renderLevelPanels(state);
    this.renderBlizzardLeaderboard(state);
    this.renderDailyLeaderboard(state);

    // Soundpack selector & Viral Meme Filters toggle state
    this.btnSoundpackClassic.classList.toggle('active', state.soundpack === 'classic');
    this.btnSoundpackRetro.classList.toggle('active', state.soundpack === 'retro8bit');
    this.btnSoundpackCartoon.classList.toggle('active', state.soundpack === 'cartoon');
    this.btnTitleMeme.classList.toggle('active', state.memeFiltersEnabled);
    this.btnTitleMeme.setAttribute('aria-pressed', state.memeFiltersEnabled ? 'true' : 'false');
    this.btnTitleMeme.textContent = state.memeFiltersEnabled
      ? '😎 MEME FILTERS: ON'
      : '😎 MEME FILTERS: OFF';
    this.btnHudMeme.classList.toggle('active', state.memeFiltersEnabled);
    this.btnHudMeme.textContent = state.memeFiltersEnabled ? 'MEME ON' : 'MEME OFF';

    // Toast timer & queue progression
    if (this.activeToastTimer > 0) {
      this.activeToastTimer -= dt;
      if (this.activeToastTimer <= 0) {
        if (this.toastQueue.length > 0) {
          this.presentNextToast();
        } else {
          this.toastEl.classList.remove('visible');
        }
      }
    }

    // Webcam, Voice & Audio button states
    this.btnTitleWebcam.textContent = state.webcamEnabled
      ? 'FACE TILT: ON (WEBCAM)'
      : 'USE FACE TILT (WEBCAM)';
    this.btnTitleWebcam.classList.toggle('active', state.webcamEnabled);
    this.titleWebcamStatus.textContent =
      state.webcamStatus !== 'Off' ? state.webcamStatus : '';

    this.btnHudWebcam.textContent = state.webcamEnabled ? 'CAM ON' : 'CAM OFF';
    this.btnHudWebcam.classList.toggle('active', state.webcamEnabled);
    this.btnHudVoice.textContent = state.voiceEnabled ? 'VOICE ON' : 'VOICE OFF';
    this.btnHudVoice.classList.toggle('active', state.voiceEnabled);
    this.btnHudMute.textContent = state.muted ? 'MUTED' : 'SOUND ON';

    const isUltra = state.graphicsQuality === 'ultra8k';
    this.btnHudQuality.textContent = isUltra ? '8K' : 'HIGH';
    this.btnHudQuality.classList.toggle('quality-ultra', isUltra);
    this.btnTitleQuality.textContent = isUltra ? '3D: ULTRA 8K' : '3D: HIGH';
    this.btnTitleQuality.classList.toggle('active', isUltra);

    // Level Progress / Mode Status HUD bar
    const isLevelMode = state.gameMode === 'levels';
    const isBlizzardMode = state.gameMode === 'blizzard';
    const isDailyMode = state.gameMode === 'daily';
    if (isLevelMode) {
      const lvl = getLevelConfig(state.currentLevel);
      this.hudLevelLabel.textContent = `LVL ${lvl.level}/${TOTAL_LEVELS}`;
      this.hudLevelName.textContent = lvl.name;
      this.hudLevelTime.textContent = `${Math.min(lvl.targetSeconds, state.player.elapsed).toFixed(1)} / ${lvl.targetSeconds}s`;
      this.hudLevelTrack.classList.remove('hidden');
      this.hudLevelFill.style.width = `${Math.round(Math.max(0, Math.min(1, state.levelProgress)) * 100)}%`;
    } else if (isBlizzardMode) {
      const floePct = Math.round(Math.max(44, Math.min(100, (state.player.floeScale || 1) * 100)));
      this.hudLevelLabel.textContent = 'ENDLESS BLIZZARD';
      this.hudLevelName.textContent = `FLOE ${floePct}%`;
      this.hudLevelTime.textContent = `${state.player.elapsed.toFixed(1)}s`;
      this.hudLevelTrack.classList.remove('hidden');
      this.hudLevelFill.style.width = `${floePct}%`;
    } else if (isDailyMode) {
      const seed = state.dailyChallengeSeed;
      this.hudLevelLabel.textContent = `DAILY ${seed.seedCode}`;
      this.hudLevelName.textContent = `${seed.modifier.badge} ${seed.modifier.shortName}`;
      this.hudLevelTime.textContent = `${state.player.elapsed.toFixed(1)}s`;
      this.hudLevelTrack.classList.add('hidden');
    } else {
      this.hudLevelLabel.textContent = 'ENDLESS ARCADE';
      this.hudLevelName.textContent = 'Survive the Glacier';
      this.hudLevelTime.textContent = `${state.player.elapsed.toFixed(1)}s`;
      this.hudLevelTrack.classList.add('hidden');
    }

    // Score & integrity
    this.hudScore.textContent = String(Math.floor(state.score));
    this.hudBest.textContent = String(Math.floor(state.bestScore));
    this.hudMult.textContent = `x${state.player.multiplier}`;

    const integrity = Math.max(0, Math.min(100, Math.round(state.player.iceIntegrity)));
    this.hudIntegrityPct.textContent = `${integrity}%`;
    this.hudIntegrityFill.style.width = `${integrity}%`;
    if (integrity < 30) {
      this.hudIntegrityFill.style.background = 'linear-gradient(90deg, #ef4444, #f97316)';
    } else if (integrity < 60) {
      this.hudIntegrityFill.style.background = 'linear-gradient(90deg, #f59e0b, #fde047)';
    } else {
      this.hudIntegrityFill.style.background = 'linear-gradient(90deg, #38bdf8, #67e8f9)';
    }

    // Balance needle position & tighter danger masks for high levels / shrinking blizzard floe
    const limitMaskPct = Math.max(0, Math.round((1 - state.player.safeBalanceLimit) * 46));
    this.balanceLimitLeft.style.width = `${limitMaskPct}%`;
    this.balanceLimitRight.style.width = `${limitMaskPct}%`;
    const pct = Math.max(4, Math.min(96, 50 + state.player.tilt * 46));
    this.balanceNeedle.style.left = `${pct}%`;
    this.balanceNeedle.parentElement?.classList.toggle(
      'slippery-active',
      isPlaying && state.player.slipperyActive,
    );

    // Directional Wind Gauge HUD (calm, telegraph anticipation, active gust / extreme windstorm)
    const wind = state.player.windForce;
    const windPhase = state.player.windPhase;
    const windDir = state.player.windDir !== 0 ? state.player.windDir : Math.sign(wind);
    const windMag = Math.min(1, Math.abs(wind));
    const isTelegraph = isPlaying && windPhase === 'telegraph';
    const isActiveGust = isPlaying && (windPhase === 'gust' || windPhase === 'subsiding') && windMag > 0.08;
    const isExtreme = state.player.isExtremeWindstorm && (isTelegraph || isActiveGust);

    this.hudWindBar.classList.toggle('phase-calm', !isTelegraph && !isActiveGust);
    this.hudWindBar.classList.toggle('phase-telegraph', isTelegraph && !isExtreme);
    this.hudWindBar.classList.toggle('phase-gust', isActiveGust && !isExtreme);
    this.hudWindBar.classList.toggle('phase-extreme', isExtreme);
    this.hudWindBar.classList.toggle('dir-left', (isTelegraph || isActiveGust) && windDir < 0);
    this.hudWindBar.classList.toggle('dir-right', (isTelegraph || isActiveGust) && windDir > 0);

    if (isTelegraph) {
      const warnPct = Math.round(Math.max(0.08, Math.min(1, state.player.windWarning)) * 100);
      this.hudWindArrow.textContent = windDir > 0 ? '▶▶' : '◀◀';
      this.hudWindText.textContent = isExtreme ? 'EXTREME STORM!' : 'GUST INCOMING';
      this.hudWindFill.style.width = `${warnPct}%`;
      const edgeAlpha = (0.18 + state.player.windWarning * (isExtreme ? 0.38 : 0.24)).toFixed(2);
      this.windEdgeLeft.style.opacity = windDir > 0 ? edgeAlpha : '0';
      this.windEdgeRight.style.opacity = windDir < 0 ? edgeAlpha : '0';
    } else if (isActiveGust) {
      this.hudWindArrow.textContent = windDir > 0 ? '▶▶' : '◀◀';
      this.hudWindText.textContent = isExtreme
        ? windDir > 0
          ? 'EXTREME STORM ▶'
          : '◀ EXTREME STORM'
        : windDir > 0
          ? 'GUST RIGHT'
          : 'GUST LEFT';
      this.hudWindFill.style.width = `${Math.round(windMag * 100)}%`;
      const edgeScale = isExtreme ? 0.9 : 0.72;
      this.windEdgeLeft.style.opacity = windDir > 0 ? String((windMag * edgeScale).toFixed(2)) : '0';
      this.windEdgeRight.style.opacity = windDir < 0 ? String((windMag * edgeScale).toFixed(2)) : '0';
    } else {
      this.hudWindArrow.textContent = '•';
      this.hudWindText.textContent = 'WIND CALM';
      this.hudWindFill.style.width = '0%';
      this.windEdgeLeft.style.opacity = '0';
      this.windEdgeRight.style.opacity = '0';
    }

    // Viewer counter formatting & PiP reaction card mood framing
    const v = state.player.viewers;
    this.hudViewers.textContent = v >= 1000 ? `${(v / 1000).toFixed(1)}K` : String(Math.round(v));
    this.camCaption.textContent = state.player.caption;

    const mood = state.player.mood;
    this.reactionCard.classList.toggle('mood-shocked', mood === 'shocked');
    this.reactionCard.classList.toggle('mood-panicked', mood === 'panicked');
    this.reactionCard.classList.toggle('mood-clutch', mood === 'clutch');
    this.reactionCard.classList.toggle('mood-splashed', mood === 'splashed');
    this.reactionCard.classList.toggle('mood-wind', (isTelegraph || isActiveGust) && mood === 'focused');

    // Alert pill countdown
    if (this.alertTimer > 0) {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) {
        this.hudAlert.classList.remove('visible');
      }
    }

    // Level complete celebration modal details
    if (isLevelComplete) {
      const lvl = getLevelConfig(state.currentLevel);
      const isFinal = lvl.level >= TOTAL_LEVELS;
      const nextLvl = isFinal ? lvl : getLevelConfig(lvl.level + 1);
      const unlockedNewChapter = !isFinal && nextLvl.chapter > lvl.chapter;
      this.lcHeadline.textContent = isFinal
        ? 'ARCTIC CHAMPION!'
        : unlockedNewChapter
          ? `CHAPTER ${lvl.chapter} COMPLETE!`
          : `LEVEL ${lvl.level} CLEARED!`;
      this.lcSubtitle.textContent = isFinal
        ? 'Incredible! You conquered all 60 arctic levels of Frosty Face Tilt!'
        : unlockedNewChapter
          ? `New Chapter Unlocked: ${nextLvl.chapterName}!`
          : `${lvl.name} mastered! Penguins are cheering for you!`;
      this.lcScore.textContent = String(Math.floor(state.score));
      this.lcTime.textContent = `${state.player.elapsed.toFixed(1)}s`;
      this.lcIce.textContent = `${integrity}%`;
      const showLcCrystals = state.lastRunCrystalsEarned > 0;
      this.lcCrystalBanner.classList.toggle('hidden', !showLcCrystals);
      if (showLcCrystals) {
        this.lcCrystalEarned.textContent = `+${state.lastRunCrystalsEarned} 💎 ICE CRYSTALS`;
        this.lcCrystalDetail.textContent = state.lastRunCrystalBreakdown;
      }
      this.lcNextPreview.classList.toggle('hidden', isFinal);
      if (!isFinal) {
        this.lcNextEyebrow.textContent = unlockedNewChapter
          ? `❄ NEW CHAPTER ${nextLvl.chapter} · LEVEL ${nextLvl.level}`
          : `UP NEXT · LEVEL ${nextLvl.level} ${'❄'.repeat(nextLvl.difficultyRating)}`;
        this.lcNextEyebrow.style.color = nextLvl.chapterAccent;
        this.lcNextDetail.textContent = `${nextLvl.name} · ${nextLvl.hazardSummary} · ${nextLvl.targetSeconds}s`;
      }
      this.btnNextLevel.textContent = isFinal ? 'PLAY LEVEL 60 AGAIN' : `NEXT: LEVEL ${lvl.level + 1} ▶`;

      const starEls = this.lcStars.querySelectorAll('.star-icon');
      starEls.forEach((el, idx) => {
        el.classList.toggle('earned', idx < state.lastClearedStars);
      });
    }

    // Game over screen details
    if (isGameOver) {
      this.goScore.textContent = String(Math.floor(state.score));
      this.goBest.textContent = String(Math.floor(state.bestScore));
      this.goCracks.textContent = String(state.player.cracksSurvived);
      const showGoCrystals = state.lastRunCrystalsEarned > 0;
      this.goCrystalBanner.classList.toggle('hidden', !showGoCrystals);
      if (showGoCrystals) {
        this.goCrystalEarned.textContent = `+${state.lastRunCrystalsEarned} 💎 ICE CRYSTALS`;
        this.goCrystalDetail.textContent = state.lastRunCrystalBreakdown;
      }
      this.goNewBest.classList.toggle('hidden', !isNewBest);
      this.goBlizzardLb.classList.toggle('hidden', !isBlizzardMode);
      this.goDailyLb.classList.toggle('hidden', !isDailyMode);
      this.btnRetry.textContent = isLevelMode
        ? `RETRY LEVEL ${state.currentLevel}`
        : isBlizzardMode
          ? 'BRAVE BLIZZARD AGAIN'
          : isDailyMode
            ? 'RETRY DAILY CHILL'
            : 'PLAY AGAIN';

      if (state.player.failReason === 'shattered') {
        this.goHeadline.textContent = 'ICE SHATTERED!';
        this.goReaction.textContent = `You lasted ${state.player.elapsed.toFixed(1)}s until the whole ice sheet gave way!`;
      } else {
        this.goHeadline.textContent = isBlizzardMode
          ? 'BLIZZARD PLUNGE!'
          : isDailyMode
            ? 'DAILY CHILL SPLASH!'
            : 'TOTAL ICE BATH!';
        this.goReaction.textContent = `Splash! You balanced for ${state.player.elapsed.toFixed(1)}s before tipping off!`;
      }
    }
  }
}
