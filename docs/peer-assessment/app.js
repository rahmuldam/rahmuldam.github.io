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
      { name: "jingga", color: "#c66722" }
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
  const progressStepLabel = document.getElementById("progress-step-label");
  const progressFraction = document.getElementById("progress-fraction");
  const progressFill = document.getElementById("progress-fill");
  const progressBarRole = document.getElementById("progress-bar-role");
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
      state.attentionChecks = { ac1: null, ac2: null };
    }
    state.attentionChecks[key] = val;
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

    let allFilled = true;
    let sum = 0;
    const vals = [];
    members.forEach((m) => {
      const v = getCsaValue(itemId, m);
      if (v === null) {
        allFilled = false;
      } else {
        sum += v;
        vals.push(v);
      }
    });

    const remaining = total - sum;
    const isEqualSplit =
      allFilled &&
      members.length >= 2 &&
      sum === total &&
      vals.every((v) => v === vals[0]);

    if (!allFilled) {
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
        message: `Tidak boleh sama rata (${vals[0]} untuk semua anggota). Berikan perbedaan minimal 1 poin.`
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

    let allFilled = true;
    let sum = 0;
    const vals = [];
    vignettes.forEach((v) => {
      const val = getVigCsaValue(clusterId, v.id);
      if (val === null) {
        allFilled = false;
      } else {
        sum += val;
        vals.push(val);
      }
    });

    const remaining = total - sum;
    const isEqualSplit =
      allFilled &&
      vignettes.length >= 2 &&
      sum === total &&
      vals.every((v) => v === vals[0]);

    if (!allFilled) {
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
        message: `Tidak boleh sama rata (${vals[0]} untuk semua tokoh kasus). Berikan perbedaan minimal 1 poin.`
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
    return getVignetteClusters(activeCls).every((cl) => evaluateVigCsaCluster(cl.id, activeCls).ok);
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
    return getVignetteClusters(cls).every((d) => getVigMfdpmChoice(pairId, d.id) !== null);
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
    saveDraft();
    render();
    scrollToTop();
  }

  function getBlockLabel(blockCode) {
    if (blockCode === "A") return "Rubrik Perilaku &amp; Bintang (Rekan &amp; Diri Sendiri)";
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
      { type: "intro", phase: "intro", label: "Pengantar & Panduan Pengisian" }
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
    if (shouldAskThesisScale(activeCls)) {
      const diag = getDiagnostic(peerName);
      if (diag.alat_ukur_tesis !== "Ya" && diag.alat_ukur_tesis !== "Tidak") {
        return false;
      }
    }
    if (indexInPhase && totalPeers && indexInPhase === getAc1PeerIndex(totalPeers)) {
      if (getAcChoice("ac1") === null) return false;
    }
    return true;
  }

  function updateHeaderAndProgress() {
    const cls = getSelectedClass();
    const hasVerifiedClass = Boolean(
      cls && ((state.accessVerified && state.raterName) || submittedReceipt)
    );
    document.getElementById("site-title").textContent = CFG.siteTitle;
    document.getElementById("site-subtitle").textContent = hasVerifiedClass
      ? cls.label
      : CFG.siteSubtitle;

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
    const pct = Math.round((currentStepIndex / (steps.length - 1)) * 100);
    progressStepLabel.textContent = step ? step.label : "";
    progressFraction.textContent = `Bagian ${currentStepIndex + 1} / ${steps.length} (${pct}%)`;
    progressFill.style.width = `${pct}%`;
    progressBarRole.setAttribute("aria-valuenow", String(pct));

    const csaOn = isCsaEnabled(cls) && getCsaMembers().length >= 2;
    const mfdpmOn = isMfdpmEnabled(cls) && state.mfdpmPairs.length > 0;
    const blockOrder = ensureBlockOrder(cls);
    const pillDefs = [
      { phase: "identity", label: "Identitas" },
      { phase: "intro", label: "Pengantar" },
      { phase: "vignette_all", label: "Profil Kasus" },
      { phase: "group_intro", label: "Kelompok" }
    ];
    blockOrder.split("").forEach((blk) => {
      if (blk === "A") pillDefs.push({ phase: "block_A", label: "Rubrik & Bintang" });
      else if (blk === "B" && csaOn) pillDefs.push({ phase: "block_B", label: "Distribusi Poin" });
      else if (blk === "C" && mfdpmOn) pillDefs.push({ phase: "block_C", label: "Perbandingan" });
    });
    pillDefs.push({ phase: "review", label: "Kirim" });

    const activePhaseIdx = pillDefs.findIndex((p) => p.phase === (step ? step.phase : "identity"));
    phasePills.innerHTML = pillDefs
      .map((p, idx) => {
        let clsName = "stepper-node";
        let dotContent = String(idx + 1);
        if (idx === activePhaseIdx) {
          clsName += " active";
        } else if (idx < activePhaseIdx) {
          clsName += " done";
          dotContent = "&#10003;";
        }
        return `<li data-phase="${p.phase}" class="${clsName}"><span class="step-dot">${dotContent}</span><span class="step-label">${escapeHtml(p.label)}</span></li>`;
      })
      .join("");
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

    if (shouldAnimate) {
      appRoot.classList.remove("step-enter");
      void appRoot.offsetWidth;
      appRoot.classList.add("step-enter");
    } else {
      appRoot.classList.remove("step-enter");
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
      <section class="card hero-card">
        ${cls && cls.active ? `<div class="course-badge">${escapeHtml(getCourseBadgeText(cls))}</div>` : ""}
        <h2>1. Pilih Kelas &amp; Identitas Penilai</h2>
        <p class="card-lead">
          ${
            !cls || liveAuth
              ? "Pilih mata kuliah dan kelas, masuk menggunakan akun Google institusi Anda, lalu masukkan kode akses dari dosen untuk membuka formulir penilaian."
              : "Mode Pratinjau Lokal: Pilih mata kuliah dan kelas, masukkan kode akses dari dosen, lalu pilih kelompok dan nama contoh untuk melihat pratinjau alur formulir."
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
          <div class="google-account-bar">
            <div>
              Masuk sebagai: <span class="account-email">${escapeHtml(state.userEmail || "-")}</span>
            </div>
            <button type="button" id="btn-switch-google" class="btn btn-secondary btn-small" ${isVerifyingAccess ? "disabled" : ""}>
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
          const mfdpmCount = isMfdpmEnabled(cls) ? state.mfdpmPairs.length : 0;
          const csaOn = isCsaEnabled(cls) && getCsaMembers().length >= 2;
          const csaTotalPts = getCsaTotalPoints(cls);
          const vignettes = getClassVignettes(cls);
          const vignetteNames = vignettes.map((v) => escapeHtml(v.name)).join(", ");
          const totalTargets = vignettes.length + peers.length + 1 + mfdpmCount + (csaOn ? 1 : 0);
          bodyHtml += `
            <div class="alert alert-success">
              Identitas dan kode akses terverifikasi untuk <strong>${escapeHtml(cls.fullLabel || cls.label)}</strong>.
            </div>

            <div class="context-box">
              <strong>Nama:</strong> ${escapeHtml(state.raterName)}<br />
              <strong>Email:</strong> ${escapeHtml(state.userEmail)}<br />
              <strong>Kelompok:</strong> ${escapeHtml(state.groupId)}
              ${scaleText ? `<br /><strong>${escapeHtml(getGroupDetailLabel(cls))}:</strong> ${escapeHtml(scaleText)}` : ""}
            </div>

            <div class="context-box">
              <strong>Ringkasan Target Penilaian (${totalTargets} bagian):</strong>
              <ul class="peer-preview-list">
                <li><strong>${vignettes.length} Profil Kasus Singkat</strong> (${vignetteNames})</li>
                <li><strong>${peers.length} Rekan Sekelompok:</strong> ${peers.map(escapeHtml).join(", ")}</li>
                <li><strong>Penilaian Diri Sendiri:</strong> ${escapeHtml(state.raterName)}</li>
                ${
                  csaOn
                    ? `<li><strong>Distribusi Poin Kelompok:</strong> membagikan ${csaTotalPts} poin di setiap tahap proyek</li>`
                    : ""
                }
                ${
                  mfdpmCount > 0
                    ? `<li><strong>Perbandingan Berpasangan:</strong> ${mfdpmCount} pasangan anggota (pembagian 3 poin)</li>`
                    : ""
                }
              </ul>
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
        currentStepIndex = 1;
        saveDraft();
        render();
        scrollToTop();
      });
    }
  }

  // --- STEP 2: INTRO & GUIDELINES ---
  function renderIntroStep() {
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const vignettes = getClassVignettes(cls);
    const vigClusters = getVignetteClusters(cls);
    const vignetteNames = vignettes.map((v) => escapeHtml(v.name)).join(", ");
    const itemRange = getItemRangeText(cls);
    const projectLabel = getProjectLabel(cls);
    const detailLabel = getGroupDetailLabel(cls);
    const askTesis = shouldAskThesisScale(cls);
    const scaleText = getGroupScaleText();
    const peers = getPeerNames();
    const mfdpmCount = isMfdpmEnabled(cls) ? state.mfdpmPairs.length : 0;
    const vigMfdpmCount = isMfdpmEnabled(cls) ? state.vignetteMfdpmPairs.length : 0;
    const csaOn = isCsaEnabled(cls) && getCsaMembers().length >= 2;
    const vigCsaOn = isCsaEnabled(cls) && vignettes.length >= 2;
    const csaTotalPts = getCsaTotalPoints(cls);
    const vigCsaTotalPts = getVigCsaTotalPoints(cls);
    const blockOrder = ensureBlockOrder(cls);
    const totalParts =
      vignettes.length +
      (vigCsaOn ? 1 : 0) +
      vigMfdpmCount +
      peers.length +
      1 +
      mfdpmCount +
      (csaOn ? 1 : 0);

    const itemsSummaryHtml = items
      .map(
        (item) => `
        <div class="intro-item-pill">
          <code>${escapeHtml(item.id)}</code>
          <span>${item.title}</span>
        </div>
      `
      )
      .join("");

    const groupBlockBullets = blockOrder
      .split("")
      .map((blk) => {
        if (blk === "A") {
          return `<li><strong>Rubrik Perilaku &amp; Penilaian Umum</strong> — menilai <strong>${peers.length} rekan sekelompok</strong> (${peers.map(escapeHtml).join(", ")}) dan <strong>diri sendiri</strong> (${escapeHtml(state.raterName)}) pada <code>${escapeHtml(itemRange)}</code> + 4 aspek bintang (<code>0–5</code>)${askTesis ? " + pertanyaan singkat alat ukur tesis" : ""}.</li>`;
        }
        if (blk === "B" && csaOn) {
          return `<li><strong>Distribusi Poin Kelompok (${csaTotalPts} Poin per Tahap)</strong> — membagikan total <strong>${csaTotalPts} poin</strong> kepada seluruh anggota kelompok (<strong>termasuk diri sendiri</strong>) pada setiap tahap <code>${escapeHtml(itemRange)}</code> tanpa pembagian sama rata.</li>`;
        }
        if (blk === "C" && mfdpmCount > 0) {
          return `<li><strong>Perbandingan Berpasangan (${mfdpmCount} Pasangan Anggota)</strong> — membagi 3 poin secara berpasangan (tanpa seri, <strong>termasuk diri sendiri</strong>).</li>`;
        }
        return "";
      })
      .join("");

    const html = `
      <section class="card">
        ${cls ? `<div class="course-badge">${escapeHtml(getCourseBadgeText(cls))}</div>` : ""}
        <h2>Pengantar &amp; Panduan Pengisian <em>Peer Assessment</em></h2>
        <div class="context-box">
          <strong>Penilai:</strong> ${escapeHtml(state.raterName)} (${escapeHtml(state.groupId)})
          ${state.userEmail ? `<br /><strong>Email:</strong> ${escapeHtml(state.userEmail)}` : ""}
          ${scaleText ? `<br /><strong>${escapeHtml(detailLabel)}:</strong> ${escapeHtml(scaleText)}` : ""}
        </div>

        <div class="intro-block">
          <h3 class="intro-heading">${svgIcon("info")}<span>Tujuan &amp; Peta Alur Pengisian (${totalParts} Bagian)</span></h3>
          <p>
            <em>Peer assessment</em> ini memotret kontribusi substantif setiap anggota kelompok sepanjang ${escapeHtml(projectLabel)} selama satu semester—membantu dosen memahami pembagian kerja di dalam tim secara adil dan objektif.
          </p>

          <div class="stage-map" aria-label="Peta 2 tahap pengisian">
            <div class="stage-map-card">
              <div class="stage-map-kicker">Tahap 1 · Pembiasaan &amp; Standar</div>
              <div class="stage-map-title">${vignettes.length} Profil Kasus Fiktif</div>
              <p class="stage-map-desc">Menilai ${vignetteNames} (tanpa diri sendiri) menggunakan rubrik, distribusi poin, &amp; perbandingan berpasangan.</p>
            </div>
            <div class="stage-map-arrow" aria-hidden="true">&rarr;</div>
            <div class="stage-map-card">
              <div class="stage-map-kicker">Tahap 2 · Penilaian Utama</div>
              <div class="stage-map-title">Anggota Kelompok Anda</div>
              <p class="stage-map-desc">Menilai ${peers.length} rekan sekelompok &amp; diri sendiri (${escapeHtml(state.raterName)}) dalam urutan blok yang telah disiapkan.</p>
            </div>
          </div>

          <div class="intro-two-col">
            <div class="intro-mini-card">
              <div class="intro-heading">${svgIcon("list")}<strong>Format &amp; Skala Penilaian</strong></div>
              <p>Skor rubrik <code>0–3</code> (contoh perilaku), 4 aspek bintang <code>0–5</code>, distribusi ${csaTotalPts} poin, dan perbandingan 3 poin.</p>
              <div class="format-chips">
                <span class="format-chip">${items.length} Butir (${escapeHtml(itemRange)})</span>
                <span class="format-chip">4 Aspek Bintang</span>
                ${csaOn ? `<span class="format-chip">${csaTotalPts} Poin CSA</span>` : ""}
                ${mfdpmCount > 0 ? `<span class="format-chip">3 Poin MF-DPM</span>` : ""}
              </div>
            </div>
            <div class="intro-mini-card">
              <div class="intro-heading">${svgIcon("shield")}<strong>Kerahasiaan &amp; Kejujuran</strong></div>
              <p>Seluruh skor dan catatan bersifat <strong>rahasia</strong> (hanya diakses dosen pengampu) dan tidak dibagikan ke rekan sekelompok. Mohon isi secara jujur dan asertif.</p>
            </div>
          </div>
        </div>

        <details class="intro-accordion" open>
          <summary>
            <span class="intro-heading">${svgIcon("list")}<span>Daftar ${items.length} Butir Tahap Proyek (<code>${escapeHtml(itemRange)}</code>) &amp; Penjelasan Skala</span></span>
            <svg class="accordion-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </summary>
          <div class="intro-accordion-body">
            <div class="intro-items-grid" style="margin-top: 0;">
              ${itemsSummaryHtml}
            </div>
            <p>
              Setiap butir menggunakan skala perilaku <strong><code>0</code> hingga <code>3</code></strong> (<em>Tidak berkontribusi</em>, <em>Kontribusi terbatas</em>, <em>Kontribusi sesuai porsi</em>, hingga <em>Kontribusi melampaui porsi</em>). Deskripsi pada tiap pilihan adalah <strong>contoh perilaku</strong> untuk membantu Anda menentukan kategori skor yang paling sesuai.
            </p>
            <p style="margin-bottom: 0;">
              Pada penilaian rekan sekelompok tersedia <strong>kolom catatan opsional</strong> di setiap butir, serta <strong>penilaian secara umum (<code>0–5</code> bintang untuk 4 aspek)</strong> di akhir setiap profil yang dinilai.
            </p>
          </div>
        </details>

        <details class="intro-accordion">
          <summary>
            <span class="intro-heading">${svgIcon("users")}<span>Rincian Alur &amp; Mengapa Ada ${vignettes.length} Profil Kasus Fiktif di Awal?</span></span>
            <svg class="accordion-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          </summary>
          <div class="intro-accordion-body">
            <p style="margin-top: 0;">
              Sebelum menilai kelompok Anda sendiri, seluruh mahasiswa di kelas akan menilai <strong>${vignettes.length} tokoh fiktif yang sama (${vignetteNames})</strong> dengan seluruh format penilaian—<strong>tanpa menilai diri sendiri</strong>. Bagian ini berfungsi untuk <strong>menyamakan standar penilaian antar-mahasiswa dan antar-kelompok</strong> sekaligus agar Anda terbiasa dengan cara pengisian sebelum menilai rekan sekelompok Anda di mata kuliah ini. Tidak ada jawaban "hafalan"—nilailah ketiga tokoh tersebut secara wajar berdasarkan cerita perilaku mereka.
            </p>
            <p style="margin-bottom: 0.4rem;"><strong>Tahap 1 — Profil Kasus Fiktif:</strong></p>
            <ol class="intro-list" style="margin-bottom: 0.7rem;">
              <li><strong>Rubrik &amp; Bintang Profil Kasus</strong> — menilai ${vignetteNames} pada <code>${escapeHtml(itemRange)}</code> + 4 aspek bintang.</li>
              ${
                vigCsaOn
                  ? `<li><strong>Distribusi Poin Profil Kasus (${vigCsaTotalPts} Poin/Klaster)</strong> — membagikan total ${vigCsaTotalPts} poin di antara ${vignetteNames} pada ${vigClusters.length} klaster proyek (tanpa sama rata).</li>`
                  : ""
              }
              ${
                vigMfdpmCount > 0
                  ? `<li><strong>Perbandingan Berpasangan Profil Kasus (${vigMfdpmCount} Pasangan)</strong> — membagi 3 poin tanpa seri antarpasangan tokoh kasus pada ${vigClusters.length} klaster.</li>`
                  : ""
              }
            </ol>
            <p style="margin-bottom: 0.4rem;"><strong>Tahap 2 — Penilaian Anggota Kelompok Anda (Termasuk Diri Sendiri):</strong></p>
            <ol class="intro-list" style="margin-bottom: 0;">
              ${groupBlockBullets}
              <li><strong>Meninjau &amp; Mengirimkan Penilaian</strong> setelah memastikan seluruh bagian lengkap.</li>
            </ol>
          </div>
        </details>

        <div class="consent-card" id="card-research-consent">
          <div class="intro-heading" style="margin-bottom: 0.35rem;">${svgIcon("shield")}<strong>Persetujuan Etik Riset (Opsional &amp; Sukarela)</strong></div>
          <p style="margin: 0; font-size: 0.87rem; color: var(--text);">
            Data respons Anda yang telah <strong>dianonimkan</strong> berpotensi digunakan untuk kepentingan penelitian psikometrika dan pengembangan instrumen penilaian sejawat. Pilihan Anda bersifat <strong>sukarela</strong> dan <strong>tidak memengaruhi nilai mata kuliah</strong>. Apakah Anda mengizinkan data teranonim Anda digunakan untuk penelitian tersebut?
          </p>
          <div class="consent-choice-grid" role="radiogroup" aria-label="Persetujuan Etik Riset">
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
            Mohon pilih salah satu opsi persetujuan etik di atas untuk melanjutkan (keduanya tetap dapat melanjutkan pengisian).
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

  // --- ATTENTION CHECKER 1 (BARS / PEER) ---
  function renderAc1CardHtml(badgeCode) {
    const currentVal = getAcChoice("ac1");
    const acOptions = [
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

    const optionsHtml = acOptions
      .map((opt) => {
        const isChecked = currentVal === opt.score;
        return `
          <label class="option-card ${isChecked ? "selected" : ""}">
            <input
              type="radio"
              name="rate_ac1"
              value="${opt.score}"
              data-ac="ac1"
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

    return `
      <article class="item-card" id="card-ac1">
        <div class="item-header">
          <span class="item-code">${escapeHtml(badgeCode || "B4a")}</span>
          <h3 class="item-title">Ketelitian Membaca Pernyataan</h3>
        </div>
        <div class="options-grid">
          ${optionsHtml}
        </div>
        <div class="item-error-msg hidden" id="err-ac1">
          Pilih salah satu skor (0–3) untuk butir ${escapeHtml(badgeCode || "B4a")}.
        </div>
      </article>
    `;
  }

  // --- SHARED RUBRIC ITEMS RENDERER ---
  function renderRubricItemsHtml(targetId, options) {
    const withNotes = Boolean(options && options.withNotes);
    const includeAc1 = Boolean(options && options.includeAc1);
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const ac1InsertAfterIdx = Math.max(0, Math.floor(items.length / 2) - 1);

    return items.map((item, idx) => {
      const currentVal = getRating(targetId, item.id);
      const noteVal = withNotes ? getItemNote(targetId, item.id) : "";
      const noteOpen = Boolean(noteVal.trim());

      const optionsHtml = item.options
        .map((opt) => {
          const isChecked = currentVal === opt.score;
          const radioName = `rate_${targetId}_${item.id}`;
          return `
            <label class="option-card ${isChecked ? "selected" : ""}">
              <input
                type="radio"
                name="${escapeHtml(radioName)}"
                value="${opt.score}"
                data-target="${escapeHtml(targetId)}"
                data-item="${escapeHtml(item.id)}"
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

      const noteHtml = withNotes
        ? `
          <div class="item-note-section">
            <button
              type="button"
              class="btn-note-toggle"
              data-note-toggle="${escapeHtml(item.id)}"
              aria-expanded="${noteOpen ? "true" : "false"}"
            >
              ${noteOpen ? "− Sembunyikan catatan tambahan" : "+ Tambah catatan khusus untuk butir ini (opsional)"}
            </button>
            <div class="item-note-box ${noteOpen ? "" : "hidden"}" id="note-box-${escapeHtml(item.id)}">
              <label for="note-input-${escapeHtml(item.id)}">
                Catatan tambahan ${escapeHtml(item.id)} (opsional, tanpa batas panjang)
              </label>
              <textarea
                id="note-input-${escapeHtml(item.id)}"
                data-note-target="${escapeHtml(targetId)}"
                data-note-item="${escapeHtml(item.id)}"
                placeholder="Tuliskan catatan tambahan (opsional). Misalnya jika ada hal khusus yang ingin disampaikan, atau jika ada hal yang tidak tertangkap oleh rubrik pada butir ini terkait rekan Anda selama mengerjakan proyek kelompok."
              >${escapeHtml(noteVal)}</textarea>
            </div>
          </div>
        `
        : "";

      const cardHtml = `
        <article class="item-card" id="card-${escapeHtml(item.id)}" data-item-card="${escapeHtml(item.id)}">
          <div class="item-header">
            <span class="item-code">${escapeHtml(item.id)}</span>
            <h3 class="item-title">${item.title}</h3>
          </div>
          <div class="options-grid">
            ${optionsHtml}
          </div>
          <div class="item-error-msg hidden" id="err-${escapeHtml(item.id)}">
            Pilih salah satu skor (0–3) untuk butir ${escapeHtml(item.id)}.
          </div>
          ${noteHtml}
        </article>
      `;

      if (includeAc1 && idx === ac1InsertAfterIdx) {
        return cardHtml + renderAc1CardHtml(`${item.id}a`);
      }
      return cardHtml;
    }).join("");
  }

  // --- SHARED GENERAL 4-ASPECT STAR RATING (0-5) ---
  function renderOverallScoreHtml(targetId, promptText) {
    const aspects = CFG.GENERAL_ASPECTS || [];
    const starLabels = CFG.STAR_LABELS || {};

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

        return `
          <div class="star-aspect-item" id="aspect-card-${escapeHtml(asp.id)}">
            <div class="star-aspect-title">${escapeHtml(asp.label)}</div>
            <p class="star-aspect-desc">${escapeHtml(asp.desc)}</p>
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
        <h3>Penilaian Secara Umum (0–5 Bintang)</h3>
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
    const includeAc1 = Boolean(options && options.includeAc1);
    const includeTesis = Boolean(options && options.includeTesis);

    let done = 0;
    let total = items.length + aspects.length;
    items.forEach((item) => {
      if (getRating(targetId, item.id) !== null) done += 1;
    });
    aspects.forEach((asp) => {
      if (getAspectScore(targetId, asp.id) !== null) done += 1;
    });
    if (includeAc1) {
      total += 1;
      if (getAcChoice("ac1") !== null) done += 1;
    }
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

  function bindRubricAndOverallInteractions(targetId, options) {
    appRoot.querySelectorAll('input[type="radio"][data-item]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        const itemId = e.target.dataset.item;
        const score = Number(e.target.value);
        setRating(targetId, itemId, score);

        const card = document.getElementById(`card-${itemId}`);
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById(`err-${itemId}`);
          if (err) err.classList.add("hidden");
          card.querySelectorAll(".option-card").forEach((lbl) => {
            lbl.classList.toggle("selected", lbl.contains(e.target));
          });
        }
        updatePageProgressPill(targetId, options);
      });
    });

    appRoot.querySelectorAll('input[type="radio"][data-ac="ac1"]').forEach((radio) => {
      radio.addEventListener("change", (e) => {
        const score = Number(e.target.value);
        setAcChoice("ac1", score);
        const card = document.getElementById("card-ac1");
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById("err-ac1");
          if (err) err.classList.add("hidden");
          card.querySelectorAll(".option-card").forEach((lbl) => {
            lbl.classList.toggle("selected", lbl.contains(e.target));
          });
        }
        updatePageProgressPill(targetId, options);
      });
    });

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

    appRoot.querySelectorAll("[data-note-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const itemId = btn.dataset.noteToggle;
        const box = document.getElementById(`note-box-${itemId}`);
        if (!box) return;
        const willOpen = box.classList.contains("hidden");
        box.classList.toggle("hidden", !willOpen);
        btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
        btn.textContent = willOpen
          ? "− Sembunyikan catatan tambahan"
          : "+ Tambah catatan khusus untuk butir ini (opsional)";
        if (willOpen) {
          const ta = document.getElementById(`note-input-${itemId}`);
          if (ta) ta.focus();
        }
      });
    });

    appRoot.querySelectorAll("textarea[data-note-item]").forEach((ta) => {
      ta.addEventListener("input", (e) => {
        setItemNote(e.target.dataset.noteTarget, e.target.dataset.noteItem, e.target.value);
      });
    });
  }

  function validateRubricAndOverallStep(targetId, options) {
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const includeAc1 = Boolean(options && options.includeAc1);
    let firstMissingEl = null;
    items.forEach((item) => {
      const card = document.getElementById(`card-${item.id}`);
      const err = document.getElementById(`err-${item.id}`);
      const ok = getRating(targetId, item.id) !== null;
      if (card) card.classList.toggle("item-invalid", !ok);
      if (err) err.classList.toggle("hidden", ok);
      if (!ok && !firstMissingEl) firstMissingEl = card;
    });

    if (includeAc1) {
      const acCard = document.getElementById("card-ac1");
      const acErr = document.getElementById("err-ac1");
      const acOk = getAcChoice("ac1") !== null;
      if (acCard) acCard.classList.toggle("item-invalid", !acOk);
      if (acErr) acErr.classList.toggle("hidden", acOk);
      if (!acOk && !firstMissingEl) firstMissingEl = acCard;
    }

    (CFG.GENERAL_ASPECTS || []).forEach((asp) => {
      const ok = getAspectScore(targetId, asp.id) !== null;
      const card = document.getElementById(`aspect-card-${asp.id}`);
      const err = document.getElementById(`err-aspect-${asp.id}`);
      if (card) card.classList.toggle("item-invalid", !ok);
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
          ? `<div class="vignette-context-card">${vignetteContext}</div>`
          : ""
      }

      <div class="vignette-sticky" id="vignette-sticky">
        <div class="vignette-sticky-header">
          <div>
            <span class="vignette-badge">Profil Kasus ${step.indexInPhase} dari ${step.totalInPhase}</span>
            <h2 class="vignette-sticky-title">${escapeHtml(v.title)}</h2>
          </div>
          <button type="button" id="btn-toggle-story" class="btn-toggle-story" aria-expanded="${!storyCollapsed}">
            ${storyCollapsed ? "Tampilkan Cerita" : "Sembunyikan Cerita"}
          </button>
        </div>
        <div class="vignette-story-body ${storyCollapsed ? "hidden" : ""}" id="vignette-story-body">
          ${paragraphsHtml}
        </div>
      </div>

      <p class="card-lead" style="margin-bottom: 0.9rem;">
        Berdasarkan cerita <strong>${escapeHtml(v.name)}</strong> di atas, pilih skor yang paling sesuai untuk setiap tahap proyek (<code>${escapeHtml(itemRange)}</code>) dan penilaian secara umum (<code>0–5</code> bintang).
      </p>

      ${renderRubricItemsHtml(v.id, { withNotes: false })}

      ${renderOverallScoreHtml(
        v.id,
        `Secara keseluruhan, berikan penilaian bintang (0–5) untuk <strong>${escapeHtml(v.name)}</strong> pada keempat aspek berikut:`
      )}

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">Lanjut &rarr;</button>
      </div>
      ${renderPageProgressPillHtml(v.id, {})}
    `;

    appRoot.innerHTML = html;
    bindRubricAndOverallInteractions(v.id, {});

    const btnToggle = document.getElementById("btn-toggle-story");
    const storyBody = document.getElementById("vignette-story-body");
    btnToggle.addEventListener("click", () => {
      storyCollapsed = !storyCollapsed;
      storyBody.classList.toggle("hidden", storyCollapsed);
      btnToggle.setAttribute("aria-expanded", String(!storyCollapsed));
      btnToggle.textContent = storyCollapsed ? "Tampilkan Cerita" : "Sembunyikan Cerita";
    });

    appRoot.querySelectorAll("[data-ac2-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const catY = Number(btn.dataset.ac2Cat);
        setAcChoice("ac2", catY);
        const card = document.getElementById("mfdpm-card-ac2");
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById("mfdpm-err-ac2");
          if (err) err.classList.add("hidden");
          card.querySelectorAll("[data-ac2-cat]").forEach((b) => {
            const sel = Number(b.dataset.ac2Cat) === catY;
            b.classList.toggle("selected", sel);
            b.setAttribute("aria-pressed", sel ? "true" : "false");
          });
        }
      });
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
  function renderVignetteRefCardHtml(cls, focusIds) {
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
            class="vig-tab-btn ${isActive ? "active" : ""}"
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
      <div class="vignette-sticky vignette-ref-static" id="vignette-ref-sticky" style="margin-bottom: 1rem;">
        <div class="vignette-sticky-header">
          <div>
            <span class="vignette-badge">Rujukan Cepat Profil Kasus</span>
            <h3 class="vignette-sticky-title" style="font-size: 1rem;">Ringkasan Cerita ${vignettes.map((v) => escapeHtml(v.name)).join(", ")}</h3>
          </div>
          <button type="button" id="btn-toggle-vig-ref" class="btn-toggle-story" aria-expanded="${!vigRefCollapsed}">
            ${vigRefCollapsed ? "Lihat Cerita Kasus" : "Sembunyikan Cerita"}
          </button>
        </div>
        <div class="vignette-story-body ${vigRefCollapsed ? "hidden" : ""}" id="vig-ref-body">
          <div class="vig-tabs" role="tablist" aria-label="Pilih tokoh profil kasus">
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
        btn.textContent = vigRefCollapsed ? "Lihat Cerita Kasus" : "Sembunyikan Cerita";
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
        appRoot.querySelectorAll("[data-vig-panel]").forEach((p) => {
          p.classList.toggle("hidden", p.dataset.vigPanel !== targetVigId);
        });
      });
    });
  }

  // --- STEP 3b: VIGNETTE CSA (30 POIN PER KLASTER, TANPA DIRI SENDIRI) ---
  function renderVignetteCsaStep() {
    const cls = getSelectedClass();
    const clusters = getVignetteClusters(cls);
    const vignettes = getClassVignettes(cls);
    const totalPts = getVigCsaTotalPoints(cls);
    const perMember = (cls && cls.csa && Number(cls.csa.pointsPerMember)) || 10;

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

    const cardsHtml = clusters
      .map((cl) => {
        const ev = evaluateVigCsaCluster(cl.id, cls);
        const badge = statusBadgeInfo(ev);
        const rowsHtml = vignettes
          .map((v, vIdx) => {
            const val = getVigCsaValue(cl.id, v.id);
            const dotColor = CSA_PALETTE[vIdx % CSA_PALETTE.length];
            return `
              <div class="csa-member-row">
                <div class="csa-member-name">
                  <span class="csa-color-dot" style="background:${dotColor};"></span>
                  <span>${escapeHtml(v.id)} — ${escapeHtml(v.name)}</span>
                </div>
                <div class="csa-stepper">
                  <button
                    type="button"
                    class="csa-step-btn"
                    data-vcsa-step="-1"
                    data-vcsa-cluster="${escapeHtml(cl.id)}"
                    data-vcsa-vig="${escapeHtml(v.id)}"
                    aria-label="Kurangi poin ${escapeHtml(v.name)} pada ${escapeHtml(cl.id)}"
                  >&minus;</button>
                  <input
                    type="number"
                    min="0"
                    max="${totalPts}"
                    step="1"
                    inputmode="numeric"
                    class="csa-input"
                    data-vcsa-input="1"
                    data-vcsa-cluster="${escapeHtml(cl.id)}"
                    data-vcsa-vig="${escapeHtml(v.id)}"
                    value="${val !== null ? val : ""}"
                    placeholder="0"
                    aria-label="Poin ${escapeHtml(v.name)} pada ${escapeHtml(cl.id)}"
                  />
                  <button
                    type="button"
                    class="csa-step-btn"
                    data-vcsa-step="1"
                    data-vcsa-cluster="${escapeHtml(cl.id)}"
                    data-vcsa-vig="${escapeHtml(v.id)}"
                    aria-label="Tambah poin ${escapeHtml(v.name)} pada ${escapeHtml(cl.id)}"
                  >+</button>
                </div>
              </div>
            `;
          })
          .join("");

        const segsHtml = vignettes
          .map((v, vIdx) => {
            const val = getVigCsaValue(cl.id, v.id) || 0;
            const pct = totalPts > 0 ? Math.min(100, (val / totalPts) * 100) : 0;
            const segColor = CSA_PALETTE[vIdx % CSA_PALETTE.length];
            return `<div class="csa-dist-seg" data-vcsa-seg="${escapeHtml(cl.id)}:${escapeHtml(v.id)}" style="width:${pct.toFixed(1)}%;background:${segColor};" title="${escapeHtml(v.name)}: ${val}"></div>`;
          })
          .join("");

        return `
          <article class="csa-card" id="vcsa-card-${escapeHtml(cl.id)}">
            <div class="csa-header-row">
              <div class="item-header">
                <span class="item-code">${escapeHtml(cl.id)}</span>
                <h3 class="item-title">${cl.title}</h3>
              </div>
              <span class="csa-status-pill ${badge.cls}" id="vcsa-status-${escapeHtml(cl.id)}">${escapeHtml(badge.text)}</span>
            </div>
            <div class="csa-dist-bar" aria-hidden="true">${segsHtml}</div>
            <div class="csa-member-list">
              ${rowsHtml}
            </div>
            <div class="item-error-msg hidden" id="vcsa-err-${escapeHtml(cl.id)}"></div>
          </article>
        `;
      })
      .join("");

    const nextLabel = getNextStepLabel(steps[currentStepIndex + 1]);

    appRoot.innerHTML = `
      <div class="target-banner">
        <div class="target-kicker">Tahap 1 — Profil Kasus Fiktif</div>
        <h2>Distribusi Poin Profil Kasus (${totalPts} Poin per Klaster)</h2>
        <p class="target-sub">${vignettes.map((v) => escapeHtml(v.name)).join(", ")} &bull; Tanpa menilai diri sendiri &bull; Rata-rata acuan: ${perMember} poin/tokoh</p>
      </div>

      ${renderVignetteRefCardHtml(cls, [pair.leftId, pair.rightId])}

      <div class="alert alert-info" style="margin-bottom: 1rem;">
        Bagikan total <strong>${totalPts} poin</strong> di antara ketiga tokoh kasus (<strong>tanpa menyertakan Anda sendiri</strong>) pada setiap klaster proyek di bawah ini.
        Angka <strong>0</strong> diperbolehkan, namun <strong>tidak boleh membagi sama rata</strong> (misalnya ${perMember}–${perMember}–${perMember}).
      </div>

      ${cardsHtml}

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">${nextLabel}</button>
      </div>
    `;

    bindVignetteRefToggle();

    const refreshCardStatus = (clusterId) => {
      const ev = evaluateVigCsaCluster(clusterId, cls);
      const badge = statusBadgeInfo(ev);
      const pill = document.getElementById(`vcsa-status-${clusterId}`);
      if (pill) {
        pill.className = `csa-status-pill ${badge.cls}`;
        pill.textContent = badge.text;
      }
      const card = document.getElementById(`vcsa-card-${clusterId}`);
      const err = document.getElementById(`vcsa-err-${clusterId}`);
      if (ev.ok && card && err) {
        card.classList.remove("item-invalid");
        err.classList.add("hidden");
      }
      let usedPct = 0;
      vignettes.forEach((v) => {
        const seg = appRoot.querySelector(`[data-vcsa-seg="${CSS.escape(clusterId)}:${CSS.escape(v.id)}"]`);
        if (seg) {
          const val = getVigCsaValue(clusterId, v.id) || 0;
          const pct = totalPts > 0 ? Math.max(0, Math.min(100 - usedPct, (val / totalPts) * 100)) : 0;
          usedPct += pct;
          seg.style.width = `${pct.toFixed(1)}%`;
          seg.title = `${v.name}: ${val}`;
        }
      });
    };

    appRoot.querySelectorAll("[data-vcsa-input]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const clusterId = inp.dataset.vcsaCluster;
        const vigId = inp.dataset.vcsaVig;
        const raw = inp.value.trim();
        if (raw === "") {
          setVigCsaValue(clusterId, vigId, null);
        } else {
          let n = parseInt(raw, 10);
          if (isNaN(n) || n < 0) n = 0;
          if (n > totalPts) n = totalPts;
          if (String(n) !== raw) inp.value = String(n);
          setVigCsaValue(clusterId, vigId, n);
        }
        refreshCardStatus(clusterId);
      });
    });

    appRoot.querySelectorAll("[data-vcsa-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const delta = Number(btn.dataset.vcsaStep);
        const clusterId = btn.dataset.vcsaCluster;
        const vigId = btn.dataset.vcsaVig;
        const cur = getVigCsaValue(clusterId, vigId);
        let next = cur === null ? (delta > 0 ? 1 : 0) : cur + delta;
        next = Math.max(0, Math.min(totalPts, next));
        setVigCsaValue(clusterId, vigId, next);

        const inp = appRoot.querySelector(
          `input[data-vcsa-cluster="${CSS.escape(clusterId)}"][data-vcsa-vig="${CSS.escape(vigId)}"]`
        );
        if (inp) inp.value = String(next);
        refreshCardStatus(clusterId);
      });
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      let firstMissingEl = null;
      clusters.forEach((cl) => {
        const ev = evaluateVigCsaCluster(cl.id, cls);
        const card = document.getElementById(`vcsa-card-${cl.id}`);
        const err = document.getElementById(`vcsa-err-${cl.id}`);
        if (card) card.classList.toggle("item-invalid", !ev.ok);
        if (err) {
          err.textContent = ev.message;
          err.classList.toggle("hidden", ev.ok);
        }
        if (!ev.ok && !firstMissingEl) firstMissingEl = card;
      });

      const alertEl = document.getElementById("step-alert");
      if (firstMissingEl) {
        alertEl.textContent = `Mohon pastikan setiap klaster berjumlah ${totalPts} poin dan tidak dibagi sama rata sebelum melanjutkan.`;
        alertEl.classList.remove("hidden");
        firstMissingEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      goToStep(currentStepIndex + 1);
    });
  }

  // --- STEP 3c: VIGNETTE MF-DPM (3 PASANGAN V1-V3 x 3 KLASTER) ---
  function renderVignetteMfdpmStep(step) {
    const cls = getSelectedClass();
    const pair = step.pair;
    const clusters = getVignetteClusters(cls);

    const cardsHtml = clusters
      .map((dim) => {
        const chosen = getVigMfdpmChoice(pair.id, dim.id);
        const options = [
          {
            catY: 3,
            pts: "3 – 0",
            subDesktop: `${pair.leftName} jauh lebih berkontribusi`,
            subMobile: "\u2190 Jauh lebih"
          },
          {
            catY: 2,
            pts: "2 – 1",
            subDesktop: `${pair.leftName} sedikit lebih berkontribusi`,
            subMobile: "\u2190 Sedikit lebih"
          },
          {
            catY: 1,
            pts: "1 – 2",
            subDesktop: `${pair.rightName} sedikit lebih berkontribusi`,
            subMobile: "Sedikit lebih \u2192"
          },
          {
            catY: 0,
            pts: "0 – 3",
            subDesktop: `${pair.rightName} jauh lebih berkontribusi`,
            subMobile: "Jauh lebih \u2192"
          }
        ];

        const btnsHtml = options
          .map((o) => {
            const sel = chosen === o.catY;
            return `
              <button
                type="button"
                class="mfdpm-btn ${sel ? "selected" : ""}"
                data-vmfdpm-pair="${escapeHtml(pair.id)}"
                data-vmfdpm-dim="${escapeHtml(dim.id)}"
                data-vmfdpm-cat="${o.catY}"
                aria-pressed="${sel ? "true" : "false"}"
              >
                <span class="mfdpm-pts">${o.pts}</span>
                <span class="mfdpm-sub mfdpm-sub-desktop">${escapeHtml(o.subDesktop)}</span>
                <span class="mfdpm-sub mfdpm-sub-mobile">${escapeHtml(o.subMobile)}</span>
              </button>
            `;
          })
          .join("");

        return `
          <article class="mfdpm-card" id="vmfdpm-card-${escapeHtml(dim.id)}">
            <div class="item-header">
              <span class="item-code">${escapeHtml(dim.id)}</span>
              <h3 class="item-title">${dim.title}</h3>
            </div>
            <div class="mfdpm-choices" role="group" aria-label="Pembagian 3 poin untuk ${escapeHtml(dim.plainTitle || dim.id)}">
              ${btnsHtml}
            </div>
            <div class="item-error-msg hidden" id="vmfdpm-err-${escapeHtml(dim.id)}">
              Pilih salah satu pembagian poin untuk ${escapeHtml(dim.id)}.
            </div>
          </article>
        `;
      })
      .join("");

    const nextLabel = getNextStepLabel(steps[currentStepIndex + 1]);

    appRoot.innerHTML = `
      <div class="mfdpm-sticky-vs">
        <span class="vignette-badge">Tahap 1 — Perbandingan Profil Kasus ${step.indexInPhase} dari ${step.totalInPhase}</span>
        <div class="mfdpm-vs-row">
          <div class="mfdpm-side">
            <span class="mfdpm-side-label">Sisi Kiri (${escapeHtml(pair.leftId)})</span>
            <span class="mfdpm-side-name">${escapeHtml(pair.leftName)}</span>
          </div>
          <span class="mfdpm-vs-sep">VS</span>
          <div class="mfdpm-side mfdpm-side-right">
            <span class="mfdpm-side-label">Sisi Kanan (${escapeHtml(pair.rightId)})</span>
            <span class="mfdpm-side-name">${escapeHtml(pair.rightName)}</span>
          </div>
        </div>
      </div>

      ${renderVignetteRefCardHtml(cls, [pair.leftId, pair.rightId])}

      <div class="alert alert-info" style="margin-bottom: 1rem;">
        Bagikan <strong>3 poin</strong> antara kedua tokoh kasus pada setiap klaster di bawah ini (tidak ada nilai seri, tanpa menilai diri sendiri).
      </div>

      ${cardsHtml}

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">${nextLabel}</button>
      </div>
    `;

    bindVignetteRefToggle();

    appRoot.querySelectorAll("[data-vmfdpm-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pairId = btn.dataset.vmfdpmPair;
        const dimId = btn.dataset.vmfdpmDim;
        const catY = Number(btn.dataset.vmfdpmCat);
        setVigMfdpmChoice(pairId, dimId, catY);

        const card = document.getElementById(`vmfdpm-card-${dimId}`);
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById(`vmfdpm-err-${dimId}`);
          if (err) err.classList.add("hidden");
          card.querySelectorAll("[data-vmfdpm-cat]").forEach((b) => {
            const sel = Number(b.dataset.vmfdpmCat) === catY;
            b.classList.toggle("selected", sel);
            b.setAttribute("aria-pressed", sel ? "true" : "false");
          });
        }
      });
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      let firstMissingEl = null;
      clusters.forEach((d) => {
        const card = document.getElementById(`vmfdpm-card-${d.id}`);
        const err = document.getElementById(`vmfdpm-err-${d.id}`);
        const ok = getVigMfdpmChoice(pair.id, d.id) !== null;
        if (card) card.classList.toggle("item-invalid", !ok);
        if (err) err.classList.toggle("hidden", ok);
        if (!ok && !firstMissingEl) firstMissingEl = card;
      });

      const alertEl = document.getElementById("step-alert");
      if (firstMissingEl) {
        alertEl.textContent = "Mohon pilih pembagian 3 poin untuk seluruh klaster sebelum melanjutkan.";
        alertEl.classList.remove("hidden");
        firstMissingEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      goToStep(currentStepIndex + 1);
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

    const orderListHtml = activeBlocks
      .map((blk) => `<li><strong>${getBlockLabel(blk)}</strong></li>`)
      .join("");

    appRoot.innerHTML = `
      <section class="card hero-card">
        <div class="course-badge">Tahap 1 (Profil Kasus) Selesai</div>
        <h2>Masuk ke Tahap 2: Penilaian Anggota Kelompok Anda</h2>
        <p class="card-lead">
          Terima kasih, Anda telah menyelesaikan seluruh penilaian untuk 3 profil kasus fiktif. Sekarang Anda akan menilai kontribusi anggota kelompok Anda selama satu semester.
        </p>

        <div class="alert alert-warning" style="margin-bottom: 1rem;">
          <strong>Perbedaan Penting dari Bagian Sebelumnya:</strong><br />
          Berbeda dengan tahap profil kasus sebelumnya yang hanya menilai 3 tokoh fiktif, pada tahap <strong>Penilaian Anggota Kelompok Anda</strong> ini <strong>Anda juga menilai kontribusi diri sendiri</strong> (<code>${escapeHtml(state.raterName)}</code>) di seluruh metode penilaian—baik pada rubrik &amp; bintang, distribusi poin kelompok, maupun perbandingan berpasangan.
        </div>

        <div class="context-box">
          <strong>Kelompok:</strong> ${escapeHtml(state.groupId)}
          ${scaleText ? `<br /><strong>${escapeHtml(getGroupDetailLabel(cls))}:</strong> ${escapeHtml(scaleText)}` : ""}
          <br /><strong>Anggota yang Dinilai (termasuk Anda):</strong> ${escapeHtml(state.raterName)} <span class="self-badge">Anda</span>, ${peers.map(escapeHtml).join(", ")}
        </div>

        <div class="intro-block">
          <h3 class="intro-heading">${svgIcon("route")}<span>Urutan Bagian yang Akan Anda Lalui:</span></h3>
          <ol class="intro-list">
            ${orderListHtml}
          </ol>
        </div>

        <div class="actions-bar">
          <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Kembali ke Profil Kasus</button>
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
      <div class="target-banner">
        <div class="target-banner-inner">
          <div class="target-avatar" aria-hidden="true">${escapeHtml(getInitials(peerName))}</div>
          <div>
            <div class="target-kicker">Penilaian Rekan Sekelompok (${step.indexInPhase} dari ${step.totalInPhase})</div>
            <h2>${escapeHtml(peerName)}</h2>
            <p class="target-sub">${escapeHtml(state.groupId)}${escapeHtml(scaleText)}</p>
          </div>
        </div>
      </div>

      <p class="card-lead" style="margin-bottom: 0.9rem;">
        Nilailah kontribusi substantif <strong>${escapeHtml(peerName)}</strong> pada setiap tahap proyek.
        Jika ada hal penting yang tidak tertangkap oleh rubrik, Anda dapat menambahkan catatan opsional pada masing-masing butir.
      </p>

      ${renderRubricItemsHtml(peerName, { withNotes: true, includeAc1: includeAc1 })}

      ${renderOverallScoreHtml(
        peerName,
        `Secara keseluruhan, berikan penilaian bintang (0–5) untuk <strong>${escapeHtml(peerName)}</strong> pada keempat aspek berikut:`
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
      ${renderPageProgressPillHtml(peerName, { includeAc1: includeAc1, includeTesis: askTesis })}
    `;

    appRoot.innerHTML = html;
    bindRubricAndOverallInteractions(peerName, { includeAc1: includeAc1, includeTesis: askTesis });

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
          updatePageProgressPill(peerName, { includeAc1: includeAc1, includeTesis: askTesis });
        });
      });
    }

    const taUmum = document.getElementById("input-catatan-umum");
    taUmum.addEventListener("input", (e) => {
      setDiagnostic(peerName, "catatan_umum", e.target.value);
    });

    appRoot.querySelectorAll("[data-ac2-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const catY = Number(btn.dataset.ac2Cat);
        setAcChoice("ac2", catY);
        const card = document.getElementById("mfdpm-card-ac2");
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById("mfdpm-err-ac2");
          if (err) err.classList.add("hidden");
          card.querySelectorAll("[data-ac2-cat]").forEach((b) => {
            const sel = Number(b.dataset.ac2Cat) === catY;
            b.classList.toggle("selected", sel);
            b.setAttribute("aria-pressed", sel ? "true" : "false");
          });
        }
      });
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      let firstMissingEl = validateRubricAndOverallStep(peerName, { includeAc1: includeAc1 });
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
          ? `Mohon lengkapi semua bagian wajib (${itemRange}, penilaian umum 0–5 bintang, dan pertanyaan alat ukur tesis) sebelum melanjutkan.`
          : `Mohon lengkapi semua bagian wajib (${itemRange} dan penilaian umum 0–5 bintang) sebelum melanjutkan.`;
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
      <div class="target-banner">
        <div class="target-banner-inner">
          <div class="target-avatar target-avatar-self" aria-hidden="true">${escapeHtml(getInitials(state.raterName))}</div>
          <div>
            <div class="target-kicker">Penilaian Diri Sendiri</div>
            <h2>${escapeHtml(state.raterName)}</h2>
            <p class="target-sub">${escapeHtml(state.groupId)}${escapeHtml(scaleText)}</p>
          </div>
        </div>
      </div>

      <p class="card-lead" style="margin-bottom: 0.9rem;">
        Nilailah kontribusi substantif Anda sendiri pada setiap tahap ${escapeHtml(projectLabel)} berdasarkan rubrik berikut.
      </p>

      ${renderRubricItemsHtml(step.targetId, { withNotes: false })}

      ${renderOverallScoreHtml(
        step.targetId,
        "Secara keseluruhan, berikan penilaian bintang (0–5) untuk <strong>Anda sendiri</strong> pada keempat aspek berikut:"
      )}

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">${nextLabel}</button>
      </div>
      ${renderPageProgressPillHtml(step.targetId, {})}
    `;

    appRoot.innerHTML = html;
    bindRubricAndOverallInteractions(step.targetId, {});

    appRoot.querySelectorAll("[data-ac2-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const catY = Number(btn.dataset.ac2Cat);
        setAcChoice("ac2", catY);
        const card = document.getElementById("mfdpm-card-ac2");
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById("mfdpm-err-ac2");
          if (err) err.classList.add("hidden");
          card.querySelectorAll("[data-ac2-cat]").forEach((b) => {
            const sel = Number(b.dataset.ac2Cat) === catY;
            b.classList.toggle("selected", sel);
            b.setAttribute("aria-pressed", sel ? "true" : "false");
          });
        }
      });
    });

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

  // --- ATTENTION CHECKER 2 (MF-DPM) ---
  function renderAc2CardHtml(badgeCode, shortLeft, shortRight) {
    const chosen = getAcChoice("ac2");
    const acOptions = [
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

    const btnsHtml = acOptions
      .map((o) => {
        const sel = chosen === o.catY;
        return `
          <button
            type="button"
            class="mfdpm-btn ${sel ? "selected" : ""}"
            data-ac2-cat="${o.catY}"
            aria-pressed="${sel ? "true" : "false"}"
          >
            <span class="mfdpm-pts">${o.pts}</span>
            <span class="mfdpm-sub mfdpm-sub-desktop">${escapeHtml(o.subDesktop)}</span>
            <span class="mfdpm-sub mfdpm-sub-mobile">${escapeHtml(o.subMobile)}</span>
          </button>
        `;
      })
      .join("");

    return `
      <article class="mfdpm-card" id="mfdpm-card-ac2">
        <div class="item-header">
          <span class="item-code">${escapeHtml(badgeCode || "K2a")}</span>
          <h3 class="item-title">Ketelitian Pengisian — Pilih 1 – 2</h3>
        </div>
        <div class="mfdpm-choices" role="group" aria-label="Ketelitian Pengisian — Pilih 1 – 2">
          ${btnsHtml}
        </div>
        <div class="item-error-msg hidden" id="mfdpm-err-ac2">
          Pilih salah satu pembagian poin untuk ${escapeHtml(badgeCode || "K2a")}.
        </div>
      </article>
    `;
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

    const cardsHtml = dims
      .map((dim, idx) => {
        const chosen = getMfdpmChoice(pair.id, dim.id);
        const options = [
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

        const btnsHtml = options
          .map((o) => {
            const sel = chosen === o.catY;
            return `
              <button
                type="button"
                class="mfdpm-btn ${sel ? "selected" : ""}"
                data-mfdpm-pair="${escapeHtml(pair.id)}"
                data-mfdpm-dim="${escapeHtml(dim.id)}"
                data-mfdpm-cat="${o.catY}"
                aria-pressed="${sel ? "true" : "false"}"
              >
                <span class="mfdpm-pts">${o.pts}</span>
                <span class="mfdpm-sub mfdpm-sub-desktop">${escapeHtml(o.subDesktop)}</span>
                <span class="mfdpm-sub mfdpm-sub-mobile">${escapeHtml(o.subMobile)}</span>
              </button>
            `;
          })
          .join("");

        const cardHtml = `
          <article class="mfdpm-card" id="mfdpm-card-${escapeHtml(dim.id)}">
            <div class="item-header">
              <span class="item-code">${escapeHtml(dim.id)}</span>
              <h3 class="item-title">${dim.title}</h3>
            </div>
            <div class="mfdpm-choices" role="group" aria-label="Pembagian 3 poin untuk ${escapeHtml(dim.plainTitle || dim.id)}">
              ${btnsHtml}
            </div>
            <div class="item-error-msg hidden" id="mfdpm-err-${escapeHtml(dim.id)}">
              Pilih salah satu pembagian poin untuk ${escapeHtml(dim.id)}.
            </div>
          </article>
        `;

        if (includeAc2 && idx === ac2InsertAfterIdx) {
          return cardHtml + renderAc2CardHtml(`${dim.id}a`, shortLeft, shortRight);
        }
        return cardHtml;
      })
      .join("");

    const isLastMfdpm = step.indexInPhase === step.totalInPhase;
    const nextLabel = isLastMfdpm
      ? getNextStepLabel(steps[currentStepIndex + 1])
      : "Lanjut ke Pasangan Berikutnya &rarr;";

    const html = `
      <div class="mfdpm-sticky-vs">
        <span class="vignette-badge">Perbandingan Berpasangan ${step.indexInPhase} dari ${step.totalInPhase}</span>
        <div class="mfdpm-vs-row">
          <div class="mfdpm-side">
            <span class="mfdpm-side-label">Sisi Kiri</span>
            <span class="mfdpm-side-name">${escapeHtml(pair.left)}${leftBadge}</span>
          </div>
          <span class="mfdpm-vs-sep">VS</span>
          <div class="mfdpm-side mfdpm-side-right">
            <span class="mfdpm-side-label">Sisi Kanan</span>
            <span class="mfdpm-side-name">${escapeHtml(pair.right)}${rightBadge}</span>
          </div>
        </div>
      </div>

      <div class="alert alert-info" style="margin-bottom: 1rem;">
        Bagikan <strong>3 poin</strong> antara kedua anggota untuk setiap tahap proyek di bawah ini (tidak ada nilai seri).
        Jika kontribusi keduanya terasa sangat berdekatan, pilih pembagian tipis <strong>2–1</strong> atau <strong>1–2</strong> pada anggota yang sedikit lebih besar kontribusinya di tahap tersebut.
      </div>

      ${cardsHtml}

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">${nextLabel}</button>
      </div>
    `;

    appRoot.innerHTML = html;

    appRoot.querySelectorAll("[data-mfdpm-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pairId = btn.dataset.mfdpmPair;
        const dimId = btn.dataset.mfdpmDim;
        const catY = Number(btn.dataset.mfdpmCat);
        setMfdpmChoice(pairId, dimId, catY);

        const card = document.getElementById(`mfdpm-card-${dimId}`);
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById(`mfdpm-err-${dimId}`);
          if (err) err.classList.add("hidden");
          card.querySelectorAll("[data-mfdpm-cat]").forEach((b) => {
            const sel = Number(b.dataset.mfdpmCat) === catY;
            b.classList.toggle("selected", sel);
            b.setAttribute("aria-pressed", sel ? "true" : "false");
          });
        }
      });
    });

    appRoot.querySelectorAll("[data-ac2-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const catY = Number(btn.dataset.ac2Cat);
        setAcChoice("ac2", catY);
        const card = document.getElementById("mfdpm-card-ac2");
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById("mfdpm-err-ac2");
          if (err) err.classList.add("hidden");
          card.querySelectorAll("[data-ac2-cat]").forEach((b) => {
            const sel = Number(b.dataset.ac2Cat) === catY;
            b.classList.toggle("selected", sel);
            b.setAttribute("aria-pressed", sel ? "true" : "false");
          });
        }
      });
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      let firstMissingEl = null;
      dims.forEach((d) => {
        const card = document.getElementById(`mfdpm-card-${d.id}`);
        const err = document.getElementById(`mfdpm-err-${d.id}`);
        const ok = getMfdpmChoice(pair.id, d.id) !== null;
        if (card) card.classList.toggle("item-invalid", !ok);
        if (err) err.classList.toggle("hidden", ok);
        if (!ok && !firstMissingEl) firstMissingEl = card;
      });

      if (includeAc2) {
        const acCard = document.getElementById("mfdpm-card-ac2");
        const acErr = document.getElementById("mfdpm-err-ac2");
        const acOk = getAcChoice("ac2") !== null;
        if (acCard) acCard.classList.toggle("item-invalid", !acOk);
        if (acErr) acErr.classList.toggle("hidden", acOk);
        if (!acOk && !firstMissingEl) firstMissingEl = acCard;
      }

      const alertEl = document.getElementById("step-alert");
      if (firstMissingEl) {
        alertEl.textContent =
          "Mohon pilih pembagian 3 poin untuk seluruh bagian sebelum melanjutkan.";
        alertEl.classList.remove("hidden");
        firstMissingEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      goToStep(currentStepIndex + 1);
    });
  }

  // --- STEP 7: CONSTANT-SUM ALLOCATION (CSA 10 * Mg PER ITEM) ---
  function renderCsaStep() {
    const cls = getSelectedClass();
    const items = getClassItems(cls);
    const members = getCsaMembers();
    const totalPts = getCsaTotalPoints(cls);
    const perMember = (cls && cls.csa && Number(cls.csa.pointsPerMember)) || 10;

    const statusBadgeInfo = (ev) => {
      if (ev.ok) {
        return { cls: "csa-ok", text: `Pas: ${ev.sum}/${ev.total}` };
      }
      if (!ev.complete) {
        return {
          cls: ev.remaining < 0 ? "csa-err" : "csa-warn",
          text: `Sisa: ${ev.remaining} / ${ev.total}`
        };
      }
      if (ev.isEqualSplit) {
        return { cls: "csa-err", text: "Tidak boleh sama rata" };
      }
      return {
        cls: "csa-err",
        text: ev.remaining > 0 ? `Kurang ${ev.remaining} (${ev.sum}/${ev.total})` : `Lebih ${Math.abs(ev.remaining)} (${ev.sum}/${ev.total})`
      };
    };

    const cardsHtml = items
      .map((item) => {
        const ev = evaluateCsaItem(item.id, cls);
        const badge = statusBadgeInfo(ev);

        const rowsHtml = members
          .map((m, mIdx) => {
            const val = getCsaValue(item.id, m);
            const isSelf = m === state.raterName;
            const dotColor = CSA_PALETTE[mIdx % CSA_PALETTE.length];
            return `
              <div class="csa-member-row">
                <div class="csa-member-name">
                  <span class="csa-color-dot" style="background:${dotColor};"></span>
                  <span>${escapeHtml(m)}</span>
                  ${isSelf ? '<span class="self-badge">Anda</span>' : ""}
                </div>
                <div class="csa-stepper">
                  <button
                    type="button"
                    class="csa-step-btn"
                    data-csa-step="-1"
                    data-csa-item="${escapeHtml(item.id)}"
                    data-csa-member="${escapeHtml(m)}"
                    aria-label="Kurangi poin ${escapeHtml(m)} pada ${escapeHtml(item.id)}"
                  >&minus;</button>
                  <input
                    type="number"
                    min="0"
                    max="${totalPts}"
                    step="1"
                    inputmode="numeric"
                    class="csa-input"
                    data-csa-input="1"
                    data-csa-item="${escapeHtml(item.id)}"
                    data-csa-member="${escapeHtml(m)}"
                    value="${val !== null ? val : ""}"
                    placeholder="0"
                    aria-label="Poin ${escapeHtml(m)} pada ${escapeHtml(item.id)}"
                  />
                  <button
                    type="button"
                    class="csa-step-btn"
                    data-csa-step="1"
                    data-csa-item="${escapeHtml(item.id)}"
                    data-csa-member="${escapeHtml(m)}"
                    aria-label="Tambah poin ${escapeHtml(m)} pada ${escapeHtml(item.id)}"
                  >+</button>
                </div>
              </div>
            `;
          })
          .join("");

        const segsHtml = members
          .map((m, mIdx) => {
            const val = getCsaValue(item.id, m) || 0;
            const pct = totalPts > 0 ? Math.min(100, (val / totalPts) * 100) : 0;
            const segColor = CSA_PALETTE[mIdx % CSA_PALETTE.length];
            return `<div class="csa-dist-seg" data-csa-seg="${escapeHtml(item.id)}:${escapeHtml(m)}" style="width:${pct.toFixed(1)}%;background:${segColor};" title="${escapeHtml(m)}: ${val}"></div>`;
          })
          .join("");

        return `
          <article class="csa-card" id="csa-card-${escapeHtml(item.id)}">
            <div class="csa-header-row">
              <div class="item-header">
                <span class="item-code">${escapeHtml(item.id)}</span>
                <h3 class="item-title">${item.title}</h3>
              </div>
              <span class="csa-status-pill ${badge.cls}" id="csa-status-${escapeHtml(item.id)}">${escapeHtml(badge.text)}</span>
            </div>
            <div class="csa-dist-bar" aria-hidden="true">${segsHtml}</div>
            <div class="csa-member-list">
              ${rowsHtml}
            </div>
            <div class="item-error-msg hidden" id="csa-err-${escapeHtml(item.id)}"></div>
          </article>
        `;
      })
      .join("");

    const nextLabel = getNextStepLabel(steps[currentStepIndex + 1]);

    const html = `
      <div class="target-banner">
        <div class="target-kicker">Distribusi Poin Kelompok (${totalPts} Poin per Tahap)</div>
        <h2>Pembagian Poin Kontribusi (${members.length} Anggota)</h2>
        <p class="target-sub">${escapeHtml(state.groupId)} &bull; Rata-rata acuan: ${perMember} poin/anggota</p>
      </div>

      <div class="alert alert-info" style="margin-bottom: 1rem;">
        Bagikan total <strong>${totalPts} poin</strong> kepada seluruh anggota kelompok (termasuk <strong>Anda sendiri</strong>) pada setiap tahap proyek di bawah ini.
        Angka <strong>0</strong> diperbolehkan jika anggota tidak berkontribusi di tahap tersebut, namun <strong>tidak boleh membagi sama rata</strong> (misalnya semua anggota diberi ${perMember}).
      </div>

      ${cardsHtml}

      <div id="step-alert" class="alert alert-danger hidden"></div>

      <div class="actions-bar">
        <button type="button" id="btn-prev" class="btn btn-secondary">&larr; Sebelumnya</button>
        <button type="button" id="btn-next" class="btn btn-primary">${nextLabel}</button>
      </div>
    `;

    appRoot.innerHTML = html;

    const refreshCsaCardStatus = (itemId) => {
      const ev = evaluateCsaItem(itemId, cls);
      const badge = statusBadgeInfo(ev);
      const pill = document.getElementById(`csa-status-${itemId}`);
      if (pill) {
        pill.className = `csa-status-pill ${badge.cls}`;
        pill.textContent = badge.text;
      }
      const card = document.getElementById(`csa-card-${itemId}`);
      const err = document.getElementById(`csa-err-${itemId}`);
      if (ev.ok && card && err) {
        card.classList.remove("item-invalid");
        err.classList.add("hidden");
      }
      let usedPct = 0;
      members.forEach((m) => {
        const seg = appRoot.querySelector(`[data-csa-seg="${CSS.escape(itemId)}:${CSS.escape(m)}"]`);
        if (seg) {
          const val = getCsaValue(itemId, m) || 0;
          const pct = totalPts > 0 ? Math.max(0, Math.min(100 - usedPct, (val / totalPts) * 100)) : 0;
          usedPct += pct;
          seg.style.width = `${pct.toFixed(1)}%`;
          seg.title = `${m}: ${val}`;
        }
      });
    };

    appRoot.querySelectorAll("[data-csa-input]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const itemId = inp.dataset.csaItem;
        const memberName = inp.dataset.csaMember;
        const raw = inp.value.trim();
        if (raw === "") {
          setCsaValue(itemId, memberName, null);
        } else {
          let n = parseInt(raw, 10);
          if (isNaN(n) || n < 0) n = 0;
          if (n > totalPts) n = totalPts;
          if (String(n) !== raw) inp.value = String(n);
          setCsaValue(itemId, memberName, n);
        }
        refreshCsaCardStatus(itemId);
      });
    });

    appRoot.querySelectorAll("[data-csa-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const delta = Number(btn.dataset.csaStep);
        const itemId = btn.dataset.csaItem;
        const memberName = btn.dataset.csaMember;
        const cur = getCsaValue(itemId, memberName);
        let next = cur === null ? (delta > 0 ? 1 : 0) : cur + delta;
        next = Math.max(0, Math.min(totalPts, next));
        setCsaValue(itemId, memberName, next);

        const inp = appRoot.querySelector(
          `input[data-csa-item="${CSS.escape(itemId)}"][data-csa-member="${CSS.escape(memberName)}"]`
        );
        if (inp) inp.value = String(next);
        refreshCsaCardStatus(itemId);
      });
    });

    document.getElementById("btn-prev").addEventListener("click", () => {
      goToStep(currentStepIndex - 1);
    });

    document.getElementById("btn-next").addEventListener("click", () => {
      let firstMissingEl = null;
      items.forEach((item) => {
        const ev = evaluateCsaItem(item.id, cls);
        const card = document.getElementById(`csa-card-${item.id}`);
        const err = document.getElementById(`csa-err-${item.id}`);
        if (card) card.classList.toggle("item-invalid", !ev.ok);
        if (err) {
          err.textContent = ev.message;
          err.classList.toggle("hidden", ev.ok);
        }
        if (!ev.ok && !firstMissingEl) firstMissingEl = card;
      });

      const alertEl = document.getElementById("step-alert");
      if (firstMissingEl) {
        alertEl.textContent =
          `Mohon pastikan setiap tahap proyek berjumlah ${totalPts} poin dan tidak dibagi sama rata sebelum melanjutkan.`;
        alertEl.classList.remove("hidden");
        firstMissingEl.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      goToStep(currentStepIndex + 1);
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
          jenis: "Profil Kasus (Rubrik)",
          nama: `${s.vignette.id} — ${s.vignette.name}`,
          ok
        });
      } else if (s.type === "vignette_csa") {
        const ok = isVigCsaAllComplete(cls);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          jenis: "Profil Kasus (Distribusi Poin)",
          nama: `Pembagian ${getVigCsaTotalPoints(cls)} Poin (K1–K${getVignetteClusters(cls).length})`,
          ok
        });
      } else if (s.type === "vignette_mfdpm") {
        const ok = isVigMfdpmPairComplete(s.pairId, cls);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          jenis: "Profil Kasus (Perbandingan)",
          nama: `${s.pair.leftName} vs. ${s.pair.rightName}`,
          ok
        });
      } else if (s.type === "peer") {
        const ok = isPeerComplete(s.targetId, cls, s.indexInPhase, s.totalInPhase);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          jenis: "Rekan",
          nama: s.peerName,
          ok
        });
      } else if (s.type === "self") {
        const ok = isTargetScoresComplete(s.targetId, cls);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          jenis: "Diri Sendiri",
          nama: state.raterName,
          ok
        });
      } else if (s.type === "mfdpm") {
        const ok = isMfdpmPairComplete(s.pairId, cls, s.indexInPhase, s.totalInPhase);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          jenis: "Perbandingan",
          nama: `${s.pair.left} vs. ${s.pair.right}`,
          ok
        });
      } else if (s.type === "csa") {
        const ok = isCsaAllComplete(cls);
        if (!ok) allComplete = false;
        rows.push({
          idx,
          jenis: "Distribusi Poin",
          nama: `Pembagian ${getCsaTotalPoints(cls)} Poin (${getItemRangeText(cls)})`,
          ok
        });
      }
    });

    const tableRowsHtml = rows
      .map(
        (r) => `
          <tr>
            <td><strong>${escapeHtml(r.nama)}</strong></td>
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

        <div class="context-box">
          <strong>Kelas:</strong> ${escapeHtml(cls ? cls.label : "-")}<br />
          <strong>Kelompok:</strong> ${escapeHtml(state.groupId)}<br />
          <strong>Penilai:</strong> ${escapeHtml(state.raterName)}
          ${state.userEmail ? `<br /><strong>Email:</strong> ${escapeHtml(state.userEmail)}` : ""}
          ${state.startedAt ? `<br /><strong>Waktu Mulai:</strong> ${escapeHtml(formatLocalDateTime(state.startedAt))}` : ""}
        </div>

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

        <div class="context-box" style="margin-top: 0.75rem;">
          <strong>Status Persetujuan Etik Riset:</strong>
          ${
            state.researchConsent === "Ya"
              ? "Anda <strong>menyetujui</strong> data teranonim Anda digunakan untuk penelitian psikometrika."
              : "Anda memilih <strong>tidak menyetujui</strong> penggunaan untuk riset (hanya untuk evaluasi mata kuliah)."
          }
          <div style="margin-top: 0.45rem;">
            <button type="button" id="btn-toggle-research-consent" class="btn btn-secondary btn-small" ${isSubmitting ? "disabled" : ""}>
              ${state.researchConsent === "Ya" ? "Ubah ke: Tidak Setuju" : "Ubah ke: Setuju"}
            </button>
          </div>
        </div>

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

    const btnToggleConsent = document.getElementById("btn-toggle-research-consent");
    if (btnToggleConsent) {
      btnToggleConsent.addEventListener("click", () => {
        if (isSubmitting) return;
        state.researchConsent = state.researchConsent === "Ya" ? "Tidak" : "Ya";
        saveDraft();
        renderReviewStep();
      });
    }

    const taFeedback = document.getElementById("input-course-feedback");
    if (taFeedback) {
      taFeedback.addEventListener("input", (e) => {
        state.courseFeedback = e.target.value;
        saveDraft();
      });
    }

    appRoot.querySelectorAll("[data-ac2-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const catY = Number(btn.dataset.ac2Cat);
        setAcChoice("ac2", catY);
        const card = document.getElementById("mfdpm-card-ac2");
        if (card) {
          card.classList.remove("item-invalid");
          const err = document.getElementById("mfdpm-err-ac2");
          if (err) err.classList.add("hidden");
          card.querySelectorAll("[data-ac2-cat]").forEach((b) => {
            const sel = Number(b.dataset.ac2Cat) === catY;
            b.classList.toggle("selected", sel);
            b.setAttribute("aria-pressed", sel ? "true" : "false");
          });
        }
      });
    });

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
      const vigClusters = getVignetteClusters(cls);
      state.vignetteMfdpmPairs.forEach((pair) => {
        vigClusters.forEach((dim) => {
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
      const vigClusters = getVignetteClusters(cls);
      const vigTotalPts = getVigCsaTotalPoints(cls);
      vigClusters.forEach((cl) => {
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

        <h3>Ringkasan Pengiriman</h3>
        <div class="context-box">
          <strong>Kelas:</strong> ${escapeHtml(p.classLabel)}<br />
          <strong>Kelompok:</strong> ${escapeHtml(p.kelompok)}<br />
          <strong>Penilai:</strong> ${escapeHtml(p.penilai)}<br />
          ${rec.email ? `<strong>Email:</strong> ${escapeHtml(rec.email)}<br />` : ""}
          <strong>Jumlah Data Tercatat:</strong> ${p.rows.length} bagian (3 Profil Kasus + ${p.diagnostics.length} Rekan + 1 Diri Sendiri)${
            Array.isArray(p.mfdpm) && p.mfdpm.length > 0
              ? ` + ${p.mfdpm.length} perbandingan berpasangan`
              : ""
          }${
            Array.isArray(p.csa) && p.csa.length > 0
              ? ` + ${p.csa.length} entri distribusi poin`
              : ""
          }<br />
          <strong>Waktu Mulai:</strong> ${escapeHtml(rec.startedAt)}<br />
          <strong>Waktu Tercatat:</strong> ${escapeHtml(rec.timestamp)}<br />
          <strong>Durasi Pengisian:</strong> ${escapeHtml(formatDuration(rec.durasiDetik))}
          ${rec.submissionId ? `<br /><strong>ID Kiriman:</strong> <code>${escapeHtml(rec.submissionId)}</code>` : ""}
        </div>

        <p class="card-lead" style="margin-bottom: 0.5rem;">
          ${
            isPreview
              ? "Anda dapat mengunduh salinan ringkasan lokal (JSON) atau mengulang uji coba pratinjau."
              : "Anda dapat menutup halaman ini sekarang."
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
