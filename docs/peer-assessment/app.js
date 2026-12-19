(function () {
  "use strict";

  const CFG = window.PEER_ASSESSMENT_CONFIG;
  if (!CFG) {
    document.getElementById("app-root").innerHTML =
      '<div class="alert alert-danger">Konfigurasi (config.js) gagal dimuat.</div>';
    return;
  }

  const STORAGE_KEY = "peer_assessment_mfrm_draft_v6";
  const TOKEN_STORAGE_KEY = "peer_assessment_mfrm_idtoken_v3";

  // Theme & accent controls (synced with rahmuldam.github.io)
  (function initThemeAndAccent() {
    const root = document.documentElement;
    const palettes = [
      { name: "biru", color: "#4582ec" },
      { name: "teal", color: "#148a8a" },
      { name: "ungu", color: "#7652b5" },
      { name: "jingga", color: "#c66722" },
      { name: "merah", color: "#e11d48" }
    ];
    const themeKey = "rahmuldam-theme";
    const accentKey = "rahmuldam-accent-index";

    function preferredTheme() {
      try {
        const saved = localStorage.getItem(themeKey);
        if (saved === "light" || saved === "dark") return saved;
      } catch (_) {}
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }

    function savedAccentIndex() {
      try {
        const idx = Number(localStorage.getItem(accentKey));
        if (Number.isInteger(idx) && idx >= 0 && idx < palettes.length) return idx;
      } catch (_) {}
      return 0;
    }

    function applyTheme(theme) {
      root.setAttribute("data-rahmuldam-theme", theme);
      try {
        localStorage.setItem(themeKey, theme);
      } catch (_) {}
      const btn = document.getElementById("rahmuldam-theme-toggle");
      if (btn) {
        const dark = theme === "dark";
        btn.textContent = dark ? "\u2600" : "\u263E";
        btn.setAttribute("aria-label", dark ? "Gunakan mode terang" : "Gunakan mode gelap");
        btn.setAttribute("title", dark ? "Gunakan mode terang" : "Gunakan mode gelap");
      }
    }

    function applyAccent(idx) {
      const pal = palettes[idx] || palettes[0];
      root.style.setProperty("--accent-color", pal.color);
      root.setAttribute("data-rahmuldam-accent", pal.name);
      try {
        localStorage.setItem(accentKey, String(idx));
      } catch (_) {}
      const picker = document.getElementById("rahmuldam-accent-picker");
      if (picker) {
        picker.style.backgroundColor = pal.color;
        picker.setAttribute(
          "aria-label",
          "Warna aksen aktif: " + pal.name + ". Klik untuk mengganti."
        );
        picker.setAttribute("title", "Warna aksen: " + pal.name);
      }
    }

    let accentIdx = savedAccentIndex();
    applyTheme(preferredTheme());
    applyAccent(accentIdx);

    const accentBtn = document.getElementById("rahmuldam-accent-picker");
    if (accentBtn) {
      accentBtn.addEventListener("click", () => {
        accentIdx = (accentIdx + 1) % palettes.length;
        applyAccent(accentIdx);
        if (typeof render === "function" && typeof appRoot !== "undefined" && appRoot) {
          render();
        }
      });
    }
    const themeBtn = document.getElementById("rahmuldam-theme-toggle");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const cur = root.getAttribute("data-rahmuldam-theme") || "light";
        applyTheme(cur === "dark" ? "light" : "dark");
      });
    }
  })();

  // Application state
  let state = createEmptyState();
  let googleIdToken = loadSessionToken();
  let steps = [];
  let currentStepIndex = 0;
  let isVerifyingAccess = false;
  let verifyFeedback = null; // { type: 'danger'|'warning', message: string }
  let isSubmitting = false;
  let needsReauth = false;
  let storyCollapsed = false;
  let submittedReceipt = null;
  let gisWaitTimer = null;
  let lastRenderedKey = "";
  let vigRefCollapsed = true;
  let vigRefActiveTab = "";
  let barsExpandAll = false;
  let vigCsaStageIdx = 0;
  let vigCsaListMode = false;
  let csaStageIdx = 0;
  let csaListMode = false;
  const deckState = {};
  const barsFocusState = {};
  let activeTimerBucket = null;
  let activeTimerStartedAt = 0;

  const CSA_PALETTE = [
    "#3b82f6",
    "#10b981",
    "#f59e0b",
    "#8b5cf6",
    "#ec4899",
    "#06b6d4"
  ];

  const MEMBER_COLOR_POOL = [
    { group: "teal", color: "#10b981" },
    { group: "jingga", color: "#f59e0b" },
    { group: "merah", color: "#e11d48" },
    { group: "biru", color: "#3b82f6" },
    { group: "ungu", color: "#8b5cf6" },
    { group: "cyan", color: "#0891b2" },
    { group: "merah", color: "#db2777" }
  ];

  function getSelfColor() {
    return "var(--accent-color)";
  }

  function getPeerColor(peerName) {
    const peers = getPeerNames();
    const idx = Math.max(0, peers.indexOf(peerName));
    const activeAccent = document.documentElement.getAttribute("data-rahmuldam-accent") || "biru";
    const filtered = MEMBER_COLOR_POOL.filter((item) => item.group !== activeAccent);
    const pool = filtered.length > 0 ? filtered : MEMBER_COLOR_POOL;
    return pool[idx % pool.length].color;
  }

  function getMemberColor(name) {
    if (name && state.raterName && name === state.raterName) {
      return getSelfColor();
    }
    return getPeerColor(name);
  }

  function getVignetteColor(vigId, cls) {
    const vignettes = getClassVignettes(cls);
    const idx = Math.max(0, vignettes.findIndex((v) => v.id === vigId));
    const colors = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6"];
    return colors[idx % colors.length];
  }

  function createEmptyPhaseDurations() {
    return {
      vig_bars: 0,
      vig_csa: 0,
      vig_mfdpm: 0,
      kel_bars: 0,
      kel_csa: 0,
      kel_mfdpm: 0
    };
  }

  function createEmptyState() {
    return {
      classId: "",
      sectionId: "",
      accessVerified: false,
      enteredAccessCode: "",
      userEmail: "",
      googleName: "",
      groupId: "",
      groupScale: "",
      raterName: "",
      peerNames: [],
      startedAt: "",
      blockOrder: "",
      maxUnlockedStepIndex: 0,
      commitmentChecked: false,
      researchConsent: "",
      courseFeedback: "",
      // ratings[targetId] = { B1: 0..3, ..., B8: 0..3 }
      ratings: {},
      // overallScores[targetId] = { kontribusi: 0..5, ... }
      overallScores: {},
      // itemNotes[peerName] = { B1: "...", ... }
      itemNotes: {},
      // diagnostics[peerName] = { alat_ukur_tesis: "Ya"|"Tidak", catatan_umum: "..." }
      diagnostics: {},
      // Attention checker responses (silent flags, never mixed into item/MF-DPM scores)
      attentionChecks: {
        ac1: null,
        ac1Note: "",
        ac2: null
      },
      // Vignette CSA (30 poin per klaster K1-K3, tanpa diri sendiri)
      vignetteCsaResponses: {},
      // Vignette MF-DPM (3 pasangan V1-V3 x 3 klaster K1-K3)
      vignetteMfdpmSignature: "",
      vignetteMfdpmPairs: [],
      vignetteMfdpmResponses: {},
      // MF-DPM pairwise comparison state (Kelompok nyata)
      mfdpmSignature: "",
      mfdpmPairs: [],
      mfdpmResponses: {},
      // CSA (Constant-Sum Allocation 10*Mg per item, Kelompok nyata)
      csaResponses: {},
      // Phase-level durations in ms
      phaseDurationsMs: createEmptyPhaseDurations()
    };
  }

  // DOM references
  const appRoot = document.getElementById("app-root");
  const progressWrapper = document.getElementById("progress-wrapper");
  const phasePills = document.getElementById("phase-pills");
  const btnResetDraft = document.getElementById("btn-reset-draft");

  // Helpers
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatLocalDateTime(isoStr) {
    if (!isoStr) return "-";
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleString("id-ID", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.round(Number(seconds) || 0));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    if (mins === 0) return `${rem} detik`;
    return `${mins} menit ${rem} detik`;
  }

  function getSelectedCourse() {
    return CFG.CLASSES.find((c) => c.id === state.classId) || null;
  }

  function getSelectedClass() {
    const course = getSelectedCourse();
    if (!course) return null;
    if (Array.isArray(course.sections) && course.sections.length > 0) {
      const sec = course.sections.find((s) => s.id === state.sectionId);
      if (!sec) return null;
      return Object.assign({}, course, sec, {
        id: `${course.id}:${sec.id}`,
        courseId: course.id,
        sectionId: sec.id,
        label: `${course.label} — ${sec.shortLabel || sec.id}`,
        fullLabel: `${course.label} — ${sec.label}`,
        active: Boolean(course.active && sec.active)
      });
    }
    return course;
  }

  function getClassItems(cls) {
    return cls && Array.isArray(cls.items) && cls.items.length > 0 ? cls.items : CFG.ITEMS;
  }

  function getClassVignettes(cls) {
    return cls && Array.isArray(cls.vignettes) && cls.vignettes.length > 0
      ? cls.vignettes
      : CFG.VIGNETTES;
  }

  function getClassVignetteContext(cls) {
    return cls && cls.vignetteContext != null ? cls.vignetteContext : CFG.VIGNETTE_CONTEXT;
  }

  function shouldAskThesisScale(cls) {
    return !cls || cls.askThesisScale !== false;
  }

  function getProjectLabel(cls) {
    return (cls && cls.projectLabel) || "proyek adaptasi alat ukur";
  }

  function getGroupDetailLabel(cls) {
    return (cls && cls.groupDetailLabel) || "Alat Ukur Kelompok";
  }

  function getItemRangeText(cls) {
    const items = getClassItems(cls);
    if (!items.length) return "B1–B8";
    return `${items[0].id}–${items[items.length - 1].id}`;
  }

  function getInitials(name) {
    const words = String(name || "")
      .trim()
      .replace(/[.,;:()]+/g, " ")
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return "?";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }

  function getCourseBadgeText(cls) {
    if (!cls) return "";
    const prog = cls.program ? `${cls.program} · ` : "";
    const sec = cls.shortLabel ? ` · ${cls.shortLabel}` : "";
    return `${prog}${cls.course || cls.label}${sec}`;
  }

  function svgIcon(name) {
    const common = 'class="intro-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (name === "info") {
      return `<svg ${common}><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
    }
    if (name === "list") {
      return `<svg ${common}><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>`;
    }
    if (name === "route") {
      return `<svg ${common}><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`;
    }
    if (name === "users") {
      return `<svg ${common}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
    }
    if (name === "shield") {
      return `<svg ${common}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`;
    }
    return "";
  }

  // === ARC UI MODULE 2 HELPER: SEGMENTED CONTROL INDICATOR ===
  function positionSegmentedIndicator(segEl) {
    if (!segEl) return;
    const indicator = segEl.querySelector(".arc-seg-indicator");
    const activeBtn = segEl.querySelector('.arc-seg-btn[aria-pressed="true"], .arc-seg-btn[aria-selected="true"]');
    if (!indicator || !activeBtn) return;
    indicator.style.width = `${activeBtn.offsetWidth}px`;
    indicator.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
  }

  function initAllSegmentedControls() {
    requestAnimationFrame(() => {
      document.querySelectorAll(".arc-segmented").forEach(positionSegmentedIndicator);
    });
  }

  function getAc1PeerIndex(totalPeers) {
    return totalPeers >= 2 ? 2 : 1;
  }

  function getAc2PairIndex(totalPairs) {
    return Math.max(1, Math.ceil(totalPairs / 2));
  }

  function getAcChoice(key) {
    if (!state.attentionChecks || typeof state.attentionChecks !== "object") return null;
    const val = state.attentionChecks[key];
    return val === 0 || val === 1 || val === 2 || val === 3 ? val : null;
  }

  function setAcChoice(key, val) {
    if (!state.attentionChecks || typeof state.attentionChecks !== "object") {
      state.attentionChecks = { ac1: null, ac1Note: "", ac2: null };
    }
    state.attentionChecks[key] = val;
    saveDraft();
  }

  function getAc1Note() {
    if (!state.attentionChecks || typeof state.attentionChecks !== "object") return "";
    return String(state.attentionChecks.ac1Note || "");
  }

  function setAc1Note(text) {
    if (!state.attentionChecks || typeof state.attentionChecks !== "object") {
      state.attentionChecks = { ac1: null, ac1Note: "", ac2: null };
    }
    state.attentionChecks.ac1Note = text;
    saveDraft();
  }

  function isLiveAuthMode(cls) {
    return Boolean(
      cls &&
      String(cls.appsScriptUrl || "").trim() &&
      String(CFG.googleClientId || "").trim()
    );
  }

  function getPreviewGroups(cls) {
    if (!cls) return [];
    return cls.previewGroups || cls.groups || [];
  }

  function getSelectedPreviewGroup() {
    const cls = getSelectedClass();
    if (!cls) return null;
    return getPreviewGroups(cls).find((g) => g.id === state.groupId) || null;
  }

  function getGroupScaleText() {
    const cls = getSelectedClass();
    if (isLiveAuthMode(cls)) {
      return state.groupScale || "";
    }
    const grp = getSelectedPreviewGroup();
    return grp && grp.scale ? grp.scale : "";
  }

  function getPeerNames() {
    const cls = getSelectedClass();
    if (isLiveAuthMode(cls)) {
      return Array.isArray(state.peerNames) ? state.peerNames : [];
    }
    const grp = getSelectedPreviewGroup();
    if (!grp || !state.raterName) return [];
    return grp.members.filter((m) => m !== state.raterName);
  }

  function isMfdpmEnabled(cls) {
    return Boolean(cls && cls.mfdpm && cls.mfdpm.enabled);
  }

  function getMfdpmDimensions(cls) {
    if (!cls || !cls.mfdpm) return [];
    if (cls.mfdpm.dimensions === "all_items") {
      return getClassItems(cls).map((item) => ({
        id: item.id,
        title: item.title,
        plainTitle: item.plainTitle || item.title
      }));
    }
    return Array.isArray(cls.mfdpm.dimensions) ? cls.mfdpm.dimensions : [];
  }

  function simpleHash(str) {
    let h = 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h = (h * 31 + s.charCodeAt(i)) >>> 0;
    }
    return h;
  }

  function ensureMfdpmPairs(cls) {
    if (!isMfdpmEnabled(cls) || !state.raterName) {
      state.mfdpmSignature = "";
      state.mfdpmPairs = [];
      return;
    }
    const peers = getPeerNames();
    const includeSelf = Boolean(cls.mfdpm.includeSelf);
    const pool = includeSelf ? [state.raterName, ...peers] : [...peers];
    if (pool.length < 2) {
      state.mfdpmSignature = "";
      state.mfdpmPairs = [];
      return;
    }
    const sig = `${cls.id}|${includeSelf ? "self" : "noself"}|${state.raterName}|${pool.join(",")}`;
    if (state.mfdpmSignature === sig && Array.isArray(state.mfdpmPairs) && state.mfdpmPairs.length > 0) {
      return;
    }

    // Complete linking over pool with deterministic left-right counterbalancing
    const rawPairs = [];
    for (let i = 0; i < pool.length; i++) {
      for (let j = i + 1; j < pool.length; j++) {
        rawPairs.push([pool[i], pool[j]]);
      }
    }

    const seed = simpleHash(state.raterName);
    const leftCount = {};
    pool.forEach((m) => {
      leftCount[m] = 0;
    });

    const pairs = rawPairs.map((pair, idx) => {
      let a = pair[0];
      let b = pair[1];
      // Balance how often each member appears on left vs right, seeded by raterName
      const preferSwap =
        leftCount[a] > leftCount[b] ||
        (leftCount[a] === leftCount[b] && (seed + idx) % 2 === 1);
      if (preferSwap) {
        const tmp = a;
        a = b;
        b = tmp;
      }
      leftCount[a] += 1;

      let selfPos = "Bukan";
      if (a === state.raterName) selfPos = "Kiri";
      else if (b === state.raterName) selfPos = "Kanan";

      return {
        id: `P${idx + 1}`,
        left: a,
        right: b,
        selfPos: selfPos
      };
    });

    // Deterministic shuffle of pair presentation order so self-pairs aren't always first
    for (let k = pairs.length - 1; k > 0; k--) {
      const swapIdx = (seed + k * 7) % (k + 1);
      const t = pairs[k];
      pairs[k] = pairs[swapIdx];
      pairs[swapIdx] = t;
    }

    state.mfdpmSignature = sig;
    state.mfdpmPairs = pairs;
    state.mfdpmResponses = {};
  }

  function getMfdpmChoice(pairId, dimId) {
    if (!state.mfdpmResponses[pairId]) return null;
    const val = state.mfdpmResponses[pairId][dimId];
    return val === 0 || val === 1 || val === 2 || val === 3 ? val : null;
  }

  function setMfdpmChoice(pairId, dimId, catY) {
    if (!state.mfdpmResponses[pairId]) state.mfdpmResponses[pairId] = {};
    state.mfdpmResponses[pairId][dimId] = catY;
    saveDraft();
  }

  function isMfdpmPairComplete(pairId, cls, pairIndexInPhase, totalPairs) {
    const dims = getMfdpmDimensions(cls);
    const dimsOk = dims.every((d) => getMfdpmChoice(pairId, d.id) !== null);
    if (!dimsOk) return false;
    if (pairIndexInPhase && totalPairs && pairIndexInPhase === getAc2PairIndex(totalPairs)) {
      return getAcChoice("ac2") !== null;
    }
    return true;
  }

  // --- CSA (Constant-Sum Allocation 10*Mg per item) HELPERS ---
  function isCsaEnabled(cls) {
    return Boolean(cls && cls.csa && cls.csa.enabled);
  }

  function getCsaMembers() {
    if (!state.raterName) return [];
    return [state.raterName, ...getPeerNames()];
  }

  function getCsaTotalPoints(cls) {
    const perMember = (cls && cls.csa && Number(cls.csa.pointsPerMember)) || 10;
    return perMember * getCsaMembers().length;
  }

  function getCsaValue(itemId, memberName) {
    if (!state.csaResponses || !state.csaResponses[itemId]) return null;
    const raw = state.csaResponses[itemId][memberName];
    if (raw === null || raw === undefined || raw === "") return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  }

  function setCsaValue(itemId, memberName, val) {
    if (!state.csaResponses || typeof state.csaResponses !== "object") {
      state.csaResponses = {};
    }
    if (!state.csaResponses[itemId] || typeof state.csaResponses[itemId] !== "object") {
      state.csaResponses[itemId] = {};
    }
    if (val === null || val === undefined || val === "") {
      delete state.csaResponses[itemId][memberName];
    } else {
      state.csaResponses[itemId][memberName] = val;
    }
    saveDraft();
  }

  function evaluateCsaItem(itemId, cls) {
    const activeCls = cls || getSelectedClass();
    const members = getCsaMembers();
    const total = getCsaTotalPoints(activeCls);
    const allowEqualSplit = Boolean(activeCls && activeCls.csa && activeCls.csa.allowEqualSplit);

    let filledCount = 0;
    let sum = 0;
    const effectiveVals = [];
    members.forEach((m) => {
      const v = getCsaValue(itemId, m);
      if (v !== null) {
        filledCount += 1;
        sum += v;
        effectiveVals.push(v);
      } else {
        effectiveVals.push(0);
      }
    });

    const allFilled = filledCount === members.length;
    const zeroImpliedValid = filledCount > 0 && sum === total;
    const remaining = total - sum;
    const isEqualSplit =
      (allFilled || zeroImpliedValid) &&
      members.length >= 2 &&
      sum === total &&
      effectiveVals.every((v) => v === effectiveVals[0]);

    if (!allFilled && !zeroImpliedValid) {
      return {
        complete: false,
        sum,
        total,
        remaining,
        isEqualSplit: false,
        ok: false,
        message: `Isi angka untuk semua ${members.length} anggota (sisa ${remaining} dari ${total} poin).`
      };
    }
    if (sum !== total) {
      return {
        complete: true,
        sum,
        total,
        remaining,
        isEqualSplit: false,
        ok: false,
        message:
          remaining > 0
            ? `Jumlah poin masih kurang ${remaining} (saat ini ${sum}/${total}).`
            : `Jumlah poin melebihi batas sebanyak ${Math.abs(remaining)} (saat ini ${sum}/${total}).`
      };
    }
    if (!allowEqualSplit && isEqualSplit) {
      return {
        complete: true,
        sum,
        total,
        remaining: 0,
        isEqualSplit: true,
        ok: false,
        message: `Tidak boleh sama rata (${effectiveVals[0]} untuk semua anggota). Berikan perbedaan minimal 1 poin.`
      };
    }
    return {
      complete: true,
      sum,
      total,
      remaining: 0,
      isEqualSplit,
      ok: true,
      message: ""
    };
  }

  function isCsaAllComplete(cls) {
    const activeCls = cls || getSelectedClass();
    if (!isCsaEnabled(activeCls)) return true;
    return getClassItems(activeCls).every((item) => evaluateCsaItem(item.id, activeCls).ok);
  }

  // --- VIGNETTE CLUSTERS, VIGNETTE CSA, & VIGNETTE MF-DPM HELPERS ---
  function getVignetteClusters(cls) {
    if (cls && Array.isArray(cls.vignetteClusters) && cls.vignetteClusters.length > 0) {
      return cls.vignetteClusters;
    }
    if (cls && cls.mfdpm && Array.isArray(cls.mfdpm.dimensions) && cls.mfdpm.dimensions.length > 0) {
      return cls.mfdpm.dimensions;
    }
    return [
      { id: "K1", title: "Klaster 1 — Tahap Awal &amp; Persiapan", plainTitle: "Klaster 1 — Tahap Awal & Persiapan" },
      { id: "K2", title: "Klaster 2 — Pelaksanaan &amp; Pengolahan Data", plainTitle: "Klaster 2 — Pelaksanaan & Pengolahan Data" },
      { id: "K3", title: "Klaster 3 — Presentasi &amp; Pelaporan Akhir", plainTitle: "Klaster 3 — Presentasi & Pelaporan Akhir" }
    ];
  }

  function getVigMfdpmDimensions(cls) {
    const mfdpmDims = getMfdpmDimensions(cls);
    return mfdpmDims.length > 0 ? mfdpmDims : getVignetteClusters(cls);
  }

  function getVigCsaStages(cls) {
    if (cls && cls.mfdpm && cls.mfdpm.dimensions === "all_items") {
      return getClassItems(cls).map((item) => ({
        id: item.id,
        title: item.title,
        plainTitle: item.plainTitle || item.title
      }));
    }
    return getVignetteClusters(cls);
  }

  function getVigCsaTotalPoints(cls) {
    const vignettes = getClassVignettes(cls);
    const perMember = (cls && cls.csa && Number(cls.csa.pointsPerMember)) || 10;
    return perMember * vignettes.length;
  }

  function getVigCsaValue(clusterId, vigId) {
    if (!state.vignetteCsaResponses || !state.vignetteCsaResponses[clusterId]) return null;
    const raw = state.vignetteCsaResponses[clusterId][vigId];
    if (raw === null || raw === undefined || raw === "") return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  }

  function setVigCsaValue(clusterId, vigId, val) {
    if (!state.vignetteCsaResponses || typeof state.vignetteCsaResponses !== "object") {
      state.vignetteCsaResponses = {};
    }
    if (!state.vignetteCsaResponses[clusterId] || typeof state.vignetteCsaResponses[clusterId] !== "object") {
      state.vignetteCsaResponses[clusterId] = {};
    }
    if (val === null || val === undefined || val === "") {
      delete state.vignetteCsaResponses[clusterId][vigId];
    } else {
      state.vignetteCsaResponses[clusterId][vigId] = val;
    }
    saveDraft();
  }

  function evaluateVigCsaCluster(clusterId, cls) {
    const activeCls = cls || getSelectedClass();
    const vignettes = getClassVignettes(activeCls);
    const total = getVigCsaTotalPoints(activeCls);
    const allowEqualSplit = Boolean(activeCls && activeCls.csa && activeCls.csa.allowEqualSplit);

    let filledCount = 0;
    let sum = 0;
    const effectiveVals = [];
    vignettes.forEach((v) => {
      const val = getVigCsaValue(clusterId, v.id);
      if (val !== null) {
        filledCount += 1;
        sum += val;
        effectiveVals.push(val);
      } else {
        effectiveVals.push(0);
      }
    });

    const allFilled = filledCount === vignettes.length;
    const zeroImpliedValid = filledCount > 0 && sum === total;
    const remaining = total - sum;
    const isEqualSplit =
      (allFilled || zeroImpliedValid) &&
      vignettes.length >= 2 &&
      sum === total &&
      effectiveVals.every((v) => v === effectiveVals[0]);

    if (!allFilled && !zeroImpliedValid) {
      return {
        complete: false,
        sum,
        total,
        remaining,
        isEqualSplit: false,
        ok: false,
        message: `Isi angka untuk semua ${vignettes.length} tokoh kasus (sisa ${remaining} dari ${total} poin).`
      };
    }
    if (sum !== total) {
      return {
        complete: true,
        sum,
        total,
        remaining,
        isEqualSplit: false,
        ok: false,
        message:
          remaining > 0
            ? `Jumlah poin masih kurang ${remaining} (saat ini ${sum}/${total}).`
            : `Jumlah poin melebihi batas sebanyak ${Math.abs(remaining)} (saat ini ${sum}/${total}).`
      };
    }
    if (!allowEqualSplit && isEqualSplit) {
      return {
        complete: true,
        sum,
        total,
        remaining: 0,
        isEqualSplit: true,
        ok: false,
        message: `Tidak boleh sama rata (${effectiveVals[0]} untuk semua tokoh kasus). Berikan perbedaan minimal 1 poin.`
      };
    }
    return {
      complete: true,
      sum,
      total,
      remaining: 0,
      isEqualSplit,
      ok: true,
      message: ""
    };
  }

  function isVigCsaAllComplete(cls) {
    const activeCls = cls || getSelectedClass();
    if (!isCsaEnabled(activeCls)) return true;
    return getVigCsaStages(activeCls).every((cl) => evaluateVigCsaCluster(cl.id, activeCls).ok);
  }

  function ensureVignetteMfdpmPairs(cls) {
    if (!isMfdpmEnabled(cls) || !state.raterName) {
      state.vignetteMfdpmSignature = "";
      state.vignetteMfdpmPairs = [];
      return;
    }
    const vignettes = getClassVignettes(cls);
    if (vignettes.length < 2) {
      state.vignetteMfdpmSignature = "";
      state.vignetteMfdpmPairs = [];
      return;
    }
    const sig = `${cls.id}|vig|${state.raterName}|${vignettes.map((v) => v.id).join(",")}`;
    if (
      state.vignetteMfdpmSignature === sig &&
      Array.isArray(state.vignetteMfdpmPairs) &&
      state.vignetteMfdpmPairs.length > 0
    ) {
      return;
    }

    const rawPairs = [];
    for (let i = 0; i < vignettes.length; i++) {
      for (let j = i + 1; j < vignettes.length; j++) {
        rawPairs.push([vignettes[i], vignettes[j]]);
      }
    }

    const seed = simpleHash(state.raterName + "|vig");
    const leftCount = {};
    vignettes.forEach((v) => {
      leftCount[v.id] = 0;
    });

    const pairs = rawPairs.map((pair, idx) => {
      let a = pair[0];
      let b = pair[1];
      const preferSwap =
        leftCount[a.id] > leftCount[b.id] ||
        (leftCount[a.id] === leftCount[b.id] && (seed + idx) % 2 === 1);
      if (preferSwap) {
        const tmp = a;
        a = b;
        b = tmp;
      }
      leftCount[a.id] += 1;

      return {
        id: `VP${idx + 1}`,
        leftId: a.id,
        rightId: b.id,
        leftName: a.name,
        rightName: b.name
      };
    });

    for (let k = pairs.length - 1; k > 0; k--) {
      const swapIdx = (seed + k * 5) % (k + 1);
      const t = pairs[k];
      pairs[k] = pairs[swapIdx];
      pairs[swapIdx] = t;
    }

    state.vignetteMfdpmSignature = sig;
    state.vignetteMfdpmPairs = pairs;
    state.vignetteMfdpmResponses = {};
  }

  function getVigMfdpmChoice(pairId, dimId) {
    if (!state.vignetteMfdpmResponses || !state.vignetteMfdpmResponses[pairId]) return null;
    const val = state.vignetteMfdpmResponses[pairId][dimId];
    return val === 0 || val === 1 || val === 2 || val === 3 ? val : null;
  }

  function setVigMfdpmChoice(pairId, dimId, catY) {
    if (!state.vignetteMfdpmResponses || typeof state.vignetteMfdpmResponses !== "object") {
      state.vignetteMfdpmResponses = {};
    }
    if (!state.vignetteMfdpmResponses[pairId]) state.vignetteMfdpmResponses[pairId] = {};
    state.vignetteMfdpmResponses[pairId][dimId] = catY;
    saveDraft();
  }

  function isVigMfdpmPairComplete(pairId, cls) {
    return getVigMfdpmDimensions(cls).every((d) => getVigMfdpmChoice(pairId, d.id) !== null);
  }

  // --- 3-BLOCK COUNTERBALANCING & PHASE TIMER HELPERS ---
  function ensureBlockOrder(cls) {
    const mode = (cls && cls.counterbalanceMode) || "cyclic3";
    const orders =
      mode === "full6"
        ? ["ABC", "ACB", "BAC", "BCA", "CAB", "CBA"]
        : mode === "fixed"
        ? ["ABC"]
        : ["ABC", "BCA", "CAB"];
    const key = ((state.userEmail || state.raterName || "").toLowerCase()) + "|" + (cls ? cls.id : "");
    const idx = simpleHash(key) % orders.length;
    state.blockOrder = orders[idx];
    return state.blockOrder;
  }

  function getStepTimerBucket(step) {
    if (!step) return null;
    if (step.type === "vignette") return "vig_bars";
    if (step.type === "vignette_csa") return "vig_csa";
    if (step.type === "vignette_mfdpm") return "vig_mfdpm";
    if (step.type === "peer" || step.type === "self") return "kel_bars";
    if (step.type === "csa") return "kel_csa";
    if (step.type === "mfdpm") return "kel_mfdpm";
    return null;
  }

  function flushPhaseTimer() {
    if (!state.phaseDurationsMs || typeof state.phaseDurationsMs !== "object") {
      state.phaseDurationsMs = createEmptyPhaseDurations();
    }
    if (activeTimerBucket && activeTimerStartedAt > 0) {
      const elapsed = Math.max(0, Date.now() - activeTimerStartedAt);
      state.phaseDurationsMs[activeTimerBucket] =
        (Number(state.phaseDurationsMs[activeTimerBucket]) || 0) + elapsed;
    }
    activeTimerStartedAt = Date.now();
  }

  function syncPhaseTimer(step) {
    flushPhaseTimer();
    activeTimerBucket = getStepTimerBucket(step);
    activeTimerStartedAt = Date.now();
  }

  function goToStep(idx) {
    flushPhaseTimer();
    currentStepIndex = Math.max(0, Math.min(idx, steps.length - 1));
    state.maxUnlockedStepIndex = Math.max(Number(state.maxUnlockedStepIndex) || 0, currentStepIndex);
    saveDraft();
    render();
    scrollToTop();
  }

  function getBlockLabel(blockCode) {
    if (blockCode === "A") return "Rubrik Perilaku &amp; Bintang";
    if (blockCode === "B") return "Distribusi Poin Kelompok";
    if (blockCode === "C") return "Perbandingan Berpasangan 3 Poin";
    return "";
  }

  function getNextStepLabel(nextStep) {
    if (!nextStep) return "Lanjut &rarr;";
    if (nextStep.type === "review") return "Tinjau &amp; Kirim &rarr;";
    if (nextStep.type === "vignette_csa") return "Lanjut ke Distribusi Poin Kasus &rarr;";
    if (nextStep.type === "vignette_mfdpm") return "Lanjut ke Perbandingan Kasus &rarr;";
    if (nextStep.type === "group_intro") return "Lanjut ke Penilaian Anggota Kelompok Anda &rarr;";
    if (nextStep.type === "peer") return "Lanjut ke Rubrik Rekan &rarr;";
    if (nextStep.type === "self") return "Lanjut ke Penilaian Diri Sendiri &rarr;";
    if (nextStep.type === "csa") return "Lanjut ke Distribusi Poin Kelompok &rarr;";
    if (nextStep.type === "mfdpm") return "Lanjut ke Perbandingan Berpasangan &rarr;";
    return "Lanjut &rarr;";
  }

  function decodeMfdpmCategory(catY) {
    if (catY === 3) {
      return { poin_kiri: 3, poin_kanan: 0, kategori_y: 3, proses1_x: 1, proses2_z: 1 };
    }
    if (catY === 2) {
      return { poin_kiri: 2, poin_kanan: 1, kategori_y: 2, proses1_x: 1, proses2_z: 0 };
    }
    if (catY === 1) {
      return { poin_kiri: 1, poin_kanan: 2, kategori_y: 1, proses1_x: 0, proses2_z: 0 };
    }
    return { poin_kiri: 0, poin_kanan: 3, kategori_y: 0, proses1_x: 0, proses2_z: 1 };
  }

  function formatShortLabel(name, allMembers) {
    if (name === state.raterName) return "Anda";
    const rawFirst = String(name || "").trim().split(/\s+/)[0];
    const cleanFirst = rawFirst.replace(/[.,;:]+$/, "") || rawFirst;
    const dupCount = (allMembers || []).filter((m) => {
      if (m === state.raterName) return false;
      const f = String(m || "").trim().split(/\s+/)[0].replace(/[.,;:]+$/, "");
      return f === cleanFirst;
    }).length;
    return dupCount <= 1 ? cleanFirst : name;
  }

  function loadSessionToken() {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  function saveSessionToken(token) {
    googleIdToken = token || "";
    try {
      if (token) sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      else sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch (_) {
      // Ignore sessionStorage errors
    }
  }

  function decodeJwtPayload(token) {
    try {
      const parts = String(token || "").split(".");
      if (parts.length < 2) return null;
      let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      while (base64.length % 4) base64 += "=";
      const binStr = atob(base64);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i);
      }
      const jsonStr = new TextDecoder().decode(bytes);
      return JSON.parse(jsonStr);
    } catch (_) {
      return null;
    }
  }

  function mountGoogleSignInButton(containerId, onCredential) {
    if (gisWaitTimer) {
      clearInterval(gisWaitTimer);
      gisWaitTimer = null;
    }

    const tryMount = () => {
      const container = document.getElementById(containerId);
      if (!container) return true;
      if (window.google && window.google.accounts && window.google.accounts.id) {
        container.innerHTML = "";
        window.google.accounts.id.initialize({
          client_id: CFG.googleClientId,
          callback: (response) => {
            if (response && response.credential) {
              onCredential(response.credential);
            }
          }
        });
        window.google.accounts.id.renderButton(container, {
          theme: "outline",
          size: "large",
          text: "signin_with",
          shape: "rectangular",
          locale: "id"
        });
        return true;
      }
      return false;
    };

    if (tryMount()) return;

    const container = document.getElementById(containerId);
    if (container) {
      container.innerHTML =
        '<span class="form-hint" style="margin:0;">Memuat tombol masuk Google...</span>';
    }

    let attempts = 0;
    gisWaitTimer = setInterval(() => {
      attempts += 1;
      if (tryMount()) {
        clearInterval(gisWaitTimer);
        gisWaitTimer = null;
      } else if (attempts >= 32) {
        clearInterval(gisWaitTimer);
        gisWaitTimer = null;
        const el = document.getElementById(containerId);
        if (el) {
          el.innerHTML =
            '<div class="alert alert-danger" style="margin:0; width:100%;">Gagal memuat layanan masuk Google. Periksa koneksi internet Anda lalu muat ulang halaman.</div>';
        }
      }
    }, 250);
  }

  function buildSteps() {
    const cls = getSelectedClass();
    const vignettes = getClassVignettes(cls);
    const list = [
      { type: "identity", phase: "identity", label: "Identitas Penilai" },
      { type: "intro", phase: "intro", label: "Pengantar" }
    ];

    // 1. Fase Profil Kasus (urutan tetap, tanpa menilai diri sendiri)
    vignettes.forEach((v, idx) => {
      list.push({
        type: "vignette",
        phase: "vignette_all",
        targetId: v.id,
        vignette: v,
        indexInPhase: idx + 1,
        totalInPhase: vignettes.length,
        label: `Profil Kasus ${idx + 1} dari ${vignettes.length} (${v.name})`
      });
    });

    ensureVignetteMfdpmPairs(cls);
    if (isCsaEnabled(cls) && vignettes.length >= 2) {
      list.push({
        type: "vignette_csa",
        phase: "vignette_all",
        label: "Distribusi Poin Profil Kasus"
      });
    }
    if (isMfdpmEnabled(cls) && state.vignetteMfdpmPairs.length > 0) {
      state.vignetteMfdpmPairs.forEach((pair, idx) => {
        list.push({
          type: "vignette_mfdpm",
          phase: "vignette_all",
          pairId: pair.id,
          pair: pair,
          indexInPhase: idx + 1,
          totalInPhase: state.vignetteMfdpmPairs.length,
          label: `Perbandingan Profil Kasus ${idx + 1} dari ${state.vignetteMfdpmPairs.length}`
        });
      });
    }

    // 2. Halaman Transisi ke Penilaian Kelompok Nyata
    const blockOrder = ensureBlockOrder(cls);
    list.push({
      type: "group_intro",
      phase: "group_intro",
      label: "Transisi: Penilaian Anggota Kelompok Anda"
    });

    // 3. Fase Kelompok Nyata (3 blok counterbalanced: A = BARS+Bintang+Self, B = CSA, C = MF-DPM)
    const peers = getPeerNames();
    ensureMfdpmPairs(cls);

    blockOrder.split("").forEach((blk) => {
      if (blk === "A") {
        peers.forEach((peerName, idx) => {
          list.push({
            type: "peer",
            phase: "block_A",
            targetId: peerName,
            peerName: peerName,
            indexInPhase: idx + 1,
            totalInPhase: peers.length,
            label: `Penilaian Rekan ${idx + 1} dari ${peers.length}`
          });
        });
        if (state.raterName) {
          list.push({
            type: "self",
            phase: "block_A",
            targetId: state.raterName,
            label: "Penilaian Diri Sendiri"
          });
        }
      } else if (blk === "B") {
        if (isCsaEnabled(cls) && getCsaMembers().length >= 2) {
          list.push({
            type: "csa",
            phase: "block_B",
            label: "Distribusi Poin Kelompok"
          });
        }
      } else if (blk === "C") {
        if (isMfdpmEnabled(cls) && state.mfdpmPairs.length > 0) {
          state.mfdpmPairs.forEach((pair, idx) => {
            list.push({
              type: "mfdpm",
              phase: "block_C",
              pairId: pair.id,
              pair: pair,
              indexInPhase: idx + 1,
              totalInPhase: state.mfdpmPairs.length,
              label: `Perbandingan Berpasangan ${idx + 1} dari ${state.mfdpmPairs.length}`
            });
          });
        }
      }
    });

    list.push({ type: "review", phase: "review", label: "Tinjau & Kirim" });
    steps = list;
  }

  function saveDraft() {
    try {
      const payload = {
        state: state,
        currentStepIndex: currentStepIndex,
        savedAt: new Date().toISOString()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.state) return false;
      const course = CFG.CLASSES.find((c) => c.id === parsed.state.classId && c.active);
      if (!course) return false;
      state = Object.assign(createEmptyState(), parsed.state);
      if (state.researchConsent === true) state.researchConsent = "Ya";
      else if (state.researchConsent === false) state.researchConsent = "";
      const cls = getSelectedClass();
      if (!cls || !cls.active) {
        state = createEmptyState();
        return false;
      }

      if (!isLiveAuthMode(cls) && state.accessVerified) {
        const expected = String(cls.accessCode || "").trim().toLowerCase();
        const entered = String(state.enteredAccessCode || "").trim().toLowerCase();
        if (expected && entered !== expected) {
          state.accessVerified = false;
        }
      }

      buildSteps();
      currentStepIndex = Math.min(
        Math.max(0, Number(parsed.currentStepIndex) || 0),
        steps.length - 1
      );
      state.maxUnlockedStepIndex = Math.max(
        Number(parsed.state.maxUnlockedStepIndex) || 0,
        currentStepIndex
      );
      if (!state.accessVerified || !state.groupId || !state.raterName) {
        currentStepIndex = 0;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function clearDraft() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {
      // ignore
    }
  }

  function getRating(targetId, itemId) {
    if (!state.ratings[targetId]) return null;
    const val = state.ratings[targetId][itemId];
    return val === 0 || val === 1 || val === 2 || val === 3 ? val : null;
  }

  function setRating(targetId, itemId, score) {
    if (!state.ratings[targetId]) state.ratings[targetId] = {};
    state.ratings[targetId][itemId] = score;
    saveDraft();
  }

  function getAspectScore(targetId, aspectId) {
    const obj = state.overallScores[targetId];
    if (!obj || typeof obj !== "object") return null;
    const val = obj[aspectId];
    return Number.isInteger(val) && val >= 0 && val <= 5 ? val : null;
  }

  function setAspectScore(targetId, aspectId, score) {
    if (!state.overallScores[targetId] || typeof state.overallScores[targetId] !== "object") {
      state.overallScores[targetId] = {};
    }
    state.overallScores[targetId][aspectId] = score;
    saveDraft();
  }

  function areAllAspectsComplete(targetId) {
    return (CFG.GENERAL_ASPECTS || []).every(
      (asp) => getAspectScore(targetId, asp.id) !== null
    );
  }

  function getItemNote(peerName, itemId) {
    return (state.itemNotes[peerName] && state.itemNotes[peerName][itemId]) || "";
  }

  function setItemNote(peerName, itemId, text) {
    if (!state.itemNotes[peerName]) state.itemNotes[peerName] = {};
    state.itemNotes[peerName][itemId] = text;
    saveDraft();
  }

  function getDiagnostic(peerName) {
    return (
      state.diagnostics[peerName] || {
        alat_ukur_tesis: "",
        catatan_umum: ""
      }
    );
  }

  function setDiagnostic(peerName, field, value) {
    if (!state.diagnostics[peerName]) {
      state.diagnostics[peerName] = { alat_ukur_tesis: "", catatan_umum: "" };
    }
    state.diagnostics[peerName][field] = value;
    saveDraft();
  }

  function isTargetScoresComplete(targetId, cls) {
    const activeCls = cls || getSelectedClass();
    return (
      getClassItems(activeCls).every((item) => getRating(targetId, item.id) !== null) &&
      areAllAspectsComplete(targetId)
    );
  }

  function isPeerComplete(peerName, cls, indexInPhase, totalPeers) {
    const activeCls = cls || getSelectedClass();
    if (!isTargetScoresComplete(peerName, activeCls)) return false;
    const items = getClassItems(activeCls);
    if (!items.every((item) => getItemNote(peerName, item.id).trim().length > 0)) {
      return false;
    }
    if (shouldAskThesisScale(activeCls)) {
      const diag = getDiagnostic(peerName);
      if (diag.alat_ukur_tesis !== "Ya" && diag.alat_ukur_tesis !== "Tidak") {
        return false;
      }
    }
    if (indexInPhase && totalPeers && indexInPhase === getAc1PeerIndex(totalPeers)) {
      if (getAcChoice("ac1") === null || getAc1Note().trim().length === 0) return false;
    }
    return true;
  }

  function updateHeaderAndProgress() {
    const cls = getSelectedClass();
    document.getElementById("site-title").textContent = CFG.siteTitle;
    const subtitleEl = document.getElementById("site-subtitle");
    if (subtitleEl) subtitleEl.textContent = CFG.siteSubtitle || "";

    if (submittedReceipt) {
      progressWrapper.classList.add("hidden");
      btnResetDraft.classList.add("hidden");
      return;
    }

    const showReset = state.accessVerified || Boolean(googleIdToken) || currentStepIndex > 0;
    btnResetDraft.classList.toggle("hidden", !showReset);

    if (currentStepIndex === 0 && (!state.accessVerified || !state.raterName)) {
      progressWrapper.classList.add("hidden");
      return;
    }

    progressWrapper.classList.remove("hidden");
    const step = steps[currentStepIndex];

    const csaOn = isCsaEnabled(cls) && getCsaMembers().length >= 2;
    const mfdpmOn = isMfdpmEnabled(cls) && state.mfdpmPairs.length > 0;
    const blockOrder = ensureBlockOrder(cls);
    const pillDefs = [
      { phase: "identity", label: "Identitas" },
      { phase: "intro", label: "Pengantar" },
      { phase: "vignette_all", label: "Fiktif" }
    ];
    blockOrder.split("").forEach((blk) => {
      if (blk === "A") pillDefs.push({ phase: "block_A", label: "Rubrik & Bintang" });
      else if (blk === "B" && csaOn) pillDefs.push({ phase: "block_B", label: "Distribusi Poin" });
      else if (blk === "C" && mfdpmOn) pillDefs.push({ phase: "block_C", label: "Perbandingan" });
    });
    pillDefs.push({ phase: "review", label: "Kirim" });

    let currentPhase = step ? step.phase : "identity";
    if (currentPhase === "group_intro") {
      currentPhase = `block_${blockOrder[0] || "A"}`;
    }
    const maxUnlocked = Math.max(Number(state.maxUnlockedStepIndex) || 0, currentStepIndex);
    const activePhaseIdx = pillDefs.findIndex((p) => p.phase === currentPhase);
    phasePills.innerHTML = pillDefs
      .map((p, idx) => {
        const targetStepIdx = steps.findIndex((s) => s.phase === p.phase);
        const isUnlocked = targetStepIdx !== -1 && targetStepIdx <= maxUnlocked;
        let clsName = "stepper-node";
        let dotContent = String(idx + 1);
        if (idx === activePhaseIdx) {
          clsName += " active";
        } else if (idx < activePhaseIdx || isUnlocked) {
          clsName += " done";
          dotContent = "&#10003;";
        }
        if (isUnlocked && idx !== activePhaseIdx) {
          return `<li data-phase="${p.phase}" class="${clsName} is-clickable"><button type="button" class="stepper-btn" data-jump-step="${targetStepIdx}" title="Pindah ke ${escapeHtml(p.label)}"><span class="step-dot">${dotContent}</span><span class="step-label">${escapeHtml(p.label)}</span></button></li>`;
        }
        return `<li data-phase="${p.phase}" class="${clsName}"><div class="stepper-btn"><span class="step-dot">${dotContent}</span><span class="step-label">${escapeHtml(p.label)}</span></div></li>`;
      })
      .join("");

    phasePills.querySelectorAll("[data-jump-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        goToStep(Number(btn.dataset.jumpStep));
      });
    });
  }

  function scrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // =========================================================================
  // RENDERERS
  // =========================================================================

  function render() {
    if (gisWaitTimer) {
      clearInterval(gisWaitTimer);
      gisWaitTimer = null;
    }

    buildSteps();
    updateHeaderAndProgress();

    const step = steps[currentStepIndex];
    syncPhaseTimer(submittedReceipt ? null : step);
    const renderKey = submittedReceipt ? "success" : `${currentStepIndex}:${step ? step.type : ""}`;
    const shouldAnimate = renderKey !== lastRenderedKey;
    lastRenderedKey = renderKey;

    if (submittedReceipt) {
      renderSuccess();
    } else if (!step || step.type === "identity") {
      renderIdentityStep();
    } else if (step.type === "intro") {
      renderIntroStep();
    } else if (step.type === "vignette") {
      renderVignetteStep(step);
    } else if (step.type === "vignette_csa") {
      renderVignetteCsaStep();
    } else if (step.type === "vignette_mfdpm") {
      renderVignetteMfdpmStep(step);
    } else if (step.type === "group_intro") {
      renderGroupIntroStep();
    } else if (step.type === "peer") {
      renderPeerStep(step);
    } else if (step.type === "self") {
      renderSelfStep(step);
    } else if (step.type === "mfdpm") {
      renderMfdpmStep(step);
    } else if (step.type === "csa") {
      renderCsaStep();
    } else if (step.type === "review") {
      renderReviewStep();
    }

    formatNavButtons();

    if (shouldAnimate) {
      appRoot.classList.remove("step-enter");
      void appRoot.offsetWidth;
      appRoot.classList.add("step-enter");
    } else {
      appRoot.classList.remove("step-enter");
    }
  }

  function formatNavButtons() {
    appRoot.querySelectorAll(".actions-bar .btn-secondary, .actions-bar .btn-primary:not(#btn-submit)").forEach((btn) => {
      const txt = (btn.textContent || "").trim();
      if (txt.startsWith("\u2190")) {
        const rest = txt.slice(1).trim();
        btn.innerHTML = `<span class="nav-arrow" aria-hidden="true">&larr;</span><span class="nav-label">${escapeHtml(rest)}</span>`;
      } else if (txt.endsWith("\u2192")) {
        const rest = txt.slice(0, -1).trim();
        btn.innerHTML = `<span class="nav-label">${escapeHtml(rest)}</span><span class="nav-arrow" aria-hidden="true">&rarr;</span>`;
      }
    });
  }

  let customSelectDocBound = false;
  function closeAllCustomSelects(exceptWrap) {
    document.querySelectorAll(".custom-select.is-open").forEach((wrap) => {
      if (wrap === exceptWrap) return;
      wrap.classList.remove("is-open");
      const fg = wrap.closest(".form-group");
      if (fg) fg.classList.remove("has-open-select");
      const trig = wrap.querySelector(".custom-select-trigger");
      const menu = wrap.querySelector(".custom-select-menu");
      if (trig) trig.setAttribute("aria-expanded", "false");
      if (menu) menu.classList.add("hidden");
    });
  }

  function enhanceCustomSelect(selectEl) {
    if (!selectEl || selectEl.dataset.enhanced === "1") return;
    selectEl.dataset.enhanced = "1";
    selectEl.classList.add("sr-only-select");
    selectEl.tabIndex = -1;

    const wrap = document.createElement("div");
    wrap.className = "custom-select";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "custom-select-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    if (selectEl.disabled) trigger.disabled = true;

    const labelSpan = document.createElement("span");
    labelSpan.className = "custom-select-label";
    const selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
    labelSpan.textContent = selectedOpt ? selectedOpt.textContent : "";

    const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chevron.setAttribute("viewBox", "0 0 16 16");
    chevron.setAttribute("width", "14");
    chevron.setAttribute("height", "14");
    chevron.setAttribute("fill", "none");
    chevron.setAttribute("stroke", "currentColor");
    chevron.setAttribute("stroke-width", "1.8");
    chevron.setAttribute("stroke-linecap", "round");
    chevron.setAttribute("stroke-linejoin", "round");
    chevron.setAttribute("aria-hidden", "true");
    chevron.classList.add("custom-select-chevron");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M4 6l4 4 4-4");
    chevron.appendChild(path);

    trigger.appendChild(labelSpan);
    trigger.appendChild(chevron);

    const menu = document.createElement("div");
    menu.className = "custom-select-menu hidden";
    menu.setAttribute("role", "listbox");

    Array.from(selectEl.options).forEach((opt) => {
      const optBtn = document.createElement("button");
      optBtn.type = "button";
      optBtn.className = "custom-select-option";
      optBtn.setAttribute("role", "option");
      optBtn.dataset.value = opt.value;
      optBtn.textContent = opt.textContent;
      const isSel = opt.value === selectEl.value;
      optBtn.setAttribute("aria-selected", isSel ? "true" : "false");
      if (opt.disabled) optBtn.disabled = true;
      optBtn.addEventListener("click", () => {
        if (opt.disabled) return;
        const prev = selectEl.value;
        selectEl.value = opt.value;
        labelSpan.textContent = opt.textContent;
        menu.querySelectorAll(".custom-select-option").forEach((b) => {
          b.setAttribute("aria-selected", b === optBtn ? "true" : "false");
        });
        closeAllCustomSelects();
        trigger.focus();
        if (prev !== opt.value) {
          selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      menu.appendChild(optBtn);
    });

    const toggleMenu = (open) => {
      if (selectEl.disabled) return;
      const willOpen = typeof open === "boolean" ? open : !wrap.classList.contains("is-open");
      const fg = wrap.closest(".form-group");
      if (willOpen) {
        closeAllCustomSelects(wrap);
        wrap.classList.add("is-open");
        if (fg) fg.classList.add("has-open-select");
        menu.classList.remove("hidden");
        trigger.setAttribute("aria-expanded", "true");
      } else {
        wrap.classList.remove("is-open");
        if (fg) fg.classList.remove("has-open-select");
        menu.classList.add("hidden");
        trigger.setAttribute("aria-expanded", "false");
      }
    };

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMenu();
    });

    trigger.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!wrap.classList.contains("is-open")) toggleMenu(true);
        const opts = Array.from(menu.querySelectorAll(".custom-select-option:not(:disabled)"));
        if (!opts.length) return;
        const curIdx = opts.findIndex((b) => b.getAttribute("aria-selected") === "true");
        const nextIdx = e.key === "ArrowDown"
          ? (curIdx + 1) % opts.length
          : (curIdx - 1 + opts.length) % opts.length;
        opts[nextIdx].focus();
      } else if (e.key === "Escape") {
        toggleMenu(false);
      }
    });

    menu.addEventListener("keydown", (e) => {
      const opts = Array.from(menu.querySelectorAll(".custom-select-option:not(:disabled)"));
      const idx = opts.indexOf(document.activeElement);
      if (e.key === "ArrowDown" && opts.length) {
        e.preventDefault();
        opts[(idx + 1) % opts.length].focus();
      } else if (e.key === "ArrowUp" && opts.length) {
        e.preventDefault();
        opts[(idx - 1 + opts.length) % opts.length].focus();
      } else if (e.key === "Escape") {
        e.preventDefault();
        toggleMenu(false);
        trigger.focus();
      }
    });

    wrap.appendChild(trigger);
    wrap.appendChild(menu);
    selectEl.parentNode.insertBefore(wrap, selectEl.nextSibling);

    const assocLabel = selectEl.id ? document.querySelector(`label[for="${selectEl.id}"]`) : null;
    if (assocLabel) {
      if (!assocLabel.id) assocLabel.id = `${selectEl.id}-label`;
      trigger.setAttribute("aria-labelledby", assocLabel.id);
      assocLabel.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        trigger.focus();
        toggleMenu(true);
      });
    }

    if (!customSelectDocBound) {
      customSelectDocBound = true;
      document.addEventListener("click", (e) => {
        if (!e.target.closest(".custom-select")) closeAllCustomSelects();
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeAllCustomSelects();
      });
    }
  }

  // --- STEP 1: IDENTITY, GOOGLE SIGN-IN, & CLASS ACCESS ---
  function renderIdentityStep() {
    const course = getSelectedCourse();
    const hasSections = Boolean(course && Array.isArray(course.sections) && course.sections.length > 0);
    const cls = getSelectedClass();
    const liveAuth = isLiveAuthMode(cls);
    const peers = getPeerNames();
    const scaleText = getGroupScaleText();

    const classOptionsHtml = CFG.CLASSES.map((c) => {
      const suffix = c.active ? "" : " (Belum Dibuka)";
      const selected = c.id === state.classId ? "selected" : "";
      return `<option value="${escapeHtml(c.id)}" ${selected}>${escapeHtml(c.label + suffix)}</option>`;
    }).join("");

    const sectionOptionsHtml = hasSections
      ? course.sections
          .map((sec) => {
            const suffix = sec.active ? "" : " (Belum Dibuka)";
            const selected = sec.id === state.sectionId ? "selected" : "";
            return `<option value="${escapeHtml(sec.id)}" ${selected}>${escapeHtml(sec.label + suffix)}</option>`;
          })
          .join("")
      : "";

    let bodyHtml = `
      <section class="card hero-card identity-arena">
        <div class="identity-glow-layer" aria-hidden="true">
          <div class="identity-glow ig-1"></div>
          <div class="identity-glow ig-2"></div>
          <div class="identity-glow ig-3"></div>
          <div class="identity-glow ig-4"></div>
          <div class="identity-glow ig-5"></div>
          <div class="identity-glow ig-6"></div>
          <div class="identity-glow ig-7"></div>
          <div class="identity-glow ig-8"></div>
        </div>
        <h2>Pilih Kelas &amp; Identitas Penilai</h2>
        <p class="card-lead">
          ${
            !cls || liveAuth
              ? hasSections
                ? "Silakan pilih mata kuliah dan kelas, masuk menggunakan akun Google institusi Anda, lalu masukkan kode akses yang telah dibagikan untuk membuka formulir penilaian."
                : "Silakan pilih mata kuliah, masuk menggunakan akun Google institusi Anda, lalu masukkan kode akses yang telah dibagikan untuk membuka formulir penilaian."
              : "Mode Pratinjau Lokal: Pilih mata kuliah, masukkan kode akses dari dosen, lalu pilih kelompok dan nama contoh untuk melihat pratinjau alur formulir."
          }
        </p>

        <div class="form-group">
          <label for="select-class">Mata Kuliah</label>
          <select id="select-class" ${isVerifyingAccess ? "disabled" : ""}>
            <option value="">-- Pilih Mata Kuliah --</option>
            ${classOptionsHtml}
          </select>
        </div>

        ${
          hasSections
            ? `
              <div class="form-group">
                <label for="select-section">Kelas &amp; Dosen Pengampu</label>
                <select id="select-section" ${isVerifyingAccess ? "disabled" : ""}>
                  <option value="">-- Pilih Kelas --</option>
                  ${sectionOptionsHtml}
                </select>
              </div>
            `
            : ""
        }
    `;

    if (course && !course.active) {
      bodyHtml += `
        <div class="alert alert-warning">
          ${escapeHtml(course.inactiveMessage || "Formulir untuk mata kuliah ini sedang ditutup atau belum dibuka.")}
        </div>
      `;
    } else if (cls && !cls.active) {
      bodyHtml += `
        <div class="alert alert-warning">
          ${escapeHtml(cls.inactiveMessage || "Formulir untuk kelas ini sedang ditutup atau belum dibuka.")}
        </div>
      `;
    } else if (cls && cls.active && liveAuth) {
      // --- LIVE GOOGLE AUTHENTICATION MODE ---
      if (!googleIdToken) {
        bodyHtml += `
          <div class="google-signin-box">
            <p class="signin-title">Masuk dengan Akun Google Institusi</p>
            <div id="google-signin-btn" class="google-signin-btn-wrap"></div>
            <span class="form-hint">Gunakan akun Google institusi Anda (<code>@mail.unpad.ac.id</code>).</span>
          </div>
          ${
            verifyFeedback
              ? `<div class="alert alert-${escapeHtml(verifyFeedback.type)}">${escapeHtml(verifyFeedback.message)}</div>`
              : ""
          }
        `;
      } else {
        bodyHtml += `
          <div class="account-inline-strip">
            <div class="account-inline-info">
              <span class="account-dot" aria-hidden="true"></span>
              <span>Masuk sebagai <strong class="account-email">${escapeHtml(state.userEmail || "-")}</strong></span>
            </div>
            <button type="button" id="btn-switch-google" class="btn-inline-ghost" ${isVerifyingAccess ? "disabled" : ""}>
              Ganti Akun
            </button>
          </div>
        `;

        if (!state.accessVerified) {
          bodyHtml += `
            <div class="form-group">
              <label for="input-access-code">Kode Akses Kelas</label>
              <div class="access-row">
                <input
                  type="text"
                  id="input-access-code"
                  placeholder="Masukkan kode akses dari dosen"
                  autocomplete="off"
                  value="${escapeHtml(state.enteredAccessCode)}"
                  ${isVerifyingAccess ? "disabled" : ""}
                />
                <button type="button" id="btn-verify-live" class="btn btn-primary" ${isVerifyingAccess ? "disabled" : ""}>
                  ${
                    isVerifyingAccess
                      ? '<span class="spinner"></span> Memverifikasi...'
                      : "Verifikasi &amp; Buka Formulir"
                  }
                </button>
              </div>
              <span class="form-hint">Kode akses dibagikan oleh dosen pengampu mata kuliah untuk memastikan Anda masuk ke kelas yang tepat.</span>
            </div>
            ${
              verifyFeedback
                ? `<div class="alert alert-${escapeHtml(verifyFeedback.type)}">${escapeHtml(verifyFeedback.message)}</div>`
                : ""
            }
          `;
        } else {
          ensureMfdpmPairs(cls);
          bodyHtml += `
            <div class="identity-profile-block">
              <div class="identity-profile-head">
                <div class="target-avatar" aria-hidden="true">${escapeHtml(getInitials(state.raterName))}</div>
                <div>
                  <div class="identity-profile-name">${escapeHtml(state.raterName)}</div>
                  <div class="identity-profile-status"><span class="status-check-mark">&#10003;</span> Identitas &amp; kode akses terverifikasi</div>
                </div>
              </div>
              <dl class="identity-meta-list">
                <div class="identity-meta-row">
                  <dt>Kelompok</dt>
                  <dd>${escapeHtml(state.groupId)}</dd>
                </div>
                ${
                  scaleText
                    ? `
                      <div class="identity-meta-row">
                        <dt>${escapeHtml(getGroupDetailLabel(cls))}</dt>
                        <dd>${escapeHtml(scaleText)}</dd>
                      </div>
                    `
                    : ""
                }
              </dl>
            </div>
          `;
        }
      }
    } else if (cls && cls.active && !liveAuth) {
      // --- LOCAL PREVIEW MODE (when googleClientId or appsScriptUrl is empty) ---
      bodyHtml += `
        <div class="alert alert-warning">
          <strong>Mode Pratinjau Lokal:</strong> <code>googleClientId</code> atau <code>appsScriptUrl</code> belum diisi di <code>config.js</code>.
          Anda tetap dapat menguji seluruh alur formulir menggunakan data kelompok contoh di bawah ini.
        </div>
      `;

      if (!state.accessVerified) {
        bodyHtml += `
          <div class="form-group">
            <label for="input-access-code">Kode Akses Kelas</label>
            <div class="access-row">
              <input
                type="text"
                id="input-access-code"
                placeholder="Masukkan kode akses dari dosen"
                autocomplete="off"
                value="${escapeHtml(state.enteredAccessCode)}"
              />
              <button type="button" id="btn-verify-code" class="btn btn-primary">
                Buka Formulir
              </button>
            </div>
            <span class="form-hint">Kode akses bawaan pratinjau: <code>${escapeHtml(cls.accessCode)}</code></span>
            <div id="access-error" class="item-error-msg hidden"></div>
          </div>
        `;
      } else {
        const previewGroups = getPreviewGroups(cls);
        const grp = getSelectedPreviewGroup();
        const groupOptions = previewGroups
          .map(
            (g) =>
              `<option value="${escapeHtml(g.id)}" ${g.id === state.groupId ? "selected" : ""}>${escapeHtml(g.id)}</option>`
          )
          .join("");

        const memberOptions = grp
          ? grp.members
              .map(
                (m) =>
                  `<option value="${escapeHtml(m)}" ${m === state.raterName ? "selected" : ""}>${escapeHtml(m)}</option>`
              )
              .join("")
          : "";

        bodyHtml += `
          <div class="alert alert-success">
            Kode akses terverifikasi untuk <strong>${escapeHtml(cls.label)}</strong> (Mode Pratinjau Lokal).
          </div>

          <div class="form-group">
            <label for="select-group">Pilih Kelompok Contoh</label>
            <select id="select-group">
              <option value="">-- Pilih Kelompok --</option>
              ${groupOptions}
            </select>
          </div>
        `;

        if (grp) {
          bodyHtml += `
            ${
              grp.scale
                ? `<div class="context-box"><strong>${escapeHtml(getGroupDetailLabel(cls))}:</strong> ${escapeHtml(grp.scale)}</div>`
                : ""
            }
            <div class="form-group">
              <label for="select-rater">Pilih Nama Penilai Contoh</label>
              <select id="select-rater">
                <option value="">-- Pilih Nama --</option>
                ${memberOptions}
              </select>
            </div>
          `;
        }
      }
    }

    const canProceed =
      state.accessVerified &&
      Boolean(state.groupId) &&
      Boolean(state.raterName) &&
      (!liveAuth || Boolean(googleIdToken));

    bodyHtml += `
        <div class="actions-bar">
          <span></span>
          <button
            type="button"
            id="btn-to-intro"
            class="btn btn-primary"
            ${canProceed ? "" : "disabled"}
          >
            Lanjut ke Pengantar &rarr;
          </button>
        </div>
      </section>
    `;

    appRoot.innerHTML = bodyHtml;

    // Bind class selector
    const selectClass = document.getElementById("select-class");
    selectClass.addEventListener("change", (e) => {
      const newClassId = e.target.value;
      if (newClassId !== state.classId) {
        const keptEmail = state.userEmail;
        const keptGName = state.googleName;
        state = createEmptyState();
        state.classId = newClassId;
        if (googleIdToken) {
          state.userEmail = keptEmail;
          state.googleName = keptGName;
        }
        verifyFeedback = null;
        saveDraft();
        render();
      }
    });

    const selectSection = document.getElementById("select-section");
    if (selectSection) {
      selectSection.addEventListener("change", (e) => {
        const newSectionId = e.target.value;
        if (newSectionId !== state.sectionId) {
          const keptClassId = state.classId;
          const keptEmail = state.userEmail;
          const keptGName = state.googleName;
          state = createEmptyState();
          state.classId = keptClassId;
          state.sectionId = newSectionId;
          if (googleIdToken) {
            state.userEmail = keptEmail;
            state.googleName = keptGName;
          }
          verifyFeedback = null;
          saveDraft();
          render();
        }
      });
    }

    enhanceCustomSelect(selectClass);
    if (selectSection) enhanceCustomSelect(selectSection);

    // Live Google Sign-In events
    if (cls && cls.active && liveAuth) {
      if (!googleIdToken) {
        mountGoogleSignInButton("google-signin-btn", (credential) => {
          const decoded = decodeJwtPayload(credential);
          saveSessionToken(credential);
          state.userEmail = decoded && decoded.email ? String(decoded.email).trim() : "";
          state.googleName = decoded && decoded.name ? String(decoded.name).trim() : "";
          state.accessVerified = false;
          state.groupId = "";
          state.groupScale = "";
          state.raterName = "";
          state.peerNames = [];
          verifyFeedback = null;
          saveDraft();
          render();
        });
      } else {
        const btnSwitch = document.getElementById("btn-switch-google");
        if (btnSwitch) {
          btnSwitch.addEventListener("click", () => {
            if (isVerifyingAccess) return;
            if (window.google && window.google.accounts && window.google.accounts.id) {
              window.google.accounts.id.disableAutoSelect();
            }
            saveSessionToken("");
            const keptClass = state.classId;
            state = createEmptyState();
            state.classId = keptClass;
            verifyFeedback = null;
            clearDraft();
            render();
          });
        }

        const btnVerifyLive = document.getElementById("btn-verify-live");
        const inputCodeLive = document.getElementById("input-access-code");
        if (btnVerifyLive && inputCodeLive) {
          const runLiveVerify = async () => {
            if (isVerifyingAccess) return;
            const entered = inputCodeLive.value.trim();
            if (!entered) {
              verifyFeedback = { type: "danger", message: "Silakan masukkan kode akses kelas." };
              render();
              return;
            }
            state.enteredAccessCode = entered;
            isVerifyingAccess = true;
            verifyFeedback = null;
            render();

            try {
              const resp = await fetch(cls.appsScriptUrl, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({
                  action: "verify",
                  idToken: googleIdToken,
                  accessCode: entered,
                  classId: cls.id
                })
              });
              const rawText = await resp.text();
              let res;
              try {
                res = JSON.parse(rawText);
              } catch (_) {
                throw new Error("Respons server tidak dikenali. Periksa URL Web App Apps Script.");
              }

              isVerifyingAccess = false;

              if (res.status === "ok") {
                state.accessVerified = true;
                state.userEmail = res.email || state.userEmail;
                state.raterName = res.nama || "";
                state.groupId = res.kelompok || "";
                state.groupScale = res.skala || "";
                state.peerNames = Array.isArray(res.peers) ? res.peers : [];
                verifyFeedback = null;
                saveDraft();
                render();
                return;
              }

              if (res.status === "already_submitted") {
                verifyFeedback = {
                  type: "warning",
                  message:
                    res.message ||
                    "Penilaian atas akun ini sudah tercatat sebelumnya. Hubungi dosen jika ada kendala."
                };
                render();
                return;
              }

              if (res.status === "not_in_roster") {
                const detected = res.email || state.userEmail || "(tidak terbaca)";
                verifyFeedback = {
                  type: "danger",
                  message:
                    res.message ||
                    `Email ${detected} belum terdaftar di kelas ini. Pastikan login dengan akun @mail.unpad.ac.id atau hubungi dosen.`
                };
                render();
                return;
              }

              if (res.status === "invalid_token") {
                saveSessionToken("");
                state.userEmail = "";
                verifyFeedback = {
                  type: "danger",
                  message:
                    res.message ||
                    "Sesi login Google Anda tidak valid atau telah berakhir. Silakan masuk ulang."
                };
                render();
                return;
              }

              verifyFeedback = {
                type: "danger",
                message: res.message || "Verifikasi gagal. Periksa kembali kode akses kelas Anda."
              };
              render();
            } catch (err) {
              isVerifyingAccess = false;
              verifyFeedback = {
                type: "danger",
                message:
                  "Gagal terhubung ke server verifikasi. Periksa koneksi internet Anda lalu coba lagi. (" +
                  (err && err.message ? err.message : "Network error") +
                  ")"
              };
              render();
            }
          };

          btnVerifyLive.addEventListener("click", runLiveVerify);
          inputCodeLive.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              runLiveVerify();
            }
          });
        }
      }
    }

    // Local preview mode events
    if (cls && cls.active && !liveAuth) {
      const btnVerify = document.getElementById("btn-verify-code");
      const inputCode = document.getElementById("input-access-code");
      if (btnVerify && inputCode) {
        const verifyAction = () => {
          const entered = inputCode.value.trim();
          const expected = String(cls.accessCode || "").trim();
          const errEl = document.getElementById("access-error");
          if (!entered) {
            errEl.textContent = "Silakan masukkan kode akses kelas.";
            errEl.classList.remove("hidden");
            return;
          }
          if (entered.toLowerCase() !== expected.toLowerCase()) {
            errEl.textContent = "Kode akses tidak sesuai. Periksa kembali kode dari dosen.";
            errEl.classList.remove("hidden");
            return;
          }
          state.enteredAccessCode = entered;
          state.accessVerified = true;
          saveDraft();
          render();
        };
        btnVerify.addEventListener("click", verifyAction);
        inputCode.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            verifyAction();
          }
        });
      }

      const selectGroup = document.getElementById("select-group");
      if (selectGroup) {
        selectGroup.addEventListener("change", (e) => {
          if (e.target.value !== state.groupId) {
            state.groupId = e.target.value;
            state.raterName = "";
            saveDraft();
            render();
          }
        });
      }

      const selectRater = document.getElementById("select-rater");
      if (selectRater) {
        selectRater.addEventListener("change", (e) => {
          state.raterName = e.target.value;
          saveDraft();
          render();
        });
      }
    }

    const btnToIntro = document.getElementById("btn-to-intro");
    if (btnToIntro) {
      btnToIntro.addEventListener("click", () => {
        if (!canProceed) return;
        goToStep(1);
      });
    }
  }

  // --- STEP 2: INTRO ---
  function renderIntroStep() {
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const vignettes = getClassVignettes(cls);
    const vignetteNames = vignettes.map((v) => escapeHtml(v.name)).join(", ");
    const projectLabel = getProjectLabel(cls);
    const stageTopic = cls && cls.program === "S1" ? "Penelitian Eksperimen" : "Adaptasi Alat Ukur";
    const peers = getPeerNames();

    const itemsSummaryHtml = items
      .map(
        (item, idx) => `
        <div class="intro-item-pill">
          <span class="process-badge process-badge-${idx % 4}">${escapeHtml(item.id)}</span>
          <span>${item.title}</span>
        </div>
      `
      )
      .join("");

    const html = `
      <section class="card">
        <h2>Pengantar</h2>

        <div class="intro-section">
          <h3 class="intro-heading">${svgIcon("info")}<span>Apa itu <em>Peer Assessment</em></span></h3>
          <p>
            <em>Peer assessment</em> adalah penilaian sejawat terhadap kontribusi setiap anggota kelompoknya selama ${escapeHtml(projectLabel)} berlangsung. Melalui penilaian ini, dosen dapat menilai secara lebih adil dan objektif tentang bagaimana kontribusi nyata, dinamika, dan pembagian kerja di dalam kelompok Anda&mdash;hal-hal yang tidak selalu tampak dari laporan atau hasil akhir semata.
          </p>
        </div>

        <div class="intro-section">
          <h3 class="intro-heading">${svgIcon("list")}<span>${items.length} Proses ${escapeHtml(stageTopic)} yang Akan Dinilai</span></h3>
          <div class="intro-process-card">
            <div class="intro-stages-list">
              ${itemsSummaryHtml}
            </div>
          </div>
          <p class="intro-format-note">
            Penilaian Anda untuk setiap anggota kelompok pada proses-proses di atas akan dilakukan dengan <strong>4 format</strong>, yaitu <strong>Rubrik Perilaku (0–3)</strong>, <strong>Penilaian Umum (0–5 Bintang)</strong>, <strong>Distribusi Poin Kelompok</strong>, dan <strong>Perbandingan Berpasangan (3 Poin)</strong>. <em>Penjelasan format maupun petunjuk penilaiannya akan ditampilkan pada masing-masing halaman.</em>
          </p>
        </div>

        <div class="intro-section">
          <h3 class="intro-heading">${svgIcon("route")}<span>Penilaian berlangsung dalam 2 tahap:</span></h3>
          <ol class="arc-timeline" aria-label="Peta 2 tahap pengisian">
            <li class="arc-timeline-item is-primary">
              <span class="arc-timeline-marker" aria-hidden="true">1</span>
              <span class="arc-timeline-line" aria-hidden="true"></span>
              <div class="arc-timeline-card">
                <div class="stage-map-kicker">Tahap 1 · Kasus Fiktif</div>
                <div class="stage-map-title">${vignettes.length} Profil Kasus Fiktif</div>
                <p class="stage-map-desc">Menilai ${vignetteNames}.</p>
              </div>
            </li>
            <li class="arc-timeline-item">
              <span class="arc-timeline-marker" aria-hidden="true">2</span>
              <div class="arc-timeline-card">
                <div class="stage-map-kicker">Tahap 2 · Kelompok Anda</div>
                <div class="stage-map-title">Anggota Kelompok (${peers.length + 1} Orang)</div>
                <p class="stage-map-desc">Menilai ${peers.map(escapeHtml).join(", ")} &amp; diri sendiri.</p>
              </div>
            </li>
          </ol>
        </div>

        <div class="intro-section">
          <div class="intro-callout intro-callout-accent">
            <h3 class="intro-heading">${svgIcon("users")}<span>Mengapa ada ${vignettes.length} profil kasus fiktif?</span></h3>
            <p>
              Tahapan ini berfungsi sebagai acuan bersama antar mahasiswa antar kelompok, sekaligus agar Anda sebagai penilai terbiasa dengan cara penilaian setiap format, sebelum menilai rekan sekelompok. Tidak ada jawaban &ldquo;benar/salah&rdquo; maupun jawaban &ldquo;hafalan&rdquo;. Cerita maupun tokoh yang akan Anda baca sepenuhnya fiktif. Nilailah ketiga tokoh tersebut berdasarkan pendapat Anda pada perilaku mereka maupun dinamika kelompok yang diceritakan.
            </p>
          </div>
        </div>

        <div class="intro-section">
          <h3 class="intro-heading">${svgIcon("info")}<span>Tampilan &amp; Navigasi Halaman</span></h3>
          <ul class="intro-feature-list">
            <li><strong>Warna aksen &amp; mode terang/gelap (kanan atas):</strong> klik lingkaran warna atau ikon &#9728;/&#9790; untuk menyesuaikan tampilan agar nyaman di mata Anda.</li>
            <li><strong>Bilah langkah (angka di bagian atas):</strong> menunjukkan posisi Anda; Anda dapat mengklik bagian yang sudah dilewati untuk meninjau ulang.</li>
            <li><strong>Simpan otomatis &amp; <em>Mulai Ulang</em> (bagian bawah):</strong> progres pengisian tersimpan otomatis di browser ini. Gunakan tombol <strong>Mulai Ulang</strong> hanya jika Anda ingin menghapus draf dan mengulang dari awal.</li>
          </ul>
        </div>

        <div class="intro-section">
          <div class="intro-callout intro-callout-success">
            <h3 class="intro-heading">${svgIcon("shield")}<span>Kerahasiaan Terjamin</span></h3>
            <p>
              Seluruh skor dan catatan Anda bersifat rahasia&mdash;hanya diakses oleh dosen pengampu dan tidak akan dibagikan secara individual kepada rekan sekelompok Anda. Silakan menilai secara jujur, objektif, dan asertif.
            </p>
          </div>
        </div>

        <div class="consent-section" id="card-research-consent">
          <h3 class="intro-heading" style="margin-bottom: 0.4rem;">${svgIcon("shield")}<span>Persetujuan Penggunaan Data Penelitian (<em>Informed Consent</em>)</span></h3>
          <p style="margin: 0; font-size: 0.88rem; color: var(--text-secondary); line-height: 1.55;">
            Jika diizinkan, data respons Anda yang telah <strong>dianonimkan</strong> akan digunakan untuk kepentingan penelitian psikometrika dan pengembangan instrumen penilaian sejawat. Pilihan Anda bersifat <strong>sukarela</strong> dan <strong>tidak memengaruhi nilai mata kuliah</strong>. Apakah Anda mengizinkan?
          </p>
          <div class="consent-choice-grid" role="radiogroup" aria-label="Persetujuan Penggunaan Data Penelitian (Informed Consent)">
            <label class="consent-choice-card ${state.researchConsent === "Ya" ? "selected" : ""}">
              <input type="radio" name="intro_research_consent" value="Ya" ${state.researchConsent === "Ya" ? "checked" : ""} />
              <span><strong>Ya, saya menyetujui</strong> data teranonim saya digunakan untuk riset psikometrika.</span>
            </label>
            <label class="consent-choice-card ${state.researchConsent === "Tidak" ? "selected" : ""}">
              <input type="radio" name="intro_research_consent" value="Tidak" ${state.researchConsent === "Tidak" ? "checked" : ""} />
              <span><strong>Tidak</strong>, gunakan jawaban saya hanya untuk evaluasi mata kuliah ini.</span>
            </label>
          </div>
          <div class="item-error-msg hidden" id="err-research-consent">
            Mohon pilih salah satu opsi persetujuan penggunaan data penelitian di atas untuk melanjutkan (keduanya tetap dapat melanjutkan pengisian).
          </div>
        </div>

        <div class="actions-bar">
          <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Ubah Identitas</button>
          <button type="button" id="btn-start-assessment" class="btn btn-primary">
            Saya Memahami &amp; Mulai Menilai &rarr;
          </button>
        </div>
      </section>
    `;

    appRoot.innerHTML = html;

    appRoot.querySelectorAll('input[name="intro_research_consent"]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        state.researchConsent = e.target.value;
        saveDraft();
        const card = document.getElementById("card-research-consent");
        const err = document.getElementById("err-research-consent");
        if (card) card.classList.remove("item-invalid");
        if (err) err.classList.add("hidden");
        appRoot.querySelectorAll(".consent-choice-card").forEach((lbl) => {
          lbl.classList.toggle("selected", lbl.contains(e.target));
        });
      });
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(0);
    });

    document.getElementById("btn-start-assessment").addEventListener("click", () => {
      if (state.researchConsent !== "Ya" && state.researchConsent !== "Tidak") {
        const card = document.getElementById("card-research-consent");
        const err = document.getElementById("err-research-consent");
        if (card) card.classList.add("item-invalid");
        if (err) err.classList.remove("hidden");
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (!state.startedAt) {
        state.startedAt = new Date().toISOString();
      }
      goToStep(2);
    });
  }

  const AC1_OPTIONS = [
    {
      score: 0,
      label: "Tidak berkontribusi",
      desc: "Misalnya: Untuk memastikan seluruh deskripsi rubrik dibaca dengan cermat, jangan memilih skor nol pada bagian ini; silakan pilih <strong>skor 2 (Kontribusi sesuai porsi)</strong>."
    },
    {
      score: 1,
      label: "Kontribusi terbatas",
      desc: "Misalnya: Opsi ini bukan pilihan yang diminta untuk pengecekan ketelitian membaca rubrik; silakan pilih <strong>skor 2 (Kontribusi sesuai porsi)</strong>."
    },
    {
      score: 2,
      label: "Kontribusi sesuai porsi",
      desc: "Misalnya: Pilih opsi ini (<strong>Kontribusi sesuai porsi</strong>) untuk menunjukkan bahwa Anda membaca deskripsi rubrik pada setiap tahap dengan cermat."
    },
    {
      score: 3,
      label: "Kontribusi melampaui porsi",
      desc: "Misalnya: Meskipun skor tertinggi sering dipilih secara otomatis, pada baris ini silakan pilih <strong>skor 2 (Kontribusi sesuai porsi)</strong>."
    }
  ];

  function getBarsEntries(targetId, options) {
    const withNotes = Boolean(options && options.withNotes);
    const includeAc1 = Boolean(options && options.includeAc1);
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const ac1InsertAfterIdx = Math.max(0, Math.floor(items.length / 2) - 1);
    const entries = [];

    items.forEach((item, idx) => {
      const score = getRating(targetId, item.id);
      const note = withNotes ? getItemNote(targetId, item.id) : "";
      const isComplete = score !== null && (!withNotes || note.trim().length > 0);
      entries.push({
        id: item.id,
        code: item.id,
        title: item.title,
        plainTitle: item.plainTitle || item.id,
        isAc1: false,
        requiresNote: withNotes,
        score,
        note,
        isComplete,
        options: item.options
      });

      if (includeAc1 && idx === ac1InsertAfterIdx) {
        const ac1Score = getAcChoice("ac1");
        const ac1Note = getAc1Note();
        entries.push({
          id: "ac1",
          code: `${item.id}a`,
          title: "Ketelitian Membaca Pernyataan",
          plainTitle: "Ketelitian Membaca Pernyataan",
          isAc1: true,
          requiresNote: true,
          score: ac1Score,
          note: ac1Note,
          isComplete: ac1Score !== null && ac1Note.trim().length > 0,
          options: AC1_OPTIONS
        });
      }
    });

    return entries;
  }

  function renderBarsEntryBodyHtml(targetId, entry, isFocusMode) {
    const optionsHtml = entry.options
      .map((opt) => {
        const isChecked = entry.score === opt.score;
        const radioName = entry.isAc1 ? "rate_ac1" : `rate_${targetId}_${entry.id}`;
        const dataAttr = entry.isAc1
          ? `data-ac="ac1"`
          : `data-target="${escapeHtml(targetId)}" data-item="${escapeHtml(entry.id)}"`;
        return `
          <label class="option-card ${isChecked ? "selected" : ""}">
            <input
              type="radio"
              name="${escapeHtml(radioName)}"
              value="${opt.score}"
              ${dataAttr}
              ${isChecked ? "checked" : ""}
            />
            <div class="option-body">
              <div class="option-top">
                <span class="score-pill">Skor ${opt.score}</span>
                <span class="option-label">${escapeHtml(opt.label)}</span>
              </div>
              <p class="option-desc">${opt.desc}</p>
            </div>
          </label>
        `;
      })
      .join("");

    const noteAttr = entry.isAc1
      ? `data-ac1-note="1"`
      : `data-note-target="${escapeHtml(targetId)}" data-note-item="${escapeHtml(entry.id)}"`;
    const noneAttr = entry.isAc1
      ? `data-ac1-note-none="1"`
      : `data-note-none="${escapeHtml(entry.id)}"`;
    const foldAttr = entry.isAc1
      ? `data-ac1-note-collapse="1"`
      : `data-note-collapse="${escapeHtml(entry.id)}"`;
    const hasNote = Boolean(entry.note.trim());

    const noteHtml = entry.requiresNote
      ? `
        <div class="item-note-section">
          <div class="item-note-box" id="note-box-${escapeHtml(entry.id)}">
            <div class="item-note-head">
              <label for="note-input-${escapeHtml(entry.id)}">
                Catatan khusus butir ${escapeHtml(entry.code)}. <span class="note-req-hint">Klik &ldquo;(-)&rdquo; jika tidak ada</span>
              </label>
              <div class="item-note-actions">
                <button
                  type="button"
                  class="btn-note-none ${entry.note.trim() === "-" ? "active" : ""}"
                  ${noneAttr}
                >(-)</button>
                <button
                  type="button"
                  class="btn btn-secondary btn-small btn-note-fold ${entry.score !== null && hasNote ? "" : "hidden"}"
                  ${foldAttr}
                >${isFocusMode ? "Lanjut" : "Selesai"}</button>
              </div>
            </div>
            <textarea
              id="note-input-${escapeHtml(entry.id)}"
              ${noteAttr}
              rows="2"
              placeholder="Tuliskan catatan khusus atau yang tidak tertangkap oleh rubrik pada butir ini tentang rekan Anda tersebut. Klik '(-)' jika tidak ada."
            >${escapeHtml(entry.note)}</textarea>
            <div class="item-error-msg hidden" id="err-note-${escapeHtml(entry.id)}">
              Tuliskan catatan khusus atau klik tombol '(-)' untuk butir ${escapeHtml(entry.code)}.
            </div>
          </div>
        </div>
      `
      : "";

    return `
      <div class="item-header">
        <span class="item-code">${escapeHtml(entry.code)}</span>
        <h3 class="item-title">${entry.title}</h3>
      </div>
      <div class="options-grid">
        ${optionsHtml}
      </div>
      <div class="item-error-msg hidden" id="err-${escapeHtml(entry.id)}">
        Pilih salah satu skor (0–3) untuk butir ${escapeHtml(entry.code)}.
      </div>
      ${noteHtml}
    `;
  }

  function renderRubricItemsHtml(targetId) {
    return `<div id="bars-checklist-mount" data-bars-target="${escapeHtml(targetId)}"></div>`;
  }

  function renderBarsChecklist(targetId, options) {
    const mount = document.getElementById("bars-checklist-mount");
    if (!mount) return;
    const entries = getBarsEntries(targetId, options);
    const realEntries = entries.filter((e) => !e.isAc1);
    const realDone = realEntries.filter((e) => e.isComplete).length;
    const realTotal = realEntries.length;
    const allDone = entries.every((e) => e.isComplete);
    const circ = 87.96;
    const dashOffset = circ * (1 - (realTotal > 0 ? realDone / realTotal : 0));

    if (!barsFocusState[targetId]) {
      const firstIncomplete = entries.find((e) => !e.isComplete);
      barsFocusState[targetId] = {
        activeId: firstIncomplete ? firstIncomplete.id : null,
        doneDrawerOpen: true,
        justEnteredId: null
      };
    }
    const fs = barsFocusState[targetId];
    if (fs.activeId && !entries.some((e) => e.id === fs.activeId)) {
      const firstIncomplete = entries.find((e) => !e.isComplete);
      fs.activeId = firstIncomplete ? firstIncomplete.id : null;
    }

    const headerHtml = `
      <div class="bars-checklist-header">
        <div class="bars-ring-wrap">
          <div class="bars-ring-box ${allDone ? "is-complete" : ""}" id="bars-ring-box">
            <svg class="bars-ring-svg" viewBox="0 0 36 36" aria-hidden="true">
              <circle class="bars-ring-track" cx="18" cy="18" r="14" />
              <circle
                class="bars-ring-fill"
                id="bars-ring-fill"
                cx="18"
                cy="18"
                r="14"
                stroke-dasharray="${circ}"
                stroke-dashoffset="${dashOffset.toFixed(2)}"
              />
              <path class="bars-ring-check" d="M12.5 18.5l3.5 3.5 7.5-7.5" />
            </svg>
          </div>
          <div>
            <div class="bars-ring-title" id="bars-ring-title">${
              allDone ? "Seluruh proses telah dinilai" : "Rubrik Penilaian Proses"
            }</div>
            <div class="bars-ring-sub" id="bars-ring-sub">${realDone} dari ${realTotal} proses selesai</div>
          </div>
        </div>
        <button type="button" id="btn-toggle-bars-expand" class="btn btn-secondary btn-small">
          ${barsExpandAll ? "Mode Fokus" : "Buka Semua"}
        </button>
      </div>
    `;

    let bodyHtml = "";
    if (barsExpandAll) {
      bodyHtml = `
        <div class="bars-expanded-list">
          ${entries
            .map(
              (entry) => `
              <article class="item-card bars-expanded-card" id="card-${escapeHtml(entry.id)}" data-item-card="${escapeHtml(entry.id)}">
                ${renderBarsEntryBodyHtml(targetId, entry, false)}
              </article>
            `
            )
            .join("")}
        </div>
      `;
    } else {
      const activeEntry = fs.activeId ? entries.find((e) => e.id === fs.activeId) : null;
      const enterCls = activeEntry && fs.justEnteredId === activeEntry.id ? "bars-entering" : "";
      fs.justEnteredId = null;

      const activeHtml = activeEntry
        ? `
          <article class="bars-active-card ${enterCls}" id="bars-active-card" data-active-id="${escapeHtml(activeEntry.id)}">
            ${renderBarsEntryBodyHtml(targetId, activeEntry, true)}
          </article>
        `
        : "";

      const pendingReal = entries.filter(
        (e) => !e.isAc1 && !e.isComplete && e.id !== fs.activeId
      );
      const pendingHtml =
        pendingReal.length > 0
          ? `
            <div class="bars-queue-list">
              ${pendingReal
                .map(
                  (e) => `
                  <button type="button" class="bars-queue-row" data-bars-activate="${escapeHtml(e.id)}">
                    <span class="bars-queue-dot" aria-hidden="true"></span>
                    <span class="item-code">${escapeHtml(e.code)}</span>
                    <span class="bars-row-title">${e.title}</span>
                  </button>
                `
                )
                .join("")}
            </div>
          `
          : "";

      const completedReal = entries.filter(
        (e) => !e.isAc1 && e.isComplete && e.id !== fs.activeId
      );
      const doneDrawerHtml =
        completedReal.length > 0
          ? `
            <div class="bars-done-drawer">
              <button
                type="button"
                class="bars-done-toggle"
                id="btn-bars-done-toggle"
                aria-expanded="${fs.doneDrawerOpen ? "true" : "false"}"
              >
                <span>${completedReal.length} selesai</span>
                <svg class="bars-done-chevron ${fs.doneDrawerOpen ? "open" : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              <div class="bars-done-list ${fs.doneDrawerOpen ? "" : "hidden"}" id="bars-done-list">
                ${completedReal
                  .map(
                    (e) => `
                    <button type="button" class="bars-done-row" data-bars-activate="${escapeHtml(e.id)}">
                      <span class="bars-done-check" aria-hidden="true">&#10003;</span>
                      <span class="item-code">${escapeHtml(e.code)}</span>
                      <span class="bars-row-title">${e.title}</span>
                      <span class="item-collapsed-score">Skor ${e.score}</span>
                    </button>
                  `
                  )
                  .join("")}
              </div>
            </div>
          `
          : "";

      bodyHtml = activeHtml + pendingHtml + doneDrawerHtml;
    }

    mount.innerHTML = `<div class="bars-checklist-shell">${headerHtml}${bodyHtml}</div>`;
    bindBarsChecklistInteractions(targetId, options);
  }

  // --- SHARED GENERAL 4-ASPECT STAR RATING (0-5) ---
  function renderOverallScoreHtml(targetId, promptText, targetDisplayName) {
    const aspects = CFG.GENERAL_ASPECTS || [];
    const starLabels = CFG.STAR_LABELS || {};
    const subjectName = targetDisplayName || "anggota ini";

    const itemsHtml = aspects
      .map((asp) => {
        const current = getAspectScore(targetId, asp.id);
        const starsHtml = [1, 2, 3, 4, 5]
          .map((n) => {
            const filled = current !== null && n <= current;
            return `
              <button
                type="button"
                class="star-btn ${filled ? "filled" : ""}"
                data-star-target="${escapeHtml(targetId)}"
                data-star-aspect="${escapeHtml(asp.id)}"
                data-star-val="${n}"
                aria-label="${n} bintang untuk ${escapeHtml(asp.label)}"
                aria-pressed="${current === n ? "true" : "false"}"
              >&#9733;</button>
            `;
          })
          .join("");

        const valueText =
          current !== null
            ? `${current}/5 — ${starLabels[current] || ""}`
            : "Belum dipilih";

        const descText = String(asp.desc || "").replace(/\bindividu\b/gi, subjectName);

        return `
          <div class="star-aspect-item" id="aspect-card-${escapeHtml(asp.id)}">
            <div class="star-aspect-title">${escapeHtml(asp.label)}</div>
            <p class="star-aspect-desc">${escapeHtml(descText)}</p>
            <div class="star-row" role="group" aria-label="Penilaian ${escapeHtml(asp.label)} 0 sampai 5 bintang">
              <button
                type="button"
                class="star-zero-btn ${current === 0 ? "selected" : ""}"
                data-star-target="${escapeHtml(targetId)}"
                data-star-aspect="${escapeHtml(asp.id)}"
                data-star-val="0"
                aria-label="0 bintang (${escapeHtml(starLabels[0] || "Nol")})"
                aria-pressed="${current === 0 ? "true" : "false"}"
              >0</button>
              <div class="star-group">
                ${starsHtml}
              </div>
              <span class="star-value-label ${current !== null ? "has-value" : ""}" id="aspect-label-${escapeHtml(asp.id)}">
                ${escapeHtml(valueText)}
              </span>
            </div>
            <div class="item-error-msg hidden" id="err-aspect-${escapeHtml(asp.id)}">
              Mohon pilih skor 0–5 bintang untuk aspek ${escapeHtml(asp.label)}.
            </div>
          </div>
        `;
      })
      .join("");

    return `
      <section class="overall-card" id="card-overall">
        <h3 class="overall-card-title">Penilaian Secara Umum</h3>
        <p class="overall-prompt">${promptText}</p>
        <div class="star-aspect-list">
          ${itemsHtml}
        </div>
      </section>
    `;
  }

  function countPageCompletion(targetId, options) {
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const aspects = CFG.GENERAL_ASPECTS || [];
    const withNotes = Boolean(options && options.withNotes);
    const includeAc1 = Boolean(options && options.includeAc1);
    const includeTesis = Boolean(options && options.includeTesis);

    let done = 0;
    let total = items.length + aspects.length;
    items.forEach((item) => {
      const hasScore = getRating(targetId, item.id) !== null;
      const hasNote = !withNotes || getItemNote(targetId, item.id).trim().length > 0;
      if (hasScore && hasNote) done += 1;
    });
    aspects.forEach((asp) => {
      if (getAspectScore(targetId, asp.id) !== null) done += 1;
    });
    if (includeTesis) {
      total += 1;
      const diag = getDiagnostic(targetId);
      if (diag.alat_ukur_tesis === "Ya" || diag.alat_ukur_tesis === "Tidak") done += 1;
    }
    return { done, total };
  }

  function renderPageProgressPillHtml(targetId, options) {
    const { done, total } = countPageCompletion(targetId, options);
    const complete = done === total;
    return `<div class="page-progress-pill ${complete ? "complete" : ""}" id="page-progress-pill" aria-live="polite">${
      complete ? `Lengkap ${done} / ${total} &#10003;` : `Terisi ${done} / ${total}`
    }</div>`;
  }

  function updatePageProgressPill(targetId, options) {
    const pill = document.getElementById("page-progress-pill");
    if (!pill) return;
    const { done, total } = countPageCompletion(targetId, options);
    const complete = done === total;
    pill.classList.toggle("complete", complete);
    pill.innerHTML = complete ? `Lengkap ${done} / ${total} &#10003;` : `Terisi ${done} / ${total}`;
  }

  function bindBarsChecklistInteractions(targetId, options) {
    const mount = document.getElementById("bars-checklist-mount");
    if (!mount) return;
    const withNotes = Boolean(options && options.withNotes);
    const fs = barsFocusState[targetId];
    let isCompletingAnim = false;

    const refreshRingHeader = () => {
      const entries = getBarsEntries(targetId, options);
      const realEntries = entries.filter((e) => !e.isAc1);
      const realDone = realEntries.filter((e) => e.isComplete).length;
      const realTotal = realEntries.length;
      const allDone = entries.every((e) => e.isComplete);
      const circ = 87.96;
      const dashOffset = circ * (1 - (realTotal > 0 ? realDone / realTotal : 0));
      const fill = document.getElementById("bars-ring-fill");
      const box = document.getElementById("bars-ring-box");
      const titleEl = document.getElementById("bars-ring-title");
      const subEl = document.getElementById("bars-ring-sub");
      if (fill) fill.style.strokeDashoffset = dashOffset.toFixed(2);
      if (box) box.classList.toggle("is-complete", allDone);
      if (titleEl) titleEl.textContent = allDone ? "Seluruh proses telah dinilai" : "Rubrik Penilaian Proses";
      if (subEl) subEl.textContent = `${realDone} dari ${realTotal} proses selesai`;
      updatePageProgressPill(targetId, options);
    };

    const completeAndAdvance = (completedId) => {
      refreshRingHeader();
      if (barsExpandAll || isCompletingAnim) return;
      const activeEl = document.getElementById("bars-active-card");
      if (!activeEl) return;
      isCompletingAnim = true;
      activeEl.classList.remove("bars-entering");
      activeEl.classList.add("bars-completing");
      setTimeout(() => {
        const entries = getBarsEntries(targetId, options);
        const curIdx = entries.findIndex((e) => e.id === completedId);
        let nextEntry = entries.find((e, i) => i > curIdx && !e.isComplete);
        if (!nextEntry) nextEntry = entries.find((e) => !e.isComplete);
        fs.activeId = nextEntry ? nextEntry.id : null;
        fs.justEnteredId = nextEntry ? nextEntry.id : null;
        renderBarsChecklist(targetId, options);
        updatePageProgressPill(targetId, options);
      }, 265);
    };

    mount.querySelectorAll('input[type="radio"][data-item]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        if (isCompletingAnim) return;
        const itemId = e.target.dataset.item;
        const score = Number(e.target.value);
        setRating(targetId, itemId, score);

        const card = e.target.closest(".bars-active-card, .item-card");
        if (card) {
          const noteOk = !withNotes || getItemNote(targetId, itemId).trim().length > 0;
          if (noteOk) card.classList.remove("item-invalid");
          const err = document.getElementById(`err-${itemId}`);
          if (err) err.classList.add("hidden");
          card.querySelectorAll(".option-card").forEach((lbl) => {
            lbl.classList.toggle("selected", lbl.contains(e.target));
          });
          const foldBtn = card.querySelector(`[data-note-collapse="${itemId}"]`);
          if (foldBtn) foldBtn.classList.toggle("hidden", !noteOk);
          if (!barsExpandAll && noteOk) {
            completeAndAdvance(itemId);
            return;
          }
        }
        refreshRingHeader();
      });
    });

    mount.querySelectorAll('input[type="radio"][data-ac="ac1"]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        if (isCompletingAnim) return;
        const score = Number(e.target.value);
        setAcChoice("ac1", score);
        const card = e.target.closest(".bars-active-card, .item-card");
        if (card) {
          const noteOk = getAc1Note().trim().length > 0;
          if (noteOk) card.classList.remove("item-invalid");
          const err = document.getElementById("err-ac1");
          if (err) err.classList.add("hidden");
          card.querySelectorAll(".option-card").forEach((lbl) => {
            lbl.classList.toggle("selected", lbl.contains(e.target));
          });
          const foldBtn = card.querySelector("[data-ac1-note-collapse]");
          if (foldBtn) foldBtn.classList.toggle("hidden", !noteOk);
          if (!barsExpandAll && noteOk) {
            completeAndAdvance("ac1");
            return;
          }
        }
        refreshRingHeader();
      });
    });

    mount.querySelectorAll("[data-ac1-note-none]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (isCompletingAnim) return;
        setAc1Note("-");
        const ta = document.getElementById("note-input-ac1");
        if (ta) ta.value = "-";
        btn.classList.add("active");
        const errNote = document.getElementById("err-note-ac1");
        if (errNote) errNote.classList.add("hidden");
        const card = btn.closest(".bars-active-card, .item-card");
        const hasScore = getAcChoice("ac1") !== null;
        if (card && hasScore) {
          card.classList.remove("item-invalid");
          if (!barsExpandAll) {
            completeAndAdvance("ac1");
            return;
          }
        }
        const foldBtn = card && card.querySelector("[data-ac1-note-collapse]");
        if (foldBtn) foldBtn.classList.toggle("hidden", !hasScore);
        refreshRingHeader();
      });
    });

    mount.querySelectorAll("[data-ac1-note-collapse]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (getAcChoice("ac1") !== null && getAc1Note().trim().length > 0) {
          completeAndAdvance("ac1");
        }
      });
    });

    mount.querySelectorAll("textarea[data-ac1-note]").forEach((ta) => {
      ta.addEventListener("input", (e) => {
        const val = e.target.value;
        setAc1Note(val);
        const trimmed = val.trim();
        const card = ta.closest(".bars-active-card, .item-card");
        const noneBtn = card && card.querySelector("[data-ac1-note-none]");
        if (noneBtn) noneBtn.classList.toggle("active", trimmed === "-");
        const errNote = document.getElementById("err-note-ac1");
        if (errNote && trimmed.length > 0) errNote.classList.add("hidden");
        const hasScore = getAcChoice("ac1") !== null;
        if (card && hasScore && trimmed.length > 0) card.classList.remove("item-invalid");
        const foldBtn = card && card.querySelector("[data-ac1-note-collapse]");
        if (foldBtn) foldBtn.classList.toggle("hidden", !(hasScore && trimmed.length > 0));
        refreshRingHeader();
      });
    });

    mount.querySelectorAll("[data-note-none]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (isCompletingAnim) return;
        const itemId = btn.dataset.noteNone;
        setItemNote(targetId, itemId, "-");
        const ta = document.getElementById(`note-input-${itemId}`);
        if (ta) ta.value = "-";
        btn.classList.add("active");
        const errNote = document.getElementById(`err-note-${itemId}`);
        if (errNote) errNote.classList.add("hidden");
        const card = btn.closest(".bars-active-card, .item-card");
        const hasScore = getRating(targetId, itemId) !== null;
        if (card && hasScore) {
          card.classList.remove("item-invalid");
          if (!barsExpandAll) {
            completeAndAdvance(itemId);
            return;
          }
        }
        const foldBtn = card && card.querySelector(`[data-note-collapse="${itemId}"]`);
        if (foldBtn) foldBtn.classList.toggle("hidden", !hasScore);
        refreshRingHeader();
      });
    });

    mount.querySelectorAll("[data-note-collapse]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const itemId = btn.dataset.noteCollapse;
        if (getRating(targetId, itemId) !== null && getItemNote(targetId, itemId).trim().length > 0) {
          completeAndAdvance(itemId);
        }
      });
    });

    mount.querySelectorAll("textarea[data-note-item]").forEach((ta) => {
      ta.addEventListener("input", (e) => {
        const itemId = e.target.dataset.noteItem;
        const val = e.target.value;
        setItemNote(e.target.dataset.noteTarget, itemId, val);
        const trimmed = val.trim();
        const card = ta.closest(".bars-active-card, .item-card");
        const noneBtn = card && card.querySelector(`[data-note-none="${itemId}"]`);
        if (noneBtn) noneBtn.classList.toggle("active", trimmed === "-");
        const errNote = document.getElementById(`err-note-${itemId}`);
        if (errNote && trimmed.length > 0) errNote.classList.add("hidden");
        const hasScore = getRating(targetId, itemId) !== null;
        if (card && hasScore && trimmed.length > 0) card.classList.remove("item-invalid");
        const foldBtn = card && card.querySelector(`[data-note-collapse="${itemId}"]`);
        if (foldBtn) foldBtn.classList.toggle("hidden", !(hasScore && trimmed.length > 0));
        refreshRingHeader();
      });
    });

    const btnToggleExpand = document.getElementById("btn-toggle-bars-expand");
    if (btnToggleExpand) {
      btnToggleExpand.addEventListener("click", () => {
        barsExpandAll = !barsExpandAll;
        if (!barsExpandAll) {
          const entries = getBarsEntries(targetId, options);
          const firstIncomplete = entries.find((e) => !e.isComplete);
          fs.activeId = firstIncomplete ? firstIncomplete.id : null;
        }
        renderBarsChecklist(targetId, options);
      });
    }

    mount.querySelectorAll("[data-bars-activate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        fs.activeId = btn.dataset.barsActivate;
        fs.justEnteredId = fs.activeId;
        renderBarsChecklist(targetId, options);
      });
    });

    const btnDoneToggle = document.getElementById("btn-bars-done-toggle");
    if (btnDoneToggle) {
      btnDoneToggle.addEventListener("click", () => {
        fs.doneDrawerOpen = !fs.doneDrawerOpen;
        const list = document.getElementById("bars-done-list");
        const chev = btnDoneToggle.querySelector(".bars-done-chevron");
        if (list) list.classList.toggle("hidden", !fs.doneDrawerOpen);
        if (chev) chev.classList.toggle("open", fs.doneDrawerOpen);
        btnDoneToggle.setAttribute("aria-expanded", String(fs.doneDrawerOpen));
      });
    }
  }

  function bindRubricAndOverallInteractions(targetId, options) {
    renderBarsChecklist(targetId, options);

    appRoot.querySelectorAll("[data-star-val]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const aspectId = btn.dataset.starAspect;
        const val = Number(btn.dataset.starVal);
        setAspectScore(targetId, aspectId, val);

        const card = document.getElementById(`aspect-card-${aspectId}`);
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById(`err-aspect-${aspectId}`);
          if (err) err.classList.add("hidden");

          card.querySelectorAll("[data-star-val]").forEach((b) => {
            const bVal = Number(b.dataset.starVal);
            if (bVal === 0) {
              b.classList.toggle("selected", val === 0);
              b.setAttribute("aria-pressed", val === 0 ? "true" : "false");
            } else {
              b.classList.toggle("filled", bVal <= val);
              b.setAttribute("aria-pressed", bVal === val ? "true" : "false");
            }
          });

          const lbl = document.getElementById(`aspect-label-${aspectId}`);
          if (lbl) {
            const starLabels = CFG.STAR_LABELS || {};
            lbl.textContent = `${val}/5 — ${starLabels[val] || ""}`;
            lbl.classList.add("has-value");
          }
        }
        updatePageProgressPill(targetId, options);
      });
    });
  }

  function validateRubricAndOverallStep(targetId, options) {
    const entries = getBarsEntries(targetId, options);
    const missingEntries = entries.filter((e) => !e.isComplete);
    let firstMissingEl = null;

    if (missingEntries.length > 0) {
      if (!barsExpandAll) {
        const firstMissing = missingEntries[0];
        if (!barsFocusState[targetId]) {
          barsFocusState[targetId] = { activeId: firstMissing.id, doneDrawerOpen: true, justEnteredId: null };
        } else {
          barsFocusState[targetId].activeId = firstMissing.id;
        }
        renderBarsChecklist(targetId, options);
        const activeCard = document.getElementById("bars-active-card");
        const err = document.getElementById(`err-${firstMissing.id}`);
        const errNote = document.getElementById(`err-note-${firstMissing.id}`);
        const scoreOk = firstMissing.score !== null;
        const noteOk = !firstMissing.requiresNote || firstMissing.note.trim().length > 0;
        if (activeCard) activeCard.classList.add("item-invalid");
        if (err) err.classList.toggle("hidden", scoreOk);
        if (errNote) errNote.classList.toggle("hidden", noteOk);
        firstMissingEl = activeCard;
      } else {
        missingEntries.forEach((entry) => {
          const card = document.getElementById(`card-${entry.id}`);
          const err = document.getElementById(`err-${entry.id}`);
          const errNote = document.getElementById(`err-note-${entry.id}`);
          const scoreOk = entry.score !== null;
          const noteOk = !entry.requiresNote || entry.note.trim().length > 0;
          if (card) card.classList.add("item-invalid");
          if (err) err.classList.toggle("hidden", scoreOk);
          if (errNote) errNote.classList.toggle("hidden", noteOk);
          if (!firstMissingEl) firstMissingEl = card;
        });
      }
    }

    (CFG.GENERAL_ASPECTS || []).forEach((asp) => {
      const ok = getAspectScore(targetId, asp.id) !== null;
      const card = document.getElementById(`aspect-card-${asp.id}`);
      const err = document.getElementById(`err-aspect-${asp.id}`);
      if (card) {
        card.classList.toggle("item-invalid", !ok);
        if (!ok) card.classList.remove("collapsed");
      }
      if (err) err.classList.toggle("hidden", ok);
      if (!ok && !firstMissingEl) firstMissingEl = card;
    });

    return firstMissingEl;
  }

  // --- STEP 3: ANCHORING VIGNETTE ---
  function renderVignetteStep(step) {
    const cls = getSelectedClass();
    const itemRange = getItemRangeText(cls);
    const vignetteContext = getClassVignetteContext(cls);
    const v = step.vignette;
    const rawParas = v.paragraphs || [v.story];
    const phaseTags = ["Tahap Awal", "Pelaksanaan & Analisis", "Presentasi & Akhir"];
    const paragraphsHtml = rawParas
      .map((p, idx) => {
        const tag = rawParas.length === 3 && phaseTags[idx]
          ? `<div><span class="vig-phase-tag">${phaseTags[idx]}</span></div>`
          : "";
        return `${tag}<p>${p}</p>`;
      })
      .join("");

    const html = `
      ${
        vignetteContext
          ? `<div class="vignette-context-card vignette-attached-top"><div class="vignette-context-kicker">Latar Cerita</div>${vignetteContext}</div>`
          : ""
      }

      <div class="vignette-sticky ${storyCollapsed ? "" : "story-open"} ${vignetteContext ? "vignette-attached-bottom" : ""}" id="vignette-sticky" style="border-left-color: ${escapeHtml(getVignetteColor(v.id, cls))}; --member-color: ${escapeHtml(getVignetteColor(v.id, cls))};">
        <div class="vignette-sticky-header">
          <div class="target-banner-inner">
            <div class="target-avatar target-avatar-member" aria-hidden="true">${escapeHtml(getInitials(v.name))}</div>
            <div>
              <span class="vignette-badge">Fiktif &middot; Rubrik &amp; Bintang (${step.indexInPhase}/${step.totalInPhase})</span>
              <h2 class="vignette-sticky-title">${escapeHtml(v.name)}</h2>
            </div>
          </div>
          <button type="button" id="btn-toggle-story" class="btn-toggle-story" aria-expanded="${!storyCollapsed}">
            ${storyCollapsed ? "Tampilkan Cerita" : "Sembunyikan Cerita"}
          </button>
        </div>
        <div class="vignette-story-body ${storyCollapsed ? "hidden" : ""}" id="vignette-story-body">
          ${paragraphsHtml}
        </div>
      </div>

      <p class="instruction-strip">
        Berdasarkan cerita <strong>${escapeHtml(v.name)}</strong> di atas, pilih skor <strong><code>0</code>&ndash;<code>3</code></strong> yang paling sesuai pada setiap proses (<code>${escapeHtml(itemRange)}</code>), lalu berikan penilaian umum (<code>0&ndash;5</code> bintang). Deskripsi pada tiap opsi skor merupakan contoh perilaku.
      </p>

      ${renderRubricItemsHtml(v.id, { withNotes: false })}

      ${renderOverallScoreHtml(
        v.id,
        `Berdasarkan cerita <strong>${escapeHtml(v.name)}</strong> di atas, secara keseluruhan berikanlah penilaian bintang (0–5) untuk <strong>${escapeHtml(v.name)}</strong> pada keempat aspek berikut:`,
        v.name
      )}

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">Lanjut &rarr;</button>
      </div>
    `;

    appRoot.innerHTML = html;
    bindRubricAndOverallInteractions(v.id, {});

    const btnToggle = document.getElementById("btn-toggle-story");
    const storyBody = document.getElementById("vignette-story-body");
    const stickyCard = document.getElementById("vignette-sticky");
    btnToggle.addEventListener("click", () => {
      storyCollapsed = !storyCollapsed;
      storyBody.classList.toggle("hidden", storyCollapsed);
      if (stickyCard) stickyCard.classList.toggle("story-open", !storyCollapsed);
      btnToggle.setAttribute("aria-expanded", String(!storyCollapsed));
      btnToggle.textContent = storyCollapsed ? "Tampilkan Cerita" : "Sembunyikan Cerita";
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      const missingEl = validateRubricAndOverallStep(v.id);
      const alertEl = document.getElementById("step-alert");
      if (missingEl) {
        alertEl.textContent =
          `Mohon lengkapi semua butir (${itemRange}) dan penilaian secara umum (0–5 bintang) sebelum melanjutkan.`;
        alertEl.classList.remove("hidden");
        missingEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      goToStep(currentStepIndex + 1);
    });
  }

  // --- COLLAPSIBLE VIGNETTE SUMMARY FOR VIGNETTE CSA & MF-DPM ---
  function renderVignetteRefCardHtml(cls, focusIds, compactMode) {
    const vignettes = getClassVignettes(cls);
    const focusList = Array.isArray(focusIds) ? focusIds : [];
    const defaultTab =
      (focusList.length > 0 && vignettes.some((v) => v.id === focusList[0]) ? focusList[0] : "") ||
      (vignettes.some((v) => v.id === vigRefActiveTab) ? vigRefActiveTab : "") ||
      (vignettes[0] ? vignettes[0].id : "");
    vigRefActiveTab = defaultTab;

    const tabsHtml = vignettes
      .map((v) => {
        const isActive = v.id === defaultTab;
        const isFocused = focusList.includes(v.id);
        return `
          <button
            type="button"
            class="arc-seg-btn ${isActive ? "active" : ""}"
            data-vig-tab="${escapeHtml(v.id)}"
            aria-selected="${isActive ? "true" : "false"}"
          >
            ${isFocused ? '<span class="vig-tab-focus-dot" title="Sedang dibandingkan"></span>' : ""}
            <span>${escapeHtml(v.id)} · ${escapeHtml(v.name)}</span>
          </button>
        `;
      })
      .join("");

    const panelsHtml = vignettes
      .map((v) => {
        const isActive = v.id === defaultTab;
        const paras = (v.paragraphs || [v.story]).map((p) => `<p>${p}</p>`).join("");
        return `
          <div class="vig-tab-panel ${isActive ? "" : "hidden"}" data-vig-panel="${escapeHtml(v.id)}">
            ${paras}
          </div>
        `;
      })
      .join("");

    return `
      <div class="vig-ref-compact ${compactMode ? "vig-ref-inline" : ""}" id="vignette-ref-sticky">
        <div class="vig-ref-bar">
          <button type="button" id="btn-toggle-vig-ref" class="btn-toggle-story" aria-expanded="${!vigRefCollapsed}">
            ${vigRefCollapsed ? "Lihat Cerita Kasus" : "Sembunyikan Cerita Kasus"}
          </button>
        </div>
        <div class="vignette-story-body ${vigRefCollapsed ? "hidden" : ""}" id="vig-ref-body">
          <div class="vig-tabs arc-segmented" role="tablist" aria-label="Pilih tokoh profil kasus">
            <span class="arc-seg-indicator" aria-hidden="true"></span>
            ${tabsHtml}
          </div>
          ${panelsHtml}
        </div>
      </div>
    `;
  }

  function bindVignetteRefToggle() {
    const btn = document.getElementById("btn-toggle-vig-ref");
    const body = document.getElementById("vig-ref-body");
    if (btn && body) {
      btn.addEventListener("click", () => {
        vigRefCollapsed = !vigRefCollapsed;
        body.classList.toggle("hidden", vigRefCollapsed);
        btn.setAttribute("aria-expanded", String(!vigRefCollapsed));
        btn.textContent = vigRefCollapsed ? "Lihat Cerita Kasus" : "Sembunyikan Cerita Kasus";
        if (!vigRefCollapsed) initAllSegmentedControls();
      });
    }

    appRoot.querySelectorAll("[data-vig-tab]").forEach((tabBtn) => {
      tabBtn.addEventListener("click", () => {
        const targetVigId = tabBtn.dataset.vigTab;
        vigRefActiveTab = targetVigId;
        appRoot.querySelectorAll("[data-vig-tab]").forEach((b) => {
          const act = b.dataset.vigTab === targetVigId;
          b.classList.toggle("active", act);
          b.setAttribute("aria-selected", act ? "true" : "false");
        });
        positionSegmentedIndicator(tabBtn.closest(".arc-segmented"));
        appRoot.querySelectorAll("[data-vig-panel]").forEach((p) => {
          p.classList.toggle("hidden", p.dataset.vigPanel !== targetVigId);
        });
      });
    });
    initAllSegmentedControls();
  }

  // --- SHARED CSA BOARD (FOCUSED STAGE TABS + SLIDERS + +SISA + SEGMENTED BAR) ---
  function renderCsaBoard(cfg) {
    const {
      stages,
      targets,
      totalPts,
      perMember,
      getVal,
      setVal,
      evaluateStage,
      isListMode,
      setListMode,
      activeIdx,
      setActiveIdx,
      bannerHtml,
      refHtml,
      infoHtml,
      errorAlertText,
      unitLabel = "Proses",
      onBindExtra
    } = cfg;

    const statusBadgeInfo = (ev) => {
      if (ev.ok) return { cls: "csa-ok", text: `Pas: ${ev.sum}/${ev.total}` };
      if (!ev.complete) {
        return {
          cls: ev.remaining < 0 ? "csa-err" : "csa-warn",
          text: `Sisa: ${ev.remaining} / ${ev.total}`
        };
      }
      if (ev.isEqualSplit) return { cls: "csa-err", text: "Tidak boleh sama rata" };
      return {
        cls: "csa-err",
        text: ev.remaining > 0 ? `Kurang ${ev.remaining} (${ev.sum}/${ev.total})` : `Lebih ${Math.abs(ev.remaining)} (${ev.sum}/${ev.total})`
      };
    };

    const safeIdx = Math.max(0, Math.min(stages.length - 1, activeIdx));
    setActiveIdx(safeIdx);
    const visibleStages = isListMode ? stages : [stages[safeIdx]];

    const navPillsHtml = stages
      .map((st, i) => {
        const ev = evaluateStage(st.id);
        const clsName = i === safeIdx && !isListMode ? "active" : ev.ok ? "done" : "";
        return `<button type="button" class="csa-stage-pill ${clsName}" data-csa-nav="${i}"><span class="csa-pill-code">${escapeHtml(st.id)}</span>${ev.ok ? '<span class="csa-pill-check" aria-hidden="true">&#10003;</span>' : ""}</button>`;
      })
      .join("");

    const cardsHtml = visibleStages
      .map((st) => {
        const ev = evaluateStage(st.id);
        const badge = statusBadgeInfo(ev);

        const rowsHtml = targets
          .map((t, tIdx) => {
            const val = getVal(st.id, t.id);
            const numVal = val !== null ? val : 0;
            const dotColor = t.color || CSA_PALETTE[tIdx % CSA_PALETTE.length];
            const sliderPct = totalPts > 0 ? Math.max(0, Math.min(100, (numVal / totalPts) * 100)) : 0;
            return `
              <div class="csa-member-row" style="--member-color:${dotColor};">
                <div class="csa-member-name">
                  <span class="csa-color-dot" style="background:${dotColor};"></span>
                  <span>${escapeHtml(t.label)}</span>
                  ${t.isSelf ? '<span class="self-badge">Anda</span>' : ""}
                </div>
                <div class="csa-member-controls">
                  <input
                    type="range"
                    min="0"
                    max="${totalPts}"
                    step="1"
                    class="csa-slider"
                    style="--slider-pct:${sliderPct.toFixed(1)}%;"
                    data-csa-slider="1"
                    data-csa-stage="${escapeHtml(st.id)}"
                    data-csa-target="${escapeHtml(t.id)}"
                    value="${numVal}"
                    aria-label="Geser poin ${escapeHtml(t.label)} pada ${escapeHtml(st.id)}"
                  />
                  <div class="csa-stepper">
                    <button
                      type="button"
                      class="csa-step-btn"
                      data-csa-step="-1"
                      data-csa-stage="${escapeHtml(st.id)}"
                      data-csa-target="${escapeHtml(t.id)}"
                      aria-label="Kurangi poin ${escapeHtml(t.label)}"
                    >&minus;</button>
                    <input
                      type="number"
                      min="0"
                      max="${totalPts}"
                      step="1"
                      inputmode="numeric"
                      class="csa-input"
                      data-csa-input="1"
                      data-csa-stage="${escapeHtml(st.id)}"
                      data-csa-target="${escapeHtml(t.id)}"
                      value="${val !== null ? val : ""}"
                      placeholder="0"
                      aria-label="Poin ${escapeHtml(t.label)} pada ${escapeHtml(st.id)}"
                    />
                    <button
                      type="button"
                      class="csa-step-btn"
                      data-csa-step="1"
                      data-csa-stage="${escapeHtml(st.id)}"
                      data-csa-target="${escapeHtml(t.id)}"
                      aria-label="Tambah poin ${escapeHtml(t.label)}"
                    >+</button>
                  </div>
                </div>
              </div>
            `;
          })
          .join("");

        const segsHtml = targets
          .map((t, tIdx) => {
            const val = getVal(st.id, t.id) || 0;
            const pct = totalPts > 0 ? Math.min(100, (val / totalPts) * 100) : 0;
            const segColor = t.color || CSA_PALETTE[tIdx % CSA_PALETTE.length];
            return `<div class="csa-dist-seg" data-csa-seg="${escapeHtml(st.id)}:${escapeHtml(t.id)}" style="width:${pct.toFixed(1)}%;background:${segColor};" title="${escapeHtml(t.label)}: ${val}"></div>`;
          })
          .join("");

        const stageNavFooter = "";

        return `
          <article class="csa-card" id="csa-card-${escapeHtml(st.id)}">
            <div class="csa-header-row">
              <div class="item-header">
                <span class="item-code">${escapeHtml(st.id)}</span>
                <h3 class="item-title">${st.title}</h3>
              </div>
              <span class="csa-status-pill ${badge.cls}" id="csa-status-${escapeHtml(st.id)}">${escapeHtml(badge.text)}</span>
            </div>
            <div class="csa-dist-bar ${ev.remaining < 0 ? "csa-dist-bar-over" : ""}" id="csa-bar-${escapeHtml(st.id)}" aria-hidden="true">${segsHtml}</div>
            <div class="csa-member-list">
              ${rowsHtml}
            </div>
            <div class="item-error-msg hidden" id="csa-err-${escapeHtml(st.id)}"></div>
            ${stageNavFooter}
          </article>
        `;
      })
      .join("");

    const commitStageZeros = (stageId) => {
      const ev = evaluateStage(stageId);
      if (!ev.ok) return;
      targets.forEach((t) => {
        if (getVal(stageId, t.id) === null) {
          setVal(stageId, t.id, 0);
        }
      });
    };

    const nextLabel = getNextStepLabel(steps[currentStepIndex + 1]);
    const isFocusedMulti = !isListMode && stages.length > 1;
    const prevBtnLabel = isFocusedMulti && safeIdx > 0 ? `&larr; ${unitLabel} Sebelumnya` : "&larr; Sebelumnya";
    const nextBtnLabel = isFocusedMulti && safeIdx < stages.length - 1 ? `${unitLabel} Berikutnya &rarr;` : nextLabel;

    appRoot.innerHTML = `
      ${bannerHtml}
      ${refHtml || ""}
      <p class="instruction-strip">${infoHtml}</p>
      <div class="csa-toolbar">
        <div class="csa-stage-nav" aria-label="Pilih ${escapeHtml(unitLabel.toLowerCase())} distribusi poin">${navPillsHtml}</div>
        <div class="csa-toolbar-right">
          <div class="arc-segmented" role="group" aria-label="Mode tampilan distribusi poin">
            <span class="arc-seg-indicator" aria-hidden="true"></span>
            <button type="button" class="arc-seg-btn" data-csa-mode="focus" aria-pressed="${!isListMode ? "true" : "false"}">Fokus</button>
            <button type="button" class="arc-seg-btn" data-csa-mode="all" aria-pressed="${isListMode ? "true" : "false"}">Semua ${escapeHtml(unitLabel)}</button>
          </div>
        </div>
      </div>
      ${cardsHtml}
      <div id="step-alert" class="alert alert-danger hidden"></div>
      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">${prevBtnLabel}</button>
        <button type="button" id="btn-next" class="btn btn-primary">${nextBtnLabel}</button>
      </div>
    `;

    if (onBindExtra) onBindExtra();
    initAllSegmentedControls();

    const refreshStageDom = (stageId) => {
      const ev = evaluateStage(stageId);
      const badge = statusBadgeInfo(ev);
      const pill = document.getElementById(`csa-status-${stageId}`);
      if (pill) {
        pill.className = `csa-status-pill ${badge.cls}`;
        pill.textContent = badge.text;
        void pill.offsetWidth;
        pill.classList.add("arc-num-pop");
      }
      const bar = document.getElementById(`csa-bar-${stageId}`);
      if (bar) {
        bar.classList.toggle("csa-dist-bar-over", ev.remaining < 0);
      }
      const card = document.getElementById(`csa-card-${stageId}`);
      const err = document.getElementById(`csa-err-${stageId}`);
      if (ev.ok && card && err) {
        card.classList.remove("item-invalid");
        err.classList.add("hidden");
      }
      const navIdx = stages.findIndex((s) => s.id === stageId);
      if (navIdx >= 0) {
        const navBtn = appRoot.querySelector(`[data-csa-nav="${navIdx}"]`);
        if (navBtn) {
          const isActive = navIdx === safeIdx && !isListMode;
          navBtn.className = `csa-stage-pill ${isActive ? "active" : ev.ok ? "done" : ""}`;
          navBtn.innerHTML = `<span class="csa-pill-code">${escapeHtml(stageId)}</span>${ev.ok ? '<span class="csa-pill-check" aria-hidden="true">&#10003;</span>' : ""}`;
        }
      }
      let usedPct = 0;
      targets.forEach((t) => {
        const val = getVal(stageId, t.id) || 0;
        const seg = appRoot.querySelector(`[data-csa-seg="${CSS.escape(stageId)}:${CSS.escape(t.id)}"]`);
        if (seg) {
          const pct = totalPts > 0 ? Math.max(0, Math.min(100 - usedPct, (val / totalPts) * 100)) : 0;
          usedPct += pct;
          seg.style.width = `${pct.toFixed(1)}%`;
          seg.title = `${t.label}: ${val}`;
        }
      });
    };

    const syncTargetControls = (stageId, targetId, nextVal) => {
      const inp = appRoot.querySelector(
        `input[data-csa-input][data-csa-stage="${CSS.escape(stageId)}"][data-csa-target="${CSS.escape(targetId)}"]`
      );
      if (inp) inp.value = nextVal === null ? "" : String(nextVal);
      const sld = appRoot.querySelector(
        `input[data-csa-slider][data-csa-stage="${CSS.escape(stageId)}"][data-csa-target="${CSS.escape(targetId)}"]`
      );
      if (sld) {
        const eff = nextVal === null ? 0 : nextVal;
        sld.value = String(eff);
        const pct = totalPts > 0 ? Math.max(0, Math.min(100, (eff / totalPts) * 100)) : 0;
        sld.style.setProperty("--slider-pct", `${pct.toFixed(1)}%`);
      }
      refreshStageDom(stageId);
    };

    appRoot.querySelectorAll("[data-csa-input]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const stId = inp.dataset.csaStage;
        const tId = inp.dataset.csaTarget;
        const raw = inp.value.trim();
        if (raw === "") {
          setVal(stId, tId, null);
          syncTargetControls(stId, tId, null);
        } else {
          let n = parseInt(raw, 10);
          if (isNaN(n) || n < 0) n = 0;
          if (n > totalPts) n = totalPts;
          setVal(stId, tId, n);
          syncTargetControls(stId, tId, n);
        }
      });
    });

    appRoot.querySelectorAll("[data-csa-slider]").forEach((sld) => {
      sld.addEventListener("input", () => {
        const stId = sld.dataset.csaStage;
        const tId = sld.dataset.csaTarget;
        const n = Math.max(0, Math.min(totalPts, parseInt(sld.value, 10) || 0));
        setVal(stId, tId, n);
        syncTargetControls(stId, tId, n);
      });
    });

    appRoot.querySelectorAll("[data-csa-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const delta = Number(btn.dataset.csaStep);
        const stId = btn.dataset.csaStage;
        const tId = btn.dataset.csaTarget;
        const cur = getVal(stId, tId);
        let next = cur === null ? (delta > 0 ? 1 : 0) : cur + delta;
        next = Math.max(0, Math.min(totalPts, next));
        setVal(stId, tId, next);
        syncTargetControls(stId, tId, next);
      });
    });

    const renderKeepScroll = () => {
      const keepY = window.scrollY;
      render();
      window.scrollTo(0, keepY);
      requestAnimationFrame(() => window.scrollTo(0, keepY));
    };

    appRoot.querySelectorAll("[data-csa-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!isListMode && stages[safeIdx]) {
          commitStageZeros(stages[safeIdx].id);
        }
        setActiveIdx(Number(btn.dataset.csaNav));
        setListMode(false);
        renderKeepScroll();
      });
    });

    appRoot.querySelectorAll("[data-csa-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextListMode = btn.dataset.csaMode === "all";
        if (nextListMode === isListMode) return;
        if (!isListMode && stages[safeIdx]) {
          commitStageZeros(stages[safeIdx].id);
        }
        setListMode(nextListMode);
        renderKeepScroll();
      });
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      if (isFocusedMulti && safeIdx > 0) {
        commitStageZeros(stages[safeIdx].id);
        setActiveIdx(safeIdx - 1);
        renderKeepScroll();
        return;
      }
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      if (isFocusedMulti && safeIdx < stages.length - 1) {
        const curSt = stages[safeIdx];
        const ev = evaluateStage(curSt.id);
        if (!ev.ok) {
          const card = document.getElementById(`csa-card-${curSt.id}`);
          const err = document.getElementById(`csa-err-${curSt.id}`);
          if (card) card.classList.add("item-invalid");
          if (err) {
            err.textContent = ev.message;
            err.classList.remove("hidden");
          }
          const alertEl = document.getElementById("step-alert");
          alertEl.textContent = ev.message;
          alertEl.classList.remove("hidden");
          if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
        commitStageZeros(curSt.id);
        setActiveIdx(safeIdx + 1);
        renderKeepScroll();
        return;
      }

      let firstMissingIdx = -1;
      let firstMissingEl = null;
      stages.forEach((st, idx) => {
        const ev = evaluateStage(st.id);
        if (ev.ok) commitStageZeros(st.id);
        if (!ev.ok && firstMissingIdx === -1) firstMissingIdx = idx;
        const card = document.getElementById(`csa-card-${st.id}`);
        const err = document.getElementById(`csa-err-${st.id}`);
        if (card) card.classList.toggle("item-invalid", !ev.ok);
        if (err) {
          err.textContent = ev.message;
          err.classList.toggle("hidden", ev.ok);
        }
        if (!ev.ok && !firstMissingEl) firstMissingEl = card;
      });

      if (firstMissingIdx !== -1) {
        if (!isListMode && firstMissingIdx !== safeIdx) {
          setActiveIdx(firstMissingIdx);
          render();
          const targetSt = stages[firstMissingIdx];
          const ev = evaluateStage(targetSt.id);
          const card = document.getElementById(`csa-card-${targetSt.id}`);
          const err = document.getElementById(`csa-err-${targetSt.id}`);
          if (card) card.classList.add("item-invalid");
          if (err) {
            err.textContent = ev.message;
            err.classList.remove("hidden");
          }
        }
        const alertEl = document.getElementById("step-alert");
        alertEl.textContent = errorAlertText;
        alertEl.classList.remove("hidden");
        const scrollEl = document.querySelector(".csa-card.item-invalid") || alertEl;
        scrollEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      goToStep(currentStepIndex + 1);
    });
  }

  // --- STEP 3b: VIGNETTE CSA (30 POIN PER PROSES/KLASTER, TANPA DIRI SENDIRI) ---
  function renderVignetteCsaStep() {
    const cls = getSelectedClass();
    const stages = getVigCsaStages(cls);
    const isItemLevel = Boolean(cls && cls.mfdpm && cls.mfdpm.dimensions === "all_items");
    const unitLabel = isItemLevel ? "Proses" : "Klaster";
    const vignettes = getClassVignettes(cls);
    const totalPts = getVigCsaTotalPoints(cls);
    const perMember = (cls && cls.csa && Number(cls.csa.pointsPerMember)) || 10;

    renderCsaBoard({
      stages,
      targets: vignettes.map((v) => ({
        id: v.id,
        label: `${v.id} — ${v.name}`,
        isSelf: false,
        color: getVignetteColor(v.id, cls)
      })),
      totalPts,
      perMember,
      getVal: getVigCsaValue,
      setVal: setVigCsaValue,
      evaluateStage: (id) => evaluateVigCsaCluster(id, cls),
      isListMode: vigCsaListMode,
      setListMode: (v) => { vigCsaListMode = v; },
      activeIdx: vigCsaStageIdx,
      setActiveIdx: (v) => { vigCsaStageIdx = v; },
      bannerHtml: `
        <div class="target-banner">
          <div class="target-kicker">Fiktif &middot; Distribusi Poin</div>
          <h2>Distribusi ${totalPts} Poin per ${unitLabel}</h2>
          <p class="target-sub">${vignettes.map((v) => escapeHtml(v.name)).join(", ")} &bull; Acuan rata-rata: ${perMember} poin/tokoh</p>
        </div>
      `,
      refHtml: renderVignetteRefCardHtml(cls),
      infoHtml: `Format ini melihat porsi kontribusi relatif ketiga tokoh kasus pada setiap ${unitLabel.toLowerCase()}. Bagikan <strong>${totalPts} poin</strong> untuk ${vignettes.map((v) => escapeHtml(v.name)).join(", ")}&mdash;berikan lebih besar pada yang lebih banyak berperan di ${unitLabel.toLowerCase()} tersebut (angka <strong>0</strong> diperbolehkan, tidak boleh sama rata). Geser <em>slider</em>, ketik angka, atau tekan <strong>&minus; / +</strong> (tersedia mode <strong>Fokus</strong> per ${unitLabel.toLowerCase()} atau <strong>Semua ${unitLabel}</strong>).`,
      errorAlertText: `Mohon pastikan setiap ${unitLabel.toLowerCase()} berjumlah ${totalPts} poin dan tidak dibagi sama rata sebelum melanjutkan.`,
      unitLabel,
      onBindExtra: bindVignetteRefToggle
    });
  }

  // --- SHARED MF-DPM STACKED CARD DECK (INSPIRED BY TOLEMETRI TD-3) ---
  function renderMfdpmDeckView(cfg) {
    const {
      deckKey,
      cards,
      shortLeft,
      shortRight,
      leftColor,
      rightColor,
      vsCardHtml,
      refHtml,
      infoHtml,
      nextLabel,
      onBindExtra
    } = cfg;

    const lCol = leftColor || "#3b82f6";
    const rCol = rightColor || "#10b981";

    if (!deckState[deckKey]) {
      const firstUnanswered = cards.findIndex((c) => c.getVal() === null);
      deckState[deckKey] = {
        idx: firstUnanswered === -1 ? cards.length : firstUnanswered,
        listMode: false,
        lastSwipeDir: {},
        enterAnim: "pop",
        editingFromDone: false
      };
    }
    const ds = deckState[deckKey];
    if (!ds.lastSwipeDir) ds.lastSwipeDir = {};
    if (!ds.enterAnim) ds.enterAnim = "pop";
    const visibleCards = cards.filter((c) => !c.isAc2);
    const allDone = cards.every((c) => c.getVal() !== null);

    const ptsLabelMap = { 3: "3 – 0", 2: "2 – 1", 1: "1 – 2", 0: "0 – 3" };
    const makeOptions = (isAc2) => [
      {
        catY: 3,
        pts: "3 – 0",
        subDesktop: `${shortLeft} jauh lebih berkontribusi`,
        subMobile: "\u2190 Jauh lebih"
      },
      {
        catY: 2,
        pts: "2 – 1",
        subDesktop: `${shortLeft} sedikit lebih berkontribusi`,
        subMobile: "\u2190 Sedikit lebih"
      },
      {
        catY: 1,
        pts: "1 – 2",
        subDesktop: `${shortRight} sedikit lebih berkontribusi`,
        subMobile: "Sedikit lebih \u2192"
      },
      {
        catY: 0,
        pts: "0 – 3",
        subDesktop: `${shortRight} jauh lebih berkontribusi`,
        subMobile: "Jauh lebih \u2192"
      }
    ];

    const renderButtons = (cardObj, isPreview) => {
      const chosen = cardObj.getVal();
      return makeOptions(cardObj.isAc2)
        .map((o) => {
          const sel = chosen === o.catY;
          const sideClass = o.catY >= 2 ? "mfdpm-btn-left" : "mfdpm-btn-right";
          const interactiveAttrs = isPreview
            ? ""
            : `data-deck-card="${escapeHtml(cardObj.id)}" data-deck-cat="${o.catY}" aria-pressed="${sel ? "true" : "false"}"`;
          return `
            <button
              type="button"
              class="mfdpm-btn ${sideClass} ${sel ? "selected" : ""}"
              ${interactiveAttrs}
              ${isPreview ? 'tabindex="-1"' : ""}
            >
              <span class="mfdpm-pts">${o.pts}</span>
              <span class="mfdpm-sub mfdpm-sub-desktop">${escapeHtml(o.subDesktop)}</span>
              <span class="mfdpm-sub mfdpm-sub-mobile">${escapeHtml(o.subMobile)}</span>
            </button>
          `;
        })
        .join("");
    };

    let mainAreaHtml = "";
    if (ds.listMode) {
      const cardsHtml = cards
        .map((c) => {
          const curVal = c.getVal();
          return `
          <article class="mfdpm-card" id="deck-list-card-${escapeHtml(c.id)}" ${curVal !== null ? `data-score-tint="${curVal}"` : ""}>
            <div class="deck-card-tint-layer" aria-hidden="true"></div>
            <div class="deck-card-ratio-bar" aria-hidden="true"></div>
            <div class="item-header">
              <span class="item-code">${escapeHtml(c.code)}</span>
              <h3 class="item-title">${c.title}</h3>
            </div>
            <div class="mfdpm-choices" role="group" aria-label="Pembagian 3 poin untuk ${escapeHtml(c.plainTitle || c.code)}">
              ${renderButtons(c)}
            </div>
            <div class="item-error-msg hidden" id="deck-list-err-${escapeHtml(c.id)}">
              Pilih salah satu pembagian poin untuk ${escapeHtml(c.code)}.
            </div>
          </article>
        `;
        })
        .join("");
      mainAreaHtml = `
        <div class="deck-topbar">
          <span class="deck-counter">${visibleCards.filter((c) => c.getVal() !== null).length} / ${visibleCards.length} terisi</span>
          <div class="arc-segmented" role="group" aria-label="Mode tampilan perbandingan">
            <span class="arc-seg-indicator" aria-hidden="true"></span>
            <button type="button" class="arc-seg-btn" data-deck-mode="deck" aria-pressed="false">Mode Kartu</button>
            <button type="button" class="arc-seg-btn" data-deck-mode="list" aria-pressed="true">Lihat Semua</button>
          </div>
        </div>
        ${cardsHtml}
      `;
    } else {
      let stageHtml = "";
      let topCounterText = `${visibleCards.length} / ${visibleCards.length} terisi`;
      if (allDone && ds.idx >= cards.length) {
        const summaryRows = visibleCards
          .map((c) => {
            const realIdx = cards.indexOf(c);
            const v = c.getVal();
            const sideColor = v >= 2 ? lCol : rCol;
            return `
              <button type="button" class="deck-done-row" data-deck-jump="${realIdx}">
                <span class="deck-done-label"><strong>${escapeHtml(c.code)}</strong> &middot; ${escapeHtml(c.plainTitle || c.code)}</span>
                <span class="score-pill deck-done-score" style="--pill-color:${escapeHtml(sideColor)};">${ptsLabelMap[v] || "-"}</span>
              </button>
            `;
          })
          .join("");
        stageHtml = `
          <div class="deck-arena deck-arena-done">
            <div class="arena-glow arena-glow-tl" aria-hidden="true"></div>
            <div class="arena-glow arena-glow-bl" aria-hidden="true"></div>
            <div class="arena-glow arena-glow-tr" aria-hidden="true"></div>
            <div class="arena-glow arena-glow-br" aria-hidden="true"></div>
            <div class="deck-done-card">
              <div class="deck-done-head">
                <strong>&#10003; Seluruh ${visibleCards.length} perbandingan pada pasangan ini telah terisi.</strong>
                <button type="button" class="btn btn-secondary btn-small" id="btn-deck-undo">&#8634; Ubah Kartu Terakhir</button>
              </div>
              <div class="deck-done-list">${summaryRows}</div>
            </div>
          </div>
        `;
      } else {
        const safeIdx = Math.max(0, Math.min(cards.length - 1, ds.idx));
        ds.idx = safeIdx;
        const activeCard = cards[safeIdx];
        const nextCard1 = cards[safeIdx + 1] || null;
        const nextCard2 = cards[safeIdx + 2] || null;
        const enterAnimClass =
          ds.enterAnim === "return-left"
            ? "anim-return-left"
            : ds.enterAnim === "return-right"
            ? "anim-return-right"
            : ds.enterAnim === "none"
            ? ""
            : "anim-pop";
        ds.enterAnim = "none";
        const visPos = Math.max(1, cards.slice(0, safeIdx + 1).filter((c) => !c.isAc2).length);
        topCounterText = `Kartu ${visPos} dari ${visibleCards.length}`;

        const renderPreviewCard = (cardObj, tierClass) => {
          if (!cardObj) return "";
          return `
            <article class="deck-card deck-card-behind ${tierClass}" aria-hidden="true">
              <div class="deck-card-top">
                <span class="item-code">${escapeHtml(cardObj.code)}</span>
              </div>
              <h3 class="deck-card-title">${cardObj.title}</h3>
              <div class="deck-drag-hint">
                <span>&larr; ${escapeHtml(shortLeft)}</span>
                <span class="deck-drag-hint-mid">Tarik ke sudut atau pilih tombol</span>
                <span>${escapeHtml(shortRight)} &rarr;</span>
              </div>
              <div class="deck-card-shade" aria-hidden="true"></div>
            </article>
          `;
        };

        const curVal = activeCard.getVal();

        stageHtml = `
          <div class="deck-td3-root">
            <div class="deck-arena" id="deck-arena">
              <div class="arena-glow arena-glow-tl" aria-hidden="true"></div>
              <div class="arena-glow arena-glow-bl" aria-hidden="true"></div>
              <div class="arena-glow arena-glow-tr" aria-hidden="true"></div>
              <div class="arena-glow arena-glow-br" aria-hidden="true"></div>
              <span class="arena-corner arena-corner-tl" aria-hidden="true">3&ndash;0</span>
              <span class="arena-corner arena-corner-bl" aria-hidden="true">2&ndash;1</span>
              <span class="arena-corner arena-corner-tr" aria-hidden="true">0&ndash;3</span>
              <span class="arena-corner arena-corner-br" aria-hidden="true">1&ndash;2</span>
              <div class="deck-stage" id="deck-stage">
                ${renderPreviewCard(nextCard2, "deck-card-behind-2")}
                ${renderPreviewCard(nextCard1, "deck-card-behind-1")}
                <article class="deck-card deck-card-front ${enterAnimClass}" id="active-deck-card" ${curVal !== null ? `data-score-tint="${curVal}"` : ""}>
                  <div class="deck-card-tint-layer" aria-hidden="true"></div>
                  <div class="deck-card-ratio-bar" aria-hidden="true"></div>
                  <div class="deck-card-top">
                    <span class="item-code">${escapeHtml(activeCard.code)}</span>
                  </div>
                  <h3 class="deck-card-title">${activeCard.title}</h3>
                  <div class="deck-drag-hint">
                    <span>&larr; ${escapeHtml(shortLeft)}</span>
                    <span class="deck-drag-hint-mid">Tarik ke sudut atau pilih tombol</span>
                    <span>${escapeHtml(shortRight)} &rarr;</span>
                  </div>
                </article>
              </div>
              <div class="deck-action-bar" id="deck-action-bar">
                <div class="mfdpm-choices" role="group" aria-label="Pembagian 3 poin untuk ${escapeHtml(activeCard.plainTitle || activeCard.code)}">
                  ${renderButtons(activeCard)}
                </div>
                <div class="item-error-msg hidden" id="deck-active-err">
                  Pilih salah satu pembagian poin untuk ${escapeHtml(activeCard.code)}.
                </div>
              </div>
            </div>
            <div class="deck-controls deck-controls-outer">
              <button type="button" id="btn-deck-undo" class="btn btn-secondary btn-small" ${safeIdx === 0 ? "disabled" : ""}>
                &#8634; Urungkan
              </button>
            </div>
          </div>
        `;
      }

      mainAreaHtml = `
        <div class="deck-wrapper">
          <div class="deck-topbar">
            <span class="deck-counter">${topCounterText}</span>
            <div class="arc-segmented" role="group" aria-label="Mode tampilan perbandingan">
              <span class="arc-seg-indicator" aria-hidden="true"></span>
              <button type="button" class="arc-seg-btn" data-deck-mode="deck" aria-pressed="true">Mode Kartu</button>
              <button type="button" class="arc-seg-btn" data-deck-mode="list" aria-pressed="false">Lihat Semua</button>
            </div>
          </div>
          ${stageHtml}
        </div>
      `;
    }

    const computeScoreRatio = () => {
      let leftPts = 0;
      let rightPts = 0;
      visibleCards.forEach((c) => {
        const v = c.getVal();
        if (v === null) return;
        const dec = decodeMfdpmCategory(v);
        leftPts += dec.poin_kiri;
        rightPts += dec.poin_kanan;
      });
      const sum = leftPts + rightPts;
      if (sum <= 0) return { leftPct: 0, rightPct: 0 };
      return {
        leftPct: (leftPts / sum) * 100,
        rightPct: (rightPts / sum) * 100
      };
    };

    const ratio = computeScoreRatio();
    const vsWrappedHtml = vsCardHtml.replace(
      "<!--MFDPM_SCORE_BAR-->",
      `<div class="mfdpm-score-bar" aria-hidden="true">
        <div class="mfdpm-score-seg mfdpm-score-seg-left" id="mfdpm-bar-left" style="width:${ratio.leftPct.toFixed(1)}%;"></div>
        <div class="mfdpm-score-seg mfdpm-score-seg-right" id="mfdpm-bar-right" style="width:${ratio.rightPct.toFixed(1)}%;"></div>
      </div>`
    );

    appRoot.innerHTML = `
      <div class="mfdpm-deck-theme" style="--left-color: ${escapeHtml(lCol)}; --right-color: ${escapeHtml(rCol)};">
        ${vsWrappedHtml}
        ${refHtml || ""}
        <p class="instruction-strip">${infoHtml}</p>
        ${mainAreaHtml}
      </div>
      <div id="step-alert" class="alert alert-danger hidden"></div>
      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">${nextLabel}</button>
      </div>
    `;

    if (onBindExtra) onBindExtra();
    initAllSegmentedControls();

    appRoot.querySelectorAll("[data-deck-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextListMode = btn.dataset.deckMode === "list";
        if (nextListMode === ds.listMode) return;
        ds.listMode = nextListMode;
        render();
      });
    });

    appRoot.querySelectorAll("[data-deck-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ds.editingFromDone = Boolean(btn.closest(".deck-done-list"));
        ds.idx = Number(btn.dataset.deckJump);
        ds.listMode = false;
        render();
      });
    });

    const btnUndo = document.getElementById("btn-deck-undo");
    if (btnUndo) {
      btnUndo.addEventListener("click", () => {
        ds.editingFromDone = false;
        if (ds.idx > 0) {
          const prevIdx = Math.min(cards.length - 1, ds.idx - 1);
          const prevCard = cards[prevIdx];
          const prevDir =
            (prevCard && ds.lastSwipeDir[prevCard.id]) ||
            (prevCard && prevCard.getVal() !== null && prevCard.getVal() >= 2 ? "left" : "right");
          ds.enterAnim = prevDir === "left" ? "return-left" : "return-right";
          ds.idx = prevIdx;
          render();
        }
      });
    }

    let isAnimating = false;

    const advanceAfterFlight = () => {
      if (ds.editingFromDone && cards.every((c) => c.getVal() !== null)) {
        ds.editingFromDone = false;
        ds.idx = cards.length;
        render();
        return;
      }
      ds.editingFromDone = false;
      const nextUnanswered = cards.findIndex((c, idx) => idx > ds.idx && c.getVal() === null);
      if (nextUnanswered !== -1) {
        ds.idx = nextUnanswered;
      } else if (ds.idx < cards.length - 1 && !cards.every((c) => c.getVal() !== null)) {
        ds.idx = cards.findIndex((c) => c.getVal() === null);
      } else {
        ds.idx = ds.idx + 1;
      }
      render();
    };

    const setArenaQuad = (catY, tintCardEl, savedVal) => {
      const arenaEl = document.getElementById("deck-arena");
      const actionScope = document.getElementById("deck-action-bar");
      if (arenaEl) {
        if (catY === null || catY === undefined) {
          arenaEl.removeAttribute("data-active-quad");
        } else {
          arenaEl.setAttribute("data-active-quad", String(catY));
        }
      }
      if (actionScope) {
        actionScope.querySelectorAll("[data-deck-cat]").forEach((b) => {
          b.classList.toggle("quad-active", catY !== null && Number(b.dataset.deckCat) === catY);
        });
      }
      if (tintCardEl) {
        const eff = catY !== null && catY !== undefined ? catY : savedVal;
        if (eff !== null && eff !== undefined) {
          tintCardEl.setAttribute("data-score-tint", String(eff));
        } else {
          tintCardEl.removeAttribute("data-score-tint");
        }
      }
    };

    const commitDeckDecision = (cardObj, catY, dragInfo) => {
      if (isAnimating) return;
      cardObj.setVal(catY);
      ds.lastSwipeDir[cardObj.id] = catY >= 2 ? "left" : "right";
      ds.enterAnim = "none";

      const actionScope = document.getElementById("deck-action-bar") || appRoot;
      actionScope.querySelectorAll(`[data-deck-card="${CSS.escape(cardObj.id)}"][data-deck-cat]`).forEach((b) => {
        const sel = Number(b.dataset.deckCat) === catY;
        b.classList.toggle("selected", sel);
        b.setAttribute("aria-pressed", sel ? "true" : "false");
      });
      const err = document.getElementById("deck-active-err");
      if (err) err.classList.add("hidden");

      const nextRatio = computeScoreRatio();
      const barL = document.getElementById("mfdpm-bar-left");
      const barR = document.getElementById("mfdpm-bar-right");
      if (barL) barL.style.width = `${nextRatio.leftPct.toFixed(1)}%`;
      if (barR) barR.style.width = `${nextRatio.rightPct.toFixed(1)}%`;

      const activeCardEl = document.getElementById("active-deck-card");
      if (!activeCardEl) return;

      isAnimating = true;
      setArenaQuad(catY, activeCardEl, catY);

      const stageEl = document.getElementById("deck-stage");
      if (stageEl) stageEl.style.setProperty("--lift", "1");
      const behind1 = appRoot.querySelector(".deck-card-behind-1");
      const behind2 = appRoot.querySelector(".deck-card-behind-2");
      if (behind1) behind1.classList.add("promoting");
      if (behind2) behind2.classList.add("promoting-2");

      activeCardEl.setAttribute("data-flying", "true");
      activeCardEl.classList.remove("anim-pop", "anim-return-left", "anim-return-right");

      const dir = catY >= 2 ? -1 : 1;
      const isTop = catY === 3 || catY === 0;
      const reach = (activeCardEl.offsetWidth || 320) * 1.32;
      const endX = dir * reach;
      const baseY = dragInfo ? dragInfo.ry : 0;
      const endY = baseY + (isTop ? -95 : 125);
      const endRot = dir * (isTop ? 12 : 9);
      const flightMs = dragInfo ? 540 : 600;
      activeCardEl.style.transition = `transform ${flightMs}ms cubic-bezier(0.22, 1, 0.36, 1), opacity 340ms ease ${dragInfo ? 180 : 220}ms`;
      requestAnimationFrame(() => {
        activeCardEl.style.transform = `translate3d(${endX}px, ${endY}px, 0) rotate(${endRot}deg)`;
        activeCardEl.style.opacity = "0";
      });
      setTimeout(advanceAfterFlight, flightMs - 20);
    };

    appRoot.querySelectorAll("[data-deck-cat]").forEach((btn) => {
      if (!ds.listMode) {
        btn.addEventListener("pointerenter", () => {
          if (isAnimating) return;
          const activeCardEl = document.getElementById("active-deck-card");
          const activeObj = cards[ds.idx];
          setArenaQuad(Number(btn.dataset.deckCat), activeCardEl, activeObj ? activeObj.getVal() : null);
        });
        btn.addEventListener("pointerleave", () => {
          if (isAnimating) return;
          const activeCardEl = document.getElementById("active-deck-card");
          const activeObj = cards[ds.idx];
          setArenaQuad(null, activeCardEl, activeObj ? activeObj.getVal() : null);
        });
      }

      btn.addEventListener("click", () => {
        if (isAnimating) return;
        const cardId = btn.dataset.deckCard;
        const catY = Number(btn.dataset.deckCat);
        const cardObj = cards.find((c) => c.id === cardId);
        if (!cardObj) return;

        if (ds.listMode) {
          cardObj.setVal(catY);
          ds.lastSwipeDir[cardId] = catY >= 2 ? "left" : "right";
          ds.enterAnim = "pop";
          const listCard = document.getElementById(`deck-list-card-${cardId}`);
          if (listCard) {
            listCard.classList.remove("item-invalid");
            listCard.setAttribute("data-score-tint", String(catY));
            const err = document.getElementById(`deck-list-err-${cardId}`);
            if (err) err.classList.add("hidden");
            listCard.querySelectorAll("[data-deck-cat]").forEach((b) => {
              const sel = Number(b.dataset.deckCat) === catY;
              b.classList.toggle("selected", sel);
              b.setAttribute("aria-pressed", sel ? "true" : "false");
            });
          }
          const nextRatio = computeScoreRatio();
          const barL = document.getElementById("mfdpm-bar-left");
          const barR = document.getElementById("mfdpm-bar-right");
          if (barL) barL.style.width = `${nextRatio.leftPct.toFixed(1)}%`;
          if (barR) barR.style.width = `${nextRatio.rightPct.toFixed(1)}%`;
          const cntEl = appRoot.querySelector(".deck-counter");
          if (cntEl) cntEl.textContent = `${visibleCards.filter((c) => c.getVal() !== null).length} / ${visibleCards.length} terisi`;
          return;
        }

        commitDeckDecision(cardObj, catY, null);
      });
    });

    // Opsi 2: 4-Quadrant Drag & Flick Physics (Top-Left 3-0, Bottom-Left 2-1, Bottom-Right 1-2, Top-Right 0-3)
    if (!ds.listMode) {
      const activeCardEl = document.getElementById("active-deck-card");
      const stageEl = document.getElementById("deck-stage");
      const activeCardObj = cards[ds.idx];

      if (activeCardEl && activeCardObj) {
        let dragState = null;
        const resistY = (rawY) => {
          const abs = Math.abs(rawY);
          const free = 72;
          const stretch = 110;
          if (abs <= free) return rawY;
          return Math.sign(rawY) * (free + (1 - 1 / (((abs - free) * 0.55) / stretch + 1)) * stretch);
        };
        const catForOffset = (dx, dy) => {
          if (Math.abs(dx) < 28) return null;
          if (dx < 0) return dy < 0 ? 3 : 2;
          return dy < 0 ? 0 : 1;
        };

        activeCardEl.addEventListener("pointerdown", (e) => {
          if (isAnimating || e.button > 0) return;
          dragState = {
            id: e.pointerId,
            sx: e.clientX,
            sy: e.clientY,
            dx: 0,
            ry: 0,
            samples: [{ t: performance.now(), x: e.clientX }]
          };
          activeCardEl.setPointerCapture(e.pointerId);
          activeCardEl.setAttribute("data-dragging", "true");
          activeCardEl.classList.remove("anim-pop", "anim-return-left", "anim-return-right");
        });

        activeCardEl.addEventListener("pointermove", (e) => {
          if (!dragState || e.pointerId !== dragState.id || isAnimating) return;
          const dx = e.clientX - dragState.sx;
          const ry = resistY(e.clientY - dragState.sy);
          dragState.dx = dx;
          dragState.ry = ry;
          const now = performance.now();
          dragState.samples.push({ t: now, x: e.clientX });
          if (dragState.samples.length > 6) dragState.samples.shift();

          const rot = dx * 0.055;
          activeCardEl.style.transform = `translate3d(${dx}px, ${ry}px, 0) rotate(${rot.toFixed(2)}deg)`;
          if (stageEl) {
            const lift = Math.min(1, Math.hypot(dx, ry * 0.6) / 130);
            stageEl.style.setProperty("--lift", lift.toFixed(3));
          }

          const previewCat = catForOffset(dx, ry);
          setArenaQuad(previewCat, activeCardEl, activeCardObj.getVal());
        });

        const endDrag = (e, cancelled) => {
          if (!dragState || e.pointerId !== dragState.id) return;
          const cur = dragState;
          dragState = null;
          activeCardEl.removeAttribute("data-dragging");
          try {
            if (activeCardEl.hasPointerCapture(e.pointerId)) {
              activeCardEl.releasePointerCapture(e.pointerId);
            }
          } catch (err) {}

          const now = performance.now();
          const recent = cur.samples.filter((s) => now - s.t <= 80);
          let vx = 0;
          if (recent.length >= 2) {
            const dt = (recent[recent.length - 1].t - recent[0].t) / 1000;
            if (dt > 0) vx = (recent[recent.length - 1].x - recent[0].x) / dt;
          }

          const distOk = Math.hypot(cur.dx, cur.ry) >= 54 && Math.abs(cur.dx) >= 28;
          const flickOk = Math.abs(vx) > 420 && Math.abs(cur.dx) >= 20;
          const commitCat = !cancelled && (distOk || flickOk)
            ? catForOffset(cur.dx !== 0 ? cur.dx : vx, cur.ry)
            : null;

          if (commitCat !== null) {
            commitDeckDecision(activeCardObj, commitCat, { dx: cur.dx, ry: cur.ry });
          } else {
            activeCardEl.style.transition = "";
            activeCardEl.style.transform = "";
            if (stageEl) stageEl.style.setProperty("--lift", "0");
            setArenaQuad(null, activeCardEl, activeCardObj.getVal());
          }
        };

        activeCardEl.addEventListener("pointerup", (e) => endDrag(e, false));
        activeCardEl.addEventListener("pointercancel", (e) => endDrag(e, true));
      }
    }

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      const missingIdx = cards.findIndex((c) => c.getVal() === null);
      if (missingIdx !== -1) {
        if (!ds.listMode) {
          ds.idx = missingIdx;
          render();
          const err = document.getElementById("deck-active-err");
          const cardEl = document.getElementById("active-deck-card");
          if (cardEl) cardEl.classList.add("item-invalid");
          if (err) err.classList.remove("hidden");
        } else {
          cards.forEach((c) => {
            const ok = c.getVal() !== null;
            const lc = document.getElementById(`deck-list-card-${c.id}`);
            const le = document.getElementById(`deck-list-err-${c.id}`);
            if (lc) lc.classList.toggle("item-invalid", !ok);
            if (le) le.classList.toggle("hidden", ok);
          });
        }
        const alertEl = document.getElementById("step-alert");
        alertEl.textContent = "Mohon pilih pembagian 3 poin untuk seluruh bagian sebelum melanjutkan.";
        alertEl.classList.remove("hidden");
        alertEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      goToStep(currentStepIndex + 1);
    });
  }

  // --- STEP 3c: VIGNETTE MF-DPM (3 PASANGAN V1-V3 x 3 KLASTER) ---
  function renderVignetteMfdpmStep(step) {
    const cls = getSelectedClass();
    const pair = step.pair;
    const dims = getVigMfdpmDimensions(cls);
    const isLastVigMfdpm = step.indexInPhase === step.totalInPhase;
    const nextLabel = isLastVigMfdpm
      ? getNextStepLabel(steps[currentStepIndex + 1])
      : "Pasangan Berikutnya &rarr;";

    renderMfdpmDeckView({
      deckKey: `vig_${pair.id}`,
      cards: dims.map((dim) => ({
        id: dim.id,
        code: dim.id,
        title: dim.title,
        plainTitle: dim.plainTitle || dim.id,
        isAc2: false,
        getVal: () => getVigMfdpmChoice(pair.id, dim.id),
        setVal: (v) => setVigMfdpmChoice(pair.id, dim.id, v)
      })),
      shortLeft: pair.leftName,
      shortRight: pair.rightName,
      leftColor: getVignetteColor(pair.leftId, cls),
      rightColor: getVignetteColor(pair.rightId, cls),
      vsCardHtml: `
        <div class="mfdpm-sticky-vs">
          <span class="vignette-badge">Fiktif &middot; Perbandingan Berpasangan (${step.indexInPhase}/${step.totalInPhase})</span>
          <div class="mfdpm-vs-row">
            <div class="mfdpm-side mfdpm-side-left">
              <span class="mfdpm-avatar mfdpm-avatar-left" aria-hidden="true">${escapeHtml(getInitials(pair.leftName))}</span>
              <div class="mfdpm-side-text">
                <span class="mfdpm-side-label">Sisi Kiri (${escapeHtml(pair.leftId)})</span>
                <span class="mfdpm-side-name">${escapeHtml(pair.leftName)}</span>
              </div>
            </div>
            <span class="mfdpm-vs-sep">VS</span>
            <div class="mfdpm-side mfdpm-side-right">
              <div class="mfdpm-side-text">
                <span class="mfdpm-side-label">Sisi Kanan (${escapeHtml(pair.rightId)})</span>
                <span class="mfdpm-side-name">${escapeHtml(pair.rightName)}</span>
              </div>
              <span class="mfdpm-avatar mfdpm-avatar-right" aria-hidden="true">${escapeHtml(getInitials(pair.rightName))}</span>
            </div>
          </div>
          <!--MFDPM_SCORE_BAR-->
        </div>
      `,
      refHtml: renderVignetteRefCardHtml(cls, [pair.leftId, pair.rightId], false),
      infoHtml: `Pada format ini, Anda membandingkan kontribusi <strong>${escapeHtml(pair.leftName)}</strong> dan <strong>${escapeHtml(pair.rightName)}</strong> secara langsung di tiap ${dims.every((d) => /^B\d+/i.test(d.id)) ? "proses" : "klaster"}. Perhatikan posisi individu pada halaman ini. Bagikan <strong>3 poin</strong> tanpa nilai seri: pilih <strong>3&ndash;0 / 0&ndash;3</strong> jika salah satu jauh lebih besar kontribusinya, atau <strong>2&ndash;1 / 1&ndash;2</strong> jika keduanya sama-sama berperan namun ada yang sedikit lebih unggul. Tarik kartu ke sudut yang sesuai atau klik tombol skor di bawah (tersedia tombol <strong>Urungkan</strong> untuk membatalkan pilihan terakhir, serta mode <strong>Lihat Semua</strong>).`,
      nextLabel,
      onBindExtra: bindVignetteRefToggle
    });
  }

  // --- STEP 3d: TRANSISI KE PENILAIAN KELOMPOK NYATA ---
  function renderGroupIntroStep() {
    const cls = getSelectedClass();
    const peers = getPeerNames();
    const csaOn = isCsaEnabled(cls) && getCsaMembers().length >= 2;
    const mfdpmOn = isMfdpmEnabled(cls) && state.mfdpmPairs.length > 0;
    const blockOrder = ensureBlockOrder(cls);
    const scaleText = getGroupScaleText();

    const activeBlocks = blockOrder.split("").filter((b) => {
      if (b === "A") return true;
      if (b === "B") return csaOn;
      if (b === "C") return mfdpmOn;
      return false;
    });

    const seqTimelineHtml = activeBlocks
      .map(
        (blk, i) => `
          <li class="arc-timeline-item ${i === 0 ? "is-primary" : ""}">
            <span class="arc-timeline-marker" aria-hidden="true">${i + 1}</span>
            <span class="arc-timeline-line" aria-hidden="true"></span>
            <span class="arc-timeline-chip">${getBlockLabel(blk)}</span>
          </li>
        `
      )
      .join("");

    appRoot.innerHTML = `
      <section class="card hero-card">
        <div class="course-badge">Tahap 1 Selesai &#10003;</div>
        <h2>Lanjut ke Penilaian Kelompok</h2>
        <p class="card-lead">
          Terima kasih telah menyelesaikan Tahap 1. Sekarang Anda masuk ke <strong>Tahap 2</strong> untuk menilai kontribusi nyata anggota kelompok Anda&mdash;<strong>${peers.map(escapeHtml).join(", ")}</strong>, sekaligus <strong>diri sendiri</strong> (<span class="nowrap-name">${escapeHtml(state.raterName)} <span class="self-badge">Anda</span></span>)&mdash;secara jujur berdasarkan pengalaman kerja sama selama satu semester.
        </p>

        <div class="transition-order-block">
          <strong>Urutan Format Penilaian:</strong>
          <ol class="arc-timeline arc-timeline-compact arc-timeline-horizontal" style="margin-top:0.65rem;">${seqTimelineHtml}</ol>
        </div>

        <div class="actions-bar">
          <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Kembali</button>
          <button type="button" id="btn-next" class="btn btn-primary">${getNextStepLabel(steps[currentStepIndex + 1])}</button>
        </div>
      </section>
    `;

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      goToStep(currentStepIndex + 1);
    });
  }

  // --- STEP 4: PEER ASSESSMENT ---
  function renderPeerStep(step) {
    const cls = getSelectedClass();
    const askTesis = shouldAskThesisScale(cls);
    const itemRange = getItemRangeText(cls);
    const projectLabel = getProjectLabel(cls);
    const includeAc1 = step.indexInPhase === getAc1PeerIndex(step.totalInPhase);
    const peerName = step.peerName;
    const scaleRaw = getGroupScaleText();
    const diag = getDiagnostic(peerName);
    const scaleText = scaleRaw ? ` (${scaleRaw})` : "";

    const tesisQuestionHtml = askTesis
      ? `
        <div class="form-group">
          <label>
            1. Apakah alat ukur yang diadaptasi kelompok${scaleRaw ? ` (<em>${escapeHtml(scaleRaw)}</em>)` : ""} merupakan alat ukur untuk tesis <strong>${escapeHtml(peerName)}</strong>?
          </label>
          <div class="yn-group">
            <label class="yn-option ${diag.alat_ukur_tesis === "Ya" ? "selected" : ""}">
              <input type="radio" name="diag_tesis" value="Ya" ${diag.alat_ukur_tesis === "Ya" ? "checked" : ""} />
              Ya
            </label>
            <label class="yn-option ${diag.alat_ukur_tesis === "Tidak" ? "selected" : ""}">
              <input type="radio" name="diag_tesis" value="Tidak" ${diag.alat_ukur_tesis === "Tidak" ? "checked" : ""} />
              Tidak
            </label>
          </div>
          <div class="item-error-msg hidden" id="err-diag-tesis">
            Mohon pilih Ya atau Tidak.
          </div>
        </div>
      `
      : "";

    const catatanLabel = askTesis
      ? `2. Catatan atau gambaran umum mengenai ${escapeHtml(peerName)}`
      : `Catatan atau gambaran umum mengenai ${escapeHtml(peerName)}`;

    const html = `
      <div class="target-banner" style="--member-color: ${escapeHtml(getMemberColor(peerName))}; border-left-color: ${escapeHtml(getMemberColor(peerName))};">
        <div class="target-banner-inner">
          <div class="target-avatar target-avatar-member" aria-hidden="true">${escapeHtml(getInitials(peerName))}</div>
          <div>
            <div class="target-kicker">Kelompok &middot; Rubrik &amp; Bintang (${step.indexInPhase}/${step.totalInPhase + 1})</div>
            <h2>${escapeHtml(peerName)}</h2>
            <p class="target-sub">${escapeHtml(state.groupId)}${escapeHtml(scaleText)}</p>
          </div>
        </div>
      </div>

      <p class="instruction-strip">
        Nilailah kontribusi nyata <strong>${escapeHtml(peerName)}</strong> pada setiap proses dengan skala perilaku <strong><code>0</code>&ndash;<code>3</code></strong>, tuliskan catatan singkat bila ada (klik <strong>(-)</strong> jika tidak ada), lalu berikan penilaian umum (<code>0&ndash;5</code> bintang). Deskripsi tiap opsi adalah contoh perilaku.
      </p>

      ${renderRubricItemsHtml(peerName, { withNotes: true, includeAc1: includeAc1 })}

      ${renderOverallScoreHtml(
        peerName,
        `Secara keseluruhan selama proyek berlangsung, berikanlah penilaian bintang (0–5) untuk <strong>${escapeHtml(peerName)}</strong> pada keempat aspek berikut:`,
        peerName
      )}

      <section class="diagnostic-card" id="card-diag-tesis">
        <h3>${askTesis ? "Pertanyaan Tambahan" : "Catatan Tambahan"} untuk ${escapeHtml(peerName)}</h3>

        ${tesisQuestionHtml}

        <div class="form-group" style="margin-bottom: 0;">
          <label for="input-catatan-umum">
            ${catatanLabel} <span style="font-weight:400; color: var(--text-muted);">(opsional)</span>
          </label>
          <textarea
            id="input-catatan-umum"
            placeholder="Anda bisa menuliskan contoh konkret kontribusi atau kendala kerja sama dengan rekan ini (jika ada), bagaimana perilaku-perilaku tertentu atau perubahan sikap rekan Anda selama mengerjakan ${escapeHtml(projectLabel)}, dan lain-lain..."
          >${escapeHtml(diag.catatan_umum)}</textarea>
        </div>
      </section>

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">Lanjut &rarr;</button>
      </div>
    `;

    appRoot.innerHTML = html;
    bindRubricAndOverallInteractions(peerName, { withNotes: true, includeAc1: includeAc1, includeTesis: askTesis });

    if (askTesis) {
      appRoot.querySelectorAll('input[name="diag_tesis"]').forEach((radio) => {
        radio.addEventListener("change", (e) => {
          setDiagnostic(peerName, "alat_ukur_tesis", e.target.value);
          const card = document.getElementById("card-diag-tesis");
          card.classList.remove("item-invalid");
          document.getElementById("err-diag-tesis").classList.add("hidden");
          appRoot.querySelectorAll(".yn-option").forEach((lbl) => {
            lbl.classList.toggle("selected", lbl.contains(e.target));
          });
          updatePageProgressPill(peerName, { withNotes: true, includeAc1: includeAc1, includeTesis: askTesis });
        });
      });
    }

    const taUmum = document.getElementById("input-catatan-umum");
    taUmum.addEventListener("input", (e) => {
      setDiagnostic(peerName, "catatan_umum", e.target.value);
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      let firstMissingEl = validateRubricAndOverallStep(peerName, { withNotes: true, includeAc1: includeAc1 });
      if (askTesis) {
        const currentDiag = getDiagnostic(peerName);
        const tesisOk =
          currentDiag.alat_ukur_tesis === "Ya" || currentDiag.alat_ukur_tesis === "Tidak";
        const diagCard = document.getElementById("card-diag-tesis");
        const diagErr = document.getElementById("err-diag-tesis");
        diagCard.classList.toggle("item-invalid", !tesisOk);
        diagErr.classList.toggle("hidden", tesisOk);
        if (!tesisOk && !firstMissingEl) firstMissingEl = diagCard;
      }

      const alertEl = document.getElementById("step-alert");
      if (firstMissingEl) {
        alertEl.textContent = askTesis
          ? `Mohon lengkapi semua bagian wajib (${itemRange} beserta catatan/(-), penilaian umum 0–5 bintang, dan pertanyaan alat ukur tesis) sebelum melanjutkan.`
          : `Mohon lengkapi semua bagian wajib (${itemRange} beserta catatan/(-) dan penilaian umum 0–5 bintang) sebelum melanjutkan.`;
        alertEl.classList.remove("hidden");
        firstMissingEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      goToStep(currentStepIndex + 1);
    });
  }

  // --- STEP 5: SELF ASSESSMENT (Neutral, without reflection/diagnostic disclaimer) ---
  function renderSelfStep(step) {
    const cls = getSelectedClass();
    const itemRange = getItemRangeText(cls);
    const projectLabel = getProjectLabel(cls);
    const scaleRaw = getGroupScaleText();
    const scaleText = scaleRaw ? ` (${scaleRaw})` : "";
    const nextLabel = getNextStepLabel(steps[currentStepIndex + 1]);

    const html = `
      <div class="target-banner" style="--member-color: var(--accent-color); border-left-color: var(--accent-color);">
        <div class="target-banner-inner">
          <div class="target-avatar target-avatar-self" aria-hidden="true">${escapeHtml(getInitials(state.raterName))}</div>
          <div>
            <div class="target-kicker">Kelompok &middot; Diri Sendiri</div>
            <h2>${escapeHtml(state.raterName)}</h2>
            <p class="target-sub">${escapeHtml(state.groupId)}${escapeHtml(scaleText)}</p>
          </div>
        </div>
      </div>

      <p class="instruction-strip">
        Sekarang giliran Anda menilai kontribusi diri sendiri pada setiap proses ${escapeHtml(projectLabel)} dengan skala perilaku <strong><code>0</code>&ndash;<code>3</code></strong>, lalu berikan penilaian umum (<code>0&ndash;5</code> bintang). Deskripsi tiap opsi adalah contoh perilaku.
      </p>

      ${renderRubricItemsHtml(step.targetId, { withNotes: false })}

      ${renderOverallScoreHtml(
        step.targetId,
        "Secara keseluruhan selama proyek berlangsung, berikanlah penilaian bintang (0–5) untuk <strong>Anda sendiri</strong> pada keempat aspek berikut:",
        "Anda"
      )}

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">${nextLabel}</button>
      </div>
    `;

    appRoot.innerHTML = html;
    bindRubricAndOverallInteractions(step.targetId, {});

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      const missingEl = validateRubricAndOverallStep(step.targetId);
      const alertEl = document.getElementById("step-alert");
      if (missingEl) {
        alertEl.textContent =
          `Mohon lengkapi semua butir (${itemRange}) dan penilaian secara umum (0–5 bintang) sebelum melanjutkan.`;
        alertEl.classList.remove("hidden");
        missingEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      goToStep(currentStepIndex + 1);
    });
  }

  // --- STEP 6: MF-DPM PAIRWISE 3-POINT ALLOCATION ---
  function renderMfdpmStep(step) {
    const cls = getSelectedClass();
    const pair = step.pair;
    const dims = getMfdpmDimensions(cls);
    const includeAc2 = step.indexInPhase === getAc2PairIndex(step.totalInPhase);
    const ac2InsertAfterIdx = dims.length > 3
      ? Math.max(0, Math.floor(dims.length / 2) - 1)
      : Math.min(1, Math.max(0, dims.length - 1));
    const allMembers = [state.raterName, ...getPeerNames()];
    const shortLeft = formatShortLabel(pair.left, allMembers);
    const shortRight = formatShortLabel(pair.right, allMembers);
    const leftBadge = pair.left === state.raterName ? '<span class="self-badge">Anda</span>' : "";
    const rightBadge = pair.right === state.raterName ? '<span class="self-badge">Anda</span>' : "";
    const isLastMfdpm = step.indexInPhase === step.totalInPhase;
    const nextLabel = isLastMfdpm
      ? getNextStepLabel(steps[currentStepIndex + 1])
      : "Pasangan Berikutnya &rarr;";

    const cards = [];
    dims.forEach((dim, idx) => {
      cards.push({
        id: dim.id,
        code: dim.id,
        title: dim.title,
        plainTitle: dim.plainTitle || dim.id,
        isAc2: false,
        getVal: () => getMfdpmChoice(pair.id, dim.id),
        setVal: (v) => setMfdpmChoice(pair.id, dim.id, v)
      });
      if (includeAc2 && idx === ac2InsertAfterIdx) {
        const ac2Code = dims[0] && String(dims[0].id).startsWith("K") ? "K0" : "B0";
        cards.push({
          id: "ac2",
          code: ac2Code,
          title: "Cek perhatian Anda — Pilih 1 – 2",
          plainTitle: "Cek perhatian Anda — Pilih 1 – 2",
          isAc2: true,
          getVal: () => getAcChoice("ac2"),
          setVal: (v) => setAcChoice("ac2", v)
        });
      }
    });

    renderMfdpmDeckView({
      deckKey: `kel_${pair.id}`,
      cards,
      shortLeft,
      shortRight,
      leftColor: getMemberColor(pair.left),
      rightColor: getMemberColor(pair.right),
      vsCardHtml: `
        <div class="mfdpm-sticky-vs">
          <span class="vignette-badge">Kelompok &middot; Perbandingan Berpasangan (${step.indexInPhase}/${step.totalInPhase})</span>
          <div class="mfdpm-vs-row">
            <div class="mfdpm-side mfdpm-side-left">
              <span class="mfdpm-avatar mfdpm-avatar-left" aria-hidden="true">${escapeHtml(getInitials(pair.left))}</span>
              <div class="mfdpm-side-text">
                <span class="mfdpm-side-label">Sisi Kiri</span>
                <span class="mfdpm-side-name">${escapeHtml(pair.left)}${leftBadge}</span>
              </div>
            </div>
            <span class="mfdpm-vs-sep">VS</span>
            <div class="mfdpm-side mfdpm-side-right">
              <div class="mfdpm-side-text">
                <span class="mfdpm-side-label">Sisi Kanan</span>
                <span class="mfdpm-side-name">${escapeHtml(pair.right)}${rightBadge}</span>
              </div>
              <span class="mfdpm-avatar mfdpm-avatar-right" aria-hidden="true">${escapeHtml(getInitials(pair.right))}</span>
            </div>
          </div>
          <!--MFDPM_SCORE_BAR-->
        </div>
      `,
      refHtml: "",
      infoHtml: `Pada format ini, Anda membandingkan kontribusi <strong>${escapeHtml(pair.left)}</strong> dan <strong>${escapeHtml(pair.right)}</strong> secara langsung di tiap ${dims.every((d) => /^B\d+/i.test(d.id)) ? "proses" : "klaster"}. Perhatikan posisi individu pada halaman ini. Bagikan <strong>3 poin</strong> tanpa nilai seri: pilih <strong>3&ndash;0 / 0&ndash;3</strong> jika salah satu jauh lebih besar kontribusinya, atau <strong>2&ndash;1 / 1&ndash;2</strong> jika keduanya sama-sama berperan namun ada yang sedikit lebih unggul. Tarik kartu ke sudut yang sesuai atau klik tombol skor di bawah (tersedia tombol <strong>Urungkan</strong> untuk membatalkan pilihan terakhir, serta mode <strong>Lihat Semua</strong>).`,
      nextLabel,
      onBindExtra: null
    });
  }

  // --- STEP 7: CONSTANT-SUM ALLOCATION (CSA 10 * Mg PER ITEM) ---
  function renderCsaStep() {
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const members = getCsaMembers();
    const totalPts = getCsaTotalPoints(cls);
    const perMember = (cls && cls.csa && Number(cls.csa.pointsPerMember)) || 10;

    renderCsaBoard({
      stages: items,
      targets: members.map((m) => ({
        id: m,
        label: m,
        isSelf: m === state.raterName,
        color: getMemberColor(m)
      })),
      totalPts,
      perMember,
      getVal: getCsaValue,
      setVal: setCsaValue,
      evaluateStage: (id) => evaluateCsaItem(id, cls),
      isListMode: csaListMode,
      setListMode: (v) => { csaListMode = v; },
      activeIdx: csaStageIdx,
      setActiveIdx: (v) => { csaStageIdx = v; },
      bannerHtml: `
        <div class="target-banner">
          <div class="target-kicker">Kelompok &middot; Distribusi Poin</div>
          <h2>Distribusi ${totalPts} Poin per Proses (${members.length} Anggota)</h2>
          <p class="target-sub">${escapeHtml(state.groupId)} &bull; Acuan rata-rata: ${perMember} poin/anggota</p>
        </div>
      `,
      refHtml: "",
      infoHtml: `Format ini melihat porsi kontribusi relatif seluruh anggota kelompok Anda pada setiap proses. Bagikan <strong>${totalPts} poin</strong>&mdash;berikan lebih besar pada yang lebih banyak berperan di proses tersebut (angka <strong>0</strong> diperbolehkan, tidak boleh sama rata). Geser <em>slider</em>, ketik angka, atau tekan <strong>&minus; / +</strong> (tersedia mode <strong>Fokus</strong> per proses atau <strong>Semua Proses</strong>).`,
      errorAlertText: `Mohon pastikan setiap proses proyek berjumlah ${totalPts} poin dan tidak dibagi sama rata sebelum melanjutkan.`,
      unitLabel: "Proses",
      onBindExtra: null
    });
  }

  // --- STEP 8: REVIEW & SUBMIT ---
  function renderReviewStep() {
    const cls = getSelectedClass();
    const liveAuth = isLiveAuthMode(cls);
    const rows = [];
    let allComplete = true;

    steps.forEach((s, idx) => {
      if (s.type === "vignette") {
        const ok = isTargetScoresComplete(s.targetId, cls);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          group: "fiktif",
          jenis: "Fiktif · Rubrik & Bintang",
          nama: s.vignette.name,
          ok
        });
      } else if (s.type === "vignette_csa") {
        const ok = isVigCsaAllComplete(cls);
        if (!ok) allComplete = false;
        const vigCsaStages = getVigCsaStages(cls);
        const vigRange = vigCsaStages.length > 0 ? `${vigCsaStages[0].id}–${vigCsaStages[vigCsaStages.length - 1].id}` : "K1–K3";
        rows.push({
          idx,
          group: "fiktif",
          jenis: "Fiktif · Distribusi Poin",
          nama: `Distribusi ${getVigCsaTotalPoints(cls)} Poin (${vigRange})`,
          ok
        });
      } else if (s.type === "vignette_mfdpm") {
        const ok = isVigMfdpmPairComplete(s.pairId, cls);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          group: "fiktif",
          jenis: "Fiktif · Perbandingan",
          nama: `${s.pair.leftName} vs. ${s.pair.rightName}`,
          ok
        });
      } else if (s.type === "peer") {
        const ok = isPeerComplete(s.targetId, cls, s.indexInPhase, s.totalInPhase);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          group: "kelompok",
          jenis: "Kelompok · Rubrik & Bintang",
          nama: s.peerName,
          ok
        });
      } else if (s.type === "self") {
        const ok = isTargetScoresComplete(s.targetId, cls);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          group: "kelompok",
          jenis: "Kelompok · Diri Sendiri",
          nama: state.raterName,
          ok
        });
      } else if (s.type === "mfdpm") {
        const ok = isMfdpmPairComplete(s.pairId, cls, s.indexInPhase, s.totalInPhase);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          group: "kelompok",
          jenis: "Kelompok · Perbandingan",
          nama: `${s.pair.left} vs. ${s.pair.right}`,
          ok
        });
      } else if (s.type === "csa") {
        const ok = isCsaAllComplete(cls);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          group: "kelompok",
          jenis: "Kelompok · Distribusi Poin",
          nama: `Distribusi ${getCsaTotalPoints(cls)} Poin (${getItemRangeText(cls)})`,
          ok
        });
      }
    });

    const renderReviewRows = (list) =>
      list
        .map(
          (r) => `
            <tr>
              <td><strong>${escapeHtml(r.nama)}</strong>${r.jenis === "Kelompok · Diri Sendiri" ? ' <span class="self-badge">Anda</span>' : ""}</td>
              <td>${escapeHtml(r.jenis)}</td>
              <td>
                <span class="status-badge ${r.ok ? "status-ok" : "status-missing"}">
                  ${r.ok ? "Lengkap" : "Belum lengkap"}
                </span>
              </td>
              <td style="text-align:right;">
                <button type="button" class="btn btn-secondary btn-small" data-jump="${r.idx}">
                  Ubah
                </button>
              </td>
            </tr>
          `
        )
        .join("");

    const fiktifRows = rows.filter((r) => r.group === "fiktif");
    const kelompokRows = rows.filter((r) => r.group === "kelompok");
    const tableRowsHtml = [
      fiktifRows.length > 0
        ? `<tr class="review-group-row"><td colspan="4">Tahap 1 &middot; Kasus Fiktif</td></tr>${renderReviewRows(fiktifRows)}`
        : "",
      kelompokRows.length > 0
        ? `<tr class="review-group-row"><td colspan="4">Tahap 2 &middot; Kelompok Anda</td></tr>${renderReviewRows(kelompokRows)}`
        : ""
    ].join("");

    const previewBanner = !liveAuth
      ? `
        <div class="alert alert-warning">
          <strong>Mode Pratinjau Lokal:</strong> <code>googleClientId</code> atau <code>appsScriptUrl</code> belum diisi di <code>config.js</code>.
          Anda tetap dapat menekan tombol Kirim untuk menguji struktur data dan mengunduh salinan JSON lokal.
        </div>
      `
      : "";

    const reauthBanner =
      liveAuth && (!googleIdToken || needsReauth)
        ? `
          <div class="reauth-inline">
            <p>
              <strong>Verifikasi Ulang Akun Google:</strong> Sesi login Google Anda telah berakhir atau perlu diperbarui sebelum mengirim. Klik tombol di bawah untuk masuk kembali dengan akun <strong>${escapeHtml(state.userEmail || "@mail.unpad.ac.id")}</strong> (seluruh jawaban Anda tetap aman tersimpan).
            </p>
            <div id="submit-reauth-btn" class="google-signin-btn-wrap"></div>
          </div>
        `
        : "";

    const hasValidSession = !liveAuth || Boolean(googleIdToken);
    const canSubmit = allComplete && state.commitmentChecked && hasValidSession && !isSubmitting;

    const html = `
      <section class="card">
        <h2>Tinjau &amp; Kirim Penilaian</h2>
        <p class="card-lead">
          Periksa kembali kelengkapan penilaian Anda sebelum dikirimkan. Setelah terkirim, penilaian tidak dapat dikirim ulang secara mandiri.
        </p>

        <dl class="identity-meta-list" style="margin-bottom: 1.15rem;">
          <div class="identity-meta-row"><dt>Kelas</dt><dd>${escapeHtml(cls ? cls.label : "-")}</dd></div>
          <div class="identity-meta-row"><dt>Kelompok</dt><dd>${escapeHtml(state.groupId)}</dd></div>
          <div class="identity-meta-row"><dt>Penilai</dt><dd>${escapeHtml(state.raterName)}</dd></div>
          ${state.userEmail ? `<div class="identity-meta-row"><dt>Email</dt><dd>${escapeHtml(state.userEmail)}</dd></div>` : ""}
          ${state.startedAt ? `<div class="identity-meta-row"><dt>Waktu Mulai</dt><dd>${escapeHtml(formatLocalDateTime(state.startedAt))}</dd></div>` : ""}
        </dl>

        ${previewBanner}

        <table class="review-table">
          <thead>
            <tr>
              <th>Target Penilaian</th>
              <th>Kategori</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>

        <label class="commitment-box" for="chk-commitment">
          <input
            type="checkbox"
            id="chk-commitment"
            ${state.commitmentChecked ? "checked" : ""}
            ${isSubmitting ? "disabled" : ""}
          />
          <span>
            Saya menyatakan bahwa seluruh penilaian yang saya isikan dilakukan dengan <strong>sungguh-sungguh, jujur, dan asertif</strong> sesuai pengamatan saya selama ${escapeHtml(getProjectLabel(cls))} berlangsung.
          </span>
        </label>

        <div class="form-group" style="margin-top: 1rem;">
          <label for="input-course-feedback">
            Komentar atau masukan <span style="font-weight:400; color: var(--text-muted);">(opsional)</span>
          </label>
          <textarea
            id="input-course-feedback"
            placeholder="Anda dapat menuliskan masukan terkait formulir peer assessment ini, kendala pengisian, atau saran untuk proses perkuliahan dan proyek kelompok ke depannya (jika ada)..."
            ${isSubmitting ? "disabled" : ""}
          >${escapeHtml(state.courseFeedback || "")}</textarea>
        </div>

        ${reauthBanner}

        <div id="submit-error" class="alert alert-danger hidden"></div>

        <div class="actions-bar">
          <button type="button" id="btn-prev" class="btn btn-secondary" ${isSubmitting ? "disabled" : ""}>
            &larr; Kembali
          </button>
          <button
            type="button"
            id="btn-submit"
            class="btn btn-primary"
            ${canSubmit ? "" : "disabled"}
          >
            ${
              isSubmitting
                ? '<span class="spinner"></span> Mengirim Penilaian...'
                : liveAuth
                ? "Kirim Penilaian"
                : "Simulasikan Kirim (Pratinjau)"
            }
          </button>
        </div>
      </section>
    `;

    appRoot.innerHTML = html;

    if (liveAuth && (!googleIdToken || needsReauth)) {
      mountGoogleSignInButton("submit-reauth-btn", (credential) => {
        const decoded = decodeJwtPayload(credential);
        saveSessionToken(credential);
        if (decoded && decoded.email && !state.userEmail) {
          state.userEmail = String(decoded.email).trim();
        }
        needsReauth = false;
        render();
      });
    }

    appRoot.querySelectorAll("[data-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (isSubmitting) return;
        currentStepIndex = Number(btn.dataset.jump);
        saveDraft();
        render();
        scrollToTop();
      });
    });

    const chkCommit = document.getElementById("chk-commitment");
    const btnSubmit = document.getElementById("btn-submit");
    chkCommit.addEventListener("change", (e) => {
      state.commitmentChecked = e.target.checked;
      saveDraft();
      btnSubmit.disabled = !(
        allComplete &&
        state.commitmentChecked &&
        hasValidSession &&
        !isSubmitting
      );
    });

    const taFeedback = document.getElementById("input-course-feedback");
    if (taFeedback) {
      taFeedback.addEventListener("input", (e) => {
        state.courseFeedback = e.target.value;
        saveDraft();
      });
    }

    document.getElementById("btn-prev").addEventListener("click", () => {
      if (isSubmitting) return;
      goToStep(currentStepIndex - 1);
    });

    btnSubmit.addEventListener("click", handleSubmit);
  }

  // --- BUILD PAYLOAD FOR APPS SCRIPT ---
  function buildSubmissionPayload() {
    flushPhaseTimer();
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const vignettes = getClassVignettes(cls);
    const askTesis = shouldAskThesisScale(cls);
    const submittedAt = new Date().toISOString();
    const startedAt = state.startedAt || submittedAt;
    const durasiDetik = Math.max(
      0,
      Math.round((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000)
    );
    const pd = state.phaseDurationsMs || createEmptyPhaseDurations();
    const durasiFase = {
      vig_bars: Math.round((Number(pd.vig_bars) || 0) / 1000),
      vig_csa: Math.round((Number(pd.vig_csa) || 0) / 1000),
      vig_mfdpm: Math.round((Number(pd.vig_mfdpm) || 0) / 1000),
      kel_bars: Math.round((Number(pd.kel_bars) || 0) / 1000),
      kel_csa: Math.round((Number(pd.kel_csa) || 0) / 1000),
      kel_mfdpm: Math.round((Number(pd.kel_mfdpm) || 0) / 1000)
    };
    const rows = [];

    const buildScoreFields = (targetId) => {
      const r = state.ratings[targetId] || {};
      const obj = {};
      items.forEach((item) => {
        obj[item.id] = r[item.id];
      });
      return obj;
    };

    // 1. Vignettes (V1, V2, V3)
    vignettes.forEach((v) => {
      rows.push(
        Object.assign(
          {
            penilai: state.raterName,
            yang_dinilai: v.id,
            kelompok: "Vignette",
            jenis_target: "Vignette"
          },
          buildScoreFields(v.id),
          {
            umum_kontribusi: getAspectScore(v.id, "kontribusi"),
            umum_kualitas: getAspectScore(v.id, "kualitas"),
            umum_ketepatan_waktu: getAspectScore(v.id, "ketepatan_waktu"),
            umum_kolaborasi: getAspectScore(v.id, "kolaborasi")
          }
        )
      );
    });

    // 2. Peers
    const peers = getPeerNames();
    const diagnostics = [];
    peers.forEach((peerName) => {
      rows.push(
        Object.assign(
          {
            penilai: state.raterName,
            yang_dinilai: peerName,
            kelompok: state.groupId,
            jenis_target: "Peer"
          },
          buildScoreFields(peerName),
          {
            umum_kontribusi: getAspectScore(peerName, "kontribusi"),
            umum_kualitas: getAspectScore(peerName, "kualitas"),
            umum_ketepatan_waktu: getAspectScore(peerName, "ketepatan_waktu"),
            umum_kolaborasi: getAspectScore(peerName, "kolaborasi")
          }
        )
      );

      const d = getDiagnostic(peerName);
      const n = state.itemNotes[peerName] || {};
      const diagObj = {
        kelompok: state.groupId,
        penilai: state.raterName,
        yang_dinilai: peerName,
        catatan_umum: (d.catatan_umum || "").trim()
      };
      if (askTesis) {
        diagObj.alat_ukur_tesis = d.alat_ukur_tesis || "";
      }
      items.forEach((item) => {
        diagObj[`catatan_${item.id}`] = (n[item.id] || "").trim();
      });
      diagnostics.push(diagObj);
    });

    // 3. Self
    rows.push(
      Object.assign(
        {
          penilai: state.raterName,
          yang_dinilai: state.raterName,
          kelompok: state.groupId,
          jenis_target: "Self"
        },
        buildScoreFields(state.raterName),
        {
          umum_kontribusi: getAspectScore(state.raterName, "kontribusi"),
          umum_kualitas: getAspectScore(state.raterName, "kualitas"),
          umum_ketepatan_waktu: getAspectScore(state.raterName, "ketepatan_waktu"),
          umum_kolaborasi: getAspectScore(state.raterName, "kolaborasi")
        }
      )
    );

    // 4. MF-DPM Pairwise 3-point allocations (Vignette + Kelompok Nyata)
    const mfdpmRows = [];
    if (isMfdpmEnabled(cls) && Array.isArray(state.vignetteMfdpmPairs)) {
      const vigDims = getVigMfdpmDimensions(cls);
      state.vignetteMfdpmPairs.forEach((pair) => {
        vigDims.forEach((dim) => {
          const catY = getVigMfdpmChoice(pair.id, dim.id);
          if (catY === null) return;
          const decoded = decodeMfdpmCategory(catY);
          mfdpmRows.push({
            kelompok: "Vignette",
            penilai: state.raterName,
            dimensi: dim.id,
            target_kiri: pair.leftId,
            target_kanan: pair.rightId,
            posisi_self: "Bukan",
            poin_kiri: decoded.poin_kiri,
            poin_kanan: decoded.poin_kanan,
            kategori_y: decoded.kategori_y,
            proses1_x: decoded.proses1_x,
            proses2_z: decoded.proses2_z
          });
        });
      });
    }
    if (isMfdpmEnabled(cls) && Array.isArray(state.mfdpmPairs)) {
      const dims = getMfdpmDimensions(cls);
      state.mfdpmPairs.forEach((pair) => {
        dims.forEach((dim) => {
          const catY = getMfdpmChoice(pair.id, dim.id);
          if (catY === null) return;
          const decoded = decodeMfdpmCategory(catY);
          mfdpmRows.push({
            kelompok: state.groupId,
            penilai: state.raterName,
            dimensi: dim.id,
            target_kiri: pair.left,
            target_kanan: pair.right,
            posisi_self: pair.selfPos,
            poin_kiri: decoded.poin_kiri,
            poin_kanan: decoded.poin_kanan,
            kategori_y: decoded.kategori_y,
            proses1_x: decoded.proses1_x,
            proses2_z: decoded.proses2_z
          });
        });
      });
    }

    // 5. CSA (Vignette 30 poin per klaster + Kelompok Nyata 10*Mg per tahap)
    const csaRows = [];
    if (isCsaEnabled(cls)) {
      const perMember = (cls && cls.csa && Number(cls.csa.pointsPerMember)) || 10;
      const vigCsaStages = getVigCsaStages(cls);
      const vigTotalPts = getVigCsaTotalPoints(cls);
      vigCsaStages.forEach((cl) => {
        vignettes.forEach((v) => {
          const val = getVigCsaValue(cl.id, v.id);
          if (val === null) return;
          csaRows.push({
            kelompok: "Vignette",
            penilai: state.raterName,
            butir: cl.id,
            yang_dinilai: v.id,
            is_self: "Tidak",
            poin: val,
            total_poin_kel: vigTotalPts,
            rasio_iwf: Number((val / perMember).toFixed(3))
          });
        });
      });

      const members = getCsaMembers();
      const totalPts = getCsaTotalPoints(cls);
      items.forEach((item) => {
        members.forEach((m) => {
          const v = getCsaValue(item.id, m);
          if (v === null) return;
          csaRows.push({
            kelompok: state.groupId,
            penilai: state.raterName,
            butir: item.id,
            yang_dinilai: m,
            is_self: m === state.raterName ? "Ya" : "Tidak",
            poin: v,
            total_poin_kel: totalPts,
            rasio_iwf: Number((v / perMember).toFixed(3))
          });
        });
      });
    }

    const ac1Resp = getAcChoice("ac1");
    const ac2Resp = getAcChoice("ac2");
    const attentionChecks = {
      ac1_resp: ac1Resp,
      ac1_expected: 2,
      ac1_pass: ac1Resp === 2,
      ac2_resp: ac2Resp,
      ac2_expected: 1,
      ac2_pass: ac2Resp === 1
    };

    return {
      action: "submit",
      classId: cls ? cls.id : state.classId,
      classLabel: cls ? cls.label : "",
      accessCode: state.enteredAccessCode,
      idToken: googleIdToken,
      email: state.userEmail,
      penilai: state.raterName,
      kelompok: state.groupId,
      startedAt: startedAt,
      clientTimestamp: submittedAt,
      durasiDetik: durasiDetik,
      durasiFase: durasiFase,
      urutanBlok: ensureBlockOrder(cls),
      izinRiset: state.researchConsent === "Ya" ? "Ya" : "Tidak",
      rows: rows,
      diagnostics: diagnostics,
      mfdpm: mfdpmRows,
      csa: csaRows,
      attentionChecks: attentionChecks,
      komentarMasukan: (state.courseFeedback || "").trim()
    };
  }

  async function handleSubmit() {
    if (isSubmitting || !state.commitmentChecked) return;
    const cls = getSelectedClass();
    const liveAuth = isLiveAuthMode(cls);
    const payload = buildSubmissionPayload();

    // Local preview mode
    if (!liveAuth) {
      submittedReceipt = {
        mode: "preview",
        startedAt: formatLocalDateTime(payload.startedAt),
        timestamp: formatLocalDateTime(payload.clientTimestamp),
        durasiDetik: payload.durasiDetik,
        emailSent: false,
        email: "",
        payload: payload
      };
      clearDraft();
      render();
      scrollToTop();
      return;
    }

    if (!googleIdToken) {
      needsReauth = true;
      renderReviewStep();
      return;
    }

    isSubmitting = true;
    renderReviewStep();

    try {
      const response = await fetch(cls.appsScriptUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payload)
      });

      const rawText = await response.text();
      let result;
      try {
        result = JSON.parse(rawText);
      } catch (_) {
        throw new Error(
          "Server mengembalikan respons yang tidak dikenali. Pastikan URL Web App Google Apps Script sudah benar."
        );
      }

      if (result.status === "ok") {
        submittedReceipt = {
          mode: "live",
          startedAt: result.waktuMulai || formatLocalDateTime(payload.startedAt),
          timestamp: result.timestamp || formatLocalDateTime(payload.clientTimestamp),
          durasiDetik:
            typeof result.durasiDetik === "number" ? result.durasiDetik : payload.durasiDetik,
          submissionId: result.submissionId || "",
          emailSent: Boolean(result.emailSent),
          email: result.email || state.userEmail || "",
          payload: payload
        };
        clearDraft();
        saveSessionToken("");
        isSubmitting = false;
        render();
        scrollToTop();
        return;
      }

      if (result.status === "invalid_token") {
        saveSessionToken("");
        needsReauth = true;
        isSubmitting = false;
        renderReviewStep();
        const box = document.getElementById("submit-error");
        box.textContent =
          result.message ||
          "Sesi login Google Anda telah kedaluwarsa. Silakan masuk ulang di atas lalu kirim kembali.";
        box.classList.remove("hidden");
        return;
      }

      isSubmitting = false;
      renderReviewStep();
      const box = document.getElementById("submit-error");
      box.textContent =
        result.message || "Pengiriman gagal diproses oleh server. Silakan coba lagi.";
      box.classList.remove("hidden");
    } catch (err) {
      isSubmitting = false;
      renderReviewStep();
      const box = document.getElementById("submit-error");
      box.textContent =
        "Gagal terhubung ke server penyimpanan. Periksa koneksi internet Anda lalu coba kirim ulang. (" +
        (err && err.message ? err.message : "Network error") +
        ")";
      box.classList.remove("hidden");
    }
  }

  // --- SUCCESS SCREEN ---
  function renderSuccess() {
    const rec = submittedReceipt;
    const p = rec.payload;
    const isPreview = rec.mode === "preview";

    const emailStatusHtml = !isPreview
      ? rec.emailSent
        ? `<div class="alert alert-info">Salinan lengkap jawaban Anda telah dikirimkan ke email <strong>${escapeHtml(rec.email)}</strong>.</div>`
        : `<div class="alert alert-warning">Data penilaian Anda sudah tersimpan aman, namun pengiriman email salinan otomatis sedang terkendala.</div>`
      : "";

    appRoot.innerHTML = `
      <section class="card hero-card">
        ${
          !isPreview
            ? `
              <div class="success-hero" aria-hidden="true">
                <svg class="success-check-svg" viewBox="0 0 52 52">
                  <circle class="success-check-circle" cx="26" cy="26" r="24" />
                  <path class="success-check-tick" d="M15 27l7 7 15-15" />
                </svg>
              </div>
            `
            : ""
        }
        <div class="alert ${isPreview ? "alert-warning" : "alert-success"}">
          <strong>${
            isPreview
              ? "Simulasi Pengiriman Selesai (Mode Pratinjau Lokal)"
              : "Terima kasih! Penilaian Anda telah berhasil diterima dan tersimpan."
          }</strong>
        </div>

        <h2>Terima Kasih atas Partisipasi Anda</h2>
        <p class="card-lead">
          Masukan Anda sangat berharga dalam menjaga keadilan dan objektivitas evaluasi proyek kelompok. Seluruh jawaban Anda dijaga kerahasiaannya oleh dosen pengampu. 
        </p>

        ${emailStatusHtml}

        <div class="summary-header-row">
          <h3>Ringkasan Pengiriman</h3>
          <button type="button" id="btn-copy-receipt" class="arc-copy-btn" data-copy-state="idle">
            <span class="arc-copy-glyph" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2"/></svg>
            </span>
            <span id="copy-receipt-label">Salin Bukti</span>
          </button>
        </div>
        <dl class="identity-meta-list" style="margin-bottom: 1rem;">
          <div class="identity-meta-row"><dt>Kelas</dt><dd>${escapeHtml(p.classLabel)}</dd></div>
          <div class="identity-meta-row"><dt>Kelompok</dt><dd>${escapeHtml(p.kelompok)}</dd></div>
          <div class="identity-meta-row"><dt>Penilai</dt><dd>${escapeHtml(p.penilai)}</dd></div>
          ${rec.email ? `<div class="identity-meta-row"><dt>Email</dt><dd>${escapeHtml(rec.email)}</dd></div>` : ""}
          <div class="identity-meta-row">
            <dt>Jumlah Data Tercatat</dt>
            <dd>${p.rows.length} bagian (3 Profil Kasus + ${p.diagnostics.length} Rekan + 1 Diri Sendiri)${
              Array.isArray(p.mfdpm) && p.mfdpm.length > 0
                ? ` + ${p.mfdpm.length} perbandingan berpasangan`
                : ""
            }${
              Array.isArray(p.csa) && p.csa.length > 0
                ? ` + ${p.csa.length} entri distribusi poin`
                : ""
            }</dd>
          </div>
          <div class="identity-meta-row"><dt>Waktu Mulai</dt><dd>${escapeHtml(rec.startedAt)}</dd></div>
          <div class="identity-meta-row"><dt>Waktu Tercatat</dt><dd>${escapeHtml(rec.timestamp)}</dd></div>
          <div class="identity-meta-row"><dt>Durasi Pengisian</dt><dd>${escapeHtml(formatDuration(rec.durasiDetik))}</dd></div>
          ${rec.submissionId ? `<div class="identity-meta-row"><dt>ID Kiriman</dt><dd><code>${escapeHtml(rec.submissionId)}</code></dd></div>` : ""}
        </dl>

        <p class="card-lead" style="margin-bottom: 0.5rem;">
          ${
            isPreview
              ? "Anda dapat mengunduh salinan ringkasan lokal (JSON) atau mengulang uji coba pratinjau."
              : "Apabila Anda perlu memperbaiki penilaian yang sudah dikirim, silakan hubungi dosen pengampu. Anda dapat menutup halaman ini sekarang."
          }
        </p>

        ${
          isPreview
            ? `
              <div class="actions-bar">
                <button type="button" id="btn-download-json" class="btn btn-secondary">
                  Unduh Salinan Ringkasan (JSON)
                </button>
                <button type="button" id="btn-new-preview" class="btn btn-primary">Uji Lagi dari Awal</button>
              </div>
            `
            : ""
        }
      </section>
    `;

    const btnCopyReceipt = document.getElementById("btn-copy-receipt");
    if (btnCopyReceipt) {
      let copyTimer = null;
      btnCopyReceipt.addEventListener("click", async () => {
        const lines = [
          "Bukti Pengiriman Peer Assessment",
          `Kelas: ${p.classLabel}`,
          `Kelompok: ${p.kelompok}`,
          `Penilai: ${p.penilai}`,
          rec.email ? `Email: ${rec.email}` : null,
          `Waktu Mulai: ${rec.startedAt}`,
          `Waktu Tercatat: ${rec.timestamp}`,
          `Durasi Pengisian: ${formatDuration(rec.durasiDetik)}`,
          rec.submissionId ? `ID Kiriman: ${rec.submissionId}` : null
        ].filter(Boolean).join("\n");
        let ok = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(lines);
            ok = true;
          }
        } catch (err) {
          ok = false;
        }
        if (!ok) {
          const ta = document.createElement("textarea");
          ta.value = lines;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try {
            ok = document.execCommand("copy");
          } catch (e) {
            ok = false;
          }
          document.body.removeChild(ta);
        }
        const glyph = btnCopyReceipt.querySelector(".arc-copy-glyph");
        const lbl = document.getElementById("copy-receipt-label");
        btnCopyReceipt.dataset.copyState = ok ? "copied" : "error";
        if (lbl) lbl.textContent = ok ? "Tersalin" : "Gagal";
        if (glyph && ok) {
          glyph.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path class="arc-copy-tick" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
        }
        if (copyTimer) clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          btnCopyReceipt.dataset.copyState = "idle";
          if (lbl) lbl.textContent = "Salin Bukti";
          if (glyph) {
            glyph.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2"/></svg>';
          }
        }, 1800);
      });
    }

    const btnDownload = document.getElementById("btn-download-json");
    if (btnDownload) {
      btnDownload.addEventListener("click", () => {
        const safeName = p.penilai.replace(/[^a-zA-Z0-9_-]+/g, "_");
        const blob = new Blob([JSON.stringify(p, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `peer_assessment_${safeName}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      });
    }

    const btnNew = document.getElementById("btn-new-preview");
    if (btnNew) {
      btnNew.addEventListener("click", () => {
        submittedReceipt = null;
        state = createEmptyState();
        currentStepIndex = 0;
        render();
        scrollToTop();
      });
    }
  }

  // Global reset draft button
  btnResetDraft.addEventListener("click", () => {
    const ok = window.confirm(
      "Hapus draf yang tersimpan di browser ini dan mulai ulang dari awal?"
    );
    if (!ok) return;
    clearDraft();
    saveSessionToken("");
    submittedReceipt = null;
    verifyFeedback = null;
    needsReauth = false;
    state = createEmptyState();
    currentStepIndex = 0;
    storyCollapsed = false;
    render();
    scrollToTop();
  });

  // Initialize
  loadDraft();
  render();
})();
