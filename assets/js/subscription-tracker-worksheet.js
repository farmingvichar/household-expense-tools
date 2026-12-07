(() => {
  "use strict";

  const STORAGE_KEY = "sat_subscription_tracker_v1";

  const VALID_MODES = ["audit", "calendar"];
  const VALID_PAPERS = ["letter", "a4"];
  const VALID_CURRENCIES = ["$", "C$", "£", "A$", "€", "₹", "¥"];
  const VALID_CATEGORIES = [
    "Streaming",
    "Software & Cloud",
    "Fitness & Health",
    "Delivery & Shopping",
    "News & Gaming",
    "Utilities & Telecom",
    "Other"
  ];
  const VALID_CYCLES = [
    "Weekly",
    "Bi-Weekly",
    "Monthly",
    "Quarterly",
    "Semi-Annual",
    "Yearly"
  ];
  const VALID_ACTIONS = ["Keep", "Review", "Cancel"];
  const VALID_RENEWAL_TYPES = ["Auto-Renew", "Manual"];

  const CYCLE_SHORT_LABEL = {
    Weekly: "wk",
    "Bi-Weekly": "2 wks",
    Monthly: "mo",
    Quarterly: "qtr",
    "Semi-Annual": "6 mo",
    Yearly: "yr"
  };

  const MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
  ];

  const MONTH_SHORT = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec"
  ];

  const CURRENCY_CODE_MAP = {
    $: "USD",
    "C$": "CAD",
    "£": "GBP",
    "A$": "AUD",
    "€": "EUR",
    "₹": "INR",
    "¥": "JPY"
  };

  const PDF_CURRENCY_MAP = {
    $: "$",
    "C$": "C$",
    "£": "£",
    "A$": "A$",
    "€": "EUR ",
    "₹": "INR ",
    "¥": "JPY "
  };

  const BLANK_ROW_COUNT = 8;

  let idCounter = 1;

  function nextId(prefix) {
    idCounter += 1;
    return prefix + "_" + Date.now().toString(36) + "_" + idCounter;
  }

  const round2 = (n) => {
    const val = Number(n);
    if (!Number.isFinite(val)) {
      return 0;
    }
    const rounded = Math.round(val * 100) / 100;
    return Object.is(rounded, -0) ? 0 : rounded;
  };

  function createDefaultState() {
    return {
      mode: "audit",
      paper: "letter",
      currency: "$",
      title: "Household Subscription & Recurring Bills Audit",
      subtitle: "Q1 2027 Review",
      subscriptions: [
        {
          id: nextId("sub"),
          name: "Streaming Bundle",
          category: "Streaming",
          cycle: "Monthly",
          cost: "17.99",
          day: "5",
          action: "Keep"
        },
        {
          id: nextId("sub"),
          name: "Cloud Storage",
          category: "Software & Cloud",
          cycle: "Monthly",
          cost: "2.99",
          day: "12",
          action: "Keep"
        },
        {
          id: nextId("sub"),
          name: "Unused Gym App",
          category: "Fitness & Health",
          cycle: "Monthly",
          cost: "14.99",
          day: "15",
          action: "Cancel"
        },
        {
          id: nextId("sub"),
          name: "Delivery Pass",
          category: "Delivery & Shopping",
          cycle: "Monthly",
          cost: "9.99",
          day: "20",
          action: "Review"
        },
        {
          id: nextId("sub"),
          name: "Warehouse Club",
          category: "Delivery & Shopping",
          cycle: "Yearly",
          cost: "65.00",
          day: "1",
          action: "Keep"
        }
      ],
      renewals: [
        {
          id: nextId("ren"),
          month: 1,
          day: "15",
          name: "Cloud Backup Plan",
          cost: "59.99",
          type: "Auto-Renew"
        },
        {
          id: nextId("ren"),
          month: 4,
          day: "10",
          name: "Auto Insurance Annual",
          cost: "840.00",
          type: "Manual"
        },
        {
          id: nextId("ren"),
          month: 8,
          day: "22",
          name: "Prime / Shopping Membership",
          cost: "139.00",
          type: "Auto-Renew"
        },
        {
          id: nextId("ren"),
          month: 11,
          day: "5",
          name: "Antivirus & VPN Suite",
          cost: "49.99",
          type: "Auto-Renew"
        }
      ],
      notes: ""
    };
  }

  function parseNonNegative(rawValue) {
    if (rawValue === null || rawValue === undefined) {
      return 0;
    }
    const cleaned = String(rawValue).replace(/,/g, "").trim();
    if (!cleaned) {
      return 0;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 0;
    }
    return round2(parsed);
  }

  function parsePlainCostString(rawValue) {
    if (rawValue === null || rawValue === undefined) {
      return "";
    }
    const cleaned = String(rawValue).replace(/,/g, "").trim();
    if (!cleaned) {
      return "";
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return "";
    }
    return cleaned;
  }

  function sanitizeDayString(rawValue) {
    if (rawValue === null || rawValue === undefined) {
      return "";
    }
    const cleaned = String(rawValue).replace(/[^0-9]/g, "").trim();
    if (!cleaned) {
      return "";
    }
    const num = parseInt(cleaned, 10);
    if (!Number.isFinite(num) || num < 1) {
      return "1";
    }
    if (num > 31) {
      return "31";
    }
    return String(num);
  }

  function formatDayOrdinal(dayStr) {
    const clean = sanitizeDayString(dayStr);
    if (!clean) {
      return "";
    }
    const d = parseInt(clean, 10);
    const mod100 = d % 100;
    let suffix = "th";
    if (mod100 < 11 || mod100 > 13) {
      const mod10 = d % 10;
      if (mod10 === 1) suffix = "st";
      else if (mod10 === 2) suffix = "nd";
      else if (mod10 === 3) suffix = "rd";
    }
    return d + suffix;
  }

  function formatMoney(num, symbol, forPdf) {
    const safe = round2(num);
    const isYen = symbol === "¥";
    const prefix = forPdf ? (PDF_CURRENCY_MAP[symbol] || "$") : (symbol || "$");
    const sign = safe < 0 ? "-" : "";
    const absVal = Math.abs(safe);

    if (isYen) {
      return sign + prefix + Math.round(absVal).toLocaleString("en-US");
    }
    return (
      sign +
      prefix +
      absVal.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    );
  }

  function sanitizePdfText(str) {
    return String(str || "")
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2022/g, "-")
      .replace(/\u00D7/g, "x")
      .replace(/\u00A0/g, " ");
  }

  function sanitizeFilename(title, fallback) {
    const base = String(title || "")
      .trim()
      .replace(/[^a-zA-Z0-9\s-_]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    return (base || fallback) + ".pdf";
  }

  function normalizeCycleCosts(cost, cycle) {
    const c = parseNonNegative(cost);
    let monthly = 0;
    let annual = 0;

    switch (cycle) {
      case "Weekly":
        annual = round2(c * 52);
        monthly = round2((c * 52) / 12);
        break;
      case "Bi-Weekly":
        annual = round2(c * 26);
        monthly = round2((c * 26) / 12);
        break;
      case "Quarterly":
        monthly = round2(c / 3);
        annual = round2(c * 4);
        break;
      case "Semi-Annual":
        monthly = round2(c / 6);
        annual = round2(c * 2);
        break;
      case "Yearly":
        monthly = round2(c / 12);
        annual = round2(c);
        break;
      case "Monthly":
      default:
        monthly = round2(c);
        annual = round2(c * 12);
        break;
    }

    return { monthly, annual };
  }

  function normalizeState(parsed) {
    if (!parsed || typeof parsed !== "object") {
      return createDefaultState();
    }

    let subscriptions = [];
    if (Array.isArray(parsed.subscriptions)) {
      subscriptions = parsed.subscriptions.map((entry) => {
        const safe = entry && typeof entry === "object" ? entry : {};
        return {
          id: typeof safe.id === "string" && safe.id ? safe.id : nextId("sub"),
          name: typeof safe.name === "string" ? safe.name.slice(0, 40) : "",
          category: VALID_CATEGORIES.includes(safe.category) ? safe.category : "Streaming",
          cycle: VALID_CYCLES.includes(safe.cycle) ? safe.cycle : "Monthly",
          cost: parsePlainCostString(safe.cost),
          day: sanitizeDayString(safe.day),
          action: VALID_ACTIONS.includes(safe.action) ? safe.action : "Keep"
        };
      });
    }

    let renewals = [];
    if (Array.isArray(parsed.renewals)) {
      renewals = parsed.renewals.map((entry) => {
        const safe = entry && typeof entry === "object" ? entry : {};
        const monthInt = parseInt(safe.month, 10);
        return {
          id: typeof safe.id === "string" && safe.id ? safe.id : nextId("ren"),
          month: Number.isInteger(monthInt) && monthInt >= 1 && monthInt <= 12 ? monthInt : 1,
          day: sanitizeDayString(safe.day),
          name: typeof safe.name === "string" ? safe.name.slice(0, 40) : "",
          cost: parsePlainCostString(safe.cost),
          type: VALID_RENEWAL_TYPES.includes(safe.type) ? safe.type : "Auto-Renew"
        };
      });
    }

    return {
      mode: VALID_MODES.includes(parsed.mode) ? parsed.mode : "audit",
      paper: VALID_PAPERS.includes(parsed.paper) ? parsed.paper : "letter",
      currency: VALID_CURRENCIES.includes(parsed.currency) ? parsed.currency : "$",
      title:
        typeof parsed.title === "string"
          ? parsed.title.slice(0, 64)
          : "Household Subscription & Recurring Bills Audit",
      subtitle: typeof parsed.subtitle === "string" ? parsed.subtitle.slice(0, 32) : "",
      subscriptions,
      renewals,
      notes: typeof parsed.notes === "string" ? parsed.notes.slice(0, 240) : ""
    };
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return createDefaultState();
      }
      return normalizeState(JSON.parse(raw));
    } catch (_err) {
      return createDefaultState();
    }
  }

  function saveState(state) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Safely ignore private browsing or storage quota errors
    }
  }

  // ------------------------------------------------------------------------
  // Mode A: Active Subscriptions Audit Model
  // ------------------------------------------------------------------------
  function computeAuditModel(state) {
    let totalMonthly = 0;
    let totalAnnual = 0;
    let cancelSavings = 0;
    let reviewSpend = 0;
    let cancelCount = 0;
    let reviewCount = 0;

    const rows = state.subscriptions.map((entry) => {
      const costNum = parseNonNegative(entry.cost);
      const norm = normalizeCycleCosts(costNum, entry.cycle);

      totalMonthly = round2(totalMonthly + norm.monthly);
      totalAnnual = round2(totalAnnual + norm.annual);

      if (entry.action === "Cancel") {
        cancelSavings = round2(cancelSavings + norm.annual);
        cancelCount += 1;
      } else if (entry.action === "Review") {
        reviewSpend = round2(reviewSpend + norm.annual);
        reviewCount += 1;
      }

      return {
        id: entry.id,
        name: String(entry.name || "").trim(),
        category: entry.category,
        cycle: entry.cycle,
        cost: costNum,
        hasCost: String(entry.cost || "").trim() !== "",
        day: sanitizeDayString(entry.day),
        action: entry.action,
        monthly: norm.monthly,
        annual: norm.annual
      };
    });

    const newAnnualSpend = round2(Math.max(0, totalAnnual - cancelSavings));

    return {
      rows,
      isBlank: rows.length === 0,
      activeCount: rows.length,
      totalMonthly,
      totalAnnual,
      cancelSavings,
      reviewSpend,
      cancelCount,
      reviewCount,
      newAnnualSpend
    };
  }

  // ------------------------------------------------------------------------
  // Mode B: 12-Month Annual Renewals Calendar Model (Sorted Jan–Dec)
  // ------------------------------------------------------------------------
  function computeCalendarModel(state) {
    const monthlyTotals = Array.from({ length: 12 }, () => 0);
    let totalAnnual = 0;
    let autoTotal = 0;
    let manualTotal = 0;

    const rows = state.renewals
      .map((entry, originalIndex) => {
        const month =
          Number.isInteger(entry.month) && entry.month >= 1 && entry.month <= 12
            ? entry.month
            : 1;
        const dayStr = sanitizeDayString(entry.day);
        const daySort = dayStr ? parseInt(dayStr, 10) : 99;
        const costNum = parseNonNegative(entry.cost);

        totalAnnual = round2(totalAnnual + costNum);
        monthlyTotals[month - 1] = round2(monthlyTotals[month - 1] + costNum);

        if (entry.type === "Manual") {
          manualTotal = round2(manualTotal + costNum);
        } else {
          autoTotal = round2(autoTotal + costNum);
        }

        return {
          id: entry.id,
          month,
          monthName: MONTH_NAMES[month - 1],
          monthShort: MONTH_SHORT[month - 1],
          day: dayStr,
          daySort,
          originalIndex,
          name: String(entry.name || "").trim(),
          cost: costNum,
          hasCost: String(entry.cost || "").trim() !== "",
          type: entry.type
        };
      })
      .sort((a, b) => {
        if (a.month !== b.month) return a.month - b.month;
        if (a.daySort !== b.daySort) return a.daySort - b.daySort;
        return a.originalIndex - b.originalIndex;
      });

    let peakIndex = -1;
    let peakAmount = 0;
    for (let i = 0; i < 12; i += 1) {
      if (monthlyTotals[i] > peakAmount) {
        peakAmount = monthlyTotals[i];
        peakIndex = i;
      }
    }

    return {
      rows,
      isBlank: rows.length === 0,
      count: rows.length,
      monthlyTotals,
      totalAnnual,
      autoTotal,
      manualTotal,
      peakIndex,
      peakMonthName: peakIndex >= 0 ? MONTH_NAMES[peakIndex] : "None",
      peakMonthShort: peakIndex >= 0 ? MONTH_SHORT[peakIndex] : "None",
      peakAmount
    };
  }

  // ------------------------------------------------------------------------
  // Main Initializer
  // ------------------------------------------------------------------------
  function initSubscriptionTracker() {
    const shell = document.getElementById("sat-shell");
    if (!shell) {
      return;
    }

    const el = {
      shell,
      tabModeA: document.getElementById("sat-tab-mode-a"),
      tabModeB: document.getElementById("sat-tab-mode-b"),
      panelModeA: document.getElementById("sat-panel-mode-a"),
      panelModeB: document.getElementById("sat-panel-mode-b"),
      paperSizeGroup: document.getElementById("sat-paper-size"),
      paperLetterBtn: document.getElementById("sat-paper-letter"),
      paperA4Btn: document.getElementById("sat-paper-a4"),
      currencySelect: document.getElementById("sat-currency"),
      form: document.getElementById("sat-form"),
      titleInput: document.getElementById("sat-sheet-title"),
      subtitleInput: document.getElementById("sat-sheet-subtitle"),
      addSubBtn: document.getElementById("sat-add-sub-btn"),
      modeAList: document.getElementById("sat-mode-a-list"),
      modeARowTpl: document.getElementById("sat-mode-a-row-tpl"),
      addRenewalBtn: document.getElementById("sat-add-renewal-btn"),
      modeBList: document.getElementById("sat-mode-b-list"),
      modeBRowTpl: document.getElementById("sat-mode-b-row-tpl"),
      notesInput: document.getElementById("sat-notes"),
      sumLabel1: document.getElementById("sat-sum-label-1"),
      sumVal1: document.getElementById("sat-sum-val-1"),
      sumLabel2: document.getElementById("sat-sum-label-2"),
      sumVal2: document.getElementById("sat-sum-val-2"),
      sumLabel3: document.getElementById("sat-sum-label-3"),
      sumVal3: document.getElementById("sat-sum-val-3"),
      sumLabel4: document.getElementById("sat-sum-label-4"),
      sumVal4: document.getElementById("sat-sum-val-4"),
      sumMetaText: document.getElementById("sat-sum-meta-text"),
      downloadBtn: document.getElementById("sat-download-pdf-btn"),
      clearBtn: document.getElementById("sat-clear-btn"),
      resetBtn: document.getElementById("sat-reset-btn"),
      statusBox: document.getElementById("sat-status"),
      previewMeta: document.getElementById("sat-preview-meta"),
      paperSheet: document.getElementById("sat-paper-sheet"),
      sheetTitleOut: document.getElementById("sat-sheet-title-out"),
      sheetSubtitleOut: document.getElementById("sat-sheet-subtitle-out"),
      sheetDateOut: document.getElementById("sat-sheet-date-out"),
      sheetAMonthly: document.getElementById("sat-sheet-a-monthly"),
      sheetAAnnual: document.getElementById("sat-sheet-a-annual"),
      sheetASavings: document.getElementById("sat-sheet-a-savings"),
      sheetARevised: document.getElementById("sat-sheet-a-revised"),
      sheetAMetaText: document.getElementById("sat-sheet-a-meta-text"),
      sheetATbody: document.getElementById("sat-sheet-a-tbody"),
      sheetAFootMonthly: document.getElementById("sat-sheet-a-foot-monthly"),
      sheetAFootAnnual: document.getElementById("sat-sheet-a-foot-annual"),
      sheetAFootSavings: document.getElementById("sat-sheet-a-foot-savings"),
      sheetBTotal: document.getElementById("sat-sheet-b-total"),
      sheetBAuto: document.getElementById("sat-sheet-b-auto"),
      sheetBManual: document.getElementById("sat-sheet-b-manual"),
      sheetBPeak: document.getElementById("sat-sheet-b-peak"),
      sheetBMonthStrip: document.getElementById("sat-sheet-b-month-strip"),
      sheetBTbody: document.getElementById("sat-sheet-b-tbody"),
      sheetBFootTotal: document.getElementById("sat-sheet-b-foot-total"),
      sheetBFootCount: document.getElementById("sat-sheet-b-foot-count"),
      sheetNotesContent: document.getElementById("sat-sheet-notes-content"),
      mobilePreviewBtn: document.getElementById("sat-mobile-preview-btn"),
      mobileDownloadBtn: document.getElementById("sat-mobile-download-btn"),
      modal: document.getElementById("sat-preview-modal"),
      modalZoomStage: document.getElementById("sat-modal-zoom-stage"),
      modalSheetHost: document.getElementById("sat-modal-sheet-host"),
      closeModalBtn: document.getElementById("sat-close-modal-btn"),
      modalDownloadBtn: document.getElementById("sat-modal-download-btn"),
      zoomOutBtn: document.getElementById("sat-zoom-out"),
      zoomInBtn: document.getElementById("sat-zoom-in"),
      zoomLevelOut: document.getElementById("sat-zoom-level")
    };

    const desktopPaperStage = el.paperSheet ? el.paperSheet.parentElement : null;
    let state = loadState();
    let modalZoom = 1;
    let lastFocusedBeforeModal = null;
    let debounceTimer = null;
    let rafHandle = null;
    const downloadFeedbackTimers = new WeakMap();

    function setStatus(message) {
      if (el.statusBox) {
        el.statusBox.textContent = message;
      }
    }

    function createEmptyHint(text) {
      const p = document.createElement("p");
      p.className = "hbw-micro-note";
      p.style.padding = "0.5rem 0.25rem";
      p.style.margin = "0";
      p.textContent = text;
      return p;
    }

    function safeSelectOnDesktop(input) {
      if (
        !input ||
        !input.value ||
        !window.matchMedia ||
        !window.matchMedia("(pointer: fine)").matches
      ) {
        return;
      }
      window.requestAnimationFrame(() => {
        if (document.activeElement === input && typeof input.select === "function") {
          try {
            input.select();
          } catch (_err) {
            // Safely ignore selection restrictions on numeric inputs
          }
        }
      });
    }

    function createCheckBoxSpan() {
      const box = document.createElement("span");
      box.className = "sat-check-box";
      box.setAttribute("aria-hidden", "true");
      return box;
    }

    // ----------------------------------------------------------------------
    // Batch Form Row Renderers (DocumentFragment — Single Paint)
    // ----------------------------------------------------------------------
    function renderModeARows() {
      if (!el.modeAList || !el.modeARowTpl) {
        return;
      }
      el.modeAList.innerHTML = "";
      if (state.subscriptions.length === 0) {
        el.modeAList.appendChild(
          createEmptyHint(
            "No subscriptions listed. Click + Add Subscription to build your audit, or download a blank printable sheet."
          )
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.subscriptions.forEach((entry) => {
        const clone = el.modeARowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".sat-sub-row");
        const nameInput = clone.querySelector(".sat-sub-name");
        const categorySel = clone.querySelector(".sat-sub-category");
        const cycleSel = clone.querySelector(".sat-sub-cycle");
        const costInput = clone.querySelector(".sat-sub-cost");
        const dayInput = clone.querySelector(".sat-sub-day");
        const actionSel = clone.querySelector(".sat-sub-action");
        const pillOut = clone.querySelector(".sat-sub-annual-pill");

        rowEl.dataset.rowId = entry.id;
        nameInput.value = entry.name;
        categorySel.value = entry.category;
        cycleSel.value = entry.cycle;
        costInput.value = entry.cost;
        dayInput.value = entry.day;
        actionSel.value = entry.action;

        if (pillOut) {
          const norm = normalizeCycleCosts(entry.cost, entry.cycle);
          pillOut.textContent = formatMoney(norm.annual, state.currency, false) + " / yr";
        }

        frag.appendChild(clone);
      });

      el.modeAList.appendChild(frag);
    }

    function renderModeBRows() {
      if (!el.modeBList || !el.modeBRowTpl) {
        return;
      }
      el.modeBList.innerHTML = "";
      if (state.renewals.length === 0) {
        el.modeBList.appendChild(
          createEmptyHint(
            "No annual renewals listed. Click + Add Annual Renewal to schedule yearly charges, or download a blank calendar."
          )
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.renewals.forEach((entry) => {
        const clone = el.modeBRowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".sat-ren-row");
        const nameInput = clone.querySelector(".sat-ren-name");
        const monthSel = clone.querySelector(".sat-ren-month");
        const dayInput = clone.querySelector(".sat-ren-day");
        const costInput = clone.querySelector(".sat-ren-cost");
        const typeSel = clone.querySelector(".sat-ren-type");

        rowEl.dataset.rowId = entry.id;
        nameInput.value = entry.name;
        monthSel.value = String(entry.month);
        dayInput.value = entry.day;
        costInput.value = entry.cost;
        typeSel.value = entry.type;

        frag.appendChild(clone);
      });

      el.modeBList.appendChild(frag);
    }

    function syncControlsFromState() {
      el.shell.setAttribute("data-mode", state.mode);
      if (el.paperSheet) {
        el.paperSheet.setAttribute("data-sheet-mode", state.mode);
        el.paperSheet.setAttribute("data-paper", state.paper);
      }

      const isAudit = state.mode === "audit";
      if (el.tabModeA) {
        el.tabModeA.classList.toggle("is-active", isAudit);
        el.tabModeA.setAttribute("aria-selected", String(isAudit));
      }
      if (el.tabModeB) {
        el.tabModeB.classList.toggle("is-active", !isAudit);
        el.tabModeB.setAttribute("aria-selected", String(!isAudit));
      }

      const isLetter = state.paper === "letter";
      if (el.paperLetterBtn) {
        el.paperLetterBtn.classList.toggle("is-active", isLetter);
        el.paperLetterBtn.setAttribute("aria-checked", String(isLetter));
      }
      if (el.paperA4Btn) {
        el.paperA4Btn.classList.toggle("is-active", !isLetter);
        el.paperA4Btn.setAttribute("aria-checked", String(!isLetter));
      }

      if (el.previewMeta) {
        el.previewMeta.textContent = (isLetter ? "US Letter" : "A4") + " \u2022 Ink-Saver B&W";
      }
      if (el.currencySelect) {
        el.currencySelect.value = state.currency;
      }
      if (el.titleInput) {
        el.titleInput.value = state.title;
      }
      if (el.subtitleInput) {
        el.subtitleInput.value = state.subtitle;
      }
      if (el.notesInput) {
        el.notesInput.value = state.notes;
      }
    }

    function updateModeARowPills(audit, sym) {
      if (!el.modeAList) {
        return;
      }
      audit.rows.forEach((row) => {
        const domRow = el.modeAList.querySelector('[data-row-id="' + row.id + '"]');
        if (!domRow) {
          return;
        }
        const pillOut = domRow.querySelector(".sat-sub-annual-pill");
        if (pillOut) {
          pillOut.textContent = formatMoney(row.annual, sym, false) + " / yr";
        }
      });
    }

    function buildAuditMetaLine(audit, sym, forPdf) {
      const sep = forPdf ? " - " : " \u2022 ";
      if (audit.isBlank) {
        return "Blank audit worksheet ready for handwritten entries.";
      }
      const svcLabel = audit.activeCount + (audit.activeCount === 1 ? " active service" : " active services");
      const reviewPart = "Review flagged: " + formatMoney(audit.reviewSpend, sym, forPdf) + "/yr";
      if (audit.cancelCount > 0) {
        return (
          svcLabel +
          sep +
          audit.cancelCount +
          " marked Cancel" +
          sep +
          reviewPart
        );
      }
      return svcLabel + sep + reviewPart;
    }

    // ----------------------------------------------------------------------
    // Single Live Preview & Summary Renderer
    // ----------------------------------------------------------------------
    function updateOutputs() {
      const sym = state.currency;
      const currencyCode = CURRENCY_CODE_MAP[sym] || "USD";
      const paperLabel = state.paper === "a4" ? "A4" : "US Letter";
      const audit = computeAuditModel(state);
      const cal = computeCalendarModel(state);

      updateModeARowPills(audit, sym);

      // 1. Left Builder Context-Aware Summary Card
      if (state.mode === "audit") {
        if (el.sumLabel1) el.sumLabel1.textContent = "Monthly Equivalent";
        if (el.sumVal1) el.sumVal1.textContent = formatMoney(audit.totalMonthly, sym, false);
        if (el.sumLabel2) el.sumLabel2.textContent = "Total Annual Spend";
        if (el.sumVal2) el.sumVal2.textContent = formatMoney(audit.totalAnnual, sym, false);
        if (el.sumLabel3) el.sumLabel3.textContent = "Cancel Savings / Yr";
        if (el.sumVal3) el.sumVal3.textContent = formatMoney(audit.cancelSavings, sym, false);
        if (el.sumLabel4) el.sumLabel4.textContent = "New Annual Spend";
        if (el.sumVal4) el.sumVal4.textContent = formatMoney(audit.newAnnualSpend, sym, false);
        if (el.sumMetaText) {
          el.sumMetaText.textContent = buildAuditMetaLine(audit, sym, false);
        }
      } else {
        if (el.sumLabel1) el.sumLabel1.textContent = "Total Annual Renewals";
        if (el.sumVal1) el.sumVal1.textContent = formatMoney(cal.totalAnnual, sym, false);
        if (el.sumLabel2) el.sumLabel2.textContent = "Auto-Renew Total";
        if (el.sumVal2) el.sumVal2.textContent = formatMoney(cal.autoTotal, sym, false);
        if (el.sumLabel3) el.sumLabel3.textContent = "Manual-Renew Total";
        if (el.sumVal3) el.sumVal3.textContent = formatMoney(cal.manualTotal, sym, false);
        if (el.sumLabel4) el.sumLabel4.textContent = "Peak Spend Month";
        if (el.sumVal4) {
          el.sumVal4.textContent =
            cal.peakIndex >= 0
              ? cal.peakMonthName + " (" + formatMoney(cal.peakAmount, sym, false) + ")"
              : "None";
        }
        if (el.sumMetaText) {
          el.sumMetaText.textContent = cal.isBlank
            ? "Blank 12-month renewals sheet ready for handwritten entries."
            : cal.count +
              (cal.count === 1 ? " scheduled annual renewal" : " scheduled annual renewals") +
              " \u2022 Sorted Jan\u2013Dec";
        }
      }

      // 2. Shared Sheet Header
      const displayTitle =
        state.title.trim() ||
        (state.mode === "calendar"
          ? "12-Month Annual Renewals Calendar"
          : "Household Subscription & Recurring Bills Audit");
      const modeName =
        state.mode === "calendar" ? "12-Month Annual Renewals" : "Active Subscriptions Audit";

      if (el.sheetTitleOut) {
        el.sheetTitleOut.textContent = displayTitle;
      }
      if (el.sheetSubtitleOut) {
        el.sheetSubtitleOut.textContent = modeName + " \u2022 " + currencyCode + " \u2022 " + paperLabel;
      }
      if (el.sheetDateOut) {
        el.sheetDateOut.textContent = state.subtitle.trim() || "____________";
      }

      // 3. Mode A Paper Preview
      if (el.sheetAMonthly) {
        el.sheetAMonthly.textContent = audit.isBlank ? "\u00A0" : formatMoney(audit.totalMonthly, sym, false);
      }
      if (el.sheetAAnnual) {
        el.sheetAAnnual.textContent = audit.isBlank ? "\u00A0" : formatMoney(audit.totalAnnual, sym, false);
      }
      if (el.sheetASavings) {
        el.sheetASavings.textContent = audit.isBlank ? "\u00A0" : formatMoney(audit.cancelSavings, sym, false);
      }
      if (el.sheetARevised) {
        el.sheetARevised.textContent = audit.isBlank ? "\u00A0" : formatMoney(audit.newAnnualSpend, sym, false);
      }
      if (el.sheetAMetaText) {
        el.sheetAMetaText.textContent = buildAuditMetaLine(audit, sym, false);
      }

      if (el.sheetATbody) {
        el.sheetATbody.innerHTML = "";
        const frag = document.createDocumentFragment();

        if (audit.isBlank) {
          for (let i = 0; i < BLANK_ROW_COUNT; i += 1) {
            const tr = document.createElement("tr");
            for (let c = 0; c < 5; c += 1) {
              const td = document.createElement("td");
              if (c === 2 || c === 3) td.className = "hbw-num-cell";
              if (c === 4) td.className = "sat-center-cell";
              td.innerHTML = "&nbsp;";
              tr.appendChild(td);
            }
            const tdChk = document.createElement("td");
            tdChk.className = "sat-check-cell";
            tdChk.appendChild(createCheckBoxSpan());
            tr.appendChild(tdChk);
            frag.appendChild(tr);
          }
        } else {
          audit.rows.forEach((row) => {
            const tr = document.createElement("tr");

            const tdService = document.createElement("td");
            const strongName = document.createElement("strong");
            strongName.textContent = row.name || "(Untitled service)";
            tdService.appendChild(strongName);

            const metaSpan = document.createElement("span");
            metaSpan.className = "sat-sub-detail-meta";
            const duePart = row.day ? " \u2022 Due " + formatDayOrdinal(row.day) : "";
            metaSpan.textContent = row.category + duePart;
            tdService.appendChild(metaSpan);

            const tdCycle = document.createElement("td");
            const shortCycle = CYCLE_SHORT_LABEL[row.cycle] || "mo";
            tdCycle.textContent =
              formatMoney(row.hasCost ? row.cost : 0, sym, false) + " / " + shortCycle;

            const tdMonthly = document.createElement("td");
            tdMonthly.className = "hbw-num-cell";
            tdMonthly.textContent = formatMoney(row.monthly, sym, false);

            const tdAnnual = document.createElement("td");
            tdAnnual.className = "hbw-num-cell";
            tdAnnual.textContent = formatMoney(row.annual, sym, false);

            const tdAction = document.createElement("td");
            tdAction.className = "sat-center-cell";
            const badge = document.createElement("span");
            badge.className =
              "sat-action-tag" + (row.action === "Cancel" ? " is-cancel" : "");
            badge.textContent = row.action;
            tdAction.appendChild(badge);

            const tdChk = document.createElement("td");
            tdChk.className = "sat-check-cell";
            tdChk.appendChild(createCheckBoxSpan());

            tr.appendChild(tdService);
            tr.appendChild(tdCycle);
            tr.appendChild(tdMonthly);
            tr.appendChild(tdAnnual);
            tr.appendChild(tdAction);
            tr.appendChild(tdChk);
            frag.appendChild(tr);
          });
        }

        el.sheetATbody.appendChild(frag);
      }

      if (el.sheetAFootMonthly) {
        el.sheetAFootMonthly.textContent = audit.isBlank ? "\u00A0" : formatMoney(audit.totalMonthly, sym, false);
      }
      if (el.sheetAFootAnnual) {
        el.sheetAFootAnnual.textContent = audit.isBlank ? "\u00A0" : formatMoney(audit.totalAnnual, sym, false);
      }
      if (el.sheetAFootSavings) {
        el.sheetAFootSavings.textContent = audit.isBlank
          ? "\u00A0"
          : "Save " + formatMoney(audit.cancelSavings, sym, false) + "/yr";
      }

      // 4. Mode B Paper Preview
      if (el.sheetBTotal) {
        el.sheetBTotal.textContent = cal.isBlank ? "\u00A0" : formatMoney(cal.totalAnnual, sym, false);
      }
      if (el.sheetBAuto) {
        el.sheetBAuto.textContent = cal.isBlank ? "\u00A0" : formatMoney(cal.autoTotal, sym, false);
      }
      if (el.sheetBManual) {
        el.sheetBManual.textContent = cal.isBlank ? "\u00A0" : formatMoney(cal.manualTotal, sym, false);
      }
      if (el.sheetBPeak) {
        el.sheetBPeak.textContent = cal.isBlank
          ? "\u00A0"
          : cal.peakIndex >= 0
            ? cal.peakMonthShort + " (" + formatMoney(cal.peakAmount, sym, false) + ")"
            : "None";
      }

      if (el.sheetBMonthStrip) {
        el.sheetBMonthStrip.innerHTML = "";
        const mFrag = document.createDocumentFragment();
        for (let i = 0; i < 12; i += 1) {
          const cell = document.createElement("div");
          cell.className = "sat-month-cell" + (i === cal.peakIndex && !cal.isBlank ? " is-peak" : "");
          const lbl = document.createElement("span");
          lbl.textContent = MONTH_SHORT[i];
          const val = document.createElement("strong");
          val.textContent =
            cal.isBlank || cal.monthlyTotals[i] <= 0
              ? "\u2014"
              : formatMoney(cal.monthlyTotals[i], sym, false);
          cell.appendChild(lbl);
          cell.appendChild(val);
          mFrag.appendChild(cell);
        }
        el.sheetBMonthStrip.appendChild(mFrag);
      }

      if (el.sheetBTbody) {
        el.sheetBTbody.innerHTML = "";
        const bFrag = document.createDocumentFragment();

        if (cal.isBlank) {
          for (let i = 0; i < BLANK_ROW_COUNT; i += 1) {
            const tr = document.createElement("tr");
            for (let c = 0; c < 4; c += 1) {
              const td = document.createElement("td");
              if (c === 2) td.className = "hbw-num-cell";
              if (c === 3) td.className = "sat-center-cell";
              td.innerHTML = "&nbsp;";
              tr.appendChild(td);
            }
            const tdChk = document.createElement("td");
            tdChk.className = "sat-check-cell";
            tdChk.appendChild(createCheckBoxSpan());
            tr.appendChild(tdChk);
            bFrag.appendChild(tr);
          }
        } else {
          cal.rows.forEach((row) => {
            const tr = document.createElement("tr");

            const tdDate = document.createElement("td");
            tdDate.textContent = row.day ? row.monthShort + " " + row.day : row.monthName;

            const tdService = document.createElement("td");
            tdService.textContent = row.name || "(Untitled renewal)";

            const tdCost = document.createElement("td");
            tdCost.className = "hbw-num-cell";
            tdCost.textContent = formatMoney(row.hasCost ? row.cost : 0, sym, false);

            const tdType = document.createElement("td");
            tdType.className = "sat-center-cell";
            tdType.textContent = row.type;

            const tdChk = document.createElement("td");
            tdChk.className = "sat-check-cell";
            tdChk.appendChild(createCheckBoxSpan());

            tr.appendChild(tdDate);
            tr.appendChild(tdService);
            tr.appendChild(tdCost);
            tr.appendChild(tdType);
            tr.appendChild(tdChk);
            bFrag.appendChild(tr);
          });
        }

        el.sheetBTbody.appendChild(bFrag);
      }

      if (el.sheetBFootTotal) {
        el.sheetBFootTotal.textContent = cal.isBlank ? "\u00A0" : formatMoney(cal.totalAnnual, sym, false);
      }
      if (el.sheetBFootCount) {
        el.sheetBFootCount.textContent = cal.isBlank
          ? "\u00A0"
          : cal.count + (cal.count === 1 ? " renewal" : " renewals");
      }

      // 5. Shared Notes Box
      if (el.sheetNotesContent) {
        el.sheetNotesContent.innerHTML = "";
        const trimmedNotes = state.notes.trim();
        if (trimmedNotes) {
          const p = document.createElement("p");
          p.className = "hbw-sheet-notes-text";
          p.textContent = trimmedNotes;
          el.sheetNotesContent.appendChild(p);
        } else {
          for (let i = 0; i < 3; i += 1) {
            const line = document.createElement("div");
            line.className = "hbw-note-line";
            el.sheetNotesContent.appendChild(line);
          }
        }
      }
    }

    // Debounced sync during rapid typing (120ms + requestAnimationFrame)
    function scheduleSync() {
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (rafHandle) {
          window.cancelAnimationFrame(rafHandle);
        }
        rafHandle = window.requestAnimationFrame(() => {
          rafHandle = null;
          saveState(state);
          updateOutputs();
        });
      }, 120);
    }

    function flushSync() {
      if (debounceTimer) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (rafHandle) {
        window.cancelAnimationFrame(rafHandle);
        rafHandle = null;
      }
      saveState(state);
      updateOutputs();
    }

    // ----------------------------------------------------------------------
    // Single-DOM Mobile Preview Modal Controls
    // ----------------------------------------------------------------------
    function applyModalZoom() {
      if (!el.modalZoomStage) {
        return;
      }
      el.modalZoomStage.style.transformOrigin = modalZoom < 1 ? "top center" : "top left";
      el.modalZoomStage.style.transform = "scale(" + modalZoom + ")";
      el.modalZoomStage.style.width = "100%";
      if (el.zoomLevelOut) {
        el.zoomLevelOut.textContent = Math.round(modalZoom * 100) + "%";
      }
      if (el.zoomOutBtn) {
        el.zoomOutBtn.disabled = modalZoom <= 0.75;
      }
      if (el.zoomInBtn) {
        el.zoomInBtn.disabled = modalZoom >= 1.75;
      }
    }

    function openPreviewModal() {
      lastFocusedBeforeModal = document.activeElement;
      modalZoom = 1;
      try {
        flushSync();
      } catch (err) {
        setStatus("Preview error: " + (err && err.message ? err.message : String(err)));
      }
      const modalHost = el.modalSheetHost || el.modalZoomStage;
      if (modalHost && el.paperSheet) {
        modalHost.appendChild(el.paperSheet);
      }
      if (el.modal) {
        el.modal.hidden = false;
        el.modal.style.display = "flex";
      }
      document.body.style.overflow = "hidden";
      applyModalZoom();
      if (el.closeModalBtn) {
        el.closeModalBtn.focus();
      }
    }

    function closePreviewModal() {
      if (!el.modal || el.modal.hidden) {
        return;
      }
      if (desktopPaperStage && el.paperSheet) {
        desktopPaperStage.appendChild(el.paperSheet);
      }
      el.modal.hidden = true;
      el.modal.style.display = "none";
      document.body.style.overflow = "";
      if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") {
        lastFocusedBeforeModal.focus();
      }
    }

    // ----------------------------------------------------------------------
    // Download Confirmation Feedback (1500ms)
    // ----------------------------------------------------------------------
    function flashDownloadSuccess(triggerBtn) {
      const targets = [el.downloadBtn, el.mobileDownloadBtn, el.modalDownloadBtn].filter(Boolean);
      if (triggerBtn && !targets.includes(triggerBtn)) {
        targets.push(triggerBtn);
      }

      targets.forEach((btn) => {
        if (!btn.dataset.originalLabel) {
          btn.dataset.originalLabel = btn.textContent;
        }
        if (downloadFeedbackTimers.has(btn)) {
          window.clearTimeout(downloadFeedbackTimers.get(btn));
        }
        btn.textContent = "\u2713 PDF Downloaded!";
        const timerId = window.setTimeout(() => {
          btn.textContent = btn.dataset.originalLabel;
          downloadFeedbackTimers.delete(btn);
        }, 1500);
        downloadFeedbackTimers.set(btn, timerId);
      });
    }

    // ----------------------------------------------------------------------
    // Programmatic Vector PDF Engine (Lazy jsPDF + jspdf-autotable)
    // ----------------------------------------------------------------------
    function drawFooters(doc, margin, pageWidth, pageHeight) {
      const totalPages = doc.internal.getNumberOfPages();
      const footerY = pageHeight - 8;

      for (let i = 1; i <= totalPages; i += 1) {
        doc.setPage(i);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(119, 119, 119);
        doc.text("Generated free at householdexpensetools.com", margin, footerY);
        doc.text("Page " + i + " of " + totalPages, pageWidth - margin, footerY, {
          align: "right"
        });
      }
    }

    function drawVectorCheckboxInCell(doc, cell) {
      const boxSize = 3.2;
      const bx = cell.x + (cell.width - boxSize) / 2;
      const by = cell.y + (cell.height - boxSize) / 2;
      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.rect(bx, by, boxSize, boxSize, "FD");
    }

    function drawKpiStrip(doc, items, x, y, width) {
      const boxH = 13;
      const colW = width / items.length;

      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(x, y, width, boxH, "FD");

      items.forEach((item, idx) => {
        const cellX = x + idx * colW;
        if (idx > 0) {
          doc.line(cellX, y, cellX, y + boxH);
        }
        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.6);
        doc.setTextColor(85, 85, 85);
        doc.text(sanitizePdfText(item.label).toUpperCase(), cellX + 2.2, y + 4.3);

        const valStr = sanitizePdfText(item.value);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(valStr.length > 14 ? 7.8 : 9.1);
        doc.setTextColor(17, 17, 17);
        doc.text(valStr, cellX + 2.2, y + 10.2);
      });

      return y + boxH;
    }

    function drawNotesBox(doc, notesText, finalY, margin, printableWidth, pageWidth, pageHeight) {
      const boxH = 22;
      let notesY = finalY + 6;

      if (pageHeight - finalY - 18 < 38) {
        doc.addPage();
        notesY = margin;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(17, 17, 17);
      doc.text("CANCELLATION & RENEWAL ACTION NOTES", margin, notesY + 2.5);

      const notesBoxY = notesY + 4.5;
      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, notesBoxY, printableWidth, boxH, "FD");

      const notesClean = sanitizePdfText(String(notesText || "").trim());
      if (notesClean) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.3);
        doc.setTextColor(17, 17, 17);
        const wrapped = doc.splitTextToSize(notesClean, printableWidth - 6);
        doc.text(wrapped.slice(0, 3), margin + 3, notesBoxY + 5.2);
      } else {
        doc.setDrawColor(204, 204, 204);
        doc.setLineWidth(0.2);
        const spacing = boxH / 4;
        for (let lineIdx = 1; lineIdx <= 3; lineIdx += 1) {
          const yPos = notesBoxY + lineIdx * spacing;
          doc.line(margin + 3, yPos, pageWidth - margin - 3, yPos);
        }
      }
    }

    function drawPdfHeader(doc, titleText, subtitleText, periodText, margin, pageWidth, printableWidth) {
      let cursorY = margin;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(14.5);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(titleText, printableWidth - 46).slice(0, 2);
      const extraOffset = titleLines.length > 1 ? 5.2 : 0;
      doc.text(titleLines.length ? titleLines : ["Subscription Audit Worksheet"], margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.4);
      doc.setTextColor(85, 85, 85);
      doc.text(subtitleText, margin, cursorY + 9.6 + extraOffset);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(85, 85, 85);
      doc.text("AUDIT PERIOD", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.2);
      doc.setTextColor(17, 17, 17);
      doc.text(periodText, pageWidth - margin, cursorY + 8.8, { align: "right" });

      cursorY += 12 + extraOffset;
      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      return cursorY + 3.5;
    }

    function buildModeAPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const audit = computeAuditModel(state);
      const sym = state.currency;
      const currencyCode = CURRENCY_CODE_MAP[sym] || "USD";
      const paperLabel = state.paper === "a4" ? "A4" : "US Letter";

      const displayTitle = sanitizePdfText(
        state.title.trim() || "Household Subscription & Recurring Bills Audit"
      );
      const subtitle = sanitizePdfText(
        "Active Subscriptions Audit - " + currencyCode + " - " + paperLabel
      );
      const periodStr = sanitizePdfText(state.subtitle.trim() || "____________");

      let cursorY = drawPdfHeader(
        doc,
        displayTitle,
        subtitle,
        periodStr,
        margin,
        pageWidth,
        printableWidth
      );

      // 4 KPI Summary Boxes
      cursorY = drawKpiStrip(
        doc,
        [
          {
            label: "Monthly Equivalent",
            value: audit.isBlank ? "" : formatMoney(audit.totalMonthly, sym, true)
          },
          {
            label: "Total Annual Spend",
            value: audit.isBlank ? "" : formatMoney(audit.totalAnnual, sym, true)
          },
          {
            label: "Cancel Savings / Yr",
            value: audit.isBlank ? "" : formatMoney(audit.cancelSavings, sym, true)
          },
          {
            label: "New Annual Spend",
            value: audit.isBlank ? "" : formatMoney(audit.newAnnualSpend, sym, true)
          }
        ],
        margin,
        cursorY,
        printableWidth
      );
      cursorY += 3.2;

      // Audit Snapshot Bar
      const snapText = sanitizePdfText("Audit Snapshot: " + buildAuditMetaLine(audit, sym, true));
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const wrappedSnap = doc.splitTextToSize(snapText, printableWidth - 6);
      const snapH = Math.max(7.2, wrappedSnap.length * 3.8 + 3.2);

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.28);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, cursorY, printableWidth, snapH, "FD");
      doc.setTextColor(17, 17, 17);
      doc.text(wrappedSnap, margin + 3, cursorY + 4.7);
      cursorY += snapH + 4.2;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(17, 17, 17);
      doc.text("ACTIVE SUBSCRIPTIONS & CANCELLATION CHECKLIST", margin, cursorY + 2.2);
      cursorY += 3.8;

      const tableBody = audit.isBlank
        ? Array.from({ length: BLANK_ROW_COUNT }, () => ["", "", "", "", "", ""])
        : audit.rows.map((row) => {
            const duePart = row.day ? " - Due " + formatDayOrdinal(row.day) : "";
            const serviceCell = sanitizePdfText(
              (row.name || "(Untitled service)") + "\n" + row.category + duePart
            );
            const shortCycle = CYCLE_SHORT_LABEL[row.cycle] || "mo";
            const cycleCostCell = sanitizePdfText(
              formatMoney(row.hasCost ? row.cost : 0, sym, true) + " / " + shortCycle
            );
            return [
              serviceCell,
              cycleCostCell,
              formatMoney(row.monthly, sym, true),
              formatMoney(row.annual, sym, true),
              row.action.toUpperCase(),
              ""
            ];
          });

      doc.autoTable({
        startY: cursorY,
        margin: { top: margin, right: margin, bottom: 18, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Service & Details", "Cycle & Cost", "Monthly Eq.", "True Annual", "Action", "Cancelled"]],
        body: tableBody,
        foot: [[
          { content: "Total Active Spend", colSpan: 2 },
          audit.isBlank ? "" : formatMoney(audit.totalMonthly, sym, true),
          audit.isBlank ? "" : formatMoney(audit.totalAnnual, sym, true),
          {
            content: audit.isBlank
              ? ""
              : "Save " + formatMoney(audit.cancelSavings, sym, true) + "/yr",
            colSpan: 2
          }
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8.1,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.2, right: 2, bottom: 2.2, left: 2 },
          valign: "middle",
          minCellHeight: 7.4
        },
        headStyles: {
          fontStyle: "bold",
          fontSize: 7.8,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        footStyles: {
          fontStyle: "bold",
          fontSize: 8,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: printableWidth * 0.31, halign: "left", overflow: "linebreak" },
          1: { cellWidth: printableWidth * 0.18, halign: "left" },
          2: { cellWidth: printableWidth * 0.14, halign: "right" },
          3: { cellWidth: printableWidth * 0.15, halign: "right" },
          4: { cellWidth: printableWidth * 0.11, halign: "center" },
          5: { cellWidth: printableWidth * 0.11, halign: "center" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 2 || data.column.index === 3) {
              data.cell.styles.halign = "right";
            } else if (data.column.index === 4 || data.column.index === 5) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "left";
            }
          }
          if (data.section === "body" && data.column.index === 4 && data.cell.raw === "CANCEL") {
            data.cell.styles.fontStyle = "bold";
          }
        },
        didDrawCell(data) {
          if (data.section === "body" && data.column.index === 5) {
            drawVectorCheckboxInCell(doc, data.cell);
          }
        }
      });

      const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 50;
      drawNotesBox(doc, state.notes, finalY, margin, printableWidth, pageWidth, pageHeight);
      drawFooters(doc, margin, pageWidth, pageHeight);

      return sanitizeFilename(displayTitle, "Subscription-Audit-Worksheet");
    }

    function buildModeBPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const cal = computeCalendarModel(state);
      const sym = state.currency;
      const currencyCode = CURRENCY_CODE_MAP[sym] || "USD";
      const paperLabel = state.paper === "a4" ? "A4" : "US Letter";

      const displayTitle = sanitizePdfText(
        state.title.trim() || "12-Month Annual Renewals Calendar"
      );
      const subtitle = sanitizePdfText(
        "12-Month Annual Renewals Calendar (Jan-Dec) - " + currencyCode + " - " + paperLabel
      );
      const periodStr = sanitizePdfText(state.subtitle.trim() || "____________");

      let cursorY = drawPdfHeader(
        doc,
        displayTitle,
        subtitle,
        periodStr,
        margin,
        pageWidth,
        printableWidth
      );

      // 4 KPI Summary Boxes
      cursorY = drawKpiStrip(
        doc,
        [
          {
            label: "Total Annual Renewals",
            value: cal.isBlank ? "" : formatMoney(cal.totalAnnual, sym, true)
          },
          {
            label: "Auto-Renew Total",
            value: cal.isBlank ? "" : formatMoney(cal.autoTotal, sym, true)
          },
          {
            label: "Manual-Renew Total",
            value: cal.isBlank ? "" : formatMoney(cal.manualTotal, sym, true)
          },
          {
            label: "Peak Spend Month",
            value: cal.isBlank
              ? ""
              : cal.peakIndex >= 0
                ? cal.peakMonthShort + " (" + formatMoney(cal.peakAmount, sym, true) + ")"
                : "None"
          }
        ],
        margin,
        cursorY,
        printableWidth
      );
      cursorY += 3.8;

      // Compact 12-Month Subtotal Grid (6 x 2 Vector Cells)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(17, 17, 17);
      doc.text("MONTHLY RENEWAL SUBTOTALS (JAN-DEC)", margin, cursorY + 2);
      cursorY += 3.4;

      const cols = 6;
      const cellW = printableWidth / cols;
      const cellH = 8.4;

      for (let i = 0; i < 12; i += 1) {
        const colIdx = i % cols;
        const rowIdx = Math.floor(i / cols);
        const cx = margin + colIdx * cellW;
        const cy = cursorY + rowIdx * cellH;
        const isPeak = i === cal.peakIndex && !cal.isBlank;

        doc.setDrawColor(isPeak ? 17 : 204, isPeak ? 17 : 204, isPeak ? 17 : 204);
        doc.setLineWidth(isPeak ? 0.4 : 0.25);
        doc.setFillColor(255, 255, 255);
        doc.rect(cx, cy, cellW, cellH, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.6);
        doc.setTextColor(85, 85, 85);
        doc.text(MONTH_SHORT[i].toUpperCase(), cx + cellW / 2, cy + 3.2, { align: "center" });

        const mVal =
          cal.isBlank || cal.monthlyTotals[i] <= 0
            ? "-"
            : sanitizePdfText(formatMoney(cal.monthlyTotals[i], sym, true));
        doc.setFont("helvetica", isPeak ? "bold" : "normal");
        doc.setFontSize(mVal.length > 10 ? 6.6 : 7.4);
        doc.setTextColor(17, 17, 17);
        doc.text(mVal, cx + cellW / 2, cy + 6.9, { align: "center" });
      }

      cursorY += cellH * 2 + 4.5;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(17, 17, 17);
      doc.text("ANNUAL RENEWALS SCHEDULE", margin, cursorY + 2.2);
      cursorY += 3.8;

      const tableBody = cal.isBlank
        ? Array.from({ length: BLANK_ROW_COUNT }, () => ["", "", "", "", ""])
        : cal.rows.map((row) => [
            sanitizePdfText(row.day ? row.monthShort + " " + row.day : row.monthName),
            sanitizePdfText(row.name || "(Untitled renewal)"),
            formatMoney(row.hasCost ? row.cost : 0, sym, true),
            sanitizePdfText(row.type),
            ""
          ]);

      doc.autoTable({
        startY: cursorY,
        margin: { top: margin, right: margin, bottom: 18, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Month / Day", "Service / Membership", "Annual Cost", "Billing Type", "Paid"]],
        body: tableBody,
        foot: [[
          { content: "Total Scheduled Renewals", colSpan: 2 },
          cal.isBlank ? "" : formatMoney(cal.totalAnnual, sym, true),
          {
            content: cal.isBlank
              ? ""
              : cal.count + (cal.count === 1 ? " renewal" : " renewals"),
            colSpan: 2
          }
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8.3,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.3, right: 2.2, bottom: 2.3, left: 2.2 },
          valign: "middle",
          minCellHeight: 7.2
        },
        headStyles: {
          fontStyle: "bold",
          fontSize: 8,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        footStyles: {
          fontStyle: "bold",
          fontSize: 8.2,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: printableWidth * 0.18, halign: "left" },
          1: { cellWidth: printableWidth * 0.36, halign: "left", overflow: "linebreak" },
          2: { cellWidth: printableWidth * 0.18, halign: "right" },
          3: { cellWidth: printableWidth * 0.16, halign: "center" },
          4: { cellWidth: printableWidth * 0.12, halign: "center" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 2) {
              data.cell.styles.halign = "right";
            } else if (data.column.index === 3 || data.column.index === 4) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "left";
            }
          }
        },
        didDrawCell(data) {
          if (data.section === "body" && data.column.index === 4) {
            drawVectorCheckboxInCell(doc, data.cell);
          }
        }
      });

      const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 50;
      drawNotesBox(doc, state.notes, finalY, margin, printableWidth, pageWidth, pageHeight);
      drawFooters(doc, margin, pageWidth, pageHeight);

      return sanitizeFilename(displayTitle, "Annual-Renewals-Calendar");
    }

    function generatePdf(triggerBtn) {
      flushSync();

      if (!window.jspdf || typeof window.jspdf.jsPDF !== "function") {
        const msg =
          "PDF library is unavailable offline or still loading. Please check your connection and try again.";
        setStatus(msg);
        window.alert(msg);
        return;
      }

      const JsPDFConstructor = window.jspdf.jsPDF;
      const pageFormat = state.paper === "a4" ? [210, 297] : [215.9, 279.4];
      const doc = new JsPDFConstructor({
        orientation: "portrait",
        unit: "mm",
        format: pageFormat
      });

      if (typeof doc.autoTable !== "function") {
        const msg =
          "PDF table plugin is unavailable offline or still loading. Please try again in a moment.";
        setStatus(msg);
        window.alert(msg);
        return;
      }

      const MARGIN = 12.7; // 0.5 in safe printer margins
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const printableWidth = pageWidth - MARGIN * 2;

      const filename =
        state.mode === "calendar"
          ? buildModeBPdf(doc, MARGIN, pageWidth, pageHeight, printableWidth)
          : buildModeAPdf(doc, MARGIN, pageWidth, pageHeight, printableWidth);

      doc.save(filename);
      flashDownloadSuccess(triggerBtn);
      setStatus(
        "Downloaded " +
          filename +
          " (" +
          (state.paper === "a4" ? "A4" : "US Letter") +
          ", " +
          (state.mode === "calendar" ? "12-Month Annual Renewals" : "Active Subscriptions Audit") +
          " ink-saver PDF)."
      );
    }

    // ----------------------------------------------------------------------
    // Event Listeners (Delegated Lists + Debounced Typing)
    // ----------------------------------------------------------------------
    if (el.form) {
      el.form.addEventListener("submit", (event) => {
        event.preventDefault();
        generatePdf(el.downloadBtn);
      });
    }

    // Mode Tabs
    [el.tabModeA, el.tabModeB].filter(Boolean).forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-mode");
        if (!VALID_MODES.includes(nextMode) || state.mode === nextMode) {
          return;
        }
        state.mode = nextMode;
        syncControlsFromState();
        flushSync();
        setStatus(
          nextMode === "audit"
            ? "Switched to Active Subscriptions Audit mode."
            : "Switched to 12-Month Annual Renewals Calendar mode."
        );
      });
    });

    // Paper Size Selector (Radiogroup)
    if (el.paperSizeGroup) {
      el.paperSizeGroup.addEventListener("click", (event) => {
        const btn = event.target.closest("[data-paper]");
        if (!btn) {
          return;
        }
        const nextPaper = btn.getAttribute("data-paper");
        if (!VALID_PAPERS.includes(nextPaper) || state.paper === nextPaper) {
          return;
        }
        state.paper = nextPaper;
        syncControlsFromState();
        flushSync();
        setStatus(
          nextPaper === "letter"
            ? 'Paper size set to US Letter (8.5" x 11").'
            : "Paper size set to A4 (210 x 297 mm)."
        );
      });
    }

    // Currency Selector
    if (el.currencySelect) {
      el.currencySelect.addEventListener("change", () => {
        if (VALID_CURRENCIES.includes(el.currencySelect.value)) {
          state.currency = el.currencySelect.value;
          flushSync();
        }
      });
    }

    // Header Title & Period Note
    if (el.titleInput) {
      el.titleInput.addEventListener("input", () => {
        state.title = el.titleInput.value;
        scheduleSync();
      });
    }

    if (el.subtitleInput) {
      el.subtitleInput.addEventListener("input", () => {
        state.subtitle = el.subtitleInput.value;
        scheduleSync();
      });
    }

    // Shared Notes
    if (el.notesInput) {
      el.notesInput.addEventListener("input", () => {
        state.notes = el.notesInput.value;
        scheduleSync();
      });
    }

    // Add Mode A Subscription + Smooth Scroll & Auto-Focus
    if (el.addSubBtn) {
      el.addSubBtn.addEventListener("click", () => {
        const newSub = {
          id: nextId("sub"),
          name: "",
          category: "Streaming",
          cycle: "Monthly",
          cost: "",
          day: "",
          action: "Keep"
        };
        state.subscriptions.push(newSub);
        renderModeARows();
        flushSync();

        const domRow = el.modeAList
          ? el.modeAList.querySelector('[data-row-id="' + newSub.id + '"]')
          : null;
        if (domRow) {
          const nameInput = domRow.querySelector(".sat-sub-name");
          domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
          if (nameInput) {
            nameInput.focus();
          }
        }
        setStatus("Added a new subscription row.");
      });
    }

    // Delegated Mode A List Listeners
    if (el.modeAList) {
      const handleModeAField = (event, immediate) => {
        const rowEl = event.target.closest(".sat-sub-row");
        if (!rowEl) {
          return;
        }
        const entry = state.subscriptions.find((item) => item.id === rowEl.dataset.rowId);
        if (!entry) {
          return;
        }

        const target = event.target;
        if (target.classList.contains("sat-sub-name")) {
          entry.name = target.value;
        } else if (target.classList.contains("sat-sub-category")) {
          if (VALID_CATEGORIES.includes(target.value)) entry.category = target.value;
        } else if (target.classList.contains("sat-sub-cycle")) {
          if (VALID_CYCLES.includes(target.value)) entry.cycle = target.value;
        } else if (target.classList.contains("sat-sub-cost")) {
          entry.cost = target.value;
        } else if (target.classList.contains("sat-sub-day")) {
          const cleanDay = sanitizeDayString(target.value);
          entry.day = cleanDay;
          if (target.value !== "" && target.value !== cleanDay) {
            target.value = cleanDay;
          }
        } else if (target.classList.contains("sat-sub-action")) {
          if (VALID_ACTIONS.includes(target.value)) entry.action = target.value;
        }

        if (immediate) {
          flushSync();
        } else {
          scheduleSync();
        }
      };

      el.modeAList.addEventListener("input", (event) => handleModeAField(event, false));
      el.modeAList.addEventListener("change", (event) => handleModeAField(event, true));

      el.modeAList.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".sat-sub-remove");
        if (!removeBtn) {
          return;
        }
        const rowEl = removeBtn.closest(".sat-sub-row");
        if (!rowEl) {
          return;
        }
        state.subscriptions = state.subscriptions.filter((item) => item.id !== rowEl.dataset.rowId);
        renderModeARows();
        flushSync();
        setStatus("Removed subscription row.");
      });

      el.modeAList.addEventListener("focusin", (event) => {
        if (
          event.target.classList.contains("sat-sub-cost") ||
          event.target.classList.contains("sat-sub-day")
        ) {
          safeSelectOnDesktop(event.target);
        }
      });
    }

    // Add Mode B Annual Renewal + Smooth Scroll & Auto-Focus
    if (el.addRenewalBtn) {
      el.addRenewalBtn.addEventListener("click", () => {
        const newRen = {
          id: nextId("ren"),
          month: 1,
          day: "",
          name: "",
          cost: "",
          type: "Auto-Renew"
        };
        state.renewals.push(newRen);
        renderModeBRows();
        flushSync();

        const domRow = el.modeBList
          ? el.modeBList.querySelector('[data-row-id="' + newRen.id + '"]')
          : null;
        if (domRow) {
          const nameInput = domRow.querySelector(".sat-ren-name");
          domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
          if (nameInput) {
            nameInput.focus();
          }
        }
        setStatus("Added a new annual renewal row.");
      });
    }

    // Delegated Mode B List Listeners
    if (el.modeBList) {
      const handleModeBField = (event, immediate) => {
        const rowEl = event.target.closest(".sat-ren-row");
        if (!rowEl) {
          return;
        }
        const entry = state.renewals.find((item) => item.id === rowEl.dataset.rowId);
        if (!entry) {
          return;
        }

        const target = event.target;
        if (target.classList.contains("sat-ren-name")) {
          entry.name = target.value;
        } else if (target.classList.contains("sat-ren-month")) {
          const m = parseInt(target.value, 10);
          if (Number.isInteger(m) && m >= 1 && m <= 12) entry.month = m;
        } else if (target.classList.contains("sat-ren-day")) {
          const cleanDay = sanitizeDayString(target.value);
          entry.day = cleanDay;
          if (target.value !== "" && target.value !== cleanDay) {
            target.value = cleanDay;
          }
        } else if (target.classList.contains("sat-ren-cost")) {
          entry.cost = target.value;
        } else if (target.classList.contains("sat-ren-type")) {
          if (VALID_RENEWAL_TYPES.includes(target.value)) entry.type = target.value;
        }

        if (immediate) {
          flushSync();
        } else {
          scheduleSync();
        }
      };

      el.modeBList.addEventListener("input", (event) => handleModeBField(event, false));
      el.modeBList.addEventListener("change", (event) => handleModeBField(event, true));

      el.modeBList.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".sat-ren-remove");
        if (!removeBtn) {
          return;
        }
        const rowEl = removeBtn.closest(".sat-ren-row");
        if (!rowEl) {
          return;
        }
        state.renewals = state.renewals.filter((item) => item.id !== rowEl.dataset.rowId);
        renderModeBRows();
        flushSync();
        setStatus("Removed annual renewal row.");
      });

      el.modeBList.addEventListener("focusin", (event) => {
        if (
          event.target.classList.contains("sat-ren-cost") ||
          event.target.classList.contains("sat-ren-day")
        ) {
          safeSelectOnDesktop(event.target);
        }
      });
    }

    // Clear / Start Blank (Strict window.confirm)
    if (el.clearBtn) {
      el.clearBtn.addEventListener("click", () => {
        const confirmed = window.confirm("Clear all entries to print a blank worksheet?");
        if (!confirmed) {
          return;
        }
        if (state.mode === "audit") {
          state.subscriptions = [];
        } else {
          state.renewals = [];
        }
        state.subtitle = "";
        state.notes = "";
        syncControlsFromState();
        renderModeARows();
        renderModeBRows();
        flushSync();
        setStatus("Cleared entries. Add your own lines or download an 8-row blank printable sheet.");
      });
    }

    // Reset Sample Data
    if (el.resetBtn) {
      el.resetBtn.addEventListener("click", () => {
        const currentMode = state.mode;
        state = createDefaultState();
        state.mode = currentMode;
        syncControlsFromState();
        renderModeARows();
        renderModeBRows();
        flushSync();
        setStatus("Restored sample subscriptions and annual renewals.");
      });
    }

    // PDF Download Triggers
    if (el.downloadBtn) {
      el.downloadBtn.addEventListener("click", () => generatePdf(el.downloadBtn));
    }
    if (el.mobileDownloadBtn) {
      el.mobileDownloadBtn.addEventListener("click", () => generatePdf(el.mobileDownloadBtn));
    }
    if (el.modalDownloadBtn) {
      el.modalDownloadBtn.addEventListener("click", () => generatePdf(el.modalDownloadBtn));
    }

    // Mobile Preview Modal Controls
    if (el.mobilePreviewBtn) {
      el.mobilePreviewBtn.addEventListener("click", openPreviewModal);
    }
    if (el.closeModalBtn) {
      el.closeModalBtn.addEventListener("click", closePreviewModal);
    }
    if (el.modal) {
      el.modal.addEventListener("click", (event) => {
        if (event.target.getAttribute("data-close-modal") === "true") {
          closePreviewModal();
        }
      });
    }
    if (el.zoomInBtn) {
      el.zoomInBtn.addEventListener("click", () => {
        modalZoom = Math.min(1.75, Math.round((modalZoom + 0.25) * 100) / 100);
        applyModalZoom();
      });
    }
    if (el.zoomOutBtn) {
      el.zoomOutBtn.addEventListener("click", () => {
        modalZoom = Math.max(0.75, Math.round((modalZoom - 0.25) * 100) / 100);
        applyModalZoom();
      });
    }

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && el.modal && !el.modal.hidden) {
        closePreviewModal();
      }
    });

    // Initial Single-Paint Mount
    try {
      syncControlsFromState();
      renderModeARows();
      renderModeBRows();
      updateOutputs();
    } catch (err) {
      setStatus("Init error: " + (err && err.message ? err.message : String(err)));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSubscriptionTracker);
  } else {
    initSubscriptionTracker();
  }
})();
