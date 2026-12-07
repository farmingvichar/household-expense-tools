(() => {
  "use strict";

  const STORAGE_KEY = "pbw_paycheck_budget_v1";

  const VALID_MODES = ["paycheck-plan", "cash-envelope"];
  const VALID_PAPERS = ["letter", "a4"];
  const VALID_CURRENCIES = ["$", "C$", "£", "A$", "€", "₹", "¥"];
  const VALID_FREQUENCIES = ["Bi-Weekly", "Weekly", "Semi-Monthly"];
  const VALID_MAX_BILLS = ["all", "skip-top", "small-only"];

  const ALL_DENOMS = [100, 50, 20, 10, 5, 1];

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
      mode: "paycheck-plan",
      paper: "letter",
      currency: "$",
      frequency: "Bi-Weekly",
      paycheckLabel: "Paycheck #1 — January Budget",
      payDate: "2027-01-15",
      takeHome: "2450",
      items: [
        { id: nextId("item"), due: "Jan 15", name: "Rent / Mortgage Share", amount: "950" },
        { id: nextId("item"), due: "Jan 18", name: "Electric & Gas Bill", amount: "145" },
        { id: nextId("item"), due: "Jan 20", name: "Auto Insurance", amount: "130" },
        { id: nextId("item"), due: "Jan 22", name: "Phone & Fiber Internet", amount: "95" },
        { id: nextId("item"), due: "Jan 15", name: "Emergency Savings Transfer", amount: "400" }
      ],
      envTitle: "Paycheck Cash Stuffing & Teller Slip",
      maxBill: "all",
      envelopes: [
        { id: nextId("env"), name: "Groceries", amount: "220" },
        { id: nextId("env"), name: "Gas & Transit", amount: "85" },
        { id: nextId("env"), name: "Dining Out & Coffee", amount: "65" },
        { id: nextId("env"), name: "Household & Personal", amount: "60" },
        { id: nextId("env"), name: "Fun / Buffer Cash", amount: "50" }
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

  function formatNumber(num) {
    const safe = round2(num);
    return Math.abs(safe).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function formatMoney(num, symbol, forPdf) {
    const safe = round2(num);
    const prefix = forPdf ? (PDF_CURRENCY_MAP[symbol] || "$") : (symbol || "$");
    const sign = safe < 0 ? "-" : "";
    return sign + prefix + formatNumber(safe);
  }

  function formatDenomUnit(denom, symbol, forPdf) {
    const prefix = forPdf ? (PDF_CURRENCY_MAP[symbol] || "$") : (symbol || "$");
    return prefix + String(denom);
  }

  function formatDenomPlural(denom, symbol, forPdf) {
    return formatDenomUnit(denom, symbol, forPdf) + "s";
  }

  function formatPayDate(isoStr, fallbackText) {
    const raw = String(isoStr || "").trim();
    if (!raw) {
      return fallbackText;
    }
    const parts = raw.split("-");
    if (parts.length !== 3) {
      return raw;
    }
    const yearNum = Number(parts[0]);
    const monthNum = Number(parts[1]);
    const dayNum = Number(parts[2]);
    if (
      !Number.isInteger(yearNum) ||
      !Number.isInteger(monthNum) ||
      !Number.isInteger(dayNum) ||
      monthNum < 1 ||
      monthNum > 12 ||
      dayNum < 1 ||
      dayNum > 31
    ) {
      return raw;
    }
    return SHORT_MONTHS[monthNum - 1] + " " + dayNum + ", " + yearNum;
  }

  function sanitizePdfText(str) {
    return String(str || "")
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2022/g, "*")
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

  function getActiveDenoms(maxBillPref) {
    if (maxBillPref === "skip-top") {
      return [50, 20, 10, 5, 1];
    }
    if (maxBillPref === "small-only") {
      return [20, 10, 5, 1];
    }
    return ALL_DENOMS.slice();
  }

  function normalizeState(parsed) {
    if (!parsed || typeof parsed !== "object") {
      return createDefaultState();
    }

    let items = [];
    if (Array.isArray(parsed.items)) {
      items = parsed.items.map((entry) => {
        const safe = entry && typeof entry === "object" ? entry : {};
        return {
          id: typeof safe.id === "string" && safe.id ? safe.id : nextId("item"),
          due: typeof safe.due === "string" ? safe.due.slice(0, 16) : "",
          name: typeof safe.name === "string" ? safe.name.slice(0, 40) : "",
          amount: parsePlainNumberString(safe.amount)
        };
      });
    }

    let envelopes = [];
    if (Array.isArray(parsed.envelopes)) {
      envelopes = parsed.envelopes.map((entry) => {
        const safe = entry && typeof entry === "object" ? entry : {};
        return {
          id: typeof safe.id === "string" && safe.id ? safe.id : nextId("env"),
          name: typeof safe.name === "string" ? safe.name.slice(0, 36) : "",
          amount: parsePlainNumberString(safe.amount)
        };
      });
    }

    return {
      mode: VALID_MODES.includes(parsed.mode) ? parsed.mode : "paycheck-plan",
      paper: VALID_PAPERS.includes(parsed.paper) ? parsed.paper : "letter",
      currency: VALID_CURRENCIES.includes(parsed.currency) ? parsed.currency : "$",
      frequency: VALID_FREQUENCIES.includes(parsed.frequency) ? parsed.frequency : "Bi-Weekly",
      paycheckLabel:
        typeof parsed.paycheckLabel === "string"
          ? parsed.paycheckLabel.slice(0, 60)
          : "Paycheck #1 — January Budget",
      payDate: typeof parsed.payDate === "string" ? parsed.payDate.slice(0, 10) : "2027-01-15",
      takeHome: parsePlainNumberString(parsed.takeHome),
      items,
      envTitle:
        typeof parsed.envTitle === "string"
          ? parsed.envTitle.slice(0, 60)
          : "Paycheck Cash Stuffing & Teller Slip",
      maxBill: VALID_MAX_BILLS.includes(parsed.maxBill) ? parsed.maxBill : "all",
      envelopes,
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
  // Mode A: Paycheck-by-Paycheck Zero-Based Allocation Model
  // ------------------------------------------------------------------------
  function computePaycheckModel(state) {
    const takeHomePay = parseNonNegative(state.takeHome);
    const hasTakeHome = String(state.takeHome || "").trim() !== "";
    let totalAllocated = 0;

    const rows = state.items.map((entry) => {
      const amt = parseNonNegative(entry.amount);
      totalAllocated = round2(totalAllocated + amt);
      return {
        id: entry.id,
        due: String(entry.due || "").trim(),
        name: String(entry.name || "").trim(),
        amount: amt,
        hasAmount: String(entry.amount || "").trim() !== ""
      };
    });

    const leftover = round2(takeHomePay - totalAllocated);
    let statusType = "balanced";
    let statusLabel = "Zero-Based Balanced!";

    if (!hasTakeHome && rows.length === 0) {
      statusType = "blank";
      statusLabel = "Ready to Plan";
    } else if (leftover === 0) {
      statusType = "balanced";
      statusLabel = "Zero-Based Balanced!";
    } else if (leftover > 0) {
      statusType = "positive";
      statusLabel = "Leftover for Savings";
    } else {
      statusType = "over";
      statusLabel = "Over Paycheck";
    }

    return {
      takeHomePay,
      hasTakeHome,
      rows,
      totalAllocated,
      leftover,
      statusType,
      statusLabel
    };
  }

  // ------------------------------------------------------------------------
  // Mode B: Greedy Cash Envelope & Bank Teller Denomination Model
  // ------------------------------------------------------------------------
  function breakdownAmount(amount, activeDenoms) {
    const safeAmt = parseNonNegative(amount);
    const whole = Math.floor(safeAmt);
    const coins = round2(safeAmt - whole);
    let remaining = whole;
    const counts = {};

    ALL_DENOMS.forEach((d) => {
      counts[d] = 0;
    });

    activeDenoms.forEach((denom) => {
      if (remaining >= denom) {
        const qty = Math.floor(remaining / denom);
        counts[denom] = qty;
        remaining -= qty * denom;
      }
    });

    let billCount = 0;
    ALL_DENOMS.forEach((d) => {
      billCount += counts[d];
    });

    return {
      amount: safeAmt,
      whole,
      coins,
      counts,
      billCount
    };
  }

  function formatBreakdownText(breakdown, symbol, forPdf) {
    if (breakdown.amount <= 0) {
      return forPdf ? "-" : "\u2014";
    }

    const parts = [];
    const mult = forPdf ? "x" : "\u00D7";

    ALL_DENOMS.forEach((denom) => {
      const qty = breakdown.counts[denom];
      if (qty > 0) {
        parts.push(qty + mult + formatDenomUnit(denom, symbol, forPdf));
      }
    });

    if (breakdown.coins > 0) {
      parts.push("+" + formatMoney(breakdown.coins, symbol, forPdf) + " coins");
    }

    return parts.length ? parts.join(", ") : (forPdf ? "-" : "\u2014");
  }

  function computeEnvelopeModel(state) {
    const activeDenoms = getActiveDenoms(state.maxBill);
    const masterCounts = {};
    ALL_DENOMS.forEach((d) => {
      masterCounts[d] = 0;
    });

    let totalCash = 0;
    let totalBills = 0;
    let totalCoins = 0;

    const rows = state.envelopes.map((entry) => {
      const bd = breakdownAmount(entry.amount, activeDenoms);
      totalCash = round2(totalCash + bd.amount);
      totalBills += bd.billCount;
      totalCoins = round2(totalCoins + bd.coins);

      ALL_DENOMS.forEach((d) => {
        masterCounts[d] += bd.counts[d];
      });

      return {
        id: entry.id,
        name: String(entry.name || "").trim(),
        amount: bd.amount,
        hasAmount: String(entry.amount || "").trim() !== "",
        breakdown: bd
      };
    });

    const tellerRows = ALL_DENOMS.map((denom) => {
      const qty = masterCounts[denom];
      return {
        denom,
        qty,
        subtotal: round2(qty * denom)
      };
    });

    return {
      activeDenoms,
      maxAllowedDenom: activeDenoms[0],
      rows,
      tellerRows,
      masterCounts,
      totalCash,
      totalBills,
      totalCoins
    };
  }

  // ------------------------------------------------------------------------
  // Main Initializer
  // ------------------------------------------------------------------------
  function initPaycheckWorksheet() {
    const shell = document.getElementById("pbw-shell");
    if (!shell) {
      return;
    }

    const el = {
      shell,
      modePaycheckBtn: document.getElementById("pbw-mode-paycheck"),
      modeEnvelopeBtn: document.getElementById("pbw-mode-envelope"),
      paperLetterBtn: document.getElementById("pbw-paper-letter"),
      paperA4Btn: document.getElementById("pbw-paper-a4"),
      currencySelect: document.getElementById("pbw-currency"),
      frequencySelect: document.getElementById("pbw-frequency"),
      form: document.getElementById("pbw-form"),
      paycheckLabelInput: document.getElementById("pbw-paycheck-label"),
      payDateInput: document.getElementById("pbw-pay-date"),
      takeHomeInput: document.getElementById("pbw-take-home"),
      addItemBtn: document.getElementById("pbw-add-item"),
      itemsList: document.getElementById("pbw-items-list"),
      itemRowTpl: document.getElementById("pbw-item-row-tpl"),
      envTitleInput: document.getElementById("pbw-env-title"),
      maxBillSelect: document.getElementById("pbw-max-bill"),
      addEnvBtn: document.getElementById("pbw-add-env"),
      envelopesList: document.getElementById("pbw-envelopes-list"),
      envRowTpl: document.getElementById("pbw-env-row-tpl"),
      tellerLiveTotal: document.getElementById("pbw-teller-live-total"),
      tellerLiveGrid: document.getElementById("pbw-teller-live-grid"),
      notesInput: document.getElementById("pbw-notes"),
      sumLabel1: document.getElementById("pbw-sum-label-1"),
      sumVal1: document.getElementById("pbw-sum-val-1"),
      sumLabel2: document.getElementById("pbw-sum-label-2"),
      sumVal2: document.getElementById("pbw-sum-val-2"),
      sumLabel3: document.getElementById("pbw-sum-label-3"),
      sumVal3: document.getElementById("pbw-sum-val-3"),
      sumLabel4: document.getElementById("pbw-sum-label-4"),
      sumVal4: document.getElementById("pbw-sum-val-4"),
      downloadBtn: document.getElementById("pbw-download-pdf"),
      clearBtn: document.getElementById("pbw-clear-btn"),
      resetBtn: document.getElementById("pbw-reset-btn"),
      statusBox: document.getElementById("pbw-status"),
      previewMeta: document.getElementById("pbw-preview-meta"),
      paperSheet: document.getElementById("pbw-paper-sheet"),
      sheetPTitle: document.getElementById("pbw-sheet-p-title"),
      sheetPSubtitle: document.getElementById("pbw-sheet-p-subtitle"),
      sheetPDate: document.getElementById("pbw-sheet-p-date"),
      sheetPIncome: document.getElementById("pbw-sheet-p-income"),
      sheetPAllocated: document.getElementById("pbw-sheet-p-allocated"),
      sheetPLeftover: document.getElementById("pbw-sheet-p-leftover"),
      sheetPStatusText: document.getElementById("pbw-sheet-p-status-text"),
      sheetPTbody: document.getElementById("pbw-sheet-p-tbody"),
      sheetPFootTotal: document.getElementById("pbw-sheet-p-foot-total"),
      sheetETitle: document.getElementById("pbw-sheet-e-title"),
      sheetESubtitle: document.getElementById("pbw-sheet-e-subtitle"),
      sheetEFreq: document.getElementById("pbw-sheet-e-freq"),
      sheetTellerDate: document.getElementById("pbw-sheet-teller-date"),
      sheetTellerTbody: document.getElementById("pbw-sheet-teller-tbody"),
      sheetTellerQtyTotal: document.getElementById("pbw-sheet-teller-qty-total"),
      sheetTellerCashTotal: document.getElementById("pbw-sheet-teller-cash-total"),
      sheetEnvTbody: document.getElementById("pbw-sheet-env-tbody"),
      sheetEnvFootTotal: document.getElementById("pbw-sheet-env-foot-total"),
      sheetEnvFootCount: document.getElementById("pbw-sheet-env-foot-count"),
      sheetNotesHeading: document.getElementById("pbw-sheet-notes-heading"),
      sheetNotesContent: document.getElementById("pbw-sheet-notes-content"),
      mobilePreviewBtn: document.getElementById("pbw-mobile-preview-btn"),
      mobileDownloadBtn: document.getElementById("pbw-mobile-download-btn"),
      modal: document.getElementById("pbw-preview-modal"),
      modalZoomStage: document.getElementById("pbw-modal-zoom-stage"),
      modalSheetHost: document.getElementById("pbw-modal-sheet-host"),
      modalCloseBtn: document.getElementById("pbw-modal-close"),
      modalDownloadBtn: document.getElementById("pbw-modal-download-btn"),
      zoomOutBtn: document.getElementById("pbw-zoom-out"),
      zoomInBtn: document.getElementById("pbw-zoom-in"),
      zoomLevelOut: document.getElementById("pbw-zoom-level")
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

    function renderItemRows() {
      if (!el.itemsList || !el.itemRowTpl) {
        return;
      }
      el.itemsList.innerHTML = "";
      if (state.items.length === 0) {
        el.itemsList.appendChild(
          createEmptyHint("No bills or expenses listed yet. Click + Add Bill / Expense, or download a blank sheet.")
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.items.forEach((entry) => {
        const clone = el.itemRowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".pbw-item-row");
        const nameInput = clone.querySelector(".pbw-item-name");
        const dueInput = clone.querySelector(".pbw-item-due");
        const amountInput = clone.querySelector(".pbw-item-amount");

        rowEl.dataset.rowId = entry.id;
        nameInput.value = entry.name;
        dueInput.value = entry.due;
        amountInput.value = entry.amount;

        frag.appendChild(clone);
      });

      el.itemsList.appendChild(frag);
    }

    function renderEnvelopeRows() {
      if (!el.envelopesList || !el.envRowTpl) {
        return;
      }
      el.envelopesList.innerHTML = "";
      if (state.envelopes.length === 0) {
        el.envelopesList.appendChild(
          createEmptyHint("No cash envelopes added yet. Click + Add Cash Envelope, or print a blank teller slip.")
        );
        return;
      }

      const activeDenoms = getActiveDenoms(state.maxBill);
      const frag = document.createDocumentFragment();

      state.envelopes.forEach((entry) => {
        const clone = el.envRowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".pbw-env-row");
        const nameInput = clone.querySelector(".pbw-env-name");
        const amountInput = clone.querySelector(".pbw-env-amount");
        const pillOut = clone.querySelector(".pbw-env-breakdown-pill");

        rowEl.dataset.rowId = entry.id;
        nameInput.value = entry.name;
        amountInput.value = entry.amount;
        if (pillOut) {
          const bd = breakdownAmount(entry.amount, activeDenoms);
          pillOut.textContent = formatBreakdownText(bd, state.currency, false);
        }

        frag.appendChild(clone);
      });

      el.envelopesList.appendChild(frag);
    }

    function syncControlsFromState() {
      el.shell.setAttribute("data-mode", state.mode);
      if (el.paperSheet) {
        el.paperSheet.setAttribute("data-sheet-mode", state.mode);
        el.paperSheet.setAttribute("data-paper", state.paper);
      }

      const isPaycheck = state.mode === "paycheck-plan";
      if (el.modePaycheckBtn) {
        el.modePaycheckBtn.classList.toggle("is-active", isPaycheck);
        el.modePaycheckBtn.setAttribute("aria-checked", String(isPaycheck));
      }
      if (el.modeEnvelopeBtn) {
        el.modeEnvelopeBtn.classList.toggle("is-active", !isPaycheck);
        el.modeEnvelopeBtn.setAttribute("aria-checked", String(!isPaycheck));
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
      if (el.frequencySelect) {
        el.frequencySelect.value = state.frequency;
      }
      if (el.paycheckLabelInput) {
        el.paycheckLabelInput.value = state.paycheckLabel;
      }
      if (el.payDateInput) {
        el.payDateInput.value = state.payDate;
      }
      if (el.takeHomeInput) {
        el.takeHomeInput.value = state.takeHome;
      }
      if (el.envTitleInput) {
        el.envTitleInput.value = state.envTitle;
      }
      if (el.maxBillSelect) {
        el.maxBillSelect.value = state.maxBill;
      }
      if (el.notesInput) {
        el.notesInput.value = state.notes;
      }
    }

    function buildPaycheckStatusLine(plan, sym, forPdf) {
      if (plan.statusType === "blank") {
        return "Enter your take-home pay and bills to calculate your zero-based balance.";
      }
      if (plan.statusType === "balanced") {
        return "Zero-Based Balanced! Every unit of this paycheck is assigned.";
      }
      if (plan.statusType === "positive") {
        return (
          formatMoney(plan.leftover, sym, forPdf) +
          " left unassigned - direct toward savings, sinking funds, or debt payoff."
        );
      }
      return (
        "Over Paycheck by " +
        formatMoney(Math.abs(plan.leftover), sym, forPdf) +
        " - reduce planned spending or shift a bill to the next payday."
      );
    }

    function updateEnvelopeRowPills(envModel, sym) {
      if (!el.envelopesList) {
        return;
      }
      envModel.rows.forEach((row) => {
        const domRow = el.envelopesList.querySelector('[data-row-id="' + row.id + '"]');
        if (!domRow) {
          return;
        }
        const pillOut = domRow.querySelector(".pbw-env-breakdown-pill");
        if (pillOut) {
          pillOut.textContent = formatBreakdownText(row.breakdown, sym, false);
        }
      });
    }

    function updateOutputs() {
      const sym = state.currency;
      const plan = computePaycheckModel(state);
      const env = computeEnvelopeModel(state);

      // Keep Mode B inline pills synced without re-rendering focused inputs
      updateEnvelopeRowPills(env, sym);

      // Update Mode B Live Bank Teller Denomination Summary Box
      if (el.tellerLiveTotal) {
        el.tellerLiveTotal.textContent = formatMoney(env.totalCash, sym, false);
      }
      if (el.tellerLiveGrid) {
        el.tellerLiveGrid.innerHTML = "";
        const chipFrag = document.createDocumentFragment();
        env.tellerRows.forEach((tRow) => {
          const chip = document.createElement("div");
          chip.className = "pbw-denom-chip";
          const labelSpan = document.createElement("span");
          labelSpan.textContent = formatDenomPlural(tRow.denom, sym, false);
          const countStrong = document.createElement("strong");
          countStrong.textContent = String(tRow.qty);
          chip.appendChild(labelSpan);
          chip.appendChild(countStrong);
          chipFrag.appendChild(chip);
        });
        el.tellerLiveGrid.appendChild(chipFrag);
      }

      // 1. Context-Aware 4-Metric Live Summary Bar
      if (state.mode === "paycheck-plan") {
        if (el.sumLabel1) el.sumLabel1.textContent = "Take-Home Pay";
        if (el.sumVal1) el.sumVal1.textContent = formatMoney(plan.takeHomePay, sym, false);
        if (el.sumLabel2) el.sumLabel2.textContent = "Total Bills & Expenses";
        if (el.sumVal2) el.sumVal2.textContent = formatMoney(plan.totalAllocated, sym, false);
        if (el.sumLabel3) el.sumLabel3.textContent = "Leftover / Savings";
        if (el.sumVal3) {
          el.sumVal3.textContent = formatMoney(plan.leftover, sym, false);
          el.sumVal3.style.color = plan.statusType === "over" ? "#991b1b" : "";
        }
        if (el.sumLabel4) el.sumLabel4.textContent = "Zero-Based Status";
        if (el.sumVal4) {
          el.sumVal4.textContent = plan.statusLabel;
          el.sumVal4.style.color = plan.statusType === "over" ? "#991b1b" : "";
        }
      } else {
        if (el.sumLabel1) el.sumLabel1.textContent = "Total Cash Withdrawal";
        if (el.sumVal1) el.sumVal1.textContent = formatMoney(env.totalCash, sym, false);
        if (el.sumLabel2) el.sumLabel2.textContent = "Total Envelopes";
        if (el.sumVal2) {
          el.sumVal2.textContent =
            env.rows.length + (env.rows.length === 1 ? " envelope" : " envelopes");
        }
        if (el.sumLabel3) el.sumLabel3.textContent = "Total Bills Count";
        if (el.sumVal3) {
          el.sumVal3.textContent = env.totalBills + (env.totalBills === 1 ? " bill" : " bills");
          el.sumVal3.style.color = "";
        }
        if (env.totalCoins > 0) {
          if (el.sumLabel4) el.sumLabel4.textContent = "Coins / Change";
          if (el.sumVal4) {
            el.sumVal4.textContent = formatMoney(env.totalCoins, sym, false);
            el.sumVal4.style.color = "";
          }
        } else {
          if (el.sumLabel4) el.sumLabel4.textContent = "Largest Bill";
          if (el.sumVal4) {
            el.sumVal4.textContent = formatDenomPlural(env.maxAllowedDenom, sym, false) + " max";
            el.sumVal4.style.color = "";
          }
        }
      }

      // 2. Right WYSIWYG Paper Sheet — Mode A (Paycheck-by-Paycheck Budget)
      const displayPTitle = state.paycheckLabel.trim() || "Paycheck Budget Worksheet";
      const formattedDate = formatPayDate(state.payDate, "____________");

      if (el.sheetPTitle) {
        el.sheetPTitle.textContent = displayPTitle;
      }
      if (el.sheetPSubtitle) {
        el.sheetPSubtitle.textContent = state.frequency + " Paycheck Plan \u2022 Zero-Based Allocation";
      }
      if (el.sheetPDate) {
        el.sheetPDate.textContent = formattedDate;
      }
            const isBlankPlan = plan.statusType === "blank";
      if (el.sheetPIncome) {
        el.sheetPIncome.textContent = isBlankPlan ? "\u00A0" : formatMoney(plan.takeHomePay, sym, false);
      }
      if (el.sheetPAllocated) {
        el.sheetPAllocated.textContent = isBlankPlan ? "\u00A0" : formatMoney(plan.totalAllocated, sym, false);
      }
      if (el.sheetPLeftover) {
        el.sheetPLeftover.textContent = isBlankPlan ? "\u00A0" : formatMoney(plan.leftover, sym, false);
      }
      if (el.sheetPStatusText) {
        el.sheetPStatusText.textContent = buildPaycheckStatusLine(plan, sym, false);
      }

      if (el.sheetPTbody) {
        el.sheetPTbody.innerHTML = "";
        const frag = document.createDocumentFragment();

        if (plan.rows.length === 0) {
          for (let i = 0; i < 8; i += 1) {
            const tr = document.createElement("tr");
            const tdDue = document.createElement("td");
            tdDue.innerHTML = "&nbsp;";
            const tdItem = document.createElement("td");
            tdItem.innerHTML = "&nbsp;";
            const tdAmt = document.createElement("td");
            tdAmt.className = "hbw-num-cell";
            tdAmt.innerHTML = "&nbsp;";
            const tdPaid = document.createElement("td");
            tdPaid.className = "pbw-check-cell";
            const box = document.createElement("span");
            box.className = "pbw-check-box";
            box.setAttribute("aria-hidden", "true");
            tdPaid.appendChild(box);
            tr.appendChild(tdDue);
            tr.appendChild(tdItem);
            tr.appendChild(tdAmt);
            tr.appendChild(tdPaid);
            frag.appendChild(tr);
          }
        } else {
          plan.rows.forEach((row) => {
            const tr = document.createElement("tr");

            const tdDue = document.createElement("td");
            tdDue.textContent = row.due || "\u2014";

            const tdItem = document.createElement("td");
            tdItem.textContent = row.name || "(Untitled bill)";

            const tdAmt = document.createElement("td");
            tdAmt.className = "hbw-num-cell";
            tdAmt.textContent = formatMoney(row.hasAmount ? row.amount : 0, sym, false);

            const tdPaid = document.createElement("td");
            tdPaid.className = "pbw-check-cell";
            const box = document.createElement("span");
            box.className = "pbw-check-box";
            box.setAttribute("aria-hidden", "true");
            tdPaid.appendChild(box);

            tr.appendChild(tdDue);
            tr.appendChild(tdItem);
            tr.appendChild(tdAmt);
            tr.appendChild(tdPaid);
            frag.appendChild(tr);
          });
        }

        el.sheetPTbody.appendChild(frag);
      }

      if (el.sheetPFootTotal) {
        el.sheetPFootTotal.textContent =
          plan.rows.length === 0 ? "\u00A0" : formatMoney(plan.totalAllocated, sym, false);
      }

      // 3. Right WYSIWYG Paper Sheet — Mode B (Cash Stuffing & Bank Teller Slip)
      const displayETitle = state.envTitle.trim() || "Paycheck Cash Stuffing & Teller Slip";

      if (el.sheetETitle) {
        el.sheetETitle.textContent = displayETitle;
      }
      if (el.sheetESubtitle) {
        el.sheetESubtitle.textContent = "Bank Withdrawal Denomination Breakdown & Envelope Checklist";
      }
      if (el.sheetEFreq) {
        el.sheetEFreq.textContent = state.frequency;
      }
            if (el.sheetTellerDate) {
        el.sheetTellerDate.textContent =
          "Date: " + (env.rows.length === 0 ? "____________" : formatPayDate(state.payDate, "____________"));
      }


      if (el.sheetTellerTbody) {
        el.sheetTellerTbody.innerHTML = "";
        const tFrag = document.createDocumentFragment();
        const isBlankEnvelopes = env.rows.length === 0;

        env.tellerRows.forEach((tRow) => {
          const tr = document.createElement("tr");

          const tdDenom = document.createElement("td");
          tdDenom.textContent = formatDenomPlural(tRow.denom, sym, false);

          const tdQty = document.createElement("td");
          tdQty.className = "pbw-center-cell";
          tdQty.textContent = isBlankEnvelopes ? "" : String(tRow.qty);

          const tdSub = document.createElement("td");
          tdSub.className = "hbw-num-cell";
          tdSub.textContent = isBlankEnvelopes ? "" : formatMoney(tRow.subtotal, sym, false);

          tr.appendChild(tdDenom);
          tr.appendChild(tdQty);
          tr.appendChild(tdSub);
          tFrag.appendChild(tr);
        });

        if (env.totalCoins > 0) {
          const trCoins = document.createElement("tr");
          const tdLabel = document.createElement("td");
          tdLabel.textContent = "Coins / Change";
          const tdQty = document.createElement("td");
          tdQty.className = "pbw-center-cell";
          tdQty.textContent = "\u2014";
          const tdSub = document.createElement("td");
          tdSub.className = "hbw-num-cell";
          tdSub.textContent = formatMoney(env.totalCoins, sym, false);
          trCoins.appendChild(tdLabel);
          trCoins.appendChild(tdQty);
          trCoins.appendChild(tdSub);
          tFrag.appendChild(trCoins);
        }

        el.sheetTellerTbody.appendChild(tFrag);
      }

      if (el.sheetTellerQtyTotal) {
        el.sheetTellerQtyTotal.textContent =
          env.rows.length === 0
            ? "\u00A0"
            : env.totalBills + (env.totalBills === 1 ? " bill" : " bills");
      }
      if (el.sheetTellerCashTotal) {
        el.sheetTellerCashTotal.textContent =
          env.rows.length === 0 ? "\u00A0" : formatMoney(env.totalCash, sym, false);
      }

      if (el.sheetEnvTbody) {
        el.sheetEnvTbody.innerHTML = "";
        const eFrag = document.createDocumentFragment();

        if (env.rows.length === 0) {
          for (let i = 0; i < 6; i += 1) {
            const tr = document.createElement("tr");
            const tdCat = document.createElement("td");
            tdCat.innerHTML = "&nbsp;";
            const tdAmt = document.createElement("td");
            tdAmt.className = "hbw-num-cell";
            tdAmt.innerHTML = "&nbsp;";
            const tdBreak = document.createElement("td");
            tdBreak.innerHTML = "&nbsp;";
            const tdChk = document.createElement("td");
            tdChk.className = "pbw-check-cell";
            const box = document.createElement("span");
            box.className = "pbw-check-box";
            box.setAttribute("aria-hidden", "true");
            tdChk.appendChild(box);
            tr.appendChild(tdCat);
            tr.appendChild(tdAmt);
            tr.appendChild(tdBreak);
            tr.appendChild(tdChk);
            eFrag.appendChild(tr);
          }
        } else {
          env.rows.forEach((row) => {
            const tr = document.createElement("tr");

            const tdCat = document.createElement("td");
            tdCat.textContent = row.name || "(Untitled envelope)";

            const tdAmt = document.createElement("td");
            tdAmt.className = "hbw-num-cell";
            tdAmt.textContent = formatMoney(row.hasAmount ? row.amount : 0, sym, false);

            const tdBreak = document.createElement("td");
            tdBreak.textContent = formatBreakdownText(row.breakdown, sym, false);

            const tdChk = document.createElement("td");
            tdChk.className = "pbw-check-cell";
            const box = document.createElement("span");
            box.className = "pbw-check-box";
            box.setAttribute("aria-hidden", "true");
            tdChk.appendChild(box);

            tr.appendChild(tdCat);
            tr.appendChild(tdAmt);
            tr.appendChild(tdBreak);
            tr.appendChild(tdChk);
            eFrag.appendChild(tr);
          });
        }

        el.sheetEnvTbody.appendChild(eFrag);
      }

      if (el.sheetEnvFootTotal) {
        el.sheetEnvFootTotal.textContent =
          env.rows.length === 0 ? "\u00A0" : formatMoney(env.totalCash, sym, false);
      }
      if (el.sheetEnvFootCount) {
        el.sheetEnvFootCount.textContent =
          env.rows.length === 0
            ? "\u00A0"
            : env.rows.length + (env.rows.length === 1 ? " envelope" : " envelopes");
      }

      // 4. Shared Notes Box on Paper Preview
      if (el.sheetNotesHeading) {
        el.sheetNotesHeading.textContent =
          state.mode === "cash-envelope"
            ? "Cash Stuffing & Bank Run Notes"
            : "Paycheck Notes & Savings Goals";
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
    // Single-DOM Mobile Preview Modal Controls (Moves Live #pbw-paper-sheet)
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

    function drawNotesBox(
      doc,
      headingText,
      notesText,
      startY,
      margin,
      printableWidth,
      pageWidth,
      pageHeight,
      boxHeight
    ) {
      const targetBoxH = boxHeight || 22;
      let notesY = startY;

      if (pageHeight - margin - notesY < 38) {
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
      const boxH = 12.8;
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
        doc.setFontSize(valStr.length > 14 ? 8.3 : 9.6);
        doc.setTextColor(17, 17, 17);
        doc.text(valStr, cellX + 2.5, y + 10.3);
      });

      return y + boxH;
    }

    function drawVectorCheckboxInCell(doc, cell) {
      const boxSize = 3.5;
      const bx = cell.x + (cell.width - boxSize) / 2;
      const by = cell.y + (cell.height - boxSize) / 2;
      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.rect(bx, by, boxSize, boxSize, "FD");
    }

    function buildModeAPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const plan = computePaycheckModel(state);
      const sym = state.currency;
      let cursorY = margin;

      const displayTitle = sanitizePdfText(state.paycheckLabel.trim() || "Paycheck Budget Worksheet");
      const subtitle = sanitizePdfText(state.frequency + " Paycheck Plan - Zero-Based Allocation");
      const payDateStr = sanitizePdfText(formatPayDate(state.payDate, "____________"));

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(displayTitle, printableWidth - 46).slice(0, 2);
      const extraTitleOffset = titleLines.length > 1 ? 5.5 : 0;
      doc.text(titleLines.length ? titleLines : ["Paycheck Budget Worksheet"], margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      doc.setTextColor(68, 68, 68);
      doc.text(subtitle, margin, cursorY + 9.8 + extraTitleOffset);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(85, 85, 85);
      doc.text("PAY DATE", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.6);
      doc.setTextColor(17, 17, 17);
      doc.text(payDateStr, pageWidth - margin, cursorY + 9, { align: "right" });

      cursorY += 12 + extraTitleOffset;

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 3.5;

            // 3-Column Summary Strip (Take-Home Pay | Total Allocated | Leftover)
      const isBlankPlan = plan.statusType === "blank";
      cursorY = drawSummaryStrip(
        doc,
        [
          { label: "Take-Home Pay", value: isBlankPlan ? "" : formatMoney(plan.takeHomePay, sym, true) },
          { label: "Total Allocated", value: isBlankPlan ? "" : formatMoney(plan.totalAllocated, sym, true) },
          { label: "Leftover", value: isBlankPlan ? "" : formatMoney(plan.leftover, sym, true) }
        ],
        margin,
        cursorY,
        printableWidth
      );

      cursorY += 3.5;

      // Zero-Based Check Bar
      const statusPdf = sanitizePdfText("Zero-Based Check: " + buildPaycheckStatusLine(plan, sym, true));
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.1);
      const wrappedStatus = doc.splitTextToSize(statusPdf, printableWidth - 6);
      const statusBoxH = Math.max(7.6, wrappedStatus.length * 4 + 3.4);

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, cursorY, printableWidth, statusBoxH, "FD");
      doc.setTextColor(17, 17, 17);
      doc.text(wrappedStatus, margin + 3, cursorY + 4.9);
      cursorY += statusBoxH + 4.5;

      // 4-Column Bills & Expenses Table (18% | 46% | 20% | 16%)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("PAYCHECK BILLS & VARIABLE SPENDING CHECKLIST", margin, cursorY + 2.5);
      cursorY += 4;

      const tableBody =
        plan.rows.length > 0
          ? plan.rows.map((row) => [
              sanitizePdfText(row.due || "-"),
              sanitizePdfText(row.name || "(Untitled bill)"),
              formatMoney(row.hasAmount ? row.amount : 0, sym, true),
              ""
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
        head: [["Due / Note", "Bill / Expense Item", "Planned Amount", "Paid"]],
        body: tableBody,
        foot: [[
          { content: "Total Allocated", colSpan: 2 },
          plan.rows.length > 0 ? formatMoney(plan.totalAllocated, sym, true) : "",
          "-"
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
          1: { cellWidth: printableWidth * 0.46, halign: "left", overflow: "linebreak" },
          2: { cellWidth: printableWidth * 0.20, halign: "right" },
          3: { cellWidth: printableWidth * 0.16, halign: "center" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 2) {
              data.cell.styles.halign = "right";
            } else if (data.column.index === 3) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "left";
            }
          }
        },
        didDrawCell(data) {
          if (data.section === "body" && data.column.index === 3) {
            drawVectorCheckboxInCell(doc, data.cell);
          }
        }
      });

      const afterTableY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 50) + 6;
      drawNotesBox(
        doc,
        "PAYCHECK NOTES & SAVINGS GOALS",
        state.notes,
        afterTableY,
        margin,
        printableWidth,
        pageWidth,
        pageHeight,
        24
      );

      drawFooters(doc, margin, pageWidth, pageHeight);
      return sanitizeFilename(displayTitle, "Paycheck-Budget-Worksheet");
    }

    function buildModeBPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const env = computeEnvelopeModel(state);
      const sym = state.currency;
      let cursorY = margin;

            const displayTitle = sanitizePdfText(state.envTitle.trim() || "Paycheck Cash Stuffing & Teller Slip");
      const payDateStr =
        env.rows.length === 0
          ? "____________"
          : sanitizePdfText(formatPayDate(state.payDate, "____________"));
      const totalCashPdf = env.rows.length > 0 ? formatMoney(env.totalCash, sym, true) : "____________";
      const subtitle = sanitizePdfText(
        state.frequency + " Cash Stuffing - Total Withdrawal: " + totalCashPdf
      );

      // Header
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(displayTitle, printableWidth - 46).slice(0, 2);
      const extraTitleOffset = titleLines.length > 1 ? 5.5 : 0;
      doc.text(titleLines.length ? titleLines : ["Cash Stuffing & Teller Slip"], margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.6);
      doc.setTextColor(68, 68, 68);
      doc.text(subtitle, margin, cursorY + 9.8 + extraTitleOffset);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(85, 85, 85);
      doc.text("BANK RUN DATE", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.6);
      doc.setTextColor(17, 17, 17);
      doc.text(payDateStr, pageWidth - margin, cursorY + 9, { align: "right" });

      cursorY += 12 + extraTitleOffset;

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 4;

      // Table 1: Bank Teller Withdrawal Slip Table (34% | 33% | 33%)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("BANK TELLER CASH WITHDRAWAL SLIP", margin, cursorY + 2.2);
      cursorY += 3.8;

      const isBlank = env.rows.length === 0;
      const tellerBody = env.tellerRows.map((tRow) => [
        sanitizePdfText(formatDenomPlural(tRow.denom, sym, true)),
        isBlank ? "" : String(tRow.qty),
        isBlank ? "" : formatMoney(tRow.subtotal, sym, true)
      ]);

      if (env.totalCoins > 0) {
        tellerBody.push([
          "Coins / Change",
          "-",
          formatMoney(env.totalCoins, sym, true)
        ]);
      }

      doc.autoTable({
        startY: cursorY,
        margin: { top: margin, right: margin, bottom: margin + 5, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Denomination", "Qty Needed", "Subtotal"]],
        body: tellerBody,
        foot: [[
          "Total Cash Withdrawal",
          isBlank ? "" : env.totalBills + (env.totalBills === 1 ? " bill" : " bills"),
          isBlank ? "" : formatMoney(env.totalCash, sym, true)
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8.4,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.1, right: 2.4, bottom: 2.1, left: 2.4 },
          valign: "middle",
          minCellHeight: 6.4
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
          fontSize: 8.4,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: printableWidth * 0.34, halign: "left" },
          1: { cellWidth: printableWidth * 0.33, halign: "center" },
          2: { cellWidth: printableWidth * 0.33, halign: "right" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 1) {
              data.cell.styles.halign = "center";
            } else if (data.column.index === 2) {
              data.cell.styles.halign = "right";
            } else {
              data.cell.styles.halign = "left";
            }
          }
        }
      });

      // Table 2: Cash Envelopes Checklist Table (36% | 20% | 28% | 16%)
      let envSectionY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 60) + 6;
      if (pageHeight - margin - envSectionY < 38) {
        doc.addPage();
        envSectionY = margin;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("CASH ENVELOPES STUFFING CHECKLIST", margin, envSectionY + 2.2);
      envSectionY += 3.8;

      const envBody =
        env.rows.length > 0
          ? env.rows.map((row) => [
              sanitizePdfText(row.name || "(Untitled envelope)"),
              formatMoney(row.hasAmount ? row.amount : 0, sym, true),
              sanitizePdfText(formatBreakdownText(row.breakdown, sym, true)),
              ""
            ])
          : Array.from({ length: 8 }, () => ["", "", "", ""]);

      doc.autoTable({
        startY: envSectionY,
        margin: { top: margin, right: margin, bottom: margin + 5, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Envelope Category", "Cash Amount", "Bill Breakdown", "Stuffed"]],
        body: envBody,
        foot: [[
          "Total Envelopes",
          isBlank ? "" : formatMoney(env.totalCash, sym, true),
          isBlank ? "" : env.rows.length + (env.rows.length === 1 ? " envelope" : " envelopes"),
          "-"
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8.4,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.2, right: 2.2, bottom: 2.2, left: 2.2 },
          valign: "middle",
          minCellHeight: 6.8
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
          fontSize: 8.3,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: printableWidth * 0.36, halign: "left", overflow: "linebreak" },
          1: { cellWidth: printableWidth * 0.20, halign: "right" },
          2: { cellWidth: printableWidth * 0.28, halign: "left", overflow: "linebreak" },
          3: { cellWidth: printableWidth * 0.16, halign: "center" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 1) {
              data.cell.styles.halign = "right";
            } else if (data.column.index === 3) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "left";
            }
          }
        },
        didDrawCell(data) {
          if (data.section === "body" && data.column.index === 3) {
            drawVectorCheckboxInCell(doc, data.cell);
          }
        }
      });

      const afterEnvY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : envSectionY + 50) + 6;
      drawNotesBox(
        doc,
        "CASH STUFFING & BANK RUN NOTES",
        state.notes,
        afterEnvY,
        margin,
        printableWidth,
        pageWidth,
        pageHeight,
        22
      );

      drawFooters(doc, margin, pageWidth, pageHeight);
      return sanitizeFilename(displayTitle, "Cash-Envelope-Teller-Slip");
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

      if (typeof doc.autoTable !== "function") {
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
        state.mode === "cash-envelope"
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
          (state.mode === "cash-envelope" ? "Cash Envelope Teller Slip" : "Paycheck Budget Sheet") +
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

    // Mode Switcher
    [el.modePaycheckBtn, el.modeEnvelopeBtn].filter(Boolean).forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-mode");
        if (!VALID_MODES.includes(nextMode) || state.mode === nextMode) {
          return;
        }
        state.mode = nextMode;
        syncControlsFromState();
        persistAndRefresh();
        setStatus(
          nextMode === "paycheck-plan"
            ? "Switched to Paycheck-by-Paycheck Budget mode."
            : "Switched to Cash Envelope & Bank Teller Slip mode."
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

    if (el.frequencySelect) {
      el.frequencySelect.addEventListener("change", () => {
        if (VALID_FREQUENCIES.includes(el.frequencySelect.value)) {
          state.frequency = el.frequencySelect.value;
          persistAndRefresh();
        }
      });
    }

    // Mode A Inputs
    if (el.paycheckLabelInput) {
      el.paycheckLabelInput.addEventListener("input", () => {
        state.paycheckLabel = el.paycheckLabelInput.value;
        persistAndRefresh();
      });
    }

    if (el.payDateInput) {
      el.payDateInput.addEventListener("change", () => {
        state.payDate = el.payDateInput.value;
        persistAndRefresh();
      });
      el.payDateInput.addEventListener("input", () => {
        state.payDate = el.payDateInput.value;
        persistAndRefresh();
      });
    }

    if (el.takeHomeInput) {
      el.takeHomeInput.addEventListener("input", () => {
        state.takeHome = el.takeHomeInput.value;
        persistAndRefresh();
      });
      el.takeHomeInput.addEventListener("focus", () => safeSelectOnDesktop(el.takeHomeInput));
    }

    // Add Mode A Item + Smooth Scroll & Focus
    if (el.addItemBtn) {
      el.addItemBtn.addEventListener("click", () => {
        const newItem = {
          id: nextId("item"),
          due: "",
          name: "",
          amount: ""
        };
        state.items.push(newItem);
        renderItemRows();
        persistAndRefresh();

        const domRow = el.itemsList ? el.itemsList.querySelector('[data-row-id="' + newItem.id + '"]') : null;
        if (domRow) {
          const nameInput = domRow.querySelector(".pbw-item-name");
          domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
          if (nameInput) {
            nameInput.focus();
          }
        }
        setStatus("Added a new bill or expense row.");
      });
    }

    // Mode A Dynamic Items Delegation
    if (el.itemsList) {
      el.itemsList.addEventListener("input", (event) => {
        const rowEl = event.target.closest(".pbw-item-row");
        if (!rowEl) {
          return;
        }
        const itemData = state.items.find((entry) => entry.id === rowEl.dataset.rowId);
        if (!itemData) {
          return;
        }

        if (event.target.classList.contains("pbw-item-name")) {
          itemData.name = event.target.value;
        } else if (event.target.classList.contains("pbw-item-due")) {
          itemData.due = event.target.value;
        } else if (event.target.classList.contains("pbw-item-amount")) {
          itemData.amount = event.target.value;
        }
        persistAndRefresh();
      });

      el.itemsList.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".pbw-item-remove");
        if (!removeBtn) {
          return;
        }
        const rowEl = removeBtn.closest(".pbw-item-row");
        if (!rowEl) {
          return;
        }
        state.items = state.items.filter((entry) => entry.id !== rowEl.dataset.rowId);
        renderItemRows();
        persistAndRefresh();
        setStatus("Removed bill or expense row.");
      });

      el.itemsList.addEventListener("focusin", (event) => {
        if (event.target.classList.contains("pbw-item-amount")) {
          safeSelectOnDesktop(event.target);
        }
      });
    }

    // Mode B Inputs
    if (el.envTitleInput) {
      el.envTitleInput.addEventListener("input", () => {
        state.envTitle = el.envTitleInput.value;
        persistAndRefresh();
      });
    }

    if (el.maxBillSelect) {
      el.maxBillSelect.addEventListener("change", () => {
        if (VALID_MAX_BILLS.includes(el.maxBillSelect.value)) {
          state.maxBill = el.maxBillSelect.value;
          persistAndRefresh();
        }
      });
    }

    // Add Mode B Envelope + Smooth Scroll & Focus
    if (el.addEnvBtn) {
      el.addEnvBtn.addEventListener("click", () => {
        const newEnv = {
          id: nextId("env"),
          name: "",
          amount: ""
        };
        state.envelopes.push(newEnv);
        renderEnvelopeRows();
        persistAndRefresh();

        const domRow = el.envelopesList ? el.envelopesList.querySelector('[data-row-id="' + newEnv.id + '"]') : null;
        if (domRow) {
          const nameInput = domRow.querySelector(".pbw-env-name");
          domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
          if (nameInput) {
            nameInput.focus();
          }
        }
        setStatus("Added a new cash envelope category.");
      });
    }

    // Mode B Dynamic Envelopes Delegation
    if (el.envelopesList) {
      el.envelopesList.addEventListener("input", (event) => {
        const rowEl = event.target.closest(".pbw-env-row");
        if (!rowEl) {
          return;
        }
        const envData = state.envelopes.find((entry) => entry.id === rowEl.dataset.rowId);
        if (!envData) {
          return;
        }

        if (event.target.classList.contains("pbw-env-name")) {
          envData.name = event.target.value;
        } else if (event.target.classList.contains("pbw-env-amount")) {
          envData.amount = event.target.value;
        }
        persistAndRefresh();
      });

      el.envelopesList.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".pbw-env-remove");
        if (!removeBtn) {
          return;
        }
        const rowEl = removeBtn.closest(".pbw-env-row");
        if (!rowEl) {
          return;
        }
        state.envelopes = state.envelopes.filter((entry) => entry.id !== rowEl.dataset.rowId);
        renderEnvelopeRows();
        persistAndRefresh();
        setStatus("Removed cash envelope category.");
      });

      el.envelopesList.addEventListener("focusin", (event) => {
        if (event.target.classList.contains("pbw-env-amount")) {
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
                        if (state.mode === "paycheck-plan") {
          state.payDate = "";
          state.takeHome = "";
          state.items = [];
          state.notes = "";
          if (!state.paycheckLabel.trim()) {
            state.paycheckLabel = "Paycheck Budget Worksheet";
          }
        } else {
          state.envelopes = [];
          state.notes = "";
          if (!state.envTitle.trim()) {
            state.envTitle = "Paycheck Cash Stuffing & Teller Slip";
          }
        }
        syncControlsFromState();
        renderItemRows();
        renderEnvelopeRows();
        persistAndRefresh();
        setStatus("Cleared entries. Add your own lines or download a blank printable sheet.");
      });
    }

    // Reset Defaults
    if (el.resetBtn) {
      el.resetBtn.addEventListener("click", () => {
        const currentMode = state.mode;
        state = createDefaultState();
        state.mode = currentMode;
        syncControlsFromState();
        renderItemRows();
        renderEnvelopeRows();
        persistAndRefresh();
        setStatus("Restored sample bi-weekly paycheck and cash stuffing defaults.");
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
      renderItemRows();
      renderEnvelopeRows();
      updateOutputs();
    } catch (err) {
      setStatus("Init error: " + (err && err.message ? err.message : String(err)));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPaycheckWorksheet);
  } else {
    initPaycheckWorksheet();
  }
})();
