import type { LiveChatEvent } from './types';

export interface LiveChatMessage {
  id: number;
  handle: string;
  color: string;
  badge: string;
  text: string;
  isHighlight?: boolean;
}

interface ViewerProfile {
  handle: string;
  color: string;
  badge: string;
}

const VIEWER_PROFILES: readonly ViewerProfile[] = [
  { handle: 'FrostBite99', color: '#38bdf8', badge: '❄️' },
  { handle: 'WaddleWatcher', color: '#facc15', badge: '🐧' },
  { handle: 'GlacierGoblin', color: '#34d399', badge: '🧊' },
  { handle: 'MittenMafia', color: '#fb7185', badge: '🧤' },
  { handle: 'IceCubeVibes', color: '#a78bfa', badge: '⚡' },
  { handle: 'PenguinWhisperer', color: '#fb923c', badge: '🐧' },
  { handle: 'SlipperySam', color: '#22d3ee', badge: '💨' },
  { handle: 'ArcticNoodle', color: '#f472b6', badge: '🍜' },
  { handle: 'ChillPingu', color: '#60a5fa', badge: '❄️' },
  { handle: 'SnowDriftTV', color: '#4ade80', badge: '📺' },
  { handle: 'TundraToast', color: '#fbbf24', badge: '🍞' },
  { handle: 'BlizzardBoi', color: '#93c5fd', badge: '🌨️' },
  { handle: 'PolarPopsicle', color: '#f9a8d4', badge: '🍭' },
  { handle: 'IcicleQueen', color: '#c084fc', badge: '👑' },
  { handle: 'BrrrBro', color: '#67e8f9', badge: '🥶' },
  { handle: 'FrostySocks', color: '#fde047', badge: '🧦' },
  { handle: 'IglooChef', color: '#fdba74', badge: '🐟' },
  { handle: 'SubZeroZoe', color: '#5eead4', badge: '✨' },
  { handle: 'PermafrostPal', color: '#a5b4fc', badge: '🧊' },
  { handle: 'SlushieKing', color: '#fca5a5', badge: '👑' },
  { handle: 'FlakeMaster', color: '#7dd3fc', badge: '❄️' },
  { handle: 'AvalancheAl', color: '#86efac', badge: '🏔️' },
] as const;

const EVENT_MESSAGES: Record<LiveChatEvent, readonly string[]> = {
  start: [
    'LETSSS GOOO!! STAY DRY! 🧊🔥',
    'stream is LIVE! bet 500 fish they splash in 10s 😂🐟',
    'head tilt locked in!! you got this ❄️💪',
    'the penguins are already watching 👀🐧',
    'front row seat for the ice bath!! 🍿🥶',
  ],
  wobble: [
    'WHOA WHOA WHOA!! 😱🧊',
    'MY HEART JUST STOPPED 😭💀',
    'LEAN BACK!! LEAN BACK!! ◀▶',
    'bros ankles are fighting for their life 😂🔥',
    'HOLD THE LINE!! HOLD IT!! 🥶🙏',
    'NOT THE TIPPY TOES!! 👀💦',
    'chat my palms are sweating rn 😭',
  ],
  crack: [
    'AYO THAT CRACK WAS LOUD 💥🧊',
    'uh oh that ice is lookin spicy 😬❄️',
    'THE FLOE IS SPLITTING!! 😱',
    'flex tape cant fix that crack 😂🔧',
    'careful!! thin ice alert!! ⚠️🧊',
  ],
  wind_gust: [
    'GUST INCOMING!! BRACE YOURSELF 💨🥶',
    'who left the freezer door open?! 🌬️😂',
    'LEAN INTO THE WIND!! 💨💪',
    'snowstorm going crazy rn 🌨️⚡',
  ],
  wind_survived: [
    'TANKED THAT GUST LIKE A PRO!! 💨🔥',
    'ez breeze!! not even close 😎❄️',
    'built different in this blizzard 💪🧊',
    'wind said nope, player said YES 🙌✨',
  ],
  extreme_storm: [
    'MEGA BLIZZARD!! HOLD YOUR HAT!! 🌪️😱',
    'CHAT WE ARE IN A CATEGORY 5 FREEZE 🥶⚡',
    'HOW ARE THEY STILL STANDING?! 🔥👑',
    'CLIP THIS!! CLIP THIS!! 🎥❄️',
  ],
  slippery: [
    'OH NO WET ICE!! SLIPPERY MODE 🧊💦',
    'banana peel physics activated 😂🍌',
    'smooth brain smooth ice 💀❄️',
    'bro is skating without skates ⛸️😱',
  ],
  penguin_raid: [
    'PENGUIN RAID!! WATCH OUT!! 🐧🚨',
    'THE PENGUINS ARE BOARDING THE FLOE!! 😱🐧',
    'AYO THEYRE WADDLING RIGHT AT YOU 😂🐧🐧',
    'UNINVITED GUESTS ON THE ICE!! 🚨🐟',
    'NOOT NOOT INCOMING!! 🐧💥',
    'hide your snacks!! penguin squad arrived 🐟👀',
  ],
  penguin_bump: [
    'HE BUMPED YOU!! RUDE PENGUIN 😂🐧',
    'HEY!! GIVE BACK THAT SNACK!! 🐟😱',
    'MY HAT ALMOST FLEW OFF!! 🎩💥',
    'clumsy little guy almost ended the run 💀🐧',
    'THAT PENGUIN CHOSE CHAOS TODAY 😭🔥',
    'security!! escort this bird off the ice!! 🐧🚓',
  ],
  penguin_survived: [
    'SURVIVED THE PENGUIN RAID!! W!! 🏆🐧',
    'bye bye little troublemakers 😂💦',
    'they splashed themselves lmaooo 🐧🌊',
    'unbothered by the waddle squad 😎❄️',
  ],
  frost_shake: [
    'SHAKE IT OFF!! SHAKE SHAKE!! ❄️⚡',
    'WIGGLE THAT HEAD!! GO GO GO!! 😂🥶',
    'ICE CRYSTALS EVERYWHERE!! SHATTER EM!! 💎✨',
    'bobblehead mode ENGAGED 🕺❄️',
  ],
  frost_clear: [
    'FROST SHATTERED!! CLEAN!! 💎🔥',
    'SHATTER BONUS LETSSS GOOO!! ✨🙌',
    'ice crystals stood no chance 💪❄️',
  ],
  clutch_save: [
    'CLUTCH SAVE!! NO WAY!! 🤯🔥',
    'GODLIKE BALANCE!! CLIP THAT!! 🎥👑',
    'HOW DID YOU RECOVER FROM THAT?! 😱✨',
    'W SAVE!! W SAVE!! W SAVE!! 🏆💪',
    'gravity just took an L 😂🧊',
  ],
  level_clear: [
    'LEVEL CLEARED!! GG EZ!! 🏆🎉',
    'ARCTIC LEGEND!! ON TO THE NEXT!! 👑❄️',
    'the penguins are cheering!! 🐧👏✨',
    'PURE POISE!! 10/10 BALANCE!! 🔥🧊',
  ],
  fall: [
    'SPLASH!! F IN THE CHAT 💀🌊',
    'ICE BATH TIME!! BRRRR!! 🥶😂',
    'THE PENGUINS ARE LAUGHING AT YOU 🐧😭',
    'cannonball into the arctic lake 💦💀',
    'o7 fallen soldier, run it back!! 🫡❄️',
    '10/10 dive, 0/10 dryness 😂🏊',
  ],
  ambient: [
    'balance looking clean today ✨🧊',
    'this view is actually gorgeous 🏔️❄️',
    'love the hat wobble physics 😂🎩',
    'stay centered!! you got this 🙌',
    'chat drop a ❄️ if youre rooting for them!',
    'penguins on the shore are vibing 🐧🎵',
  ],
  meme_airhorn: [
    'BWAAA BWAAA BWAAAAAH!! 📣🔥',
    'AIRHORN ON THE CLUTCH!! LEGENDARY!! 🎺👑',
    'CHAT GO CRAZY!! MLG ICE BALANCE!! 📣💥',
    'MY EARS ARE BLESSED!! HYPE!! 🔥🙌',
  ],
  meme_bruh: [
    'BRUHHHHH 💀😂',
    'certified BRUH moment on thin ice 😭🧊',
    'the penguins literally just said BRUH 🐧💀',
    'nahhh that save was pure BRUH energy 😂🔥',
  ],
  meme_vine_boom: [
    'BOOM!! 🤨💥 THE DRAMATIC PAUSE!!',
    'VINE BOOM HIT HARDER THAN THE CRACK 💀💥',
    'raised eyebrow energy right there 🤨🧊',
    'CHAT FELT THAT BASS IN OUR BONES 💥🔊',
  ],
};

const EVENT_COOLDOWNS: Record<LiveChatEvent, number> = {
  start: 2.0,
  wobble: 2.2,
  crack: 2.0,
  wind_gust: 3.0,
  wind_survived: 2.8,
  extreme_storm: 2.5,
  slippery: 3.2,
  penguin_raid: 2.5,
  penguin_bump: 1.6,
  penguin_survived: 2.5,
  frost_shake: 2.5,
  frost_clear: 2.0,
  clutch_save: 1.8,
  level_clear: 1.5,
  fall: 1.2,
  ambient: 4.5,
  meme_airhorn: 0.4,
  meme_bruh: 0.4,
  meme_vine_boom: 0.4,
};

interface QueuedMessage {
  delay: number;
  event: LiveChatEvent;
  highlight: boolean;
}

const MAX_VISIBLE_MESSAGES = 7;

export class LiveChatController {
  private containerEl: HTMLElement | null;
  private feedEl: HTMLElement | null;
  private enabled = true;
  private visible = false;
  private nextId = 1;
  private messages: LiveChatMessage[] = [];
  private queue: QueuedMessage[] = [];
  private cooldowns: Partial<Record<LiveChatEvent, number>> = {};
  private lastMsgIdx: Partial<Record<LiveChatEvent, number>> = {};
  private lastViewerIdx = -1;
  private ambientTimer = 3.8;

  constructor(containerEl: HTMLElement | null, feedEl: HTMLElement | null) {
    this.containerEl = containerEl;
    this.feedEl = feedEl;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = Boolean(enabled);
    this.syncVisibility();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.syncVisibility();
  }

  public getMessageCount(): number {
    return this.messages.length;
  }

  public getLatestText(): string {
    return this.messages.length > 0 ? this.messages[this.messages.length - 1].text : '';
  }

  public reset(): void {
    this.messages = [];
    this.queue = [];
    this.cooldowns = {};
    this.ambientTimer = 3.6;
    if (this.feedEl) {
      this.feedEl.innerHTML = '';
    }
  }

  public pushEvent(event: LiveChatEvent, burstCount = 1, force = false): void {
    const cd = this.cooldowns[event] ?? 0;
    if (!force && cd > 0) return;

    this.cooldowns[event] = EVENT_COOLDOWNS[event] ?? 2.2;
    const isHighlight =
      event === 'penguin_raid' ||
      event === 'clutch_save' ||
      event === 'extreme_storm' ||
      event === 'level_clear' ||
      event === 'fall' ||
      event === 'frost_clear' ||
      event === 'meme_airhorn' ||
      event === 'meme_bruh' ||
      event === 'meme_vine_boom';

    // Immediate first message
    this.emitMessage(event, isHighlight);

    // Optional staggered follow-up messages for lively chat bursts
    const extra = Math.max(0, Math.min(3, burstCount - 1));
    for (let i = 0; i < extra; i++) {
      this.queue.push({
        delay: 0.22 + i * 0.34 + Math.random() * 0.14,
        event,
        highlight: false,
      });
    }
  }

  public update(dt: number, isPlaying: boolean): void {
    // Tick cooldowns
    for (const key of Object.keys(this.cooldowns) as LiveChatEvent[]) {
      const val = this.cooldowns[key];
      if (val !== undefined && val > 0) {
        this.cooldowns[key] = Math.max(0, val - dt);
      }
    }

    // Drain staggered burst queue
    for (let i = this.queue.length - 1; i >= 0; i--) {
      this.queue[i].delay -= dt;
      if (this.queue[i].delay <= 0) {
        const item = this.queue.splice(i, 1)[0];
        this.emitMessage(item.event, item.highlight);
      }
    }

    // Occasional chill ambient banter while playing
    if (isPlaying && this.enabled) {
      this.ambientTimer -= dt;
      if (this.ambientTimer <= 0) {
        this.ambientTimer = 4.2 + Math.random() * 2.6;
        if (this.queue.length === 0) {
          this.pushEvent('ambient', 1, false);
        }
      }
    }
  }

  private emitMessage(event: LiveChatEvent, isHighlight: boolean): void {
    const pool = EVENT_MESSAGES[event];
    if (!pool || pool.length === 0) return;

    let msgIdx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && msgIdx === this.lastMsgIdx[event]) {
      msgIdx = (msgIdx + 1) % pool.length;
    }
    this.lastMsgIdx[event] = msgIdx;

    let vIdx = Math.floor(Math.random() * VIEWER_PROFILES.length);
    if (vIdx === this.lastViewerIdx) {
      vIdx = (vIdx + 1) % VIEWER_PROFILES.length;
    }
    this.lastViewerIdx = vIdx;
    const viewer = VIEWER_PROFILES[vIdx];

    const msg: LiveChatMessage = {
      id: this.nextId++,
      handle: viewer.handle,
      color: viewer.color,
      badge: viewer.badge,
      text: pool[msgIdx],
      isHighlight,
    };

    this.messages.push(msg);
    if (this.messages.length > MAX_VISIBLE_MESSAGES) {
      this.messages.shift();
    }

    this.appendMessageElement(msg);
  }

  private appendMessageElement(msg: LiveChatMessage): void {
    if (!this.feedEl) return;

    const row = document.createElement('div');
    row.className = `live-chat-msg${msg.isHighlight ? ' highlight' : ''}`;

    const authorEl = document.createElement('div');
    authorEl.className = 'live-chat-author';
    authorEl.style.color = msg.color;
    authorEl.textContent = `${msg.badge} ${msg.handle}`;

    const textEl = document.createElement('div');
    textEl.className = 'live-chat-text';
    textEl.textContent = msg.text;

    row.appendChild(authorEl);
    row.appendChild(textEl);
    this.feedEl.appendChild(row);

    while (this.feedEl.children.length > MAX_VISIBLE_MESSAGES) {
      this.feedEl.removeChild(this.feedEl.firstElementChild!);
    }
  }

  private syncVisibility(): void {
    if (!this.containerEl) return;
    const show = this.visible && this.enabled;
    this.containerEl.classList.toggle('hidden', !show);
  }
}
