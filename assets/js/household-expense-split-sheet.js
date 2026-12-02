(() => {
  "use strict";

  const STORAGE_KEY = "hes_split_sheet_v1";
  const SHARED_PAID_BY = "__shared__";
  const MIN_MEMBERS = 2;
  const MAX_MEMBERS = 6;

  const VALID_MODES = ["equal", "custom"];
  const VALID_PAPERS = ["letter", "a4"];
  const VALID_CURRENCIES = ["$", "C$", "£", "A$", "€", "₹", "¥"];
  const VALID_SPLITS = ["default", "equal"];
  const VALID_MONTHS = [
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

  function getDefaultMonthName() {
    const idx = new Date().getMonth();
    return VALID_MONTHS[idx] || "November";
  }

  function getDefaultYear() {
    const yr = new Date().getFullYear();
    return yr >= 2020 && yr <= 2099 ? String(yr) : "2026";
  }

  function createDefaultState() {
    const alexId = nextId("mem");
    const jordanId = nextId("mem");
    const taylorId = nextId("mem");

    return {
      mode: "equal",
      paper: "letter",
      currency: "$",
      month: getDefaultMonthName(),
      year: getDefaultYear(),
      title: "Apartment 4B \u2014 Shared Expense Split",
      paymentNote: "Due by the 1st via Zelle / Venmo \u2014 No account numbers",
      notes: "",
      members: [
        { id: alexId, name: "Alex", pct: "40" },
        { id: jordanId, name: "Jordan", pct: "35" },
        { id: taylorId, name: "Taylor", pct: "25" }
      ],
      expenses: [
        { id: nextId("exp"), name: "Monthly Rent", amount: "2100", splitRule: "default", paidBy: alexId },
        { id: nextId("exp"), name: "Electric & Gas", amount: "150", splitRule: "equal", paidBy: jordanId },
        { id: nextId("exp"), name: "Fiber Internet", amount: "75", splitRule: "equal", paidBy: jordanId },
        { id: nextId("exp"), name: "Shared Groceries", amount: "300", splitRule: "equal", paidBy: taylorId }
      ]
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

  function parsePct(rawValue) {
    const val = parseNonNegative(rawValue);
    return val > 100 ? 100 : val;
  }

    function formatPct(num) {
    const safe = roundMoney(num);
    if (Math.abs(safe - Math.round(safe)) < 0.005) {
      return String(Math.round(safe));
    }
    return safe.toFixed(2).replace(/\.?0+$/, "");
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

  function sanitizePdfText(str) {
    return String(str || "")
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2022/g, "*")
      .replace(/\u00A0/g, " ");
  }

  function sanitizeFilename(title) {
    const base = String(title || "")
      .trim()
      .replace(/[^a-zA-Z0-9\s-_]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    return (base || "Shared-Household-Expense-Split") + ".pdf";
  }

  function distributeCents(totalCents, weights) {
    const count = weights.length;
    if (count === 0) {
      return [];
    }
    if (totalCents <= 0) {
      return new Array(count).fill(0);
    }

    let weightSum = 0;
    for (let i = 0; i < count; i += 1) {
      weightSum += weights[i] > 0 ? weights[i] : 0;
    }

    const normalized = weights.map((w) => (weightSum > 0 ? (w > 0 ? w : 0) / weightSum : 1 / count));
    const floors = [];
    const remainders = [];
    let allocated = 0;

    for (let i = 0; i < count; i += 1) {
      const exact = totalCents * normalized[i];
      const base = Math.floor(exact + 1e-9);
      floors.push(base);
      allocated += base;
      remainders.push({ idx: i, frac: exact - base });
    }

    let leftover = totalCents - allocated;
    remainders.sort((a, b) => (b.frac !== a.frac ? b.frac - a.frac : a.idx - b.idx));
    for (let i = 0; i < leftover; i += 1) {
      floors[remainders[i % count].idx] += 1;
    }

    return floors;
  }

  function getMemberDisplayName(member, index) {
    const trimmed = String(member && member.name ? member.name : "").trim();
    return trimmed || ("Person " + (index + 1));
  }

  function normalizeState(parsed) {
    if (!parsed || typeof parsed !== "object") {
      return createDefaultState();
    }

    let members = [];
    if (Array.isArray(parsed.members)) {
      members = parsed.members.slice(0, MAX_MEMBERS).map((m, idx) => {
        const safe = m && typeof m === "object" ? m : {};
        return {
          id: typeof safe.id === "string" && safe.id ? safe.id : nextId("mem"),
          name: typeof safe.name === "string" ? safe.name.slice(0, 24) : ("Person " + (idx + 1)),
          pct: safe.pct !== undefined && safe.pct !== null ? String(safe.pct) : ""
        };
      });
    }

    while (members.length < MIN_MEMBERS) {
      members.push({
        id: nextId("mem"),
        name: "Person " + (members.length + 1),
        pct: "50"
      });
    }

    const validMemberIds = new Set(members.map((m) => m.id));
    let expenses = [];
    if (Array.isArray(parsed.expenses)) {
      expenses = parsed.expenses.map((exp) => {
        const safe = exp && typeof exp === "object" ? exp : {};
        const rawPaidBy = typeof safe.paidBy === "string" ? safe.paidBy : SHARED_PAID_BY;
        return {
          id: typeof safe.id === "string" && safe.id ? safe.id : nextId("exp"),
          name: typeof safe.name === "string" ? safe.name.slice(0, 48) : "",
          amount: safe.amount !== undefined && safe.amount !== null ? String(safe.amount) : "",
          splitRule: VALID_SPLITS.includes(safe.splitRule) ? safe.splitRule : "default",
          paidBy: rawPaidBy !== SHARED_PAID_BY && validMemberIds.has(rawPaidBy) ? rawPaidBy : SHARED_PAID_BY
        };
      });
    }

    return {
      mode: VALID_MODES.includes(parsed.mode) ? parsed.mode : "equal",
      paper: VALID_PAPERS.includes(parsed.paper) ? parsed.paper : "letter",
      currency: VALID_CURRENCIES.includes(parsed.currency) ? parsed.currency : "$",
      month: VALID_MONTHS.includes(parsed.month) ? parsed.month : getDefaultMonthName(),
      year: sanitizeYear(parsed.year),
      title: typeof parsed.title === "string" ? parsed.title.slice(0, 60) : "Shared Household Expense Split",
      paymentNote: typeof parsed.paymentNote === "string" ? parsed.paymentNote.slice(0, 90) : "",
      notes: typeof parsed.notes === "string" ? parsed.notes.slice(0, 240) : "",
      members,
      expenses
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

  function computeSplitModel(state) {
    const memberCount = state.members.length;
    const isCustomMode = state.mode === "custom";

    let rawPctSum = 0;
    const rawPcts = state.members.map((m) => {
      const p = parsePct(m.pct);
      rawPctSum = roundMoney(rawPctSum + p);
      return p;
    });

    const isPctValid = !isCustomMode || Math.abs(rawPctSum - 100) < 0.005;
    const equalWeights = new Array(memberCount).fill(1);
    const customWeights = rawPctSum > 0 ? rawPcts : equalWeights;

    const memberStats = state.members.map((m, idx) => ({
      id: m.id,
      name: getMemberDisplayName(m, idx),
      displayPct: isCustomMode ? rawPcts[idx] : roundMoney(100 / memberCount),
      fairShareCents: 0,
      upfrontShareCents: 0,
      unpaidShareCents: 0,
      paidCents: 0,
      fairShare: 0,
      alreadyPaid: 0,
      netBalance: 0,
      upfrontNet: 0,
      unpaidShare: 0
    }));

    const memberIdxById = new Map();
    memberStats.forEach((ms, idx) => {
      memberIdxById.set(ms.id, idx);
    });

    let totalExpensesCents = 0;
    let totalUpfrontCents = 0;
    let totalUnpaidCents = 0;

    const expenseRows = state.expenses.map((exp, idx) => {
      const cost = parseNonNegative(exp.amount);
      const costCents = Math.round(cost * 100);
      totalExpensesCents += costCents;

      const useCustomForRow = isCustomMode && exp.splitRule === "default";
      const sharesCents = distributeCents(costCents, useCustomForRow ? customWeights : equalWeights);

      const isPaidUpfront = exp.paidBy !== SHARED_PAID_BY && memberIdxById.has(exp.paidBy);
      let paidByName = "Shared / Unpaid";

      if (isPaidUpfront) {
        totalUpfrontCents += costCents;
        const payerIdx = memberIdxById.get(exp.paidBy);
        memberStats[payerIdx].paidCents += costCents;
        paidByName = memberStats[payerIdx].name;
      } else {
        totalUnpaidCents += costCents;
      }

      for (let i = 0; i < memberCount; i += 1) {
        memberStats[i].fairShareCents += sharesCents[i];
        if (isPaidUpfront) {
          memberStats[i].upfrontShareCents += sharesCents[i];
        } else {
          memberStats[i].unpaidShareCents += sharesCents[i];
        }
      }

      const equalPerPerson = memberCount > 0 ? roundMoney(cost / memberCount) : 0;

      return {
        id: exp.id,
        name: String(exp.name || "").trim() || ("Expense " + (idx + 1)),
        cost,
      splitLabel: useCustomForRow ? "Custom %" : "Equal",
        paidByName,
        isCustomForRow: useCustomForRow,
        equalPerPerson,

        shares: sharesCents.map((c) => roundMoney(c / 100))
      };
    });

    memberStats.forEach((ms) => {
      ms.fairShare = roundMoney(ms.fairShareCents / 100);
      ms.alreadyPaid = roundMoney(ms.paidCents / 100);
      ms.netBalance = roundMoney((ms.paidCents - ms.fairShareCents) / 100);
      ms.upfrontNet = roundMoney((ms.paidCents - ms.upfrontShareCents) / 100);
      ms.unpaidShare = roundMoney(ms.unpaidShareCents / 100);
    });

    // Greedy Minimum-Transaction Settlement Algorithm (for upfront-paid expenses)
    const debtors = [];
    const creditors = [];

    memberStats.forEach((ms) => {
      const diffCents = ms.paidCents - ms.upfrontShareCents;
      if (diffCents < 0) {
        debtors.push({ name: ms.name, cents: -diffCents });
      } else if (diffCents > 0) {
        creditors.push({ name: ms.name, cents: diffCents });
      }
    });

    debtors.sort((a, b) => b.cents - a.cents);
    creditors.sort((a, b) => b.cents - a.cents);

    const transfers = [];
    let dIdx = 0;
    let cIdx = 0;

    while (dIdx < debtors.length && cIdx < creditors.length) {
      const debtor = debtors[dIdx];
      const creditor = creditors[cIdx];
      const transferCents = Math.min(debtor.cents, creditor.cents);

      if (transferCents > 0) {
        transfers.push({
          from: debtor.name,
          to: creditor.name,
          amount: roundMoney(transferCents / 100)
        });
      }

      debtor.cents -= transferCents;
      creditor.cents -= transferCents;

      if (debtor.cents <= 0) {
        dIdx += 1;
      }
      if (creditor.cents <= 0) {
        cIdx += 1;
      }
    }

    return {
      isCustomMode,
      rawPctSum,
      isPctValid,
      totalExpenses: roundMoney(totalExpensesCents / 100),
      totalUpfront: roundMoney(totalUpfrontCents / 100),
      totalUnpaid: roundMoney(totalUnpaidCents / 100),
      memberStats,
      expenseRows,
      transfers
    };
  }

    function initSplitSheet() {
    const shell = document.getElementById("hes-shell");
    if (!shell) {
      return;
    }


    const el = {
      shell,
      modeEqualBtn: document.getElementById("hes-mode-equal"),
      modeCustomBtn: document.getElementById("hes-mode-custom"),
      paperLetterBtn: document.getElementById("hes-paper-letter"),
      paperA4Btn: document.getElementById("hes-paper-a4"),
      currencySelect: document.getElementById("hes-currency"),
      monthSelect: document.getElementById("hes-month"),
      yearInput: document.getElementById("hes-year"),
      form: document.getElementById("hes-form"),
      titleInput: document.getElementById("hes-title"),
      paymentNoteInput: document.getElementById("hes-payment-note"),
      shareTotalBadge: document.getElementById("hes-share-total-badge"),
      shareWarning: document.getElementById("hes-share-warning"),
      addMemberBtn: document.getElementById("hes-add-member"),
      membersList: document.getElementById("hes-members-list"),
      memberRowTpl: document.getElementById("hes-member-row-tpl"),
      addExpenseBtn: document.getElementById("hes-add-expense"),
      expensesList: document.getElementById("hes-expenses-list"),
      expenseRowTpl: document.getElementById("hes-expense-row-tpl"),
      notesInput: document.getElementById("hes-notes"),
      totalExpensesOut: document.getElementById("hes-total-expenses"),
      totalPaidUpfrontOut: document.getElementById("hes-total-paid-upfront"),
      totalUnpaidOut: document.getElementById("hes-total-unpaid"),
      liveSharesList: document.getElementById("hes-live-shares"),
      liveSettlementsList: document.getElementById("hes-live-settlements"),
      downloadBtn: document.getElementById("hes-download-pdf"),
      clearBtn: document.getElementById("hes-clear-btn"),
      resetBtn: document.getElementById("hes-reset-btn"),
      statusBox: document.getElementById("hes-status"),
      previewMeta: document.getElementById("hes-preview-meta"),
      paperSheet: document.getElementById("hes-paper-sheet"),
      sheetTitle: document.getElementById("hes-sheet-title"),
      sheetSubtitle: document.getElementById("hes-sheet-subtitle"),
      sheetPeriod: document.getElementById("hes-sheet-period"),
      sheetPaymentBar: document.getElementById("hes-sheet-payment-bar"),
      sheetPaymentText: document.getElementById("hes-sheet-payment-text"),
      sheetTotal: document.getElementById("hes-sheet-total"),
      sheetUpfront: document.getElementById("hes-sheet-upfront"),
      sheetDirect: document.getElementById("hes-sheet-direct"),
      sheetMemberCount: document.getElementById("hes-sheet-member-count"),
      sheetMembersTbody: document.getElementById("hes-sheet-members-tbody"),
      sheetSettlementList: document.getElementById("hes-sheet-settlement-list"),
      sheetExpensesTbody: document.getElementById("hes-sheet-expenses-tbody"),
      sheetExpensesTotal: document.getElementById("hes-sheet-expenses-total"),
      sheetSignoffList: document.getElementById("hes-sheet-signoff-list"),
      sheetNotesContent: document.getElementById("hes-sheet-notes-content"),
      mobilePreviewBtn: document.getElementById("hes-mobile-preview-btn"),
      mobileDownloadBtn: document.getElementById("hes-mobile-download-btn"),
      modal: document.getElementById("hes-preview-modal"),
      modalZoomStage: document.getElementById("hes-modal-zoom-stage"),
      modalSheetHost: document.getElementById("hes-modal-sheet-host"),
      modalCloseBtn: document.getElementById("hes-modal-close"),
      modalDownloadBtn: document.getElementById("hes-modal-download-btn"),
      zoomOutBtn: document.getElementById("hes-zoom-out"),
      zoomInBtn: document.getElementById("hes-zoom-in"),
      zoomLevelOut: document.getElementById("hes-zoom-level")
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

    function populatePaidBySelect(selectEl, selectedValue) {
      selectEl.innerHTML = "";
      const sharedOpt = document.createElement("option");
      sharedOpt.value = SHARED_PAID_BY;
      sharedOpt.textContent = "Shared / Unpaid";
      selectEl.appendChild(sharedOpt);

      let foundSelected = selectedValue === SHARED_PAID_BY;
      state.members.forEach((member, idx) => {
        const opt = document.createElement("option");
        opt.value = member.id;
        opt.textContent = getMemberDisplayName(member, idx);
        if (member.id === selectedValue) {
          foundSelected = true;
        }
        selectEl.appendChild(opt);
      });

      selectEl.value = foundSelected ? selectedValue : SHARED_PAID_BY;
    }

    function syncAllPaidByDropdowns() {
      const validIds = new Set(state.members.map((m) => m.id));
      state.expenses.forEach((exp) => {
        if (exp.paidBy !== SHARED_PAID_BY && !validIds.has(exp.paidBy)) {
          exp.paidBy = SHARED_PAID_BY;
        }
      });

      const rows = el.expensesList.querySelectorAll(".hes-expense-row");
      rows.forEach((rowEl) => {
        const expData = state.expenses.find((e) => e.id === rowEl.dataset.rowId);
        const selectEl = rowEl.querySelector(".hes-expense-paidby");
        if (expData && selectEl) {
          populatePaidBySelect(selectEl, expData.paidBy);
        }
      });
    }

    function renderMemberRows() {
      el.membersList.innerHTML = "";
      const frag = document.createDocumentFragment();
      const canRemove = state.members.length > MIN_MEMBERS;

      state.members.forEach((member) => {
        const clone = el.memberRowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".hes-member-row");
        const nameInput = clone.querySelector(".hes-member-name");
        const pctInput = clone.querySelector(".hes-member-pct");
        const removeBtn = clone.querySelector(".hes-member-remove");

        rowEl.dataset.rowId = member.id;
        nameInput.value = member.name;
        pctInput.value = member.pct;
        removeBtn.disabled = !canRemove;
        removeBtn.title = canRemove ? "Remove household member" : "At least 2 members are required";

        frag.appendChild(clone);
      });

      el.membersList.appendChild(frag);
      el.addMemberBtn.disabled = state.members.length >= MAX_MEMBERS;
      el.addMemberBtn.textContent =
        state.members.length >= MAX_MEMBERS ? "Max 6 People" : "+ Add Person";
    }

    function renderExpenseRows() {
      el.expensesList.innerHTML = "";
      if (state.expenses.length === 0) {
        el.expensesList.appendChild(
          createEmptyHint("No shared expenses added yet. Click + Add Expense, or download a blank printable split sheet.")
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.expenses.forEach((exp) => {
        const clone = el.expenseRowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".hes-expense-row");
        const nameInput = clone.querySelector(".hes-expense-name");
        const amountInput = clone.querySelector(".hes-expense-amount");
        const splitSelect = clone.querySelector(".hes-expense-split");
        const paidBySelect = clone.querySelector(".hes-expense-paidby");

        rowEl.dataset.rowId = exp.id;
        nameInput.value = exp.name;
        amountInput.value = exp.amount;
        splitSelect.value = VALID_SPLITS.includes(exp.splitRule) ? exp.splitRule : "default";
        populatePaidBySelect(paidBySelect, exp.paidBy);

        frag.appendChild(clone);
      });

      el.expensesList.appendChild(frag);
    }

    function syncSettingsControls() {
      el.shell.setAttribute("data-mode", state.mode);

      const isEqual = state.mode === "equal";
      el.modeEqualBtn.classList.toggle("is-active", isEqual);
      el.modeEqualBtn.setAttribute("aria-checked", String(isEqual));
      el.modeCustomBtn.classList.toggle("is-active", !isEqual);
      el.modeCustomBtn.setAttribute("aria-checked", String(!isEqual));

      const isLetter = state.paper === "letter";
      el.paperLetterBtn.classList.toggle("is-active", isLetter);
      el.paperLetterBtn.setAttribute("aria-checked", String(isLetter));
      el.paperA4Btn.classList.toggle("is-active", !isLetter);
      el.paperA4Btn.setAttribute("aria-checked", String(!isLetter));

      el.paperSheet.setAttribute("data-paper", state.paper);
      el.previewMeta.textContent = (isLetter ? "US Letter" : "A4") + " \u2022 Ink-Saver B&W";

      el.currencySelect.value = state.currency;
      el.monthSelect.value = state.month;
      el.yearInput.value = state.year;

      el.titleInput.value = state.title;
      el.paymentNoteInput.value = state.paymentNote;
      el.notesInput.value = state.notes;
    }

    function formatNetLabel(netVal, sym, forPdf) {
      if (netVal > 0.004) {
        return "Gets back " + formatMoney(netVal, sym, forPdf);
      }
      if (netVal < -0.004) {
        return "Owes " + formatMoney(Math.abs(netVal), sym, forPdf);
      }
      return "Settled (" + formatMoney(0, sym, forPdf) + ")";
    }

    function buildSettlementLines(model, sym, forPdf) {
      if (!model.isPctValid) {
        return [
          "Adjust Custom Share percentages to total exactly 100% to finalize settlement."
        ];
      }

      if (state.expenses.length === 0 || model.totalExpenses <= 0) {
        return ["No shared expenses entered yet."];
      }

      const lines = [];

      if (model.totalUpfront <= 0) {
        model.memberStats.forEach((ms) => {
          lines.push(
            ms.name + " contributes " + formatMoney(ms.fairShare, sym, forPdf) + " (direct payment)"
          );
        });
        return lines;
      }

      if (model.transfers.length === 0) {
        lines.push("All upfront payments are already balanced (no reimbursements needed).");
      } else {
        model.transfers.forEach((tr) => {
          lines.push(tr.from + " pays " + tr.to + ": " + formatMoney(tr.amount, sym, forPdf));
        });
      }

      if (model.totalUnpaid > 0) {
        const directParts = model.memberStats
          .filter((ms) => ms.unpaidShare > 0)
          .map((ms) => ms.name + " " + formatMoney(ms.unpaidShare, sym, forPdf));
        if (directParts.length > 0) {
          lines.push("Plus direct unpaid bill shares: " + directParts.join(", "));
        }
      }

      return lines;
    }

    function updateOutputs() {
      const model = computeSplitModel(state);
      const sym = state.currency;

      // 1. Custom Share % Badge & Warning Guard (Null-Safe)
      if (model.isCustomMode) {
        if (el.shareTotalBadge) {
          el.shareTotalBadge.hidden = false;
          el.shareTotalBadge.style.display = "inline-flex";
          el.shareTotalBadge.textContent = "Total Share: " + formatPct(model.rawPctSum) + "%";
          el.shareTotalBadge.classList.toggle("is-valid", model.isPctValid);
          el.shareTotalBadge.classList.toggle("is-invalid", !model.isPctValid);
        }

        if (el.shareWarning) {
          el.shareWarning.hidden = model.isPctValid;
          el.shareWarning.style.display = model.isPctValid ? "none" : "block";
          if (!model.isPctValid) {
            const diff = roundMoney(100 - model.rawPctSum);
            const diffText =
              diff > 0
                ? "Add " + formatPct(diff) + "% more to reach 100%."
                : "Reduce by " + formatPct(Math.abs(diff)) + "% to reach 100%.";
            el.shareWarning.textContent =
              "Custom shares currently total " +
              formatPct(model.rawPctSum) +
              "%. " +
              diffText +
              " Settlement math and PDF export require exactly 100%.";
          }
        }
      } else {
        if (el.shareTotalBadge) {
          el.shareTotalBadge.hidden = true;
          el.shareTotalBadge.style.display = "none";
        }
        if (el.shareWarning) {
          el.shareWarning.hidden = true;
          el.shareWarning.style.display = "none";
        }
      }

      // 2. Left Builder Summary Bar
      if (el.totalExpensesOut) {
        el.totalExpensesOut.textContent = formatMoney(model.totalExpenses, sym, false);
      }
      if (el.totalPaidUpfrontOut) {
        el.totalPaidUpfrontOut.textContent = formatMoney(model.totalUpfront, sym, false);
      }
      if (el.totalUnpaidOut) {
        el.totalUnpaidOut.textContent = formatMoney(model.totalUnpaid, sym, false);
      }

      // 3. Left Builder Live Shares & Who Owes Whom Card
      if (el.liveSharesList) {
        el.liveSharesList.innerHTML = "";
        model.memberStats.forEach((ms) => {
          const li = document.createElement("li");
          const nameSpan = document.createElement("span");
          nameSpan.textContent = ms.name + " (" + formatPct(ms.displayPct) + "%)";

          const valSpan = document.createElement("span");
          if (!model.isPctValid) {
            valSpan.className = "hes-bal-settled";
            valSpan.textContent = "Fix % to 100%";
          } else {
            valSpan.textContent = formatMoney(ms.fairShare, sym, false);
            if (ms.netBalance > 0.004) {
              valSpan.className = "hes-bal-pos";
            } else if (ms.netBalance < -0.004) {
              valSpan.className = "hes-bal-neg";
            } else {
              valSpan.className = "hes-bal-settled";
            }
          }

          li.appendChild(nameSpan);
          li.appendChild(valSpan);
          el.liveSharesList.appendChild(li);
        });
      }

      const settlementLines = buildSettlementLines(model, sym, false);
      if (el.liveSettlementsList) {
        el.liveSettlementsList.innerHTML = "";
        settlementLines.forEach((lineText) => {
          const li = document.createElement("li");
          li.textContent = lineText;
          el.liveSettlementsList.appendChild(li);
        });
      }

      // 4. Single Live WYSIWYG Paper Preview Header & Payment Bar
      const displayTitle = state.title.trim() || "Shared Household Expense Split";
      if (el.sheetTitle) {
        el.sheetTitle.textContent = displayTitle;
      }
      if (el.sheetSubtitle) {
        el.sheetSubtitle.textContent = model.isCustomMode
          ? "Custom Share (%) Split Worksheet"
          : "Equal Split Worksheet";
      }
      if (el.sheetPeriod) {
        el.sheetPeriod.textContent = state.month + " " + sanitizeYear(state.year);
      }

      const paymentNoteTrimmed = state.paymentNote.trim();
      if (el.sheetPaymentBar) {
        el.sheetPaymentBar.hidden = !paymentNoteTrimmed;
        el.sheetPaymentBar.style.display = paymentNoteTrimmed ? "flex" : "none";
      }
      if (el.sheetPaymentText) {
        el.sheetPaymentText.textContent = paymentNoteTrimmed;
      }

      // Sheet KPIs
      if (el.sheetTotal) {
        el.sheetTotal.textContent = formatMoney(model.totalExpenses, sym, false);
      }
      if (el.sheetUpfront) {
        el.sheetUpfront.textContent = formatMoney(model.totalUpfront, sym, false);
      }
      if (el.sheetDirect) {
        el.sheetDirect.textContent = formatMoney(model.totalUnpaid, sym, false);
      }
      if (el.sheetMemberCount) {
        el.sheetMemberCount.textContent = String(state.members.length);
      }

      // 5. Paper Preview: Member Breakdown & Settlement Table
      if (el.sheetMembersTbody) {
        el.sheetMembersTbody.innerHTML = "";
        model.memberStats.forEach((ms) => {
          const tr = document.createElement("tr");

          const tdName = document.createElement("td");
          tdName.textContent = ms.name;

          const tdPct = document.createElement("td");
          tdPct.className = "hes-pct-cell";
          tdPct.textContent = formatPct(ms.displayPct) + "%";

          const tdFair = document.createElement("td");
          tdFair.className = "hbw-num-cell";
          tdFair.textContent = model.isPctValid ? formatMoney(ms.fairShare, sym, false) : "\u2014";

          const tdPaid = document.createElement("td");
          tdPaid.className = "hbw-num-cell";
          tdPaid.textContent = formatMoney(ms.alreadyPaid, sym, false);

          const tdNet = document.createElement("td");
          tdNet.className = "hes-net-cell";
          tdNet.textContent = model.isPctValid ? formatNetLabel(ms.netBalance, sym, false) : "Fix % to 100%";

          tr.appendChild(tdName);
          tr.appendChild(tdPct);
          tr.appendChild(tdFair);
          tr.appendChild(tdPaid);
          tr.appendChild(tdNet);
          el.sheetMembersTbody.appendChild(tr);
        });
      }

      // Paper Preview: Who Owes Whom Box
      if (el.sheetSettlementList) {
        el.sheetSettlementList.innerHTML = "";
        settlementLines.forEach((lineText) => {
          const li = document.createElement("li");
          li.textContent = "\u2022 " + lineText;
          el.sheetSettlementList.appendChild(li);
        });
      }

      // 6. Paper Preview: Itemized Shared Bills Table
      if (el.sheetExpensesTbody) {
        el.sheetExpensesTbody.innerHTML = "";
        if (state.expenses.length === 0) {
          for (let i = 0; i < 6; i += 1) {
            const tr = document.createElement("tr");
            const tdItem = document.createElement("td");
            tdItem.innerHTML = "&nbsp;";
            const tdSplit = document.createElement("td");
            tdSplit.className = "hes-split-cell";
            tdSplit.innerHTML = "&nbsp;";
            const tdPaid = document.createElement("td");
            tdPaid.className = "hes-paidby-cell";
            tdPaid.innerHTML = "&nbsp;";
            const tdCost = document.createElement("td");
            tdCost.className = "hbw-num-cell";
            tdCost.innerHTML = "&nbsp;";
            const tdShare = document.createElement("td");
            tdShare.className = "hbw-num-cell";
            tdShare.innerHTML = "&nbsp;";

            tr.appendChild(tdItem);
            tr.appendChild(tdSplit);
            tr.appendChild(tdPaid);
            tr.appendChild(tdCost);
            tr.appendChild(tdShare);
            el.sheetExpensesTbody.appendChild(tr);
          }
        } else {
          model.expenseRows.forEach((row) => {
            const tr = document.createElement("tr");

            const tdItem = document.createElement("td");
            tdItem.textContent = row.name;

            const tdSplit = document.createElement("td");
            tdSplit.className = "hes-split-cell";
            const tag = document.createElement("span");
            tag.className = "hes-split-tag";
            tag.textContent = row.splitLabel;
            tdSplit.appendChild(tag);

            const tdPaid = document.createElement("td");
            tdPaid.className = "hes-paidby-cell";
            tdPaid.textContent = row.paidByName;

            const tdCost = document.createElement("td");
            tdCost.className = "hbw-num-cell";
            tdCost.textContent = formatMoney(row.cost, sym, false);

            const tdShare = document.createElement("td");
            tdShare.className = "hbw-num-cell";
            if (row.isCustomForRow) {
              tdShare.textContent = model.isPctValid ? "By Share %" : "\u2014";
            } else {
              tdShare.textContent = formatMoney(row.equalPerPerson, sym, false) + " ea";
            }

            tr.appendChild(tdItem);
            tr.appendChild(tdSplit);
            tr.appendChild(tdPaid);
            tr.appendChild(tdCost);
            tr.appendChild(tdShare);
            el.sheetExpensesTbody.appendChild(tr);
          });
        }
      }

      if (el.sheetExpensesTotal) {
        el.sheetExpensesTotal.textContent =
          state.expenses.length === 0 ? "\u00A0" : formatMoney(model.totalExpenses, sym, false);
      }

      // 7. Paper Preview: Settlement Check-Off Grid
      if (el.sheetSignoffList) {
        el.sheetSignoffList.innerHTML = "";
        model.memberStats.forEach((ms) => {
          const item = document.createElement("div");
          item.className = "hes-signoff-item";

          const check = document.createElement("span");
          check.className = "hes-signoff-check";
          check.textContent = "\u2610";

          const nameSpan = document.createElement("span");
          nameSpan.className = "hes-signoff-name";
          nameSpan.textContent = ms.name + ":";

          const line = document.createElement("span");
          line.className = "hes-signoff-line";
          line.textContent = "Initials / Date";

          item.appendChild(check);
          item.appendChild(nameSpan);
          item.appendChild(line);
          el.sheetSignoffList.appendChild(item);
        });
      }

      // 8. Paper Preview: Household Notes Box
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
    // Single-DOM Mobile Preview Modal Controls (Moves Live #hes-paper-sheet)
    // ----------------------------------------------------------------------
    function applyModalZoom() {
      el.modalZoomStage.style.transformOrigin = modalZoom < 1 ? "top center" : "top left";
      el.modalZoomStage.style.transform = "scale(" + modalZoom + ")";
      el.modalZoomStage.style.width = "100%";
      el.zoomLevelOut.textContent = Math.round(modalZoom * 100) + "%";
      el.zoomOutBtn.disabled = modalZoom <= 0.75;
      el.zoomInBtn.disabled = modalZoom >= 1.75;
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
    // Download Confirmation Feedback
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
    function generatePdf(triggerBtn) {
      const model = computeSplitModel(state);

            if (model.isCustomMode && !model.isPctValid) {
        const msg =
          "Custom Share percentages currently total " +
          formatPct(model.rawPctSum) +
          "%. Please adjust member percentages so they add up to exactly 100% before downloading your PDF.";
        setStatus(msg);
        window.alert(msg);
        closePreviewModal();
        const firstPct = el.membersList.querySelector(".hes-member-pct");
        if (firstPct) {
          firstPct.scrollIntoView({ behavior: "smooth", block: "center" });
          firstPct.focus();
        }
        return;
      }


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

      const MARGIN = 12.7; // 0.5 inch safe printer margins on all 4 sides
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const printableWidth = pageWidth - MARGIN * 2;
      const sym = state.currency;

      let cursorY = MARGIN;

      // 1. Header
      const displayTitle = sanitizePdfText(state.title.trim() || "Shared Household Expense Split");
      const subtitle = model.isCustomMode
        ? "Custom Share (%) Split Worksheet"
        : "Equal Split Worksheet";
      const periodText = sanitizePdfText(state.month + " " + sanitizeYear(state.year));

            doc.setFont("helvetica", "bold");
      doc.setFontSize(15.5);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(displayTitle, printableWidth - 46).slice(0, 2);
      const extraTitleOffset = titleLines.length > 1 ? 6 : 0;
      doc.text(titleLines.length ? titleLines : ["Shared Household Expense Split"], MARGIN, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(68, 68, 68);
      doc.text(subtitle, MARGIN, cursorY + 10 + extraTitleOffset);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.8);
      doc.setTextColor(85, 85, 85);
      doc.text("BILLING PERIOD", pageWidth - MARGIN, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(17, 17, 17);
      doc.text(periodText, pageWidth - MARGIN, cursorY + 9, { align: "right" });

      cursorY += 12.5 + extraTitleOffset;

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(MARGIN, cursorY, pageWidth - MARGIN, cursorY);
      cursorY += 3.5;

      // Optional Payment Due & Method Bar
      const paymentNoteClean = sanitizePdfText(state.paymentNote.trim());
      if (paymentNoteClean) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.2);
        const payWrapped = doc.splitTextToSize("Payment Terms: " + paymentNoteClean, printableWidth - 5);
        const payBoxH = Math.max(7.2, payWrapped.length * 4 + 3.2);

        doc.setDrawColor(204, 204, 204);
        doc.setLineWidth(0.25);
        doc.setFillColor(255, 255, 255);
        doc.rect(MARGIN, cursorY, printableWidth, payBoxH, "FD");

        doc.setTextColor(17, 17, 17);
        doc.text(payWrapped, MARGIN + 2.5, cursorY + 4.8);
        cursorY += payBoxH + 3.5;
      }

      // 2. Member Breakdown & Settlement Table
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("MEMBER BREAKDOWN & NET SETTLEMENT", MARGIN, cursorY + 2.5);
      cursorY += 4;

      const memberBody = model.memberStats.map((ms) => [
        sanitizePdfText(ms.name),
        formatPct(ms.displayPct) + "%",
        formatMoney(ms.fairShare, sym, true),
        formatMoney(ms.alreadyPaid, sym, true),
        sanitizePdfText(formatNetLabel(ms.netBalance, sym, true))
      ]);

      doc.autoTable({
        startY: cursorY,
        margin: { top: MARGIN, right: MARGIN, bottom: MARGIN + 5, left: MARGIN },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        rowPageBreak: "avoid",
        head: [["Member Name", "Share %", "Fair Share", "Paid", "Net Balance"]],
        body: memberBody,
        styles: {
          font: "helvetica",
          fontSize: 8.6,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.3, right: 2.4, bottom: 2.3, left: 2.4 },
          valign: "middle",
          minCellHeight: 6.8
        },
        headStyles: {
          fontStyle: "bold",
          fontSize: 8.2,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: printableWidth * 0.26, halign: "left", overflow: "linebreak" },
          1: { cellWidth: printableWidth * 0.13, halign: "center" },
          2: { cellWidth: printableWidth * 0.18, halign: "right" },
          3: { cellWidth: printableWidth * 0.18, halign: "right" },
          4: { cellWidth: printableWidth * 0.25, halign: "right", fontStyle: "bold" }
        },
        didParseCell(data) {
          if (data.section === "head") {
            if (data.column.index === 0) {
              data.cell.styles.halign = "left";
            } else if (data.column.index === 1) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "right";
            }
          }
        }
      });

      cursorY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 28) + 3.5;

      // Who Owes Whom Summary Box
      const pdfSettlementLines = buildSettlementLines(model, sym, true).map((line) =>
        sanitizePdfText("- " + line)
      );
      const wrappedSettlementLines = [];
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      pdfSettlementLines.forEach((line) => {
        const split = doc.splitTextToSize(line, printableWidth - 6);
        split.forEach((s) => wrappedSettlementLines.push(s));
      });

      const settleBoxH = 6.2 + wrappedSettlementLines.length * 4.2 + 2;
      if (pageHeight - MARGIN - cursorY < settleBoxH + 10) {
        doc.addPage();
        cursorY = MARGIN;
      }

      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.35);
      doc.setFillColor(255, 255, 255);
      doc.rect(MARGIN, cursorY, printableWidth, settleBoxH, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(17, 17, 17);
      doc.text("WHO OWES WHOM (SETTLEMENT SUMMARY)", MARGIN + 2.8, cursorY + 4.6);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      let lineY = cursorY + 9.2;
      wrappedSettlementLines.forEach((txt) => {
        doc.text(txt, MARGIN + 2.8, lineY);
        lineY += 4.2;
      });

      cursorY += settleBoxH + 5;

      // 3. Itemized Shared Bills Table
      if (pageHeight - MARGIN - cursorY < 30) {
        doc.addPage();
        cursorY = MARGIN;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("ITEMIZED SHARED BILLS", MARGIN, cursorY + 2.5);
      cursorY += 4;

      const expenseBody =
        state.expenses.length > 0
          ? model.expenseRows.map((row) => [
              sanitizePdfText(row.name),
              row.splitLabel,
              sanitizePdfText(row.paidByName),
              formatMoney(row.cost, sym, true),
              row.isCustomForRow
                ? "By Share %"
                : formatMoney(row.equalPerPerson, sym, true) + " ea"
            ])
          : Array.from({ length: 8 }, () => ["", "", "", "", ""]);

      doc.autoTable({
        startY: cursorY,
        margin: { top: MARGIN, right: MARGIN, bottom: MARGIN + 5, left: MARGIN },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Expense Item", "Split", "Paid By", "Total Cost", "Per-Person"]],
        body: expenseBody,
        foot: [[
          "Total Shared Expenses",
          "",
          "",
          state.expenses.length > 0 ? formatMoney(model.totalExpenses, sym, true) : "",
          ""
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8.6,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.3, right: 2.4, bottom: 2.3, left: 2.4 },
          valign: "middle",
          minCellHeight: 6.8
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
          fontSize: 8.6,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: printableWidth * 0.38, halign: "left", overflow: "linebreak" },
          1: { cellWidth: printableWidth * 0.14, halign: "center" },
          2: { cellWidth: printableWidth * 0.16, halign: "left", overflow: "linebreak" },
          3: { cellWidth: printableWidth * 0.16, halign: "right" },
          4: { cellWidth: printableWidth * 0.16, halign: "right" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 1) {
              data.cell.styles.halign = "center";
            } else if (data.column.index === 3 || data.column.index === 4) {
              data.cell.styles.halign = "right";
            } else {
              data.cell.styles.halign = "left";
            }
          }
        }
      });

      cursorY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 36) + 5;

      // 4. Settlement Check-Off Table + Household Notes Box
      if (pageHeight - MARGIN - cursorY < 34) {
        doc.addPage();
        cursorY = MARGIN;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("SETTLEMENT CHECK-OFF", MARGIN, cursorY + 2.5);
      cursorY += 4;

      const checkoffBody = model.memberStats.map((ms) => [
        sanitizePdfText(ms.name),
        sanitizePdfText(formatNetLabel(ms.netBalance, sym, true)),
        "",
        ""
      ]);

      doc.autoTable({
        startY: cursorY,
        margin: { top: MARGIN, right: MARGIN, bottom: MARGIN + 5, left: MARGIN },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        rowPageBreak: "avoid",
        head: [["Member Name", "Amount Due / Status", "Paid", "Initials / Date"]],
        body: checkoffBody,
        styles: {
          font: "helvetica",
          fontSize: 8.5,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.3, right: 2.4, bottom: 2.3, left: 2.4 },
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
        columnStyles: {
          0: { cellWidth: printableWidth * 0.24, halign: "left", overflow: "linebreak" },
          1: { cellWidth: printableWidth * 0.30, halign: "left" },
          2: { cellWidth: printableWidth * 0.12, halign: "center" },
          3: { cellWidth: printableWidth * 0.34, halign: "left" }
        },
        didParseCell(data) {
          if (data.section === "head") {
            data.cell.styles.halign = data.column.index === 2 ? "center" : "left";
          }
        },
        didDrawCell(data) {
          if (data.section === "body" && data.column.index === 2) {
            const boxSize = 3.4;
            const boxX = data.cell.x + (data.cell.width - boxSize) / 2;
            const boxY = data.cell.y + (data.cell.height - boxSize) / 2;
            doc.setDrawColor(17, 17, 17);
            doc.setLineWidth(0.3);
            doc.rect(boxX, boxY, boxSize, boxSize, "S");
          }
        }
      });

      // Household Notes Box with strict < 38mm Page-Cut Protection
      const afterCheckoffY = doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 30;
      const remainingSpace = pageHeight - MARGIN - afterCheckoffY;
      let notesY;

      if (remainingSpace < 38) {
        doc.addPage();
        notesY = MARGIN;
      } else {
        notesY = afterCheckoffY + 6;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("HOUSEHOLD NOTES", MARGIN, notesY + 2.5);

      const notesBoxY = notesY + 4.5;
      const notesBoxH = 24;

      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(MARGIN, notesBoxY, printableWidth, notesBoxH, "FD");

      const notesClean = sanitizePdfText(state.notes.trim());
      if (notesClean) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.8);
        doc.setTextColor(17, 17, 17);
        const wrappedNotes = doc.splitTextToSize(notesClean, printableWidth - 6);
        doc.text(wrappedNotes.slice(0, 4), MARGIN + 3, notesBoxY + 5.8);
      } else {
        doc.setDrawColor(204, 204, 204);
        doc.setLineWidth(0.2);
        const lineSpacing = notesBoxH / 4;
        for (let lineIdx = 1; lineIdx <= 3; lineIdx += 1) {
          const yPos = notesBoxY + lineIdx * lineSpacing;
          doc.line(MARGIN + 3, yPos, pageWidth - MARGIN - 3, yPos);
        }
      }

      // 5. Muted Footer on Every Page
      const totalPages = doc.internal.getNumberOfPages();
      const footerY = pageHeight - 6.5;

      for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
        doc.setPage(pageNum);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(119, 119, 119);
        doc.text("Generated free at householdexpensetools.com", MARGIN, footerY);
        doc.text("Page " + pageNum + " of " + totalPages, pageWidth - MARGIN, footerY, {
          align: "right"
        });
      }

      const filename = sanitizeFilename(displayTitle);
      doc.save(filename);
      flashDownloadSuccess(triggerBtn);
      setStatus(
        "Downloaded " +
          filename +
          " (" +
          (state.paper === "a4" ? "A4" : "US Letter") +
          ", " +
          (model.isCustomMode ? "Custom Share %" : "Equal Split") +
          " ink-saver PDF)."
      );
    }

    // ----------------------------------------------------------------------
    // Event Listeners
    // ----------------------------------------------------------------------
    el.form.addEventListener("submit", (event) => {
      event.preventDefault();
      generatePdf(el.downloadBtn);
    });

    // Global Split Mode Switcher
    [el.modeEqualBtn, el.modeCustomBtn].forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-mode");
        if (!VALID_MODES.includes(nextMode) || state.mode === nextMode) {
          return;
        }
        state.mode = nextMode;
        syncSettingsControls();
        persistAndRefresh();
        setStatus(
          nextMode === "equal"
            ? "Switched to Equal Split mode."
            : "Switched to Custom Share (%) mode. Make sure member percentages add up to 100%."
        );
      });
    });

    // Paper Size Switcher
    [el.paperLetterBtn, el.paperA4Btn].forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextPaper = btn.getAttribute("data-paper");
        if (!VALID_PAPERS.includes(nextPaper) || state.paper === nextPaper) {
          return;
        }
        state.paper = nextPaper;
        syncSettingsControls();
        persistAndRefresh();
        setStatus(
          nextPaper === "letter"
            ? "Paper size set to US Letter (8.5\" x 11\")."
            : "Paper size set to A4 (210 x 297 mm)."
        );
      });
    });

    // Currency, Month & Year Controls
    el.currencySelect.addEventListener("change", () => {
      if (VALID_CURRENCIES.includes(el.currencySelect.value)) {
        state.currency = el.currencySelect.value;
        persistAndRefresh();
      }
    });

    el.monthSelect.addEventListener("change", () => {
      if (VALID_MONTHS.includes(el.monthSelect.value)) {
        state.month = el.monthSelect.value;
        persistAndRefresh();
      }
    });

    el.yearInput.addEventListener("input", () => {
      const cleaned = el.yearInput.value.replace(/[^0-9]/g, "").slice(0, 4);
      state.year = cleaned || getDefaultYear();
      persistAndRefresh();
    });

    el.yearInput.addEventListener("blur", () => {
      state.year = sanitizeYear(el.yearInput.value);
      el.yearInput.value = state.year;
      persistAndRefresh();
    });

        el.yearInput.addEventListener("focus", () => {
      if (!window.matchMedia || !window.matchMedia("(pointer: fine)").matches || !el.yearInput.value) {
        return;
      }
      window.requestAnimationFrame(() => {
        if (document.activeElement === el.yearInput && typeof el.yearInput.select === "function") {
          try {
            el.yearInput.select();
          } catch (_err) {}
        }
      });
    });


    // Title, Payment Terms & Notes
    el.titleInput.addEventListener("input", () => {
      state.title = el.titleInput.value;
      persistAndRefresh();
    });

    el.paymentNoteInput.addEventListener("input", () => {
      state.paymentNote = el.paymentNoteInput.value;
      persistAndRefresh();
    });

    el.notesInput.addEventListener("input", () => {
      state.notes = el.notesInput.value;
      persistAndRefresh();
    });

    // Add Household Member (Min 2, Max 6) + Auto-Focus & Scroll
    el.addMemberBtn.addEventListener("click", () => {
      if (state.members.length >= MAX_MEMBERS) {
        setStatus("Maximum of 6 household members reached.");
        return;
      }

      const newMember = {
        id: nextId("mem"),
        name: "",
        pct: "0"
      };
      state.members.push(newMember);
      renderMemberRows();
      syncAllPaidByDropdowns();
      persistAndRefresh();

      const domRow = el.membersList.querySelector('[data-row-id="' + newMember.id + '"]');
      if (domRow) {
        const nameInput = domRow.querySelector(".hes-member-name");
        domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
        if (nameInput) {
          nameInput.focus();
        }
      }
      setStatus("Added a new household member.");
    });

    // Dynamic Members List Delegation
    el.membersList.addEventListener("input", (event) => {
      const rowEl = event.target.closest(".hes-member-row");
      if (!rowEl) {
        return;
      }
      const memberData = state.members.find((m) => m.id === rowEl.dataset.rowId);
      if (!memberData) {
        return;
      }

      if (event.target.classList.contains("hes-member-name")) {
        memberData.name = event.target.value;
        syncAllPaidByDropdowns();
      } else if (event.target.classList.contains("hes-member-pct")) {
        memberData.pct = event.target.value;
      }
      persistAndRefresh();
    });

    el.membersList.addEventListener("click", (event) => {
      const removeBtn = event.target.closest(".hes-member-remove");
      if (!removeBtn) {
        return;
      }
      if (state.members.length <= MIN_MEMBERS) {
        setStatus("At least 2 household members are required to split expenses.");
        return;
      }
      const rowEl = removeBtn.closest(".hes-member-row");
      if (!rowEl) {
        return;
      }
      const removedId = rowEl.dataset.rowId;
      state.members = state.members.filter((m) => m.id !== removedId);
      renderMemberRows();
      syncAllPaidByDropdowns();
      persistAndRefresh();
      setStatus("Removed household member.");
    });

    // One-Tap Select on Focus for Share % Inputs (Desktop Only to Keep Mobile Numpad Smooth)
    el.membersList.addEventListener("focusin", (event) => {
      if (
        !event.target.classList.contains("hes-member-pct") ||
        !window.matchMedia ||
        !window.matchMedia("(pointer: fine)").matches
      ) {
        return;
      }
      const input = event.target;
      if (!input.value) {
        return;
      }
      window.requestAnimationFrame(() => {
        if (document.activeElement === input && typeof input.select === "function") {
          try {
            input.select();
          } catch (_err) {}
        }
      });
    });

    // Add Shared Expense Row + Auto-Focus & Scroll
    el.addExpenseBtn.addEventListener("click", () => {
      const newExp = {
        id: nextId("exp"),
        name: "",
        amount: "",
        splitRule: "default",
        paidBy: SHARED_PAID_BY
      };
      state.expenses.push(newExp);
      renderExpenseRows();
      persistAndRefresh();

      const domRow = el.expensesList.querySelector('[data-row-id="' + newExp.id + '"]');
      if (domRow) {
        const nameInput = domRow.querySelector(".hes-expense-name");
        domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
        if (nameInput) {
          nameInput.focus();
        }
      }
      setStatus("Added a new shared expense row.");
    });

    // Dynamic Expenses List Delegation
    el.expensesList.addEventListener("input", (event) => {
      const rowEl = event.target.closest(".hes-expense-row");
      if (!rowEl) {
        return;
      }
      const expData = state.expenses.find((e) => e.id === rowEl.dataset.rowId);
      if (!expData) {
        return;
      }

      if (event.target.classList.contains("hes-expense-name")) {
        expData.name = event.target.value;
      } else if (event.target.classList.contains("hes-expense-amount")) {
        expData.amount = event.target.value;
      }
      persistAndRefresh();
    });

    el.expensesList.addEventListener("change", (event) => {
      const rowEl = event.target.closest(".hes-expense-row");
      if (!rowEl) {
        return;
      }
      const expData = state.expenses.find((e) => e.id === rowEl.dataset.rowId);
      if (!expData) {
        return;
      }

      if (event.target.classList.contains("hes-expense-split")) {
        expData.splitRule = VALID_SPLITS.includes(event.target.value) ? event.target.value : "default";
      } else if (event.target.classList.contains("hes-expense-paidby")) {
        const val = event.target.value;
        const validMember = state.members.some((m) => m.id === val);
        expData.paidBy = val === SHARED_PAID_BY || !validMember ? SHARED_PAID_BY : val;
      }
      persistAndRefresh();
    });

    el.expensesList.addEventListener("click", (event) => {
      const removeBtn = event.target.closest(".hes-expense-remove");
      if (!removeBtn) {
        return;
      }
      const rowEl = removeBtn.closest(".hes-expense-row");
      if (!rowEl) {
        return;
      }
      state.expenses = state.expenses.filter((e) => e.id !== rowEl.dataset.rowId);
      renderExpenseRows();
      persistAndRefresh();
      setStatus("Removed expense row.");
    });

       // One-Tap Select on Focus for Expense Cost Inputs (Desktop Only to Keep Mobile Numpad Smooth)
    el.expensesList.addEventListener("focusin", (event) => {
      if (
        !event.target.classList.contains("hes-expense-amount") ||
        !window.matchMedia ||
        !window.matchMedia("(pointer: fine)").matches
      ) {
        return;
      }
      const input = event.target;
      if (!input.value) {
        return;
      }
      window.requestAnimationFrame(() => {
        if (document.activeElement === input && typeof input.select === "function") {
          try {
            input.select();
          } catch (_err) {}
        }
      });
    });


    // Clear / Start Blank (with Strict Confirmation Popup)
    el.clearBtn.addEventListener("click", () => {
      const confirmed = window.confirm(
        "Clear all expenses and start with a blank split sheet? Your current entries will be removed."
      );
      if (!confirmed) {
        return;
      }
      state.expenses = [];
      state.paymentNote = "";
      state.notes = "";
      if (!state.title.trim()) {
        state.title = "Shared Household Expense Split";
      }
      syncSettingsControls();
      renderMemberRows();
      renderExpenseRows();
      persistAndRefresh();
      setStatus("Expenses cleared. Add your own shared bills or download a blank printable split sheet.");
    });

    // Reset Defaults
    el.resetBtn.addEventListener("click", () => {
      state = createDefaultState();
      syncSettingsControls();
      renderMemberRows();
      renderExpenseRows();
      persistAndRefresh();
      setStatus("Restored sample household members and shared bills.");
    });

    // PDF Download Triggers (Desktop, Mobile Sticky Bar, Modal Footer)
    el.downloadBtn.addEventListener("click", () => generatePdf(el.downloadBtn));
    el.mobileDownloadBtn.addEventListener("click", () => generatePdf(el.mobileDownloadBtn));
    el.modalDownloadBtn.addEventListener("click", () => generatePdf(el.modalDownloadBtn));

    // Mobile Preview Modal Triggers
    el.mobilePreviewBtn.addEventListener("click", openPreviewModal);
    el.modalCloseBtn.addEventListener("click", closePreviewModal);

    el.modal.addEventListener("click", (event) => {
      if (event.target.getAttribute("data-close-modal") === "true") {
        closePreviewModal();
      }
    });

    el.zoomInBtn.addEventListener("click", () => {
      modalZoom = Math.min(1.75, Math.round((modalZoom + 0.25) * 100) / 100);
      applyModalZoom();
    });

    el.zoomOutBtn.addEventListener("click", () => {
      modalZoom = Math.max(0.75, Math.round((modalZoom - 0.25) * 100) / 100);
      applyModalZoom();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !el.modal.hidden) {
        closePreviewModal();
      }
    });

    // Initial Render
    try {
      syncSettingsControls();
      renderMemberRows();
      renderExpenseRows();
      updateOutputs();
    } catch (err) {
      setStatus("Init error: " + (err && err.message ? err.message : String(err)));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSplitSheet);
  } else {
    initSplitSheet();
  }
})();


