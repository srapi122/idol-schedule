/**
 * IDOL TAITE RADAR - Application Logic
 * 複数アイドルのライブ被り・タイテ照合＆参戦判定
 */

// ==========================================
// 1. Storage & State Management
// ==========================================
const STORAGE_KEY_GROUPS = 'idol_radar_groups_v1';
const STORAGE_KEY_EVENTS = 'idol_radar_events_v1';
const STORAGE_KEY_SYNC_TOKEN = 'idol_radar_sync_token_v1';

// Initial Demo Groups
const DEFAULT_GROUPS = [
  {
    id: 'grp-kasumi',
    name: 'かすみ草とステラ',
    twitter: 'kasumi_staff',
    rank: 'S', // S: 本命, A: 準推し, B: 気になる
    color: '#ff2a85', // ネオンピンク
    memo: '吉川実早 推し / 青春エモ系'
  },
  {
    id: 'grp-fruits',
    name: 'FRUITS ZIPPER',
    twitter: 'FRUITS_ZIPPER',
    rank: 'A',
    color: '#00e5ff', // シアン
    memo: '櫻井優衣 推し / NEW KAWAII'
  },
  {
    id: 'grp-takaneko',
    name: '高嶺のなでしこ',
    twitter: 'takaneko_official',
    rank: 'A',
    color: '#a855f7', // パープル
    memo: '松本ももな 推し / 可愛くてごめん'
  },
  {
    id: 'grp-appare',
    name: 'Appare!',
    twitter: 'official_appare',
    rank: 'B',
    color: '#ffb703', // アンバー
    memo: '対バンフェスで盛り上がりたい時'
  },
  {
    id: 'grp-devi',
    name: 'Devil ANTHEM.',
    twitter: 'devilanthem',
    rank: 'B',
    color: '#10b981', // エメラルド
    memo: '楽曲派ロックサウンド'
  }
];

// Initial Events (空からスタート)
const DEFAULT_EVENTS = [];

const SAMPLE_EVENTS = [
  {
    id: 'ev-001',
    title: 'IDOL WAVE FES 2026 AUTUMN',
    date: '2026-10-25',
    venue: 'Spotify O-EAST (渋谷)',
    openTime: '11:30',
    startTime: '12:00',
    status: 'going', // going, considering, skip
    url: 'https://tiget.net/events/demo-01',
    notes: 'チケットA番確保済。S+A推し被りの最重要現場！',
    schedules: [
      {
        groupId: 'grp-kasumi',
        liveStart: '14:20',
        liveEnd: '14:45',
        tokutenStart: '15:10',
        tokutenEnd: '16:10'
      },
      {
        groupId: 'grp-fruits',
        liveStart: '15:00',
        liveEnd: '15:25',
        tokutenStart: '15:45',
        tokutenEnd: '16:45'
      }
    ]
  },
  {
    id: 'ev-002',
    title: 'GIRLS LIVE CLASH Vol.18',
    date: '2026-10-31',
    venue: '品川ステラボール',
    openTime: '10:30',
    startTime: '11:00',
    status: 'considering',
    url: 'https://ticketdive.com/event/demo-02',
    notes: 'AとBが出るけど出番が7時間離れてる…待ち時間が長すぎて微妙？',
    schedules: [
      {
        groupId: 'grp-fruits',
        liveStart: '12:10',
        liveEnd: '12:35',
        tokutenStart: '13:00',
        tokutenEnd: '14:00'
      },
      {
        groupId: 'grp-appare',
        liveStart: '19:40',
        liveEnd: '20:05',
        tokutenStart: '20:20',
        tokutenEnd: '21:20'
      }
    ]
  },
  {
    id: 'ev-003',
    title: 'TOKYO IDOL SPARK 2026',
    date: '2026-11-03',
    venue: '新宿BLAZE & 新宿ReNY (サーキット)',
    openTime: '12:00',
    startTime: '12:30',
    status: 'considering',
    url: '',
    notes: 'サーキットフェス。出番が5分差で被り気味なので動線要確認',
    schedules: [
      {
        groupId: 'grp-kasumi',
        liveStart: '15:30',
        liveEnd: '15:55',
        tokutenStart: '16:15',
        tokutenEnd: '17:15'
      },
      {
        groupId: 'grp-takaneko',
        liveStart: '15:45',
        liveEnd: '16:10',
        tokutenStart: '16:30',
        tokutenEnd: '17:30'
      }
    ]
  },
  {
    id: 'ev-004',
    title: 'かすみ草とステラ 単独定期公演「星の約束」',
    date: '2026-11-08',
    venue: '白金高輪SELENE b2',
    openTime: '17:30',
    startTime: '18:15',
    status: 'going',
    url: 'https://tiget.net/events/demo-04',
    notes: 'Sランク本命の単独公演。絶対参戦！',
    schedules: [
      {
        groupId: 'grp-kasumi',
        liveStart: '18:15',
        liveEnd: '19:45',
        tokutenStart: '20:00',
        tokutenEnd: '21:30'
      }
    ]
  },
  {
    id: 'ev-005',
    title: 'HALLOWEEN IDOL FEST 2026',
    date: '2026-10-31',
    venue: '豊洲PIT',
    openTime: '11:00',
    startTime: '11:45',
    status: 'considering',
    url: '',
    notes: '3組被りの大型フェス！',
    schedules: [
      {
        groupId: 'grp-kasumi',
        liveStart: '13:00',
        liveEnd: '13:25',
        tokutenStart: '13:45',
        tokutenEnd: '14:45'
      },
      {
        groupId: 'grp-takaneko',
        liveStart: '14:15',
        liveEnd: '14:40',
        tokutenStart: '15:00',
        tokutenEnd: '16:00'
      },
      {
        groupId: 'grp-appare',
        liveStart: '15:15',
        liveEnd: '15:40',
        tokutenStart: '16:00',
        tokutenEnd: '17:00'
      }
    ]
  }
];

class IdolRadarApp {
  constructor() {
    this.isCloudSynced = false;
    this.hasPromptedToken = false;
    this.lastSyncedVersion = null;
    this.lastSyncedAt = null;
    this.lastSyncedAtIso = null;
    this.cloudSyncPromise = null;
    this.pendingSyncOptions = null;
    this.hasLocalGroups = (localStorage.getItem(STORAGE_KEY_GROUPS) !== null);
    this.groups = this.loadGroups();
    this.events = this.loadEvents();
    this.activeFilter = 'all';
    this.currentSearch = '';
    this.sortOrder = 'asc'; // 'asc' | 'desc'
    
    // Calendar state (defaults dynamically to today)
    const now = new Date();
    this.calYear = now.getFullYear();
    this.calMonth = now.getMonth(); // 0-indexed
    this.calSelectedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Temp storage for raw notice import
    this.pendingParsedEvent = null;

    this.initElements();
    this.cleanInvalidEvents(false, false); // Startup local-only cleanup (never POST before cloud sync)
    this.bindEvents();
    this.initSyncTokenUi();
    this.render();

    // Auto-sync shared cloud state immediately from server
    this.syncFromCloud();
  }

  getSyncToken() {
    try {
      return (localStorage.getItem(STORAGE_KEY_SYNC_TOKEN) || '').trim();
    } catch (e) {
      return '';
    }
  }

  setSyncToken(val) {
    const clean = (val || '').trim();
    try {
      if (clean) {
        localStorage.setItem(STORAGE_KEY_SYNC_TOKEN, clean);
      } else {
        localStorage.removeItem(STORAGE_KEY_SYNC_TOKEN);
      }
    } catch (e) {}
    const inp = document.getElementById('inpSyncToken');
    if (inp) inp.value = clean;
    this.updateSyncTokenStatus(clean ? 'ok' : 'unset', clean ? '保存済み' : '未設定');
  }

  getAuthHeaders(extra = {}) {
    const headers = { ...extra };
    const token = this.getSyncToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['X-Sync-Token'] = token;
    }
    return headers;
  }

  updateSyncTokenStatus(state = 'unset', customLabel = '') {
    const statusEl = document.getElementById('syncTokenStatus');
    const bannerEl = document.getElementById('authAlertBanner');
    if (statusEl) {
      statusEl.className = 'sync-token-status';
      if (state === 'ok') {
        statusEl.classList.add('status-ok');
        statusEl.textContent = customLabel || '設定済み・認証OK';
      } else if (state === 'err') {
        statusEl.classList.add('status-err');
        statusEl.textContent = customLabel || '認証エラー';
      } else {
        statusEl.classList.add('status-unset');
        statusEl.textContent = customLabel || '未設定';
      }
    }
    if (bannerEl) {
      if (state === 'err') {
        bannerEl.classList.remove('hidden');
      } else {
        bannerEl.classList.add('hidden');
      }
    }
  }

  initSyncTokenUi() {
    const inp = document.getElementById('inpSyncToken');
    const btnSave = document.getElementById('btnSaveSyncToken');
    const btnClear = document.getElementById('btnClearSyncToken');
    const btnJump = document.getElementById('btnJumpToTokenSetting');

    const current = this.getSyncToken();
    if (inp) inp.value = current;
    this.updateSyncTokenStatus(current ? 'ok' : 'unset', current ? '保存済み' : '未設定');

    if (btnSave && inp) {
      btnSave.addEventListener('click', () => {
        const val = inp.value.trim();
        this.hasPromptedToken = false;
        this.setSyncToken(val);
        this.showToast(val ? '同期トークンを保存しました。再同期します…' : 'トークンを空にしました', 'pink');
        this.syncFromCloud();
      });
    }

    if (btnClear && inp) {
      btnClear.addEventListener('click', () => {
        this.hasPromptedToken = false;
        this.setSyncToken('');
        this.showToast('同期トークンをクリアしました');
      });
    }

    if (btnJump) {
      btnJump.addEventListener('click', () => {
        this.switchView('viewGroups');
        setTimeout(() => {
          const tokenInput = document.getElementById('inpSyncToken');
          if (tokenInput) {
            tokenInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            tokenInput.focus();
          }
        }, 120);
      });
    }
  }

  // Merge schedules at field/slot level using groupId (+ occurrence index)
  mergeEventSchedules(localSchedules = [], cloudSchedules = []) {
    const hasVal = (v) => typeof v === 'string' && v.trim() !== '';
    const timeFields = ['liveStart', 'liveEnd', 'tokutenStart', 'tokutenEnd'];

    const localArr = Array.isArray(localSchedules) ? localSchedules : [];
    const cloudArr = Array.isArray(cloudSchedules) ? cloudSchedules : [];

    // Index local slots by `${groupId}__${occurrence}` so duplicate group slots stay distinguishable
    const localOccCount = new Map();
    const localMap = new Map();
    const localOrderedKeys = [];

    localArr.forEach(slot => {
      if (!slot || !slot.groupId) return;
      const occ = localOccCount.get(slot.groupId) || 0;
      localOccCount.set(slot.groupId, occ + 1);
      const key = `${slot.groupId}__${occ}`;
      localMap.set(key, slot);
      localOrderedKeys.push(key);
    });

    const matchedLocalKeys = new Set();
    const cloudOccCount = new Map();

    const merged = cloudArr.map(cloudSlot => {
      if (!cloudSlot || !cloudSlot.groupId) return cloudSlot;
      const occ = cloudOccCount.get(cloudSlot.groupId) || 0;
      cloudOccCount.set(cloudSlot.groupId, occ + 1);
      const key = `${cloudSlot.groupId}__${occ}`;

      const localSlot = localMap.get(key);
      if (!localSlot) {
        return { ...cloudSlot };
      }

      matchedLocalKeys.add(key);
      const combined = { ...cloudSlot, ...localSlot };
      timeFields.forEach(f => {
        combined[f] = hasVal(localSlot[f]) ? localSlot[f] : (hasVal(cloudSlot[f]) ? cloudSlot[f] : '');
      });
      const mergedStage = hasVal(localSlot.stage) ? localSlot.stage.trim() : (hasVal(cloudSlot.stage) ? cloudSlot.stage.trim() : '');
      if (mergedStage) {
        combined.stage = mergedStage;
      } else {
        delete combined.stage;
      }
      return combined;
    });

    // Preserve any slots that exist only on the local device
    localOrderedKeys.forEach(key => {
      if (!matchedLocalKeys.has(key)) {
        merged.push({ ...localMap.get(key) });
      }
    });

    return this.sortEventSchedules(merged);
  }

  applyCloudStateData(data) {
    if (!data || (!Array.isArray(data.groups) && !Array.isArray(data.events))) return false;
    let needsRender = false;
    const demoGroupIds = new Set(DEFAULT_GROUPS.map(g => g.id));

    // 1. Groups merge: Never mix DEFAULT_GROUPS when real cloud groups exist
    if (Array.isArray(data.groups) && data.groups.length > 0) {
      const cloudIds = new Set(data.groups.map(g => g.id));
      const beforeLen = this.groups.length;
      // Purge any demo groups that were accidentally seeded locally when not present in cloud
      this.groups = this.groups.filter(g => !demoGroupIds.has(g.id) || cloudIds.has(g.id));
      if (this.groups.length !== beforeLen) {
        needsRender = true;
      }

      const existingIds = new Set(this.groups.map(g => g.id));
      const existingNames = new Set(this.groups.map(g => (g.name || '').toLowerCase().trim()));
      let addedFromCloud = 0;

      data.groups.forEach(cloudGrp => {
        if (!cloudGrp || !cloudGrp.name) return;
        const cleanName = cloudGrp.name.toLowerCase().trim();
        if (!existingIds.has(cloudGrp.id) && !existingNames.has(cleanName)) {
          this.groups.push(cloudGrp);
          existingIds.add(cloudGrp.id);
          existingNames.add(cleanName);
          addedFromCloud++;
        }
      });

      if (addedFromCloud > 0 || needsRender) {
        localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(this.groups));
        needsRender = true;
      }
    } else if ((!data.groups || data.groups.length === 0) && (!data.events || data.events.length === 0) && !this.hasLocalGroups && this.groups.length === 0) {
      // Truly brand-new setup with completely empty cloud & no localStorage: show sample demo groups locally
      this.groups = DEFAULT_GROUPS.map(g => ({ ...g }));
      needsRender = true;
    }

    // 2. Events direct synchronization with cloud (field/slot-level schedule merge)
    if (Array.isArray(data.events)) {
      const localEventMap = new Map();
      this.events.forEach(e => {
        if (e.id) localEventMap.set(e.id, e);
        if (e.url) localEventMap.set(`${e.url}__${this.normalizeDateStr(e.date)}`, e);
      });

      const mergedEvents = data.events.map(cloudEv => {
        const cloudUrlDateKey = cloudEv.url ? `${cloudEv.url}__${this.normalizeDateStr(cloudEv.date)}` : null;
        const localMatch = localEventMap.get(cloudEv.id) || (cloudUrlDateKey ? localEventMap.get(cloudUrlDateKey) : null);
        if (localMatch) {
          const localConfirmed = localMatch.taiteUnannouncedConfirmedAt || localMatch.taiteCheckedAt || '';
          const cloudConfirmed = cloudEv.taiteUnannouncedConfirmedAt || cloudEv.taiteCheckedAt || '';
          const localIso = localConfirmed ? this.normalizeDateStr(localConfirmed) : '';
          const cloudIso = cloudConfirmed ? this.normalizeDateStr(cloudConfirmed) : '';
          let mergedConfirmed = '';
          if (localIso && localIso !== '9999-99-99' && cloudIso && cloudIso !== '9999-99-99') {
            mergedConfirmed = cloudIso >= localIso ? cloudIso : localIso;
          } else if (cloudIso && cloudIso !== '9999-99-99') {
            mergedConfirmed = cloudIso;
          } else if (localIso && localIso !== '9999-99-99') {
            mergedConfirmed = localIso;
          }
          const cloudDeadline = (cloudEv.ticketDeadline || '').trim();
          const localDeadline = (localMatch.ticketDeadline || '').trim();
          return {
            ...cloudEv,
            // Preserve user's manual status change (e.g. going)
            status: (localMatch.status && localMatch.status !== 'considering') ? localMatch.status : cloudEv.status,
            // Preserve user's manual custom notes (exclude auto-generated tags)
            notes: (localMatch.notes && !localMatch.notes.includes('連携')) ? localMatch.notes : cloudEv.notes,
            ticketDeadline: cloudDeadline || localDeadline || '',
            taiteUnannouncedConfirmedAt: mergedConfirmed,
            // Slot & field-level merge: fill empty local fields from cloud, keep non-empty local values & slots
            schedules: this.mergeEventSchedules(localMatch.schedules || [], cloudEv.schedules || [])
          };
        }
        return cloudEv;
      });

      // Also preserve purely user-created custom events (not external ticket scans)
      this.events.forEach(localEv => {
        if (localEv.isCustom || (!localEv.url && !localEv.site)) {
          if (!mergedEvents.some(e => e.id === localEv.id)) {
            mergedEvents.push(localEv);
          }
        }
      });

      this.events = mergedEvents;
      localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
      needsRender = true;
    }

    return needsRender;
  }

  recordCloudVersion(data) {
    if (!data || typeof data !== 'object') return;
    if (data.version !== undefined && data.version !== null) {
      const v = Number(data.version);
      if (!Number.isNaN(v)) this.lastSyncedVersion = v;
    }
    if (data.syncedAt) this.lastSyncedAt = data.syncedAt;
    if (data.syncedAtIso) this.lastSyncedAtIso = data.syncedAtIso;
  }

  async syncFromCloud() {
    if (this.cloudSyncPromise) {
      return this.cloudSyncPromise;
    }

    this.cloudSyncPromise = (async () => {
      try {
        const res = await fetch('/api/state', {
          cache: 'no-store',
          headers: this.getAuthHeaders()
        });

        if (res.status === 401) {
          this.isCloudSynced = false;
          this.updateSyncTokenStatus('err', '認証が必要です');
          this.showToast('クラウド同期にはトークン設定が必要です（推し設定タブで設定）', 'normal');
          return false;
        }

        if (!res.ok) return false;

        const result = await res.json();
        const data = result.data || result;
        this.recordCloudVersion(data);
        this.isCloudSynced = true;
        const hasToken = Boolean(this.getSyncToken());
        this.updateSyncTokenStatus(hasToken ? 'ok' : 'unset', hasToken ? '設定済み・認証OK' : '未設定');

        const pending = this.pendingSyncOptions;
        this.pendingSyncOptions = null;

        let needsRender = false;
        if (pending && pending.allowDestructiveReplace) {
          // Explicit destructive action queued before initial cloud load: keep user's intended state
          needsRender = true;
        } else {
          needsRender = this.applyCloudStateData(data);
          if (pending) {
            if (pending.deletedEventIds && pending.deletedEventIds.size > 0) {
              this.events = this.events.filter(e => !pending.deletedEventIds.has(e.id));
              localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
              needsRender = true;
            }
            if (pending.deletedGroupIds && pending.deletedGroupIds.size > 0) {
              this.groups = this.groups.filter(g => !pending.deletedGroupIds.has(g.id));
              localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(this.groups));
              needsRender = true;
            }
          }
        }

        // Automatically clean non-relevant events or expired events after sync
        const cleaned = this.cleanInvalidEvents(false, !pending);
        if (cleaned) {
          needsRender = true;
        }

        if (needsRender && typeof this.render === 'function') {
          this.render();
        }

        if (pending) {
          await this.syncStateWithAntigravity(pending.action || 'データ同期', {
            deletedEventIds: pending.deletedEventIds ? [...pending.deletedEventIds] : [],
            deletedGroupIds: pending.deletedGroupIds ? [...pending.deletedGroupIds] : [],
            clearTicketDeadlineEventIds: pending.clearTicketDeadlineEventIds ? [...pending.clearTicketDeadlineEventIds] : [],
            clearTaiteConfirmedEventIds: pending.clearTaiteConfirmedEventIds ? [...pending.clearTaiteConfirmedEventIds] : [],
            allowDestructiveReplace: Boolean(pending.allowDestructiveReplace)
          });
        }
        return true;
      } catch (e) {
        return false;
      } finally {
        this.cloudSyncPromise = null;
      }
    })();

    return this.cloudSyncPromise;
  }

  deleteEvent(eventId) {
    const target = this.events.find(e => e.id === eventId);
    if (!target) return;

    // Remove from active events immediately
    this.events = this.events.filter(e => e.id !== eventId);
    localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
    this.render();
    this.showToast(`「${target.title}」を削除しました`);

    // Immediately push new state to cloud with explicit deletedEventIds
    this.syncStateWithAntigravity(`イベント削除: ${target.title}`, { deletedEventIds: [eventId] });
  }

  loadGroups() {
    try {
      const data = localStorage.getItem(STORAGE_KEY_GROUPS);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  saveGroups(action = '推しグループ更新', options = {}) {
    localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(this.groups));
    return this.syncStateWithAntigravity(action, options);
  }

  loadEvents() {
    try {
      const data = localStorage.getItem(STORAGE_KEY_EVENTS);
      return data ? JSON.parse(data) : DEFAULT_EVENTS;
    } catch (e) {
      return DEFAULT_EVENTS;
    }
  }

  saveEvents(action = 'イベント更新', options = {}) {
    localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
    return this.syncStateWithAntigravity(action, options);
  }

  async syncStateWithAntigravity(action = 'データ同期', optionsOrRetry = {}) {
    const opts = (typeof optionsOrRetry === 'boolean')
      ? { isRetry: optionsOrRetry, conflictRetries: 0 }
      : (optionsOrRetry || {});
    const isRetry = Boolean(opts.isRetry);
    const conflictRetries = Number(opts.conflictRetries) || 0;
    const deletedEventIds = Array.isArray(opts.deletedEventIds) ? opts.deletedEventIds.filter(Boolean) : [];
    const deletedGroupIds = Array.isArray(opts.deletedGroupIds) ? opts.deletedGroupIds.filter(Boolean) : [];
    const clearTicketDeadlineEventIds = Array.isArray(opts.clearTicketDeadlineEventIds) ? opts.clearTicketDeadlineEventIds.filter(Boolean) : [];
    const clearTaiteConfirmedEventIds = Array.isArray(opts.clearTaiteConfirmedEventIds) ? opts.clearTaiteConfirmedEventIds.filter(Boolean) : [];
    const allowDestructiveReplace = Boolean(opts.allowDestructiveReplace);

    // Centralized hard guard: NEVER POST before initial cloud load completes!
    if (!this.isCloudSynced) {
      if (!this.pendingSyncOptions) {
        this.pendingSyncOptions = {
          action,
          deletedEventIds: new Set(),
          deletedGroupIds: new Set(),
          clearTicketDeadlineEventIds: new Set(),
          clearTaiteConfirmedEventIds: new Set(),
          allowDestructiveReplace: false
        };
      }
      this.pendingSyncOptions.action = action;
      deletedEventIds.forEach(id => this.pendingSyncOptions.deletedEventIds.add(id));
      deletedGroupIds.forEach(id => this.pendingSyncOptions.deletedGroupIds.add(id));
      clearTicketDeadlineEventIds.forEach(id => this.pendingSyncOptions.clearTicketDeadlineEventIds.add(id));
      clearTaiteConfirmedEventIds.forEach(id => this.pendingSyncOptions.clearTaiteConfirmedEventIds.add(id));
      if (allowDestructiveReplace) this.pendingSyncOptions.allowDestructiveReplace = true;
      if (!this.cloudSyncPromise) {
        this.syncFromCloud();
      }
      return false;
    }

    try {
      const payload = {
        groups: this.groups,
        events: this.events,
        lastAction: action
      };
      if (this.lastSyncedVersion !== undefined && this.lastSyncedVersion !== null) {
        payload.baseVersion = this.lastSyncedVersion;
      }
      if (this.lastSyncedAt) {
        payload.baseSyncedAt = this.lastSyncedAt;
      }
      if (this.lastSyncedAtIso) {
        payload.baseSyncedAtIso = this.lastSyncedAtIso;
      }
      if (deletedEventIds.length > 0) {
        payload.deletedEventIds = deletedEventIds;
      }
      if (deletedGroupIds.length > 0) {
        payload.deletedGroupIds = deletedGroupIds;
      }
      if (clearTicketDeadlineEventIds.length > 0) {
        payload.clearTicketDeadlineEventIds = clearTicketDeadlineEventIds;
      }
      if (clearTaiteConfirmedEventIds.length > 0) {
        payload.clearTaiteConfirmedEventIds = clearTaiteConfirmedEventIds;
      }
      if (allowDestructiveReplace) {
        payload.allowDestructiveReplace = true;
      }

      const res = await fetch('/api/sync-state', {
        method: 'POST',
        cache: 'no-store',
        headers: this.getAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });

      if (res.status === 401) {
        this.updateSyncTokenStatus('err', '認証エラー');
        if (!isRetry && !this.getSyncToken() && !this.hasPromptedToken) {
          this.hasPromptedToken = true;
          const entered = window.prompt('クラウド保存用の同期トークン（SYNC_TOKEN）を入力してください：');
          if (entered && entered.trim()) {
            this.setSyncToken(entered.trim());
            return this.syncStateWithAntigravity(action, { ...opts, isRetry: true });
          }
        }
        this.showToast('同期トークン未設定/不一致のためクラウド保存できませんでした', 'normal');
        return false;
      }

      if (res.status === 409) {
        let latestData = null;
        try {
          const conflictRes = await res.json();
          if (conflictRes && conflictRes.data) {
            latestData = conflictRes.data;
          }
        } catch (e) {}

        if (!latestData) {
          try {
            const getRes = await fetch('/api/state', {
              cache: 'no-store',
              headers: this.getAuthHeaders()
            });
            if (getRes.ok) {
              const getJson = await getRes.json();
              latestData = getJson.data || getJson;
            }
          } catch (e) {}
        }

        if (latestData) {
          this.recordCloudVersion(latestData);
          if (!allowDestructiveReplace) {
            this.applyCloudStateData(latestData);
            if (deletedEventIds.length > 0) {
              const delEvSet = new Set(deletedEventIds);
              this.events = this.events.filter(e => !delEvSet.has(e.id));
              localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
            }
            if (deletedGroupIds.length > 0) {
              const delGrpSet = new Set(deletedGroupIds);
              this.groups = this.groups.filter(g => !delGrpSet.has(g.id));
              localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(this.groups));
            }
            if (typeof this.render === 'function') {
              this.render();
            }
          }

          if (conflictRetries < 2) {
            return this.syncStateWithAntigravity(action, {
              ...opts,
              conflictRetries: conflictRetries + 1
            });
          }
        }

        this.showToast('他端末と同時更新が競合しました。最新データを読み込み直しました。', 'normal');
        return false;
      }

      if (res.ok) {
        try {
          const okRes = await res.json();
          this.recordCloudVersion(okRes);
          if (okRes && okRes.data) {
            this.recordCloudVersion(okRes.data);
            if (!allowDestructiveReplace) {
              const changed = this.applyCloudStateData(okRes.data);
              if (changed && typeof this.render === 'function') {
                this.render();
              }
            }
          }
        } catch (e) {}
        const hasToken = Boolean(this.getSyncToken());
        this.updateSyncTokenStatus(hasToken ? 'ok' : 'unset', hasToken ? '設定済み・認証OK' : '未設定');
        return true;
      }
    } catch (e) {}
    return false;
  }

  // ==========================================
  // 2. Initialization & Navigation
  // ==========================================
  initElements() {
    // Navigation
    this.navItems = document.querySelectorAll('.bottom-nav .nav-item');
    this.views = document.querySelectorAll('.view-section');

    // Filter Chips
    this.filterChips = document.querySelectorAll('.quick-chip-scroll .chip');
    this.searchInput = document.getElementById('eventSearchInput');
    this.btnSortToggle = document.getElementById('btnSortToggle');
    this.sortLabel = document.getElementById('sortLabel');

    // List & Radar Card
    this.eventsListContainer = document.getElementById('eventsListContainer');
    this.radarSummaryTitle = document.getElementById('radarSummaryTitle');
    this.radarSummaryDesc = document.getElementById('radarSummaryDesc');

    // Calendar
    this.calTitle = document.getElementById('calCurrentMonthTitle');
    this.btnCalPrev = document.getElementById('btnCalPrev');
    this.btnCalNext = document.getElementById('btnCalNext');
    this.calDaysGrid = document.getElementById('calDaysGrid');
    this.calSelectedDayTitle = document.getElementById('calSelectedDayTitle');
    this.calSelectedDayCount = document.getElementById('calSelectedDayCount');
    this.calSelectedDayEvents = document.getElementById('calSelectedDayEvents');

    // Verdict View
    this.taiteEventSelect = document.getElementById('taiteEventSelect');
    this.taiteVerdictBoard = document.getElementById('taiteVerdictBoard');

    // Groups View
    this.groupsListContainer = document.getElementById('groupsListContainer');
    this.btnOpenAddGroupModal = document.getElementById('btnOpenAddGroupModal');

    // Import View
    this.importRawText = document.getElementById('importRawText');
    this.btnFillSampleImport = document.getElementById('btnFillSampleImport');
    this.btnAnalyzeRawText = document.getElementById('btnAnalyzeRawText');
    this.parseResultPreview = document.getElementById('parseResultPreview');
    this.parsePreviewContent = document.getElementById('parsePreviewContent');
    this.importTargetEventSelect = document.getElementById('importTargetEventSelect');
    this.btnEditBeforeSave = document.getElementById('btnEditBeforeSave');
    this.btnConfirmImportSave = document.getElementById('btnConfirmImportSave');

    // Modals
    this.modalEventDetail = document.getElementById('modalEventDetail');
    this.modalGroupForm = document.getElementById('modalGroupForm');
    this.modalEventForm = document.getElementById('modalEventForm');
    this.toastContainer = document.getElementById('toastContainer');
  }

  bindEvents() {
    // Tab switching
    this.navItems.forEach(item => {
      item.addEventListener('click', () => {
        const target = item.getAttribute('data-target');
        this.switchView(target);
      });
    });

    // Top action
    document.getElementById('btnQuickAdd').addEventListener('click', () => {
      this.switchView('viewImport');
    });

    // Filters
    this.filterChips.forEach(chip => {
      chip.addEventListener('click', () => {
        this.filterChips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this.activeFilter = chip.getAttribute('data-filter');
        this.renderEventsList();
      });
    });

    // Search
    this.searchInput.addEventListener('input', (e) => {
      this.currentSearch = e.target.value.toLowerCase().trim();
      this.renderEventsList();
    });

    // Sort Toggle
    this.btnSortToggle.addEventListener('click', () => {
      this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
      this.sortLabel.textContent = this.sortOrder === 'asc' ? '日付順' : '降順';
      this.renderEventsList();
    });

    // Calendar navigation
    this.btnCalPrev.addEventListener('click', () => {
      this.calMonth--;
      if (this.calMonth < 0) {
        this.calMonth = 11;
        this.calYear--;
      }
      this.renderCalendar();
    });

    this.btnCalNext.addEventListener('click', () => {
      this.calMonth++;
      if (this.calMonth > 11) {
        this.calMonth = 0;
        this.calYear++;
      }
      this.renderCalendar();
    });

    // Taite Event Select
    this.taiteEventSelect.addEventListener('change', (e) => {
      this.renderTaiteVerdict(e.target.value);
    });

    // Group Form Modal Open
    this.btnOpenAddGroupModal.addEventListener('click', () => {
      this.openGroupModal();
    });

    // Group Form Close
    document.getElementById('btnCloseGroupModal').addEventListener('click', () => this.closeModal('modalGroupForm'));
    document.getElementById('btnCancelGroup').addEventListener('click', () => this.closeModal('modalGroupForm'));

    // Group Color Presets
    document.querySelectorAll('.preset-color').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const color = e.target.getAttribute('data-color');
        document.getElementById('groupColor').value = color;
        document.getElementById('colorHexLabel').textContent = color;
      });
    });

    document.getElementById('groupColor').addEventListener('input', (e) => {
      document.getElementById('colorHexLabel').textContent = e.target.value;
    });

    // Save Group
    document.getElementById('formGroup').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveGroupFromForm();
    });

    // Event Modal Close
    document.getElementById('btnCloseEventModal').addEventListener('click', () => this.closeModal('modalEventDetail'));
    document.getElementById('btnCloseEventFormModal').addEventListener('click', () => this.closeModal('modalEventForm'));
    document.getElementById('btnCancelEventForm').addEventListener('click', () => this.closeModal('modalEventForm'));

    // Save Event Form
    document.getElementById('formEvent').addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveEventFromForm();
    });

    const btnApplyPaste = document.getElementById('btnApplyPasteToEventForm');
    if (btnApplyPaste) {
      btnApplyPaste.addEventListener('click', () => {
        this.applyPasteTextToEventForm();
      });
    }

    const btnSetTaiteToday = document.getElementById('btnSetTaiteConfirmedToday');
    if (btnSetTaiteToday) {
      btnSetTaiteToday.addEventListener('click', () => {
        const el = document.getElementById('evTaiteConfirmedAt');
        if (el) el.value = this.getTodayStr();
      });
    }

    const btnClearTaite = document.getElementById('btnClearTaiteConfirmed');
    if (btnClearTaite) {
      btnClearTaite.addEventListener('click', () => {
        const el = document.getElementById('evTaiteConfirmedAt');
        if (el) el.value = '';
      });
    }

    // Import Actions
    this.btnFillSampleImport.addEventListener('click', () => {
      this.importRawText.value = `【ライブ出演情報】
2026/11/15(日) 『SHIBUYA SUPER LIVE 2026』
■会場：渋谷duo MUSIC EXCHANGE
■時間：OPEN 11:00 / START 11:30
■出演：かすみ草とステラ / 高嶺のなでしこ / Devil ANTHEM. / 他
■タイムテーブル：
13:40-14:05 かすみ草とステラ（終演後物販 15:00-16:00）
14:15-14:40 高嶺のなでしこ（終演後物販 15:30-16:30）
15:00-15:25 Devil ANTHEM.（終演後物販 16:00-17:00）
■チケット：前方¥5,000 / 一般¥3,000 (D代別)
https://tiget.net/events/sample-nov15`;
    });

    this.btnAnalyzeRawText.addEventListener('click', () => {
      this.handleParseNotice();
    });

    this.btnConfirmImportSave.addEventListener('click', () => {
      if (!this.pendingParsedEvent) return;

      const targetId = this.importTargetEventSelect ? this.importTargetEventSelect.value : '';
      if (targetId) {
        const targetIdx = this.events.findIndex(e => e.id === targetId);
        if (targetIdx < 0) {
          this.showToast('反映先のイベントが見つかりません');
          return;
        }
        const targetEv = this.events[targetIdx];
        const previewCheck = this.mergeParsedIntoEventObject(targetEv, this.pendingParsedEvent, false);
        let overwrite = false;
        if (previewCheck.conflicts.length > 0) {
          overwrite = confirm(
            `既に入力済みの項目（${previewCheck.conflicts.join('、')}）があります。\n既存の値を解析結果で上書きしますか？\n\n[OK] 既存の値も上書き\n[キャンセル] 空欄の枠だけ埋める（入力済みは保持）`
          );
        }
        const finalMerged = this.mergeParsedIntoEventObject(targetEv, this.pendingParsedEvent, overwrite);
        this.events[targetIdx] = finalMerged.updatedEvent;
        this.saveEvents(`貼り付け解析よりタイテ反映: ${targetEv.title}`);
        this.showToast(`「${targetEv.title}」にタイテを反映しました！`, 'success');
      } else {
        const dates = (Array.isArray(this.pendingParsedEvent.dates) && this.pendingParsedEvent.dates.length > 0)
          ? this.pendingParsedEvent.dates
          : [this.pendingParsedEvent.date];
        const hasDayLabel = /day\s*\d|日目/i.test(this.pendingParsedEvent.title || '');
        const baseId = this.pendingParsedEvent.id || ('ev-' + Date.now());

        dates.forEach((isoDate, idx) => {
          const evCopy = {
            ...this.pendingParsedEvent,
            id: idx === 0 ? baseId : `${baseId}-${isoDate}`,
            title: (dates.length > 1 && !hasDayLabel) ? `${this.pendingParsedEvent.title} (Day${idx + 1})` : this.pendingParsedEvent.title,
            date: isoDate,
            schedules: (this.pendingParsedEvent.schedules || []).map(s => ({ ...s }))
          };
          delete evCopy.endDate;
          delete evCopy.dates;
          delete evCopy.standaloneTimes;
          this.events.unshift(evCopy);
        });

        this.events.sort((a, b) => this.compareEventsByDateAndStartTime(a, b, 'asc'));
        this.saveEvents(`告知文より新規イベント登録: ${this.pendingParsedEvent.title}`);
        this.showToast(
          dates.length > 1 ? `告知から複数日イベント（${dates.length}日分）を登録しました！` : '告知からイベントを一括登録しました！',
          'success'
        );
      }

      this.pendingParsedEvent = null;
      this.parseResultPreview.classList.add('hidden');
      this.importRawText.value = '';
      this.render();
      this.switchView('viewEvents');
    });

    this.btnEditBeforeSave.addEventListener('click', () => {
      if (this.pendingParsedEvent) {
        this.openEventFormModal(this.pendingParsedEvent);
      }
    });

    // Backup & Restore Handlers
    const btnExportData = document.getElementById('btnExportData');
    if (btnExportData) {
      btnExportData.addEventListener('click', () => {
        const backupData = {
          version: '1.0',
          exportedAt: new Date().toISOString(),
          groups: this.groups,
          events: this.events
        };
        const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        a.href = url;
        a.download = `idol_radar_backup_${dateStr}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.showToast('バックアップJSONをダウンロードしました！', 'pink');
      });
    }

    const importFileInput = document.getElementById('importFileInput');
    if (importFileInput) {
      importFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const data = JSON.parse(event.target.result);
            if (data.groups && Array.isArray(data.groups)) {
              this.groups = data.groups;
              localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(this.groups));
            }
            if (data.events && Array.isArray(data.events)) {
              this.events = data.events;
              localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
            }
            this.syncStateWithAntigravity('バックアップからデータ復元', { allowDestructiveReplace: true });
            this.render();
            this.showToast('バックアップから推しデータを復元しました！', 'success');
          } catch (err) {
            alert('ファイルの読み込みに失敗しました。有効なJSONファイルを選択してください。');
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      });
    }

    // Delete All Events (不要なデモイベントを全消去)
    const btnDeleteAllEvents = document.getElementById('btnDeleteAllEvents');
    if (btnDeleteAllEvents) {
      btnDeleteAllEvents.addEventListener('click', () => {
        if (confirm('登録されているすべてのイベントを削除しますか？（推しグループ設定は残ります）')) {
          this.events = [];
          this.saveEvents('全イベント削除', { allowDestructiveReplace: true });
          this.render();
          this.showToast('すべてのイベントを削除しました', 'pink');
        }
      });
    }

    // Clear All Data (完全まっさらから始める)
    const btnClearAllData = document.getElementById('btnClearAllData');
    if (btnClearAllData) {
      btnClearAllData.addEventListener('click', () => {
        if (confirm('イベントも推しグループも全削除して、完全なまっさら（空）の状態にしますか？')) {
          this.events = [];
          this.groups = [];
          localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
          localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(this.groups));
          this.syncStateWithAntigravity('全データクリア', { allowDestructiveReplace: true });
          this.render();
          this.showToast('全データをクリアしました。ご自身の推しを登録してください！', 'pink');
        }
      });
    }

    const btnResetDefaultData = document.getElementById('btnResetDefaultData');
    if (btnResetDefaultData) {
      btnResetDefaultData.addEventListener('click', () => {
        if (confirm('サンプルのデモデータ（かすてら等）を読み込みますか？')) {
          this.groups = [...DEFAULT_GROUPS];
          this.events = [...SAMPLE_EVENTS];
          localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(this.groups));
          localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
          this.syncStateWithAntigravity('デモデータ読み込み', { allowDestructiveReplace: true });
          this.render();
          this.showToast('サンプルデモデータを読み込みました');
        }
      });
    }

    // Auto Crawl: Twitter(X) -> Ticket Site Pipeline
    const btnTriggerAutoCrawl = document.getElementById('btnTriggerAutoCrawl');
    const crawlLogBox = document.getElementById('crawlLogBox');
    const crawlLogContent = document.getElementById('crawlLogContent');

    if (btnTriggerAutoCrawl) {
      btnTriggerAutoCrawl.addEventListener('click', async () => {
        crawlLogBox.classList.remove('hidden');
        crawlLogContent.innerHTML = '<div class="crawl-log-item">⏳ サーバー巡回エンジンを起動中...</div>';
        btnTriggerAutoCrawl.disabled = true;
        btnTriggerAutoCrawl.innerHTML = `
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" class="spin">
            <line x1="12" y1="2" x2="12" y2="6"></line>
            <line x1="12" y1="18" x2="12" y2="22"></line>
            <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
            <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
            <line x1="2" y1="12" x2="6" y2="12"></line>
            <line x1="18" y1="12" x2="22" y2="12"></line>
            <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
            <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
          </svg>
          4大チケットサイトを横断巡回中...
        `;

        try {
          const res = await fetch('/api/crawl', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ groups: this.groups })
          });

          const rawText = await res.text();
          let data;
          try {
            data = JSON.parse(rawText);
          } catch (pe) {
            throw new Error(res.status === 504 || res.status === 502 
              ? 'サーバー通信タイムアウト（処理件数が多いため、もう一度お試しください）' 
              : 'サーバー一時応答エラー（スリープ復帰待機中）');
          }

          if (data.success) {
            crawlLogContent.innerHTML = '';
            (data.logs || []).forEach(log => {
              const div = document.createElement('div');
              div.className = 'crawl-log-item';
              div.textContent = log;
              crawlLogContent.appendChild(div);
            });

            let addedCount = 0;
            let mergedGroupCount = 0;
            (data.events || []).forEach(discovered => {
              const prevEventsLen = this.events.length;
              const dDate = this.normalizeDateStr(discovered.date);
              const exists = this.events.find(e =>
                (e.url && discovered.url && e.url === discovered.url && this.normalizeDateStr(e.date) === dDate) ||
                (e.title === discovered.title && this.normalizeDateStr(e.date) === dDate)
              );
              const prevSchedLen = exists ? (exists.schedules || []).length : 0;

              this.addTicketEventToSchedule(discovered, false);

              if (this.events.length > prevEventsLen) {
                addedCount++;
              } else if (exists && (exists.schedules || []).length > prevSchedLen) {
                mergedGroupCount++;
              }
            });

            this.cleanInvalidEvents();

            if (addedCount > 0 || mergedGroupCount > 0) {
              this.saveEvents('自動巡回より実在チケット追加・複数推し統合');
              this.render();
              this.showToast(`チケットサイトから実在ライブを検知！ (新規: ${addedCount}件, 複数推し出演統合: ${mergedGroupCount}件)`, 'success');
            } else {
              this.showToast(data.events && data.events.length > 0 ? '検知されたライブは全て登録済みです' : '直近のチケット販売イベントはありませんでした', 'pink');
            }
          } else {
            crawlLogContent.innerHTML += `<div style="color:var(--accent-red);">エラー: ${data.error || '不明なエラー'}</div>`;
          }
        } catch (e) {
          crawlLogContent.innerHTML += `<div style="color:var(--accent-red);">巡回通信エラー: ${e.message}</div>`;
        } finally {
          btnTriggerAutoCrawl.disabled = false;
          btnTriggerAutoCrawl.innerHTML = `
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/>
            </svg>
            今すぐチケットサイトを自動巡回・取得する
          `;
        }
      });
    }

    // Direct Ticket URL Scrape Button
    const btnScrapeTicketUrl = document.getElementById('btnScrapeTicketUrl');
    const inpDirectTicketUrl = document.getElementById('inpDirectTicketUrl');
    if (btnScrapeTicketUrl && inpDirectTicketUrl) {
      btnScrapeTicketUrl.addEventListener('click', async () => {
        const url = inpDirectTicketUrl.value.trim();
        if (!url) {
          this.showToast('チケットサイトのURLを入力してください');
          return;
        }

        btnScrapeTicketUrl.disabled = true;
        btnScrapeTicketUrl.textContent = '取得中...';

        try {
          const res = await fetch('/api/scrape-ticket', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
          });
          const result = await res.json();
          if (result.success && result.data) {
            const d = result.data;
            const matchedSchedules = [];
            const performers = d.performers || [];
            this.groups.forEach(g => {
              const hit = performers.some(p => p.toLowerCase().includes(g.name.toLowerCase()) || g.name.toLowerCase().includes(p.toLowerCase())) ||
                          (d.title || '').toLowerCase().includes(g.name.toLowerCase());
              if (hit) {
                matchedSchedules.push({
                  groupId: g.id,
                  liveStart: '',
                  liveEnd: '',
                  tokutenStart: '',
                  tokutenEnd: ''
                });
              }
            });

            const scrapedDates = Array.isArray(d.dates) && d.dates.length > 1 ? d.dates : [d.date || this.getTodayStr()];
            this.openEventFormModal({
              id: 'ev-' + Date.now(),
              title: d.title || 'チケットサイト連携イベント',
              date: scrapedDates[0] || d.date || this.getTodayStr(),
              endDate: scrapedDates.length > 1 ? scrapedDates[scrapedDates.length - 1] : '',
              dates: scrapedDates,
              venue: d.venue || '都内ライブハウス',
              openTime: d.openTime || '',
              startTime: d.startTime || '',
              url: d.url || url,
              status: 'considering',
              notes: performers.length > 0 ? `出演: ${performers.join(', ')}` : 'チケットサイトから直接自動取得',
              schedules: matchedSchedules
            });
            this.showToast('チケットサイトからイベント情報を取得しました！', 'success');
          } else {
            alert('チケット情報の取得に失敗しました。');
          }
        } catch (e) {
          alert('サーバー通信エラー: ' + e.message);
        } finally {
          btnScrapeTicketUrl.disabled = false;
          btnScrapeTicketUrl.textContent = '取得';
        }
      });
    }

    // Initialize Ticket Search Engine
    this.initTicketSearch();
  }

  // ==========================================
  // Real Ticket Site Search Engine (TIGET等)
  // ==========================================
  initTicketSearch() {
    const quickPills = document.getElementById('quickGroupSearchPills');
    const inpKeyword = document.getElementById('inpTicketSearchKeyword');
    const btnSearch = document.getElementById('btnSearchTicketSite');
    const resultsContainer = document.getElementById('ticketSearchResultsContainer');
    const resultsList = document.getElementById('ticketSearchResultsList');
    const countSpan = document.getElementById('ticketSearchCount');
    const btnAddAll = document.getElementById('btnAddAllSearchedTickets');

    if (!btnSearch || !inpKeyword) return;

    // Render quick pills from registered groups
    const renderPills = () => {
      if (!quickPills) return;
      quickPills.innerHTML = '';
      if (!this.groups || this.groups.length === 0) {
        quickPills.innerHTML = '<span style="font-size:11px; color:var(--text-dim);">推しグループが未登録です（推し設定タブで登録可能）</span>';
        return;
      }
      this.groups.forEach(g => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'btn-pill-compact';
        pill.style.border = `1px solid ${g.color}`;
        pill.style.color = '#fff';
        pill.style.background = 'rgba(255,255,255,0.06)';
        pill.style.cursor = 'pointer';
        pill.innerHTML = `<span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${g.color}; margin-right:4px;"></span>${g.name}`;
        pill.addEventListener('click', () => {
          inpKeyword.value = g.name;
          doSearch(g.name);
        });
        quickPills.appendChild(pill);
      });
    };

    let currentFoundEvents = [];

    const doSearch = async (query) => {
      if (!query || !query.trim()) {
        this.showToast('検索するアイドル名を入力してください');
        return;
      }

      btnSearch.disabled = true;
      btnSearch.textContent = '検索中...';
      resultsContainer.style.display = 'block';
      resultsList.innerHTML = '<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:16px;">4大チケットサイト（TIGET / TicketDive / LivePocket / PayLove）から実在ライブを横断検索中...</div>';

      try {
        const res = await fetch('/api/search-tickets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: query.trim() })
        });
        const data = await res.json();

        if (data.success) {
          currentFoundEvents = data.events || [];
          countSpan.textContent = `検索結果: ${currentFoundEvents.length}件 (${query})`;
          resultsList.innerHTML = '';

          if (currentFoundEvents.length === 0) {
            resultsList.innerHTML = '<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:16px;">4大チケットサイトで該当する販売イベントは見つかりませんでした</div>';
            if (btnAddAll) btnAddAll.style.display = 'none';
            return;
          }

          if (btnAddAll) btnAddAll.style.display = currentFoundEvents.length > 1 ? 'block' : 'none';

          const todayStr = this.getTodayStr();

          currentFoundEvents.forEach(ev => {
            const isToday = ev.date === todayStr;
            const evNormDate = this.normalizeDateStr(ev.date);
            const isAlreadyAdded = this.events.some(e =>
              (e.url && ev.url && e.url === ev.url && this.normalizeDateStr(e.date) === evNormDate) ||
              (e.title === ev.title && this.normalizeDateStr(e.date) === evNormDate)
            );

            // Site badge color
            let siteColor = 'var(--accent-cyan)';
            let siteBg = 'rgba(0, 229, 255, 0.15)';
            if (ev.site === 'TicketDive') {
              siteColor = '#ff2a85';
              siteBg = 'rgba(255, 42, 133, 0.15)';
            } else if (ev.site === 'LivePocket') {
              siteColor = '#10b981';
              siteBg = 'rgba(16, 185, 129, 0.15)';
            } else if (ev.site === 'PayLove') {
              siteColor = '#a855f7';
              siteBg = 'rgba(168, 85, 247, 0.15)';
            }

            const card = document.createElement('div');
            card.className = 'crawler-feature-card';
            card.style.margin = '0';
            card.style.background = isToday ? 'rgba(239, 68, 68, 0.08)' : 'rgba(255, 255, 255, 0.04)';
            card.style.borderColor = isToday ? 'var(--accent-red)' : 'rgba(255, 255, 255, 0.1)';

            card.innerHTML = `
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div style="flex:1;">
                  <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px; flex-wrap:wrap;">
                    <span style="font-size:10px; font-weight:800; color:${siteColor}; background:${siteBg}; border:1px solid ${siteColor}; padding:1px 6px; border-radius:4px;">${ev.site || 'TIGET'}</span>
                    ${isToday ? '<span class="neon-badge-today">🚨 本日開催！</span>' : ''}
                    <span style="font-size:11px; font-weight:700; color:#fff;">📅 ${ev.date}</span>
                    ${ev.venue ? `<span style="font-size:10px; color:var(--text-muted); background:rgba(255,255,255,0.08); padding:1px 6px; border-radius:4px;">📍 ${ev.venue}</span>` : ''}
                  </div>
                  <div style="font-size:13px; font-weight:800; color:#fff; line-height:1.35; margin-bottom:4px;">
                    ${ev.title}
                  </div>
                  <div style="font-size:10px; color:var(--text-muted); display:flex; align-items:center; gap:8px;">
                    <span>推し一致: <strong style="color:#fff;">${ev.matchedGroup}</strong></span>
                    <a href="${ev.url}" target="_blank" rel="noopener" style="color:${siteColor}; text-decoration:none;">${ev.site || 'サイト'}で確認 ↗</a>
                  </div>
                </div>
                <div style="flex-shrink:0;">
                  <button type="button" class="btn-pill-compact btn-add-ticket" style="font-size:11px; cursor:pointer; ${isAlreadyAdded ? 'background:rgba(16,185,129,0.2); border:1px solid var(--accent-green); color:#34d399;' : 'background:rgba(0,229,255,0.15); border:1px solid var(--accent-cyan); color:var(--accent-cyan);'}">
                    ${isAlreadyAdded ? '✓ 追加済' : '＋ 追加'}
                  </button>
                </div>
              </div>
            `;

            const btnAdd = card.querySelector('.btn-add-ticket');
            btnAdd.addEventListener('click', () => {
              this.addTicketEventToSchedule(ev);
              btnAdd.style.background = 'rgba(16,185,129,0.2)';
              btnAdd.style.borderColor = 'var(--accent-green)';
              btnAdd.style.color = '#34d399';
              btnAdd.textContent = '✓ 追加済';
            });

            resultsList.appendChild(card);
          });
        } else {
          resultsList.innerHTML = `<div style="color:var(--accent-red); padding:12px; font-size:12px;">エラー: ${data.error}</div>`;
        }
      } catch (e) {
        resultsList.innerHTML = `<div style="color:var(--accent-red); padding:12px; font-size:12px;">通信エラー: ${e.message}</div>`;
      } finally {
        btnSearch.disabled = false;
        btnSearch.textContent = '4サイト一括検索';
      }
    };

    btnSearch.addEventListener('click', () => doSearch(inpKeyword.value));
    inpKeyword.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        doSearch(inpKeyword.value);
      }
    });

    if (btnAddAll) {
      btnAddAll.addEventListener('click', () => {
        let addedCount = 0;
        currentFoundEvents.forEach(ev => {
          const evNormDate = this.normalizeDateStr(ev.date);
          const exists = this.events.some(e =>
            (e.url && ev.url && e.url === ev.url && this.normalizeDateStr(e.date) === evNormDate) ||
            (e.title === ev.title && this.normalizeDateStr(e.date) === evNormDate)
          );
          if (!exists) {
            this.addTicketEventToSchedule(ev, false);
            addedCount++;
          }
        });
        this.saveEvents();
        this.render();
        this.showToast(`${addedCount} 件のライブをカレンダーに追加しました！`, 'success');
        doSearch(inpKeyword.value);
      });
    }

    this.updateQuickSearchPills = renderPills;
    renderPills();
  }

  getTodayStr() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  normalizeTimeHHMM(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const ascii = raw
      .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/：/g, ':')
      .trim();
    const m = ascii.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return '';
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return '';
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  getGroupRegexes(groupName) {
    if (!groupName) return [];
    const cleanStr = (s) => (s || '').toLowerCase().replace(/[\s\.\*＊!！]/g, '');
    const cleanGroup = cleanStr(groupName);

    if (cleanGroup.includes('falench') || cleanGroup.includes('ファレンチ')) {
      return [/\bFalench\.?\b/i, /ファレンチ/];
    }
    if (cleanGroup.includes('jyapon') || cleanGroup.includes('ジャポン')) {
      return [/SUPER\s*[\*☆]?\s*JYAPON/i, /スーパージャポン/i, /すーぱーじゃぽん/i];
    }
    if (cleanGroup.includes('てるてる')) {
      return [/アイテムはてるてるのみ/, /てるてるのみ/, /てるてる/];
    }
    if (cleanGroup.includes('ネコプラ')) {
      return [/ネコプラ/];
    }
    if (cleanGroup.includes('カタコト') || cleanGroup.includes('katacoto')) {
      return [/KATACOTO[\s\*＊]*BANK/i, /カタコトバンク/];
    }
    if (cleanGroup.includes('真骨頂') || cleanGroup.includes('しんこっちょう')) {
      return [/にっぽん[！!]\s*真骨頂/, /真骨頂/];
    }
    if (cleanGroup.includes('ネクスタリア') || cleanGroup.includes('nextaria')) {
      return [/ネクスタリア/, /\bnextaria\b/i];
    }
    if (cleanGroup.includes('アオノシグナル')) {
      return [/アオノシグナル/, /青のシグナル/];
    }

    // Build regex tolerant to full-width/half-width symbols (!/！, */＊/☆, ./・) and spacing
    let pattern = '';
    for (const ch of groupName.trim()) {
      if (ch === '!' || ch === '！') {
        pattern += '[!！]';
      } else if (ch === '*' || ch === '＊' || ch === '☆') {
        pattern += '[*＊☆]';
      } else if (ch === '.' || ch === '・') {
        pattern += '[.・]';
      } else if (/\s/.test(ch)) {
        pattern += '\\s*';
      } else {
        pattern += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }
    }
    return [new RegExp(pattern, 'i')];
  }

  isGroupActuallyInEvent(groupName, ev) {
    if (!groupName || !ev) return false;
    const regexes = this.getGroupRegexes(groupName);
    if (regexes.length === 0) return false;

    if (ev.title && regexes.some(r => r.test(ev.title))) return true;
    if (Array.isArray(ev.performers) && ev.performers.length > 0) {
      if (ev.performers.some(p => regexes.some(r => r.test(p)))) return true;
    }
    if (ev.description && regexes.some(r => r.test(ev.description))) return true;
    // Discard auto-generated tags in notes (e.g. "LivePocket連携 (SUPER JYAPON)") from performer validation
    if (ev.notes && !ev.notes.includes('連携') && regexes.some(r => r.test(ev.notes))) return true;
    return false;
  }

  isEventActuallyValid(ev) {
    if (!ev || !ev.title) return false;
    // Strictly verify: Does this event actually feature ANY registered idol group?
    // Eliminates unrelated events (SUPER FANTASY, ワッツ◎さーくる, etc.) purely via logical relevance (NO blacklists)
    return this.groups.some(g => this.isGroupActuallyInEvent(g.name, ev));
  }

  cleanInvalidEvents(notify = false, syncToCloud = true) {
    if (!Array.isArray(this.events)) return false;

    // Filter 1: Logical Relevance (Discards any event that does NOT feature any registered group)
    const relevantEvents = this.events.filter(ev => {
      const isValid = this.isEventActuallyValid(ev);
      if (!isValid) {
        console.log(`[AUTO-CLEAN] Purged non-relevant event: "${ev.title}" (${ev.url || ''})`);
      }
      return isValid;
    });

    // Filter 2: Past Events Auto-Purge (Exclude yesterday and earlier; today onward only)
    const todayStr = this.getTodayStr();

    const activeEvents = relevantEvents.filter(ev => {
      if (!ev.date) return false;
      const dMatch = ev.date.match(/(\d{4})[年\/-](\d{1,2})[月\/-](\d{1,2})/);
      const iso = dMatch ? `${dMatch[1]}-${String(dMatch[2]).padStart(2, '0')}-${String(dMatch[3]).padStart(2, '0')}` : ev.date;
      return iso >= todayStr;
    });

    let performersCleaned = false;
    activeEvents.forEach(ev => {
      if (typeof ev.title === 'string') {
        const decodedTitle = this.decodeHtmlEntities(ev.title);
        if (decodedTitle !== ev.title) {
          ev.title = decodedTitle;
          performersCleaned = true;
        }
      }
      if (typeof ev.venue === 'string') {
        const decodedVenue = this.decodeHtmlEntities(ev.venue);
        if (decodedVenue !== ev.venue) {
          ev.venue = decodedVenue;
          performersCleaned = true;
        }
      }
      if (Array.isArray(ev.performers) && ev.performers.length > 0) {
        const cleaned = this.cleanPerformersList(ev.performers);
        if (cleaned.length !== ev.performers.length || cleaned.some((p, i) => p !== ev.performers[i])) {
          ev.performers = cleaned;
          performersCleaned = true;
        }
      }
    });

    if (activeEvents.length !== this.events.length || performersCleaned) {
      const removedCount = this.events.length - activeEvents.length;
      this.events = activeEvents;
      localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
      if (syncToCloud && this.isCloudSynced) {
        this.syncStateWithAntigravity('誤検出イベント・過去イベント・出演者ノイズの自動健全化パージ');
      }
      if (notify && removedCount > 0) {
        this.showToast(`誤検出・過去のライブ ${removedCount} 件を自動整理しました`, 'info');
      }
      return true;
    }
    return false;
  }

  addTicketEventToSchedule(ev, triggerRender = true) {
    // Strictly filter registered groups that ACTUALLY perform in this event
    const matchedGroups = this.groups.filter(g => this.isGroupActuallyInEvent(g.name, ev));

    // If no registered group performs in this event, DISCARD it completely
    if (matchedGroups.length === 0) {
      console.log(`[DISCARD] Non-relevant event skipped: ${ev.title}`);
      return;
    }

    const dMatch = (ev.date || '').match(/(\d{4})[年\/-](\d{1,2})[月\/-](\d{1,2})/);
    const normalizedDate = dMatch ? `${dMatch[1]}-${String(dMatch[2]).padStart(2, '0')}-${String(dMatch[3]).padStart(2, '0')}` : ev.date;

    const existsIndex = this.events.findIndex(e =>
      (e.url && ev.url && e.url === ev.url && this.normalizeDateStr(e.date) === normalizedDate) ||
      (e.title === ev.title && this.normalizeDateStr(e.date) === normalizedDate)
    );

    if (existsIndex >= 0) {
      // MERGE GROUPS INTO EXISTING EVENT!
      const existing = this.events[existsIndex];
      if (!Array.isArray(existing.schedules)) existing.schedules = [];

      matchedGroups.forEach((grp) => {
        const alreadyHas = existing.schedules.some(s => s.groupId === grp.id);
        if (!alreadyHas) {
          // Do not generate fake/estimated slot times: leave empty until officially announced
          existing.schedules.push({
            groupId: grp.id,
            liveStart: '',
            liveEnd: '',
            tokutenStart: '',
            tokutenEnd: ''
          });
        }
      });

      if (Array.isArray(ev.performers) && ev.performers.length > 0) {
        existing.performers = this.cleanPerformersList([...(existing.performers || []), ...ev.performers]);
      } else if (Array.isArray(existing.performers) && existing.performers.length > 0) {
        existing.performers = this.cleanPerformersList(existing.performers);
      }
      if (ev.title) {
        const cleanTitle = this.decodeHtmlEntities(ev.title).trim();
        if (cleanTitle && !cleanTitle.includes('\uFFFD') && (!existing.title || existing.title.includes('\uFFFD') || /&(?:quot|amp|lt|gt|apos|nbsp|#\d+|#x[0-9a-f]+);/i.test(existing.title))) {
          existing.title = cleanTitle;
        }
      }
      if (ev.venue) {
        const cleanVenue = this.decodeHtmlEntities(ev.venue).trim();
        if (cleanVenue && cleanVenue !== '都内ライブハウス' && !cleanVenue.includes('\uFFFD') && (!existing.venue || existing.venue === '都内ライブハウス' || existing.venue.includes('\uFFFD') || /&(?:quot|amp|lt|gt|apos|nbsp|#\d+|#x[0-9a-f]+);/i.test(existing.venue))) {
          existing.venue = cleanVenue;
        }
      }
      if (ev.openTime && !existing.openTime) {
        existing.openTime = ev.openTime;
      }
      if (ev.startTime && !existing.startTime) {
        existing.startTime = ev.startTime;
      }
      if (ev.ticketDeadline && !existing.ticketDeadline) {
        existing.ticketDeadline = this.normalizeTicketDeadline(ev.ticketDeadline);
      }
      if (ev.url && !existing.url) existing.url = ev.url;

      const groupNames = existing.schedules.map(s => {
        const g = this.getGroup(s.groupId);
        return g ? g.name : '';
      }).filter(Boolean);

      // Preserve user custom notes if present (do not overwrite with auto-generated tag)
      if (!existing.notes || existing.notes.includes('連携')) {
        existing.notes = `${existing.site || ev.site || 'チケットサイト'}連携 (${groupNames.join(', ')})`;
      }
    } else {
      // NEW EVENT: add all matched groups without fake times
      const schedules = matchedGroups.map(grp => ({
        groupId: grp.id,
        liveStart: '',
        liveEnd: '',
        tokutenStart: '',
        tokutenEnd: ''
      }));

      const newEvent = {
        id: ev.id || ('ev-' + Date.now()),
        title: ev.title,
        date: normalizedDate,
        venue: ev.venue || '都内ライブハウス',
        openTime: ev.openTime || '',
        startTime: ev.startTime || '',
        ticketDeadline: ev.ticketDeadline ? this.normalizeTicketDeadline(ev.ticketDeadline) : '',
        taiteUnannouncedConfirmedAt: '',
        status: 'considering',
        url: ev.url,
        site: ev.site || 'チケットサイト',
        performers: this.cleanPerformersList(ev.performers || []),
        notes: `${ev.site || 'チケットサイト'}連携 (${matchedGroups.map(g => g.name).join(', ')})`,
        schedules: schedules
      };
      this.events.push(newEvent);
    }

    // Always sort this.events by date ascending, then start time ascending
    this.events.sort((a, b) => this.compareEventsByDateAndStartTime(a, b, 'asc'));

    if (triggerRender) {
      this.saveEvents('チケットサイトからライブを追加・グループ統合');
      this.render();
      const count = matchedGroups.length;
      this.showToast(`「${ev.title}」（推し${count}組出演）を追加・更新しました！`, 'success');
    }
  }

  switchView(viewId) {
    this.views.forEach(v => v.classList.remove('active'));
    this.navItems.forEach(n => n.classList.remove('active'));

    const targetView = document.getElementById(viewId);
    if (targetView) targetView.classList.add('active');

    const targetNav = document.querySelector(`.bottom-nav .nav-item[data-target="${viewId}"]`);
    if (targetNav) targetNav.classList.add('active');

    // Scroll to top
    document.getElementById('mainContent').scrollTop = 0;

    // View specific refresh
    if (viewId === 'viewVerdict') {
      this.populateVerdictSelector();
    } else if (viewId === 'viewCalendar') {
      this.renderCalendar();
    }
  }

  showToast(message, type = 'normal') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5">
        <path d="M20 6L9 17l-5-5"></path>
      </svg>
      <span>${message}</span>
    `;
    this.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.25s';
      setTimeout(() => toast.remove(), 250);
    }, 2800);
  }

  openModal(modalId) {
    document.getElementById(modalId).classList.add('open');
  }

  closeModal(modalId) {
    document.getElementById(modalId).classList.remove('open');
  }

  // ==========================================
  // 3. Core Logic: Overlap & Taite Verdict
  // ==========================================
  getGroup(groupId) {
    return this.groups.find(g => g.id === groupId);
  }

  decodeHtmlEntities(str) {
    if (typeof str !== 'string' || !str) return '';
    const named = {
      '&nbsp;': ' ',
      '&quot;': '"',
      '&apos;': "'",
      '&#39;': "'",
      '&#x27;': "'",
      '&lt;': '<',
      '&gt;': '>',
      '&amp;': '&'
    };
    let cur = str;
    for (let pass = 0; pass < 2; pass++) {
      const next = cur
        .replace(/&#(\d+);/g, (m, dec) => {
          const code = Number(dec);
          try {
            return Number.isFinite(code) && code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : m;
          } catch (e) {
            return m;
          }
        })
        .replace(/&#x([0-9a-f]+);/gi, (m, hex) => {
          const code = parseInt(hex, 16);
          try {
            return Number.isFinite(code) && code >= 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : m;
          } catch (e) {
            return m;
          }
        })
        .replace(/&(?:nbsp|quot|apos|lt|gt|amp|#39|#x27);/gi, (m) => named[m.toLowerCase()] || m);
      if (next === cur) break;
      cur = next;
    }
    return cur;
  }

  escapeHtmlAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  formatShortDate(dateStr) {
    const iso = this.normalizeDateStr(dateStr);
    if (!iso || iso === '9999-99-99') return '';
    return `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
  }

  normalizeTicketDeadline(val) {
    if (!val || typeof val !== 'string') return '';
    const trimmed = val.trim();
    if (!trimmed) return '';
    // Direct YYYY-MM-DDTHH:MM or YYYY-MM-DD HH:MM or YYYY/MM/DD HH:MM
    const m = trimmed.match(/^(\d{4})[年\/-](\d{1,2})[月\/-](\d{1,2})(?:日)?[T\s]+(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (m) {
      const mm = Number(m[2]);
      const dd = Number(m[3]);
      const hh = Number(m[4]);
      const min = Number(m[5]);
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && hh >= 0 && hh <= 23 && min >= 0 && min <= 59) {
        return `${m[1]}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      }
      return '';
    }
    // ISO with timezone (e.g. Z or +09:00)
    const dt = new Date(trimmed);
    if (!Number.isNaN(dt.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Tokyo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(dt);
      const map = {};
      parts.forEach(p => { map[p.type] = p.value; });
      const hh = map.hour === '24' ? '00' : map.hour;
      return `${map.year}-${map.month}-${map.day}T${hh}:${map.minute}`;
    }
    return '';
  }

  getTicketDeadlineInfo(event, nowMs = Date.now()) {
    if (!event || !event.ticketDeadline) return null;
    const normalized = this.normalizeTicketDeadline(event.ticketDeadline);
    if (!normalized) return null;

    const targetMs = Date.parse(`${normalized}:00+09:00`);
    if (Number.isNaN(targetMs)) return null;

    const diffMs = targetMs - nowMs;
    const mm = Number(normalized.slice(5, 7));
    const dd = Number(normalized.slice(8, 10));
    const timePart = normalized.slice(11, 16);
    const shortDateTime = `${mm}/${dd} ${timePart}`;

    let status = 'normal';
    let remainingText = '';
    let badgeClass = 'badge-deadline-normal';

    if (diffMs < 0) {
      status = 'expired';
      remainingText = '締切済';
      badgeClass = 'badge-deadline-expired';
    } else if (diffMs <= 24 * 3600000) {
      status = 'urgent';
      const totalMins = Math.max(1, Math.ceil(diffMs / 60000));
      const hrs = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      remainingText = hrs > 0 ? `あと${hrs}h${mins > 0 ? `${mins}m` : ''}` : `あと${mins}分`;
      badgeClass = event.status === 'skip' ? 'badge-deadline-normal' : 'badge-deadline-urgent';
    } else if (diffMs <= 72 * 3600000) {
      status = 'soon';
      const hrs = Math.ceil(diffMs / 3600000);
      const days = Math.floor(hrs / 24);
      const remHrs = hrs % 24;
      remainingText = days >= 1 ? `あと${days}日${remHrs > 0 ? `${remHrs}h` : ''}` : `あと${hrs}h`;
      badgeClass = event.status === 'skip' ? 'badge-deadline-normal' : 'badge-deadline-soon';
    } else {
      status = 'normal';
      const days = Math.ceil(diffMs / 86400000);
      remainingText = `あと${days}日`;
      badgeClass = 'badge-deadline-normal';
    }

    const shortLabel = status === 'expired'
      ? `前売締切済 (${shortDateTime})`
      : `前売締切 ${shortDateTime} (${remainingText})`;
    const detailLabel = status === 'expired'
      ? `前売締切終了 (${shortDateTime})`
      : `前売締切: ${shortDateTime}（${remainingText}）`;

    return {
      status,
      deadline: normalized,
      shortDateTime,
      remainingText,
      shortLabel,
      detailLabel,
      badgeClass
    };
  }

  getScheduleDisplayTag(event, slot, sortedSchedules = null) {
    if (!slot) return '';
    const stageText = (slot.stage || '').trim();
    if (stageText) return stageText;
    const list = Array.isArray(sortedSchedules) ? sortedSchedules : this.sortEventSchedules(event?.schedules || []);
    const sameGroupSlots = list.filter(s => s && s.groupId === slot.groupId);
    if (sameGroupSlots.length >= 2) {
      const idx = sameGroupSlots.indexOf(slot);
      if (idx >= 0) return `${idx + 1}枠目`;
    }
    return '';
  }

  setEventTaiteConfirmed(eventId, dateStr) {
    const idx = this.events.findIndex(e => e.id === eventId);
    if (idx < 0) return false;
    const ev = this.events[idx];
    const normalized = dateStr ? this.normalizeDateStr(dateStr) : '';
    const cleanDate = (normalized && normalized !== '9999-99-99') ? normalized : '';
    const opts = {};
    if (!cleanDate && ev.taiteUnannouncedConfirmedAt) {
      opts.clearTaiteConfirmedEventIds = [ev.id];
    }
    this.events[idx] = {
      ...ev,
      taiteUnannouncedConfirmedAt: cleanDate
    };
    this.saveEvents(
      cleanDate ? `タイテ未公表確認済 (${cleanDate}): ${ev.title}` : `タイテ確認解除（未調査へ）: ${ev.title}`,
      opts
    );
    this.render();
    this.showToast(
      cleanDate ? `未公表確認済（${this.formatShortDate(cleanDate)}）に設定しました` : '未調査に戻しました',
      'success'
    );
    return true;
  }

  // Calculate Overlap score for an event (deduplicates groupIds so 1 group x 2 slots = 1 group!)
  calculateOverlap(event) {
    const rawSchedules = Array.isArray(event?.schedules) ? event.schedules : [];
    const uniqueGroupIds = [...new Set(rawSchedules.map(s => s && s.groupId).filter(Boolean))];
    const eventGroups = uniqueGroupIds.map(id => this.getGroup(id)).filter(Boolean);
    
    const count = eventGroups.length;
    const slotCount = rawSchedules.length;
    const hasRankS = eventGroups.some(g => g.rank === 'S');
    const hasRankA = eventGroups.some(g => g.rank === 'A');
    const hasRankB = eventGroups.some(g => g.rank === 'B');

    // Hot overlap: S + A or 2+ (S or A)
    const isHot = (hasRankS && hasRankA) || (eventGroups.filter(g => g.rank === 'S' || g.rank === 'A').length >= 2);

    return {
      count,
      slotCount,
      groups: eventGroups,
      hasRankS,
      hasRankA,
      hasRankB,
      isHot
    };
  }

  // Time conversion helper: "14:20" -> minutes from midnight
  timeToMinutes(timeStr) {
    if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) return null;
    const parts = timeStr.trim().split(':');
    if (parts.length < 2) return null;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (!Number.isFinite(h) || !Number.isFinite(m) || isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }

  minutesToTime(mins) {
    const h = Math.floor(mins / 60).toString().padStart(2, '0');
    const m = (mins % 60).toString().padStart(2, '0');
    return `${h}:${m}`;
  }

  normalizeDateStr(s) {
    if (!s) return '9999-99-99';
    const m = s.match(/(\d{4})[年\/-](\d{1,2})[月\/-](\d{1,2})/);
    return m ? `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}` : s;
  }

  compareMinutes(ma, mb) {
    const aFinite = typeof ma === 'number' && Number.isFinite(ma);
    const bFinite = typeof mb === 'number' && Number.isFinite(mb);
    if (aFinite && bFinite) return ma - mb;
    if (aFinite) return -1;
    if (bFinite) return 1;
    return 0;
  }

  getEventEarliestLiveStartMinutes(ev) {
    let min = Infinity;
    (ev?.schedules || []).forEach(s => {
      const m = this.timeToMinutes(s?.liveStart);
      if (m !== null && m < min) min = m;
    });
    return min;
  }

  getEventStartSortMinutes(ev) {
    const startMin = this.timeToMinutes(ev?.startTime);
    if (startMin !== null) return startMin;
    const openMin = this.timeToMinutes(ev?.openTime);
    if (openMin !== null) return openMin;
    const liveMin = this.getEventEarliestLiveStartMinutes(ev);
    if (Number.isFinite(liveMin)) return liveMin;
    return Infinity;
  }

  compareEventsByDateAndStartTime(a, b, dateDirection = 'asc') {
    const da = this.normalizeDateStr(a?.date);
    const db = this.normalizeDateStr(b?.date);
    if (da !== db) {
      return dateDirection === 'desc' ? db.localeCompare(da) : da.localeCompare(db);
    }

    // Within the same day, ALWAYS sort ascending by start time (earliest first, TBD last)
    let cmp = this.compareMinutes(this.getEventStartSortMinutes(a), this.getEventStartSortMinutes(b));
    if (cmp !== 0) return cmp;

    const oa = this.timeToMinutes(a?.openTime);
    const ob = this.timeToMinutes(b?.openTime);
    cmp = this.compareMinutes(oa === null ? Infinity : oa, ob === null ? Infinity : ob);
    if (cmp !== 0) return cmp;

    cmp = this.compareMinutes(this.getEventEarliestLiveStartMinutes(a), this.getEventEarliestLiveStartMinutes(b));
    if (cmp !== 0) return cmp;

    return (a?.title || '').localeCompare(b?.title || '');
  }

  sortEventSchedules(schedules = []) {
    if (!Array.isArray(schedules)) return [];
    const indexed = schedules.map((s, idx) => {
      const liveStartMin = this.timeToMinutes(s?.liveStart);
      const liveEndMin = this.timeToMinutes(s?.liveEnd);
      const tokutenStartMin = this.timeToMinutes(s?.tokutenStart);
      const tier = liveStartMin !== null ? 0 : (tokutenStartMin !== null ? 1 : 2);
      return {
        slot: s,
        idx,
        tier,
        liveStartMin: liveStartMin !== null ? liveStartMin : Infinity,
        liveEndMin: liveEndMin !== null ? liveEndMin : Infinity,
        tokutenStartMin: tokutenStartMin !== null ? tokutenStartMin : Infinity
      };
    });

    indexed.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      let cmp = this.compareMinutes(a.liveStartMin, b.liveStartMin);
      if (cmp !== 0) return cmp;
      cmp = this.compareMinutes(a.liveEndMin, b.liveEndMin);
      if (cmp !== 0) return cmp;
      cmp = this.compareMinutes(a.tokutenStartMin, b.tokutenStartMin);
      if (cmp !== 0) return cmp;
      return a.idx - b.idx;
    });

    return indexed.map(item => item.slot);
  }

  isPerformerNoise(text) {
    if (typeof text !== 'string') return true;
    const s = text.trim();
    if (s.length < 2 || s.length >= 45) return true;
    if (/\uFFFD/.test(s)) return true;
    if (/^\d+$/.test(s)) return true;
    if (/^\d{1,2}\s*\([月火水木金土日]\)/.test(s)) return true;
    if (/\d{1,2}:\d{2}\s*[〜~-]/.test(s)) return true;
    if (/^\d{4}\s*年/.test(s)) return true;
    if (/^\d{3,}\s+\S/.test(s)) return true;
    if (/会場名で検索|チケット|ファストパス|前方エリア|一般エリア|写メ券|チェキ|ドリンク|\b1D\b|^\d+\s*ドリン|限定Tシャツ|定点映像|購入後|販売期間|受付期間|開催日時|公演日時|注意事項|お問い合わせ|お問合せ|整理番号|OPEN\s+\d|START\s+\d|※|https?:\/\/|ください|いたします|ございます|ません|なりません|お控え|ご遠慮|ご了承|禁止|ご注意|変更にな|返金|キャンセル|お客様|管理いただ|入場時|再入場|飲酒|出待ち|入り待ち|貴重品|お荷物/i.test(s)) {
      return true;
    }
    return false;
  }

  cleanPerformersList(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    const seen = new Set();
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const trimmed = this.decodeHtmlEntities(item).trim();
      if (this.isPerformerNoise(trimmed)) continue;
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
    return out;
  }

  normalizePerformerKey(name) {
    return String(name || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s　\.\*＊☆♡♥!！?？・,、。\-–—_（）\(\)「」『』【】]/g, '');
  }

  isSoloEvent(event) {
    if (!event || !event.title) return false;
    const schedCount = (event.schedules || []).length;
    if (schedCount !== 1) return false;
    const multiPattern = /対バン|サーキット|フェス|FES|2マン|3マン|ツーマン|スリーマン|SUPER\s*LIVE|SPライブ/i;
    if (multiPattern.test(event.title)) return false;
    const soloPattern = /単独|ワンマン|ONE\s*-?\s*MAN|SOLO/i;
    if (!soloPattern.test(event.title)) return false;

    const cleanedPerformers = this.cleanPerformersList(event.performers || []);
    if (cleanedPerformers.length > 0) {
      const grp = this.getGroup(event.schedules[0].groupId);
      const grpNorm = grp ? this.normalizePerformerKey(grp.name) : '';
      const distinctKeys = new Set();
      for (const p of cleanedPerformers) {
        const pNorm = this.normalizePerformerKey(p);
        if (!pNorm) continue;
        if (grpNorm && (pNorm === grpNorm || pNorm.includes(grpNorm) || (grpNorm.length >= 4 && grpNorm.includes(pNorm)))) {
          distinctKeys.add(grpNorm);
        } else {
          distinctKeys.add(pNorm);
        }
      }
      if (distinctKeys.size > 1) return false;
    }

    return true;
  }

  analyzeTaite(event) {
    const rawSchedules = Array.isArray(event?.schedules) ? event.schedules : [];
    const totalGroups = new Set(rawSchedules.map(s => s && s.groupId).filter(Boolean)).size;
    const schedules = rawSchedules
      .map(s => ({
        ...s,
        group: this.getGroup(s.groupId),
        startMin: this.timeToMinutes(s.liveStart),
        endMin: this.timeToMinutes(s.liveEnd),
        tokutenStartMin: this.timeToMinutes(s.tokutenStart),
        tokutenEndMin: this.timeToMinutes(s.tokutenEnd)
      }))
      .filter(s => s.group && s.startMin !== null && s.endMin !== null)
      .sort((a, b) => a.startMin - b.startMin);

    if (schedules.length === 0) {
      if (this.isSoloEvent(event) && event.startTime) {
        const startMin = this.timeToMinutes(event.startTime);
        if (startMin !== null) {
          const s0 = rawSchedules[0];
          const grp = this.getGroup(s0.groupId);
          const track = grp ? [{
            ...s0,
            group: grp,
            liveStart: event.startTime,
            liveEnd: '',
            startMin,
            endMin: startMin + 60,
            tokutenStartMin: this.timeToMinutes(s0.tokutenStart),
            tokutenEndMin: this.timeToMinutes(s0.tokutenEnd),
            isSoloStartFallback: true
          }] : [];
          return {
            status: 'single',
            headline: `${event.startTime} START`,
            badgeClass: 'type-good',
            advice: `開演時刻（START ${event.startTime}）をライブ開始時刻として表示しています。`,
            gaps: [],
            schedules: track
          };
        }
      }
      const confirmedAt = event?.taiteUnannouncedConfirmedAt || '';
      if (confirmedAt) {
        const shortConfirmed = this.formatShortDate(confirmedAt) || confirmedAt;
        return {
          status: 'unannounced',
          taiteState: 'confirmed',
          headline: totalGroups >= 2 ? `推し${totalGroups}組出演（${shortConfirmed}未公表確認済）` : `未公表確認済 (${shortConfirmed})`,
          badgeClass: 'type-gap',
          advice: `${confirmedAt} 時点でタイムテーブル未公表を確認済みです。最新情報が公表されたら「タイテ貼付」や編集画面から登録できます。`,
          gaps: [],
          schedules: []
        };
      }
      return {
        status: 'unannounced',
        taiteState: 'uninvestigated',
        headline: totalGroups >= 2 ? `推し${totalGroups}組出演（タイテ未調査）` : (totalGroups === 1 ? 'タイテ未調査（出演のみ確定）' : 'タイテ未登録'),
        badgeClass: 'type-gap',
        advice: 'タイムテーブルはまだ未調査です。調べた結果まだ未公表だった場合は、イベント詳細から「未公表確認済」にマークできます。',
        gaps: [],
        schedules: []
      };
    }

    if (schedules.length < 2) {
      return {
        status: schedules.length === 1 ? 'single' : 'none',
        headline: totalGroups >= 2 ? `推し${totalGroups}組出演（タイテ一部確定）` : '1組のみ出演',
        badgeClass: 'type-good',
        advice: schedules.length === 1 ? '登録グループのうち1組のタイムテーブルが設定されています' : '一部グループのタイムテーブルが未登録です',
        gaps: [],
        schedules
      };
    }

    const gaps = [];
    let hasClash = false;
    let hasTokutenClash = false;
    let hasGodTaite = false;
    let hasWideGap = false;

    for (let i = 0; i < schedules.length - 1; i++) {
      const cur = schedules[i];
      const next = schedules[i + 1];

      // Difference between cur end and next start
      const diff = next.startMin - cur.endMin;

      let gapType = 'normal';
      let label = '';

      if (diff < 0) {
        // Overlapping live slots!
        gapType = 'clash';
        hasClash = true;
        label = `出番が${Math.abs(diff)}分重なっています！`;
      } else if (diff <= 15) {
        // God taite! Zero waiting time
        gapType = 'god';
        hasGodTaite = true;
        label = diff === 0 ? '出番が連続！神タイテ' : `空き${diff}分で即次の出番（神タイテ）`;
      } else if (diff <= 50) {
        gapType = 'good';
        label = `空き${diff}分（特典会や休憩に最適）`;
      } else {
        // Wide gap
        gapType = 'wide-gap';
        hasWideGap = true;
        const hours = (diff / 60).toFixed(1);
        label = `出番間隔が約${hours}時間（${diff}分）空いています`;
      }

      // Check tokutenkai clash with next live
      if (cur.tokutenStartMin && cur.tokutenEndMin) {
        if (next.startMin < cur.tokutenEndMin && next.endMin > cur.tokutenStartMin) {
          hasTokutenClash = true;
        }
      }

      gaps.push({
        cur,
        next,
        diff,
        gapType,
        label
      });
    }

    // Verdict summary calculation
    let status = 'good';
    let headline = '回りやすい良タイテ！';
    let badgeClass = 'type-good';
    let advice = '出番の間隔が適度で、特典会や移動もスムーズにこなせます。';

    if (hasClash) {
      status = 'clash';
      headline = '出番が被っています（タイテ被り注意）';
      badgeClass = 'type-clash';
      advice = 'ステージ時間が重複しているため、どちらか一方を優先するか途中で移動する必要があります。';
    } else if (hasGodTaite && !hasWideGap) {
      status = 'god';
      headline = '文句なしの神タイテ！行く価値大';
      badgeClass = 'type-god';
      advice = '推しの出番が連続またはほぼノータイムで繋がっており、待ち時間ゼロで最高に楽しめます！';
    } else if (hasWideGap) {
      status = 'wide-gap';
      headline = '被っているが出番が離れすぎ（待機長め）';
      badgeClass = 'type-gap';
      advice = '「被ってるから行きたい」と思っても出番が大幅に離れています。途中で抜けるか、回し現場の検討を推奨します。';
    }

    if (hasTokutenClash) {
      advice += ' ※前グループの特典会と次グループの出番時間が一部重複しています。';
    }

    return {
      status,
      headline,
      badgeClass,
      advice,
      gaps,
      schedules
    };
  }

  // 前日以前の過ぎたイベントを自動消去（本日以降のみ表示）
  purgeExpiredPastEvents() {
    const todayStr = this.getTodayStr();

    const originalCount = this.events.length;
    this.events = this.events.filter(e => {
      if (!e.date) return false;
      const dMatch = e.date.match(/(\d{4})[年\/-](\d{1,2})[月\/-](\d{1,2})/);
      const isoDate = dMatch ? `${dMatch[1]}-${String(dMatch[2]).padStart(2, '0')}-${String(dMatch[3]).padStart(2, '0')}` : e.date;
      return isoDate >= todayStr;
    });

    if (this.events.length < originalCount) {
      console.log(`[Auto Purge] 前日以前の過去イベントを ${originalCount - this.events.length} 件 自動消去しました`);
      localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(this.events));
      if (this.isCloudSynced) {
        this.syncStateWithAntigravity('前日以前の過去イベント自動消去');
      }
    }
  }

  // ==========================================
  // 4. Render Methods
  // ==========================================
  render() {
    this.renderEventsList();
    this.renderCalendar();
    this.renderGroupsList();
    this.populateVerdictSelector();
  }

  // 4.1 Render Events List & Overlap radar
  renderEventsList() {
    this.purgeExpiredPastEvents();
    // Filter & Search
    let list = [...this.events];

    // Filter by tab
    if (this.activeFilter === 'overlap-multi') {
      list = list.filter(e => this.calculateOverlap(e).count >= 2);
    } else if (this.activeFilter === 'god-taite') {
      list = list.filter(e => {
        const v = this.analyzeTaite(e);
        return v.status === 'god';
      });
    } else if (this.activeFilter === 'rank-s') {
      list = list.filter(e => this.calculateOverlap(e).hasRankS);
    } else if (this.activeFilter === 'status-going') {
      list = list.filter(e => e.status === 'going');
    } else if (this.activeFilter === 'taite-uninvestigated') {
      list = list.filter(e => this.analyzeTaite(e).status === 'unannounced' && !e.taiteUnannouncedConfirmedAt);
    }

    // Search query
    if (this.currentSearch) {
      list = list.filter(e => {
        const matchTitle = (e.title || '').toLowerCase().includes(this.currentSearch);
        const matchVenue = (e.venue || '').toLowerCase().includes(this.currentSearch);
        const matchGroups = (e.schedules || []).some(s => {
          const g = this.getGroup(s.groupId);
          return g && g.name.toLowerCase().includes(this.currentSearch);
        });
        return matchTitle || matchVenue || matchGroups;
      });
    }

    // Sort strictly by Date first, then by Event Start Time ascending (昼公演 ➔ 夜公演 ➔ 未定)
    list.sort((a, b) => this.compareEventsByDateAndStartTime(a, b, this.sortOrder));

    // Update Radar Summary Card
    const hotEvents = this.events
      .filter(e => this.calculateOverlap(e).isHot)
      .sort((a, b) => this.compareEventsByDateAndStartTime(a, b, 'asc'));
    if (hotEvents.length > 0) {
      this.radarSummaryTitle.textContent = `推し被りライブを ${hotEvents.length} 件 検知！`;
      const nextHot = hotEvents[0];
      const overlap = this.calculateOverlap(nextHot);
      const names = overlap.groups.map(g => g.name).join(' ＆ ');
      this.radarSummaryDesc.textContent = `直近の注目: ${nextHot.date.slice(5)} 『${nextHot.title}』 (${names})`;
    } else {
      this.radarSummaryTitle.textContent = '直近の被りライブはありません';
      this.radarSummaryDesc.textContent = '推しグループの告知を登録すると被り判定が作動します';
    }

    // Render Cards
    this.eventsListContainer.innerHTML = '';
    if (list.length === 0) {
      this.eventsListContainer.innerHTML = `
        <div style="text-align:center; padding: 40px 10px; color: var(--text-dim);">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom:8px;">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="8" y1="12" x2="16" y2="12"></line>
          </svg>
          <p style="font-weight:700;">条件に一致するイベントがありません</p>
          <p style="font-size:12px; margin-top:4px;">フィルターを変更するか右上の「＋」から告知を登録してください</p>
        </div>
      `;
      return;
    }

    list.forEach(event => {
      const overlap = this.calculateOverlap(event);
      const verdict = this.analyzeTaite(event);

      const card = document.createElement('div');
      card.className = `event-card ${overlap.isHot ? 'card-overlap-hot' : ''}`;

      // Date format (例: 10/25 (日))
      const [y, m, d] = event.date.split('-');
      const dateObj = new Date(Number(y), Number(m) - 1, Number(d));
      const dayOfWeek = ['日', '月', '火', '水', '木', '金', '土'][dateObj.getDay()];
      const isWeekend = dayOfWeek === '日' || dayOfWeek === '土';

      // Check if event is Today
      const nowObj = new Date();
      const todayStr = `${nowObj.getFullYear()}-${String(nowObj.getMonth() + 1).padStart(2, '0')}-${String(nowObj.getDate()).padStart(2, '0')}`;
      const isToday = event.date === todayStr;

      // Badge HTML: accurately reflect actual group ranks
      let todayBadgeHtml = isToday ? `<span class="badge-today-live">🚨 本日開催！</span>` : '';
      let overlapBadgeHtml = '';

      if (overlap.count >= 2) {
        const ranks = [...new Set(overlap.groups.map(g => g.rank))];
        let badgeIcon = '✨';
        let badgeClass = 'badge-overlap-normal';
        let badgeText = '';

        if (ranks.includes('S') && ranks.includes('A')) {
          badgeIcon = '🔥';
          badgeClass = 'badge-overlap-hot';
          badgeText = `S+A被り (${overlap.count}組)`;
        } else if (ranks.includes('S') && ranks.includes('B')) {
          badgeIcon = '🔥';
          badgeClass = 'badge-overlap-hot';
          badgeText = `S+B被り (${overlap.count}組)`;
        } else if (ranks.includes('S')) {
          badgeIcon = '⭐';
          badgeClass = 'badge-overlap-hot';
          badgeText = `Sランク${overlap.count}組被り`;
        } else if (ranks.includes('A') && ranks.includes('B')) {
          const aCount = overlap.groups.filter(g => g.rank === 'A').length;
          badgeIcon = aCount >= 2 ? '🔥' : '✨';
          badgeClass = aCount >= 2 ? 'badge-overlap-hot' : 'badge-overlap-normal';
          badgeText = `A+B被り (${overlap.count}組)`;
        } else if (ranks.includes('A')) {
          badgeIcon = '🔥';
          badgeClass = 'badge-overlap-hot';
          badgeText = `Aランク${overlap.count}組被り`;
        } else {
          badgeIcon = '✨';
          badgeClass = 'badge-overlap-normal';
          badgeText = `Bランク${overlap.count}組出演`;
        }

        overlapBadgeHtml = `
          <span class="${badgeClass}">
            <span>${badgeIcon}</span> ${badgeText}
          </span>
        `;
      } else if (overlap.count === 1) {
        const grp = overlap.groups[0];
        if (grp && grp.rank === 'S') {
          overlapBadgeHtml = `<span class="badge-overlap-normal">⭐ Sランク出演</span>`;
        }
      }

      // Taite verdict badge
      let taiteBadgeHtml = '';
      if (verdict.status === 'god') {
        taiteBadgeHtml = `<span class="badge-god-taite">🎯 神タイテ</span>`;
      } else if (verdict.status === 'clash') {
        taiteBadgeHtml = `<span class="badge-gap-alert">⚡ 出番被り警告</span>`;
      } else if (verdict.status === 'wide-gap') {
        taiteBadgeHtml = `<span class="badge-gap-warn">⏳ 離れすぎ(${verdict.gaps[0]?.diff || ''}分)</span>`;
      } else if (verdict.status === 'unannounced') {
        if (event.taiteUnannouncedConfirmedAt) {
          const shortConf = this.formatShortDate(event.taiteUnannouncedConfirmedAt) || event.taiteUnannouncedConfirmedAt;
          taiteBadgeHtml = `<span class="badge-taite-confirmed">📋 未公表確認済 (${shortConf})</span>`;
        } else {
          taiteBadgeHtml = `<span class="badge-taite-uninvestigated">🔍 タイテ未調査</span>`;
        }
      }

      // Ticket sales deadline badge
      const deadlineInfo = this.getTicketDeadlineInfo(event);
      const deadlineBadgeHtml = deadlineInfo
        ? `<span class="${deadlineInfo.badgeClass}" title="前売チケット販売締切: ${deadlineInfo.deadline.replace('T', ' ')}">${deadlineInfo.shortLabel}</span>`
        : '';

      // Status tag
      const statusLabels = {
        going: '🎫 参戦確定',
        considering: '🤔 検討中',
        skip: '🙅 見送り'
      };

      // Groups mini preview (ordered by performance time; supports multiple slots per group)
      const isSolo = this.isSoloEvent(event);
      const sortedPreviewSchedules = this.sortEventSchedules(event.schedules || []);
      const shortConfirmedPreview = event.taiteUnannouncedConfirmedAt ? this.formatShortDate(event.taiteUnannouncedConfirmedAt) : '';
      const groupsPreviewHtml = sortedPreviewSchedules.map(s => {
        const grp = this.getGroup(s.groupId);
        if (!grp) return '';
        const slotTag = this.getScheduleDisplayTag(event, s, sortedPreviewSchedules);
        let slotHtml = shortConfirmedPreview
          ? `<span style="color:var(--text-muted); font-size:11px;">未公表確認済 (${shortConfirmedPreview})</span>`
          : '<span style="color:var(--text-dim); font-size:11px;">未調査</span>';
        if (s.liveStart) {
          slotHtml = `${s.liveStart}〜${s.liveEnd || ''}`;
        } else if (isSolo && event.startTime) {
          slotHtml = `<span style="color:var(--accent-cyan); font-weight:700;">${event.startTime}〜</span> <span style="font-size:10px; color:var(--text-muted);">(START)</span>`;
        }
        return `
          <div class="group-row-mini">
            <div class="group-pill-mini">
              <span class="group-color-dot" style="background:${grp.color};"></span>
              <span class="group-rank-badge rank-${grp.rank}">${grp.rank}</span>
              <span class="group-name-text">${grp.name}</span>
              ${slotTag ? `<span class="slot-stage-chip">${this.escapeHtmlAttr(slotTag)}</span>` : ''}
            </div>
            <span class="group-slot-time">
              ${slotHtml}
            </span>
          </div>
        `;
      }).join('');

      const headerTimeHtml = event.startTime
        ? `<span style="font-size:12px; font-weight:700; color:var(--text-muted); margin-left:4px;">${event.startTime}〜</span>`
        : (event.openTime
          ? `<span style="font-size:12px; font-weight:700; color:var(--text-muted); margin-left:4px;">${event.openTime}開場</span>`
          : `<span style="font-size:11px; font-weight:600; color:var(--text-dim); margin-left:4px;">時間未定</span>`);

      card.innerHTML = `
        <div class="event-card-header">
          <div class="event-date-box">
            <span class="event-date-day" style="${isToday ? 'color: var(--accent-cyan); font-weight:900;' : (isWeekend ? 'color: var(--accent-pink);' : '')}">
              ${Number(m)}/${Number(d)} (${dayOfWeek}) ${headerTimeHtml}
            </span>
            <span class="event-venue-text">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
              ${event.venue || '会場未定'}
            </span>
          </div>
          <div class="event-badges-row">
            ${todayBadgeHtml}
            ${overlapBadgeHtml}
            ${taiteBadgeHtml}
            ${deadlineBadgeHtml}
            <button type="button" class="btn-del-single-event" title="このイベントを削除">&times;</button>
          </div>
        </div>

        <div class="event-title">${event.title}</div>

        <div class="event-groups-preview">
          ${groupsPreviewHtml || '<div style="font-size:11px;color:var(--text-dim);">出演グループ未登録</div>'}
        </div>

        <div class="card-verdict-summary">
          <div class="verdict-left">
            <span>判定:</span>
            <strong style="color:#fff;">${verdict.headline}</strong>
          </div>
          <div class="verdict-right" style="display:flex; gap:6px; align-items:center;">
            ${event.url ? `
              <a href="${event.url}" target="_blank" rel="noopener noreferrer" class="btn-ticket-link" onclick="event.stopPropagation()" title="チケット販売ページを開く">
                🎫 チケ発 ↗
              </a>
            ` : ''}
            <span class="status-tag status-${event.status}">${statusLabels[event.status] || '未定'}</span>
          </div>
        </div>
      `;

      // Event Card Delete button
      const btnDel = card.querySelector('.btn-del-single-event');
      if (btnDel) {
        btnDel.addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm(`イベント「${event.title}」を削除しますか？\n※削除したイベントは自動巡回やリロードでも勝手に復活しません。`)) {
            this.deleteEvent(event.id);
          }
        });
      }

      card.addEventListener('click', () => {
        this.openEventDetailModal(event.id);
      });

      this.eventsListContainer.appendChild(card);
    });
  }

  // 4.2 Render Calendar View
  renderCalendar() {
    const monthNames = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'];
    this.calTitle.textContent = `${this.calYear}年 ${monthNames[this.calMonth]}`;

    // Days in current month
    const firstDayIndex = new Date(this.calYear, this.calMonth, 1).getDay();
    const lastDate = new Date(this.calYear, this.calMonth + 1, 0).getDate();
    const prevLastDate = new Date(this.calYear, this.calMonth, 0).getDate();

    this.calDaysGrid.innerHTML = '';

    // Prev month padding
    for (let x = firstDayIndex; x > 0; x--) {
      const cell = document.createElement('div');
      cell.className = 'cal-day-cell other-month';
      cell.textContent = prevLastDate - x + 1;
      this.calDaysGrid.appendChild(cell);
    }

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Current month days
    for (let day = 1; day <= lastDate; day++) {
      const dateStr = `${this.calYear}-${String(this.calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvents = this.events.filter(e => e.date === dateStr);

      const cell = document.createElement('div');
      cell.className = 'cal-day-cell';
      if (dateStr === this.calSelectedDate) cell.classList.add('selected');
      if (dateStr === todayStr) cell.classList.add('today');

      // Day number
      const numSpan = document.createElement('span');
      numSpan.textContent = day;
      cell.appendChild(numSpan);

      // Overlap indicator dots
      if (dayEvents.length > 0) {
        const dotsBar = document.createElement('div');
        dotsBar.className = 'cal-dots-bar';

        const hasHot = dayEvents.some(e => this.calculateOverlap(e).isHot);
        const hasGoing = dayEvents.some(e => e.status === 'going');

        if (hasHot) {
          const dot = document.createElement('span');
          dot.className = 'cal-dot hot-overlap';
          dotsBar.appendChild(dot);
        } else {
          const dot = document.createElement('span');
          dot.className = 'cal-dot single-event';
          dotsBar.appendChild(dot);
        }

        if (hasGoing) {
          const dot = document.createElement('span');
          dot.className = 'cal-dot has-going';
          dotsBar.appendChild(dot);
        }

        cell.appendChild(dotsBar);
      }

      cell.addEventListener('click', () => {
        document.querySelectorAll('.cal-day-cell').forEach(c => c.classList.remove('selected'));
        cell.classList.add('selected');
        this.calSelectedDate = dateStr;
        this.renderCalendarDayDetail(dateStr);
      });

      this.calDaysGrid.appendChild(cell);
    }

    this.renderCalendarDayDetail(this.calSelectedDate);
  }

  renderCalendarDayDetail(dateStr) {
    const dayEvents = this.events
      .filter(e => e.date === dateStr)
      .sort((a, b) => this.compareEventsByDateAndStartTime(a, b, 'asc'));

    const [y, m, d] = dateStr.split('-');
    this.calSelectedDayTitle = document.getElementById('calSelectedDayTitle');
    this.calSelectedDayTitle.textContent = `${Number(m)}月${Number(d)}日の予定`;
    this.calSelectedDayCount.textContent = `${dayEvents.length}件`;

    this.calSelectedDayEvents.innerHTML = '';
    if (dayEvents.length === 0) {
      this.calSelectedDayEvents.innerHTML = `
        <div style="padding: 16px; text-align: center; color: var(--text-dim); font-size: 12px;">
          この日の登録イベントはありません
        </div>
      `;
      return;
    }

    dayEvents.forEach(ev => {
      const overlap = this.calculateOverlap(ev);
      const verdict = this.analyzeTaite(ev);
      const item = document.createElement('div');
      item.className = 'group-card';
      item.style.cursor = 'pointer';
      item.style.marginBottom = '6px';

      const timeLabel = ev.startTime ? `${ev.startTime}〜` : (ev.openTime ? `${ev.openTime}開場` : '時間未定');

      item.innerHTML = `
        <div class="group-info-left" style="flex:1; min-width:0; margin-right:8px;">
          <div style="display:flex; flex-direction:column; align-items:center; min-width:44px; flex-shrink:0;">
            <span style="font-family: var(--font-brand); font-weight:800; font-size:15px; color:${overlap.isHot ? 'var(--accent-pink)' : 'var(--accent-cyan)'}; line-height:1.1;">
              ${overlap.count}組
            </span>
            ${timeLabel ? `<span style="font-size:10px; font-weight:700; color:var(--text-muted); margin-top:2px;">${timeLabel}</span>` : ''}
          </div>
          <div style="overflow:hidden; text-overflow:ellipsis;">
            <div style="font-weight:700; color:#fff; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${ev.title}</div>
            <div style="font-size:11px; color:var(--text-muted);">${ev.venue} (${verdict.headline})</div>
          </div>
        </div>
        <div style="display:flex; gap:6px; align-items:center; flex-shrink:0;">
          ${ev.url ? `
            <a href="${ev.url}" target="_blank" rel="noopener noreferrer" class="btn-ticket-link-sm" onclick="event.stopPropagation()" title="チケット販売ページを開く">
              🎫 チケ発 ↗
            </a>
          ` : ''}
          <button class="btn-primary-compact">タイテ照合</button>
        </div>
      `;

      item.addEventListener('click', () => {
        this.switchView('viewVerdict');
        this.taiteEventSelect.value = ev.id;
        this.renderTaiteVerdict(ev.id);
      });

      this.calSelectedDayEvents.appendChild(item);
    });
  }

  // 4.3 Render Taite Verdict View
  populateVerdictSelector() {
    this.taiteEventSelect.innerHTML = '';
    
    // Sort events: unique multi-group events first, tiebreak by total slot count
    const sorted = [...this.events].sort((a, b) => {
      const ovA = this.calculateOverlap(a);
      const ovB = this.calculateOverlap(b);
      if (ovB.count !== ovA.count) return ovB.count - ovA.count;
      return ovB.slotCount - ovA.slotCount;
    });

    sorted.forEach(ev => {
      const opt = document.createElement('option');
      opt.value = ev.id;
      const ov = this.calculateOverlap(ev);
      const timeStr = ev.startTime ? ` ${ev.startTime}〜` : '';
      const countLabel = ov.slotCount > ov.count ? `${ov.count}組 / ${ov.slotCount}枠` : `${ov.count}組出演`;
      opt.textContent = `${ev.date.slice(5)}${timeStr} 『${ev.title}』 (${countLabel})`;
      this.taiteEventSelect.appendChild(opt);
    });

    if (sorted.length > 0) {
      this.taiteEventSelect.value = sorted[0].id;
      this.renderTaiteVerdict(sorted[0].id);
    } else {
      this.taiteVerdictBoard.innerHTML = '<div style="color:var(--text-dim);padding:20px;">イベントが登録されていません</div>';
    }
  }

  renderTaiteVerdict(eventId) {
    const event = this.events.find(e => e.id === eventId);
    if (!event) return;

    const verdict = this.analyzeTaite(event);
    const overlap = this.calculateOverlap(event);

    // Calculate time bounds for the graphical timeline
    let minTime = 12 * 60; // default 12:00
    let maxTime = 18 * 60; // default 18:00

    if (verdict.schedules.length > 0) {
      const allStarts = verdict.schedules.map(s => s.startMin);
      const allEnds = verdict.schedules.map(s => s.tokutenEndMin || s.endMin);
      minTime = Math.max(0, Math.min(...allStarts) - 30);
      maxTime = Math.min(24 * 60, Math.max(...allEnds) + 30);
    }
    const totalDuration = Math.max(60, maxTime - minTime);

    // Timeline tracks HTML
    const tracksHtml = verdict.schedules.map(sch => {
      const grp = sch.group;
      const liveLeft = Math.max(0, ((sch.startMin - minTime) / totalDuration) * 100);
      const liveWidth = Math.max(4, ((sch.endMin - sch.startMin) / totalDuration) * 100);

      let tokutenHtml = '';
      if (sch.tokutenStartMin && sch.tokutenEndMin) {
        const tokutenLeft = Math.max(0, ((sch.tokutenStartMin - minTime) / totalDuration) * 100);
        const tokutenWidth = Math.max(4, ((sch.tokutenEndMin - sch.tokutenStartMin) / totalDuration) * 100);
        tokutenHtml = `
          <div class="slot-block slot-tokutenkai" style="left: ${tokutenLeft}%; width: ${tokutenWidth}%;" title="特典会 ${sch.tokutenStart}〜${sch.tokutenEnd}">
            特典会
          </div>
        `;
      }

      const slotTag = this.getScheduleDisplayTag(event, sch, verdict.schedules);
      const slotTimeLabel = sch.isSoloStartFallback
        ? `出演: ${sch.liveStart}〜 (START)`
        : `出演: ${sch.liveStart}〜${sch.liveEnd || ''}`;
      const liveBlockLabel = sch.isSoloStartFallback
        ? `ライブ (START ${sch.liveStart}〜)`
        : `ライブ (${sch.endMin - sch.startMin}分)`;

      return `
        <div class="track-row">
          <div class="track-group-meta">
            <span class="track-group-name">
              <span class="group-color-dot" style="background:${grp.color};"></span>
              ${grp.name}
              <span class="group-rank-badge rank-${grp.rank}">${grp.rank}</span>
              ${slotTag ? `<span class="slot-stage-chip">${this.escapeHtmlAttr(slotTag)}</span>` : ''}
            </span>
            <span class="group-slot-time">${slotTimeLabel}</span>
          </div>
          <div class="track-bar-canvas">
            <!-- Live Performance slot -->
            <div class="slot-block slot-live" style="left: ${liveLeft}%; width: ${liveWidth}%; --slot-color: ${grp.color};" title="${liveBlockLabel}">
              ${liveBlockLabel}
            </div>
            <!-- Tokutenkai slot -->
            ${tokutenHtml}
          </div>
        </div>
      `;
    }).join('');

    // Comparisons detail between consecutive groups
    const comparisonItemsHtml = (verdict.gaps || []).map(gap => {
      let icon = '🎯';
      let bg = 'rgba(16, 185, 129, 0.2)';
      let color = 'var(--accent-green)';

      if (gap.gapType === 'clash') {
        icon = '⚡';
        bg = 'rgba(239, 68, 68, 0.2)';
        color = 'var(--accent-red)';
      } else if (gap.gapType === 'wide-gap') {
        icon = '⏳';
        bg = 'rgba(255, 183, 3, 0.2)';
        color = 'var(--accent-amber)';
      }

      return `
        <div class="comparison-item">
          <div class="comp-icon-box" style="background:${bg}; color:${color};">
            ${icon}
          </div>
          <div class="comp-content">
            <h5>${gap.cur.group.name} ➔ ${gap.next.group.name}</h5>
            <p>${gap.label}</p>
          </div>
        </div>
      `;
    }).join('');

    this.taiteVerdictBoard.innerHTML = `
      <!-- Verdict Hero Card -->
      <div class="verdict-hero-card">
        <div class="verdict-overall-badge ${verdict.badgeClass}">
          ${verdict.status === 'god' ? '🎯 神タイテ判定' : (verdict.status === 'clash' ? '⚡ 重複警告' : (verdict.status === 'wide-gap' ? '⏳ 離れすぎ判定' : '✨ 参戦検討'))}
        </div>
        <div class="verdict-headline">${verdict.headline}</div>
        <div class="verdict-advice">${verdict.advice}</div>
        ${event.url ? `
          <a href="${event.url}" target="_blank" rel="noopener noreferrer" class="btn-ticket-hero" style="margin-top:12px;">
            🎫 このイベントのチケ発ページを開く (${event.site || '公式'}) ↗
          </a>
        ` : ''}
      </div>

      <!-- Graphical Timeline -->
      <div class="taite-timeline-card">
        <div class="timeline-header">
          <h4>グラフィカル・タイムライン</h4>
          <div class="timeline-legend">
            <span>■ ライブ枠</span>
            <span>▨ 特典会枠</span>
          </div>
        </div>
        <div class="timeline-scale-bar">
          <span>${this.minutesToTime(minTime)}</span>
          <span>${this.minutesToTime(Math.round((minTime + maxTime) / 2))}</span>
          <span>${this.minutesToTime(maxTime)}</span>
        </div>
        <div class="timeline-tracks-container">
          ${tracksHtml || '<div style="font-size:12px;color:var(--text-dim);">タイテデータがありません</div>'}
        </div>
      </div>

      <!-- Gap / Waiting analysis -->
      <div class="comparison-analysis-card">
        <h4 style="font-size:13px; font-weight:700; color:#fff; margin-bottom:8px;">グループ間ギャップ・待機時間分析</h4>
        ${comparisonItemsHtml || '<div style="font-size:12px; color:var(--text-dim);">照合対象が1組以下です</div>'}
      </div>
    `;
  }

  // 4.4 Render Groups List
  renderGroupsList() {
    this.groupsListContainer.innerHTML = '';
    this.groups.forEach(group => {
      const card = document.createElement('div');
      card.className = 'group-card';
      card.innerHTML = `
        <div class="group-info-left">
          <div class="group-color-avatar" style="background:${group.color};">
            ${group.rank}
          </div>
          <div class="group-text-box">
            <h4 style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              ${group.name}
              ${group.twitter ? `<span style="font-size:10px;color:var(--accent-cyan);font-family:var(--font-mono);background:rgba(0,229,255,0.12);padding:1px 6px;border-radius:4px;">@${group.twitter}</span>` : '<span style="font-size:10px;color:var(--text-dim);">X未設定</span>'}
            </h4>
            <div class="group-memo">${group.memo || 'メモなし'}</div>
          </div>
        </div>
        <div class="group-actions-right">
          <button class="btn-icon-sm btn-edit-grp" title="編集">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </button>
          <button class="btn-icon-sm btn-del-grp" title="削除">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        </div>
      `;

      card.querySelector('.btn-edit-grp').addEventListener('click', () => {
        this.openGroupModal(group);
      });

      card.querySelector('.btn-del-grp').addEventListener('click', () => {
        if (confirm(`「${group.name}」を推しリストから削除しますか？`)) {
          this.groups = this.groups.filter(g => g.id !== group.id);
          this.saveGroups(`グループ削除: ${group.name}`, { deletedGroupIds: [group.id] });
          this.render();
          this.showToast('グループを削除しました');
        }
      });

      this.groupsListContainer.appendChild(card);
    });

    this.updateQuickSearchPills?.();
  }

  // ==========================================
  // 5. Notice Text Parser (X告知 / TIGETコピペ)
  // ==========================================
  populateImportTargetSelector(preferredEventId = '') {
    const sel = this.importTargetEventSelect || document.getElementById('importTargetEventSelect');
    if (!sel) return;
    const prevVal = preferredEventId || sel.value || '';
    sel.innerHTML = '<option value="">＋ 新規イベントとして登録</option>';

    const sorted = [...this.events].sort((a, b) => this.compareEventsByDateAndStartTime(a, b, 'asc'));
    sorted.forEach(ev => {
      const opt = document.createElement('option');
      opt.value = ev.id;
      const d = (ev.date || '').slice(5);
      opt.textContent = `${d} 『${ev.title}』`;
      sel.appendChild(opt);
    });

    if (prevVal && sorted.some(e => e.id === prevVal)) {
      sel.value = prevVal;
    }
  }

  handleParseNotice() {
    const text = this.importRawText.value.trim();
    if (!text) {
      this.showToast('告知テキストを入力してください');
      return;
    }

    const parsed = this.parseNoticeText(text);
    this.pendingParsedEvent = parsed;

    // Display preview
    this.parseResultPreview.classList.remove('hidden');
    this.populateImportTargetSelector();

    const matchedGroupNames = parsed.schedules.map(s => {
      const g = this.getGroup(s.groupId);
      if (!g) return '';
      const liveStr = s.liveStart ? `${s.liveStart}〜${s.liveEnd || ''}` : '時間未記載';
      const tokuStr = s.tokutenStart ? ` / 物販 ${s.tokutenStart}〜${s.tokutenEnd || ''}` : '';
      return `${g.name} (${liveStr}${tokuStr})`;
    }).filter(Boolean).join('、 ');

    this.parsePreviewContent.innerHTML = `
      <div class="preview-row">
        <span class="preview-label">イベント名:</span>
        <span class="preview-value">${parsed.title || '（タイトル不明）'}</span>
      </div>
      <div class="preview-row">
        <span class="preview-label">開催日:</span>
        <span class="preview-value">${parsed.dates && parsed.dates.length > 1 ? `${parsed.dates[0]} 〜 ${parsed.dates[parsed.dates.length - 1]} (${parsed.dates.length}日間)` : parsed.date}</span>
      </div>
      <div class="preview-row">
        <span class="preview-label">会場:</span>
        <span class="preview-value">${parsed.venue}</span>
      </div>
      <div class="preview-row">
        <span class="preview-label">OPEN/START:</span>
        <span class="preview-value">${parsed.openTime || '未定'} / ${parsed.startTime || '未定'}</span>
      </div>
      <div class="preview-row">
        <span class="preview-label">検出推し組:</span>
        <span class="preview-value" style="color:var(--accent-pink);">${matchedGroupNames || '該当なし（手動で選択可能）'}</span>
      </div>
    `;
  }

  expandDateRange(startIso, endIso, maxDays = 14) {
    if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(startIso)) return [];
    if (!endIso || !/^\d{4}-\d{2}-\d{2}$/.test(endIso) || endIso <= startIso) return [startIso];

    const [sy, sm, sd] = startIso.split('-').map(Number);
    const [ey, em, ed] = endIso.split('-').map(Number);
    const startMs = Date.UTC(sy, sm - 1, sd);
    const endMs = Date.UTC(ey, em - 1, ed);
    const diffDays = Math.round((endMs - startMs) / 86400000);
    if (diffDays <= 0 || diffDays + 1 > maxDays) return [startIso];

    const dates = [];
    for (let i = 0; i <= diffDays; i++) {
      dates.push(new Date(startMs + i * 86400000).toISOString().slice(0, 10));
    }
    return dates;
  }

  extractNoticeDates(raw) {
    const defaultYear = new Date().getFullYear();
    const toIso = (y, m, d) => {
      const yy = Number(y);
      const mm = Number(m);
      const dd = Number(d);
      if (!yy || mm < 1 || mm > 12 || dd < 1 || dd > 31) return '';
      return `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    };

    const extractFromLine = (line) => {
      const rangeRegex = /(?:(202\d)[年/.-])?(\d{1,2})[月/.-](\d{1,2})日?(?:\s*[\(（][^\)）]{1,4}[\)）])?\s*(?:〜|-)\s*(?:(202\d)[年/.-])?(?:(\d{1,2})[月/.-])?(\d{1,2})日?(?:\s*[\(（][^\)）]{1,4}[\)）])?/;
      const rm = line.match(rangeRegex);
      if (rm) {
        const sy = rm[1] ? Number(rm[1]) : defaultYear;
        const sm = Number(rm[2]);
        const sd = Number(rm[3]);
        let ey = rm[4] ? Number(rm[4]) : sy;
        const em = rm[5] ? Number(rm[5]) : sm;
        const ed = Number(rm[6]);
        if (!rm[4] && em < sm) ey += 1;
        const expanded = this.expandDateRange(toIso(sy, sm, sd), toIso(ey, em, ed), 14);
        if (expanded.length > 0) return expanded;
      }

      const anchorRegex = /(?:(202\d)[年/.-])?(\d{1,2})[月/.-](\d{1,2})日?(?:\s*[\(（][^\)）]{1,4}[\)）])?/;
      const am = line.match(anchorRegex);
      if (!am) return [];

      let curYear = am[1] ? Number(am[1]) : defaultYear;
      let curMonth = Number(am[2]);
      const firstIso = toIso(curYear, curMonth, am[3]);
      if (!firstIso) return [];

      const results = new Set([firstIso]);
      let rest = line.slice(am.index + am[0].length);
      const nextItemRegex = /^\s*[・,、&＆\/／]\s*(?:(202\d)[年/.-])?(?:(\d{1,2})[月/.-])?(\d{1,2})日?(?:\s*[\(（][^\)）]{1,4}[\)）])?/;
      while (results.size < 14) {
        const nm = rest.match(nextItemRegex);
        if (!nm) break;
        let y = nm[1] ? Number(nm[1]) : curYear;
        const m = nm[2] ? Number(nm[2]) : curMonth;
        const d = Number(nm[3]);
        if (!nm[1] && m < curMonth) y += 1;
        const iso = toIso(y, m, d);
        if (!iso) break;
        curYear = y;
        curMonth = m;
        results.add(iso);
        rest = rest.slice(nm[0].length);
      }
      return [...results].sort();
    };

    const nonSalesLines = (raw || '')
      .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/[〜～~–—ー]/g, '〜')
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !/販売|受付|抽選|申込|先行|一般発売|締切|入金|クラウドファンディング|カンパ/.test(l));

    let bestDates = [];
    for (const line of nonSalesLines) {
      const found = extractFromLine(line);
      if (found.length > bestDates.length) {
        bestDates = found;
        if (bestDates.length > 1) break;
      } else if (bestDates.length === 0 && found.length === 1) {
        bestDates = found;
      }
    }

    return {
      dates: bestDates.length > 0 ? bestDates : [this.getTodayStr()],
      hasDate: bestDates.length > 0
    };
  }

  parseNoticeText(raw) {
    const normRaw = (raw || '')
      .replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/：/g, ':')
      .replace(/[〜～ー–—~]/g, '-');
    const normLines = normRaw.split('\n').map(l => l.trim()).filter(Boolean);

    // 1. Title Extraction
    let hasTitle = false;
    let title = '対バンライブ (名称未定)';
    for (const line of normLines) {
      const bracketMatch = line.match(/[【『「]([^】』」]+)[】』」]/);
      if (bracketMatch && !/^(?:ライブ告知|出演情報|告知|タイテ|タイムテーブル|時間|会場|出演|チケット)$/.test(bracketMatch[1])) {
        title = bracketMatch[1];
        hasTitle = true;
        break;
      }
    }

    // 2. Date Extraction (single & multi-day ranges/lists, ignoring sales periods)
    const extractedDates = this.extractNoticeDates(raw);
    const dates = extractedDates.dates;
    const hasDate = extractedDates.hasDate;
    const date = dates[0];
    const endDate = dates.length > 1 ? dates[dates.length - 1] : '';

    // 3. Venue Extraction (会場：... or @...)
    let hasVenue = false;
    let venue = '都内ライブハウス';
    const venueMatch = normRaw.match(/(?:会場|場所|PLACE)[:\s]+([^\n\r]+)/i) || normRaw.match(/@([^\n\r\s]+)/);
    if (venueMatch) {
      hasVenue = true;
      venue = venueMatch[1].trim();
    }

    // 4. Open / Start extraction (no fake 12:00/12:30 defaults)
    let openTime = '';
    let startTime = '';
    const openMatch = normRaw.match(/(?:OPEN|開場)\s*[:]?\s*(\d{1,2}:\d{2})/i);
    const startMatch = normRaw.match(/(?:START|開演)\s*[:]?\s*(\d{1,2}:\d{2})/i);
    if (openMatch) openTime = this.normalizeTimeHHMM(openMatch[1]);
    if (startMatch) startTime = this.normalizeTimeHHMM(startMatch[1]);

    const extractTimesFromLine = (lineText, allowSingleWithoutKeyword = true) => {
      let cleaned = lineText
        .replace(/(?:OPEN|開場)\s*[:]?\s*\d{1,2}:\d{2}/gi, ' ')
        .replace(/(?:START|開演)\s*[:]?\s*\d{1,2}:\d{2}/gi, ' ');

      let tokutenStart = '';
      let tokutenEnd = '';
      const tokutenRegex = /(?:終演後|並行|前|後)?(?:特典会|物販|📸)\s*[:]?\s*(\d{1,2}:\d{2})(?:\s*-\s*(\d{1,2}:\d{2}))?/i;
      const tokMatch = cleaned.match(tokutenRegex);
      if (tokMatch) {
        tokutenStart = this.normalizeTimeHHMM(tokMatch[1]);
        tokutenEnd = tokMatch[2] ? this.normalizeTimeHHMM(tokMatch[2]) : '';
        cleaned = cleaned.replace(tokMatch[0], ' ');
      }

      let liveStart = '';
      let liveEnd = '';
      const rangeMatch = cleaned.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (rangeMatch) {
        liveStart = this.normalizeTimeHHMM(rangeMatch[1]);
        liveEnd = this.normalizeTimeHHMM(rangeMatch[2]);
      } else if (allowSingleWithoutKeyword || /(?:ライブ|LIVE|出演|🎤)/i.test(cleaned)) {
        const singleMatch = cleaned.match(/(\d{1,2}:\d{2})/);
        if (singleMatch) {
          liveStart = this.normalizeTimeHHMM(singleMatch[1]);
        }
      }

      return { liveStart, liveEnd, tokutenStart, tokutenEnd };
    };

    // 4.5 Ticket sales deadline extraction (前売締切 / 販売期間〜)
    let ticketDeadline = '';
    const inferDeadlineDateTime = (yearStr, monthStr, dayStr, timeStr) => {
      const mm = Number(monthStr);
      const dd = Number(dayStr);
      const [hStr, minStr] = (timeStr || '').split(':');
      const hh = Number(hStr);
      const min = Number(minStr);
      if (mm < 1 || mm > 12 || dd < 1 || dd > 31 || hh < 0 || hh > 23 || min < 0 || min > 59) return '';
      let yr = yearStr ? Number(yearStr) : Number((date || this.getTodayStr()).slice(0, 4));
      if (!yearStr && date) {
        const evM = Number(date.slice(5, 7));
        if (mm > evM + 2) yr -= 1;
      }
      return `${yr}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    };
    const explicitDl = normRaw.match(/(?:前売(?:販売)?締切|販売終了|受付終了|申込締切)[：:\s]*(?:(202\d)[年/.-])?(\d{1,2})[月/.-](\d{1,2})(?:日)?(?:\s*\([月火水木金土日]\))?\s*(\d{1,2}:\d{2})/);
    if (explicitDl) {
      ticketDeadline = inferDeadlineDateTime(explicitDl[1], explicitDl[2], explicitDl[3], explicitDl[4]);
    } else {
      const rangeDl = normRaw.match(/(?:販売期間|受付期間|前売(?:販売)?(?:期間|締切)|チケット販売)[^\n]{0,80}?[〜~～-]\s*(?:(202\d)[年/.-])?(\d{1,2})[月/.-](\d{1,2})(?:日)?(?:\s*\([月火水木金土日]\))?\s*(\d{1,2}:\d{2})/);
      if (rangeDl) {
        ticketDeadline = inferDeadlineDateTime(rangeDl[1], rangeDl[2], rangeDl[3], rangeDl[4]);
      }
    }

    // 5. Matched Groups & Taite extraction (single-line, multi-line, AND multiple slots per group!)
    const schedules = [];
    this.groups.forEach(group => {
      const regexes = this.getGroupRegexes(group.name);
      if (regexes.length === 0 || !regexes.some(r => r.test(normRaw))) return;

      const groupSlots = [];
      const pushOrMergeSlot = (slot) => {
        const hasAnyTime = Boolean(slot.liveStart || slot.liveEnd || slot.tokutenStart || slot.tokutenEnd);
        if (!hasAnyTime) return;
        const dup = groupSlots.find(s =>
          s.liveStart === slot.liveStart &&
          s.liveEnd === slot.liveEnd &&
          s.tokutenStart === slot.tokutenStart &&
          s.tokutenEnd === slot.tokutenEnd
        );
        if (dup) return;
        // If there is an existing slot missing tokutenStart and the new slot only has tokutenStart, merge into it
        if (!slot.liveStart && !slot.liveEnd && (slot.tokutenStart || slot.tokutenEnd)) {
          const waiting = groupSlots.find(s => !s.tokutenStart);
          if (waiting) {
            if (!waiting.tokutenStart) waiting.tokutenStart = slot.tokutenStart;
            if (!waiting.tokutenEnd) waiting.tokutenEnd = slot.tokutenEnd;
            return;
          }
        }
        groupSlots.push({ groupId: group.id, ...slot });
      };

      for (let i = 0; i < normLines.length; i++) {
        const line = normLines[i];
        if (!regexes.some(r => r.test(line))) continue;

        const matchingGroupsOnLine = this.groups.filter(g => this.getGroupRegexes(g.name).some(r => r.test(line)));
        const isLineupHeader = matchingGroupsOnLine.length >= 2 || /(?:^|\s)[■◆●]?\s*出演/i.test(line);

        let liveStart = '';
        let liveEnd = '';
        let tokutenStart = '';
        let tokutenEnd = '';

        const sameLineParsed = extractTimesFromLine(line, true);
        if (sameLineParsed.liveStart) liveStart = sameLineParsed.liveStart;
        if (sameLineParsed.liveEnd) liveEnd = sameLineParsed.liveEnd;
        if (sameLineParsed.tokutenStart) tokutenStart = sameLineParsed.tokutenStart;
        if (sameLineParsed.tokutenEnd) tokutenEnd = sameLineParsed.tokutenEnd;

        if (!isLineupHeader && (!liveStart || !tokutenStart)) {
          for (let j = i + 1; j <= Math.min(i + 3, normLines.length - 1); j++) {
            const nextLine = normLines[j];
            const hitsOtherGroup = this.groups.some(
              other => other.id !== group.id && this.getGroupRegexes(other.name).some(r => r.test(nextLine))
            );
            const hitsSameGroup = regexes.some(r => r.test(nextLine));
            if (hitsOtherGroup || hitsSameGroup) break;

            const subParsed = extractTimesFromLine(nextLine, false);
            if (!liveStart && subParsed.liveStart) {
              liveStart = subParsed.liveStart;
              liveEnd = subParsed.liveEnd;
            }
            if (!tokutenStart && subParsed.tokutenStart) {
              tokutenStart = subParsed.tokutenStart;
              tokutenEnd = subParsed.tokutenEnd;
            }
            if (liveStart && tokutenStart) break;
          }
        }

        pushOrMergeSlot({ liveStart, liveEnd, tokutenStart, tokutenEnd });
      }

      if (groupSlots.length > 0) {
        groupSlots.forEach(s => schedules.push(s));
      } else {
        schedules.push({
          groupId: group.id,
          liveStart: '',
          liveEnd: '',
          tokutenStart: '',
          tokutenEnd: ''
        });
      }
    });

    // Standalone times fallback (useful when pasting a solo live schedule without repeating group name)
    const standaloneTimes = { liveStart: '', liveEnd: '', tokutenStart: '', tokutenEnd: '' };
    for (const line of normLines) {
      const p = extractTimesFromLine(line, false);
      if (!standaloneTimes.liveStart && p.liveStart) {
        standaloneTimes.liveStart = p.liveStart;
        standaloneTimes.liveEnd = p.liveEnd;
      }
      if (!standaloneTimes.tokutenStart && p.tokutenStart) {
        standaloneTimes.tokutenStart = p.tokutenStart;
        standaloneTimes.tokutenEnd = p.tokutenEnd;
      }
    }

    return {
      id: 'ev-' + Date.now(),
      title,
      date,
      endDate,
      dates,
      venue,
      openTime,
      startTime,
      ticketDeadline,
      hasTitle,
      hasDate,
      hasVenue,
      status: 'considering',
      url: '',
      notes: '告知文より自動パース登録',
      schedules,
      standaloneTimes
    };
  }

  mergeParsedIntoEventObject(targetEvent, parsed, overwriteExisting = false, soloCheckedGroupId = null) {
    const hasVal = (v) => typeof v === 'string' && v.trim() !== '';
    const updatedEvent = {
      ...targetEvent,
      schedules: Array.isArray(targetEvent.schedules)
        ? targetEvent.schedules.map(s => ({ ...s }))
        : []
    };

    const conflicts = [];
    let appliedCount = 0;

    if (hasVal(parsed.openTime)) {
      if (hasVal(updatedEvent.openTime) && updatedEvent.openTime !== parsed.openTime) {
        conflicts.push(`開場(${updatedEvent.openTime})`);
        if (overwriteExisting) {
          updatedEvent.openTime = parsed.openTime;
          appliedCount++;
        }
      } else if (!hasVal(updatedEvent.openTime)) {
        updatedEvent.openTime = parsed.openTime;
        appliedCount++;
      }
    }

    if (hasVal(parsed.startTime)) {
      if (hasVal(updatedEvent.startTime) && updatedEvent.startTime !== parsed.startTime) {
        conflicts.push(`開演(${updatedEvent.startTime})`);
        if (overwriteExisting) {
          updatedEvent.startTime = parsed.startTime;
          appliedCount++;
        }
      } else if (!hasVal(updatedEvent.startTime)) {
        updatedEvent.startTime = parsed.startTime;
        appliedCount++;
      }
    }

    if (hasVal(parsed.ticketDeadline)) {
      const normDl = this.normalizeTicketDeadline(parsed.ticketDeadline);
      if (normDl) {
        if (hasVal(updatedEvent.ticketDeadline) && this.normalizeTicketDeadline(updatedEvent.ticketDeadline) !== normDl) {
          conflicts.push(`前売締切(${updatedEvent.ticketDeadline})`);
          if (overwriteExisting) {
            updatedEvent.ticketDeadline = normDl;
            appliedCount++;
          }
        } else if (!hasVal(updatedEvent.ticketDeadline)) {
          updatedEvent.ticketDeadline = normDl;
          appliedCount++;
        }
      }
    }

    let sourceSchedules = Array.isArray(parsed.schedules) ? parsed.schedules : [];
    if (
      sourceSchedules.length === 0 &&
      soloCheckedGroupId &&
      parsed.standaloneTimes &&
      (parsed.standaloneTimes.liveStart || parsed.standaloneTimes.liveEnd || parsed.standaloneTimes.tokutenStart || parsed.standaloneTimes.tokutenEnd)
    ) {
      sourceSchedules = [{ groupId: soloCheckedGroupId, ...parsed.standaloneTimes }];
    }

    const fieldLabels = {
      liveStart: '出番開始',
      liveEnd: '出番終了',
      tokutenStart: '特典会開始',
      tokutenEnd: '特典会終了'
    };

    // Match slots by `${groupId}__${occurrence}` so multiple slots per group stay distinct!
    const existingByGroupOcc = new Map();
    const exOccCounts = new Map();
    updatedEvent.schedules.forEach(s => {
      if (!s || !s.groupId) return;
      const occ = exOccCounts.get(s.groupId) || 0;
      exOccCounts.set(s.groupId, occ + 1);
      existingByGroupOcc.set(`${s.groupId}__${occ}`, s);
    });

    const srcOccCounts = new Map();
    const srcTotals = new Map();
    sourceSchedules.forEach(ps => {
      if (ps && ps.groupId) srcTotals.set(ps.groupId, (srcTotals.get(ps.groupId) || 0) + 1);
    });

    sourceSchedules.forEach(ps => {
      if (!ps || !ps.groupId) return;
      const occ = srcOccCounts.get(ps.groupId) || 0;
      srcOccCounts.set(ps.groupId, occ + 1);
      const key = `${ps.groupId}__${occ}`;

      const grp = this.getGroup(ps.groupId);
      const grpName = grp ? grp.name : ps.groupId;
      const occSuffix = (srcTotals.get(ps.groupId) > 1 || (exOccCounts.get(ps.groupId) || 0) > 1) ? `[${occ + 1}枠目]` : '';
      let existing = existingByGroupOcc.get(key);
      if (!existing) {
        existing = { groupId: ps.groupId, liveStart: '', liveEnd: '', tokutenStart: '', tokutenEnd: '' };
        if (hasVal(ps.stage)) existing.stage = ps.stage.trim();
        updatedEvent.schedules.push(existing);
        existingByGroupOcc.set(key, existing);
        appliedCount++;
      } else if (hasVal(ps.stage) && !hasVal(existing.stage)) {
        existing.stage = ps.stage.trim();
        appliedCount++;
      }

      ['liveStart', 'liveEnd', 'tokutenStart', 'tokutenEnd'].forEach(field => {
        if (!hasVal(ps[field])) return;
        if (hasVal(existing[field]) && existing[field] !== ps[field]) {
          conflicts.push(`${grpName}${occSuffix}の${fieldLabels[field]}(${existing[field]})`);
          if (overwriteExisting) {
            existing[field] = ps[field];
            appliedCount++;
          }
        } else if (!hasVal(existing[field])) {
          existing[field] = ps[field];
          appliedCount++;
        }
      });
    });

    updatedEvent.schedules = this.sortEventSchedules(updatedEvent.schedules);
    return { updatedEvent, conflicts, appliedCount };
  }

  applyPasteTextToEventForm() {
    const pasteEl = document.getElementById('evModalPasteText');
    const resultEl = document.getElementById('evModalPasteResult');
    if (!pasteEl) return;

    const text = pasteEl.value.trim();
    if (!text) {
      this.showToast('貼り付け欄に告知やタイテ文を入力してください');
      return;
    }

    const parsed = this.parseNoticeText(text);
    const evOpenEl = document.getElementById('evOpen');
    const evStartEl = document.getElementById('evStart');
    const evDeadlineEl = document.getElementById('evTicketDeadline');

    const checkedGroupIds = [];
    const currentSchedules = [];
    const cardEls = Array.from(document.querySelectorAll('#eventGroupsFormContainer .group-slot-input-card'));
    cardEls.forEach(card => {
      const gid = card.dataset.groupId;
      const chk = card.querySelector(`#chk_${gid}`);
      if (chk && chk.checked) {
        checkedGroupIds.push(gid);
        const blocks = Array.from(card.querySelectorAll('.slot-entry-block'));
        blocks.forEach(block => {
          const stage = block.querySelector('.inp-slot-stage')?.value.trim() || '';
          const slot = {
            groupId: gid,
            liveStart: block.querySelector('.inp-live-start')?.value || '',
            liveEnd: block.querySelector('.inp-live-end')?.value || '',
            tokutenStart: block.querySelector('.inp-toku-start')?.value || '',
            tokutenEnd: block.querySelector('.inp-toku-end')?.value || ''
          };
          if (stage) slot.stage = stage;
          currentSchedules.push(slot);
        });
      }
    });

    const soloCheckedGroupId = checkedGroupIds.length === 1 ? checkedGroupIds[0] : null;
    const currentFormState = {
      openTime: evOpenEl ? evOpenEl.value : '',
      startTime: evStartEl ? evStartEl.value : '',
      ticketDeadline: evDeadlineEl ? evDeadlineEl.value : '',
      schedules: currentSchedules
    };

    const preview = this.mergeParsedIntoEventObject(currentFormState, parsed, false, soloCheckedGroupId);
    let overwrite = false;
    if (preview.conflicts.length > 0) {
      overwrite = confirm(
        `既に入力済みの項目（${preview.conflicts.join('、')}）があります。\n既存の値を解析結果で上書きしますか？\n\n[OK] 既存の値も上書き\n[キャンセル] 空欄の枠だけ埋める（入力済みは保持）`
      );
    }

    const finalResult = this.mergeParsedIntoEventObject(currentFormState, parsed, overwrite, soloCheckedGroupId);
    const updated = finalResult.updatedEvent;

    if (evOpenEl) evOpenEl.value = updated.openTime || '';
    if (evStartEl) evStartEl.value = updated.startTime || '';
    if (evDeadlineEl && updated.ticketDeadline) evDeadlineEl.value = this.normalizeTicketDeadline(updated.ticketDeadline);

    // Group updated slots by groupId and render every slot into the card
    const slotsByGroup = new Map();
    updated.schedules.forEach(s => {
      if (!s || !s.groupId) return;
      if (!slotsByGroup.has(s.groupId)) slotsByGroup.set(s.groupId, []);
      slotsByGroup.get(s.groupId).push(s);
    });

    slotsByGroup.forEach((slotArr, gid) => {
      const card = document.querySelector(`#eventGroupsFormContainer .group-slot-input-card[data-group-id="${gid}"]`);
      if (!card) return;
      const chk = card.querySelector(`#chk_${gid}`);
      const listEl = card.querySelector('.group-slots-list');
      const addBtn = card.querySelector('.btn-add-group-slot');
      if (chk) chk.checked = true;
      if (listEl) {
        listEl.classList.remove('disabled');
        listEl.innerHTML = '';
        slotArr.forEach((s, idx) => {
          listEl.appendChild(this.createGroupSlotEntryElement(card, s, idx, slotArr.length));
        });
        this.refreshGroupSlotCardIndices(card);
      }
      if (addBtn) addBtn.disabled = false;
    });

    const matchedCount = updated.schedules.length;
    if (resultEl) {
      resultEl.textContent = finalResult.appliedCount > 0
        ? `✅ ${finalResult.appliedCount}箇所を反映しました（保存ボタンで確定）`
        : (matchedCount > 0 ? '⚠️ 時刻の更新箇所はありませんでした' : '⚠️ 登録グループや時刻を抽出できませんでした');
    }
    if (finalResult.appliedCount > 0) {
      this.showToast('タイテを編集枠に反映しました！（保存で確定します）', 'success');
    } else {
      this.showToast('新しく反映できる時刻が見つかりませんでした');
    }
  }

  // ==========================================
  // 6. Modals (Detail, Form)
  // ==========================================
  openEventDetailModal(eventId) {
    const event = this.events.find(e => e.id === eventId);
    if (!event) return;

    const overlap = this.calculateOverlap(event);
    const verdict = this.analyzeTaite(event);
    const isSolo = this.isSoloEvent(event);
    const deadlineInfo = this.getTicketDeadlineInfo(event);
    const sortedModalSchedules = this.sortEventSchedules(event.schedules || []);
    const shortConfModal = event.taiteUnannouncedConfirmedAt ? this.formatShortDate(event.taiteUnannouncedConfirmedAt) : '';
    const todayIso = this.getTodayStr();

    document.getElementById('modalEventTitle').textContent = event.title;

    const taiteCheckBarHtml = (verdict.status === 'unannounced' || event.taiteUnannouncedConfirmedAt)
      ? `
        <div class="taite-check-bar">
          <span>
            ${event.taiteUnannouncedConfirmedAt
              ? `📋 <strong>未公表確認済</strong>（${event.taiteUnannouncedConfirmedAt} 時点）`
              : `🔍 タイムテーブル未調査`}
          </span>
          <div class="taite-check-bar-actions">
            ${!event.taiteUnannouncedConfirmedAt
              ? `<button type="button" class="btn-mini-inline" id="btnMarkTaiteConfirmed">📋 未公表確認済にする（今日）</button>`
              : `
                ${event.taiteUnannouncedConfirmedAt < todayIso ? `<button type="button" class="btn-mini-inline" id="btnUpdateTaiteConfirmedToday">今日に更新</button>` : ''}
                <button type="button" class="btn-mini-inline" id="btnResetTaiteUninvestigated">未調査に戻す</button>
              `}
          </div>
        </div>
      `
      : '';

    const body = document.getElementById('modalEventBody');
    body.innerHTML = `
      <div style="margin-bottom:12px;">
        <div style="font-size:16px; font-weight:800; color:var(--accent-cyan); margin-bottom:4px;">
          📅 ${event.date} ＠ ${event.venue}
        </div>
        <div style="font-size:12px; color:var(--text-muted); margin-bottom: 6px;">
          OPEN ${event.openTime || '未定'} / START ${event.startTime || '未定'}
        </div>
        ${deadlineInfo ? `
          <div style="margin-bottom:8px;">
            <span class="${deadlineInfo.badgeClass}">${deadlineInfo.detailLabel}</span>
          </div>
        ` : ''}
        ${event.url ? `
          <a href="${event.url}" target="_blank" rel="noopener noreferrer" class="btn-ticket-hero">
            🎫 チケ発ページを開く (${event.site || 'チケット公式'}) ↗
          </a>
        ` : ''}
      </div>

      <div class="radar-summary-card" style="margin-bottom:10px;">
        <div style="font-size:13px; font-weight:800; color:#fff; margin-bottom:2px;">
          ${verdict.headline}
        </div>
        <div style="font-size:11px; color:var(--text-muted);">
          ${verdict.advice}
        </div>
      </div>

      ${taiteCheckBarHtml}

      <div style="margin-bottom:14px;">
        <h4 style="font-size:13px; font-weight:700; color:#fff; margin-bottom:8px;">出演推しグループ＆タイムテーブル</h4>
        <div class="event-groups-preview">
          ${sortedModalSchedules.map(s => {
            const grp = this.getGroup(s.groupId);
            if (!grp) return '';
            const slotTag = this.getScheduleDisplayTag(event, s, sortedModalSchedules);
            let liveLabel = shortConfModal ? `未公表確認済 (${shortConfModal})` : 'ライブ: 未調査';
            if (s.liveStart) {
              liveLabel = `ライブ: ${s.liveStart}〜${s.liveEnd || ''}`;
            } else if (isSolo && event.startTime) {
              liveLabel = `ライブ: ${event.startTime}〜 (START)`;
            }
            return `
              <div style="padding: 6px 0; border-bottom: 1px solid rgba(255,255,255,0.06);">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                  <span style="font-weight:700; color:#fff; display:flex; align-items:center; gap:6px; min-width:0;">
                    <span class="group-color-dot" style="background:${grp.color}"></span>
                    ${grp.name}
                    <span class="group-rank-badge rank-${grp.rank}">${grp.rank}</span>
                    ${slotTag ? `<span class="slot-stage-chip">${this.escapeHtmlAttr(slotTag)}</span>` : ''}
                  </span>
                  <span style="font-family:var(--font-mono); font-size:12px; color:var(--accent-cyan); white-space:nowrap;">
                    ${liveLabel}
                  </span>
                </div>
                ${s.tokutenStart ? `
                  <div style="font-size:11px; color:var(--text-dim); margin-top:2px; padding-left:14px;">
                    特典会: ${s.tokutenStart}〜${s.tokutenEnd || ''}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>

      ${event.notes ? `
        <div style="margin-bottom:14px;">
          <h4 style="font-size:12px; font-weight:700; color:var(--text-dim); margin-bottom:4px;">メモ</h4>
          <div style="font-size:12px; color:var(--text-main); background:var(--bg-card-subtle); padding:8px 10px; border-radius:8px;">
            ${event.notes}
          </div>
        </div>
      ` : ''}
    `;

    const btnMark = document.getElementById('btnMarkTaiteConfirmed');
    if (btnMark) {
      btnMark.addEventListener('click', () => {
        this.setEventTaiteConfirmed(event.id, this.getTodayStr());
        this.openEventDetailModal(event.id);
      });
    }
    const btnUpdateToday = document.getElementById('btnUpdateTaiteConfirmedToday');
    if (btnUpdateToday) {
      btnUpdateToday.addEventListener('click', () => {
        this.setEventTaiteConfirmed(event.id, this.getTodayStr());
        this.openEventDetailModal(event.id);
      });
    }
    const btnResetUninv = document.getElementById('btnResetTaiteUninvestigated');
    if (btnResetUninv) {
      btnResetUninv.addEventListener('click', () => {
        this.setEventTaiteConfirmed(event.id, '');
        this.openEventDetailModal(event.id);
      });
    }

    const footer = document.getElementById('modalEventFooter');
    footer.innerHTML = `
      ${event.url ? `<a href="${event.url}" target="_blank" rel="noopener noreferrer" class="btn-ticket-link" style="padding:7px 12px; font-size:12px; text-decoration:none;">🎫 チケ発 ↗</a>` : ''}
      <button class="btn-outline" id="btnPasteToEventDetail">📋 タイテ貼付</button>
      <button class="btn-outline" id="btnEditEventDetail">編集する</button>
      <button class="btn-primary" id="btnJumpToVerdict">タイテ判定で見る</button>
    `;

    document.getElementById('btnPasteToEventDetail').addEventListener('click', () => {
      this.closeModal('modalEventDetail');
      this.openEventFormModal(event, { focusPaste: true });
    });

    document.getElementById('btnEditEventDetail').addEventListener('click', () => {
      this.closeModal('modalEventDetail');
      this.openEventFormModal(event);
    });

    document.getElementById('btnJumpToVerdict').addEventListener('click', () => {
      this.closeModal('modalEventDetail');
      this.switchView('viewVerdict');
      this.taiteEventSelect.value = event.id;
      this.renderTaiteVerdict(event.id);
    });

    this.openModal('modalEventDetail');
  }

  openGroupModal(group = null) {
    document.getElementById('modalGroupTitle').textContent = group ? '推しグループ編集' : '推しグループ登録';
    document.getElementById('groupEditId').value = group ? group.id : '';
    document.getElementById('groupName').value = group ? group.name : '';
    document.getElementById('groupTwitter').value = group ? (group.twitter || '') : '';
    document.getElementById('groupColor').value = group ? group.color : '#ff2a85';
    document.getElementById('colorHexLabel').textContent = group ? group.color : '#ff2a85';
    document.getElementById('groupMemo').value = group ? (group.memo || '') : '';

    const rank = group ? group.rank : 'S';
    const radio = document.querySelector(`input[name="groupRank"][value="${rank}"]`);
    if (radio) radio.checked = true;

    this.openModal('modalGroupForm');
  }

  saveGroupFromForm() {
    const id = document.getElementById('groupEditId').value || ('grp-' + Date.now());
    const name = document.getElementById('groupName').value.trim();
    const twitter = document.getElementById('groupTwitter').value.trim().replace(/^@/, '');
    const rank = document.querySelector('input[name="groupRank"]:checked')?.value || 'A';
    const color = document.getElementById('groupColor').value;
    const memo = document.getElementById('groupMemo').value.trim();

    if (!name) return;

    const existingIndex = this.groups.findIndex(g => g.id === id);
    const newGroup = { id, name, twitter, rank, color, memo };

    if (existingIndex >= 0) {
      this.groups[existingIndex] = newGroup;
      this.showToast('グループを更新しました', 'pink');
    } else {
      this.groups.push(newGroup);
      this.showToast('グループを新しく登録しました！', 'pink');
    }

    this.saveGroups();
    this.closeModal('modalGroupForm');
    this.render();
  }

  createGroupSlotEntryElement(slotCard, slotData = {}, index = 0, totalCount = 1) {
    const block = document.createElement('div');
    block.className = 'slot-entry-block';
    block.innerHTML = `
      <div class="slot-entry-header">
        <span class="slot-entry-idx">${index + 1}枠目</span>
        <input type="text" class="inp-slot-stage" placeholder="ステージ/枠名 (任意)" value="${this.escapeHtmlAttr(slotData?.stage || '')}">
        <button type="button" class="btn-remove-group-slot" title="この枠を削除" style="${totalCount > 1 ? '' : 'display:none;'}">&times;</button>
      </div>
      <div class="slot-times-grid">
        <div class="sub-field">
          <label>出番 (開始)</label>
          <input type="time" class="inp-live-start" value="${slotData?.liveStart || ''}">
        </div>
        <div class="sub-field">
          <label>出番 (終了)</label>
          <input type="time" class="inp-live-end" value="${slotData?.liveEnd || ''}">
        </div>
        <div class="sub-field">
          <label>特典会 (開始)</label>
          <input type="time" class="inp-toku-start" value="${slotData?.tokutenStart || ''}">
        </div>
        <div class="sub-field">
          <label>特典会 (終了)</label>
          <input type="time" class="inp-toku-end" value="${slotData?.tokutenEnd || ''}">
        </div>
      </div>
    `;
    const btnRemove = block.querySelector('.btn-remove-group-slot');
    if (btnRemove) {
      btnRemove.addEventListener('click', () => {
        const listEl = slotCard.querySelector('.group-slots-list');
        if (!listEl || listEl.querySelectorAll('.slot-entry-block').length <= 1) return;
        block.remove();
        this.refreshGroupSlotCardIndices(slotCard);
      });
    }
    return block;
  }

  refreshGroupSlotCardIndices(slotCard) {
    const blocks = Array.from(slotCard.querySelectorAll('.slot-entry-block'));
    const multi = blocks.length > 1;
    blocks.forEach((b, idx) => {
      const idxEl = b.querySelector('.slot-entry-idx');
      if (idxEl) idxEl.textContent = `${idx + 1}枠目`;
      const remBtn = b.querySelector('.btn-remove-group-slot');
      if (remBtn) remBtn.style.display = multi ? '' : 'none';
    });
  }

  openEventFormModal(event = null, options = {}) {
    const isExisting = Boolean(event && event.id && this.events.some(e => e.id === event.id));
    document.getElementById('modalEventFormTitle').textContent = event ? 'イベント編集' : '新規イベント登録';
    document.getElementById('eventEditId').value = event ? event.id : '';
    document.getElementById('evTitle').value = event ? event.title : '';
    document.getElementById('evDate').value = event ? event.date : this.getTodayStr();
    const evEndDateEl = document.getElementById('evEndDate');
    if (evEndDateEl) {
      evEndDateEl.value = (event && !isExisting && event.endDate) ? event.endDate : '';
    }
    document.getElementById('evVenue').value = event ? event.venue : '';
    document.getElementById('evOpen').value = event ? (event.openTime || '') : '';
    document.getElementById('evStart').value = event ? (event.startTime || '') : '';
    const evDeadlineEl = document.getElementById('evTicketDeadline');
    if (evDeadlineEl) {
      evDeadlineEl.value = (event && event.ticketDeadline) ? this.normalizeTicketDeadline(event.ticketDeadline) : '';
    }
    const evTaiteConfEl = document.getElementById('evTaiteConfirmedAt');
    if (evTaiteConfEl) {
      evTaiteConfEl.value = (event && event.taiteUnannouncedConfirmedAt) ? this.normalizeDateStr(event.taiteUnannouncedConfirmedAt) : '';
    }
    document.getElementById('evUrl').value = event ? (event.url || '') : '';
    document.getElementById('evNotes').value = event ? (event.notes || '') : '';

    const modalPasteText = document.getElementById('evModalPasteText');
    const modalPasteResult = document.getElementById('evModalPasteResult');
    if (modalPasteText) modalPasteText.value = '';
    if (modalPasteResult) modalPasteResult.textContent = '';

    const status = event ? event.status : 'considering';
    const radio = document.querySelector(`input[name="evStatus"][value="${status}"]`);
    if (radio) radio.checked = true;

    // Render group slot selection inside form (supports MULTIPLE slots per group!)
    const container = document.getElementById('eventGroupsFormContainer');
    container.innerHTML = '';

    const existingSchedules = event ? (event.schedules || []) : [];
    const sortedSchedules = this.sortEventSchedules(existingSchedules);
    const schedulesByGroupId = new Map();
    sortedSchedules.forEach(s => {
      if (!s || !s.groupId) return;
      if (!schedulesByGroupId.has(s.groupId)) schedulesByGroupId.set(s.groupId, []);
      schedulesByGroupId.get(s.groupId).push(s);
    });

    // Display checked (performing) groups first in performance-time order, then unchecked groups
    const orderedGroups = [];
    const seenGroupIds = new Set();
    sortedSchedules.forEach(s => {
      const grp = this.getGroup(s.groupId);
      if (grp && !seenGroupIds.has(grp.id)) {
        seenGroupIds.add(grp.id);
        orderedGroups.push(grp);
      }
    });
    this.groups.forEach(grp => {
      if (!seenGroupIds.has(grp.id)) {
        seenGroupIds.add(grp.id);
        orderedGroups.push(grp);
      }
    });

    orderedGroups.forEach(grp => {
      const groupSlots = schedulesByGroupId.get(grp.id) || [];
      const isChecked = groupSlots.length > 0;
      const slotsToRender = isChecked ? groupSlots : [{ liveStart: '', liveEnd: '', tokutenStart: '', tokutenEnd: '' }];

      const slotCard = document.createElement('div');
      slotCard.className = 'group-slot-input-card';
      slotCard.dataset.groupId = grp.id;
      slotCard.innerHTML = `
        <div class="slot-toggle-row">
          <div class="slot-toggle-label">
            <input type="checkbox" id="chk_${grp.id}" value="${grp.id}" ${isChecked ? 'checked' : ''}>
            <label for="chk_${grp.id}" style="display:flex;align-items:center;gap:6px;cursor:pointer;margin-bottom:0;">
              <span class="group-color-dot" style="background:${grp.color}"></span>
              <strong>${grp.name}</strong>
              <span class="group-rank-badge rank-${grp.rank}">${grp.rank}</span>
            </label>
          </div>
          <button type="button" class="btn-add-group-slot" ${isChecked ? '' : 'disabled'}>＋ 枠を追加</button>
        </div>
        <div class="group-slots-list ${isChecked ? '' : 'disabled'}"></div>
      `;

      const listEl = slotCard.querySelector('.group-slots-list');
      slotsToRender.forEach((slotData, idx) => {
        listEl.appendChild(this.createGroupSlotEntryElement(slotCard, slotData, idx, slotsToRender.length));
      });
      this.refreshGroupSlotCardIndices(slotCard);

      const chk = slotCard.querySelector(`#chk_${grp.id}`);
      const addBtn = slotCard.querySelector('.btn-add-group-slot');
      chk.addEventListener('change', () => {
        if (chk.checked) {
          listEl.classList.remove('disabled');
          addBtn.disabled = false;
        } else {
          listEl.classList.add('disabled');
          addBtn.disabled = true;
        }
      });

      addBtn.addEventListener('click', () => {
        chk.checked = true;
        listEl.classList.remove('disabled');
        addBtn.disabled = false;
        const newBlock = this.createGroupSlotEntryElement(slotCard, {}, listEl.children.length, listEl.children.length + 1);
        listEl.appendChild(newBlock);
        this.refreshGroupSlotCardIndices(slotCard);
        const startInp = newBlock.querySelector('.inp-live-start');
        if (startInp) startInp.focus();
      });

      container.appendChild(slotCard);
    });

    this.openModal('modalEventForm');
    if (options.focusPaste && modalPasteText) {
      setTimeout(() => {
        modalPasteText.scrollIntoView({ behavior: 'smooth', block: 'center' });
        modalPasteText.focus();
      }, 150);
    }
  }

  saveEventFromForm() {
    const id = document.getElementById('eventEditId').value || ('ev-' + Date.now());
    const title = document.getElementById('evTitle').value.trim();
    const date = document.getElementById('evDate').value;
    const evEndDateEl = document.getElementById('evEndDate');
    const endDate = evEndDateEl ? evEndDateEl.value : '';
    const venue = document.getElementById('evVenue').value.trim();
    const openTime = document.getElementById('evOpen').value;
    const startTime = document.getElementById('evStart').value;
    const rawDeadline = document.getElementById('evTicketDeadline')?.value || '';
    const ticketDeadline = this.normalizeTicketDeadline(rawDeadline);
    let taiteUnannouncedConfirmedAt = document.getElementById('evTaiteConfirmedAt')?.value || '';
    const status = document.querySelector('input[name="evStatus"]:checked')?.value || 'considering';
    const url = document.getElementById('evUrl').value.trim();
    const notes = document.getElementById('evNotes').value.trim();

    // Gather ALL checked group slots (supports multiple slots per group!)
    const schedules = [];
    const cardEls = Array.from(document.querySelectorAll('#eventGroupsFormContainer .group-slot-input-card'));
    cardEls.forEach(card => {
      const gid = card.dataset.groupId;
      const chk = card.querySelector(`#chk_${gid}`);
      if (!chk || !chk.checked) return;
      const blocks = Array.from(card.querySelectorAll('.slot-entry-block'));
      blocks.forEach(block => {
        const stage = block.querySelector('.inp-slot-stage')?.value.trim() || '';
        const liveStart = block.querySelector('.inp-live-start')?.value || '';
        const liveEnd = block.querySelector('.inp-live-end')?.value || '';
        const tokutenStart = block.querySelector('.inp-toku-start')?.value || '';
        const tokutenEnd = block.querySelector('.inp-toku-end')?.value || '';
        const slot = {
          groupId: gid,
          liveStart,
          liveEnd,
          tokutenStart,
          tokutenEnd
        };
        if (stage) slot.stage = stage;
        schedules.push(slot);
      });
    });

    const sortedSchedules = this.sortEventSchedules(schedules);
    const hasAnyTime = sortedSchedules.some(s => s.liveStart || s.tokutenStart);
    if (hasAnyTime) {
      // Automatically clear unannounced confirmation once timetable times are entered
      taiteUnannouncedConfirmedAt = '';
    }

    const existingIndex = this.events.findIndex(e => e.id === id);
    const syncOpts = {};
    if (existingIndex >= 0) {
      const prevEv = this.events[existingIndex];
      if (prevEv.ticketDeadline && !ticketDeadline) {
        syncOpts.clearTicketDeadlineEventIds = [id];
      }
      if (prevEv.taiteUnannouncedConfirmedAt && !taiteUnannouncedConfirmedAt) {
        syncOpts.clearTaiteConfirmedEventIds = [id];
      }
    }

    const expandedDates = (endDate && endDate > date) ? this.expandDateRange(date, endDate, 14) : [date];
    const hasDayLabel = /day\s*\d|日目/i.test(title);

    if (expandedDates.length > 1) {
      let createdCount = 0;
      expandedDates.forEach((isoDate, idx) => {
        const dayTitle = hasDayLabel ? title : `${title} (Day${idx + 1})`;
        if (idx === 0 && existingIndex >= 0) {
          this.events[existingIndex] = {
            ...this.events[existingIndex],
            id,
            title: dayTitle,
            date: isoDate,
            venue,
            openTime,
            startTime,
            ticketDeadline,
            taiteUnannouncedConfirmedAt,
            status,
            url,
            notes,
            schedules: sortedSchedules.map(s => ({ ...s }))
          };
          return;
        }
        const dup = this.events.some(e =>
          (e.url && url && e.url === url && this.normalizeDateStr(e.date) === isoDate) ||
          (e.title === dayTitle && this.normalizeDateStr(e.date) === isoDate)
        );
        if (!dup) {
          this.events.unshift({
            id: (existingIndex < 0 && idx === 0) ? id : `${id}-${isoDate}`,
            title: dayTitle,
            date: isoDate,
            venue,
            openTime,
            startTime,
            ticketDeadline,
            taiteUnannouncedConfirmedAt,
            status,
            url,
            notes,
            schedules: sortedSchedules.map(s => ({ ...s }))
          });
          createdCount++;
        }
      });
      this.events.sort((a, b) => this.compareEventsByDateAndStartTime(a, b, 'asc'));
      this.showToast(`複数日イベント（${existingIndex >= 0 ? `追加${createdCount}件` : `${expandedDates.length}日分`}）を登録しました！`, 'success');
    } else {
      const newEvent = {
        ...(existingIndex >= 0 ? this.events[existingIndex] : {}),
        id,
        title,
        date,
        venue,
        openTime,
        startTime,
        ticketDeadline,
        taiteUnannouncedConfirmedAt,
        status,
        url,
        notes,
        schedules: sortedSchedules
      };
      if (existingIndex >= 0) {
        this.events[existingIndex] = newEvent;
        this.showToast('イベントを更新しました', 'success');
      } else {
        this.events.unshift(newEvent);
        this.showToast('イベントを新規追加しました！', 'success');
      }
    }

    this.saveEvents('イベント更新', syncOpts);
    this.closeModal('modalEventForm');
    this.render();
  }
}

// Instantiate on DOMContentLoaded
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    window.idolApp = new IdolRadarApp();
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { IdolRadarApp, DEFAULT_GROUPS };
}
