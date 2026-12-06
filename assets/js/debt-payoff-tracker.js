(() => {
  "use strict";

  const STORAGE_KEY = "dpt_debt_tracker_v1";
  const MAX_SIM_MONTHS = 360;

  const VALID_MODES = ["payoff-plan", "visual-grid"];
  const VALID_STRATEGIES = ["snowball", "avalanche"];
  const VALID_PAPERS = ["letter", "a4"];
  const VALID_CURRENCIES = ["$", "C$", "£", "A$", "€", "₹", "¥"];
  const VALID_BOX_COUNTS = [12, 20, 25, 30, 50, 100];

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

  const SHORT_MONTHS = [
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

  function getDefaultMonthIndex() {
    const m = new Date().getMonth();
    return Number.isInteger(m) && m >= 0 && m <= 11 ? String(m) : "11";
  }

  function getDefaultYear() {
    const yr = new Date().getFullYear();
    return yr >= 2020 && yr <= 2099 ? String(yr) : "2026";
  }

  function createDefaultState() {
    return {
      mode: "payoff-plan",
      strategy: "snowball",
      paper: "letter",
      currency: "$",
      startMonth: getDefaultMonthIndex(),
      startYear: getDefaultYear(),
      planTitle: "Household Debt Payoff Plan",
      extraPayment: "250",
            debts: [
        { id: nextId("debt"), name: "Credit Card A", balance: "2400", apr: "22.9", min: "75" },
        { id: nextId("debt"), name: "Personal / Student Loan", balance: "5200", apr: "8.9", min: "115" },
        { id: nextId("debt"), name: "Auto Loan", balance: "8500", apr: "6.5", min: "210" }
      ],
      gridTitle: "$3,000 Credit Card Payoff Tracker",
      gridBalance: "3000",
      gridBoxes: 30,
      gridPaidBoxes: "0",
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

  function parseApr(rawValue) {
    const val = parseNonNegative(rawValue);
    return val > 100 ? 100 : val;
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

  function sanitizeMonthIndex(rawValue) {
    const parsed = Math.trunc(Number(String(rawValue === undefined || rawValue === null ? "" : rawValue).trim()));
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 11) {
      return Number(getDefaultMonthIndex());
    }
    return parsed;
  }

  function sanitizeYear(rawValue) {
    const parsed = Math.trunc(Number(String(rawValue || "").trim()));
    if (!Number.isFinite(parsed)) {
      return getDefaultYear();
    }
    if (parsed < 2020) {
      return "2020";
    }
    if (parsed > 2099) {
      return "2099";
    }
    return String(parsed);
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

  function formatCompactMoney(num, symbol, forPdf) {
    const safe = roundMoney(num);
    const prefix = forPdf ? (PDF_CURRENCY_MAP[symbol] || "$") : (symbol || "$");
    const sign = safe < 0 ? "-" : "";
    const absVal = Math.abs(safe);
    const isWhole = Math.abs(absVal - Math.round(absVal)) < 0.005;
    const formatted = absVal.toLocaleString("en-US", {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: isWhole ? 0 : 2
    });
    return sign + prefix + formatted;
  }

  function formatApr(num) {
    const safe = roundMoney(num);
    if (Math.abs(safe - Math.round(safe)) < 0.005) {
      return String(Math.round(safe)) + "%";
    }
    return safe.toFixed(2).replace(/\.?0+$/, "") + "%";
  }

  function formatPayoffDate(startMonthIdx, startYearNum, monthsTaken, forPdf) {
    if (!monthsTaken || monthsTaken <= 0) {
      return forPdf ? "-" : "\u2014";
    }
    const offset = Math.max(0, monthsTaken - 1);
    const totalMonths = startMonthIdx + offset;
    const targetMonth = totalMonths % 12;
    const targetYear = startYearNum + Math.floor(totalMonths / 12);
    return SHORT_MONTHS[targetMonth] + " " + targetYear;
  }

  function formatDurationLabel(months, stalled) {
    if (stalled) {
      return MAX_SIM_MONTHS + "+ mo";
    }
    if (!months || months <= 0) {
      return "0 months";
    }
    return months + (months === 1 ? " month" : " months");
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

    let debts = [];
    if (Array.isArray(parsed.debts)) {
      debts = parsed.debts.map((d) => {
        const safe = d && typeof d === "object" ? d : {};
        return {
          id: typeof safe.id === "string" && safe.id ? safe.id : nextId("debt"),
          name: typeof safe.name === "string" ? safe.name.slice(0, 36) : "",
          balance: parsePlainNumberString(safe.balance),
          apr: parsePlainNumberString(safe.apr),
          min: parsePlainNumberString(safe.min)
        };
      });
    }

    const parsedBoxes = Number(parsed.gridBoxes);
    const safeBoxes = VALID_BOX_COUNTS.includes(parsedBoxes) ? parsedBoxes : 30;
    const safePaid = String(clampInt(parsed.gridPaidBoxes, 0, safeBoxes));

    return {
      mode: VALID_MODES.includes(parsed.mode) ? parsed.mode : "payoff-plan",
      strategy: VALID_STRATEGIES.includes(parsed.strategy) ? parsed.strategy : "snowball",
      paper: VALID_PAPERS.includes(parsed.paper) ? parsed.paper : "letter",
      currency: VALID_CURRENCIES.includes(parsed.currency) ? parsed.currency : "$",
      startMonth: String(sanitizeMonthIndex(parsed.startMonth)),
      startYear: sanitizeYear(parsed.startYear),
      planTitle: typeof parsed.planTitle === "string" ? parsed.planTitle.slice(0, 60) : "Household Debt Payoff Plan",
      extraPayment: parsePlainNumberString(parsed.extraPayment),
      debts,
      gridTitle: typeof parsed.gridTitle === "string" ? parsed.gridTitle.slice(0, 60) : "$3,000 Credit Card Payoff Tracker",
      gridBalance: parsePlainNumberString(parsed.gridBalance),
      gridBoxes: safeBoxes,
      gridPaidBoxes: safePaid,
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
      // Ignore storage quota or private browsing restrictions safely
    }
  }

  // ------------------------------------------------------------------------
  // Mode A: Month-by-Month Rollover Simulation Engine (Snowball / Avalanche / Min-Only)
  // ------------------------------------------------------------------------
  function compareDebtsByStrategy(a, b, strategy) {
    if (strategy === "avalanche") {
      if (b.apr !== a.apr) {
        return b.apr - a.apr;
      }
      if (a.balance !== b.balance) {
        return a.balance - b.balance;
      }
      return a.origIdx - b.origIdx;
    }
    // Snowball: lowest balance ascending
    if (a.balance !== b.balance) {
      return a.balance - b.balance;
    }
    if (b.apr !== a.apr) {
      return b.apr - a.apr;
    }
    return a.origIdx - b.origIdx;
  }

  function simulateDebtPlan(cleanDebts, extraPayment, strategy, useRollover) {
    const activeSeed = cleanDebts.filter((d) => d.balance > 0.004);
    const resultById = {};

    if (activeSeed.length === 0) {
      return {
        months: 0,
        totalInterest: 0,
        stalled: false,
        resultById
      };
    }

    const items = activeSeed.map((d) => ({
      id: d.id,
      origIdx: d.origIdx,
      balance: d.balance,
      apr: d.apr,
      min: d.min,
      payoffMonth: 0,
      interestPaid: 0
    }));

    const sumMinimums = roundMoney(items.reduce((acc, item) => acc + item.min, 0));
    const totalBudget = roundMoney(sumMinimums + (useRollover ? extraPayment : 0));

    let month = 0;
    let totalInterest = 0;

    while (month < MAX_SIM_MONTHS) {
      const remainingActive = items.filter((item) => item.balance > 0.004);
      if (remainingActive.length === 0) {
        break;
      }

      month += 1;

      // 1. Accrue monthly interest on each active balance (0% APR yields 0 interest)
      for (let i = 0; i < remainingActive.length; i += 1) {
        const d = remainingActive[i];
        const monthlyInterest = d.apr > 0 ? roundMoney(d.balance * (d.apr / 100 / 12)) : 0;
        d.balance = roundMoney(d.balance + monthlyInterest);
        d.interestPaid = roundMoney(d.interestPaid + monthlyInterest);
        totalInterest = roundMoney(totalInterest + monthlyInterest);
      }

      // 2. Pay minimum payments on all active debts
      let spentThisMonth = 0;
      for (let i = 0; i < remainingActive.length; i += 1) {
        const d = remainingActive[i];
        const minPay = Math.min(d.balance, d.min);
        d.balance = roundMoney(d.balance - minPay);
        spentThisMonth = roundMoney(spentThisMonth + minPay);
        if (d.balance <= 0.004) {
          d.balance = 0;
          if (!d.payoffMonth) {
            d.payoffMonth = month;
          }
        }
      }

      // 3. Roll over freed minimums + extra monthly payment to highest-priority active debt
      if (useRollover) {
        let extraPool = roundMoney(totalBudget - spentThisMonth);
        while (extraPool > 0.004) {
          const targets = items.filter((item) => item.balance > 0.004);
          if (targets.length === 0) {
            break;
          }
          targets.sort((a, b) => compareDebtsByStrategy(a, b, strategy));
          const focus = targets[0];
          const extraApplied = Math.min(focus.balance, extraPool);
          focus.balance = roundMoney(focus.balance - extraApplied);
          extraPool = roundMoney(extraPool - extraApplied);
          if (focus.balance <= 0.004) {
            focus.balance = 0;
            if (!focus.payoffMonth) {
              focus.payoffMonth = month;
            }
          }
        }
      }
    }

    const stalled = items.some((item) => item.balance > 0.004);

    items.forEach((item) => {
      resultById[item.id] = {
        payoffMonth: item.payoffMonth,
        interestPaid: item.interestPaid,
        stalled: item.balance > 0.004
      };
    });

    return {
      months: stalled ? MAX_SIM_MONTHS : month,
      totalInterest,
      stalled,
      resultById
    };
  }

  function computePlanModel(state) {
    const startMonthIdx = sanitizeMonthIndex(state.startMonth);
    const startYearNum = Number(sanitizeYear(state.startYear));
    const extraPayment = parseNonNegative(state.extraPayment);

    const cleanDebts = state.debts.map((d, idx) => ({
      id: d.id,
      origIdx: idx,
      name: String(d.name || "").trim() || ("Debt " + (idx + 1)),
      balance: parseNonNegative(d.balance),
      apr: parseApr(d.apr),
      min: parseNonNegative(d.min)
    }));

    const totalDebt = roundMoney(cleanDebts.reduce((acc, d) => acc + d.balance, 0));
    const totalMinimums = roundMoney(cleanDebts.reduce((acc, d) => acc + d.min, 0));
    const totalMonthlyBudget = roundMoney(totalMinimums + extraPayment);
    const firstMonthInterestTotal = roundMoney(
      cleanDebts.reduce((acc, d) => acc + (d.apr > 0 ? roundMoney(d.balance * (d.apr / 100 / 12)) : 0), 0)
    );

    const snowballSim = simulateDebtPlan(cleanDebts, extraPayment, "snowball", true);
    const avalancheSim = simulateDebtPlan(cleanDebts, extraPayment, "avalanche", true);
    const minBaselineSim = simulateDebtPlan(cleanDebts, 0, "snowball", false);

    const activeSim = state.strategy === "avalanche" ? avalancheSim : snowballSim;

    // Sort debts for display priority (#1, #2, #3...)
    const sortedDebts = cleanDebts.slice().sort((a, b) => {
      const aActive = a.balance > 0.004 ? 0 : 1;
      const bActive = b.balance > 0.004 ? 0 : 1;
      if (aActive !== bActive) {
        return aActive - bActive;
      }
      return compareDebtsByStrategy(a, b, state.strategy);
    });

    let assignedExtra = false;
    const rankById = {};
    const orderedRows = sortedDebts.map((d, idx) => {
      const rank = idx + 1;
      const isFocus = d.balance > 0.004 && !assignedExtra;
      if (isFocus) {
        assignedExtra = true;
      }
      const initialMonthlyPay = d.balance > 0.004
        ? roundMoney(d.min + (isFocus ? extraPayment : 0))
        : d.min;
      const simInfo = activeSim.resultById[d.id] || { payoffMonth: 0, interestPaid: 0, stalled: false };

      const row = {
        id: d.id,
        rank,
        name: d.name,
        balance: d.balance,
        apr: d.apr,
        min: d.min,
        initialMonthlyPay,
        isFocus,
        payoffMonth: simInfo.payoffMonth,
        payoffDate: simInfo.stalled
          ? "360+ mo"
          : (d.balance <= 0.004 ? "Paid" : formatPayoffDate(startMonthIdx, startYearNum, simInfo.payoffMonth, false)),
        payoffDatePdf: simInfo.stalled
          ? "360+ mo"
          : (d.balance <= 0.004 ? "Paid" : formatPayoffDate(startMonthIdx, startYearNum, simInfo.payoffMonth, true)),
        stalled: simInfo.stalled
      };

      rankById[d.id] = row;
      return row;
    });

    const sbSavedVsMin = snowballSim.stalled
      ? 0
      : roundMoney(Math.max(0, minBaselineSim.totalInterest - snowballSim.totalInterest));
    const avSavedVsMin = avalancheSim.stalled
      ? 0
      : roundMoney(Math.max(0, minBaselineSim.totalInterest - avalancheSim.totalInterest));

    const interestGap = roundMoney(snowballSim.totalInterest - avalancheSim.totalInterest);
    const monthsGap = snowballSim.months - avalancheSim.months;
    const hasInterestWarning =
      totalDebt > 0.004 &&
      (snowballSim.stalled || avalancheSim.stalled || totalMonthlyBudget <= firstMonthInterestTotal);

    return {
      startMonthIdx,
      startYearNum,
      startPeriodLabel: MONTH_NAMES[startMonthIdx] + " " + startYearNum,
      extraPayment,
      totalDebt,
      totalMinimums,
      totalMonthlyBudget,
      snowballSim,
      avalancheSim,
      minBaselineSim,
      activeSim,
      sbSavedVsMin,
      avSavedVsMin,
      interestGap,
      monthsGap,
      hasInterestWarning,
      orderedRows,
      rankById
    };
  }

  // ------------------------------------------------------------------------
  // Mode B: Visual Payoff Box Grid Math (100.00% Exact Remainder Adjustment)
  // ------------------------------------------------------------------------
  function computeGridModel(state) {
    const balance = parseNonNegative(state.gridBalance);
    const count = VALID_BOX_COUNTS.includes(Number(state.gridBoxes)) ? Number(state.gridBoxes) : 30;
    const completed = clampInt(state.gridPaidBoxes, 0, count);
    const cols = count === 100 ? 10 : 5;

    const boxes = [];
    if (balance <= 0) {
      for (let i = 0; i < count; i += 1) {
        boxes.push(0);
      }
    } else {
      let baseAmt = roundMoney(balance / count);
      if (roundMoney(baseAmt * (count - 1)) > balance) {
        baseAmt = Math.floor((balance / count) * 100) / 100;
      }
      const sumFirst = roundMoney(baseAmt * (count - 1));
      const lastAmt = roundMoney(balance - sumFirst);

      for (let i = 0; i < count - 1; i += 1) {
        boxes.push(baseAmt);
      }
      boxes.push(lastAmt);
    }

    let paidAmount = 0;
    for (let i = 0; i < completed; i += 1) {
      paidAmount = roundMoney(paidAmount + boxes[i]);
    }
    const remainingAmount = roundMoney(Math.max(0, balance - paidAmount));
    const typicalBox = count > 0 ? boxes[0] : 0;

    return {
      balance,
      count,
      completed,
      cols,
      boxes,
      paidAmount,
      remainingAmount,
      typicalBox
    };
  }

  // ------------------------------------------------------------------------
  // Main Initializer
  // ------------------------------------------------------------------------
  function initDebtTracker() {
    const shell = document.getElementById("dpt-shell");
    if (!shell) {
      return;
    }

    const el = {
      shell,
      modePlanBtn: document.getElementById("dpt-mode-plan"),
      modeGridBtn: document.getElementById("dpt-mode-grid"),
      paperLetterBtn: document.getElementById("dpt-paper-letter"),
      paperA4Btn: document.getElementById("dpt-paper-a4"),
      currencySelect: document.getElementById("dpt-currency"),
      startMonthSelect: document.getElementById("dpt-start-month"),
      startYearInput: document.getElementById("dpt-start-year"),
      form: document.getElementById("dpt-form"),
      planTitleInput: document.getElementById("dpt-plan-title"),
      strategySnowballBtn: document.getElementById("dpt-strategy-snowball"),
      strategyAvalancheBtn: document.getElementById("dpt-strategy-avalanche"),
      extraPaymentInput: document.getElementById("dpt-extra-payment"),
      addDebtBtn: document.getElementById("dpt-add-debt"),
      debtsList: document.getElementById("dpt-debts-list"),
      debtRowTpl: document.getElementById("dpt-debt-row-tpl"),
      mathWarning: document.getElementById("dpt-math-warning"),
      compareSbBox: document.getElementById("dpt-compare-sb-box"),
      compareAvBox: document.getElementById("dpt-compare-av-box"),
      sbMonthsOut: document.getElementById("dpt-sb-months"),
      sbDateOut: document.getElementById("dpt-sb-date"),
      sbInterestOut: document.getElementById("dpt-sb-interest"),
      sbSavedOut: document.getElementById("dpt-sb-saved"),
      avMonthsOut: document.getElementById("dpt-av-months"),
      avDateOut: document.getElementById("dpt-av-date"),
      avInterestOut: document.getElementById("dpt-av-interest"),
      avSavedOut: document.getElementById("dpt-av-saved"),
      compareVerdict: document.getElementById("dpt-compare-verdict"),
      gridTitleInput: document.getElementById("dpt-grid-title"),
      gridBalanceInput: document.getElementById("dpt-grid-balance"),
      gridBoxesSelect: document.getElementById("dpt-grid-boxes"),
      gridPaidBoxesInput: document.getElementById("dpt-grid-paid-boxes"),
      gridBoxValueOut: document.getElementById("dpt-grid-box-value"),
      notesInput: document.getElementById("dpt-notes"),
      sumLabel1: document.getElementById("dpt-sum-label-1"),
      sumVal1: document.getElementById("dpt-sum-val-1"),
      sumLabel2: document.getElementById("dpt-sum-label-2"),
      sumVal2: document.getElementById("dpt-sum-val-2"),
      sumLabel3: document.getElementById("dpt-sum-label-3"),
      sumVal3: document.getElementById("dpt-sum-val-3"),
      downloadBtn: document.getElementById("dpt-download-pdf"),
      clearBtn: document.getElementById("dpt-clear-btn"),
      resetBtn: document.getElementById("dpt-reset-btn"),
      statusBox: document.getElementById("dpt-status"),
      previewMeta: document.getElementById("dpt-preview-meta"),
      paperSheet: document.getElementById("dpt-paper-sheet"),
      sheetTitle: document.getElementById("dpt-sheet-title"),
      sheetSubtitle: document.getElementById("dpt-sheet-subtitle"),
      sheetStartPeriod: document.getElementById("dpt-sheet-start-period"),
      sheetTotalDebt: document.getElementById("dpt-sheet-total-debt"),
      sheetMonthlyPay: document.getElementById("dpt-sheet-monthly-pay"),
      sheetTotalInterest: document.getElementById("dpt-sheet-total-interest"),
      sheetDebtFree: document.getElementById("dpt-sheet-debt-free"),
      sheetCompareBar: document.getElementById("dpt-sheet-compare-bar"),
      sheetCompareLabel: document.getElementById("dpt-sheet-compare-label"),
      sheetCompareText: document.getElementById("dpt-sheet-compare-text"),
      sheetTableHeading: document.getElementById("dpt-sheet-table-heading"),
      sheetDebtsTbody: document.getElementById("dpt-sheet-debts-tbody"),
      sheetFootBalance: document.getElementById("dpt-sheet-foot-balance"),
      sheetFootPay: document.getElementById("dpt-sheet-foot-pay"),
      sheetFootDate: document.getElementById("dpt-sheet-foot-date"),
      sheetGridTitle: document.getElementById("dpt-sheet-grid-title"),
      sheetGridSubtitle: document.getElementById("dpt-sheet-grid-subtitle"),
      sheetGridYear: document.getElementById("dpt-sheet-grid-year"),
      sheetGBalance: document.getElementById("dpt-sheet-g-balance"),
      sheetGPaid: document.getElementById("dpt-sheet-g-paid"),
      sheetGRem: document.getElementById("dpt-sheet-g-rem"),
      sheetGBoxVal: document.getElementById("dpt-sheet-g-boxval"),
      sheetGridProgress: document.getElementById("dpt-sheet-grid-progress"),
      sheetBoxGrid: document.getElementById("dpt-sheet-box-grid"),
      sheetNotesHeading: document.getElementById("dpt-sheet-notes-heading"),
      sheetNotesContent: document.getElementById("dpt-sheet-notes-content"),
      mobilePreviewBtn: document.getElementById("dpt-mobile-preview-btn"),
      mobileDownloadBtn: document.getElementById("dpt-mobile-download-btn"),
      modal: document.getElementById("dpt-preview-modal"),
      modalZoomStage: document.getElementById("dpt-modal-zoom-stage"),
      modalSheetHost: document.getElementById("dpt-modal-sheet-host"),
      modalCloseBtn: document.getElementById("dpt-modal-close"),
      modalDownloadBtn: document.getElementById("dpt-modal-download-btn"),
      zoomOutBtn: document.getElementById("dpt-zoom-out"),
      zoomInBtn: document.getElementById("dpt-zoom-in"),
      zoomLevelOut: document.getElementById("dpt-zoom-level")
    };

    const desktopPaperStage = el.paperSheet ? el.paperSheet.parentElement : null;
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

    function renderDebtRows() {
      if (!el.debtsList || !el.debtRowTpl) {
        return;
      }
      el.debtsList.innerHTML = "";
      if (state.debts.length === 0) {
        el.debtsList.appendChild(
          createEmptyHint("No debts listed yet. Click + Add Debt, or download a blank printable debt snowball worksheet.")
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.debts.forEach((debt) => {
        const clone = el.debtRowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".dpt-debt-row");
        const nameInput = clone.querySelector(".dpt-debt-name");
        const balanceInput = clone.querySelector(".dpt-debt-balance");
        const aprInput = clone.querySelector(".dpt-debt-apr");
        const minInput = clone.querySelector(".dpt-debt-min");

        rowEl.dataset.rowId = debt.id;
        nameInput.value = debt.name;
        balanceInput.value = debt.balance;
        aprInput.value = debt.apr;
        minInput.value = debt.min;

        frag.appendChild(clone);
      });

      el.debtsList.appendChild(frag);
    }

    function syncControlsFromState() {
      el.shell.setAttribute("data-mode", state.mode);
      if (el.paperSheet) {
        el.paperSheet.setAttribute("data-sheet-mode", state.mode);
        el.paperSheet.setAttribute("data-paper", state.paper);
      }

      const isPlan = state.mode === "payoff-plan";
      if (el.modePlanBtn) {
        el.modePlanBtn.classList.toggle("is-active", isPlan);
        el.modePlanBtn.setAttribute("aria-checked", String(isPlan));
      }
      if (el.modeGridBtn) {
        el.modeGridBtn.classList.toggle("is-active", !isPlan);
        el.modeGridBtn.setAttribute("aria-checked", String(!isPlan));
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

      const isSnowball = state.strategy === "snowball";
      if (el.strategySnowballBtn) {
        el.strategySnowballBtn.classList.toggle("is-active", isSnowball);
        el.strategySnowballBtn.setAttribute("aria-checked", String(isSnowball));
      }
      if (el.strategyAvalancheBtn) {
        el.strategyAvalancheBtn.classList.toggle("is-active", !isSnowball);
        el.strategyAvalancheBtn.setAttribute("aria-checked", String(!isSnowball));
      }

      if (el.previewMeta) {
        el.previewMeta.textContent = (isLetter ? "US Letter" : "A4") + " \u2022 Ink-Saver B&W";
      }
      if (el.currencySelect) {
        el.currencySelect.value = state.currency;
      }
      if (el.startMonthSelect) {
        el.startMonthSelect.value = state.startMonth;
      }
      if (el.startYearInput) {
        el.startYearInput.value = state.startYear;
      }
      if (el.planTitleInput) {
        el.planTitleInput.value = state.planTitle;
      }
      if (el.extraPaymentInput) {
        el.extraPaymentInput.value = state.extraPayment;
      }
      if (el.gridTitleInput) {
        el.gridTitleInput.value = state.gridTitle;
      }
      if (el.gridBalanceInput) {
        el.gridBalanceInput.value = state.gridBalance;
      }
      if (el.gridBoxesSelect) {
        el.gridBoxesSelect.value = String(state.gridBoxes);
      }
      if (el.gridPaidBoxesInput) {
        el.gridPaidBoxesInput.max = String(state.gridBoxes);
        el.gridPaidBoxesInput.value = state.gridPaidBoxes;
      }
      if (el.notesInput) {
        el.notesInput.value = state.notes;
      }
    }

    function buildComparisonSummary(plan, sym, forPdf) {
      if (plan.totalDebt <= 0.004) {
        return "Add debt balances, APRs, and minimum payments to compare Snowball vs. Avalanche payoff timelines.";
      }
      if (plan.hasInterestWarning) {
        return "Increase monthly payment to cover monthly interest charges so every balance pays down.";
      }

      const activeIsAvalanche = state.strategy === "avalanche";
      const activeSaved = activeIsAvalanche ? plan.avSavedVsMin : plan.sbSavedVsMin;
      const parts = [];

      if (plan.interestGap > 0.005) {
        parts.push(
          "Avalanche saves " +
            formatMoney(plan.interestGap, sym, forPdf) +
            " more interest than Snowball" +
            (plan.monthsGap > 0 ? " (" + plan.monthsGap + (plan.monthsGap === 1 ? " mo" : " mos") + " faster)" : "") +
            "."
        );
      } else if (plan.interestGap < -0.005) {
        parts.push(
          "Snowball saves " + formatMoney(Math.abs(plan.interestGap), sym, forPdf) + " vs. Avalanche."
        );
      } else {
        parts.push("Snowball and Avalanche finish in the same timeline and total interest for these debts.");
      }

      if (activeSaved > 0.005) {
        parts.push(
          "Active plan saves " + formatMoney(activeSaved, sym, forPdf) + " vs. paying minimums only."
        );
      }
      return parts.join(" ");
    }

    function updateOutputs() {
      const sym = state.currency;
      const plan = computePlanModel(state);
      const grid = computeGridModel(state);

      // 1. Update Row Payoff Pills inside Mode A Form
      if (el.debtsList) {
        const domRows = el.debtsList.querySelectorAll(".dpt-debt-row");
        domRows.forEach((rowEl) => {
          const info = plan.rankById[rowEl.dataset.rowId];
          const pill = rowEl.querySelector(".dpt-row-payoff-pill");
          if (!pill || !info) {
            return;
          }
          pill.classList.toggle("is-warning", Boolean(info.stalled));
          if (info.stalled) {
            pill.textContent = "#" + info.rank + " \u2022 360+ mo (Low Pay)";
          } else if (info.balance <= 0.004) {
            pill.textContent = "#" + info.rank + " \u2022 Paid Off";
          } else {
            pill.textContent = "#" + info.rank + " \u2022 " + info.payoffDate;
          }
        });
      }

      // 2. Mode A Live Side-by-Side Comparison Card
      const isAvalanche = state.strategy === "avalanche";
      if (el.compareSbBox) {
        el.compareSbBox.classList.toggle("is-selected", !isAvalanche);
      }
      if (el.compareAvBox) {
        el.compareAvBox.classList.toggle("is-selected", isAvalanche);
      }
      if (el.mathWarning) {
        el.mathWarning.hidden = !plan.hasInterestWarning;
        el.mathWarning.style.display = plan.hasInterestWarning ? "block" : "none";
        if (plan.hasInterestWarning) {
          el.mathWarning.textContent =
            "Increase monthly payment to cover monthly interest charges. One or more balances will not pay off within 360 months at the current payment.";
        }
      }

      if (el.sbMonthsOut) {
        el.sbMonthsOut.textContent = formatDurationLabel(plan.snowballSim.months, plan.snowballSim.stalled);
      }
      if (el.sbDateOut) {
        el.sbDateOut.textContent = plan.snowballSim.stalled
          ? "360+ mo"
          : formatPayoffDate(plan.startMonthIdx, plan.startYearNum, plan.snowballSim.months, false);
      }
      if (el.sbInterestOut) {
        el.sbInterestOut.textContent = formatMoney(plan.snowballSim.totalInterest, sym, false);
      }
      if (el.sbSavedOut) {
        el.sbSavedOut.textContent = plan.snowballSim.stalled
          ? "\u2014"
          : formatMoney(plan.sbSavedVsMin, sym, false);
      }

      if (el.avMonthsOut) {
        el.avMonthsOut.textContent = formatDurationLabel(plan.avalancheSim.months, plan.avalancheSim.stalled);
      }
      if (el.avDateOut) {
        el.avDateOut.textContent = plan.avalancheSim.stalled
          ? "360+ mo"
          : formatPayoffDate(plan.startMonthIdx, plan.startYearNum, plan.avalancheSim.months, false);
      }
      if (el.avInterestOut) {
        el.avInterestOut.textContent = formatMoney(plan.avalancheSim.totalInterest, sym, false);
      }
      if (el.avSavedOut) {
        el.avSavedOut.textContent = plan.avalancheSim.stalled
          ? "\u2014"
          : formatMoney(plan.avSavedVsMin, sym, false);
      }

      const comparisonText = buildComparisonSummary(plan, sym, false);
      if (el.compareVerdict) {
        el.compareVerdict.textContent = comparisonText;
      }

      // 3. Mode B Amount Per Box Pill
      if (el.gridBoxValueOut) {
        el.gridBoxValueOut.textContent =
          grid.balance > 0 ? formatMoney(grid.typicalBox, sym, false) + " / box" : formatMoney(0, sym, false) + " / box";
      }

      // 4. Shared Left Summary Stats Bar (Context-Aware by Active Mode)
      if (state.mode === "payoff-plan") {
        if (el.sumLabel1) el.sumLabel1.textContent = "Total Debt Balance";
        if (el.sumVal1) el.sumVal1.textContent = formatMoney(plan.totalDebt, sym, false);
        if (el.sumLabel2) el.sumLabel2.textContent = "Monthly Payoff Budget";
        if (el.sumVal2) el.sumVal2.textContent = formatMoney(plan.totalMonthlyBudget, sym, false);
        if (el.sumLabel3) el.sumLabel3.textContent = "Estimated Debt-Free";
        if (el.sumVal3) {
          el.sumVal3.textContent = plan.activeSim.stalled
            ? "360+ mo"
            : formatPayoffDate(plan.startMonthIdx, plan.startYearNum, plan.activeSim.months, false);
        }
      } else {
        if (el.sumLabel1) el.sumLabel1.textContent = "Starting Balance";
        if (el.sumVal1) el.sumVal1.textContent = formatMoney(grid.balance, sym, false);
        if (el.sumLabel2) el.sumLabel2.textContent = "Paid So Far";
        if (el.sumVal2) el.sumVal2.textContent = formatMoney(grid.paidAmount, sym, false);
        if (el.sumLabel3) el.sumLabel3.textContent = "Remaining Balance";
        if (el.sumVal3) el.sumVal3.textContent = formatMoney(grid.remainingAmount, sym, false);
      }

      // 5. Right WYSIWYG Paper Sheet — Mode A View
      const displayPlanTitle = state.planTitle.trim() || "Household Debt Payoff Plan";
      const activeDebtFreeLabel = plan.activeSim.stalled
        ? "360+ mo"
        : formatPayoffDate(plan.startMonthIdx, plan.startYearNum, plan.activeSim.months, false);

      if (el.sheetTitle) {
        el.sheetTitle.textContent = displayPlanTitle;
      }
      if (el.sheetSubtitle) {
        el.sheetSubtitle.textContent = isAvalanche
          ? "Debt Avalanche Plan \u2022 Highest APR First"
          : "Debt Snowball Plan \u2022 Smallest Balance First";
      }
      if (el.sheetStartPeriod) {
        el.sheetStartPeriod.textContent = plan.startPeriodLabel;
      }
      if (el.sheetTotalDebt) {
        el.sheetTotalDebt.textContent = formatMoney(plan.totalDebt, sym, false);
      }
      if (el.sheetMonthlyPay) {
        el.sheetMonthlyPay.textContent = formatMoney(plan.totalMonthlyBudget, sym, false);
      }
      if (el.sheetTotalInterest) {
        el.sheetTotalInterest.textContent = formatMoney(plan.activeSim.totalInterest, sym, false);
      }
      if (el.sheetDebtFree) {
        el.sheetDebtFree.textContent = activeDebtFreeLabel;
      }

      if (el.sheetCompareLabel) {
        el.sheetCompareLabel.textContent = isAvalanche ? "Avalanche Summary:" : "Snowball Summary:";
      }
      if (el.sheetCompareText) {
        el.sheetCompareText.textContent =
          (plan.extraPayment > 0
            ? "Includes " + formatMoney(plan.extraPayment, sym, false) + "/mo extra rolled over. "
            : "") + comparisonText;
      }
      if (el.sheetTableHeading) {
        el.sheetTableHeading.textContent = isAvalanche
          ? "Priority Payoff Order (Highest APR First)"
          : "Priority Payoff Order (Smallest Balance First)";
      }

      if (el.sheetDebtsTbody) {
        el.sheetDebtsTbody.innerHTML = "";
        if (state.debts.length === 0) {
          for (let i = 0; i < 6; i += 1) {
            const tr = document.createElement("tr");
            const tdDebt = document.createElement("td");
            tdDebt.textContent = "#" + (i + 1);
            const tdBal = document.createElement("td");
            tdBal.className = "hbw-num-cell";
            tdBal.innerHTML = "&nbsp;";
            const tdApr = document.createElement("td");
            tdApr.className = "dpt-apr-cell";
            tdApr.innerHTML = "&nbsp;";
            const tdPay = document.createElement("td");
            tdPay.className = "hbw-num-cell";
            tdPay.innerHTML = "&nbsp;";
            const tdPayoff = document.createElement("td");
            tdPayoff.className = "dpt-payoff-cell";
            const chk = document.createElement("span");
            chk.className = "dpt-payoff-check";
            chk.textContent = "\u2610";
            tdPayoff.appendChild(chk);

            tr.appendChild(tdDebt);
            tr.appendChild(tdBal);
            tr.appendChild(tdApr);
            tr.appendChild(tdPay);
            tr.appendChild(tdPayoff);
            el.sheetDebtsTbody.appendChild(tr);
          }
        } else {
          plan.orderedRows.forEach((row) => {
            const tr = document.createElement("tr");

            const tdDebt = document.createElement("td");
            tdDebt.textContent = "#" + row.rank + " " + row.name;

            const tdBal = document.createElement("td");
            tdBal.className = "hbw-num-cell";
            tdBal.textContent = formatMoney(row.balance, sym, false);

            const tdApr = document.createElement("td");
            tdApr.className = "dpt-apr-cell";
            tdApr.textContent = formatApr(row.apr);

            const tdPay = document.createElement("td");
            tdPay.className = "hbw-num-cell";
            tdPay.textContent = formatMoney(row.initialMonthlyPay, sym, false);

            const tdPayoff = document.createElement("td");
            tdPayoff.className = "dpt-payoff-cell";
            const dateText = document.createTextNode(row.payoffDate + " ");
            const chk = document.createElement("span");
            chk.className = "dpt-payoff-check";
            chk.textContent = "\u2610";
            tdPayoff.appendChild(dateText);
            tdPayoff.appendChild(chk);

            tr.appendChild(tdDebt);
            tr.appendChild(tdBal);
            tr.appendChild(tdApr);
            tr.appendChild(tdPay);
            tr.appendChild(tdPayoff);
            el.sheetDebtsTbody.appendChild(tr);
          });
        }
      }

      if (el.sheetFootBalance) {
        el.sheetFootBalance.textContent = state.debts.length === 0 ? "\u00A0" : formatMoney(plan.totalDebt, sym, false);
      }
      if (el.sheetFootPay) {
        el.sheetFootPay.textContent = state.debts.length === 0 ? "\u00A0" : formatMoney(plan.totalMonthlyBudget, sym, false);
      }
      if (el.sheetFootDate) {
        el.sheetFootDate.textContent = state.debts.length === 0 ? "\u00A0" : activeDebtFreeLabel;
      }

      // 6. Right WYSIWYG Paper Sheet — Mode B Visual Payoff Grid View
      const displayGridTitle = state.gridTitle.trim() || "Visual Debt Payoff Tracker";
      if (el.sheetGridTitle) {
        el.sheetGridTitle.textContent = displayGridTitle;
      }
      if (el.sheetGridSubtitle) {
        el.sheetGridSubtitle.textContent =
          "Visual Debt Payoff Box Grid \u2022 " + grid.count + " Boxes (" + formatMoney(grid.balance, sym, false) + " Total)";
      }
      if (el.sheetGridYear) {
        el.sheetGridYear.textContent = sanitizeYear(state.startYear);
      }
      if (el.sheetGBalance) {
        el.sheetGBalance.textContent = formatMoney(grid.balance, sym, false);
      }
      if (el.sheetGPaid) {
        el.sheetGPaid.textContent = formatMoney(grid.paidAmount, sym, false);
      }
      if (el.sheetGRem) {
        el.sheetGRem.textContent = formatMoney(grid.remainingAmount, sym, false);
      }
      if (el.sheetGBoxVal) {
        el.sheetGBoxVal.textContent = formatCompactMoney(grid.typicalBox, sym, false);
      }
      if (el.sheetGridProgress) {
        el.sheetGridProgress.textContent = grid.completed + " of " + grid.count + " boxes paid";
      }

      if (el.sheetBoxGrid) {
        el.sheetBoxGrid.setAttribute("data-cols", String(grid.cols));
        el.sheetBoxGrid.innerHTML = "";
        const frag = document.createDocumentFragment();

        for (let i = 0; i < grid.count; i += 1) {
          const boxEl = document.createElement("div");
          boxEl.className = "dpt-grid-box" + (i < grid.completed ? " is-completed" : "");

          const numSpan = document.createElement("span");
          numSpan.className = "dpt-box-num";
          numSpan.textContent = "#" + (i + 1);

          const amtSpan = document.createElement("span");
          const amtText = grid.balance > 0 ? formatCompactMoney(grid.boxes[i], sym, false) : "";
          amtSpan.className = "dpt-box-amt" + (amtText.length > 7 ? " is-long-amt" : "");
          amtSpan.textContent = amtText;

          boxEl.appendChild(numSpan);
          boxEl.appendChild(amtSpan);
          frag.appendChild(boxEl);
        }

        el.sheetBoxGrid.appendChild(frag);
      }

      // 7. Shared Notes Box on Paper Preview
      if (el.sheetNotesHeading) {
        el.sheetNotesHeading.textContent =
          state.mode === "visual-grid" ? "Milestone Rewards & Notes" : "Payoff Notes & Milestone Rewards";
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
    // Single-DOM Mobile Preview Modal Controls (Moves Live #dpt-paper-sheet)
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
    function drawNotesBox(doc, headingText, notesText, startY, margin, printableWidth, pageWidth, pageHeight, boxHeight) {
      const targetBoxH = boxHeight || 22;
      const neededHeight = targetBoxH + 8;
      let notesY = startY;

      if (pageHeight - margin - notesY < Math.max(38, neededHeight)) {
        doc.addPage();
        notesY = margin;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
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
        doc.setFontSize(8.5);
        doc.setTextColor(17, 17, 17);
        const wrappedNotes = doc.splitTextToSize(notesClean, printableWidth - 6);
        doc.text(wrappedNotes.slice(0, 4), margin + 3, notesBoxY + 5.5);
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
        doc.setFontSize(valStr.length > 13 ? 8.2 : 9.4);
        doc.setTextColor(17, 17, 17);
        doc.text(valStr, cellX + 2.5, y + 10.1);
      });

      return y + boxH;
    }

    function buildModeAPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const plan = computePlanModel(state);
      const sym = state.currency;
      const isAvalanche = state.strategy === "avalanche";
      let cursorY = margin;

      const displayTitle = sanitizePdfText(state.planTitle.trim() || "Household Debt Payoff Plan");
      const subtitle = isAvalanche
        ? "Debt Avalanche Plan - Highest APR First"
        : "Debt Snowball Plan - Smallest Balance First";
      const startPeriod = sanitizePdfText(plan.startPeriodLabel);

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15.5);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(displayTitle, printableWidth - 44).slice(0, 2);
      const extraTitleOffset = titleLines.length > 1 ? 6 : 0;
      doc.text(titleLines.length ? titleLines : ["Household Debt Payoff Plan"], margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.8);
      doc.setTextColor(68, 68, 68);
      doc.text(subtitle, margin, cursorY + 10 + extraTitleOffset);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.6);
      doc.setTextColor(85, 85, 85);
      doc.text("START DATE", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(17, 17, 17);
      doc.text(startPeriod, pageWidth - margin, cursorY + 9, { align: "right" });

      cursorY += 12.5 + extraTitleOffset;

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 3.5;

      // 4-Column Summary Strip
      const activeDebtFreePdf = plan.activeSim.stalled
        ? "360+ mo"
        : formatPayoffDate(plan.startMonthIdx, plan.startYearNum, plan.activeSim.months, true);

      cursorY = drawSummaryStrip(
        doc,
        [
          { label: "Total Debt", value: formatMoney(plan.totalDebt, sym, true) },
          { label: "Monthly Payment", value: formatMoney(plan.totalMonthlyBudget, sym, true) },
          { label: "Total Interest", value: formatMoney(plan.activeSim.totalInterest, sym, true) },
          { label: "Debt-Free Date", value: activeDebtFreePdf }
        ],
        margin,
        cursorY,
        printableWidth
      );
      cursorY += 3.5;

      // Strategy & Interest Saved Comparison Strip
      const compareSummaryPdf = sanitizePdfText(
        (plan.extraPayment > 0
          ? "Extra Payment: " + formatMoney(plan.extraPayment, sym, true) + "/mo rolled over. "
          : "") + buildComparisonSummary(plan, sym, true)
      );
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.1);
      const wrappedCompare = doc.splitTextToSize(compareSummaryPdf, printableWidth - 6);
      const compareBoxH = Math.max(7.6, wrappedCompare.length * 4 + 3.4);

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, cursorY, printableWidth, compareBoxH, "FD");

      doc.setTextColor(17, 17, 17);
      doc.text(wrappedCompare, margin + 3, cursorY + 4.9);
      cursorY += compareBoxH + 4.5;

      // 5-Column Auto-Sorted Payoff Table
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text(
        isAvalanche
          ? "PRIORITY PAYOFF ORDER (HIGHEST APR FIRST)"
          : "PRIORITY PAYOFF ORDER (SMALLEST BALANCE FIRST)",
        margin,
        cursorY + 2.5
      );
      cursorY += 4;

      const tableBody =
        state.debts.length > 0
          ? plan.orderedRows.map((row) => [
              sanitizePdfText("#" + row.rank + " " + row.name),
              formatMoney(row.balance, sym, true),
              formatApr(row.apr),
              formatMoney(row.initialMonthlyPay, sym, true),
              sanitizePdfText(row.payoffDatePdf)
            ])
          : Array.from({ length: 8 }, (_v, idx) => ["#" + (idx + 1), "", "", "", ""]);

      doc.autoTable({
        startY: cursorY,
        margin: { top: margin, right: margin, bottom: margin + 5, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["# & Debt Name", "Balance", "APR %", "Monthly Pay", "Debt-Free & Paid"]],
        body: tableBody,
        foot: [[
          "Total",
          state.debts.length > 0 ? formatMoney(plan.totalDebt, sym, true) : "",
          "-",
          state.debts.length > 0 ? formatMoney(plan.totalMonthlyBudget, sym, true) : "",
          state.debts.length > 0 ? sanitizePdfText(activeDebtFreePdf) : ""
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8.6,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.4, right: 2.3, bottom: 2.4, left: 2.3 },
          valign: "middle",
          minCellHeight: 7.2
        },
        headStyles: {
          fontStyle: "bold",
          fontSize: 8.1,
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
          0: { cellWidth: printableWidth * 0.34, halign: "left", overflow: "linebreak" },
          1: { cellWidth: printableWidth * 0.17, halign: "right" },
          2: { cellWidth: printableWidth * 0.12, halign: "center" },
          3: { cellWidth: printableWidth * 0.17, halign: "right" },
          4: {
            cellWidth: printableWidth * 0.20,
            halign: "left",
            cellPadding: { top: 2.4, right: 7.5, bottom: 2.4, left: 2.3 }
          }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 1 || data.column.index === 3) {
              data.cell.styles.halign = "right";
            } else if (data.column.index === 2) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "left";
            }
          }
        },
        didDrawCell(data) {
          if (data.section === "body" && data.column.index === 4) {
            const boxSize = 3.2;
            const boxX = data.cell.x + data.cell.width - boxSize - 2.2;
            const boxY = data.cell.y + (data.cell.height - boxSize) / 2;
            doc.setDrawColor(17, 17, 17);
            doc.setLineWidth(0.3);
            doc.rect(boxX, boxY, boxSize, boxSize, "S");
          }
        }
      });

      const afterTableY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 45) + 6;
      drawNotesBox(
        doc,
        "PAYOFF NOTES & MILESTONE REWARDS",
        state.notes,
        afterTableY,
        margin,
        printableWidth,
        pageWidth,
        pageHeight,
        24
      );

      drawFooters(doc, margin, pageWidth, pageHeight);
      return sanitizeFilename(displayTitle, "Debt-Snowball-Avalanche-Payoff-Sheet");
    }

    function buildModeBPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const grid = computeGridModel(state);
      const sym = state.currency;
      let cursorY = margin;

      const displayTitle = sanitizePdfText(state.gridTitle.trim() || "Visual Debt Payoff Tracker");
      const yearStr = sanitizeYear(state.startYear);

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(displayTitle, printableWidth - 36).slice(0, 2);
      const extraTitleOffset = titleLines.length > 1 ? 5.5 : 0;
      doc.text(titleLines.length ? titleLines : ["Visual Debt Payoff Tracker"], margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(68, 68, 68);
      doc.text(
        sanitizePdfText(
          "Starting Balance: " + formatMoney(grid.balance, sym, true) + " | " + grid.count + " Boxes - Shade or Cross Off Each Payment"
        ),
        margin,
        cursorY + 9.8 + extraTitleOffset
      );

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(85, 85, 85);
      doc.text("TARGET YEAR", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(17, 17, 17);
      doc.text(yearStr, pageWidth - margin, cursorY + 8.8, { align: "right" });

      cursorY += 12 + extraTitleOffset;

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 4.5;

      // Blank Handwritten Start & Completion Date Lines
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(17, 17, 17);
      doc.text("Date Started: ________________________", margin, cursorY);
      doc.text("Date Completed: ________________________", pageWidth - margin, cursorY, { align: "right" });
      cursorY += 3.5;

      // 4-Box Summary Strip
      cursorY = drawSummaryStrip(
        doc,
        [
          { label: "Starting Balance", value: formatMoney(grid.balance, sym, true) },
          { label: "Paid So Far", value: formatMoney(grid.paidAmount, sym, true) },
          { label: "Remaining", value: formatMoney(grid.remainingAmount, sym, true) },
          { label: "Boxes Paid", value: grid.completed + " of " + grid.count }
        ],
        margin,
        cursorY,
        printableWidth
      );
      cursorY += 4.5;

      // Grid Heading
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.4);
      doc.setTextColor(17, 17, 17);
      doc.text("VISUAL PAYOFF BOX GRID", margin, cursorY + 2);
      cursorY += 4;

      // Auto-Fit Single-Page Vector Box Grid (5 cols for <=50, 10x10 for 100)
      const cols = grid.cols;
      const rows = Math.ceil(grid.count / cols);
      const gapX = cols === 10 ? 1.5 : 2.5;
      const gapY = cols === 10 ? 1.5 : 2.5;
      const boxW = (printableWidth - gapX * (cols - 1)) / cols;

      const notesReserve = 40; // keeps >=39mm for heading + 20mm notes box on 1 single page
      const footerReserve = margin + 4;
      const availableGridH = pageHeight - footerReserve - notesReserve - cursorY;
      const rawBoxH = (availableGridH - gapY * (rows - 1)) / rows;
      const maxBoxH = cols === 10 ? 17.5 : 22;
      const boxH = Math.max(10.5, Math.min(maxBoxH, rawBoxH));

      for (let i = 0; i < grid.count; i += 1) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        const bx = margin + c * (boxW + gapX);
        const by = cursorY + r * (boxH + gapY);
        const isPaid = i < grid.completed;

        doc.setFillColor(255, 255, 255);
        if (isPaid) {
          doc.setDrawColor(17, 17, 17);
          doc.setLineWidth(0.4);
        } else {
          doc.setDrawColor(204, 204, 204);
          doc.setLineWidth(0.3);
        }
        doc.rect(bx, by, boxW, boxH, "FD");

        // Box index (#1..#N) in top-left corner
        doc.setFont("helvetica", "normal");
        doc.setFontSize(cols === 10 ? 5.2 : 6.4);
        doc.setTextColor(102, 102, 102);
        doc.text("#" + (i + 1), bx + 1.2, by + (cols === 10 ? 2.8 : 3.4));

        // Centered amount with strict overflow auto-scaling
        const amtText = grid.balance > 0 ? sanitizePdfText(formatCompactMoney(grid.boxes[i], sym, true)) : "";
        if (amtText) {
          let fontSize = amtText.length > 7 ? 7.5 : 9.5;
          if (cols === 10 && fontSize > 7.5) {
            fontSize = 7.5;
          }
          doc.setFont("helvetica", "bold");
          doc.setFontSize(fontSize);

          const maxTextW = boxW - 2;
          while (fontSize > 4.8 && doc.getTextWidth(amtText) > maxTextW) {
            fontSize -= 0.4;
            doc.setFontSize(fontSize);
          }

          doc.setTextColor(isPaid ? 110 : 17, isPaid ? 110 : 17, isPaid ? 110 : 17);
          const textY = by + boxH / 2 + fontSize * 0.17;
          doc.text(amtText, bx + boxW / 2, textY, { align: "center" });
        }

        // Clean diagonal X mark across already-paid boxes
        if (isPaid) {
          const pad = cols === 10 ? 1.8 : 2.4;
          doc.setDrawColor(17, 17, 17);
          doc.setLineWidth(0.35);
          doc.line(bx + pad, by + pad, bx + boxW - pad, by + boxH - pad);
          doc.line(bx + boxW - pad, by + pad, bx + pad, by + boxH - pad);
        }
      }

      const afterGridY = cursorY + rows * boxH + (rows - 1) * gapY + 5;
      drawNotesBox(
        doc,
        "MILESTONE REWARDS & NOTES",
        state.notes,
        afterGridY,
        margin,
        printableWidth,
        pageWidth,
        pageHeight,
        20
      );

      drawFooters(doc, margin, pageWidth, pageHeight);
      return sanitizeFilename(displayTitle, "Visual-Debt-Payoff-Grid");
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

      if (state.mode === "payoff-plan" && typeof doc.autoTable !== "function") {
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
        state.mode === "visual-grid"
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
          (state.mode === "visual-grid"
            ? state.gridBoxes + "-Box Visual Grid"
            : state.strategy === "avalanche"
              ? "Debt Avalanche"
              : "Debt Snowball") +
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

    // Tracker Mode Switcher (Snowball vs. Avalanche / Visual Payoff Grid)
    [el.modePlanBtn, el.modeGridBtn].filter(Boolean).forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-mode");
        if (!VALID_MODES.includes(nextMode) || state.mode === nextMode) {
          return;
        }
        state.mode = nextMode;
        syncControlsFromState();
        persistAndRefresh();
        setStatus(
          nextMode === "payoff-plan"
            ? "Switched to Snowball vs. Avalanche Planner mode."
            : "Switched to Visual Payoff Grid mode."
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

    // Strategy Switcher (Snowball vs. Avalanche)
    [el.strategySnowballBtn, el.strategyAvalancheBtn].filter(Boolean).forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextStrategy = btn.getAttribute("data-strategy");
        if (!VALID_STRATEGIES.includes(nextStrategy) || state.strategy === nextStrategy) {
          return;
        }
        state.strategy = nextStrategy;
        syncControlsFromState();
        persistAndRefresh();
        setStatus(
          nextStrategy === "snowball"
            ? "Print order switched to Debt Snowball (smallest balance first)."
            : "Print order switched to Debt Avalanche (highest APR first)."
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

    if (el.startMonthSelect) {
      el.startMonthSelect.addEventListener("change", () => {
        state.startMonth = String(sanitizeMonthIndex(el.startMonthSelect.value));
        persistAndRefresh();
      });
    }

    if (el.startYearInput) {
      el.startYearInput.addEventListener("input", () => {
        const cleaned = el.startYearInput.value.replace(/[^0-9]/g, "").slice(0, 4);
        state.startYear = cleaned || getDefaultYear();
        persistAndRefresh();
      });
      el.startYearInput.addEventListener("blur", () => {
        state.startYear = sanitizeYear(el.startYearInput.value);
        el.startYearInput.value = state.startYear;
        persistAndRefresh();
      });
      el.startYearInput.addEventListener("focus", () => safeSelectOnDesktop(el.startYearInput));
    }

    // Mode A Top Inputs
    if (el.planTitleInput) {
      el.planTitleInput.addEventListener("input", () => {
        state.planTitle = el.planTitleInput.value;
        persistAndRefresh();
      });
    }

    if (el.extraPaymentInput) {
      el.extraPaymentInput.addEventListener("input", () => {
        state.extraPayment = el.extraPaymentInput.value;
        persistAndRefresh();
      });
      el.extraPaymentInput.addEventListener("focus", () => safeSelectOnDesktop(el.extraPaymentInput));
    }

    // Add Debt Row + Smooth Scroll & Focus
    if (el.addDebtBtn) {
      el.addDebtBtn.addEventListener("click", () => {
        const newDebt = {
          id: nextId("debt"),
          name: "",
          balance: "",
          apr: "",
          min: ""
        };
        state.debts.push(newDebt);
        renderDebtRows();
        persistAndRefresh();

        const domRow = el.debtsList ? el.debtsList.querySelector('[data-row-id="' + newDebt.id + '"]') : null;
        if (domRow) {
          const nameInput = domRow.querySelector(".dpt-debt-name");
          domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
          if (nameInput) {
            nameInput.focus();
          }
        }
        setStatus("Added a new debt row.");
      });
    }

    // Dynamic Debt Rows Delegation
    if (el.debtsList) {
      el.debtsList.addEventListener("input", (event) => {
        const rowEl = event.target.closest(".dpt-debt-row");
        if (!rowEl) {
          return;
        }
        const debtData = state.debts.find((d) => d.id === rowEl.dataset.rowId);
        if (!debtData) {
          return;
        }

        if (event.target.classList.contains("dpt-debt-name")) {
          debtData.name = event.target.value;
        } else if (event.target.classList.contains("dpt-debt-balance")) {
          debtData.balance = event.target.value;
        } else if (event.target.classList.contains("dpt-debt-apr")) {
          debtData.apr = event.target.value;
        } else if (event.target.classList.contains("dpt-debt-min")) {
          debtData.min = event.target.value;
        }
        persistAndRefresh();
      });

      el.debtsList.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".dpt-debt-remove");
        if (!removeBtn) {
          return;
        }
        const rowEl = removeBtn.closest(".dpt-debt-row");
        if (!rowEl) {
          return;
        }
        state.debts = state.debts.filter((d) => d.id !== rowEl.dataset.rowId);
        renderDebtRows();
        persistAndRefresh();
        setStatus("Removed debt row.");
      });

      el.debtsList.addEventListener("focusin", (event) => {
        if (
          event.target.classList.contains("dpt-debt-balance") ||
          event.target.classList.contains("dpt-debt-apr") ||
          event.target.classList.contains("dpt-debt-min")
        ) {
          safeSelectOnDesktop(event.target);
        }
      });
    }

    // Mode B Visual Payoff Grid Inputs
    if (el.gridTitleInput) {
      el.gridTitleInput.addEventListener("input", () => {
        state.gridTitle = el.gridTitleInput.value;
        persistAndRefresh();
      });
    }

    if (el.gridBalanceInput) {
      el.gridBalanceInput.addEventListener("input", () => {
        state.gridBalance = el.gridBalanceInput.value;
        persistAndRefresh();
      });
      el.gridBalanceInput.addEventListener("focus", () => safeSelectOnDesktop(el.gridBalanceInput));
    }

    if (el.gridBoxesSelect) {
      el.gridBoxesSelect.addEventListener("change", () => {
        const nextBoxes = Number(el.gridBoxesSelect.value);
        if (!VALID_BOX_COUNTS.includes(nextBoxes)) {
          return;
        }
        state.gridBoxes = nextBoxes;
        const clampedPaid = clampInt(state.gridPaidBoxes, 0, nextBoxes);
        state.gridPaidBoxes = String(clampedPaid);
        if (el.gridPaidBoxesInput) {
          el.gridPaidBoxesInput.max = String(nextBoxes);
          el.gridPaidBoxesInput.value = state.gridPaidBoxes;
        }
        persistAndRefresh();
      });
    }

    if (el.gridPaidBoxesInput) {
      el.gridPaidBoxesInput.addEventListener("input", () => {
        const raw = el.gridPaidBoxesInput.value.replace(/[^0-9]/g, "");
        if (raw === "") {
          state.gridPaidBoxes = "0";
          persistAndRefresh();
          return;
        }
        const clamped = clampInt(raw, 0, state.gridBoxes);
        state.gridPaidBoxes = String(clamped);
        if (Number(raw) > state.gridBoxes) {
          el.gridPaidBoxesInput.value = state.gridPaidBoxes;
        }
        persistAndRefresh();
      });
      el.gridPaidBoxesInput.addEventListener("blur", () => {
        const clamped = clampInt(el.gridPaidBoxesInput.value, 0, state.gridBoxes);
        state.gridPaidBoxes = String(clamped);
        el.gridPaidBoxesInput.value = state.gridPaidBoxes;
        persistAndRefresh();
      });
      el.gridPaidBoxesInput.addEventListener("focus", () => safeSelectOnDesktop(el.gridPaidBoxesInput));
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
          "Clear your current debt entries and start with a blank printable worksheet?"
        );
        if (!confirmed) {
          return;
        }
        if (state.mode === "payoff-plan") {
          state.debts = [];
          state.extraPayment = "";
          state.notes = "";
          if (!state.planTitle.trim()) {
            state.planTitle = "Household Debt Payoff Plan";
          }
        } else {
          state.gridBalance = "";
          state.gridPaidBoxes = "0";
          state.notes = "";
          if (!state.gridTitle.trim()) {
            state.gridTitle = "Visual Debt Payoff Tracker";
          }
        }
        syncControlsFromState();
        renderDebtRows();
        persistAndRefresh();
        setStatus("Cleared entries. Add your own numbers or download a blank printable worksheet.");
      });
    }

    // Reset Defaults
    if (el.resetBtn) {
      el.resetBtn.addEventListener("click", () => {
        const currentMode = state.mode;
        state = createDefaultState();
        state.mode = currentMode;
        syncControlsFromState();
        renderDebtRows();
        persistAndRefresh();
        setStatus("Restored sample household debts and visual payoff defaults.");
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
      renderDebtRows();
      updateOutputs();
    } catch (err) {
      setStatus("Init error: " + (err && err.message ? err.message : String(err)));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDebtTracker);
  } else {
    initDebtTracker();
  }
})();
