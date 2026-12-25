import * as THREE from 'three';
import {
  BADGE_CATALOG,
  HAT_CATALOG,
  type BadgeId,
  type BlizzardLeaderboardEntry,
  type ControlSettings,
  type DailyLeaderboardEntry,
  type FrostShakeState,
  type GameHandle,
  type GameMode,
  type GameState,
  type GraphicsQuality,
  type HatId,
  type InstantReplayState,
  type LevelConfig,
  type LiveChatEvent,
  type MemeFilterId,
  type MemeSoundId,
  type PenguinMood,
  type PenguinRaider,
  type PenguinRaidState,
  type PlayerState,
  type ReactionMood,
  type ReplayFrame,
  type SoundpackId,
  type WindPhase,
} from './types';
import { getLevelConfig, TOTAL_LEVELS } from './levels';
import { AudioManager, type VoiceTauntCategory } from './audio';
import { FaceTiltTracker } from './faceTracker';
import { FrostOverlayRenderer } from './frostOverlay';
import { ReactionCamRenderer } from './reactionCam';
import { createWinterWorld, replaceCanvasElement, type IWinterWorld } from './world';
import { WinterWorld2D } from './worldFallback2d';
import { GameUI } from './ui';
import { LiveChatController } from './liveChat';
import {
  createDefaultProgression,
  getDailyChallengeForDate,
  getHatDisplayName,
  getLocalDateKey,
  recordDailyPlay,
} from './progression';
import {
  createSeededRng,
  getDailyChillConfig,
  mergeDailyLeaderboard,
} from './dailyChill';
import {
  DEFAULT_CONTROL_SETTINGS,
  flushCloudSaveNow,
  hydrateCloudSave,
  loadBestScore,
  loadBestSurvival,
  loadBlizzardLeaderboard,
  loadControlSettings,
  loadDailyLeaderboard,
  loadGraphicsQuality,
  loadHatProgress,
  loadIceCrystals,
  loadLevelProgress,
  loadMemeFiltersEnabled,
  loadMutedSetting,
  loadProgression,
  loadSoundpack,
  loadVoiceEnabledSetting,
  registerAutoSave,
  sanitizeBlizzardLeaderboard,
  sanitizeControlSettings,
  saveBestScore,
  saveBestSurvival,
  saveBlizzardLeaderboard,
  saveControlSettings,
  saveDailyLeaderboard,
  saveGraphicsQuality,
  saveHatProgress,
  saveIceCrystals,
  saveLevelProgress,
  saveMemeFiltersEnabled,
  saveMutedSetting,
  saveProgression,
  saveSoundpack,
  saveVoiceEnabledSetting,
} from './platform';
import { REWARD_IDS, ytPlayables } from './ytPlayables';

const FIXED_STEP = 1 / 60;
const REPLAY_PRE_FRAMES = 156; // ~2.6s before shatter
const REPLAY_POST_FRAMES = 48; // ~0.8s of shatter & plunge aftermath
const REPLAY_SPEED = 0.35;
const MEME_FILTER_CYCLE: readonly MemeFilterId[] = [
  'floating_tears',
  'laser_eyes',
  'epic_sunglasses',
] as const;

class FrostyFaceTiltApp {
  private canvas: HTMLCanvasElement;
  private world: IWinterWorld;
  private frostOverlay: FrostOverlayRenderer;
  private audio: AudioManager;
  private faceTracker: FaceTiltTracker;
  private reactionCam: ReactionCamRenderer;
  private ui: GameUI;
  private liveChat: LiveChatController;

  private timer = new THREE.Timer();
  private accumulator = 0;
  private paused = false;
  private systemPaused = false;
  private adInProgress = false;
  private completedRuns = 0;
  private lastInterstitialMs = 0;
  private reviveUsedThisRun = false;
  private isNewBest = false;
  private contextLostTimer: number | null = null;
  private ytUnsubs: Array<() => void> = [];

  // Input state
  private keys = new Set<string>();
  private mouseSteer = 0;
  private mouseActive = false;
  private mouseIdleTimer = 0;
  private lastMouseX = 0;
  private lastTouchX = 0;
  private lastShakeKeyDir: -1 | 0 | 1 = 0;
  private lastTouchBtnDir: -1 | 0 | 1 = 0;
  private lastFaceTiltForShake = 0;
  private lastMotionShakeAt = 0;
  private touchDragSteer = 0;
  private touchDragActive = false;
  private touchDragStartX = 0;
  private touchBtnDir: -1 | 0 | 1 = 0;
  private smoothedSteer = 0;
  private manualTestSteer: number | null = null;

  // Director timers & wind gust envelope
  private crackTimer = 3.2;
  private windTimer = 4.2;
  private windPhase: WindPhase = 'calm';
  private windDir: -1 | 0 | 1 = 0;
  private windPhaseTimer = 0;
  private windPhaseDuration = 0;
  private windPeakStrength = 0;
  private windSubsidingStart = 0;
  private windGustCount = 0;
  private isExtremeWindstorm = false;
  private pendingDoubleGustDir: -1 | 1 | null = null;
  private activeLevelConfig: LevelConfig = getLevelConfig(1);
  private dangerHoldTime = 0;
  private peakDangerTilt = 0;
  private clutchTimer = 0;
  private relievedTimer = 0;
  private penguinCheerTimer = 0;
  private creakCooldown = 0;
  private groanCooldown = 0;
  private woahCooldown = 0;
  private vocalSfxCooldown = 0;
  private voiceTauntCooldown = 0;
  private voiceTauntCaptionTimer = 0;
  private penguinGaspCooldown = 0;
  private penguinCheerSfxCooldown = 0;
  private penguinLaughCooldown = 0;
  private pendingGameOverLaughTimer = 0;
  private wobblePrevVelSign = 0;
  private wobbleReversals = 0;
  private wobbleWindowTimer = 0;
  private slipperySpawnTimer = 8.0;
  private slipperyTimeLeft = 0;
  private slipperyTargetIntensity = 0;
  private slipperyDriftDir: -1 | 1 = 1;
  private crackShockTimer = 0;
  private milestoneNext = 250;
  private lastIntegrityThreshold = 100;
  private frostShakeCooldown = 22;
  private frostShakeTriggeredThisLevel = false;
  private penguinRaidTimer = 11.5;
  private nextRaiderId = 1;
  private blizzardFloeWarnStep = 0;
  private dailyRng: (() => number) | null = null;
  private dailyReversalDoneForGust = false;

  // Viral Meme Filter dynamic cycling state
  private memeCycleIdx = 0;
  private memeHoldTimer = 0;
  private memeSwitchTimer = 0;

  // Slow-Motion Instant Replay ring buffer
  private replayBuffer: ReplayFrame[] = [];
  private replayPlayhead = 0;
  private replayPostRecordFrames = 0;
  private replayFallProgress = 0;
  private replayPendingCrackSide: -1 | 0 | 1 = 0;
  private replayPlayerView: PlayerState | null = null;

  public state: GameState = {
    screen: 'title',
    gameMode: 'levels',
    currentLevel: 1,
    highestUnlockedLevel: 1,
    levelTargetSeconds: getLevelConfig(1).targetSeconds,
    levelProgress: 0,
    levelStars: {},
    lastClearedStars: 0,
    score: 0,
    bestScore: 0,
    bestSurvival: 0,
    lives: 1,
    webcamEnabled: false,
    webcamStatus: 'Off',
    muted: false,
    soundpack: 'classic',
    memeFiltersEnabled: true,
    memeFilterPreview: 'none',
    voiceEnabled: true,
    voiceTauntCaption: '',
    graphicsQuality: 'ultra8k',
    rendererMode: 'webgl',
    controlSettings: { ...DEFAULT_CONTROL_SETTINGS },
    equippedHat: 'icicle_crown',
    unlockedHats: ['icicle_crown'],
    iceCrystals: 0,
    lastRunCrystalsEarned: 0,
    lastRunCrystalBreakdown: '',
    progression: createDefaultProgression(['icicle_crown']),
    blizzardLeaderboard: [],
    lastBlizzardEntryId: null,
    dailyChallengeSeed: getDailyChillConfig(getLocalDateKey()),
    dailyLeaderboard: mergeDailyLeaderboard(getLocalDateKey(), []),
    lastDailyEntryId: null,
    badgesModalOpen: false,
    levelsModalOpen: false,
    controlsModalOpen: false,
    hatShopModalOpen: false,
    soundboard: {
      clutchPromptTimer: 0,
      lastTriggered: null,
      lastTriggeredTimer: 0,
      totalTriggersRun: 0,
    },
    replay: this.createFreshReplayState(),
    player: this.createFreshPlayer(),
  };

  constructor() {
    ytPlayables.installHealthHooks();

    const existingCanvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
    if (existingCanvas) {
      this.canvas = existingCanvas;
    } else {
      this.canvas = document.createElement('canvas');
      this.canvas.id = 'game-canvas';
      document.body.prepend(this.canvas);
    }

    this.world = createWinterWorld(this.canvas);
    this.canvas = this.world.canvas;
    this.state.rendererMode = this.world.mode;

    let frostCanvas = document.getElementById('frost-overlay-canvas') as HTMLCanvasElement | null;
    if (!frostCanvas) {
      frostCanvas = document.createElement('canvas');
      frostCanvas.id = 'frost-overlay-canvas';
      document.body.appendChild(frostCanvas);
    }
    this.frostOverlay = new FrostOverlayRenderer(frostCanvas);

    this.audio = new AudioManager();
    this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
    this.state.muted = this.audio.isMuted();
    this.faceTracker = new FaceTiltTracker();
    this.faceTracker.setControlSettings(
      this.state.controlSettings.sensitivity,
      this.state.controlSettings.deadzone,
    );
    this.liveChat = new LiveChatController(
      document.getElementById('live-chat-panel'),
      document.getElementById('live-chat-feed'),
    );
    this.liveChat.setEnabled(this.state.controlSettings.liveChatEnabled);

    this.ui = new GameUI({
      onStart: () => {
        void this.handleStartAction();
      },
      onRetry: () => {
        void this.handleRetryAction();
      },
      onNextLevel: () => {
        void this.handleNextLevelAction();
      },
      onSelectMode: (mode) => this.setGameMode(mode),
      onSelectSoundpack: (pack) => this.setSoundpack(pack),
      onToggleMemeFilters: () => this.toggleMemeFilters(),
      onSelectLevel: (level) => {
        if (this.selectLevel(level)) {
          this.state.levelsModalOpen = false;
          if (this.state.screen !== 'title') {
            this.startGame();
          }
        }
      },
      onOpenLevels: () => this.openLevelsModal(),
      onCloseLevels: () => this.closeLevelsModal(),
      onOpenControls: () => this.openControlsModal(),
      onCloseControls: () => this.closeControlsModal(),
      onOpenHatShop: () => this.openHatShop(),
      onCloseHatShop: () => this.closeHatShop(),
      onBuyOrEquipHat: (hatId) => {
        this.buyOrEquipHat(hatId);
      },
      onRewardedSecondWind: () => {
        void this.handleRewardedSecondWind();
      },
      onRewardedCrystals: () => {
        void this.handleRewardedCrystals();
      },
      onTriggerMemeSound: (soundId) => this.triggerMemeSound(soundId),
      onUpdateControlSettings: (partial) => this.setControlSettings(partial),
      onResetControlSettings: () => this.resetControlSettings(),
      onToggleLiveChat: () => this.toggleLiveChat(),
      onToggleWebcam: () => this.toggleWebcam(),
      onToggleMute: () => this.toggleMute(),
      onToggleVoice: () => this.toggleVoice(),
      onToggleQuality: () => this.toggleGraphicsQuality(),
      onWatchReplay: () => this.watchInstantReplay(),
      onCloseReplay: () => this.closeInstantReplay(),
      onTouchLean: (dir) => {
        if (dir !== 0 && dir !== this.lastTouchBtnDir && this.state.player.frostShake.active) {
          this.shakeFrostCrystal(0.54);
        }
        if (dir !== 0) this.lastTouchBtnDir = dir;
        this.touchBtnDir = dir;
      },
      onSelectHat: (hatId) => {
        this.selectHat(hatId);
      },
      onOpenBadges: () => this.openBadgesModal(),
      onCloseBadges: () => this.closeBadgesModal(),
    });
    this.reactionCam = new ReactionCamRenderer(this.ui.reactionCanvas);

    this.bindEvents();
    this.ytUnsubs.push(
      ytPlayables.onAudioEnabledChange((isAudioEnabled) => {
        this.audio.setSystemAudioEnabled(isAudioEnabled);
        this.state.muted = this.audio.isMuted();
      }),
      ytPlayables.onPause(() => {
        this.handleSystemPause();
      }),
      ytPlayables.onResume(() => {
        this.handleSystemResume();
      }),
    );
    this.exposeGameHandle();

    // Render first frame immediately and signal firstFrameReady BEFORE gameReady
    this.world.update(0, this.state.player, false);
    this.renderWorldSafe();
    this.ui.sync(this.state, 0, this.isNewBest);
    ytPlayables.notifyFirstFrameReady();

    void this.hydrateStorage();

    // Start loop immediately so the live winter wonderland animates behind the title screen
    this.timer.connect(document);
    requestAnimationFrame((t) => this.loop(t));
  }

  private createFreshReplayState(): InstantReplayState {
    return {
      active: false,
      cinemaFullView: false,
      speed: REPLAY_SPEED,
      progress: 0,
      totalFrames: 0,
      shatterFrameIndex: 0,
      tipSide: 1,
      failReason: null,
    };
  }

  private createFreshFrostShake(): FrostShakeState {
    return {
      active: false,
      crystalsRemaining: 0,
      crystalsTotal: 6,
      timeLeft: 0,
      maxTime: 6.5,
      progress: 0,
      bonusEarned: 0,
      completed: false,
      justShatteredTimer: 0,
      shakeImpulse: 0,
    };
  }

  private createFreshPenguinRaid(): PenguinRaidState {
    return {
      active: false,
      raiders: [],
      netTorque: 0,
      bumpImpulse: 0,
      snatchTimer: 0,
      totalRaidsSurvived: 0,
    };
  }

  private createFreshPlayer() {
    const lvl = this.activeLevelConfig ?? getLevelConfig(1);
    const mode = this.state?.gameMode ?? 'levels';
    const dailySeed = this.state?.dailyChallengeSeed ?? getDailyChillConfig(getLocalDateKey());
    return {
      tilt: 0,
      tiltVel: 0,
      steerInput: 0,
      safeBalanceLimit: mode === 'levels' ? lvl.safeBalanceLimit : mode === 'daily' ? 0.94 : 1.0,
      iceIntegrity: 100,
      windForce: 0,
      windPhase: 'calm' as WindPhase,
      windDir: 0 as -1 | 0 | 1,
      windWarning: 0,
      isExtremeWindstorm: false,
      extremeStormsSurvived: 0,
      clutchSavesRun: 0,
      frostDanger: 0,
      slipperyActive: false,
      slipperyIntensity: 0,
      slipperyTimeLeft: 0,
      blizzardIntensity:
        mode === 'levels'
          ? lvl.blizzardIntensity
          : mode === 'blizzard'
            ? 0.68
            : mode === 'daily'
              ? 0.42
              : 0.1,
      atmosphere:
        mode === 'levels'
          ? lvl.atmosphere
          : mode === 'blizzard'
            ? 'blizzard'
            : mode === 'daily'
              ? dailySeed.atmosphere
              : 'sunny',
      floeScale: 1.0,
      motionBlurIntensity: 0,
      motionBlurDir: 0,
      frostShake: this.createFreshFrostShake(),
      penguinRaid: this.createFreshPenguinRaid(),
      mood: 'chill' as ReactionMood,
      activeMemeFilter: 'none' as MemeFilterId,
      penguinMood: 'waddle' as PenguinMood,
      caption: "CHILLIN'",
      viewers: 1200,
      multiplier: 1,
      cracksSurvived: 0,
      elapsed: 0,
      failReason: null as 'tipped' | 'shattered' | null,
    };
  }

  private nextRand(): number {
    if (this.state.gameMode === 'daily' && this.dailyRng) {
      return this.dailyRng();
    }
    return Math.random();
  }

  private persistLevelProgress(): void {
    saveLevelProgress({
      highestUnlockedLevel: this.state.highestUnlockedLevel,
      selectedLevel: this.state.currentLevel,
      levelStars: this.state.levelStars,
      gameMode: this.state.gameMode,
    });
  }

  private async hydrateStorage(): Promise<void> {
    const today = getLocalDateKey();
    try {
      await Promise.all([hydrateCloudSave(), ytPlayables.getLanguage()]);

      const [
        best,
        bestSurv,
        hatProg,
        crystals,
        lvlProg,
        blizLb,
        dailyLb,
        muted,
        pack,
        memeEnabled,
        voiceEnabled,
        quality,
        settings,
      ] = await Promise.all([
        loadBestScore(),
        loadBestSurvival(),
        loadHatProgress(),
        loadIceCrystals(),
        loadLevelProgress(),
        loadBlizzardLeaderboard(),
        loadDailyLeaderboard(today),
        loadMutedSetting(),
        loadSoundpack(),
        loadMemeFiltersEnabled(),
        loadVoiceEnabledSetting(),
        loadGraphicsQuality(),
        loadControlSettings(),
      ]);

      this.state.bestScore = Math.max(this.state.bestScore, best);
      if (this.state.bestScore > 0) {
        void ytPlayables.sendScore(this.state.bestScore);
      }
      this.state.bestSurvival = Math.max(this.state.bestSurvival, bestSurv);
      this.state.iceCrystals = Math.max(this.state.iceCrystals, crystals);
      this.state.blizzardLeaderboard = sanitizeBlizzardLeaderboard([
        ...this.state.blizzardLeaderboard,
        ...blizLb,
      ]);
      this.state.dailyLeaderboard = dailyLb;
      for (const h of hatProg.unlockedHats) {
        if (!this.state.unlockedHats.includes(h)) {
          this.state.unlockedHats.push(h);
        }
      }
      if (this.state.unlockedHats.includes(hatProg.equippedHat)) {
        this.state.equippedHat = hatProg.equippedHat;
      }
      this.checkHatUnlocks(false);

      this.state.highestUnlockedLevel = Math.max(
        this.state.highestUnlockedLevel,
        lvlProg.highestUnlockedLevel,
      );
      this.state.currentLevel = Math.max(
        1,
        Math.min(this.state.highestUnlockedLevel, lvlProg.selectedLevel),
      );
      this.state.levelStars = { ...lvlProg.levelStars };
      this.state.gameMode = lvlProg.gameMode;
      this.activeLevelConfig = getLevelConfig(this.state.currentLevel);
      this.state.levelTargetSeconds = this.activeLevelConfig.targetSeconds;
      if (this.state.screen === 'title') {
        this.state.player.atmosphere =
          this.state.gameMode === 'levels'
            ? this.activeLevelConfig.atmosphere
            : this.state.gameMode === 'blizzard'
              ? 'blizzard'
              : this.state.gameMode === 'daily'
                ? this.state.dailyChallengeSeed.atmosphere
                : 'sunny';
        this.state.player.blizzardIntensity =
          this.state.gameMode === 'levels'
            ? this.activeLevelConfig.blizzardIntensity * 0.5
            : this.state.gameMode === 'blizzard'
              ? 0.68
              : this.state.gameMode === 'daily'
                ? 0.35
                : 0.1;
      }

      const loadedProg = await loadProgression(this.state.unlockedHats);
      this.state.progression = loadedProg;

      this.audio.setMuted(muted);
      this.state.muted = this.audio.isMuted();

      this.state.soundpack = pack;
      this.audio.setSoundpack(pack);

      this.state.memeFiltersEnabled = memeEnabled;

      this.state.voiceEnabled = voiceEnabled;
      this.audio.setVoiceEnabled(voiceEnabled);

      this.state.graphicsQuality = quality;
      this.world.setGraphicsQuality?.(quality);
      this.frostOverlay.setGraphicsQuality(quality);

      this.state.controlSettings = settings;
      this.faceTracker.setControlSettings(settings.sensitivity, settings.deadzone);
      this.liveChat.setEnabled(settings.liveChatEnabled);
    } catch {
      ytPlayables.logWarning();
    } finally {
      this.ui.sync(this.state, 0, this.isNewBest);
      ytPlayables.notifyGameReady();
    }

    registerAutoSave(() => ({
      bestScore: this.state.bestScore,
      bestSurvival: this.state.bestSurvival,
      unlockedHats: this.state.unlockedHats,
      equippedHat: this.state.equippedHat,
      iceCrystals: this.state.iceCrystals,
      progression: this.state.progression,
      blizzardLeaderboard: this.state.blizzardLeaderboard,
      soundpack: this.state.soundpack,
      memeFiltersEnabled: this.state.memeFiltersEnabled,
      controlSettings: this.state.controlSettings,
      levelProgress: {
        highestUnlockedLevel: this.state.highestUnlockedLevel,
        selectedLevel: this.state.currentLevel,
        levelStars: this.state.levelStars,
        gameMode: this.state.gameMode,
      },
    }));
  }

  private handleSystemPause(): void {
    this.systemPaused = true;
    this.paused = true;
    this.audio.setSystemPaused(true);
    this.state.muted = this.audio.isMuted();
    void flushCloudSaveNow();
  }

  private handleSystemResume(): void {
    this.systemPaused = false;
    this.paused = this.adInProgress;
    this.audio.setSystemPaused(false);
    this.state.muted = this.audio.isMuted();
    this.timer.update();
  }

  private async requestInterstitialSafely(): Promise<void> {
    if (this.adInProgress) return;
    this.adInProgress = true;
    this.paused = true;
    this.audio.setAdPlaying(true);
    this.state.muted = this.audio.isMuted();
    try {
      const ok = await ytPlayables.requestInterstitialAd();
      if (ok) {
        this.lastInterstitialMs = Date.now();
      }
    } finally {
      this.adInProgress = false;
      this.paused = this.systemPaused;
      this.audio.setAdPlaying(false);
      this.state.muted = this.audio.isMuted();
      this.timer.update();
    }
  }

  private async maybeShowInterstitialBeforeAction(): Promise<void> {
    if (this.adInProgress) return;
    if (this.completedRuns >= 1 && Date.now() - this.lastInterstitialMs >= 45000) {
      await this.requestInterstitialSafely();
    }
  }

  private async handleStartAction(): Promise<void> {
    if (this.adInProgress) return;
    this.startGame();
  }

  private async handleRetryAction(): Promise<void> {
    if (this.adInProgress) return;
    await this.maybeShowInterstitialBeforeAction();
    this.startGame();
  }

  private async handleNextLevelAction(): Promise<void> {
    if (this.adInProgress) return;
    await this.maybeShowInterstitialBeforeAction();
    this.nextLevel();
  }

  private async handleRewardedSecondWind(): Promise<void> {
    if (this.adInProgress || this.state.screen !== 'gameover' || this.reviveUsedThisRun) return;
    this.adInProgress = true;
    this.paused = true;
    this.ui.setSecondWindAdState(true, 'LOADING AD...', true);
    this.ui.setSecondWindAdNotice('');
    this.audio.setAdPlaying(true);
    this.state.muted = this.audio.isMuted();

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.SECOND_WIND);
    } catch {
      earned = false;
    } finally {
      this.adInProgress = false;
      this.paused = this.systemPaused;
      this.audio.setAdPlaying(false);
      this.state.muted = this.audio.isMuted();
      this.timer.update();
    }

    if (!earned) {
      this.ui.setSecondWindAdState(true, '📺 SECOND WIND (AD)', false);
      this.ui.setSecondWindAdNotice(
        ytPlayables.isInPlayablesEnv()
          ? 'Ad closed early — watch the full ad for a Second Wind.'
          : 'Rewarded ads are available when playing on YouTube Playables.',
      );
      return;
    }

    this.reviveUsedThisRun = true;
    this.ui.setSecondWindAdState(false);
    this.ui.setSecondWindAdNotice('');

    const p = this.state.player;
    this.state.screen = 'playing';
    this.state.lives = 1;
    p.failReason = null;
    p.tilt = 0;
    p.tiltVel = 0;
    p.steerInput = 0;
    p.iceIntegrity = Math.max(65, p.iceIntegrity);
    p.windForce = 0;
    p.windPhase = 'calm';
    p.windDir = 0;
    p.windWarning = 0;
    p.isExtremeWindstorm = false;
    p.frostDanger = 0;
    p.slipperyActive = false;
    p.slipperyIntensity = 0;
    p.slipperyTimeLeft = 0;
    p.frostShake.active = false;
    p.penguinRaid.active = false;
    p.penguinRaid.raiders = [];
    p.penguinRaid.netTorque = 0;
    p.mood = 'clutch';
    p.penguinMood = 'cheer';
    p.caption = 'SECOND WIND!!';

    this.windPhase = 'calm';
    this.windDir = 0;
    this.windPhaseTimer = 0;
    this.windTimer = 2.6;
    this.crackTimer = 2.8;
    this.slipperyTimeLeft = 0;
    this.slipperyTargetIntensity = 0;
    this.pendingGameOverLaughTimer = 0;
    this.replayPostRecordFrames = 0;
    this.replayFallProgress = 0;
    this.replayPlayerView = null;
    this.state.replay = this.createFreshReplayState();

    this.world.reset();
    this.frostOverlay.update(0, p, 'playing', false);
    this.audio.unlockAndStartBgm();
    this.audio.play('chime', 0.04);
    this.triggerPenguinCheer(1.1);
    this.liveChat.pushEvent('clutch_save', 2, true);
    this.ui.showAlert('📺 SECOND WIND! KEEP BALANCING!', 'clutch', 1.8);
  }

  private async handleRewardedCrystals(): Promise<void> {
    if (this.adInProgress || !this.state.hatShopModalOpen) return;
    this.adInProgress = true;
    this.paused = true;
    this.ui.setShopAdState(true, 'LOADING AD...', true);
    this.ui.setShopAdNotice('');
    this.audio.setAdPlaying(true);
    this.state.muted = this.audio.isMuted();

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.CRYSTAL_BOOST);
    } catch {
      earned = false;
    } finally {
      this.adInProgress = false;
      this.paused = this.systemPaused;
      this.audio.setAdPlaying(false);
      this.state.muted = this.audio.isMuted();
      this.timer.update();
    }

    this.ui.setShopAdState(true, '📺 +50 💎 FREE CRYSTALS (AD)', false);

    if (!earned) {
      this.ui.setShopAdNotice(
        ytPlayables.isInPlayablesEnv()
          ? 'Ad closed early — watch the full ad to claim +50 Ice Crystals.'
          : 'Rewarded ads are available when playing on YouTube Playables.',
      );
      return;
    }

    this.addIceCrystals(50);
    this.audio.play('chime', 0.04);
    this.triggerPenguinCheer(1.0);
    this.ui.setShopAdNotice('★ +50 Ice Crystals added!');
    this.ui.enqueueToast('REWARD CLAIMED!', '+50 💎 Ice Crystals', 'Spend them on wobbling hats!', 'badge');
  }

  public setControlSettings(partial: Partial<ControlSettings>): void {
    const merged = sanitizeControlSettings({
      ...this.state.controlSettings,
      ...partial,
    });
    this.state.controlSettings = merged;
    this.faceTracker.setControlSettings(merged.sensitivity, merged.deadzone);
    this.liveChat.setEnabled(merged.liveChatEnabled);
    saveControlSettings(merged);
  }

  public resetControlSettings(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.setControlSettings({ ...DEFAULT_CONTROL_SETTINGS });
  }

  public toggleLiveChat(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.setControlSettings({ liveChatEnabled: !this.state.controlSettings.liveChatEnabled });
  }

  public pushChatEvent(event: LiveChatEvent, burstCount = 1): void {
    this.liveChat.pushEvent(event, burstCount, true);
  }

  public openControlsModal(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.state.badgesModalOpen = false;
    this.state.levelsModalOpen = false;
    this.state.hatShopModalOpen = false;
    this.state.controlsModalOpen = true;
  }

  public closeControlsModal(): void {
    if (!this.state.controlsModalOpen) return;
    this.audio.play('click', 0.04);
    this.state.controlsModalOpen = false;
  }

  public setSoundpack(pack: SoundpackId): void {
    const clean: SoundpackId = pack === 'retro8bit' || pack === 'cartoon' ? pack : 'classic';
    this.state.soundpack = clean;
    this.audio.setSoundpack(clean);
    saveSoundpack(clean);
    this.audio.unlockAndStartBgm();
    this.audio.playSoundpackPreview(clean);
    if (this.state.screen === 'playing') {
      const label =
        clean === 'retro8bit'
          ? 'SOUNDPACK: RETRO 8-BIT'
          : clean === 'cartoon'
            ? 'SOUNDPACK: GOOFY CARTOON'
            : 'SOUNDPACK: CLASSIC WINTER';
      this.ui.showAlert(label, 'wind', 1.15);
    }
  }

  public toggleMemeFilters(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.state.memeFiltersEnabled = !this.state.memeFiltersEnabled;
    if (!this.state.memeFiltersEnabled) {
      this.state.memeFilterPreview = 'none';
      this.state.player.activeMemeFilter = 'none';
    }
    saveMemeFiltersEnabled(this.state.memeFiltersEnabled);
    if (this.state.screen === 'playing') {
      this.ui.showAlert(
        this.state.memeFiltersEnabled ? 'MEME FILTERS: ON' : 'MEME FILTERS: OFF',
        'clutch',
        1.1,
      );
    }
  }

  public setMemeFilterPreview(filter: MemeFilterId): void {
    const clean: MemeFilterId =
      filter === 'floating_tears' || filter === 'laser_eyes' || filter === 'epic_sunglasses'
        ? filter
        : 'none';
    this.state.memeFilterPreview = clean;
    this.state.player.activeMemeFilter = clean;
  }

  public triggerMemeFilter(filter: MemeFilterId): void {
    const clean: MemeFilterId =
      filter === 'floating_tears' || filter === 'laser_eyes' || filter === 'epic_sunglasses'
        ? filter
        : 'none';
    this.state.memeFiltersEnabled = true;
    this.state.player.activeMemeFilter = clean;
    this.memeHoldTimer = clean === 'none' ? 0 : 2.5;
    this.memeSwitchTimer = 3.2;
  }

  public setGameMode(mode: GameMode): void {
    const clean: GameMode =
      mode === 'endless' || mode === 'blizzard' || mode === 'daily' ? mode : 'levels';
    if (this.state.gameMode === clean) return;
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.state.gameMode = clean;
    if (clean === 'daily') {
      const today = getLocalDateKey();
      if (this.state.dailyChallengeSeed.dateKey !== today) {
        this.state.dailyChallengeSeed = getDailyChillConfig(today);
        loadDailyLeaderboard(today).then((lb) => {
          this.state.dailyLeaderboard = lb;
        });
      }
    }
    this.activeLevelConfig = getLevelConfig(this.state.currentLevel);
    this.state.levelTargetSeconds = this.activeLevelConfig.targetSeconds;
    if (this.state.screen === 'title') {
      this.state.player.atmosphere =
        clean === 'levels'
          ? this.activeLevelConfig.atmosphere
          : clean === 'blizzard'
            ? 'blizzard'
            : clean === 'daily'
              ? this.state.dailyChallengeSeed.atmosphere
              : 'sunny';
      this.state.player.blizzardIntensity =
        clean === 'levels'
          ? this.activeLevelConfig.blizzardIntensity * 0.5
          : clean === 'blizzard'
            ? 0.68
            : clean === 'daily'
              ? 0.35
              : 0.1;
    }
    this.persistLevelProgress();
  }

  public selectLevel(level: number): boolean {
    const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
    if (clamped > this.state.highestUnlockedLevel) return false;
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.state.gameMode = 'levels';
    this.state.currentLevel = clamped;
    this.activeLevelConfig = getLevelConfig(clamped);
    this.state.levelTargetSeconds = this.activeLevelConfig.targetSeconds;
    if (this.state.screen === 'title') {
      this.state.player.atmosphere = this.activeLevelConfig.atmosphere;
      this.state.player.blizzardIntensity = this.activeLevelConfig.blizzardIntensity * 0.5;
    }
    this.persistLevelProgress();
    return true;
  }

  public startLevel(level: number): void {
    const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(level)));
    if (clamped > this.state.highestUnlockedLevel) {
      this.state.highestUnlockedLevel = clamped;
    }
    this.state.gameMode = 'levels';
    this.state.currentLevel = clamped;
    this.activeLevelConfig = getLevelConfig(clamped);
    this.state.levelTargetSeconds = this.activeLevelConfig.targetSeconds;
    this.persistLevelProgress();
    this.startGame();
  }

  public nextLevel(): void {
    const next = Math.min(TOTAL_LEVELS, this.state.currentLevel + 1);
    this.state.gameMode = 'levels';
    this.state.currentLevel = next;
    this.activeLevelConfig = getLevelConfig(next);
    this.state.levelTargetSeconds = this.activeLevelConfig.targetSeconds;
    this.persistLevelProgress();
    this.startGame();
  }

  public openLevelsModal(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.state.badgesModalOpen = false;
    this.state.controlsModalOpen = false;
    this.state.hatShopModalOpen = false;
    this.state.levelsModalOpen = true;
  }

  public closeLevelsModal(): void {
    if (!this.state.levelsModalOpen) return;
    this.audio.play('click', 0.04);
    this.state.levelsModalOpen = false;
  }

  public openBadgesModal(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.state.levelsModalOpen = false;
    this.state.controlsModalOpen = false;
    this.state.hatShopModalOpen = false;
    this.state.badgesModalOpen = true;
  }

  public closeBadgesModal(): void {
    if (!this.state.badgesModalOpen) return;
    this.audio.play('click', 0.04);
    this.state.badgesModalOpen = false;
  }

  public openHatShop(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    this.state.levelsModalOpen = false;
    this.state.badgesModalOpen = false;
    this.state.controlsModalOpen = false;
    this.state.hatShopModalOpen = true;
    this.ui.setShopAdNotice('');
    this.ui.setShopAdState(true, '📺 +50 💎 FREE CRYSTALS (AD)', this.adInProgress);
  }

  public closeHatShop(): void {
    if (!this.state.hatShopModalOpen) return;
    this.audio.play('click', 0.04);
    this.state.hatShopModalOpen = false;
  }

  public addIceCrystals(amount: number): void {
    const clean = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
    if (clean <= 0) return;
    this.state.iceCrystals += clean;
    saveIceCrystals(this.state.iceCrystals);
  }

  private awardRunCrystals(finalScore: number, beatBest: boolean, clearedLevel: boolean): void {
    const scoreCrystals = finalScore >= 25 ? Math.max(1, Math.floor(finalScore / 100)) : 0;
    const bestBonus = beatBest && finalScore > 0 ? 15 : 0;
    const levelBonus = clearedLevel ? 10 : 0;
    const total = scoreCrystals + bestBonus + levelBonus;

    this.state.lastRunCrystalsEarned = total;
    const parts: string[] = [];
    if (scoreCrystals > 0) parts.push(`+${scoreCrystals} Score`);
    if (levelBonus > 0) parts.push(`+${levelBonus} Level Clear`);
    if (bestBonus > 0) parts.push(`+${bestBonus} New Best!`);
    this.state.lastRunCrystalBreakdown = parts.join(' · ');

    if (total > 0) {
      this.state.iceCrystals += total;
      saveIceCrystals(this.state.iceCrystals);
    }
  }

  public buyOrEquipHat(hatId: HatId): boolean {
    const hat = HAT_CATALOG.find((h) => h.id === hatId);
    if (!hat) return false;

    if (this.state.unlockedHats.includes(hatId)) {
      return this.selectHat(hatId);
    }

    if (this.state.iceCrystals < hat.price) {
      return false;
    }

    this.state.iceCrystals -= hat.price;
    this.state.unlockedHats.push(hatId);
    this.state.equippedHat = hatId;
    saveIceCrystals(this.state.iceCrystals);
    saveHatProgress(this.state.unlockedHats, this.state.equippedHat);

    this.audio.unlockAndStartBgm();
    this.audio.play('chime', 0.04);
    this.triggerPenguinCheer(1.1);
    this.ui.enqueueToast('HAT UNLOCKED!', hat.name, `Equipped for ${hat.price} Ice Crystals!`, 'badge');
    return true;
  }

  public triggerMemeSound(soundId: MemeSoundId): void {
    this.audio.unlockAndStartBgm();
    this.audio.playMemeSound(soundId);

    const sb = this.state.soundboard;
    sb.lastTriggered = soundId;
    sb.lastTriggeredTimer = 0.65;
    sb.totalTriggersRun += 1;

    this.ui.triggerSoundboardPop(soundId);

    if (soundId === 'airhorn') {
      this.reactionCam.triggerShock();
      this.liveChat.pushEvent('meme_airhorn', 2, true);
      this.ui.showAlert('📣 BWAAA-BWAAA-BWAAAAH!!', 'clutch', 1.15);
    } else if (soundId === 'bruh') {
      this.reactionCam.triggerGust();
      this.liveChat.pushEvent('meme_bruh', 2, true);
      this.ui.showAlert('💀 BRUHHHH...', 'wind', 1.15);
    } else {
      this.reactionCam.triggerShock();
      this.triggerCameraSwoop(Math.random() < 0.5 ? -1 : 1, 0.72);
      this.liveChat.pushEvent('meme_vine_boom', 2, true);
      this.ui.showAlert('💥 VINE BOOM!!', 'crack', 1.15);
    }

    if (this.state.screen === 'playing') {
      this.state.player.viewers += 140;
    }
    if (navigator.vibrate) navigator.vibrate(soundId === 'vine_boom' ? [22, 14, 28] : 16);
  }

  public selectHat(hatId: HatId): boolean {
    if (!this.state.unlockedHats.includes(hatId)) return false;
    this.state.equippedHat = hatId;
    saveHatProgress(this.state.unlockedHats, this.state.equippedHat);
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.05);
    return true;
  }

  private unlockBadge(badgeId: BadgeId, announce = true): boolean {
    const prog = this.state.progression;
    if (prog.unlockedBadges.includes(badgeId)) return false;
    prog.unlockedBadges.push(badgeId);
    saveProgression(prog);

    if (announce) {
      const cfg = BADGE_CATALOG.find((b) => b.id === badgeId);
      this.audio.play('chime', 0.05);
      this.triggerPenguinCheer();
      if (cfg) {
        this.ui.enqueueToast('BADGE UNLOCKED!', cfg.name, cfg.description, 'badge');
      }
    }
    return true;
  }

  private evaluateDailyChallenge(announce = true): void {
    const prog = this.state.progression;
    const today = getLocalDateKey();
    if (prog.dailyChallenge.dateKey !== today) {
      prog.dailyChallenge = getDailyChallengeForDate(today, this.state.unlockedHats);
      prog.dailyProgress = 0;
      prog.dailyCompletedToday = prog.lastChallengeCompletedDate === today;
    }
    if (prog.dailyCompletedToday) return;

    const ch = prog.dailyChallenge;
    const hatMatches = ch.requiredHat === null || this.state.equippedHat === ch.requiredHat;
    if (!hatMatches) return;

    let currentVal = prog.dailyProgress;
    if (ch.kind === 'survive_extreme_storm_hat') {
      currentVal = Math.max(currentVal, this.state.player.extremeStormsSurvived);
    } else if (ch.kind === 'score_with_hat') {
      currentVal = Math.max(currentVal, Math.floor(this.state.score));
    } else if (ch.kind === 'clutch_saves') {
      currentVal = Math.max(currentVal, this.state.player.clutchSavesRun);
    } else if (ch.kind === 'survive_seconds') {
      currentVal = Math.max(currentVal, Math.floor(this.state.player.elapsed));
    }

    if (currentVal > prog.dailyProgress) {
      prog.dailyProgress = Math.min(ch.target, currentVal);
    }

    if (prog.dailyProgress >= ch.target) {
      prog.dailyCompletedToday = true;
      prog.lastChallengeCompletedDate = today;
      prog.totalDailyCompleted += 1;
      if (this.state.screen === 'playing') {
        this.state.score += ch.rewardBonus;
      }
      saveProgression(prog);

      if (announce) {
        this.audio.play('chime', 0.04);
        this.triggerPenguinCheer();
        this.ui.enqueueToast(
          'DAILY CHALLENGE COMPLETE!',
          ch.title,
          `+${ch.rewardBonus} bonus score!`,
          'daily',
        );
      }
      this.unlockBadge('daily_champ', announce);
      if (prog.currentStreak >= 3 || prog.totalDailyCompleted >= 3) {
        this.unlockBadge('streak_3', announce);
      }
    }
  }

  private handleExtremeStormSurvived(): void {
    const p = this.state.player;
    const prog = this.state.progression;
    const hat = this.state.equippedHat;

    p.extremeStormsSurvived += 1;
    prog.stormsSurvivedByHat[hat] = (prog.stormsSurvivedByHat[hat] ?? 0) + 1;
    this.state.score += 150;
    p.viewers += 1100;
    saveProgression(prog);

    this.audio.play('chime', 0.04);
    this.triggerPenguinCheer();
    this.liveChat.pushEvent('wind_survived', 2);
    this.ui.showAlert(
      `EXTREME STORM SURVIVED (${getHatDisplayName(hat).toUpperCase()})! +150`,
      'clutch',
      1.8,
    );

    if (hat === 'icicle_crown') {
      this.unlockBadge('storm_icicle_crown', true);
    } else if (hat === 'wool_beanie') {
      this.unlockBadge('storm_wool_beanie', true);
    } else if (hat === 'viking_helmet') {
      this.unlockBadge('storm_viking_helmet', true);
    }

    if (
      prog.stormsSurvivedByHat.icicle_crown > 0 &&
      prog.stormsSurvivedByHat.wool_beanie > 0 &&
      prog.stormsSurvivedByHat.viking_helmet > 0
    ) {
      this.unlockBadge('hat_trifecta', true);
    }

    this.evaluateDailyChallenge(true);
  }

  private checkHatUnlocks(announce: boolean): void {
    const score = Math.max(this.state.score, this.state.bestScore);
    const survival = Math.max(this.state.player.elapsed, this.state.bestSurvival);
    let newlyUnlocked: string | null = null;
    for (const hat of HAT_CATALOG) {
      if (this.state.unlockedHats.includes(hat.id)) continue;
      if (hat.unlockScore <= 0 && hat.unlockSeconds <= 0) continue;
      if (
        (hat.unlockScore > 0 && score >= hat.unlockScore) ||
        (hat.unlockSeconds > 0 && survival >= hat.unlockSeconds)
      ) {
        this.state.unlockedHats.push(hat.id);
        newlyUnlocked = hat.name;
      }
    }
    if (newlyUnlocked) {
      saveHatProgress(this.state.unlockedHats, this.state.equippedHat);
      if (announce) {
        this.audio.play('chime', 0.04);
        this.triggerPenguinCheer();
        this.ui.showAlert(`HAT UNLOCKED: ${newlyUnlocked.toUpperCase()}!`, 'clutch', 2.0);
      }
    }
  }

  public triggerPenguinCheer(intensity = 1.0): void {
    this.penguinCheerTimer = 2.1;
    this.world.triggerPenguinCheer();
    if (this.penguinCheerSfxCooldown <= 0) {
      this.audio.playPenguinCheer(intensity);
      this.penguinCheerSfxCooldown = 1.15;
    }
  }

  public triggerPenguinGasp(panBias = 0): void {
    this.audio.playPenguinGasp(panBias);
    this.penguinGaspCooldown = 2.4;
  }

  public triggerPenguinLaugh(intensity = 1.0): void {
    this.audio.playPenguinLaugh(intensity);
    this.penguinLaughCooldown = 3.2;
  }

  public triggerAuroraTrail(duration = 4.5): void {
    this.world.triggerAuroraBurst?.(duration);
  }

  private switchToCanvas2DFallback(): void {
    if (this.world.mode === 'canvas2d') return;
    ytPlayables.logWarning();
    if (this.contextLostTimer !== null) {
      window.clearTimeout(this.contextLostTimer);
      this.contextLostTimer = null;
    }
    this.world.dispose?.();
    const freshCanvas = replaceCanvasElement(this.canvas);
    this.canvas = freshCanvas;
    this.world = new WinterWorld2D(freshCanvas);
    this.state.rendererMode = 'canvas2d';
    this.paused = this.systemPaused || this.adInProgress;
    this.bindCanvasEvents(freshCanvas);
    const parent = this.canvas.parentElement;
    const w = Math.max(1, parent?.clientWidth || window.innerWidth || 800);
    const h = Math.max(1, parent?.clientHeight || window.innerHeight || 600);
    this.world.resize(w, h);
  }

  private bindCanvasEvents(canvas: HTMLCanvasElement): void {
    // WebGL context loss safety with automatic fallback if not restored promptly
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      ytPlayables.logWarning();
      this.paused = true;
      if (this.contextLostTimer === null) {
        this.contextLostTimer = window.setTimeout(() => {
          this.contextLostTimer = null;
          this.switchToCanvas2DFallback();
        }, 2000);
      }
    });
    canvas.addEventListener('webglcontextrestored', () => {
      if (this.contextLostTimer !== null) {
        window.clearTimeout(this.contextLostTimer);
        this.contextLostTimer = null;
      }
      this.paused = this.systemPaused || this.adInProgress;
    });

    // Direct touch drag-anywhere steering on canvas (plus rapid swipe & tap shake-off!)
    canvas.addEventListener('pointerdown', (e) => {
      if (this.state.screen !== 'playing') return;
      this.touchDragActive = true;
      this.touchDragStartX = e.clientX;
      this.lastTouchX = e.clientX;
      this.touchDragSteer = 0;
      if (this.state.player.frostShake.active) {
        this.shakeFrostCrystal(0.36);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.touchDragActive || this.state.screen !== 'playing') return;
      const dx = e.clientX - this.lastTouchX;
      this.lastTouchX = e.clientX;
      if (this.state.player.frostShake.active && Math.abs(dx) >= 16) {
        this.shakeFrostCrystal(Math.min(0.62, Math.abs(dx) / 90));
      }
      const raw = (e.clientX - this.touchDragStartX) / Math.max(105, window.innerWidth * 0.20);
      const clamped = Math.max(-1, Math.min(1, raw));
      const { sensitivity, deadzone } = this.state.controlSettings;
      this.touchDragSteer = this.shapeAnalogInput(clamped, deadzone, sensitivity);
    });
    const endTouchDrag = () => {
      this.touchDragActive = false;
      this.touchDragSteer = 0;
    };
    canvas.addEventListener('pointerup', endTouchDrag);
    canvas.addEventListener('pointercancel', endTouchDrag);
  }

  private isAccelerometerAllowed(): boolean {
    if (ytPlayables.isInPlayablesEnv()) return false;
    if (typeof document !== 'undefined') {
      const doc = document as Document & {
        permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
        featurePolicy?: { allowsFeature?: (feature: string) => boolean };
      };
      if (typeof doc.permissionsPolicy?.allowsFeature === 'function') {
        if (!doc.permissionsPolicy.allowsFeature('accelerometer')) return false;
      }
      if (typeof doc.featurePolicy?.allowsFeature === 'function') {
        if (!doc.featurePolicy.allowsFeature('accelerometer')) return false;
      }
    }
    return typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
  }

  private bindEvents(): void {
    // Resize handler
    const onResize = () => {
      const parent = this.canvas.parentElement;
      const w = Math.max(1, parent?.clientWidth || window.innerWidth || 800);
      const h = Math.max(1, parent?.clientHeight || window.innerHeight || 600);
      this.world.resize(w, h);
      this.frostOverlay.resize(w, h);
    };
    window.addEventListener('resize', onResize);
    onResize();

    this.bindCanvasEvents(this.canvas);

    // Optional mobile accelerometer shake support for Frost Shake-Off (skipped when restricted by Permissions-Policy)
    if (this.isAccelerometerAllowed()) {
      window.addEventListener('devicemotion', (e) => {
        if (this.state.screen !== 'playing' || !this.state.player.frostShake.active) return;
        const acc = e.accelerationIncludingGravity || e.acceleration;
        if (!acc) return;
        const mag = Math.abs(acc.x ?? 0) + Math.abs(acc.y ?? 0);
        const now = performance.now();
        if (mag > 18 && now - this.lastMotionShakeAt > 110) {
          this.lastMotionShakeAt = now;
          this.shakeFrostCrystal(0.56);
        }
      });
    }

    // Keyboard controls (plus rapid A/D, Left/Right, or Space for Frost Shake-Off!)
    window.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space', 'Enter'].includes(e.code)) {
        if (this.state.screen === 'playing' && !this.state.controlsModalOpen) {
          e.preventDefault();
        }
      }
      if (
        !e.repeat &&
        this.state.screen === 'playing' &&
        !this.state.controlsModalOpen &&
        this.state.player.frostShake.active
      ) {
        const isLeftKey = e.code === 'ArrowLeft' || e.code === 'KeyA';
        const isRightKey = e.code === 'ArrowRight' || e.code === 'KeyD';
        if (isLeftKey || isRightKey) {
          const dir: -1 | 1 = isLeftKey ? -1 : 1;
          const power = dir !== this.lastShakeKeyDir ? 0.58 : 0.28;
          this.lastShakeKeyDir = dir;
          this.shakeFrostCrystal(power);
        } else if (e.code === 'Space') {
          this.shakeFrostCrystal(0.38);
        }
      }
      this.keys.add(e.code);
      const anyModalOpen =
        this.state.badgesModalOpen ||
        this.state.levelsModalOpen ||
        this.state.controlsModalOpen ||
        this.state.hatShopModalOpen;
      if (!e.repeat && this.state.screen === 'playing' && !anyModalOpen) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') {
          this.triggerMemeSound('airhorn');
          return;
        }
        if (e.code === 'Digit2' || e.code === 'Numpad2') {
          this.triggerMemeSound('bruh');
          return;
        }
        if (e.code === 'Digit3' || e.code === 'Numpad3') {
          this.triggerMemeSound('vine_boom');
          return;
        }
      }
      if (e.code === 'Escape' && this.state.controlsModalOpen) {
        this.closeControlsModal();
      } else if (e.code === 'Escape' && this.state.hatShopModalOpen) {
        this.closeHatShop();
      } else if (e.code === 'Escape' && this.state.replay.cinemaFullView) {
        this.closeInstantReplay();
      } else if (e.code === 'Escape' && this.state.badgesModalOpen) {
        this.closeBadgesModal();
      } else if (e.code === 'Escape' && this.state.levelsModalOpen) {
        this.closeLevelsModal();
      } else if (e.code === 'KeyM') {
        this.toggleMute();
      } else if (e.code === 'KeyV') {
        this.toggleVoice();
      } else if (
        (e.code === 'Space' || e.code === 'Enter') &&
        this.state.screen !== 'playing' &&
        !anyModalOpen &&
        !this.state.replay.cinemaFullView
      ) {
        if (this.state.screen === 'levelcomplete' && this.state.currentLevel < TOTAL_LEVELS) {
          void this.handleNextLevelAction();
        } else if (this.state.screen === 'gameover' || this.state.screen === 'levelcomplete') {
          void this.handleRetryAction();
        } else {
          this.startGame();
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Mouse horizontal movement / drag steering (plus rapid horizontal mouse shake for Frost Shake-Off!)
    window.addEventListener('mousemove', (e) => {
      if (this.state.screen !== 'playing' && !this.state.controlsModalOpen) return;
      const dx = e.clientX - this.lastMouseX;
      this.lastMouseX = e.clientX;
      if (
        this.state.screen === 'playing' &&
        !this.state.controlsModalOpen &&
        this.state.player.frostShake.active &&
        Math.abs(dx) >= 18
      ) {
        this.shakeFrostCrystal(Math.min(0.58, Math.abs(dx) / 108));
      }
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const { sensitivity, deadzone } = this.state.controlSettings;
      this.mouseSteer = this.shapeAnalogInput(Math.max(-1, Math.min(1, nx * 1.15)), deadzone, sensitivity);
      this.mouseActive = true;
      this.mouseIdleTimer = 2.0;
    });
  }

  /** Smooth deadzone + sensitivity + non-linear curve for analog inputs (fine control near center, crisp recovery at edges). */
  private shapeAnalogInput(value: number, deadzone: number, sensitivity = 1.0): number {
    const abs = Math.abs(value);
    if (abs <= deadzone) return 0;
    const norm = Math.min(1, ((abs - deadzone) / Math.max(0.15, 1 - deadzone)) * sensitivity);
    const curved = 0.55 * norm + 0.45 * norm * norm;
    return Math.sign(value) * curved;
  }

  private async toggleWebcam(): Promise<void> {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0);
    if (this.faceTracker.isActive()) {
      this.faceTracker.disable();
      this.state.webcamEnabled = false;
      this.state.webcamStatus = 'Off';
    } else {
      const ok = await this.faceTracker.enable();
      this.state.webcamEnabled = ok;
      this.state.webcamStatus = this.faceTracker.getStatus();
    }
  }

  private toggleMute(): void {
    this.audio.unlockAndStartBgm();
    const userMuted = this.audio.toggleMute();
    this.state.muted = this.audio.isMuted();
    saveMutedSetting(userMuted);
  }

  public toggleVoice(): void {
    this.audio.unlockAndStartBgm();
    const enabled = this.audio.toggleVoiceEnabled();
    this.state.voiceEnabled = enabled;
    saveVoiceEnabledSetting(enabled);
    if (this.state.screen === 'playing') {
      this.ui.showAlert(enabled ? 'VOICE TAUNTS: ON' : 'VOICE TAUNTS: OFF', 'wind', 1.1);
    }
  }

  public triggerVoiceTaunt(kind: VoiceTauntCategory = 'edge', force = false): void {
    if (!force && this.voiceTauntCooldown > 0) return;
    const caption = this.audio.playVoiceTaunt(kind);
    if (caption) {
      this.state.voiceTauntCaption = caption;
      this.voiceTauntCaptionTimer = 2.25;
      this.voiceTauntCooldown = kind === 'splash' ? 2.5 : 4.6;
    }
  }

  public watchInstantReplay(): void {
    if (this.state.screen !== 'gameover' || this.replayBuffer.length < 8) return;
    this.audio.play('click', 0.04);
    this.state.replay.active = true;
    this.state.replay.cinemaFullView = true;
    this.replayPlayhead = 0;
  }

  public closeInstantReplay(): void {
    if (!this.state.replay.cinemaFullView) return;
    this.audio.play('click', 0.04);
    this.state.replay.cinemaFullView = false;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    const clean: GraphicsQuality = quality === 'high' ? 'high' : 'ultra8k';
    this.state.graphicsQuality = clean;
    this.world.setGraphicsQuality?.(clean);
    this.frostOverlay.setGraphicsQuality(clean);
    saveGraphicsQuality(clean);
  }

  private toggleGraphicsQuality(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0.04);
    const next: GraphicsQuality = this.state.graphicsQuality === 'ultra8k' ? 'high' : 'ultra8k';
    this.setGraphicsQuality(next);
    if (this.state.screen === 'playing') {
      this.ui.showAlert(
        next === 'ultra8k' ? 'GRAPHICS: ULTRA 8K' : 'GRAPHICS: HIGH',
        'wind',
        1.1,
      );
    }
  }

  public triggerCameraSwoop(dir: -1 | 1 = 1, intensity = 1.0): void {
    this.world.triggerCameraSwoop?.(dir, intensity);
  }

  public triggerFrostShakeOff(): void {
    if (this.state.screen !== 'playing') return;
    const fs = this.state.player.frostShake;
    if (fs.active) return;

    fs.active = true;
    fs.crystalsTotal = 6;
    fs.crystalsRemaining = 6;
    fs.maxTime = 6.5;
    fs.timeLeft = 6.5;
    fs.progress = 0;
    fs.bonusEarned = 0;
    fs.completed = false;
    fs.justShatteredTimer = 0;
    fs.shakeImpulse = 0.85;

    this.lastShakeKeyDir = 0;
    this.lastFaceTiltForShake = this.faceTracker.isActive() ? this.faceTracker.getTilt() : 0;

    this.audio.playIceGroan(0, 0.9);
    this.audio.playShiveringGasp(0, 0.95);
    this.triggerVoiceTaunt('frost', true);
    this.triggerCameraSwoop(Math.random() < 0.5 ? -1 : 1, 0.85);
    this.liveChat.pushEvent('frost_shake', 2);
    if (navigator.vibrate) navigator.vibrate([18, 22, 18]);
    this.ui.showAlert('❄ FROST SHAKE-OFF! SHAKE FAST!', 'slippery', 1.75);
  }

  public shakeFrostCrystal(power = 0.54): void {
    if (this.state.screen !== 'playing') return;
    const p = this.state.player;
    const fs = p.frostShake;
    if (!fs.active || fs.crystalsRemaining <= 0) return;

    fs.progress += Math.max(0.14, power);
    fs.shakeImpulse = Math.min(1.25, fs.shakeImpulse + 0.68);

    if (fs.progress >= 1.0) {
      fs.progress = 0;
      fs.crystalsRemaining = Math.max(0, fs.crystalsRemaining - 1);
      fs.justShatteredTimer = 0.35;
      const clearedCount = fs.crystalsTotal - fs.crystalsRemaining;
      const crystalBonus = 50 * p.multiplier;
      fs.bonusEarned += crystalBonus;
      this.state.score += crystalBonus;
      p.viewers += 220;

      const side: -1 | 1 = fs.crystalsRemaining % 2 === 0 ? -1 : 1;
      this.audio.playCrystalShatter(clearedCount, fs.crystalsTotal);
      this.audio.playStressFracture(side, 0.45, false);
      this.triggerCameraSwoop(side, 0.55);
      if (navigator.vibrate) navigator.vibrate(14);

      if (fs.crystalsRemaining <= 0) {
        fs.active = false;
        fs.completed = true;
        const clearBonus = 350 * p.multiplier;
        fs.bonusEarned += clearBonus;
        this.state.score += clearBonus;
        p.iceIntegrity = Math.min(100, p.iceIntegrity + 15);
        p.viewers += 1400;
        this.audio.play('chime', 0.04);
        this.triggerPenguinCheer(1.25);
        this.triggerVoiceTaunt('save', false);
        this.world.triggerAuroraBurst?.(3.8);
        this.liveChat.pushEvent('frost_clear', 2);
        this.ui.showAlert(`FROST SHATTERED! +${fs.bonusEarned} BONUS!`, 'clutch', 2.1);
        this.checkHatUnlocks(true);
        this.evaluateDailyChallenge(true);
      } else {
        this.ui.showAlert(
          `❄ CRYSTAL SHATTERED! +${crystalBonus} (${fs.crystalsRemaining} LEFT)`,
          'slippery',
          0.75,
        );
      }
    }
  }

  public triggerPenguinRaid(forcedCount?: number, forcedSide?: -1 | 1): void {
    if (this.state.screen !== 'playing') return;
    const p = this.state.player;
    const raid = p.penguinRaid;
    if (raid.active && forcedCount === undefined) return;

    const isLevelMode = this.state.gameMode === 'levels';
    const lvl = this.activeLevelConfig;
    const maxRaiders = isLevelMode && lvl.level <= 4 ? 2 : 3;
    const count =
      forcedCount !== undefined
        ? Math.max(1, Math.min(3, Math.floor(forcedCount)))
        : Math.max(1, Math.min(maxRaiders, 1 + Math.floor(this.nextRand() * maxRaiders)));

    const leadSide: -1 | 1 = forcedSide ?? (this.nextRand() < 0.5 ? -1 : 1);
    const newRaiders: PenguinRaider[] = [];
    for (let i = 0; i < count; i++) {
      const side: -1 | 1 = i === 0 ? leadSide : this.nextRand() < 0.55 ? leadSide : ((leadSide * -1) as -1 | 1);
      const targetX = side * (0.14 + this.nextRand() * 0.32) + (i - 0.5) * 0.14;
      const zSlot = -1.75 + i * 0.42 + (this.nextRand() - 0.5) * 0.18;
      newRaiders.push({
        id: this.nextRaiderId++,
        side,
        x: side * (1.32 + i * 0.16),
        z: Math.max(-2.1, Math.min(-0.45, zSlot)),
        targetX: Math.max(-0.52, Math.min(0.52, targetX)),
        phase: 'approaching',
        timer: 0,
        duration: 0.72 + i * 0.24,
        weight: 0.34 + this.nextRand() * 0.1,
        snatchedItem: false,
        splashed: false,
      });
    }

    raid.active = true;
    raid.raiders = newRaiders;
    raid.netTorque = 0;
    raid.bumpImpulse = 0;
    raid.snatchTimer = 0;

    p.viewers += 480 + count * 220;
    this.audio.playPenguinSquawk(leadSide, count);
    this.triggerCameraSwoop(leadSide, 0.72);
    this.liveChat.pushEvent('penguin_raid', 2);
    if (navigator.vibrate) navigator.vibrate([16, 18, 16]);
    this.ui.showAlert(
      count === 1 ? '🐧 PENGUIN RAID! WATCH YOUR BALANCE!' : `🐧 PENGUIN RAID! (${count} CLUMSY RAIDERS!)`,
      'raid',
      1.85,
    );
  }

  private updatePenguinRaid(dt: number): void {
    const p = this.state.player;
    const raid = p.penguinRaid;
    raid.snatchTimer = Math.max(0, raid.snatchTimer - dt);
    raid.bumpImpulse = Math.max(0, raid.bumpImpulse - dt * 3.5);

    if (!raid.active) {
      raid.netTorque = 0;
      if (!p.frostShake.active && this.windPhase === 'calm') {
        this.penguinRaidTimer -= dt;
        if (this.penguinRaidTimer <= 0) {
          if (this.crackTimer < 0.85 || this.windTimer < 0.9) {
            this.penguinRaidTimer = 1.1;
          } else {
            this.triggerPenguinRaid();
          }
        }
      }
      return;
    }

    let torqueSum = 0;
    const survivors: PenguinRaider[] = [];

    for (const r of raid.raiders) {
      r.timer += dt;

      if (r.phase === 'approaching') {
        const u = Math.min(1, r.timer / Math.max(0.1, r.duration));
        const startX = r.side * 1.38;
        const landX = r.side * 0.92;
        r.x = startX + (landX - startX) * u;
        if (u >= 1) {
          r.phase = 'waddling';
          r.timer = 0;
          r.duration = 2.0 + this.nextRand() * 1.1;
        }
      } else if (r.phase === 'waddling') {
        // Waddle clumsily toward targetX while drifting slightly with the floe tilt!
        const desiredDir = Math.sign(r.targetX - r.x);
        const waddleSpeed = 0.44;
        r.x += (desiredDir * waddleSpeed + p.tilt * 0.22) * dt;
        // Gently waddle closer toward the player's boots
        r.z += Math.min(0.28, Math.max(-0.1, (-0.75 - r.z) * 0.5)) * dt;

        const nearTarget = Math.abs(r.x - r.targetX) < 0.14;
        if (nearTarget || r.timer >= r.duration) {
          r.phase = 'bumping';
          r.timer = 0;
          r.duration = 0.72;
          r.snatchedItem = true;

          // Playful clumsy bump + hat wobble + stolen arctic fish!
          const bumpDir: -1 | 1 = r.x >= 0 ? -1 : 1;
          p.tiltVel += bumpDir * 0.26;
          raid.bumpImpulse = 1.0;
          raid.snatchTimer = 1.45;
          this.reactionCam.triggerHatTug(bumpDir);
          this.audio.playPenguinBump(r.x);
          this.triggerCameraSwoop(bumpDir, 0.58);
          this.liveChat.pushEvent('penguin_bump', 2);
          if (navigator.vibrate) navigator.vibrate(16);
          this.ui.showAlert('🐧 BOINK! PENGUIN TUGGED YOUR HAT!', 'raid', 1.15);
        }
      } else if (r.phase === 'bumping') {
        // Cheeky hop in place before losing footing on the tilting ice
        r.x += Math.sin(r.timer * 18) * 0.08 * dt;
        if (r.timer >= r.duration) {
          r.phase = 'sliding_off';
          r.timer = 0;
          r.duration = 1.5;
        }
      } else {
        // Belly-sliding off the edge into the freezing lake!
        const slideDir = Math.abs(p.tilt) > 0.18 ? Math.sign(p.tilt) : r.side;
        r.x += slideDir * (1.28 + Math.abs(p.tilt) * 0.65) * dt;
        if (!r.splashed && Math.abs(r.x) >= 1.12) {
          r.splashed = true;
          this.world.triggerRaiderSplash?.(r.x * 2.85, r.z);
          this.audio.playPositional('splash', {
            x: r.x * 2.2,
            y: -0.9,
            z: r.z,
            rateJitter: 0.15,
            volumeScale: 0.48,
          });
        }
      }

      // Raiders currently standing on the floe add physical off-center weight torque!
      if (Math.abs(r.x) <= 1.08) {
        torqueSum += r.x * r.weight * 0.44;
      }

      if (Math.abs(r.x) < 1.68) {
        survivors.push(r);
      }
    }

    raid.raiders = survivors;
    raid.netTorque = Math.max(-0.55, Math.min(0.55, torqueSum));

    if (raid.raiders.length === 0) {
      raid.active = false;
      raid.netTorque = 0;
      raid.totalRaidsSurvived += 1;
      const raidBonus = 75 * p.multiplier;
      this.state.score += raidBonus;
      p.viewers += 420;
      this.audio.play('chime', 0.05);
      this.triggerPenguinCheer(0.95);
      this.liveChat.pushEvent('penguin_survived', 2);
      this.ui.showAlert(`PENGUIN RAID SURVIVED! +${raidBonus}`, 'clutch', 1.35);

      const isBlizzard = this.state.gameMode === 'blizzard';
      this.penguinRaidTimer = isBlizzard
        ? 11.5 + this.nextRand() * 4.5
        : 14.5 + this.nextRand() * 6.5;
    }
  }

  public startGame(): void {
    this.audio.unlockAndStartBgm();
    this.audio.play('click', 0);

    this.activeLevelConfig = getLevelConfig(this.state.currentLevel);
    const isLevelMode = this.state.gameMode === 'levels';
    const isBlizzardMode = this.state.gameMode === 'blizzard';
    const isDailyMode = this.state.gameMode === 'daily';

    if (isDailyMode) {
      const today = getLocalDateKey();
      this.state.dailyChallengeSeed = getDailyChillConfig(today);
      this.dailyRng = createSeededRng(this.state.dailyChallengeSeed.seedNumber);
    } else {
      this.dailyRng = null;
    }
    this.dailyReversalDoneForGust = false;
    this.memeHoldTimer = 0;
    this.memeSwitchTimer = 0;

    this.state.levelTargetSeconds = this.activeLevelConfig.targetSeconds;
    this.state.levelProgress = 0;
    this.state.lastClearedStars = 0;
    this.state.lastBlizzardEntryId = null;
    this.state.lastDailyEntryId = null;
    this.state.badgesModalOpen = false;
    this.state.levelsModalOpen = false;
    this.state.controlsModalOpen = false;
    this.state.hatShopModalOpen = false;
    this.state.lastRunCrystalsEarned = 0;
    this.state.lastRunCrystalBreakdown = '';
    this.state.soundboard = {
      clutchPromptTimer: 0,
      lastTriggered: null,
      lastTriggeredTimer: 0,
      totalTriggersRun: 0,
    };
    this.state.screen = 'playing';
    this.state.score = 0;
    this.state.lives = 1;
    this.reviveUsedThisRun = false;
    this.state.voiceTauntCaption = '';
    this.state.replay = this.createFreshReplayState();
    this.state.player = this.createFreshPlayer();
    this.isNewBest = false;

    this.liveChat.reset();
    this.liveChat.pushEvent('start', 2, true);

    this.replayBuffer = [];
    this.replayPlayhead = 0;
    this.replayPostRecordFrames = 0;
    this.replayFallProgress = 0;
    this.replayPendingCrackSide = 0;
    this.replayPlayerView = null;
    this.world.setReplayMode?.(false, null, 0, 1, this.state.equippedHat);
    this.audio.stopActiveVoice();

    // Advance daily play streak if this is the first run today
    const streakRes = recordDailyPlay(this.state.progression);
    if (streakRes.streakIncremented) {
      saveProgression(this.state.progression);
      if (streakRes.newStreak >= 2) {
        this.ui.enqueueToast(
          'DAILY STREAK!',
          `${streakRes.newStreak}-Day Frost Streak`,
          'Keep playing daily to grow your streak!',
          'streak',
        );
      }
      if (streakRes.newStreak >= 3) {
        this.unlockBadge('streak_3', true);
      }
    }

    const lvl = this.activeLevelConfig;
    const dailyMod = this.state.dailyChallengeSeed.modifier.id;
    this.crackTimer = isLevelMode
      ? lvl.crackIntervalMin + 0.6
      : isBlizzardMode
        ? 2.8
        : isDailyMode
          ? 3.0
          : 3.4;
    this.windTimer = isLevelMode
      ? lvl.windIntervalMin * 0.72
      : isBlizzardMode
        ? 2.1
        : isDailyMode
          ? dailyMod === 'hyper_gales'
            ? 2.0
            : 2.6
          : 4.0;
    this.windPhase = 'calm';
    this.windDir = 0;
    this.windPhaseTimer = 0;
    this.windPhaseDuration = 0;
    this.windPeakStrength = 0;
    this.windSubsidingStart = 0;
    this.windGustCount = 0;
    this.isExtremeWindstorm = false;
    this.pendingDoubleGustDir = null;
    this.dangerHoldTime = 0;
    this.peakDangerTilt = 0;
    this.clutchTimer = 0;
    this.relievedTimer = 0;
    this.creakCooldown = 0;
    this.groanCooldown = 0;
    this.woahCooldown = 0;
    this.vocalSfxCooldown = 0;
    this.voiceTauntCooldown = 1.2;
    this.voiceTauntCaptionTimer = 0;
    this.penguinGaspCooldown = 0;
    this.penguinCheerSfxCooldown = 0;
    this.penguinLaughCooldown = 0;
    this.pendingGameOverLaughTimer = 0;
    this.wobblePrevVelSign = 0;
    this.wobbleReversals = 0;
    this.wobbleWindowTimer = 0;
    this.slipperyTimeLeft = 0;
    this.slipperyTargetIntensity = 0;
    this.slipperyDriftDir = this.nextRand() < 0.5 ? -1 : 1;
    this.slipperySpawnTimer = isLevelMode
      ? lvl.slipperyIntervalMin * 0.72 + this.nextRand() * 2.2
      : isBlizzardMode
        ? 6.2 + this.nextRand() * 2.4
        : isDailyMode && dailyMod === 'slippery_squalls'
          ? 3.8 + this.nextRand() * 1.4
          : 7.4 + this.nextRand() * 2.8;
    this.crackShockTimer = 0;
    this.milestoneNext = 250;
    this.lastIntegrityThreshold = 100;
    this.frostShakeCooldown = isBlizzardMode ? 20 : 24;
    this.frostShakeTriggeredThisLevel = false;
    this.penguinRaidTimer = isLevelMode
      ? Math.max(7.5, Math.min(13.5, lvl.targetSeconds * 0.52))
      : isBlizzardMode
        ? 9.5 + this.nextRand() * 3.0
        : 10.5 + this.nextRand() * 4.0;
    this.blizzardFloeWarnStep = 0;
    this.smoothedSteer = 0;
    this.manualTestSteer = null;

    // Gentle starting nudge so the balance meter feels alive immediately
    this.state.player.tilt = (this.nextRand() < 0.5 ? -1 : 1) * 0.05;
    this.state.player.tiltVel = (this.nextRand() < 0.5 ? -1 : 1) * 0.08;

    if (this.faceTracker.isActive()) {
      this.faceTracker.recenter();
    }

    this.world.reset();
    if (isLevelMode || isBlizzardMode || isDailyMode) {
      // Swirling magical aurora borealis welcome trail on level entry / blizzard / daily start
      this.world.triggerAuroraBurst?.(3.8);
    }
    this.ui.showAlert(
      isLevelMode
        ? `LVL ${lvl.level}: ${lvl.name.toUpperCase()}`
        : isBlizzardMode
          ? 'ENDLESS BLIZZARD · SHRINKING FLOE!'
          : isDailyMode
            ? `DAILY ${this.state.dailyChallengeSeed.seedCode} · ${this.state.dailyChallengeSeed.modifier.shortName}!`
            : 'ENDLESS MODE · STAY BALANCED!',
      isDailyMode ? 'clutch' : 'wind',
      1.75,
    );
  }

  public triggerSlipperyPatch(forcedDuration?: number, forcedIntensity?: number): void {
    if (this.state.screen !== 'playing') return;
    const p = this.state.player;
    const isLevelMode = this.state.gameMode === 'levels';
    const isDailySlippery =
      this.state.gameMode === 'daily' &&
      this.state.dailyChallengeSeed.modifier.id === 'slippery_squalls';
    const lvl = this.activeLevelConfig;
    const difficulty = Math.min(1, p.elapsed / 60);

    const duration =
      forcedDuration ??
      (isLevelMode
        ? lvl.slipperyDuration
        : isDailySlippery
          ? 4.2 + difficulty * 1.2
          : 3.4 + difficulty * 1.4);
    const intensity =
      forcedIntensity ??
      (isLevelMode
        ? lvl.slipperyIntensity
        : isDailySlippery
          ? Math.min(0.98, 0.72 + difficulty * 0.24)
          : Math.min(0.95, 0.50 + difficulty * 0.44));

    this.slipperyTimeLeft = Math.max(1.2, duration);
    this.slipperyTargetIntensity = Math.max(0.25, Math.min(1.0, intensity));
    this.slipperyDriftDir =
      p.tilt !== 0 ? (Math.sign(p.tilt) as -1 | 1) : (this.nextRand() < 0.5 ? -1 : 1);

    p.slipperyActive = true;
    p.slipperyTimeLeft = this.slipperyTimeLeft;
    p.viewers += 260 + Math.floor(Math.random() * 240);

    this.world.triggerSlipperyBurst?.();
    this.audio.playSlipperyCue();
    this.liveChat.pushEvent('slippery', 1);
    if (navigator.vibrate) navigator.vibrate(14);
    this.ui.showAlert('❄ SLIPPERY ICE! COUNTER-TILT!', 'slippery', 1.55);
  }

  public triggerExtremeWindstorm(forcedDir?: -1 | 1): void {
    this.triggerWindGust(forcedDir, true);
  }

  public triggerWindGust(forcedDir?: -1 | 1, forceExtreme?: boolean): void {
    if (this.state.screen !== 'playing') return;
    const p = this.state.player;
    const isLevelMode = this.state.gameMode === 'levels';
    const isBlizzardMode = this.state.gameMode === 'blizzard';
    const isDailyMode = this.state.gameMode === 'daily';
    const dailyMod = this.state.dailyChallengeSeed.modifier.id;
    const lvl = this.activeLevelConfig;
    const difficulty = Math.min(1, p.elapsed / 55);
    const blizzardRamp = Math.min(1.35, p.elapsed / 65);
    const dir: -1 | 1 = forcedDir ?? (this.nextRand() < 0.5 ? -1 : 1);

    this.windGustCount += 1;
    this.dailyReversalDoneForGust = false;
    const extreme =
      forceExtreme ??
      (isLevelMode
        ? this.nextRand() < lvl.extremeStormChance
        : isBlizzardMode
          ? this.nextRand() < Math.min(0.92, 0.55 + blizzardRamp * 0.32)
          : isDailyMode
            ? dailyMod === 'hyper_gales'
              ? this.nextRand() < 0.78
              : this.nextRand() < 0.42
            : this.windGustCount >= 2 && this.windGustCount % 2 === 0);
    this.isExtremeWindstorm = extreme;

    // Queue a rapid directional reversal (double gust) on Mid/High/Master levels, Endless Blizzard, or Daily Double Gusts!
    const doubleChance = isLevelMode
      ? lvl.doubleGustChance
      : isBlizzardMode
        ? Math.min(0.68, 0.28 + blizzardRamp * 0.28)
        : isDailyMode && dailyMod === 'double_gusts'
          ? 0.88
          : 0;
    if (
      this.pendingDoubleGustDir === null &&
      forcedDir === undefined &&
      doubleChance > 0 &&
      this.nextRand() < doubleChance
    ) {
      this.pendingDoubleGustDir = (dir * -1) as -1 | 1;
    }

    // Begin telegraph / anticipation phase so players can read the wind and prepare to counter-tilt
    this.windDir = dir;
    this.windPhase = 'telegraph';
    this.windPhaseTimer = 0;
    this.windPhaseDuration = isLevelMode
      ? Math.max(0.55, lvl.telegraphDuration + (extreme ? 0.12 : 0))
      : isBlizzardMode
        ? Math.max(0.58, 0.95 - blizzardRamp * 0.28)
        : isDailyMode && dailyMod === 'hyper_gales'
          ? 0.82
          : extreme
            ? 1.05
            : Math.max(0.75, 1.05 - difficulty * 0.25);
    this.windPeakStrength = isLevelMode
      ? extreme
        ? Math.min(1.15, lvl.windStrength * 1.24 + 0.14)
        : lvl.windStrength
      : isBlizzardMode
        ? extreme
          ? Math.min(1.3, 0.92 + blizzardRamp * 0.28)
          : Math.min(1.08, 0.68 + blizzardRamp * 0.26)
        : isDailyMode
          ? dailyMod === 'hyper_gales'
            ? extreme
              ? Math.min(1.24, 0.95 + difficulty * 0.22)
              : 0.74 + difficulty * 0.22
            : extreme
              ? 0.88 + difficulty * 0.16
              : 0.58 + difficulty * 0.28
          : extreme
            ? 0.84 + difficulty * 0.12
            : 0.50 + difficulty * 0.30;

    p.windPhase = 'telegraph';
    p.windDir = dir;
    p.windWarning = 0.06;
    p.isExtremeWindstorm = extreme;

    this.audio.playWindCue(dir, true, this.windPeakStrength);
    this.liveChat.pushEvent(extreme ? 'extreme_storm' : 'wind_gust', extreme ? 2 : 1);
    this.ui.showAlert(
      extreme
        ? dir > 0
          ? '⚠ EXTREME WINDSTORM ▶▶'
          : '◀◀ EXTREME WINDSTORM ⚠'
        : dir > 0
          ? 'WIND BUILDING ▶▶'
          : '◀◀ WIND BUILDING',
      extreme ? 'crack' : 'wind',
      extreme ? 1.15 : 0.95,
    );
  }

  public triggerCrack(forcedSide?: -1 | 1): void {
    if (this.state.screen !== 'playing') return;
    const p = this.state.player;
    const isLevelMode = this.state.gameMode === 'levels';
    const lvl = this.activeLevelConfig;
    const side: -1 | 1 = forcedSide ?? (this.nextRand() < 0.5 ? -1 : 1);

    // Sudden lateral jolt + integrity damage scaled by level or endless time
    const difficulty = Math.min(1, p.elapsed / 55);
    const impulseMag = isLevelMode ? lvl.crackImpulse : 0.44 + difficulty * 0.32;
    const damage = isLevelMode ? lvl.crackDamage + this.nextRand() * 3.5 : 9 + this.nextRand() * 5;
    p.tiltVel += impulseMag * side;
    p.iceIntegrity = Math.max(0, p.iceIntegrity - damage);
    p.cracksSurvived += 1;
    p.viewers += 450 + Math.floor(Math.random() * 650);
    this.crackShockTimer = 1.05;
    this.replayPendingCrackSide = side;

    const isMajorFracture = p.iceIntegrity <= 62 || p.cracksSurvived >= 3 || p.cracksSurvived % 2 === 0;
    const severity = Math.min(1, 0.45 + (100 - p.iceIntegrity) / 110);

    this.world.addSuddenCrack(side);
    this.triggerCameraSwoop(side, isMajorFracture ? 1.15 : 0.72);
    this.reactionCam.triggerShock();
    this.audio.playStressFracture(side, severity, isMajorFracture);
    this.liveChat.pushEvent('crack', 1);
    if (isMajorFracture && this.penguinGaspCooldown <= 0) {
      this.triggerPenguinGasp(side);
    }

    // Trigger an ominous positional ice groan when crossing major structural integrity thresholds
    const thresholds = [65, 40, 20];
    for (const th of thresholds) {
      if (this.lastIntegrityThreshold > th && p.iceIntegrity <= th) {
        this.lastIntegrityThreshold = th;
        this.audio.playIceGroan(side, 0.92);
        this.groanCooldown = 1.6;
        break;
      }
    }

    if (navigator.vibrate) navigator.vibrate(isMajorFracture ? [24, 20, 28] : 25);

    this.ui.showAlert(
      isMajorFracture
        ? side < 0
          ? 'MAJOR FRACTURE LEFT!!'
          : 'MAJOR FRACTURE RIGHT!!'
        : side < 0
          ? 'CRACK LEFT!!'
          : 'CRACK RIGHT!!',
      'crack',
      1.25,
    );

    // If the ice sheet completely fractures, trigger shatter game over!
    if (p.iceIntegrity <= 0) {
      this.triggerGameOver('shattered');
    }
  }

  public completeCurrentLevel(): void {
    if (this.state.screen !== 'playing' || this.state.gameMode !== 'levels') return;
    const p = this.state.player;
    const lvl = this.activeLevelConfig;
    this.state.screen = 'levelcomplete';
    this.state.levelProgress = 1;

    // Award 1-3 stars based on remaining ice integrity & stability score
    const finalScore = Math.floor(this.state.score + 120 + lvl.level * 15);
    this.state.score = finalScore;
    let stars = 1;
    if (p.iceIntegrity >= 45 || finalScore >= lvl.targetScore * 0.85) stars = 2;
    if (p.iceIntegrity >= 70 && finalScore >= lvl.targetScore) stars = 3;
    this.state.lastClearedStars = stars;
    this.state.levelStars[lvl.level] = Math.max(this.state.levelStars[lvl.level] ?? 0, stars);

    if (lvl.level < TOTAL_LEVELS && this.state.highestUnlockedLevel <= lvl.level) {
      this.state.highestUnlockedLevel = lvl.level + 1;
    }

    let beatBest = false;
    if (finalScore > this.state.bestScore) {
      this.state.bestScore = finalScore;
      this.isNewBest = true;
      beatBest = true;
      saveBestScore(finalScore);
    }
    void ytPlayables.sendScore(this.state.bestScore);
    this.completedRuns += 1;
    this.awardRunCrystals(finalScore, beatBest, true);
    if (p.elapsed > this.state.bestSurvival) {
      this.state.bestSurvival = Math.round(p.elapsed * 10) / 10;
      saveBestSurvival(this.state.bestSurvival);
    }

    p.mood = 'clutch';
    p.penguinMood = 'cheer';
    p.caption = `LVL ${lvl.level} CLEARED!!`;
    p.windForce = 0;
    p.windPhase = 'calm';
    p.windWarning = 0;
    p.frostDanger = 0;
    p.slipperyActive = false;
    p.slipperyTimeLeft = 0;
    this.slipperyTimeLeft = 0;
    p.penguinRaid.active = false;
    p.penguinRaid.raiders = [];
    p.penguinRaid.netTorque = 0;

    this.checkHatUnlocks(false);
    this.evaluateDailyChallenge(true);
    saveProgression(this.state.progression);
    this.persistLevelProgress();

    this.audio.play('chime', 0.04);
    this.triggerPenguinCheer(1.15);
    this.triggerVoiceTaunt('save', true);
    this.liveChat.pushEvent('level_clear', 2, true);
    this.world.triggerAuroraBurst?.(6.5);
    if (navigator.vibrate) navigator.vibrate([20, 25, 40]);
  }

  private triggerGameOver(reason: 'tipped' | 'shattered'): void {
    if (this.state.screen === 'gameover') return;
    const p = this.state.player;
    this.state.screen = 'gameover';
    this.state.lives = 0;
    p.failReason = reason;
    p.mood = 'splashed';
    p.penguinMood = 'tumble';
    p.caption = reason === 'shattered' ? 'SHATTERED!!' : 'ICE BATH!!';
    p.slipperyActive = false;
    p.slipperyTimeLeft = 0;
    this.slipperyTimeLeft = 0;
    p.frostShake.active = false;
    p.penguinRaid.active = false;
    p.penguinRaid.raiders = [];
    p.penguinRaid.netTorque = 0;
    p.motionBlurIntensity = 0;
    this.liveChat.pushEvent('fall', 3, true);

    const finalScore = Math.floor(this.state.score);
    let beatBest = false;
    if (finalScore > this.state.bestScore) {
      this.state.bestScore = finalScore;
      this.isNewBest = true;
      beatBest = true;
      saveBestScore(finalScore);
    }
    void ytPlayables.sendScore(this.state.bestScore);
    this.completedRuns += 1;
    this.ui.setSecondWindAdNotice('');
    this.ui.setSecondWindAdState(!this.reviveUsedThisRun, '📺 SECOND WIND (AD)', this.adInProgress);
    this.awardRunCrystals(finalScore, beatBest, false);
    if (p.elapsed > this.state.bestSurvival) {
      this.state.bestSurvival = Math.round(p.elapsed * 10) / 10;
      saveBestSurvival(this.state.bestSurvival);
    }

    // Record local High Score Leaderboard entry for Endless Blizzard survival mode
    if (this.state.gameMode === 'blizzard' && (finalScore > 0 || p.elapsed > 0.2)) {
      const entry: BlizzardLeaderboardEntry = {
        id: `bliz_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        score: finalScore,
        survivalSeconds: Math.round(p.elapsed * 10) / 10,
        hatId: this.state.equippedHat,
        dateKey: getLocalDateKey(),
      };
      this.state.blizzardLeaderboard = sanitizeBlizzardLeaderboard([
        ...this.state.blizzardLeaderboard,
        entry,
      ]);
      this.state.lastBlizzardEntryId = this.state.blizzardLeaderboard.some((e) => e.id === entry.id)
        ? entry.id
        : null;
      saveBlizzardLeaderboard(this.state.blizzardLeaderboard);
    }

    // Record Global Daily Leaderboard entry for Daily Chill Challenge mode
    if (this.state.gameMode === 'daily' && (finalScore > 0 || p.elapsed > 0.2)) {
      const dateKey = this.state.dailyChallengeSeed.dateKey;
      const entry: DailyLeaderboardEntry = {
        id: `daily_${dateKey}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        name: 'YOU',
        score: finalScore,
        survivalSeconds: Math.round(p.elapsed * 10) / 10,
        hatId: this.state.equippedHat,
        isPlayer: true,
        dateKey,
      };
      const existingPlayers = this.state.dailyLeaderboard.filter((e) => e.isPlayer && e.dateKey === dateKey);
      this.state.dailyLeaderboard = mergeDailyLeaderboard(dateKey, [...existingPlayers, entry]);
      this.state.lastDailyEntryId = this.state.dailyLeaderboard.some((e) => e.id === entry.id)
        ? entry.id
        : null;
      saveDailyLeaderboard(dateKey, this.state.dailyLeaderboard);
    }

    this.checkHatUnlocks(false);
    this.evaluateDailyChallenge(true);
    saveProgression(this.state.progression);

    const tipSide: -1 | 1 = p.tilt >= 0 ? 1 : -1;

    // Prepare Slow-Motion Instant Replay capture: mark shatter index & record aftermath plunge
    this.state.replay = {
      active: false,
      cinemaFullView: false,
      speed: REPLAY_SPEED,
      progress: 0,
      totalFrames: this.replayBuffer.length,
      shatterFrameIndex: this.replayBuffer.length,
      tipSide,
      failReason: reason,
    };
    this.replayPostRecordFrames = REPLAY_POST_FRAMES;
    this.replayFallProgress = 0;
    this.replayPlayhead = 0;

    this.world.triggerShatter(tipSide);
    this.audio.playShatterSplash(tipSide);
    this.triggerVoiceTaunt('splash', true);
    // Playful penguin chuckle right after the big splash!
    this.pendingGameOverLaughTimer = 0.42;
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
  }

  private sampleSteering(dt: number): number {
    if (this.manualTestSteer !== null) {
      this.smoothedSteer = this.manualTestSteer;
      return this.manualTestSteer;
    }

    let rawSteer = 0;
    let isDigital = false;

    // 1. Keyboard (highest priority when held)
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    if (left && !right) {
      rawSteer = -1;
      isDigital = true;
    } else if (right && !left) {
      rawSteer = 1;
      isDigital = true;
    }

    // 2. Touch buttons
    if (rawSteer === 0 && this.touchBtnDir !== 0) {
      rawSteer = this.touchBtnDir;
      isDigital = true;
    }

    // 3. Touch drag
    if (rawSteer === 0 && this.touchDragActive) {
      rawSteer = this.touchDragSteer;
    }

    // 4. Hardware Gamepad
    const { sensitivity, deadzone } = this.state.controlSettings;
    if (rawSteer === 0 && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad) continue;
        const ax = pad.axes[0] ?? 0;
        const padDeadzone = Math.max(0.08, deadzone);
        if (Math.abs(ax) > padDeadzone) {
          rawSteer = this.shapeAnalogInput(Math.max(-1, Math.min(1, ax)), padDeadzone, sensitivity);
          break;
        }
        if (pad.buttons[14]?.pressed) {
          rawSteer = -1;
          isDigital = true;
          break;
        }
        if (pad.buttons[15]?.pressed) {
          rawSteer = 1;
          isDigital = true;
          break;
        }
      }
    }

    // 5. Webcam Face-Tilt (already smoothed, deadzoned & sensitivity-scaled in FaceTiltTracker)
    if (rawSteer === 0 && this.faceTracker.isActive()) {
      rawSteer = this.faceTracker.getTilt();
    }

    // 6. Mouse horizontal lean (when recently moved)
    if (rawSteer === 0 && this.mouseActive) {
      this.mouseIdleTimer -= dt;
      if (this.mouseIdleTimer <= 0) {
        this.mouseActive = false;
      } else {
        rawSteer = this.mouseSteer;
      }
    }

    // Gentle digital sensitivity scaling so keyboard/touch-button players also feel the slider cleanly
    if (isDigital && rawSteer !== 0) {
      const digitalScale = Math.max(0.65, Math.min(1.25, 0.72 + 0.28 * sensitivity));
      rawSteer = Math.max(-1, Math.min(1, rawSteer * digitalScale));
    }

    // Smooth steering response: crisp attack & release avoids twitchy key taps or sluggish feel
    const rate = isDigital
      ? rawSteer !== 0
        ? 15.5
        : 14.0
      : 16.5;
    const alpha = 1 - Math.exp(-rate * dt);
    this.smoothedSteer += (rawSteer - this.smoothedSteer) * alpha;
    if (Math.abs(this.smoothedSteer) < 0.004 && rawSteer === 0) {
      this.smoothedSteer = 0;
    }

    return Math.max(-1, Math.min(1, this.smoothedSteer));
  }

  private captureReplayFrame(shattered: boolean, fallProgress: number): ReplayFrame {
    const p = this.state.player;
    const frame: ReplayFrame = {
      tilt: p.tilt,
      tiltVel: p.tiltVel,
      steerInput: p.steerInput,
      windForce: p.windForce,
      windDir: p.windDir,
      iceIntegrity: p.iceIntegrity,
      floeScale: p.floeScale,
      frostDanger: p.frostDanger,
      mood: p.mood,
      activeMemeFilter: p.activeMemeFilter,
      penguinMood: p.penguinMood,
      caption: p.caption,
      shattered,
      fallProgress,
      crackSide: this.replayPendingCrackSide,
    };
    this.replayPendingCrackSide = 0;
    return frame;
  }

  private stepSimulation(dt: number): void {
    const p = this.state.player;

    if (this.voiceTauntCaptionTimer > 0) {
      this.voiceTauntCaptionTimer = Math.max(0, this.voiceTauntCaptionTimer - dt);
      if (this.voiceTauntCaptionTimer <= 0) {
        this.state.voiceTauntCaption = '';
      }
    }

    if (this.state.screen === 'title') {
      // Gentle idle buoyancy sway on title screen
      p.elapsed += dt;
      p.tilt = Math.sin(p.elapsed * 1.1) * 0.12;
      p.windForce = 0;
      p.windPhase = 'calm';
      p.windDir = 0;
      p.windWarning = 0;
      p.frostDanger = 0;
      p.floeScale = 1.0;
      p.motionBlurIntensity = 0;
      p.motionBlurDir = 0;
      p.frostShake.active = false;
      p.mood = 'chill';
      p.penguinMood = 'waddle';
      p.caption = 'READY TO TILT!';
      p.steerInput = this.state.controlsModalOpen ? this.sampleSteering(dt) : 0;
      this.world.update(dt, p, false);
      this.frostOverlay.update(dt, p, 'title', false);
      return;
    }

    if (this.state.screen === 'levelcomplete') {
      p.tilt += (0 - p.tilt) * Math.min(1, dt * 3.5);
      p.tiltVel = 0;
      p.windForce += (0 - p.windForce) * Math.min(1, dt * 4.0);
      p.windPhase = 'calm';
      p.windWarning = 0;
      p.frostDanger = Math.max(0, p.frostDanger - dt * 3.5);
      p.motionBlurIntensity = 0;
      p.frostShake.active = false;
      p.slipperyActive = false;
      p.slipperyIntensity = Math.max(0, p.slipperyIntensity - dt * 3.0);
      p.slipperyTimeLeft = 0;
      p.penguinMood = 'cheer';
      this.world.update(dt, p, false);
      this.frostOverlay.update(dt, p, 'title', false);
      return;
    }

    if (this.state.screen === 'gameover') {
      p.windForce += (0 - p.windForce) * Math.min(1, dt * 3.0);
      p.windPhase = 'calm';
      p.windWarning = 0;
      p.motionBlurIntensity = 0;
      p.frostShake.active = false;
      p.slipperyActive = false;
      p.slipperyIntensity = Math.max(0, p.slipperyIntensity - dt * 4.0);
      p.slipperyTimeLeft = 0;
      p.penguinMood = 'tumble';
      p.frostDanger = Math.min(1, p.frostDanger + dt * 2.5);
      if (this.pendingGameOverLaughTimer > 0) {
        this.pendingGameOverLaughTimer -= dt;
        if (this.pendingGameOverLaughTimer <= 0) {
          this.pendingGameOverLaughTimer = 0;
          this.audio.playPenguinLaugh(1.05);
        }
      }

      // Phase 1: Record ~0.8s of the live shatter & plunge aftermath into the replay buffer
      if (this.replayPostRecordFrames > 0) {
        this.replayFallProgress = Math.min(1, this.replayFallProgress + dt * 1.55);
        this.replayBuffer.push(this.captureReplayFrame(true, this.replayFallProgress));
        this.replayPostRecordFrames -= 1;
        this.state.replay.totalFrames = this.replayBuffer.length;
        this.world.update(dt, p, true);
        this.frostOverlay.update(dt, p, 'gameover', false);
        if (this.replayPostRecordFrames === 0 && this.replayBuffer.length >= 10) {
          this.state.replay.active = true;
          this.replayPlayhead = 0;
        }
        return;
      }

      // Phase 2: Play back the Slow-Motion Instant Replay at 0.35x speed from the cinematic angle!
      if (this.state.replay.active && this.replayBuffer.length >= 10) {
        const total = this.replayBuffer.length;
        this.replayPlayhead = (this.replayPlayhead + this.state.replay.speed) % total;
        const idx = Math.floor(this.replayPlayhead);
        const frame = this.replayBuffer[idx];
        const progress = total > 1 ? this.replayPlayhead / (total - 1) : 0;
        this.state.replay.progress = progress;
        this.state.replay.totalFrames = total;

        const view: PlayerState = {
          ...p,
          tilt: frame.tilt,
          tiltVel: frame.tiltVel,
          steerInput: frame.steerInput,
          windForce: frame.windForce,
          windDir: frame.windDir,
          iceIntegrity: frame.iceIntegrity,
          floeScale: frame.floeScale,
          frostDanger: frame.frostDanger,
          mood: frame.mood,
          penguinMood: frame.penguinMood,
          caption: frame.caption,
        };
        this.replayPlayerView = view;

        this.world.setReplayMode?.(
          true,
          frame,
          progress,
          this.state.replay.tipSide,
          this.state.equippedHat,
        );
        this.world.update(dt * this.state.replay.speed, view, frame.shattered);
        this.frostOverlay.update(dt, view, 'gameover', true);
        return;
      }

      this.world.update(dt, p, true);
      this.frostOverlay.update(dt, p, 'gameover', false);
      return;
    }

    // --- ACTIVE GAMEPLAY SIMULATION ---
    if (this.state.controlsModalOpen) {
      // Keep live steering & deadzone preview responsive while paused in settings
      p.steerInput = this.sampleSteering(dt);
      this.world.update(0, p, false);
      return;
    }

    p.elapsed += dt;
    this.creakCooldown = Math.max(0, this.creakCooldown - dt);
    this.groanCooldown = Math.max(0, this.groanCooldown - dt);
    this.woahCooldown = Math.max(0, this.woahCooldown - dt);
    this.vocalSfxCooldown = Math.max(0, this.vocalSfxCooldown - dt);
    this.voiceTauntCooldown = Math.max(0, this.voiceTauntCooldown - dt);
    this.penguinGaspCooldown = Math.max(0, this.penguinGaspCooldown - dt);
    this.penguinCheerSfxCooldown = Math.max(0, this.penguinCheerSfxCooldown - dt);
    this.penguinLaughCooldown = Math.max(0, this.penguinLaughCooldown - dt);
    this.wobbleWindowTimer = Math.max(0, this.wobbleWindowTimer - dt);
    if (this.wobbleWindowTimer <= 0) {
      this.wobbleReversals = 0;
    }
    this.crackShockTimer = Math.max(0, this.crackShockTimer - dt);
    this.clutchTimer = Math.max(0, this.clutchTimer - dt);
    this.relievedTimer = Math.max(0, this.relievedTimer - dt);
    this.penguinCheerTimer = Math.max(0, this.penguinCheerTimer - dt);
    this.state.soundboard.clutchPromptTimer = Math.max(
      0,
      this.state.soundboard.clutchPromptTimer - dt,
    );
    this.state.soundboard.lastTriggeredTimer = Math.max(
      0,
      this.state.soundboard.lastTriggeredTimer - dt,
    );

    const isLevelMode = this.state.gameMode === 'levels';
    const isBlizzardMode = this.state.gameMode === 'blizzard';
    const isDailyMode = this.state.gameMode === 'daily';
    const dailySeed = this.state.dailyChallengeSeed;
    const dailyMod = dailySeed.modifier.id;
    const lvl = this.activeLevelConfig;
    const difficulty = Math.min(1, p.elapsed / 60);
    const blizzardRamp = Math.min(1.35, p.elapsed / 65);

    // Update level progress, shrinking Endless Blizzard floe, Daily Chill, and atmosphere
    if (isLevelMode) {
      this.state.levelTargetSeconds = lvl.targetSeconds;
      this.state.levelProgress = Math.min(1, p.elapsed / Math.max(1, lvl.targetSeconds));
      p.floeScale = 1.0;
      p.safeBalanceLimit = lvl.safeBalanceLimit;
      p.atmosphere = lvl.atmosphere;
      p.blizzardIntensity = lvl.blizzardIntensity;
      if (p.elapsed >= lvl.targetSeconds) {
        this.completeCurrentLevel();
        this.world.update(dt, p, false);
        this.frostOverlay.update(dt, p, 'title', false);
        return;
      }
    } else if (isBlizzardMode) {
      // Endless Blizzard: ice floe progressively shrinks over time & storms continuously ramp up!
      p.floeScale = Math.max(0.44, 1.0 - p.elapsed * 0.0085);
      p.safeBalanceLimit = Math.max(0.72, 1.0 - (1.0 - p.floeScale) * 0.48);
      p.blizzardIntensity = Math.min(1.0, 0.65 + blizzardRamp * 0.35);
      p.atmosphere = p.elapsed < 26 ? 'blizzard' : 'vortex';

      if (this.blizzardFloeWarnStep === 0 && p.floeScale <= 0.78) {
        this.blizzardFloeWarnStep = 1;
        this.audio.playIceGroan(0, 0.85);
        this.triggerCameraSwoop(1, 0.7);
        this.ui.showAlert('ICE FLOE SHRINKING! (78%)', 'crack', 1.45);
      } else if (this.blizzardFloeWarnStep === 1 && p.floeScale <= 0.56) {
        this.blizzardFloeWarnStep = 2;
        this.audio.playIceGroan(0, 0.96);
        this.triggerCameraSwoop(-1, 0.9);
        this.ui.showAlert('TINY ICE FLOE! HOLD ON! (56%)', 'crack', 1.6);
      }
    } else if (isDailyMode) {
      p.floeScale = 1.0;
      p.safeBalanceLimit = 0.94;
      p.atmosphere = dailySeed.atmosphere;
      p.blizzardIntensity = Math.min(0.95, 0.38 + difficulty * 0.52);
    } else {
      p.floeScale = 1.0;
      p.safeBalanceLimit = 1.0;
      // In Endless Arcade Mode, smoothly evolve atmosphere over survival time!
      p.blizzardIntensity = Math.min(0.95, 0.08 + difficulty * 0.82);
      if (p.elapsed < 18) p.atmosphere = 'sunny';
      else if (p.elapsed < 35) p.atmosphere = 'crisp';
      else if (p.elapsed < 55) p.atmosphere = 'twilight';
      else if (p.elapsed < 75) p.atmosphere = 'aurora';
      else p.atmosphere = 'vortex';
    }

    // 0b. Frost Crystal Shake-Off Bonus Mini-Game Director
    const fs = p.frostShake;
    fs.shakeImpulse = Math.max(0, fs.shakeImpulse - dt * 4.5);
    fs.justShatteredTimer = Math.max(0, fs.justShatteredTimer - dt);

    if (fs.active) {
      fs.timeLeft = Math.max(0, fs.timeLeft - dt);
      // Detect rapid webcam head-shake while Frost Shake-Off is active
      if (this.faceTracker.isActive()) {
        const curFace = this.faceTracker.getTilt();
        const delta = Math.abs(curFace - this.lastFaceTiltForShake);
        if (delta >= 0.16) {
          this.shakeFrostCrystal(Math.min(0.65, delta * 1.8));
          this.lastFaceTiltForShake = curFace;
        }
      }
      // Ice ominously groans and loses a tiny bit of integrity while encrusted
      p.iceIntegrity = Math.max(1, p.iceIntegrity - dt * 1.4);
      if (this.groanCooldown <= 0) {
        this.audio.playIceGroan(0, 0.72);
        this.groanCooldown = 2.1;
      }
      if (fs.timeLeft <= 0) {
        fs.active = false;
        fs.completed = false;
        this.ui.showAlert('FROST CRACKED THE ICE!!', 'crack', 1.4);
        p.iceIntegrity = Math.max(0, p.iceIntegrity - 18);
        this.triggerCrack();
        if (this.state.screen !== 'playing') return;
      }
    } else {
      // Trigger periodically in Campaign (every 2nd level starting Level 2) or Endless / Blizzard survival
      if (isLevelMode) {
        if (
          !this.frostShakeTriggeredThisLevel &&
          lvl.level >= 2 &&
          lvl.level % 2 === 0 &&
          this.state.levelProgress >= 0.34 &&
          this.state.levelProgress <= 0.64 &&
          this.windPhase === 'calm'
        ) {
          this.frostShakeTriggeredThisLevel = true;
          this.triggerFrostShakeOff();
        }
      } else {
        this.frostShakeCooldown -= dt;
        if (this.frostShakeCooldown <= 0 && this.windPhase === 'calm') {
          this.frostShakeCooldown = isBlizzardMode ? 20 : 24;
          this.triggerFrostShakeOff();
        }
      }
    }

    // 1. Fine-tuned Wind Gust Director (calm -> telegraph -> smooth gust -> subsiding -> optional double-gust reversal)
    if (this.windPhase === 'calm') {
      if (!fs.active) {
        this.windTimer -= dt;
      }
      p.windForce += (0 - p.windForce) * Math.min(1, dt * 4.0);
      if (Math.abs(p.windForce) < 0.008) p.windForce = 0;
      p.windPhase = 'calm';
      p.windDir = 0;
      p.windWarning = 0;

      if (this.windTimer <= 0 && !fs.active) {
        // Avoid colliding a brand-new wind telegraph on the exact same beat as a crack
        if (this.crackTimer < 0.65) {
          this.windTimer = 0.75;
        } else {
          this.triggerWindGust();
        }
      }
    } else if (this.windPhase === 'telegraph') {
      this.windPhaseTimer += dt;
      const u = Math.min(1, this.windPhaseTimer / Math.max(0.01, this.windPhaseDuration));
      p.windPhase = 'telegraph';
      p.windDir = this.windDir;
      p.windWarning = u;
      // Gentle pre-gust air shift so the player feels the wind building without an unfair snap
      p.windForce = this.windDir * (0.04 + 0.11 * u * u);

      if (u >= 1) {
        this.windPhase = 'gust';
        this.windPhaseTimer = 0;
        this.windPhaseDuration = this.isExtremeWindstorm
          ? 2.25 + Math.random() * 0.55
          : 1.85 + Math.random() * 0.8;
        p.windPhase = 'gust';
        p.windWarning = 1;
        p.isExtremeWindstorm = this.isExtremeWindstorm;
        p.viewers += this.isExtremeWindstorm ? 520 : 220 + Math.floor(Math.random() * 260);

        if (this.isExtremeWindstorm) {
          this.triggerCameraSwoop((this.windDir || 1) as -1 | 1, 1.2);
        }
        this.reactionCam.triggerGust();
        this.audio.playWindCue(this.windDir as -1 | 1, false, this.windPeakStrength);
        if (navigator.vibrate) navigator.vibrate(this.isExtremeWindstorm ? [22, 18, 26] : 15);
        this.ui.showAlert(
          this.isExtremeWindstorm
            ? this.windDir > 0
              ? 'EXTREME STORM! LEAN LEFT ◀'
              : 'EXTREME STORM! LEAN RIGHT ▶'
            : this.windDir > 0
              ? 'GUST! LEAN LEFT ◀'
              : 'GUST! LEAN RIGHT ▶',
          this.isExtremeWindstorm ? 'crack' : 'wind',
          1.35,
        );
      }
    } else if (this.windPhase === 'gust') {
      this.windPhaseTimer += dt;
      // Daily Chill Modifier: Crosswind Reversals flip wind direction mid-gust!
      if (
        isDailyMode &&
        dailyMod === 'crosswind_reversals' &&
        !this.dailyReversalDoneForGust &&
        this.windPhaseTimer >= this.windPhaseDuration * 0.48
      ) {
        this.dailyReversalDoneForGust = true;
        this.windDir = (this.windDir * -1) as -1 | 1;
        this.audio.playWindCue(this.windDir, false, this.windPeakStrength);
        this.ui.showAlert(
          this.windDir > 0 ? '🔄 WIND REVERSAL ▶▶' : '◀◀ WIND REVERSAL 🔄',
          'clutch',
          1.15,
        );
      }
      const rampInDur = 0.42;
      const rampIn = Math.min(1, this.windPhaseTimer / rampInDur);
      // Smoothstep S-curve ramp-up (zero unfair instant snap)
      const smoothRamp = rampIn * rampIn * (3 - 2 * rampIn);
      const remaining = Math.max(0, this.windPhaseDuration - this.windPhaseTimer);
      const tailEase = remaining < 0.25 ? 0.78 + 0.22 * (remaining / 0.25) : 1.0;
      const turbulence = Math.sin(p.elapsed * 9.5) * 0.05 * smoothRamp;

      p.windPhase = 'gust';
      p.windDir = this.windDir;
      p.windWarning = 1;
      p.isExtremeWindstorm = this.isExtremeWindstorm;
      p.windForce =
        this.windDir * Math.max(0.12, this.windPeakStrength * smoothRamp * tailEase + turbulence);

      if (this.windPhaseTimer >= this.windPhaseDuration) {
        this.windPhase = 'subsiding';
        this.windPhaseTimer = 0;
        this.windPhaseDuration = this.pendingDoubleGustDir !== null ? 0.36 : 0.65;
        this.windSubsidingStart = p.windForce;
        if (this.isExtremeWindstorm) {
          this.handleExtremeStormSurvived();
        } else {
          // Survived a wind gust — penguins cheer & live chat hypes!
          this.triggerPenguinCheer(0.85);
          this.liveChat.pushEvent('wind_survived', 1);
        }
      }
    } else if (this.windPhase === 'subsiding') {
      this.windPhaseTimer += dt;
      const u = Math.min(1, this.windPhaseTimer / Math.max(0.01, this.windPhaseDuration));
      const decay = (1 - u) * (1 - u);
      p.windPhase = 'subsiding';
      p.windDir = this.windDir;
      p.windWarning = decay;
      p.windForce = this.windSubsidingStart * decay;

      if (u >= 1) {
        if (this.pendingDoubleGustDir !== null) {
          const nextDir = this.pendingDoubleGustDir;
          this.pendingDoubleGustDir = null;
          this.windPhase = 'calm';
          this.triggerWindGust(nextDir, isBlizzardMode ? Math.random() < 0.65 : false);
        } else {
          this.windPhase = 'calm';
          this.windDir = 0;
          this.isExtremeWindstorm = false;
          p.windPhase = 'calm';
          p.windDir = 0;
          p.windForce = 0;
          p.windWarning = 0;
          p.isExtremeWindstorm = false;
          this.windTimer = isLevelMode
            ? lvl.windIntervalMin + this.nextRand() * (lvl.windIntervalMax - lvl.windIntervalMin)
            : isBlizzardMode
              ? Math.max(1.2, 3.1 - blizzardRamp * 1.4) + this.nextRand() * 1.1
              : isDailyMode
                ? (dailyMod === 'hyper_gales' ? 2.1 : 2.8) + this.nextRand() * 1.4
                : Math.max(3.6, 5.8 - difficulty * 1.8) + this.nextRand() * 2.2;
        }
      }
    }

    // 2. Sudden Ice Cracks Director (paused during Frost Shake-Off bonus mini-game)
    if (!fs.active) {
      this.crackTimer -= dt;
      if (this.crackTimer <= 0) {
        this.triggerCrack();
        if (this.state.screen !== 'playing') return;
        this.crackTimer = isLevelMode
          ? lvl.crackIntervalMin + this.nextRand() * (lvl.crackIntervalMax - lvl.crackIntervalMin)
          : isBlizzardMode
            ? Math.max(1.9, 3.8 - blizzardRamp * 1.4) + this.nextRand() * 1.1
            : Math.max(2.3, 4.6 - difficulty * 2.0) + this.nextRand() * 1.4;
      }
    }

    // 2b. Slippery Ice Patch Hazard Director (occasional in early levels, more frequent in later levels & endless)
    if (this.slipperyTimeLeft > 0) {
      this.slipperyTimeLeft = Math.max(0, this.slipperyTimeLeft - dt);
      p.slipperyTimeLeft = this.slipperyTimeLeft;
      if (this.slipperyTimeLeft <= 0) {
        p.slipperyActive = false;
        this.slipperySpawnTimer = isLevelMode
          ? lvl.slipperyIntervalMin + this.nextRand() * (lvl.slipperyIntervalMax - lvl.slipperyIntervalMin)
          : isDailyMode && dailyMod === 'slippery_squalls'
            ? 4.0 + this.nextRand() * 1.8
            : Math.max(4.4, 9.2 - difficulty * 4.2) + this.nextRand() * 2.6;
      }
    } else {
      p.slipperyActive = false;
      p.slipperyTimeLeft = 0;
      if (!fs.active) {
        this.slipperySpawnTimer -= dt;
        if (this.slipperySpawnTimer <= 0) {
          // Stagger away from simultaneous crack or wind telegraph beats so it always feels fair
          if (this.crackTimer < 0.7 || this.windPhase === 'telegraph') {
            this.slipperySpawnTimer = 0.85;
          } else {
            this.triggerSlipperyPatch();
          }
        }
      }
    }
    const slipTarget = this.slipperyTimeLeft > 0 ? this.slipperyTargetIntensity : 0;
    const slipRate = slipTarget > p.slipperyIntensity ? 3.8 : 2.8;
    p.slipperyIntensity += (slipTarget - p.slipperyIntensity) * (1 - Math.exp(-slipRate * dt));
    if (p.slipperyIntensity < 0.004 && slipTarget === 0) p.slipperyIntensity = 0;

    // 2c. Chaotic Penguin Raid Wildcard Director
    this.updatePenguinRaid(dt);

    // 3. Tuned Inverted-Pendulum Ice Balance Physics (scaled smoothly by level, shrinking floe, penguin raids & slippery ice!)
    p.steerInput = this.sampleSteering(dt);

    const slip = p.slipperyIntensity;
    // Ocean swell + shifting ice tilt bias (mid/high levels) + progressive instability + wind torque + penguin raid weight + responsive counter-lean
    const swellAmp = isLevelMode ? lvl.swellAmplitude : isBlizzardMode ? 0.18 + blizzardRamp * 0.15 : 0.14 + difficulty * 0.15;
    const oceanSwell =
      Math.sin(p.elapsed * 1.75) * swellAmp +
      Math.cos(p.elapsed * 2.95) * (swellAmp * 0.48);
    const tiltBias =
      isLevelMode && lvl.tiltBiasStrength > 0
        ? Math.sin(p.elapsed * 0.55 + lvl.level * 1.3) * lvl.tiltBiasStrength
        : 0;
    const crackInstability = 1 + ((100 - p.iceIntegrity) / 100) * 0.48;
    const floeShrinkBoost = isBlizzardMode ? 1 + (1 - p.floeScale) * 0.52 : 1.0;
    const gravityMult =
      (isLevelMode ? 0.72 * lvl.gravityScale : 0.66 + difficulty * 0.38) *
      (1 + slip * 0.24) *
      floeShrinkBoost *
      (fs.active ? 0.55 : 1.0);
    const gravityTorque = Math.sin(p.tilt * Math.PI * 0.5) * gravityMult * crackInstability;
    // Gentle center-zone buoyancy helps early levels feel forgiving; extra stabilizing assist during Frost Shake-Off!
    const buoyancyGain = (isLevelMode ? lvl.centerBuoyancy : 0.42) * (1 - slip * 0.65) + (fs.active ? 1.45 : 0);
    const centerBuoyancy = Math.abs(p.tilt) < (fs.active ? 0.85 : 0.16) ? -p.tilt * buoyancyGain : 0;
    // Extra angular slide drift while standing on a slippery wet-ice patch
    const slipDriftDir = Math.abs(p.tilt) > 0.04 ? Math.sign(p.tilt) : Math.abs(p.tiltVel) > 0.05 ? Math.sign(p.tiltVel) : this.slipperyDriftDir;
    const slipDriftTorque = slip > 0.02 ? slipDriftDir * slip * 0.21 : 0;
    const windTorque = p.windForce * (fs.active ? 0.3 : 0.84);
    const penguinRaidTorque = p.penguinRaid.active ? p.penguinRaid.netTorque : 0;
    // Fine-tuned braking authority when counter-steering keeps slippery patches & penguin raids thrilling & fair
    const isCounterSteering = p.steerInput * p.tiltVel < -0.02;
    const steerGain = (isCounterSteering ? 2.85 + slip * 0.24 : 2.38) * (fs.active ? 0.45 : 1.0);
    const playerTorque = p.steerInput * steerGain;

    const accel =
      gravityTorque +
      centerBuoyancy +
      oceanSwell +
      tiltBias +
      slipDriftTorque +
      windTorque +
      penguinRaidTorque +
      playerTorque;
    p.tiltVel += accel * dt;
    // Water damping (reduced friction/damping on slippery ice so momentum glides further!)
    const dampingBase = fs.active ? 0.08 : 0.16 + slip * 0.36;
    p.tiltVel *= Math.pow(dampingBase, dt);
    p.tilt += p.tiltVel * dt;

    // Detect wild wobbling (rapid angular velocity reversals while off-balance) -> playful penguin laugh!
    const velSign = Math.abs(p.tiltVel) > 0.55 ? Math.sign(p.tiltVel) : 0;
    if (velSign !== 0 && this.wobblePrevVelSign !== 0 && velSign !== this.wobblePrevVelSign && Math.abs(p.tilt) > 0.22) {
      this.wobbleReversals += 1;
      this.wobbleWindowTimer = 1.45;
      if (this.wobbleReversals >= 2 && this.penguinLaughCooldown <= 0) {
        this.wobbleReversals = 0;
        this.triggerPenguinLaugh(0.88);
      }
    }
    if (velSign !== 0) {
      this.wobblePrevVelSign = velSign;
    }

    // 4. Danger, Frost Precariousness, Motion Blur Telemetry, Positional Ice Groans, Terrified Vocals & Clutch Saves
    const absTilt = Math.abs(p.tilt);
    const normDanger = absTilt / Math.max(0.65, p.safeBalanceLimit);
    const tiltFrost = Math.max(0, Math.min(1, (normDanger - 0.45) / 0.47));
    const lowIntegrityFrost = p.iceIntegrity < 32 ? ((32 - p.iceIntegrity) / 32) * 0.24 : 0;
    const levelFrostBoost = isLevelMode ? lvl.frostBoost * Math.min(1, 0.35 + normDanger * 0.85) : isBlizzardMode ? 0.14 : 0;
    const targetFrost = Math.min(1, Math.max(tiltFrost, lowIntegrityFrost) + levelFrostBoost);
    const frostRate = targetFrost > p.frostDanger ? 7.5 : 3.2;
    p.frostDanger += (targetFrost - p.frostDanger) * (1 - Math.exp(-frostRate * dt));
    if (p.frostDanger < 0.005 && targetFrost === 0) p.frostDanger = 0;

    // Compute radial & directional motion blur intensity for extreme windstorms, close falls & camera swoops
    const stormBlur = p.isExtremeWindstorm
      ? Math.min(1, Math.abs(p.windForce) * 0.92 + (p.windPhase === 'telegraph' ? p.windWarning * 0.3 : 0))
      : Math.max(0, Math.abs(p.windForce) - 0.45) * 0.55;
    const closeFallBlur = normDanger > 0.58 ? Math.min(0.88, ((normDanger - 0.58) / 0.42) * 0.88) : 0;
    const shockBlur = Math.min(0.75, this.crackShockTimer * 0.52 + Math.abs(p.tiltVel) * 0.22);
    p.motionBlurIntensity = Math.min(1, Math.max(stormBlur, closeFallBlur, shockBlur));
    p.motionBlurDir =
      Math.abs(p.windForce) > 0.22
        ? Math.max(-1, Math.min(1, p.windForce * 1.15))
        : Math.max(-1, Math.min(1, p.tiltVel * 0.45));

    if (normDanger > 0.56) {
      this.dangerHoldTime += dt;
      this.peakDangerTilt = Math.max(this.peakDangerTilt, normDanger);
      const tiltSide = Math.sign(p.tilt) || 1;
      if (this.creakCooldown <= 0) {
        this.audio.playPositional('creak', {
          x: tiltSide * 2.2,
          y: -0.6,
          z: -1.2,
          rateJitter: 0.12,
          volumeScale: 0.85 + Math.min(0.25, (normDanger - 0.56) * 0.6),
        });
        this.creakCooldown = 1.25;
      }
      if (normDanger > 0.62 && this.penguinGaspCooldown <= 0) {
        this.triggerPenguinGasp(tiltSide);
      }
      if (normDanger > 0.64 && this.groanCooldown <= 0) {
        const groanIntensity = Math.min(1, 0.45 + (normDanger - 0.64) * 1.4 + (100 - p.iceIntegrity) / 220);
        this.audio.playIceGroan(tiltSide, groanIntensity);
        this.triggerCameraSwoop(tiltSide as -1 | 1, 0.65);
        this.liveChat.pushEvent('wobble', 1);
        this.groanCooldown = 1.65;
      }
      // Hilarious terrified vocal SFX when leaning too close to the edge of the ice!
      if (normDanger > 0.66 && this.vocalSfxCooldown <= 0) {
        const intensity = Math.min(1.2, 0.75 + (normDanger - 0.66) * 1.4);
        const roll = Math.random();
        if (roll < 0.38) {
          this.audio.playPanickedWhoaWobble(tiltSide, intensity);
        } else if (roll < 0.72) {
          this.audio.playTerrifiedYelp(tiltSide, intensity);
        } else {
          this.audio.playShiveringGasp(tiltSide, intensity);
        }
        this.vocalSfxCooldown = 1.45;
      }
      if (normDanger > 0.74 && this.voiceTauntCooldown <= 0) {
        this.triggerVoiceTaunt('edge', false);
      }
      if (normDanger > 0.78 && this.woahCooldown <= 0) {
        this.audio.play('woah', 0.1);
        this.woahCooldown = 1.9;
      }
    } else if (this.dangerHoldTime > 0.35 && normDanger < 0.34) {
      // Pulled off a Clutch Save!
      const wasExtremeRecovery = this.peakDangerTilt >= 0.82 && normDanger < 0.28;
      this.dangerHoldTime = 0;
      this.peakDangerTilt = 0;
      this.clutchTimer = 1.3;
      this.relievedTimer = 2.4;
      this.state.soundboard.clutchPromptTimer = 4.5;
      p.multiplier = Math.min(4, p.multiplier + 1);
      p.clutchSavesRun += 1;
      this.state.score += 50 * p.multiplier;
      p.viewers += 900;
      this.audio.play('chime', 0.06);
      this.triggerPenguinCheer(1.05);
      this.triggerVoiceTaunt('save', false);
      this.liveChat.pushEvent('clutch_save', 2);
      this.ui.showAlert(`CLUTCH SAVE! +${50 * p.multiplier}`, 'clutch', 1.25);

      if (wasExtremeRecovery) {
        this.unlockBadge('extreme_save', true);
      }
      if (p.clutchSavesRun >= 3) {
        this.unlockBadge('clutch_saviour', true);
      }
      this.evaluateDailyChallenge(true);
    } else if (normDanger < 0.24 && this.dangerHoldTime > 0.1) {
      if (this.peakDangerTilt >= 0.82) {
        this.unlockBadge('extreme_save', true);
      }
      this.dangerHoldTime = 0;
      this.peakDangerTilt = 0;
      this.relievedTimer = 1.25;
    } else if (normDanger < 0.4) {
      this.dangerHoldTime = Math.max(0, this.dangerHoldTime - dt * 2);
      if (this.dangerHoldTime === 0) this.peakDangerTilt = 0;
    }

    // 5. Continuous Survival Scoring, Viral Viewers, Live Hat Unlocks & Daily Challenge
    const centerBonus = normDanger < 0.25 ? 1.35 : 1.0;
    const blizzardScoreBonus = isBlizzardMode ? 1.25 + (1 - p.floeScale) * 0.5 : 1.0;
    this.state.score += dt * 24 * p.multiplier * centerBonus * blizzardScoreBonus;
    p.viewers += dt * (45 + normDanger * 140 + Math.abs(p.windForce) * 60);

    if (this.state.score >= this.milestoneNext) {
      this.milestoneNext += 250;
      this.audio.play('chime', 0.04);
      this.triggerPenguinCheer(0.95);
    }

    this.checkHatUnlocks(true);
    this.evaluateDailyChallenge(true);

    // 6. Reaction Cam & Spectator Penguin Moods
    if (this.penguinCheerTimer > 0) {
      p.penguinMood = 'cheer';
    } else if (normDanger > 0.52 || this.crackShockTimer > 0.25 || fs.active) {
      p.penguinMood = 'gasp';
    } else {
      p.penguinMood = 'waddle';
    }

    if (fs.active) {
      p.mood = 'panicked';
      p.caption = 'SHAKE IT OFF!!';
    } else if (this.crackShockTimer > 0) {
      p.mood = 'shocked';
      p.caption = 'CRACK!!';
    } else if (this.clutchTimer > 0) {
      p.mood = 'clutch';
      p.caption = 'CLUTCH SAVE!!';
    } else if (normDanger > 0.68) {
      p.mood = 'panicked';
      p.caption = p.tilt < 0 ? 'WHOA LEFT!!' : 'WHOA RIGHT!!';
    } else if (normDanger > 0.4) {
      p.mood = 'nervous';
      p.caption = 'HOLD IT...';
    } else if (p.slipperyActive) {
      p.mood = 'nervous';
      p.caption = 'SLIPPERY ICE!!';
    } else if (p.windPhase === 'telegraph') {
      p.mood = 'focused';
      p.caption = p.isExtremeWindstorm
        ? 'EXTREME STORM!!'
        : p.windDir > 0
          ? 'WIND BUILDING ▶'
          : '◀ WIND BUILDING';
    } else if (Math.abs(p.windForce) > 0.24) {
      p.mood = 'focused';
      p.caption = p.isExtremeWindstorm
        ? 'BRACE FOR GALE!!'
        : p.windForce > 0
          ? 'GUST RIGHT!'
          : 'GUST LEFT!';
    } else if (this.relievedTimer > 0 && normDanger < 0.25) {
      p.mood = 'relieved';
      p.caption = 'PHEW!! SAFE!';
    } else if (Math.abs(p.steerInput) > 0.25) {
      p.mood = 'focused';
      p.caption = 'LOCKED IN!';
    } else {
      p.mood = 'chill';
      p.caption = "CHILLIN'";
    }

    // Record frame into the rolling ~2.6s Instant Replay ring buffer
    this.replayBuffer.push(this.captureReplayFrame(false, 0));
    if (this.replayBuffer.length > REPLAY_PRE_FRAMES) {
      this.replayBuffer.shift();
    }

    // 7. Check Tip-Off Failure (respecting tighter safeBalanceLimit on high levels & shrinking blizzard floe)
    if (absTilt >= p.safeBalanceLimit) {
      p.tilt = Math.sign(p.tilt) * 1.0;
      this.triggerGameOver('tipped');
    }

    this.world.update(dt, p, false);
    this.frostOverlay.update(dt, p, this.state.screen, false);
  }

  private renderWorldSafe(): void {
    try {
      this.world.render();
    } catch {
      ytPlayables.logWarning();
      if (this.world.mode === 'webgl') {
        this.switchToCanvas2DFallback();
        this.world.update(0, this.state.player, this.state.screen === 'gameover');
        this.world.render();
      }
    }
    this.frostOverlay.render();
  }

  private loop(nowMs: number): void {
    requestAnimationFrame((t) => this.loop(t));
    if (this.paused) return;

    this.timer.update(nowMs);
    const dt = Math.min(0.05, this.timer.getDelta());

    this.faceTracker.update(nowMs);
    this.state.webcamEnabled = this.faceTracker.isActive();

    this.accumulator += dt;
    while (this.accumulator >= FIXED_STEP) {
      this.stepSimulation(FIXED_STEP);
      this.accumulator -= FIXED_STEP;
    }

    this.renderWorldSafe();
    const isReplayActive = this.state.screen === 'gameover' && this.state.replay.active;
    const camPlayer = isReplayActive && this.replayPlayerView ? this.replayPlayerView : this.state.player;
    this.reactionCam.render(
      dt,
      camPlayer,
      this.faceTracker.getVideoElement(),
      this.state.screen === 'playing',
      this.state.equippedHat,
      isReplayActive,
      this.state.voiceTauntCaption,
    );
    this.ui.sync(this.state, dt, this.isNewBest);
    const modalBlocking =
      this.state.badgesModalOpen ||
      this.state.levelsModalOpen ||
      this.state.controlsModalOpen ||
      this.state.hatShopModalOpen;
    const showChat =
      (this.state.screen === 'playing' || this.state.screen === 'gameover') && !modalBlocking;
    this.liveChat.setVisible(showChat);
    this.liveChat.update(dt, this.state.screen === 'playing' && !modalBlocking);
  }

  private exposeGameHandle(): void {
    const handle: GameHandle = {
      state: this.state,
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.round(seconds / FIXED_STEP));
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(FIXED_STEP);
          this.liveChat.update(FIXED_STEP, this.state.screen === 'playing');
        }
        this.renderWorldSafe();
        const isReplayActive = this.state.screen === 'gameover' && this.state.replay.active;
        const camPlayer = isReplayActive && this.replayPlayerView ? this.replayPlayerView : this.state.player;
        this.reactionCam.render(
          FIXED_STEP,
          camPlayer,
          this.faceTracker.getVideoElement(),
          this.state.screen === 'playing',
          this.state.equippedHat,
          isReplayActive,
          this.state.voiceTauntCaption,
        );
        this.ui.sync(this.state, FIXED_STEP, this.isNewBest);
        const modalBlocking =
          this.state.badgesModalOpen ||
          this.state.levelsModalOpen ||
          this.state.controlsModalOpen ||
          this.state.hatShopModalOpen;
        this.liveChat.setVisible(
          (this.state.screen === 'playing' || this.state.screen === 'gameover') && !modalBlocking,
        );
      },
      pause: () => {
        this.paused = true;
      },
      resume: () => {
        this.paused = false;
      },
      startGame: () => this.startGame(),
      startLevel: (level: number) => this.startLevel(level),
      nextLevel: () => this.nextLevel(),
      setGameMode: (mode: GameMode) => this.setGameMode(mode),
      setSoundpack: (pack: SoundpackId) => this.setSoundpack(pack),
      toggleMemeFilters: () => this.toggleMemeFilters(),
      setMemeFilterPreview: (filter: MemeFilterId) => this.setMemeFilterPreview(filter),
      triggerMemeFilter: (filter: MemeFilterId) => this.triggerMemeFilter(filter),
      selectLevel: (level: number) => this.selectLevel(level),
      unlockAllLevels: () => {
        this.state.highestUnlockedLevel = TOTAL_LEVELS;
        this.persistLevelProgress();
      },
      completeCurrentLevel: () => this.completeCurrentLevel(),
      openLevelsModal: () => this.openLevelsModal(),
      closeLevelsModal: () => this.closeLevelsModal(),
      openControlsModal: () => this.openControlsModal(),
      closeControlsModal: () => this.closeControlsModal(),
      openHatShop: () => this.openHatShop(),
      closeHatShop: () => this.closeHatShop(),
      buyOrEquipHat: (hatId: HatId) => this.buyOrEquipHat(hatId),
      addIceCrystals: (amount: number) => this.addIceCrystals(amount),
      triggerMemeSound: (soundId: MemeSoundId) => this.triggerMemeSound(soundId),
      setControlSettings: (partial: Partial<ControlSettings>) => this.setControlSettings(partial),
      toggleLiveChat: () => this.toggleLiveChat(),
      pushChatEvent: (event: LiveChatEvent, burstCount?: number) => this.pushChatEvent(event, burstCount),
      triggerCrack: (side?: -1 | 1) => this.triggerCrack(side),
      triggerWindGust: (dir?: -1 | 1, extreme?: boolean) => this.triggerWindGust(dir, extreme),
      triggerExtremeWindstorm: (dir?: -1 | 1) => this.triggerExtremeWindstorm(dir),
      triggerSlipperyPatch: (duration?: number, intensity?: number) =>
        this.triggerSlipperyPatch(duration, intensity),
      triggerPenguinRaid: (count?: number, side?: -1 | 1) => this.triggerPenguinRaid(count, side),
      triggerAuroraTrail: (duration?: number) => this.triggerAuroraTrail(duration),
      triggerCameraSwoop: (dir?: -1 | 1, intensity?: number) => this.triggerCameraSwoop(dir, intensity),
      triggerFrostShakeOff: () => this.triggerFrostShakeOff(),
      shakeFrostCrystal: (power?: number) => this.shakeFrostCrystal(power),
      triggerPenguinCheer: () => this.triggerPenguinCheer(),
      triggerPenguinGasp: () => this.triggerPenguinGasp(),
      triggerPenguinLaugh: () => this.triggerPenguinLaugh(),
      triggerVoiceTaunt: (kind?: VoiceTauntCategory) => this.triggerVoiceTaunt(kind ?? 'edge', true),
      toggleVoice: () => this.toggleVoice(),
      watchInstantReplay: () => this.watchInstantReplay(),
      closeInstantReplay: () => this.closeInstantReplay(),
      selectHat: (hatId: HatId) => this.selectHat(hatId),
      unlockAllHats: () => {
        for (const hat of HAT_CATALOG) {
          if (!this.state.unlockedHats.includes(hat.id)) {
            this.state.unlockedHats.push(hat.id);
          }
        }
        saveHatProgress(this.state.unlockedHats, this.state.equippedHat);
      },
      openBadgesModal: () => this.openBadgesModal(),
      closeBadgesModal: () => this.closeBadgesModal(),
      setGraphicsQuality: (quality: GraphicsQuality) => this.setGraphicsQuality(quality),
      setSteer: (value: number) => {
        this.manualTestSteer = Math.max(-1, Math.min(1, value));
      },
    };
    window.game = handle;
  }
}

// Wait for offline fonts if available, but boot immediately without blocking
document.fonts?.ready.catch(() => {});
new FrostyFaceTiltApp();
