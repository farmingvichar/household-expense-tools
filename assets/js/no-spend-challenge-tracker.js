(() => {
  "use strict";

  const STORAGE_KEY = "nsc_challenge_tracker_v1";

  const VALID_MODES = ["calendar-grid", "spending-log"];
  const VALID_PAPERS = ["letter", "a4"];
  const VALID_CURRENCIES = ["$", "C$", "£", "A$", "€", "₹", "¥"];
  const VALID_LOG_TYPES = ["Essential", "Impulse Leak"];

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

  const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const PDF_CURRENCY_MAP = {
    "$": "$",
    "C$": "C$",
    "£": "£",
    "A$": "A$",
    "€": "EUR ",
    "₹": "INR ",
    "¥": "JPY "
  };

  let idCounter = 1;

  function nextId(prefix) {
    idCounter += 1;
    return prefix + "_" + Date.now().toString(36) + "_" + idCounter;
  }

  function createDefaultState() {
    return {
      mode: "calendar-grid",
      paper: "letter",
      currency: "$",
      month: "0",
      year: "2027",
      calTitle: "No-Spend January Challenge",
      targetDays: "25",
      savingsGoal: "500",
      allowedRules: "Rent/Mortgage, Utilities, Basic Groceries, Gas/Transit, Medical",
      offLimitsRules: "Takeout & Coffee Shops, Impulse Online Shopping, Clothing, Paid Entertainment",
      logTitle: "Monthly Spending & Impulse Leak Log",
      spendingCap: "250",
      logs: [
        { id: nextId("log"), date: "Jan 2", item: "Home Groceries", amount: "85", type: "Essential" },
        { id: nextId("log"), date: "Jan 4", item: "Drive-Thru Coffee", amount: "6.5", type: "Impulse Leak" },
        { id: nextId("log"), date: "Jan 6", item: "Electric Bill", amount: "120", type: "Essential" },
        { id: nextId("log"), date: "Jan 8", item: "Online Flash Sale", amount: "34", type: "Impulse Leak" }
      ],
      notes: ""
    };
  }

  function roundMoney(num) {
    if (!Number.isFinite(num)) {
      return 0;
    }
    const rounded = Math.round(num * 100) / 100;
    return Object.is(rounded, -0) ? 0 : rounded;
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
    return roundMoney(parsed);
  }

  function parsePlainNumberString(rawValue) {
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

  function sanitizeMonthIndex(rawValue) {
    const parsed = Math.trunc(Number(String(rawValue === undefined || rawValue === null ? "" : rawValue).trim()));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 11) {
      return 0;
    }
    return parsed;
  }

  function sanitizeYear(rawValue) {
    const parsed = Math.trunc(Number(String(rawValue || "").trim()));
    if (!Number.isFinite(parsed)) {
      return "2027";
    }
    if (parsed < 2020) {
      return "2020";
    }
    if (parsed > 2099) {
      return "2099";
    }
    return String(parsed);
  }

  function getDaysInMonth(yearNum, monthIdx) {
    return new Date(yearNum, monthIdx + 1, 0).getDate();
  }

  function clampInt(rawValue, minVal, maxVal) {
    const cleaned = String(rawValue === null || rawValue === undefined ? "" : rawValue)
      .replace(/[^0-9-]/g, "")
      .trim();
    if (!cleaned) {
      return minVal;
    }
    const parsed = Math.trunc(Number(cleaned));
    if (!Number.isFinite(parsed)) {
      return minVal;
    }
    if (parsed < minVal) {
      return minVal;
    }
    if (parsed > maxVal) {
      return maxVal;
    }
    return parsed;
  }

  function formatNumber(num) {
    const safe = roundMoney(num);
    return Math.abs(safe).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function formatMoney(num, symbol, forPdf) {
    const safe = roundMoney(num);
    const prefix = forPdf ? (PDF_CURRENCY_MAP[symbol] || "$") : (symbol || "$");
    const sign = safe < 0 ? "-" : "";
    return sign + prefix + formatNumber(safe);
  }

  function formatZeroTag(symbol, forPdf) {
    const prefix = forPdf ? (PDF_CURRENCY_MAP[symbol] || "$") : (symbol || "$");
    return prefix + "0";
  }

  function sanitizePdfText(str) {
    return String(str || "")
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2022/g, "*")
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

  function normalizeState(parsed) {
    if (!parsed || typeof parsed !== "object") {
      return createDefaultState();
    }

    const monthIdx = sanitizeMonthIndex(parsed.month);
    const yearStr = sanitizeYear(parsed.year);
    const daysInMonth = getDaysInMonth(Number(yearStr), monthIdx);

    let targetDaysStr = "";
    if (parsed.targetDays !== undefined && parsed.targetDays !== null && String(parsed.targetDays).trim() !== "") {
      targetDaysStr = String(clampInt(parsed.targetDays, 1, daysInMonth));
    }

    let logs = [];
    if (Array.isArray(parsed.logs)) {
      logs = parsed.logs.map((entry) => {
        const safe = entry && typeof entry === "object" ? entry : {};
        return {
          id: typeof safe.id === "string" && safe.id ? safe.id : nextId("log"),
          date: typeof safe.date === "string" ? safe.date.slice(0, 14) : "",
          item: typeof safe.item === "string" ? safe.item.slice(0, 40) : "",
          amount: parsePlainNumberString(safe.amount),
          type: VALID_LOG_TYPES.includes(safe.type) ? safe.type : "Essential"
        };
      });
    }

    return {
      mode: VALID_MODES.includes(parsed.mode) ? parsed.mode : "calendar-grid",
      paper: VALID_PAPERS.includes(parsed.paper) ? parsed.paper : "letter",
      currency: VALID_CURRENCIES.includes(parsed.currency) ? parsed.currency : "$",
      month: String(monthIdx),
      year: yearStr,
      calTitle: typeof parsed.calTitle === "string" ? parsed.calTitle.slice(0, 60) : "No-Spend January Challenge",
      targetDays: targetDaysStr,
      savingsGoal: parsePlainNumberString(parsed.savingsGoal),
      allowedRules: typeof parsed.allowedRules === "string" ? parsed.allowedRules.slice(0, 220) : "",
      offLimitsRules: typeof parsed.offLimitsRules === "string" ? parsed.offLimitsRules.slice(0, 220) : "",
      logTitle: typeof parsed.logTitle === "string" ? parsed.logTitle.slice(0, 60) : "Monthly Spending & Impulse Leak Log",
      spendingCap: parsePlainNumberString(parsed.spendingCap),
      logs,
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
      // Safely ignore private-browsing or quota errors
    }
  }

  // ------------------------------------------------------------------------
  // Mode A: Real Calendar Grid Model (Sun-Sat Alignment)
  // ------------------------------------------------------------------------
  function computeCalendarModel(state) {
    const monthIdx = sanitizeMonthIndex(state.month);
    const yearNum = Number(sanitizeYear(state.year));
    const firstWeekday = new Date(yearNum, monthIdx, 1).getDay(); // 0=Sun..6=Sat
    const daysInMonth = getDaysInMonth(yearNum, monthIdx);
    const totalSlots = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
    const numRows = totalSlots / 7;

    const cells = [];
    for (let slot = 0; slot < totalSlots; slot += 1) {
      const dayNum = slot - firstWeekday + 1;
      if (dayNum >= 1 && dayNum <= daysInMonth) {
        cells.push({ day: dayNum, isEmpty: false });
      } else {
        cells.push({ day: null, isEmpty: true });
      }
    }

    const hasTargetDays = String(state.targetDays || "").trim() !== "";
    const targetDays = hasTargetDays ? clampInt(state.targetDays, 1, daysInMonth) : 0;
    const allowedSpendDays = hasTargetDays ? Math.max(0, daysInMonth - targetDays) : daysInMonth;
    const hasSavingsGoal = String(state.savingsGoal || "").trim() !== "";
    const savingsGoal = parseNonNegative(state.savingsGoal);
    const week4PlusDays = Math.max(7, daysInMonth - 21);

    return {
      monthIdx,
      monthName: MONTH_NAMES[monthIdx],
      yearNum,
      periodLabel: MONTH_NAMES[monthIdx] + " " + yearNum,
      firstWeekday,
      daysInMonth,
      numRows,
      cells,
      hasTargetDays,
      targetDays,
      allowedSpendDays,
      hasSavingsGoal,
      savingsGoal,
      week4PlusDays
    };
  }

  // ------------------------------------------------------------------------
  // Mode B: Daily Spending & Impulse Leak Math Model
  // ------------------------------------------------------------------------
  function computeLogModel(state) {
    let essentialTotal = 0;
    let impulseTotal = 0;

    const rows = state.logs.map((entry) => {
      const amt = parseNonNegative(entry.amount);
      const safeType = VALID_LOG_TYPES.includes(entry.type) ? entry.type : "Essential";
      if (safeType === "Impulse Leak") {
        impulseTotal = roundMoney(impulseTotal + amt);
      } else {
        essentialTotal = roundMoney(essentialTotal + amt);
      }
      return {
        id: entry.id,
        date: String(entry.date || "").trim(),
        item: String(entry.item || "").trim(),
        type: safeType,
        amount: amt,
        hasAmount: String(entry.amount || "").trim() !== ""
      };
    });

    const totalSpent = roundMoney(essentialTotal + impulseTotal);
    const hasCap = String(state.spendingCap || "").trim() !== "";
    const cap = hasCap ? parseNonNegative(state.spendingCap) : 0;
    const capRemaining = hasCap ? roundMoney(cap - totalSpent) : 0;

    return {
      rows,
      essentialTotal,
      impulseTotal,
      totalSpent,
      hasCap,
      cap,
      capRemaining
    };
  }

  // ------------------------------------------------------------------------
  // Main Initializer
  // ------------------------------------------------------------------------
  function initNoSpendTracker() {
    const shell = document.getElementById("nsc-shell");
    if (!shell) {
      return;
    }

    const el = {
      shell,
      modeCalendarBtn: document.getElementById("nsc-mode-calendar"),
      modeLogBtn: document.getElementById("nsc-mode-log"),
      paperLetterBtn: document.getElementById("nsc-paper-letter"),
      paperA4Btn: document.getElementById("nsc-paper-a4"),
      currencySelect: document.getElementById("nsc-currency"),
      monthSelect: document.getElementById("nsc-month"),
      yearInput: document.getElementById("nsc-year"),
      form: document.getElementById("nsc-form"),
      calTitleInput: document.getElementById("nsc-cal-title"),
      targetDaysInput: document.getElementById("nsc-target-days"),
      savingsGoalInput: document.getElementById("nsc-savings-goal"),
      allowedRulesInput: document.getElementById("nsc-allowed-rules"),
      offLimitsRulesInput: document.getElementById("nsc-offlimits-rules"),
      logTitleInput: document.getElementById("nsc-log-title"),
      spendingCapInput: document.getElementById("nsc-spending-cap"),
      addLogBtn: document.getElementById("nsc-add-log"),
      logsList: document.getElementById("nsc-logs-list"),
      logRowTpl: document.getElementById("nsc-log-row-tpl"),
      notesInput: document.getElementById("nsc-notes"),
      sumLabel1: document.getElementById("nsc-sum-label-1"),
      sumVal1: document.getElementById("nsc-sum-val-1"),
      sumLabel2: document.getElementById("nsc-sum-label-2"),
      sumVal2: document.getElementById("nsc-sum-val-2"),
      sumLabel3: document.getElementById("nsc-sum-label-3"),
      sumVal3: document.getElementById("nsc-sum-val-3"),
      sumLabel4: document.getElementById("nsc-sum-label-4"),
      sumVal4: document.getElementById("nsc-sum-val-4"),
      downloadBtn: document.getElementById("nsc-download-pdf"),
      clearBtn: document.getElementById("nsc-clear-btn"),
      resetBtn: document.getElementById("nsc-reset-btn"),
      statusBox: document.getElementById("nsc-status"),
      previewMeta: document.getElementById("nsc-preview-meta"),
      paperSheet: document.getElementById("nsc-paper-sheet"),
      sheetCalTitle: document.getElementById("nsc-sheet-cal-title"),
      sheetCalSubtitle: document.getElementById("nsc-sheet-cal-subtitle"),
      sheetCalPeriod: document.getElementById("nsc-sheet-cal-period"),
      sheetAllowedText: document.getElementById("nsc-sheet-allowed-text"),
      sheetOffLimitsText: document.getElementById("nsc-sheet-offlimits-text"),
      sheetCalCount: document.getElementById("nsc-sheet-cal-count"),
      sheetCalGrid: document.getElementById("nsc-sheet-cal-grid"),
      sheetLogTitle: document.getElementById("nsc-sheet-log-title"),
      sheetLogSubtitle: document.getElementById("nsc-sheet-log-subtitle"),
      sheetLogPeriod: document.getElementById("nsc-sheet-log-period"),
      sheetLEssential: document.getElementById("nsc-sheet-l-essential"),
      sheetLImpulse: document.getElementById("nsc-sheet-l-impulse"),
      sheetLTotal: document.getElementById("nsc-sheet-l-total"),
      sheetCapLabel: document.getElementById("nsc-sheet-cap-label"),
      sheetCapText: document.getElementById("nsc-sheet-cap-text"),
      sheetLogTbody: document.getElementById("nsc-sheet-log-tbody"),
      sheetFootLabel: document.getElementById("nsc-sheet-foot-label"),
      sheetFootTotal: document.getElementById("nsc-sheet-foot-total"),
      sheetNotesHeading: document.getElementById("nsc-sheet-notes-heading"),
      sheetNotesContent: document.getElementById("nsc-sheet-notes-content"),
      mobilePreviewBtn: document.getElementById("nsc-mobile-preview-btn"),
      mobileDownloadBtn: document.getElementById("nsc-mobile-download-btn"),
      modal: document.getElementById("nsc-preview-modal"),
      modalZoomStage: document.getElementById("nsc-modal-zoom-stage"),
      modalSheetHost: document.getElementById("nsc-modal-sheet-host"),
      modalCloseBtn: document.getElementById("nsc-modal-close"),
      modalDownloadBtn: document.getElementById("nsc-modal-download-btn"),
      zoomOutBtn: document.getElementById("nsc-zoom-out"),
      zoomInBtn: document.getElementById("nsc-zoom-in"),
      zoomLevelOut: document.getElementById("nsc-zoom-level")
    };

    const desktopPaperStage = el.paperSheet ? el.paperSheet.parentElement : null;
    const weekCells = el.paperSheet ? el.paperSheet.querySelectorAll(".nsc-week-cell strong") : [];
    let state = loadState();
    let modalZoom = 1;
    let lastFocusedBeforeModal = null;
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

    function renderLogRows() {
      if (!el.logsList || !el.logRowTpl) {
        return;
      }
      el.logsList.innerHTML = "";
      if (state.logs.length === 0) {
        el.logsList.appendChild(
          createEmptyHint("No entries logged yet. Click + Add Entry, or download a blank printable spending log.")
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.logs.forEach((entry) => {
        const clone = el.logRowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".nsc-log-row");
        const itemInput = clone.querySelector(".nsc-log-item");
        const dateInput = clone.querySelector(".nsc-log-date");
        const amountInput = clone.querySelector(".nsc-log-amount");
        const typeSelect = clone.querySelector(".nsc-log-type");

        rowEl.dataset.rowId = entry.id;
        itemInput.value = entry.item;
        dateInput.value = entry.date;
        amountInput.value = entry.amount;
        typeSelect.value = VALID_LOG_TYPES.includes(entry.type) ? entry.type : "Essential";

        frag.appendChild(clone);
      });

      el.logsList.appendChild(frag);
    }

    function syncControlsFromState() {
      const cal = computeCalendarModel(state);

      el.shell.setAttribute("data-mode", state.mode);
      if (el.paperSheet) {
        el.paperSheet.setAttribute("data-sheet-mode", state.mode);
        el.paperSheet.setAttribute("data-paper", state.paper);
      }

      const isCalendar = state.mode === "calendar-grid";
      if (el.modeCalendarBtn) {
        el.modeCalendarBtn.classList.toggle("is-active", isCalendar);
        el.modeCalendarBtn.setAttribute("aria-checked", String(isCalendar));
      }
      if (el.modeLogBtn) {
        el.modeLogBtn.classList.toggle("is-active", !isCalendar);
        el.modeLogBtn.setAttribute("aria-checked", String(!isCalendar));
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
      if (el.monthSelect) {
        el.monthSelect.value = state.month;
      }
      if (el.yearInput) {
        el.yearInput.value = state.year;
      }
      if (el.calTitleInput) {
        el.calTitleInput.value = state.calTitle;
      }
      if (el.targetDaysInput) {
        el.targetDaysInput.max = String(cal.daysInMonth);
        el.targetDaysInput.value = state.targetDays;
      }
      if (el.savingsGoalInput) {
        el.savingsGoalInput.value = state.savingsGoal;
      }
      if (el.allowedRulesInput) {
        el.allowedRulesInput.value = state.allowedRules;
      }
      if (el.offLimitsRulesInput) {
        el.offLimitsRulesInput.value = state.offLimitsRules;
      }
      if (el.logTitleInput) {
        el.logTitleInput.value = state.logTitle;
      }
      if (el.spendingCapInput) {
        el.spendingCapInput.value = state.spendingCap;
      }
      if (el.notesInput) {
        el.notesInput.value = state.notes;
      }
    }

    function buildCapSummaryText(log, sym, forPdf) {
      if (!log.hasCap) {
        return "No cap entered. Enter an optional Discretionary Spending Cap above to track remaining room.";
      }
      if (log.capRemaining >= 0) {
        return (
          "Cap: " +
          formatMoney(log.cap, sym, forPdf) +
          " | Remaining: " +
          formatMoney(log.capRemaining, sym, forPdf) +
          " under cap."
        );
      }
      return (
        "Cap: " +
        formatMoney(log.cap, sym, forPdf) +
        " | Over cap by " +
        formatMoney(Math.abs(log.capRemaining), sym, forPdf) +
        "."
      );
    }

    function updateOutputs() {
      const sym = state.currency;
      const cal = computeCalendarModel(state);
      const log = computeLogModel(state);

      // 1. Update Context-Aware 4-Metric Live Summary Bar
      if (state.mode === "calendar-grid") {
        if (el.sumLabel1) el.sumLabel1.textContent = "Month Days";
        if (el.sumVal1) el.sumVal1.textContent = cal.daysInMonth + " days";
        if (el.sumLabel2) el.sumLabel2.textContent = "Target No-Spend Days";
        if (el.sumVal2) el.sumVal2.textContent = cal.hasTargetDays ? cal.targetDays + " days" : "\u2014";
        if (el.sumLabel3) el.sumLabel3.textContent = "Allowed Spend Days";
        if (el.sumVal3) el.sumVal3.textContent = cal.hasTargetDays ? cal.allowedSpendDays + " days" : "\u2014";
        if (el.sumLabel4) el.sumLabel4.textContent = "Savings Goal";
        if (el.sumVal4) el.sumVal4.textContent = cal.hasSavingsGoal ? formatMoney(cal.savingsGoal, sym, false) : "\u2014";
      } else {
        if (el.sumLabel1) el.sumLabel1.textContent = "Essential Spend";
        if (el.sumVal1) el.sumVal1.textContent = formatMoney(log.essentialTotal, sym, false);
        if (el.sumLabel2) el.sumLabel2.textContent = "Impulse Leaks";
        if (el.sumVal2) el.sumVal2.textContent = formatMoney(log.impulseTotal, sym, false);
        if (el.sumLabel3) el.sumLabel3.textContent = "Total Spent";
        if (el.sumVal3) el.sumVal3.textContent = formatMoney(log.totalSpent, sym, false);
        if (el.sumLabel4) el.sumLabel4.textContent = "Cap Remaining";
        if (el.sumVal4) {
          el.sumVal4.textContent = log.hasCap ? formatMoney(log.capRemaining, sym, false) : "\u2014";
        }
      }

      // 2. Right WYSIWYG Paper Sheet — Mode A (Real Monthly No-Spend Calendar)
      const displayCalTitle = state.calTitle.trim() || ("No-Spend " + cal.monthName + " Challenge");
      const targetStr = cal.hasTargetDays ? cal.targetDays + " No-Spend Days" : "___ No-Spend Days";
      const goalStr = cal.hasSavingsGoal ? formatMoney(cal.savingsGoal, sym, false) + " Saved" : "_______ Saved";

      if (el.sheetCalTitle) {
        el.sheetCalTitle.textContent = displayCalTitle;
      }
      if (el.sheetCalSubtitle) {
        el.sheetCalSubtitle.textContent = "Target: " + targetStr + " \u2022 Goal: " + goalStr;
      }
      if (el.sheetCalPeriod) {
        el.sheetCalPeriod.textContent = cal.periodLabel;
      }
      if (el.sheetAllowedText) {
        el.sheetAllowedText.textContent =
          state.allowedRules.trim() || "____________________________________";
      }
      if (el.sheetOffLimitsText) {
        el.sheetOffLimitsText.textContent =
          state.offLimitsRules.trim() || "____________________________________";
      }
      if (el.sheetCalCount) {
        el.sheetCalCount.textContent = cal.daysInMonth + " days";
      }

      if (el.sheetCalGrid) {
        el.sheetCalGrid.setAttribute("data-rows", String(cal.numRows));
        el.sheetCalGrid.innerHTML = "";
        const frag = document.createDocumentFragment();
        const checkHintText = "\u2713 / " + formatZeroTag(sym, false);

        cal.cells.forEach((cell) => {
          const cellEl = document.createElement("div");
          cellEl.className = "nsc-cal-cell" + (cell.isEmpty ? " is-empty" : "");

          if (!cell.isEmpty) {
            const numSpan = document.createElement("span");
            numSpan.className = "nsc-cal-day-num";
            numSpan.textContent = String(cell.day);

            const hintSpan = document.createElement("span");
            hintSpan.className = "nsc-cal-check-hint";
            hintSpan.textContent = checkHintText;

            cellEl.appendChild(numSpan);
            cellEl.appendChild(hintSpan);
          }

          frag.appendChild(cellEl);
        });

        el.sheetCalGrid.appendChild(frag);
      }

      if (weekCells && weekCells.length >= 4) {
        weekCells[3].textContent = "___ / " + cal.week4PlusDays + " days";
      }

      // 3. Right WYSIWYG Paper Sheet — Mode B (Daily Spending & Impulse Leak Log)
      const displayLogTitle = state.logTitle.trim() || "Monthly Spending & Impulse Leak Log";
      if (el.sheetLogTitle) {
        el.sheetLogTitle.textContent = displayLogTitle;
      }
      if (el.sheetLogSubtitle) {
        el.sheetLogSubtitle.textContent = "Track Essential Bills vs. Discretionary Impulse Leaks";
      }
      if (el.sheetLogPeriod) {
        el.sheetLogPeriod.textContent = cal.periodLabel;
      }
      if (el.sheetLEssential) {
        el.sheetLEssential.textContent = formatMoney(log.essentialTotal, sym, false);
      }
      if (el.sheetLImpulse) {
        el.sheetLImpulse.textContent = formatMoney(log.impulseTotal, sym, false);
      }
      if (el.sheetLTotal) {
        el.sheetLTotal.textContent = formatMoney(log.totalSpent, sym, false);
      }
      if (el.sheetCapLabel) {
        el.sheetCapLabel.textContent = "Spending Cap Check:";
      }
      if (el.sheetCapText) {
        el.sheetCapText.textContent = buildCapSummaryText(log, sym, false);
      }

      if (el.sheetLogTbody) {
        el.sheetLogTbody.innerHTML = "";
        if (log.rows.length === 0) {
          for (let i = 0; i < 8; i += 1) {
            const tr = document.createElement("tr");
            const tdDate = document.createElement("td");
            tdDate.innerHTML = "&nbsp;";
            const tdItem = document.createElement("td");
            tdItem.innerHTML = "&nbsp;";
            const tdType = document.createElement("td");
            tdType.className = "nsc-type-cell";
            tdType.innerHTML = "&nbsp;";
            const tdAmt = document.createElement("td");
            tdAmt.className = "hbw-num-cell";
            tdAmt.innerHTML = "&nbsp;";
            tr.appendChild(tdDate);
            tr.appendChild(tdItem);
            tr.appendChild(tdType);
            tr.appendChild(tdAmt);
            el.sheetLogTbody.appendChild(tr);
          }
        } else {
          log.rows.forEach((row) => {
            const tr = document.createElement("tr");

            const tdDate = document.createElement("td");
            tdDate.textContent = row.date || "\u2014";

            const tdItem = document.createElement("td");
            tdItem.textContent = row.item || "(Untitled entry)";

            const tdType = document.createElement("td");
            tdType.className = "nsc-type-cell";
            tdType.textContent = row.type;

            const tdAmt = document.createElement("td");
            tdAmt.className = "hbw-num-cell";
            tdAmt.textContent = row.hasAmount ? formatMoney(row.amount, sym, false) : formatMoney(0, sym, false);

            tr.appendChild(tdDate);
            tr.appendChild(tdItem);
            tr.appendChild(tdType);
            tr.appendChild(tdAmt);
            el.sheetLogTbody.appendChild(tr);
          });
        }
      }

      if (el.sheetFootTotal) {
        el.sheetFootTotal.textContent = log.rows.length === 0 ? "\u00A0" : formatMoney(log.totalSpent, sym, false);
      }

      // 4. Shared Notes / Reflection Box on Paper Preview
      if (el.sheetNotesHeading) {
        el.sheetNotesHeading.textContent =
          state.mode === "spending-log" ? "Reflection & Spending Notes" : "Motivation & Reward Notes";
      }
      if (el.sheetNotesContent) {
        el.sheetNotesContent.innerHTML = "";
        const notesTrimmed = state.notes.trim();
        if (notesTrimmed) {
          const p = document.createElement("p");
          p.className = "hbw-sheet-notes-text";
          p.textContent = notesTrimmed;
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

    function persistAndRefresh() {
      saveState(state);
      updateOutputs();
    }

    // ----------------------------------------------------------------------
    // Single-DOM Mobile Preview Modal Controls (Moves Live #nsc-paper-sheet)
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
        updateOutputs();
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
      if (el.modalCloseBtn) {
        el.modalCloseBtn.focus();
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
    // Download Confirmation Feedback (1.5s)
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
    // Programmatic Vector PDF Engine (jsPDF + jspdf-autotable)
    // ----------------------------------------------------------------------
    function drawFooters(doc, margin, pageWidth, pageHeight) {
      const totalPages = doc.internal.getNumberOfPages();
      const footerY = pageHeight - 6.5;

      for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
        doc.setPage(pageNum);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(119, 119, 119);
        doc.text("Generated free at householdexpensetools.com", margin, footerY);
        doc.text("Page " + pageNum + " of " + totalPages, pageWidth - margin, footerY, {
          align: "right"
        });
      }
    }

    function drawNotesBox(doc, headingText, notesText, startY, margin, printableWidth, pageWidth, pageHeight, boxHeight, enforcePageBreak) {
      const targetBoxH = boxHeight || 22;
      let notesY = startY;

      if (enforcePageBreak && pageHeight - margin - notesY < Math.max(38, targetBoxH + 8)) {
        doc.addPage();
        notesY = margin;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(17, 17, 17);
      doc.text(sanitizePdfText(headingText), margin, notesY + 2.5);

      const notesBoxY = notesY + 4.5;

      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, notesBoxY, printableWidth, targetBoxH, "FD");

      const notesClean = sanitizePdfText(String(notesText || "").trim());
      if (notesClean) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.3);
        doc.setTextColor(17, 17, 17);
        const wrappedNotes = doc.splitTextToSize(notesClean, printableWidth - 6);
        doc.text(wrappedNotes.slice(0, 3), margin + 3, notesBoxY + 5.2);
      } else {
        doc.setDrawColor(204, 204, 204);
        doc.setLineWidth(0.2);
        const lineSpacing = targetBoxH / 4;
        for (let lineIdx = 1; lineIdx <= 3; lineIdx += 1) {
          const yPos = notesBoxY + lineIdx * lineSpacing;
          doc.line(margin + 3, yPos, pageWidth - margin - 3, yPos);
        }
      }
    }

    function drawSummaryStrip(doc, items, x, y, width) {
      const boxH = 12.5;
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
        doc.setFontSize(6.8);
        doc.setTextColor(85, 85, 85);
        doc.text(sanitizePdfText(item.label).toUpperCase(), cellX + 2.5, y + 4.3);

        const valStr = sanitizePdfText(item.value);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(valStr.length > 14 ? 8.3 : 9.5);
        doc.setTextColor(17, 17, 17);
        doc.text(valStr, cellX + 2.5, y + 10.1);
      });

      return y + boxH;
    }

    function buildModeAPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const cal = computeCalendarModel(state);
      const sym = state.currency;
      let cursorY = margin;

      const displayTitle = sanitizePdfText(state.calTitle.trim() || ("No-Spend " + cal.monthName + " Challenge"));
      const targetStr = cal.hasTargetDays ? cal.targetDays + " No-Spend Days" : "___ No-Spend Days";
      const goalStr = cal.hasSavingsGoal ? formatMoney(cal.savingsGoal, sym, true) + " Saved" : "_______ Saved";
      const subtitle = sanitizePdfText("Target: " + targetStr + " - Goal: " + goalStr);

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(displayTitle, printableWidth - 44).slice(0, 2);
      const extraTitleOffset = titleLines.length > 1 ? 5.5 : 0;
      doc.text(titleLines.length ? titleLines : ["No-Spend Challenge Calendar"], margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      doc.setTextColor(68, 68, 68);
      doc.text(subtitle, margin, cursorY + 9.8 + extraTitleOffset);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(85, 85, 85);
      doc.text("CHALLENGE MONTH", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.6);
      doc.setTextColor(17, 17, 17);
      doc.text(sanitizePdfText(cal.periodLabel), pageWidth - margin, cursorY + 9, { align: "right" });

      cursorY += 12 + extraTitleOffset;

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 3.5;

      // 2-Column Custom Rules Box (Allowed Essentials vs. Off-Limits Rules)
      const rulesGap = 3.5;
      const ruleBoxW = (printableWidth - rulesGap) / 2;
      const allowedClean = sanitizePdfText(state.allowedRules.trim());
      const offLimitsClean = sanitizePdfText(state.offLimitsRules.trim());

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      const allowedLines = allowedClean
        ? doc.splitTextToSize(allowedClean, ruleBoxW - 5).slice(0, 4)
        : [];
      const offLimitsLines = offLimitsClean
        ? doc.splitTextToSize(offLimitsClean, ruleBoxW - 5).slice(0, 4)
        : [];

      const maxRuleLines = Math.max(2, allowedLines.length, offLimitsLines.length);
      const rulesBoxH = Math.max(14, maxRuleLines * 3.8 + 7.5);

      // Left Box: Allowed Essentials
      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, cursorY, ruleBoxW, rulesBoxH, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(17, 17, 17);
      doc.text("ALLOWED ESSENTIALS", margin + 2.5, cursorY + 4.4);

      if (allowedLines.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(34, 34, 34);
        doc.text(allowedLines, margin + 2.5, cursorY + 8.6);
      } else {
        doc.setDrawColor(204, 204, 204);
        doc.setLineWidth(0.2);
        doc.line(margin + 2.5, cursorY + 9.2, margin + ruleBoxW - 2.5, cursorY + 9.2);
        doc.line(margin + 2.5, cursorY + 13.0, margin + ruleBoxW - 2.5, cursorY + 13.0);
      }

      // Right Box: Off-Limits Rules
      const rightRuleX = margin + ruleBoxW + rulesGap;
      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.rect(rightRuleX, cursorY, ruleBoxW, rulesBoxH, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(17, 17, 17);
      doc.text("OFF-LIMITS (NO-SPEND RULES)", rightRuleX + 2.5, cursorY + 4.4);

      if (offLimitsLines.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(34, 34, 34);
        doc.text(offLimitsLines, rightRuleX + 2.5, cursorY + 8.6);
      } else {
        doc.setDrawColor(204, 204, 204);
        doc.setLineWidth(0.2);
        doc.line(rightRuleX + 2.5, cursorY + 9.2, rightRuleX + ruleBoxW - 2.5, cursorY + 9.2);
        doc.line(rightRuleX + 2.5, cursorY + 13.0, rightRuleX + ruleBoxW - 2.5, cursorY + 13.0);
      }

      cursorY += rulesBoxH + 4;

            const zeroTagPdf = sanitizePdfText(formatZeroTag(sym, true));

      // Calendar Grid Section Heading
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.3);
      doc.setTextColor(17, 17, 17);
      doc.text(
        "DAILY NO-SPEND CALENDAR (CHECK BOX EACH " + zeroTagPdf + " NON-ESSENTIAL DAY)",
        margin,
        cursorY + 2.2
      );
      cursorY += 4;


      // 7-Column Weekday Header Row
      const cols = 7;
      const gapX = 1.5;
      const gapY = 1.5;
      const cellW = (printableWidth - gapX * (cols - 1)) / cols;
      const headerH = 5.8;

      for (let c = 0; c < cols; c += 1) {
        const cx = margin + c * (cellW + gapX);
        doc.setDrawColor(17, 17, 17);
        doc.setLineWidth(0.35);
        doc.setFillColor(255, 255, 255);
        doc.rect(cx, cursorY, cellW, headerH, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.8);
        doc.setTextColor(17, 17, 17);
        doc.text(WEEKDAY_NAMES[c].toUpperCase(), cx + cellW / 2, cursorY + 4, { align: "center" });
      }

      cursorY += headerH + 0.7;

      // 1-Page Auto-Fit Vector Calendar Cells (4, 5, or 6 rows cleanly above Weekly Check-In + Notes)
      const maxContentBottom = pageHeight - margin - 2;
      const bottomReserve = 47; // Weekly Check-In (20mm) + Notes (26.5mm) + buffer
      const availCalH = maxContentBottom - bottomReserve - cursorY;
            const rawCellH = (availCalH - gapY * (cal.numRows - 1)) / cal.numRows;
      const cellH = Math.max(13.5, Math.min(25, rawCellH));

      for (let i = 0; i < cal.cells.length; i += 1) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const bx = margin + c * (cellW + gapX);
        const by = cursorY + r * (cellH + gapY);
        const cell = cal.cells[i];

        if (cell.isEmpty) {
          doc.setDrawColor(228, 228, 228);
          doc.setLineWidth(0.2);
          doc.setFillColor(250, 250, 250);
          doc.rect(bx, by, cellW, cellH, "FD");
        } else {
          doc.setDrawColor(51, 51, 51);
          doc.setLineWidth(0.3);
          doc.setFillColor(255, 255, 255);
          doc.rect(bx, by, cellW, cellH, "FD");

          // Day number in top-left corner
          doc.setFont("helvetica", "bold");
          doc.setFontSize(8.2);
          doc.setTextColor(17, 17, 17);
          doc.text(String(cell.day), bx + 1.8, by + 4.2);

          // Centered pen check-off vector square + subtle zero-spend label
          const chkSize = 3.2;
          const chkX = bx + cellW / 2 - 5.2;
          const chkY = by + cellH / 2 - chkSize / 2 + 1.2;
          doc.setDrawColor(175, 175, 175);
          doc.setLineWidth(0.25);
          doc.rect(chkX, chkY, chkSize, chkSize, "S");

          doc.setFont("helvetica", "normal");
          doc.setFontSize(zeroTagPdf.length > 4 ? 6.2 : 7.2);
          doc.setTextColor(168, 168, 168);
          doc.text(zeroTagPdf, chkX + chkSize + 1.4, chkY + 2.6);
        }
      }

      // Bottom Weekly Check-In & Streak Tally (Week 1-4+)
      const weeklyY = cursorY + cal.numRows * cellH + (cal.numRows - 1) * gapY + 4;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.3);
      doc.setTextColor(17, 17, 17);
      doc.text("WEEKLY CHECK-IN & STREAK TALLY", margin, weeklyY + 2.2);

      const weekStripY = weeklyY + 4;
      const weekBoxH = 12;
      const weekGap = 2.5;
      const weekW = (printableWidth - weekGap * 3) / 4;
      const weekLabels = [
        { title: "WEEK 1", target: "____ / 7 days" },
        { title: "WEEK 2", target: "____ / 7 days" },
        { title: "WEEK 3", target: "____ / 7 days" },
        { title: "WEEK 4+", target: "____ / " + cal.week4PlusDays + " days" }
      ];

      weekLabels.forEach((wk, idx) => {
        const wx = margin + idx * (weekW + weekGap);
        doc.setDrawColor(17, 17, 17);
        doc.setLineWidth(0.28);
        doc.setFillColor(255, 255, 255);
        doc.rect(wx, weekStripY, weekW, weekBoxH, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.2);
        doc.setTextColor(85, 85, 85);
        doc.text(wk.title, wx + weekW / 2, weekStripY + 4.3, { align: "center" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.4);
        doc.setTextColor(17, 17, 17);
        doc.text(wk.target, wx + weekW / 2, weekStripY + 9.7, { align: "center" });
      });

      // Bottom Motivation & Reward Notes Box (Guaranteed Single-Page Fit)
      const notesY = weekStripY + weekBoxH + 4;
      drawNotesBox(
        doc,
        "MOTIVATION & REWARD NOTES",
        state.notes,
        notesY,
        margin,
        printableWidth,
        pageWidth,
        pageHeight,
        18,
        false
      );

      drawFooters(doc, margin, pageWidth, pageHeight);
      return sanitizeFilename(displayTitle, "No-Spend-Challenge-Calendar");
    }

    function buildModeBPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const cal = computeCalendarModel(state);
      const log = computeLogModel(state);
      const sym = state.currency;
      let cursorY = margin;

      const displayTitle = sanitizePdfText(state.logTitle.trim() || "Monthly Spending & Impulse Leak Log");

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(displayTitle, printableWidth - 44).slice(0, 2);
      const extraTitleOffset = titleLines.length > 1 ? 5.5 : 0;
      doc.text(titleLines.length ? titleLines : ["Daily Spending & Impulse Leak Log"], margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      doc.setTextColor(68, 68, 68);
      doc.text("Track Essential Bills vs. Discretionary Impulse Leaks", margin, cursorY + 9.8 + extraTitleOffset);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(85, 85, 85);
      doc.text("LOG PERIOD", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.6);
      doc.setTextColor(17, 17, 17);
      doc.text(sanitizePdfText(cal.periodLabel), pageWidth - margin, cursorY + 9, { align: "right" });

      cursorY += 12 + extraTitleOffset;

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 3.5;

      // 3-Column Summary Strip (Essential Spend | Impulse Leaks | Total Spent)
      cursorY = drawSummaryStrip(
        doc,
        [
          { label: "Essential Spend", value: formatMoney(log.essentialTotal, sym, true) },
          { label: "Impulse Leaks", value: formatMoney(log.impulseTotal, sym, true) },
          { label: "Total Spent", value: formatMoney(log.totalSpent, sym, true) }
        ],
        margin,
        cursorY,
        printableWidth
      );
      cursorY += 3.5;

      // Optional Cap Check Bar
      const capSummaryPdf = sanitizePdfText("Spending Cap Check: " + buildCapSummaryText(log, sym, true));
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.1);
      const wrappedCap = doc.splitTextToSize(capSummaryPdf, printableWidth - 6);
      const capBoxH = Math.max(7.6, wrappedCap.length * 4 + 3.4);

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, cursorY, printableWidth, capBoxH, "FD");
      doc.setTextColor(17, 17, 17);
      doc.text(wrappedCap, margin + 3, cursorY + 4.9);
      cursorY += capBoxH + 4.5;

      // 4-Column Spending Log Table (18% | 42% | 20% | 20%)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("DAILY SPENDING & TEMPTATION LOG", margin, cursorY + 2.5);
      cursorY += 4;

      const tableBody =
        log.rows.length > 0
          ? log.rows.map((row) => [
              sanitizePdfText(row.date || "-"),
              sanitizePdfText(row.item || "(Untitled entry)"),
              sanitizePdfText(row.type),
              formatMoney(row.hasAmount ? row.amount : 0, sym, true)
            ])
          : Array.from({ length: 12 }, () => ["", "", "", ""]);

      doc.autoTable({
        startY: cursorY,
        margin: { top: margin, right: margin, bottom: margin + 5, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Day / Date", "Expense / Temptation", "Type", "Amount"]],
        body: tableBody,
         foot: [[
          { content: "Total Logged Spend", colSpan: 2 },
          log.rows.length > 0 ? log.rows.length + (log.rows.length === 1 ? " entry" : " entries") : "",
          log.rows.length > 0 ? formatMoney(log.totalSpent, sym, true) : ""
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8.6,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.5, right: 2.4, bottom: 2.5, left: 2.4 },
          valign: "middle",
          minCellHeight: 7.4
        },
        headStyles: {
          fontStyle: "bold",
          fontSize: 8.2,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        footStyles: {
          fontStyle: "bold",
          fontSize: 8.5,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: printableWidth * 0.18, halign: "left" },
          1: { cellWidth: printableWidth * 0.42, halign: "left", overflow: "linebreak" },
          2: { cellWidth: printableWidth * 0.20, halign: "center" },
          3: { cellWidth: printableWidth * 0.20, halign: "right" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 3) {
              data.cell.styles.halign = "right";
            } else if (data.column.index === 2) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "left";
            }
          }
        }
      });

      const afterTableY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 50) + 6;
      drawNotesBox(
        doc,
        "REFLECTION & SPENDING NOTES",
        state.notes,
        afterTableY,
        margin,
        printableWidth,
        pageWidth,
        pageHeight,
        24,
        true
      );

      drawFooters(doc, margin, pageWidth, pageHeight);
      return sanitizeFilename(displayTitle, "Daily-Spending-Impulse-Log");
    }

    function generatePdf(triggerBtn) {
      if (!window.jspdf || typeof window.jspdf.jsPDF !== "function") {
        const msg = "PDF library is still loading. Please wait a second and try again.";
        setStatus(msg);
        window.alert(msg);
        return;
      }

      const JsPDFConstructor = window.jspdf.jsPDF;
      const doc = new JsPDFConstructor({
        orientation: "portrait",
        unit: "mm",
        format: state.paper === "a4" ? "a4" : "letter"
      });

      if (state.mode === "spending-log" && typeof doc.autoTable !== "function") {
        const msg = "PDF table plugin is still loading. Please wait a second and try again.";
        setStatus(msg);
        window.alert(msg);
        return;
      }

      const MARGIN = 12.7; // 0.5 inch safe printer margins
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const printableWidth = pageWidth - MARGIN * 2;

      const filename =
        state.mode === "spending-log"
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
          (state.mode === "spending-log" ? "Daily Spending Log" : "Monthly No-Spend Calendar") +
          " ink-saver PDF)."
      );
    }

    // ----------------------------------------------------------------------
    // Event Listeners
    // ----------------------------------------------------------------------
    if (el.form) {
      el.form.addEventListener("submit", (event) => {
        event.preventDefault();
        generatePdf(el.downloadBtn);
      });
    }

    // Tracker Mode Switcher
    [el.modeCalendarBtn, el.modeLogBtn].filter(Boolean).forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-mode");
        if (!VALID_MODES.includes(nextMode) || state.mode === nextMode) {
          return;
        }
        state.mode = nextMode;
        syncControlsFromState();
        persistAndRefresh();
        setStatus(
          nextMode === "calendar-grid"
            ? "Switched to Monthly No-Spend Calendar mode."
            : "Switched to Daily Spending & Impulse Leak Log mode."
        );
      });
    });

    // Paper Size Switcher
    [el.paperLetterBtn, el.paperA4Btn].filter(Boolean).forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextPaper = btn.getAttribute("data-paper");
        if (!VALID_PAPERS.includes(nextPaper) || state.paper === nextPaper) {
          return;
        }
        state.paper = nextPaper;
        syncControlsFromState();
        persistAndRefresh();
        setStatus(
          nextPaper === "letter"
            ? 'Paper size set to US Letter (8.5" x 11").'
            : "Paper size set to A4 (210 x 297 mm)."
        );
      });
    });

    // Settings Bar Selectors
    if (el.currencySelect) {
      el.currencySelect.addEventListener("change", () => {
        if (VALID_CURRENCIES.includes(el.currencySelect.value)) {
          state.currency = el.currencySelect.value;
          persistAndRefresh();
        }
      });
    }

    function clampTargetDaysForCurrentMonth() {
      const daysInMonth = getDaysInMonth(Number(sanitizeYear(state.year)), sanitizeMonthIndex(state.month));
      if (el.targetDaysInput) {
        el.targetDaysInput.max = String(daysInMonth);
      }
      if (String(state.targetDays || "").trim() !== "") {
        const clamped = clampInt(state.targetDays, 1, daysInMonth);
        state.targetDays = String(clamped);
        if (el.targetDaysInput) {
          el.targetDaysInput.value = state.targetDays;
        }
      }
    }

    if (el.monthSelect) {
      el.monthSelect.addEventListener("change", () => {
        const prevMonthName = MONTH_NAMES[sanitizeMonthIndex(state.month)];
        const nextMonthIdx = sanitizeMonthIndex(el.monthSelect.value);
        const nextMonthName = MONTH_NAMES[nextMonthIdx];

        state.month = String(nextMonthIdx);
        // Auto-update default title if user has not customized it beyond the standard pattern
        if (state.calTitle === "No-Spend " + prevMonthName + " Challenge") {
          state.calTitle = "No-Spend " + nextMonthName + " Challenge";
          if (el.calTitleInput) {
            el.calTitleInput.value = state.calTitle;
          }
        }
        clampTargetDaysForCurrentMonth();
        persistAndRefresh();
      });
    }

    if (el.yearInput) {
      el.yearInput.addEventListener("input", () => {
        const cleaned = el.yearInput.value.replace(/[^0-9]/g, "").slice(0, 4);
        state.year = cleaned || "2027";
        clampTargetDaysForCurrentMonth();
        persistAndRefresh();
      });
      el.yearInput.addEventListener("blur", () => {
        state.year = sanitizeYear(el.yearInput.value);
        el.yearInput.value = state.year;
        clampTargetDaysForCurrentMonth();
        persistAndRefresh();
      });
      el.yearInput.addEventListener("focus", () => safeSelectOnDesktop(el.yearInput));
    }

    // Mode A Inputs
    if (el.calTitleInput) {
      el.calTitleInput.addEventListener("input", () => {
        state.calTitle = el.calTitleInput.value;
        persistAndRefresh();
      });
    }

    if (el.targetDaysInput) {
      el.targetDaysInput.addEventListener("input", () => {
        const raw = el.targetDaysInput.value.replace(/[^0-9]/g, "");
        if (raw === "") {
          state.targetDays = "";
          persistAndRefresh();
          return;
        }
        const daysInMonth = getDaysInMonth(Number(sanitizeYear(state.year)), sanitizeMonthIndex(state.month));
        const clamped = clampInt(raw, 1, daysInMonth);
        state.targetDays = String(clamped);
        if (Number(raw) > daysInMonth) {
          el.targetDaysInput.value = state.targetDays;
        }
        persistAndRefresh();
      });
      el.targetDaysInput.addEventListener("blur", () => {
        const raw = el.targetDaysInput.value.trim();
        if (raw === "") {
          state.targetDays = "";
          persistAndRefresh();
          return;
        }
        const daysInMonth = getDaysInMonth(Number(sanitizeYear(state.year)), sanitizeMonthIndex(state.month));
        state.targetDays = String(clampInt(raw, 1, daysInMonth));
        el.targetDaysInput.value = state.targetDays;
        persistAndRefresh();
      });
      el.targetDaysInput.addEventListener("focus", () => safeSelectOnDesktop(el.targetDaysInput));
    }

    if (el.savingsGoalInput) {
      el.savingsGoalInput.addEventListener("input", () => {
        state.savingsGoal = el.savingsGoalInput.value;
        persistAndRefresh();
      });
      el.savingsGoalInput.addEventListener("focus", () => safeSelectOnDesktop(el.savingsGoalInput));
    }

    if (el.allowedRulesInput) {
      el.allowedRulesInput.addEventListener("input", () => {
        state.allowedRules = el.allowedRulesInput.value;
        persistAndRefresh();
      });
    }

    if (el.offLimitsRulesInput) {
      el.offLimitsRulesInput.addEventListener("input", () => {
        state.offLimitsRules = el.offLimitsRulesInput.value;
        persistAndRefresh();
      });
    }

    // Mode B Inputs
    if (el.logTitleInput) {
      el.logTitleInput.addEventListener("input", () => {
        state.logTitle = el.logTitleInput.value;
        persistAndRefresh();
      });
    }

    if (el.spendingCapInput) {
      el.spendingCapInput.addEventListener("input", () => {
        state.spendingCap = el.spendingCapInput.value;
        persistAndRefresh();
      });
      el.spendingCapInput.addEventListener("focus", () => safeSelectOnDesktop(el.spendingCapInput));
    }

    // Add Log Entry + Smooth Scroll & Focus
    if (el.addLogBtn) {
      el.addLogBtn.addEventListener("click", () => {
        const newEntry = {
          id: nextId("log"),
          date: "",
          item: "",
          amount: "",
          type: "Impulse Leak"
        };
        state.logs.push(newEntry);
        renderLogRows();
        persistAndRefresh();

        const domRow = el.logsList ? el.logsList.querySelector('[data-row-id="' + newEntry.id + '"]') : null;
        if (domRow) {
          const itemInput = domRow.querySelector(".nsc-log-item");
          domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
          if (itemInput) {
            itemInput.focus();
          }
        }
        setStatus("Added a new spending log entry.");
      });
    }

    // Dynamic Log Rows Delegation
    if (el.logsList) {
      el.logsList.addEventListener("input", (event) => {
        const rowEl = event.target.closest(".nsc-log-row");
        if (!rowEl) {
          return;
        }
        const entryData = state.logs.find((entry) => entry.id === rowEl.dataset.rowId);
        if (!entryData) {
          return;
        }

        if (event.target.classList.contains("nsc-log-item")) {
          entryData.item = event.target.value;
        } else if (event.target.classList.contains("nsc-log-date")) {
          entryData.date = event.target.value;
        } else if (event.target.classList.contains("nsc-log-amount")) {
          entryData.amount = event.target.value;
        }
        persistAndRefresh();
      });

      el.logsList.addEventListener("change", (event) => {
        if (!event.target.classList.contains("nsc-log-type")) {
          return;
        }
        const rowEl = event.target.closest(".nsc-log-row");
        if (!rowEl) {
          return;
        }
        const entryData = state.logs.find((entry) => entry.id === rowEl.dataset.rowId);
        if (!entryData) {
          return;
        }
        if (VALID_LOG_TYPES.includes(event.target.value)) {
          entryData.type = event.target.value;
          persistAndRefresh();
        }
      });

      el.logsList.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".nsc-log-remove");
        if (!removeBtn) {
          return;
        }
        const rowEl = removeBtn.closest(".nsc-log-row");
        if (!rowEl) {
          return;
        }
        state.logs = state.logs.filter((entry) => entry.id !== rowEl.dataset.rowId);
        renderLogRows();
        persistAndRefresh();
        setStatus("Removed spending log entry.");
      });

      el.logsList.addEventListener("focusin", (event) => {
        if (event.target.classList.contains("nsc-log-amount")) {
          safeSelectOnDesktop(event.target);
        }
      });
    }

    // Shared Notes
    if (el.notesInput) {
      el.notesInput.addEventListener("input", () => {
        state.notes = el.notesInput.value;
        persistAndRefresh();
      });
    }

    // Clear / Start Blank (Strict window.confirm)
    if (el.clearBtn) {
      el.clearBtn.addEventListener("click", () => {
        const confirmed = window.confirm(
          "Clear your current entries and start with a blank printable worksheet?"
        );
        if (!confirmed) {
          return;
        }
        if (state.mode === "calendar-grid") {
          state.targetDays = "";
          state.savingsGoal = "";
          state.allowedRules = "";
          state.offLimitsRules = "";
          state.notes = "";
          if (!state.calTitle.trim()) {
            state.calTitle = "No-Spend " + MONTH_NAMES[sanitizeMonthIndex(state.month)] + " Challenge";
          }
        } else {
          state.logs = [];
          state.spendingCap = "";
          state.notes = "";
          if (!state.logTitle.trim()) {
            state.logTitle = "Monthly Spending & Impulse Leak Log";
          }
        }
        syncControlsFromState();
        renderLogRows();
        persistAndRefresh();
        setStatus("Cleared entries. Add your own rules or download a blank printable sheet.");
      });
    }

    // Reset Defaults
    if (el.resetBtn) {
      el.resetBtn.addEventListener("click", () => {
        const currentMode = state.mode;
        state = createDefaultState();
        state.mode = currentMode;
        syncControlsFromState();
        renderLogRows();
        persistAndRefresh();
        setStatus("Restored No-Spend January 2027 defaults and sample log entries.");
      });
    }

    // PDF Download Buttons (Desktop, Mobile Sticky Bar, Modal Footer)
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
    if (el.modalCloseBtn) {
      el.modalCloseBtn.addEventListener("click", closePreviewModal);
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

    // Initial Render
    try {
      syncControlsFromState();
      renderLogRows();
      updateOutputs();
    } catch (err) {
      setStatus("Init error: " + (err && err.message ? err.message : String(err)));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initNoSpendTracker);
  } else {
    initNoSpendTracker();
  }
})();
