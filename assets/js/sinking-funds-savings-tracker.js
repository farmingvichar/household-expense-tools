(() => {
  "use strict";

  const STORAGE_KEY = "sft_savings_tracker_v1";
  const VALID_MODES = ["sinking-funds", "challenge-grid"];
  const VALID_PAPERS = ["letter", "a4"];
  const VALID_CURRENCIES = ["$", "C$", "£", "A$", "€", "₹", "¥"];
  const VALID_BOX_COUNTS = [12, 20, 25, 30, 50, 100];
  const VALID_PATTERNS = ["equal", "progressive"];

  const PDF_CURRENCY_MAP = {
    "$": "$",
    "C$": "C$",
    "£": "£",
    "A$": "A$",
    "€": "EUR ",
    "₹": "INR ",
    "¥": "JPY "
  };

  let rowIdCounter = 1;

  function nextId(prefix) {
    rowIdCounter += 1;
    return prefix + "_" + Date.now().toString(36) + "_" + rowIdCounter;
  }

  function createDefaultState() {
    return {
      mode: "sinking-funds",
      paper: "letter",
      currency: "$",
      year: "2026",
      sinkingTitle: "Household Sinking Funds Plan",
      goals: [
        { id: nextId("sfg"), name: "Car Repair & Maintenance", target: "1200", saved: "200", months: "6" },
        { id: nextId("sfg"), name: "Holiday & Gift Fund", target: "900", saved: "150", months: "6" },
        { id: nextId("sfg"), name: "Annual Insurance & Taxes", target: "1800", saved: "600", months: "8" },
        { id: nextId("sfg"), name: "Emergency Buffer", target: "2500", saved: "500", months: "10" }
      ],
      challengeTitle: "$1,500 Emergency Savings Challenge",
      challengeTarget: "1500",
      challengeBoxes: 30,
      challengePattern: "equal",
      challengeCompleted: "0",
      notes: ""
    };
  }

  function round2(num) {
    if (!Number.isFinite(num)) {
      return 0;
    }
    const rounded = Math.round(num * 100) / 100;
    return Object.is(rounded, -0) ? 0 : rounded;
  }

  function parseAmount(rawValue) {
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

  function sanitizePlainNumberString(rawValue) {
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
    return String(parsed);
  }

  function clampMonths(rawMonths) {
    const parsed = parseInt(String(rawMonths || "").trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return 1;
    }
    return Math.min(600, parsed);
  }

  function clampYear(rawYear) {
    const parsed = parseInt(String(rawYear || "").trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 2024 || parsed > 2100) {
      return "2026";
    }
    return String(parsed);
  }

  function clampCompleted(rawCompleted, maxBoxes) {
    const parsed = parseInt(String(rawCompleted || "").trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 0;
    }
    return Math.min(maxBoxes, parsed);
  }

  function formatNumber(num, forceDecimals) {
    const safe = round2(num);
    const hasFraction = Math.abs(safe - Math.round(safe)) > 0.0001;
    const minDigits = forceDecimals || hasFraction ? 2 : 0;
    return Math.abs(safe).toLocaleString("en-US", {
      minimumFractionDigits: minDigits,
      maximumFractionDigits: 2
    });
  }

  function formatMoney(num, symbol, forPdf) {
    const safe = round2(num);
    const prefix = forPdf ? (PDF_CURRENCY_MAP[symbol] || "$") : (symbol || "$");
    const sign = safe < 0 ? "-" : "";
    return sign + prefix + formatNumber(safe, true);
  }

  function formatBoxMoney(num, symbol, forPdf) {
    const safe = round2(num);
    const prefix = forPdf ? (PDF_CURRENCY_MAP[symbol] || "$") : (symbol || "$");
    return prefix + formatNumber(safe, false);
  }

    function sanitizeFilename(title, fallbackName) {
    const base = String(title || "")
      .trim()
      .replace(/[^a-zA-Z0-9\s-_]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    return (base || fallbackName) + ".pdf";
  }

  function sanitizePdfText(raw) {
    return String(raw || "")
      .replace(/\u20B9/g, "INR ")
      .replace(/\u20AC/g, "EUR ")
      .replace(/\u00A5/g, "JPY ")
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2022/g, "-");
  }


  function normalizeGoals(rows) {
    if (!Array.isArray(rows)) {
      return [];
    }
    return rows.map((row) => {
      const safeRow = row && typeof row === "object" ? row : {};
      const parsedMonths = parseInt(String(safeRow.months || "").trim(), 10);
      return {
        id: typeof safeRow.id === "string" && safeRow.id ? safeRow.id : nextId("sfg"),
        name: typeof safeRow.name === "string" ? safeRow.name.slice(0, 36) : "",
        target: sanitizePlainNumberString(safeRow.target),
        saved: sanitizePlainNumberString(safeRow.saved),
        months: Number.isFinite(parsedMonths) && parsedMonths >= 1 ? String(Math.min(600, parsedMonths)) : ""
      };
    });
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return createDefaultState();
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return createDefaultState();
      }
      const boxCount = VALID_BOX_COUNTS.includes(Number(parsed.challengeBoxes))
        ? Number(parsed.challengeBoxes)
        : 30;
      const completedNum = clampCompleted(parsed.challengeCompleted, boxCount);
      return {
        mode: VALID_MODES.includes(parsed.mode) ? parsed.mode : "sinking-funds",
        paper: VALID_PAPERS.includes(parsed.paper) ? parsed.paper : "letter",
        currency: VALID_CURRENCIES.includes(parsed.currency) ? parsed.currency : "$",
        year: clampYear(parsed.year),
        sinkingTitle:
          typeof parsed.sinkingTitle === "string"
            ? parsed.sinkingTitle.slice(0, 60)
            : "Household Sinking Funds Plan",
        goals: normalizeGoals(parsed.goals),
        challengeTitle:
          typeof parsed.challengeTitle === "string"
            ? parsed.challengeTitle.slice(0, 60)
            : "$1,500 Emergency Savings Challenge",
        challengeTarget:
          parsed.challengeTarget !== undefined && parsed.challengeTarget !== null
            ? sanitizePlainNumberString(parsed.challengeTarget)
            : "1500",
        challengeBoxes: boxCount,
        challengePattern: VALID_PATTERNS.includes(parsed.challengePattern)
          ? parsed.challengePattern
          : "equal",
        challengeCompleted: String(completedNum),
        notes: typeof parsed.notes === "string" ? parsed.notes.slice(0, 240) : ""
      };
    } catch (_err) {
      return createDefaultState();
    }
  }

  function saveState(state) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage quota or private-mode restrictions safely
    }
  }

  function computeGoalRow(goal) {
    const target = parseAmount(goal.target);
    const saved = parseAmount(goal.saved);
    const months = clampMonths(goal.months);
    const remaining = Math.max(0, round2(target - saved));
    const isFunded = target > 0 && saved >= target;
    const monthly = isFunded ? 0 : round2(remaining / months);
    const biWeekly = isFunded ? 0 : round2((monthly * 12) / 26);

    return {
      target,
      saved,
      months,
      remaining,
      isFunded,
      monthly,
      biWeekly
    };
  }

  function computeSinkingSummary(state) {
    let totalTarget = 0;
    let totalSaved = 0;
    let totalRemaining = 0;
    let totalMonthly = 0;
    let totalBiWeekly = 0;

    const rows = state.goals.map((goal, idx) => {
      const calc = computeGoalRow(goal);
      totalTarget = round2(totalTarget + calc.target);
      totalSaved = round2(totalSaved + calc.saved);
      totalRemaining = round2(totalRemaining + calc.remaining);
      totalMonthly = round2(totalMonthly + calc.monthly);
      totalBiWeekly = round2(totalBiWeekly + calc.biWeekly);

      return {
        id: goal.id,
        name: goal.name.trim() || ("Sinking Fund " + (idx + 1)),
        target: calc.target,
        saved: calc.saved,
        months: calc.months,
        remaining: calc.remaining,
        isFunded: calc.isFunded,
        monthly: calc.monthly,
        biWeekly: calc.biWeekly
      };
    });

    return {
      rows,
      totalTarget,
      totalSaved,
      totalRemaining,
      totalMonthly,
      totalBiWeekly,
      allFunded: totalTarget > 0 && totalRemaining === 0
    };
  }

  function computeChallengeBoxes(targetAmount, boxCount, pattern) {
    const n = VALID_BOX_COUNTS.includes(boxCount) ? boxCount : 30;
    const target = round2(Math.max(0, targetAmount));
    const boxes = new Array(n);

    if (target <= 0) {
      for (let i = 0; i < n; i += 1) {
        boxes[i] = 0;
      }
      return boxes;
    }

    if (pattern === "progressive") {
      const step = (2 * target) / (n * (n + 1));
      let sumFirst = 0;

      for (let i = 0; i < n - 1; i += 1) {
        const val = round2((i + 1) * step);
        boxes[i] = val;
        sumFirst = round2(sumFirst + val);
      }

      if (sumFirst > target) {
        sumFirst = 0;
        for (let i = 0; i < n - 1; i += 1) {
          const floored = Math.floor((i + 1) * step * 100) / 100;
          boxes[i] = floored;
          sumFirst = round2(sumFirst + floored);
        }
      }

      boxes[n - 1] = round2(target - sumFirst);
      return boxes;
    }

    // Equal Amount per Box with exact last-box remainder adjustment
    let base = round2(target / n);
    let sumFirst = round2(base * (n - 1));

    if (sumFirst > target) {
      base = Math.floor((target * 100) / n) / 100;
      sumFirst = round2(base * (n - 1));
    }

    for (let i = 0; i < n - 1; i += 1) {
      boxes[i] = base;
    }
    boxes[n - 1] = round2(target - sumFirst);
    return boxes;
  }

  function computeChallengeSummary(state) {
    const boxCount = VALID_BOX_COUNTS.includes(Number(state.challengeBoxes))
      ? Number(state.challengeBoxes)
      : 30;
    const target = parseAmount(state.challengeTarget);
    const pattern = VALID_PATTERNS.includes(state.challengePattern)
      ? state.challengePattern
      : "equal";
    const completedCount = clampCompleted(state.challengeCompleted, boxCount);
    const boxes = computeChallengeBoxes(target, boxCount, pattern);

    let savedAmount = 0;
    for (let i = 0; i < completedCount; i += 1) {
      savedAmount = round2(savedAmount + boxes[i]);
    }
    const remainingAmount = Math.max(0, round2(target - savedAmount));

    return {
      boxCount,
      target,
      pattern,
      completedCount,
      boxes,
      savedAmount,
      remainingAmount,
      isBlankTarget: target <= 0,
      allCompleted: target > 0 && completedCount >= boxCount
    };
  }

  document.addEventListener("DOMContentLoaded", () => {
    const shell = document.getElementById("sft-shell");
    if (!shell) {
      return;
    }

    const el = {
      shell,
      modeSinkingBtn: document.getElementById("sft-mode-sinking"),
      modeChallengeBtn: document.getElementById("sft-mode-challenge"),
      paperLetterBtn: document.getElementById("sft-paper-letter"),
      paperA4Btn: document.getElementById("sft-paper-a4"),
      currencySelect: document.getElementById("sft-currency"),
      yearInput: document.getElementById("sft-year"),
      form: document.getElementById("sft-form"),
      panelSinking: document.getElementById("sft-panel-sinking"),
      panelChallenge: document.getElementById("sft-panel-challenge"),
      sinkingTitleInput: document.getElementById("sft-sinking-title"),
      addGoalBtn: document.getElementById("sft-add-goal"),
      goalsList: document.getElementById("sft-goals-list"),
      goalRowTpl: document.getElementById("sft-goal-row-tpl"),
      challengeTitleInput: document.getElementById("sft-challenge-title"),
      challengeTargetInput: document.getElementById("sft-challenge-target"),
      challengeBoxesSelect: document.getElementById("sft-challenge-boxes"),
      challengePatternSelect: document.getElementById("sft-challenge-pattern"),
      challengeCompletedInput: document.getElementById("sft-challenge-completed"),
      notesInput: document.getElementById("sft-notes"),
      sumLabel1: document.getElementById("sft-sum-label-1"),
      sumVal1: document.getElementById("sft-sum-val-1"),
      sumLabel2: document.getElementById("sft-sum-label-2"),
      sumVal2: document.getElementById("sft-sum-val-2"),
      sumCard3: document.getElementById("sft-sum-card-3"),
      sumLabel3: document.getElementById("sft-sum-label-3"),
      sumVal3: document.getElementById("sft-sum-val-3"),
      downloadBtn: document.getElementById("sft-download-pdf"),
      clearBtn: document.getElementById("sft-clear-btn"),
      resetBtn: document.getElementById("sft-reset-btn"),
      statusBox: document.getElementById("sft-status"),
      previewMeta: document.getElementById("sft-preview-meta"),
      paperSheet: document.getElementById("sft-paper-sheet"),
      sheetTitle: document.getElementById("sft-sheet-title"),
      sheetSubtitle: document.getElementById("sft-sheet-subtitle"),
      sheetMetaLabel: document.getElementById("sft-sheet-meta-label"),
      sheetMetaValue: document.getElementById("sft-sheet-meta-value"),
      sheetSinkingView: document.getElementById("sft-sheet-sinking-view"),
      sheetTotalTarget: document.getElementById("sft-sheet-total-target"),
      sheetTotalSaved: document.getElementById("sft-sheet-total-saved"),
      sheetMonthlyDeposit: document.getElementById("sft-sheet-monthly-deposit"),
      sheetBiweeklyDeposit: document.getElementById("sft-sheet-biweekly-deposit"),
      sheetTbody: document.getElementById("sft-sheet-tbody"),
      sheetFootTarget: document.getElementById("sft-sheet-foot-target"),
      sheetFootSaved: document.getElementById("sft-sheet-foot-saved"),
      sheetFootDeposit: document.getElementById("sft-sheet-foot-deposit"),
      sheetChallengeView: document.getElementById("sft-sheet-challenge-view"),
      sheetChTarget: document.getElementById("sft-sheet-ch-target"),
      sheetChBoxes: document.getElementById("sft-sheet-ch-boxes"),
      sheetChProgress: document.getElementById("sft-sheet-ch-progress"),
      sheetBoxGrid: document.getElementById("sft-sheet-box-grid"),
      sheetNotesHeading: document.getElementById("sft-sheet-notes-heading"),
      sheetNotesContent: document.getElementById("sft-sheet-notes-content"),
      mobilePreviewBtn: document.getElementById("sft-mobile-preview-btn"),
      mobileDownloadBtn: document.getElementById("sft-mobile-download-btn"),
      modal: document.getElementById("sft-preview-modal"),
      modalZoomStage: document.getElementById("sft-modal-zoom-stage"),
      modalSheetHost: document.getElementById("sft-modal-sheet-host"),
      modalCloseBtn: document.getElementById("sft-modal-close"),
      modalDownloadBtn: document.getElementById("sft-modal-download-btn"),
      zoomOutBtn: document.getElementById("sft-zoom-out"),
      zoomInBtn: document.getElementById("sft-zoom-in"),
      zoomLevelOut: document.getElementById("sft-zoom-level")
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

    function formatRowDepositPill(goalData, sym) {
      const calc = computeGoalRow(goalData);
      if (calc.isFunded) {
        return {
          text: "Funded! (" + formatMoney(0, sym, false) + ")",
          isFunded: true
        };
      }
      return {
        text: formatMoney(calc.monthly, sym, false) + " / " + formatMoney(calc.biWeekly, sym, false),
        isFunded: false
      };
    }

    function updateSingleRowPill(rowEl, goalData) {
      if (!rowEl) {
        return;
      }
      const pill = rowEl.querySelector(".sft-goal-deposit-pill");
      if (!pill) {
        return;
      }
      const meta = formatRowDepositPill(goalData, state.currency);
      pill.textContent = meta.text;
      pill.classList.toggle("is-funded", meta.isFunded);
    }

    function refreshAllRowPills() {
      const domRows = el.goalsList.querySelectorAll(".sft-goal-row");
      domRows.forEach((rowEl) => {
        const goalData = state.goals.find((item) => item.id === rowEl.dataset.rowId);
        if (goalData) {
          updateSingleRowPill(rowEl, goalData);
        }
      });
    }

    function renderGoalRows() {
      el.goalsList.innerHTML = "";
      if (state.goals.length === 0) {
        el.goalsList.appendChild(
          createEmptyHint("No sinking funds added yet. Click + Add Sinking Fund, or download a blank write-in sheet.")
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.goals.forEach((item) => {
        const clone = el.goalRowTpl.content.cloneNode(true);
        const rowEl = clone.querySelector(".sft-goal-row");
        const nameInput = clone.querySelector(".sft-goal-name");
        const targetInput = clone.querySelector(".sft-goal-target");
        const savedInput = clone.querySelector(".sft-goal-saved");
        const monthsInput = clone.querySelector(".sft-goal-months");

        rowEl.dataset.rowId = item.id;
        nameInput.value = item.name;
        targetInput.value = item.target;
        savedInput.value = item.saved;
        monthsInput.value = item.months;

        updateSingleRowPill(rowEl, item);
        frag.appendChild(clone);
      });
      el.goalsList.appendChild(frag);
    }

    function syncSettingsControls() {
      const isSinking = state.mode === "sinking-funds";
      el.shell.setAttribute("data-mode", state.mode);
      el.paperSheet.setAttribute("data-sheet-mode", state.mode);

      el.modeSinkingBtn.classList.toggle("is-active", isSinking);
      el.modeSinkingBtn.setAttribute("aria-checked", String(isSinking));
      el.modeChallengeBtn.classList.toggle("is-active", !isSinking);
      el.modeChallengeBtn.setAttribute("aria-checked", String(!isSinking));

      el.panelSinking.hidden = !isSinking;
      el.panelChallenge.hidden = isSinking;
      el.sheetSinkingView.hidden = !isSinking;
      el.sheetChallengeView.hidden = isSinking;

      const isLetter = state.paper === "letter";
      el.paperLetterBtn.classList.toggle("is-active", isLetter);
      el.paperLetterBtn.setAttribute("aria-checked", String(isLetter));
      el.paperA4Btn.classList.toggle("is-active", !isLetter);
      el.paperA4Btn.setAttribute("aria-checked", String(!isLetter));

      el.paperSheet.setAttribute("data-paper", state.paper);
      el.previewMeta.textContent = (isLetter ? "US Letter" : "A4") + " \u2022 Ink-Saver B&W";

      el.currencySelect.value = state.currency;
      el.yearInput.value = state.year;

      el.sinkingTitleInput.value = state.sinkingTitle;
      el.challengeTitleInput.value = state.challengeTitle;
      el.challengeTargetInput.value = state.challengeTarget;
      el.challengeBoxesSelect.value = String(state.challengeBoxes);
      el.challengePatternSelect.value = state.challengePattern;
      el.challengeCompletedInput.max = String(state.challengeBoxes);
      el.challengeCompletedInput.value = state.challengeCompleted;
      el.notesInput.value = state.notes;
    }

    function renderNotesPreview() {
      el.sheetNotesHeading.textContent =
        state.mode === "sinking-funds"
          ? "Savings Notes & Payday Reminders"
          : "Milestone Rewards & Notes";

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

    function renderSinkingPreview(summary) {
      const sym = state.currency;
      const displayTitle = state.sinkingTitle.trim() || "Household Sinking Funds Plan";
      const displayYear = clampYear(state.year);

      // Left Builder Summary
      el.sumLabel1.textContent = "Total Target";
      el.sumVal1.textContent = formatMoney(summary.totalTarget, sym, false);
      el.sumLabel2.textContent = "Already Saved";
      el.sumVal2.textContent = formatMoney(summary.totalSaved, sym, false);
      el.sumCard3.classList.remove("is-balanced", "is-unallocated", "is-over");

      if (summary.allFunded) {
        el.sumLabel3.textContent = "Goal Status";
        el.sumVal3.textContent = "Funded! (" + formatMoney(0, sym, false) + ")";
        el.sumCard3.classList.add("is-balanced");
      } else {
        el.sumLabel3.textContent = "Monthly / Bi-Weekly";
        el.sumVal3.textContent =
          formatMoney(summary.totalMonthly, sym, false) +
          " / " +
          formatMoney(summary.totalBiWeekly, sym, false);
      }

      // Single Live Paper Preview Header & KPIs
      el.sheetTitle.textContent = displayTitle;
      el.sheetSubtitle.textContent = "Sinking Funds Deposit & Milestone Tracker";
      el.sheetMetaLabel.textContent = "Plan Year:";
      el.sheetMetaValue.textContent = displayYear;

      el.sheetTotalTarget.textContent = formatMoney(summary.totalTarget, sym, false);
      el.sheetTotalSaved.textContent = formatMoney(summary.totalSaved, sym, false);
      el.sheetMonthlyDeposit.textContent = formatMoney(summary.totalMonthly, sym, false);
      el.sheetBiweeklyDeposit.textContent = formatMoney(summary.totalBiWeekly, sym, false);

      // Mode A 5-Column Preview Table
      el.sheetTbody.innerHTML = "";
      if (summary.rows.length === 0) {
        for (let i = 0; i < 8; i += 1) {
          const tr = document.createElement("tr");

          const tdGoal = document.createElement("td");
          tdGoal.innerHTML = "&nbsp;";
          const tdTarget = document.createElement("td");
          tdTarget.className = "hbw-num-cell";
          tdTarget.innerHTML = "&nbsp;";
          const tdSaved = document.createElement("td");
          tdSaved.className = "hbw-num-cell";
          tdSaved.innerHTML = "&nbsp;";
          const tdDep = document.createElement("td");
          tdDep.className = "hbw-num-cell";
          tdDep.innerHTML = "&nbsp;";
          const tdMile = document.createElement("td");
          tdMile.className = "hbw-check-cell";

          const boxWrap = document.createElement("span");
          boxWrap.className = "sft-milestone-boxes";
          boxWrap.setAttribute("aria-label", "5 milestone checkboxes");
          for (let b = 0; b < 5; b += 1) {
            const sq = document.createElement("span");
            sq.className = "sft-milestone-sq";
            boxWrap.appendChild(sq);
          }
          tdMile.appendChild(boxWrap);

          tr.appendChild(tdGoal);
          tr.appendChild(tdTarget);
          tr.appendChild(tdSaved);
          tr.appendChild(tdDep);
          tr.appendChild(tdMile);
          el.sheetTbody.appendChild(tr);
        }

        el.sheetFootTarget.textContent = "\u00A0";
        el.sheetFootSaved.textContent = "\u00A0";
        el.sheetFootDeposit.textContent = "\u00A0";
      } else {
        summary.rows.forEach((row) => {
          const tr = document.createElement("tr");

          const tdGoal = document.createElement("td");
          const goalSpan = document.createElement("span");
          goalSpan.textContent = row.name + " (" + row.months + "m)";
          tdGoal.appendChild(goalSpan);
          if (row.isFunded) {
            const badge = document.createElement("span");
            badge.className = "sft-funded-tag";
            badge.textContent = "Funded!";
            tdGoal.appendChild(badge);
          }

          const tdTarget = document.createElement("td");
          tdTarget.className = "hbw-num-cell";
          tdTarget.textContent = formatMoney(row.target, sym, false);

          const tdSaved = document.createElement("td");
          tdSaved.className = "hbw-num-cell";
          tdSaved.textContent = formatMoney(row.saved, sym, false);

          const tdDep = document.createElement("td");
          tdDep.className = "hbw-num-cell";
          tdDep.textContent = row.isFunded
            ? formatMoney(0, sym, false)
            : formatMoney(row.monthly, sym, false) + " / " + formatMoney(row.biWeekly, sym, false);

          const tdMile = document.createElement("td");
          tdMile.className = "hbw-check-cell";
          const boxWrap = document.createElement("span");
          boxWrap.className = "sft-milestone-boxes";
          boxWrap.setAttribute("aria-label", "5 milestone checkboxes from 20% to 100%");
          for (let b = 0; b < 5; b += 1) {
            const sq = document.createElement("span");
            sq.className = "sft-milestone-sq";
            boxWrap.appendChild(sq);
          }
          tdMile.appendChild(boxWrap);

          tr.appendChild(tdGoal);
          tr.appendChild(tdTarget);
          tr.appendChild(tdSaved);
          tr.appendChild(tdDep);
          tr.appendChild(tdMile);
          el.sheetTbody.appendChild(tr);
        });

        el.sheetFootTarget.textContent = formatMoney(summary.totalTarget, sym, false);
        el.sheetFootSaved.textContent = formatMoney(summary.totalSaved, sym, false);
        el.sheetFootDeposit.textContent =
          formatMoney(summary.totalMonthly, sym, false) +
          " / " +
          formatMoney(summary.totalBiWeekly, sym, false);
      }
    }

    function renderChallengePreview(ch) {
      const sym = state.currency;
      const displayTitle = state.challengeTitle.trim() || "Visual Savings Challenge";
      const displayYear = clampYear(state.year);

      // Left Builder Summary
      el.sumLabel1.textContent = "Challenge Target";
      el.sumVal1.textContent = ch.isBlankTarget ? "Blank Sheet" : formatMoney(ch.target, sym, false);
      el.sumLabel2.textContent = "Saved (" + ch.completedCount + "/" + ch.boxCount + ")";
      el.sumVal2.textContent = formatMoney(ch.savedAmount, sym, false);
      el.sumCard3.classList.remove("is-balanced", "is-unallocated", "is-over");

      if (ch.allCompleted) {
        el.sumLabel3.textContent = "Challenge Status";
        el.sumVal3.textContent = "Completed! (" + formatMoney(0, sym, false) + ")";
        el.sumCard3.classList.add("is-balanced");
      } else {
        el.sumLabel3.textContent = "Remaining to Save";
        el.sumVal3.textContent = formatMoney(ch.remainingAmount, sym, false);
      }

      // Single Live Paper Preview Header & KPIs
      el.sheetTitle.textContent = displayTitle;
      el.sheetSubtitle.textContent =
        ch.pattern === "progressive"
          ? "Progressive Step-Up Visual Savings Grid"
          : "Equal-Deposit Visual Savings Challenge Grid";
      el.sheetMetaLabel.textContent = "Plan Year:";
      el.sheetMetaValue.textContent = displayYear;

      el.sheetChTarget.textContent = ch.isBlankTarget ? "\u00A0" : formatMoney(ch.target, sym, false);
      el.sheetChBoxes.textContent = ch.boxCount + " Boxes";
      el.sheetChProgress.textContent = ch.isBlankTarget
        ? "0 / " + ch.boxCount + " Boxes"
        : ch.completedCount + " / " + ch.boxCount + " Saved (" + formatMoney(ch.savedAmount, sym, false) + ")";

      // Mode B Box Grid
      const cols = ch.boxCount === 100 ? "10" : "5";
      el.sheetBoxGrid.setAttribute("data-cols", cols);
      el.sheetBoxGrid.innerHTML = "";

      const frag = document.createDocumentFragment();
      for (let i = 0; i < ch.boxCount; i += 1) {
        const boxDiv = document.createElement("div");
        const isDone = i < ch.completedCount;
        boxDiv.className = isDone ? "sft-grid-box is-completed" : "sft-grid-box";

        const numSpan = document.createElement("span");
        numSpan.className = "sft-box-num";
        numSpan.textContent = "#" + (i + 1);
        boxDiv.appendChild(numSpan);

        const amtSpan = document.createElement("span");
        const amtText = ch.isBlankTarget ? "\u00A0" : formatBoxMoney(ch.boxes[i], sym, false);
        amtSpan.className = amtText.length > 7 ? "sft-box-amt is-long-amt" : "sft-box-amt";
        amtSpan.textContent = amtText;
        boxDiv.appendChild(amtSpan);

        frag.appendChild(boxDiv);
      }
      el.sheetBoxGrid.appendChild(frag);
    }

    function updateOutputs() {
      if (state.mode === "sinking-funds") {
        const summary = computeSinkingSummary(state);
        renderSinkingPreview(summary);
      } else {
        const ch = computeChallengeSummary(state);
        renderChallengePreview(ch);
      }
      renderNotesPreview();
    }

    function persistAndRefresh() {
      saveState(state);
      updateOutputs();
    }

    // ----------------------------------------------------------------------
    // Single-DOM Mobile Preview Modal Controls (Moves #sft-paper-sheet Live)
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
      if (el.modalSheetHost && el.paperSheet) {
        el.modalSheetHost.appendChild(el.paperSheet);
      }
      el.modal.hidden = false;
      document.body.style.overflow = "hidden";
      applyModalZoom();
      el.modalCloseBtn.focus();
    }

    function closePreviewModal() {
      if (el.modal.hidden) {
        return;
      }
      if (desktopPaperStage && el.paperSheet) {
        desktopPaperStage.appendChild(el.paperSheet);
      }
      el.modal.hidden = true;
      document.body.style.overflow = "";
      if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") {
        lastFocusedBeforeModal.focus();
      }
    }

    // ----------------------------------------------------------------------
    // Download Confirmation Feedback (1.5s across all download buttons)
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
    function drawPdfFooter(doc, margin) {
      const totalPages = doc.internal.getNumberOfPages();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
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

    function drawNotesBlock(doc, margin, printableWidth, startY, boxHeight, headingText, notesRaw) {
      const pageWidth = doc.internal.pageSize.getWidth();

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text(headingText, margin, startY + 2.5);

      const notesBoxY = startY + 4.5;
      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, notesBoxY, printableWidth, boxHeight, "FD");

   const notesTrimmed = sanitizePdfText(notesRaw).trim();
      if (notesTrimmed) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(17, 17, 17);
        const wrapped = doc.splitTextToSize(notesTrimmed, printableWidth - 6);
        const maxLines = boxHeight <= 22 ? 3 : 4;
        doc.text(wrapped.slice(0, maxLines), margin + 3, notesBoxY + 5.8);
      } else {
        doc.setDrawColor(204, 204, 204);
        doc.setLineWidth(0.2);
        const lineSpacing = boxHeight / 4;
        for (let lineIdx = 1; lineIdx <= 3; lineIdx += 1) {
          const lineY = notesBoxY + lineIdx * lineSpacing;
          doc.line(margin + 3, lineY, pageWidth - margin - 3, lineY);
        }
      }
    }

    function generateModeAPdf(doc, margin) {
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const printableWidth = pageWidth - margin * 2;
      const summary = computeSinkingSummary(state);
      const sym = state.currency;
      const displayTitle = state.sinkingTitle.trim() || "Household Sinking Funds Plan";
      const displayYear = clampYear(state.year);

      let cursorY = margin;

      // 1. Header
      const safeTitleA = sanitizePdfText(displayTitle);
      let titleSizeA = 16;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(titleSizeA);
      while (titleSizeA > 11 && doc.getTextWidth(safeTitleA) > printableWidth - 28) {
        titleSizeA -= 0.5;
        doc.setFontSize(titleSizeA);
      }
      doc.setTextColor(17, 17, 17);
      doc.text(safeTitleA, margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(68, 68, 68);
      doc.text("Sinking Funds Deposit & Milestone Tracker (Monthly / Bi-Weekly)", margin, cursorY + 10);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(85, 85, 85);
      doc.text("PLAN YEAR", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(17, 17, 17);
      doc.text(displayYear, pageWidth - margin, cursorY + 9.2, { align: "right" });

      cursorY += 13;
      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 4.5;

      // 2. 4-Column Ink-Saver Summary Strip
      const kpiHeight = 14;
      const kpiWidth = printableWidth / 4;
      const kpis = [
        { label: "TOTAL TARGET", value: formatMoney(summary.totalTarget, sym, true) },
        { label: "ALREADY SAVED", value: formatMoney(summary.totalSaved, sym, true) },
        { label: "MONTHLY DEPOSIT", value: formatMoney(summary.totalMonthly, sym, true) },
        { label: "BI-WEEKLY DEPOSIT", value: formatMoney(summary.totalBiWeekly, sym, true) }
      ];

      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, cursorY, printableWidth, kpiHeight, "FD");

      kpis.forEach((kpi, idx) => {
        const boxX = margin + idx * kpiWidth;
        if (idx > 0) {
          doc.setDrawColor(204, 204, 204);
          doc.line(boxX, cursorY, boxX, cursorY + kpiHeight);
        }
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.2);
        doc.setTextColor(85, 85, 85);
        doc.text(kpi.label, boxX + 2.5, cursorY + 4.5);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(17, 17, 17);
        doc.text(kpi.value, boxX + 2.5, cursorY + 11);
      });

      cursorY += kpiHeight + 5;

      // 3. 5-Column Sinking Funds Table (32% / 16% / 16% / 20% / 16%)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("SINKING FUND GOALS & 20%-100% MILESTONES", margin, cursorY + 2.5);
      cursorY += 4;

      const tableBody =
        summary.rows.length > 0
          ? summary.rows.map((row) => {
              const cleanName = sanitizePdfText(row.name);
              const goalLabel = row.isFunded
                ? cleanName + " (" + row.months + "m) [FUNDED]"
                : cleanName + " (" + row.months + "m)";
              const depositText = row.isFunded
                ? formatMoney(0, sym, true)
                : formatMoney(row.monthly, sym, true) + " / " + formatMoney(row.biWeekly, sym, true);
              return [
                goalLabel,
                formatMoney(row.target, sym, true),
                formatMoney(row.saved, sym, true),
                depositText,
                ""
              ];
            })
          : Array.from({ length: 10 }, () => ["", "", "", "", ""]);

      const colWidths = {
        0: printableWidth * 0.32,
        1: printableWidth * 0.16,
        2: printableWidth * 0.16,
        3: printableWidth * 0.20,
        4: printableWidth * 0.16
      };

      doc.autoTable({
        startY: cursorY,
        margin: { top: margin, right: margin, bottom: margin + 5, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Sinking Fund Goal", "Target", "Saved", "Monthly / Bi-Weekly", "Milestones"]],
        body: tableBody,
        foot: [[
          "Total",
          summary.rows.length > 0 ? formatMoney(summary.totalTarget, sym, true) : "",
          summary.rows.length > 0 ? formatMoney(summary.totalSaved, sym, true) : "",
          summary.rows.length > 0
            ? formatMoney(summary.totalMonthly, sym, true) + " / " + formatMoney(summary.totalBiWeekly, sym, true)
            : "",
          "20%-100%"
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8.5,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.6, right: 2.2, bottom: 2.6, left: 2.2 },
          valign: "middle",
          minCellHeight: 8.2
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
          fontSize: 8.4,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: colWidths[0], halign: "left", overflow: "linebreak" },
          1: { cellWidth: colWidths[1], halign: "right" },
          2: { cellWidth: colWidths[2], halign: "right" },
          3: { cellWidth: colWidths[3], halign: "right" },
          4: { cellWidth: colWidths[4], halign: "center" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 0) {
              data.cell.styles.halign = "left";
            } else if (data.column.index === 4) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "right";
            }
          }
        },
        didDrawCell(data) {
          if (data.section === "body" && data.column.index === 4) {
            const boxSize = 3.1;
            const gap = 1.4;
            const totalW = 5 * boxSize + 4 * gap;
            const startX = data.cell.x + (data.cell.width - totalW) / 2;
            const boxY = data.cell.y + (data.cell.height - boxSize) / 2;

            doc.setDrawColor(17, 17, 17);
            doc.setLineWidth(0.28);
            for (let b = 0; b < 5; b += 1) {
              const bx = startX + b * (boxSize + gap);
              doc.rect(bx, boxY, boxSize, boxSize, "S");
            }
          }
        }
      });

      // 4. Savings Notes Box (with < 38mm Page-Cut Guard)
      const tableEndY = doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 40;
      const remainingSpace = pageHeight - margin - tableEndY;
      let notesY;

      if (remainingSpace < 38) {
        doc.addPage();
        notesY = margin;
      } else {
        notesY = tableEndY + 6;
      }

      drawNotesBlock(
        doc,
        margin,
        printableWidth,
        notesY,
        26,
        "SAVINGS NOTES & PAYDAY REMINDERS",
        state.notes
      );

      return sanitizeFilename(displayTitle, "Household-Sinking-Funds-Plan");
    }

    function generateModeBPdf(doc, margin) {
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const printableWidth = pageWidth - margin * 2;
      const ch = computeChallengeSummary(state);
      const sym = state.currency;
      const displayTitle = state.challengeTitle.trim() || "Visual Savings Challenge";
      const displayYear = clampYear(state.year);

      let cursorY = margin;

            // 1. Header
      const safeTitleB = sanitizePdfText(displayTitle);
      let titleSizeB = 15.5;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(titleSizeB);
      while (titleSizeB > 11 && doc.getTextWidth(safeTitleB) > printableWidth - 28) {
        titleSizeB -= 0.5;
        doc.setFontSize(titleSizeB);
      }
      doc.setTextColor(17, 17, 17);
      doc.text(safeTitleB, margin, cursorY + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.8);
      doc.setTextColor(68, 68, 68);
      const subText =
        ch.pattern === "progressive"
          ? "Progressive Step-Up Visual Savings Challenge Sheet"
          : "Equal-Deposit Visual Savings Challenge Sheet";
      doc.text(subText, margin, cursorY + 10);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(85, 85, 85);
      doc.text("PLAN YEAR", pageWidth - margin, cursorY + 3.5, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(17, 17, 17);
      doc.text(displayYear, pageWidth - margin, cursorY + 9.2, { align: "right" });

      cursorY += 13;
      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      cursorY += 4;

      // 2. Top 4-Box Meta Strip (Target | Total Boxes | Date Started | Date Completed)
      const metaH = 13.5;
      const metaW = printableWidth / 4;
      const metaBoxes = [
        {
          label: "TARGET AMOUNT",
          value: ch.isBlankTarget ? "" : formatMoney(ch.target, sym, true),
          blank: ch.isBlankTarget
        },
        {
          label: "TOTAL BOXES",
          value: ch.boxCount + " Boxes (" + (ch.pattern === "progressive" ? "Step-Up" : "Equal") + ")",
          blank: false
        },
        { label: "DATE STARTED", value: "", blank: true },
        { label: "DATE COMPLETED", value: "", blank: true }
      ];

      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, cursorY, printableWidth, metaH, "FD");

      metaBoxes.forEach((box, idx) => {
        const bx = margin + idx * metaW;
        if (idx > 0) {
          doc.setDrawColor(204, 204, 204);
          doc.line(bx, cursorY, bx, cursorY + metaH);
        }

        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(85, 85, 85);
        doc.text(box.label, bx + 2.4, cursorY + 4.3);

        if (box.blank) {
          doc.setDrawColor(136, 136, 136);
          doc.setLineWidth(0.25);
          doc.line(bx + 2.4, cursorY + 10.8, bx + metaW - 2.4, cursorY + 10.8);
        } else {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(9.5);
          doc.setTextColor(17, 17, 17);
          doc.text(box.value, bx + 2.4, cursorY + 10.5);
        }
      });

      cursorY += metaH + 4.5;

      // 3. Section Heading & Progress Label
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(17, 17, 17);
      doc.text("SHADE OR CROSS OFF EACH BOX AS YOU SAVE", margin, cursorY + 2.4);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(68, 68, 68);
      const progressLabel = ch.isBlankTarget
        ? "0 / " + ch.boxCount + " Boxes"
        : ch.completedCount + " / " + ch.boxCount + " Completed (" + formatMoney(ch.savedAmount, sym, true) + ")";
      doc.text(progressLabel, pageWidth - margin, cursorY + 2.4, { align: "right" });
      cursorY += 4.8;

      // 4. Single-Page Auto-Fit Vector Box Grid (5 cols for 12-50, 10 cols for 100)
      const cols = ch.boxCount === 100 ? 10 : 5;
      const rows = Math.ceil(ch.boxCount / cols);
      const gapX = cols === 10 ? 1.5 : 2.4;
      const gapY = cols === 10 ? 1.5 : (rows >= 10 ? 2.0 : 2.6);

      const notesBoxHeight = 22;
      const notesTotalReserve = 5 + 4.5 + notesBoxHeight; // gap + heading + notes box
      const maxGridBottomY = pageHeight - margin - notesTotalReserve;
      const availableGridH = Math.max(80, maxGridBottomY - cursorY);

      const maxCellH = cols === 10 ? 16.5 : (rows <= 3 ? 28 : rows <= 4 ? 26 : rows <= 5 ? 24 : rows <= 6 ? 22 : 16.5);
      const computedCellH = (availableGridH - (rows - 1) * gapY) / rows;
      const cellH = Math.max(10, Math.min(maxCellH, computedCellH));
      const cellW = (printableWidth - (cols - 1) * gapX) / cols;

      for (let i = 0; i < ch.boxCount; i += 1) {
        const colIdx = i % cols;
        const rowIdx = Math.floor(i / cols);
        const x = margin + colIdx * (cellW + gapX);
        const y = cursorY + rowIdx * (cellH + gapY);
        const isDone = i < ch.completedCount;

        // Pure White Ink-Saver Rectangle (#CCCCCC normal, #111111 completed)
        doc.setFillColor(255, 255, 255);
        if (isDone) {
          doc.setDrawColor(17, 17, 17);
          doc.setLineWidth(0.38);
        } else {
          doc.setDrawColor(204, 204, 204);
          doc.setLineWidth(0.28);
        }
        doc.rect(x, y, cellW, cellH, "FD");

        // Box Number (#1..#N) in Top-Left Corner
        doc.setFont("helvetica", "normal");
        doc.setFontSize(cols === 10 ? 5.6 : 6.8);
        doc.setTextColor(102, 102, 102);
        doc.text("#" + (i + 1), x + (cols === 10 ? 1.1 : 1.7), y + (cols === 10 ? 2.8 : 3.5));

        // Clean Diagonal X Mark Across Completed Boxes
        if (isDone) {
          const insetX = cols === 10 ? 1.8 : 2.6;
          const insetY = cols === 10 ? 2.2 : 2.8;
          doc.setDrawColor(110, 110, 110);
          doc.setLineWidth(0.32);
          doc.line(x + insetX, y + insetY, x + cellW - insetX, y + cellH - insetY);
          doc.line(x + cellW - insetX, y + insetY, x + insetX, y + cellH - insetY);
        }

        // Centered Formatted Amount with Auto-Scaling Font
        if (!ch.isBlankTarget) {
          const amountText = formatBoxMoney(ch.boxes[i], sym, true);
          let fontSize = amountText.length > 7 ? 7.5 : 9.5;
          if (cols === 10 && amountText.length > 6) {
            fontSize = Math.min(fontSize, 6.8);
          }

          doc.setFont("helvetica", "bold");
          doc.setFontSize(fontSize);

          // Safety width fit check so long strings never overflow cell border
          const maxTextW = cellW - 2.2;
          while (fontSize > 5.2 && doc.getTextWidth(amountText) > maxTextW) {
            fontSize -= 0.5;
            doc.setFontSize(fontSize);
          }

          doc.setTextColor(isDone ? 70 : 17, isDone ? 70 : 17, isDone ? 70 : 17);
          const textY = y + cellH / 2 + fontSize * 0.14 + (cols === 10 ? 0.6 : 0.8);
          doc.text(amountText, x + cellW / 2, textY, { align: "center" });
        }
      }

      const gridBottomY = cursorY + rows * cellH + (rows - 1) * gapY;

      // 5. Bottom Milestone Rewards & Notes Box (Guaranteed Single-Page Fit)
      const notesY = Math.min(gridBottomY + 5, maxGridBottomY + 5);
      drawNotesBlock(
        doc,
        margin,
        printableWidth,
        notesY,
        notesBoxHeight,
        "MILESTONE REWARDS & NOTES",
        state.notes
      );

      return sanitizeFilename(displayTitle, "Savings-Challenge-Tracker");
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

      if (state.mode === "sinking-funds" && typeof doc.autoTable !== "function") {
        const msg = "PDF table plugin is still loading. Please wait a second and try again.";
        setStatus(msg);
        window.alert(msg);
        return;
      }

      const MARGIN = 12.7; // 0.5 inch safe printer margin on all 4 sides
      const filename =
        state.mode === "sinking-funds"
          ? generateModeAPdf(doc, MARGIN)
          : generateModeBPdf(doc, MARGIN);

      drawPdfFooter(doc, MARGIN);
      doc.save(filename);
      flashDownloadSuccess(triggerBtn);
      setStatus(
        "Downloaded " +
          filename +
          " (" +
          (state.paper === "a4" ? "A4" : "US Letter") +
          ", ink-saver vector PDF)."
      );
    }

    // ----------------------------------------------------------------------
    // Safe Focus Select (Desktop Pointer Only — Keeps Mobile Numpad Smooth)
    // ----------------------------------------------------------------------
    function handleSafeNumberFocus(input) {
      if (
        !input ||
        !window.matchMedia ||
        !window.matchMedia("(pointer: fine)").matches ||
        !input.value
      ) {
        return;
      }
      window.requestAnimationFrame(() => {
        if (document.activeElement === input && typeof input.select === "function") {
          try {
            input.select();
          } catch (_err) {}
        }
      });
    }

    // ----------------------------------------------------------------------
    // Event Listeners
    // ----------------------------------------------------------------------
    el.form.addEventListener("submit", (event) => {
      event.preventDefault();
      generatePdf(el.downloadBtn);
    });

    // Tracker Mode Toggle
    [el.modeSinkingBtn, el.modeChallengeBtn].forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-mode");
        if (!VALID_MODES.includes(nextMode) || state.mode === nextMode) {
          return;
        }
        state.mode = nextMode;
        syncSettingsControls();
        persistAndRefresh();
        setStatus(
          nextMode === "sinking-funds"
            ? "Switched to Sinking Funds Planner mode."
            : "Switched to Visual Savings Challenge Grid mode."
        );
      });
    });

    // Paper Size Toggle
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

    // Currency & Target Year
    el.currencySelect.addEventListener("change", () => {
      if (VALID_CURRENCIES.includes(el.currencySelect.value)) {
        state.currency = el.currencySelect.value;
        refreshAllRowPills();
        persistAndRefresh();
      }
    });

    el.yearInput.addEventListener("input", () => {
      state.year = el.yearInput.value.replace(/[^0-9]/g, "").slice(0, 4);
      persistAndRefresh();
    });

    el.yearInput.addEventListener("blur", () => {
      state.year = clampYear(el.yearInput.value);
      el.yearInput.value = state.year;
      persistAndRefresh();
    });

    el.yearInput.addEventListener("focus", () => handleSafeNumberFocus(el.yearInput));

    // Mode A Title & Dynamic Sinking Fund Goals
    el.sinkingTitleInput.addEventListener("input", () => {
      state.sinkingTitle = el.sinkingTitleInput.value;
      persistAndRefresh();
    });

    el.addGoalBtn.addEventListener("click", () => {
      const newGoal = { id: nextId("sfg"), name: "", target: "", saved: "0", months: "6" };
      state.goals.push(newGoal);
      renderGoalRows();
      persistAndRefresh();

      const domRow = el.goalsList.querySelector('[data-row-id="' + newGoal.id + '"]');
      if (domRow) {
        const nameInput = domRow.querySelector(".sft-goal-name");
        domRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
        if (nameInput) {
          nameInput.focus();
        }
      }
      setStatus("Added a new sinking fund goal.");
    });

    el.goalsList.addEventListener("input", (event) => {
      const rowEl = event.target.closest(".sft-goal-row");
      if (!rowEl) {
        return;
      }
      const goalData = state.goals.find((item) => item.id === rowEl.dataset.rowId);
      if (!goalData) {
        return;
      }
      if (event.target.classList.contains("sft-goal-name")) {
        goalData.name = event.target.value;
      } else if (event.target.classList.contains("sft-goal-target")) {
        goalData.target = event.target.value;
      } else if (event.target.classList.contains("sft-goal-saved")) {
        goalData.saved = event.target.value;
      } else if (event.target.classList.contains("sft-goal-months")) {
        goalData.months = event.target.value;
      }
      updateSingleRowPill(rowEl, goalData);
      persistAndRefresh();
    });

    el.goalsList.addEventListener("click", (event) => {
      const removeBtn = event.target.closest(".sft-goal-remove");
      if (!removeBtn) {
        return;
      }
      const rowEl = removeBtn.closest(".sft-goal-row");
      if (!rowEl) {
        return;
      }
      state.goals = state.goals.filter((item) => item.id !== rowEl.dataset.rowId);
      renderGoalRows();
      persistAndRefresh();
      setStatus("Removed sinking fund goal.");
    });

    el.goalsList.addEventListener("focusin", (event) => {
      if (
        event.target.classList.contains("sft-goal-target") ||
        event.target.classList.contains("sft-goal-saved") ||
        event.target.classList.contains("sft-goal-months")
      ) {
        handleSafeNumberFocus(event.target);
      }
    });

    // Mode B Visual Savings Challenge Inputs
    el.challengeTitleInput.addEventListener("input", () => {
      state.challengeTitle = el.challengeTitleInput.value;
      persistAndRefresh();
    });

    el.challengeTargetInput.addEventListener("input", () => {
      state.challengeTarget = el.challengeTargetInput.value;
      persistAndRefresh();
    });

    el.challengeTargetInput.addEventListener("focus", () => {
      handleSafeNumberFocus(el.challengeTargetInput);
    });

    el.challengeBoxesSelect.addEventListener("change", () => {
      const nextCount = Number(el.challengeBoxesSelect.value);
      if (!VALID_BOX_COUNTS.includes(nextCount)) {
        return;
      }
      state.challengeBoxes = nextCount;
      el.challengeCompletedInput.max = String(nextCount);
      const clampedDone = clampCompleted(state.challengeCompleted, nextCount);
      if (String(clampedDone) !== String(state.challengeCompleted)) {
        state.challengeCompleted = String(clampedDone);
        el.challengeCompletedInput.value = state.challengeCompleted;
      }
      persistAndRefresh();
    });

    el.challengePatternSelect.addEventListener("change", () => {
      if (VALID_PATTERNS.includes(el.challengePatternSelect.value)) {
        state.challengePattern = el.challengePatternSelect.value;
        persistAndRefresh();
      }
    });

    el.challengeCompletedInput.addEventListener("input", () => {
      const raw = el.challengeCompletedInput.value;
      if (raw === "") {
        state.challengeCompleted = "0";
      } else {
        const clamped = clampCompleted(raw, state.challengeBoxes);
        state.challengeCompleted = String(clamped);
        if (Number(raw) > state.challengeBoxes) {
          el.challengeCompletedInput.value = state.challengeCompleted;
        }
      }
      persistAndRefresh();
    });

    el.challengeCompletedInput.addEventListener("blur", () => {
      const clamped = clampCompleted(el.challengeCompletedInput.value, state.challengeBoxes);
      state.challengeCompleted = String(clamped);
      el.challengeCompletedInput.value = state.challengeCompleted;
      persistAndRefresh();
    });

    el.challengeCompletedInput.addEventListener("focus", () => {
      handleSafeNumberFocus(el.challengeCompletedInput);
    });

    // Shared Notes Input
    el.notesInput.addEventListener("input", () => {
      state.notes = el.notesInput.value;
      persistAndRefresh();
    });

    // Clear / Start Blank (Strict window.confirm)
    el.clearBtn.addEventListener("click", () => {
      const confirmMsg =
        state.mode === "sinking-funds"
          ? "Clear all sinking fund goals and notes to start a blank worksheet?"
          : "Clear the challenge target, completed boxes, and notes to make a blank write-in grid?";
      if (!window.confirm(confirmMsg)) {
        return;
      }
      if (state.mode === "sinking-funds") {
        state.goals = [];
        state.notes = "";
        if (!state.sinkingTitle.trim()) {
          state.sinkingTitle = "Household Sinking Funds Plan";
        }
        renderGoalRows();
      } else {
        state.challengeTarget = "";
        state.challengeCompleted = "0";
        state.notes = "";
        if (!state.challengeTitle.trim()) {
          state.challengeTitle = "Visual Savings Challenge";
        }
      }
      syncSettingsControls();
      persistAndRefresh();
      setStatus("Tracker cleared. Enter your own numbers or download a blank printable write-in PDF.");
    });

    // Reset Defaults
    el.resetBtn.addEventListener("click", () => {
      const currentMode = state.mode;
      const currentPaper = state.paper;
      const currentCurrency = state.currency;
      state = createDefaultState();
      state.mode = currentMode;
      state.paper = currentPaper;
      state.currency = currentCurrency;
      syncSettingsControls();
      renderGoalRows();
      persistAndRefresh();
      setStatus("Restored default household sinking funds and savings challenge values.");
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
    syncSettingsControls();
    renderGoalRows();
    updateOutputs();
  });
})();
