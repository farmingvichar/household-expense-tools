(() => {
  "use strict";

  const STORAGE_KEY = "wmp_meal_grocery_planner_v1";

  const VALID_MODES = ["mode-a", "mode-b"];
  const VALID_PAPERS = ["letter", "a4"];
  const VALID_WEEK_STARTS = ["sun", "mon"];
  const VALID_CURRENCIES = ["$", "C$", "£", "A$", "€", "₹", "¥"];

  const STORE_AISLES = [
    "Produce",
    "Dairy & Alternatives",
    "Protein, Meat & Seafood",
    "Pantry & Dry Goods",
    "Bakery & Frozen",
    "Household & Other"
  ];

  const STORAGE_ZONES = ["Pantry", "Fridge", "Freezer"];
  const INVENTORY_STATUSES = ["In Stock", "Use First", "Low - Restock"];

  const DAY_NAMES = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
  ];

  const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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

  function getOrderedDayIndices(weekStart) {
    return weekStart === "mon" ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  }

  function createEmptyMeals() {
    return Array.from({ length: 7 }, () => ({
      breakfast: "",
      lunch: "",
      dinner: ""
    }));
  }

  function createDefaultState() {
    return {
      mode: "mode-a",
      paper: "letter",
      currency: "$",
      weekStart: "sun",
      title: "Weekly Family Meal Plan & Grocery List",
      subtitle: "",
      weeklyBudget: "125",
      snacksNote: "Apples, yogurt, hummus; Friday Leftovers Night",
      // Indexed 0 = Sunday .. 6 = Saturday so switching Sun-Sat <-> Mon-Sun keeps meals intact
      meals: [
        {
          breakfast: "Rolled oats & apple slices",
          lunch: "Cheddar toast & spinach salad",
          dinner: "Roast chicken thighs, brown rice & peas"
        },
        {
          breakfast: "Plain yogurt & mixed berries",
          lunch: "Leftover chicken & rice bowl",
          dinner: "Black bean & spinach tacos"
        },
        {
          breakfast: "Scrambled eggs & whole-wheat toast",
          lunch: "Bean & cheddar quesadillas",
          dinner: "Garlic olive-oil pasta & sautéed spinach"
        },
        {
          breakfast: "Rolled oats & cinnamon apples",
          lunch: "Pasta & side green salad",
          dinner: "Sheet-pan chicken, potatoes & onions"
        },
        {
          breakfast: "Yogurt parfait & berries",
          lunch: "Potato & egg breakfast skillet",
          dinner: "Black bean soup & toasted bread"
        },
        {
          breakfast: "Eggs & toast",
          lunch: "Black bean soup bowl",
          dinner: "Leftovers / Clean-Out Fridge"
        },
        {
          breakfast: "Oatmeal pancakes & fruit",
          lunch: "Grilled cheese & apple slices",
          dinner: "Egg fried brown rice & frozen peas"
        }
      ],
      groceries: [
        {
          id: nextId("groc"),
          name: "Apples, Spinach, Onions & Potatoes",
          aisle: "Produce",
          qty: "1 week mix",
          price: "28.50"
        },
        {
          id: nextId("groc"),
          name: "Chicken Thighs, Eggs & Black Beans",
          aisle: "Protein, Meat & Seafood",
          qty: "4 lbs + 12 ct",
          price: "34.20"
        },
        {
          id: nextId("groc"),
          name: "Milk, Plain Yogurt & Cheddar",
          aisle: "Dairy & Alternatives",
          qty: "3 items",
          price: "16.40"
        },
        {
          id: nextId("groc"),
          name: "Rolled Oats, Brown Rice & Olive Oil",
          aisle: "Pantry & Dry Goods",
          qty: "4 staples",
          price: "22.00"
        },
        {
          id: nextId("groc"),
          name: "Whole-Wheat Bread & Frozen Peas",
          aisle: "Bakery & Frozen",
          qty: "2 packs",
          price: "13.50"
        }
      ],
      inventory: [
        {
          id: nextId("inv"),
          name: "Basmati Rice",
          zone: "Pantry",
          qty: "1.5 kg",
          bestBy: "Oct 2027",
          status: "In Stock"
        },
        {
          id: nextId("inv"),
          name: "Baby Spinach",
          zone: "Fridge",
          qty: "1 bag",
          bestBy: "Use by Friday",
          status: "Use First"
        },
        {
          id: nextId("inv"),
          name: "Frozen Mixed Berries",
          zone: "Freezer",
          qty: "2 bags",
          bestBy: "Mar 2027",
          status: "In Stock"
        },
        {
          id: nextId("inv"),
          name: "Olive Oil",
          zone: "Pantry",
          qty: "1/4 bottle",
          bestBy: "Running low",
          status: "Low - Restock"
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

  function normalizeState(parsed) {
    if (!parsed || typeof parsed !== "object") {
      return createDefaultState();
    }

    const meals = Array.from({ length: 7 }, (_, idx) => {
      const src =
        Array.isArray(parsed.meals) && parsed.meals[idx] && typeof parsed.meals[idx] === "object"
          ? parsed.meals[idx]
          : {};
      return {
        breakfast: typeof src.breakfast === "string" ? src.breakfast.slice(0, 48) : "",
        lunch: typeof src.lunch === "string" ? src.lunch.slice(0, 48) : "",
        dinner: typeof src.dinner === "string" ? src.dinner.slice(0, 56) : ""
      };
    });

    const groceries = Array.isArray(parsed.groceries)
      ? parsed.groceries.map((item) => {
          const safe = item && typeof item === "object" ? item : {};
          return {
            id: typeof safe.id === "string" && safe.id ? safe.id : nextId("groc"),
            name: typeof safe.name === "string" ? safe.name.slice(0, 44) : "",
            aisle: STORE_AISLES.includes(safe.aisle) ? safe.aisle : "Produce",
            qty: typeof safe.qty === "string" ? safe.qty.slice(0, 24) : "",
            price: parsePlainNumberString(safe.price)
          };
        })
      : [];

    const inventory = Array.isArray(parsed.inventory)
      ? parsed.inventory.map((item) => {
          const safe = item && typeof item === "object" ? item : {};
          return {
            id: typeof safe.id === "string" && safe.id ? safe.id : nextId("inv"),
            name: typeof safe.name === "string" ? safe.name.slice(0, 44) : "",
            zone: STORAGE_ZONES.includes(safe.zone) ? safe.zone : "Pantry",
            qty: typeof safe.qty === "string" ? safe.qty.slice(0, 24) : "",
            bestBy: typeof safe.bestBy === "string" ? safe.bestBy.slice(0, 24) : "",
            status: INVENTORY_STATUSES.includes(safe.status) ? safe.status : "In Stock"
          };
        })
      : [];

    return {
      mode: VALID_MODES.includes(parsed.mode) ? parsed.mode : "mode-a",
      paper: VALID_PAPERS.includes(parsed.paper) ? parsed.paper : "letter",
      currency: VALID_CURRENCIES.includes(parsed.currency) ? parsed.currency : "$",
      weekStart: VALID_WEEK_STARTS.includes(parsed.weekStart) ? parsed.weekStart : "sun",
      title:
        typeof parsed.title === "string"
          ? parsed.title.slice(0, 64)
          : "Weekly Family Meal Plan & Grocery List",
      subtitle: typeof parsed.subtitle === "string" ? parsed.subtitle.slice(0, 48) : "",
      weeklyBudget: parsePlainNumberString(parsed.weeklyBudget),
      snacksNote: typeof parsed.snacksNote === "string" ? parsed.snacksNote.slice(0, 80) : "",
      meals,
      groceries,
      inventory,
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
  // Mode A: Weekly Meal Plan & Aisle-Grouped Budget Grocery Model
  // ------------------------------------------------------------------------
  function computeModeAModel(state) {
    const hasBudget = String(state.weeklyBudget || "").trim() !== "";
    const weeklyBudget = parseNonNegative(state.weeklyBudget);
    const orderedDayIndices = getOrderedDayIndices(state.weekStart);

    const mealRows = orderedDayIndices.map((dayIdx) => {
      const m = state.meals[dayIdx] || { breakfast: "", lunch: "", dinner: "" };
      return {
        dayIdx,
        dayName: DAY_NAMES[dayIdx],
        dayShort: DAY_SHORT[dayIdx],
        breakfast: String(m.breakfast || "").trim(),
        lunch: String(m.lunch || "").trim(),
        dinner: String(m.dinner || "").trim()
      };
    });

    const hasAnyMeal = mealRows.some((r) => r.breakfast || r.lunch || r.dinner);

    const aisleMap = new Map();
    STORE_AISLES.forEach((aisle) => aisleMap.set(aisle, []));

    let estimatedCart = 0;
    state.groceries.forEach((item) => {
      const aisle = STORE_AISLES.includes(item.aisle) ? item.aisle : "Household & Other";
      const priceNum = parseNonNegative(item.price);
      estimatedCart = round2(estimatedCart + priceNum);
      aisleMap.get(aisle).push({
        id: item.id,
        name: String(item.name || "").trim(),
        aisle,
        qty: String(item.qty || "").trim(),
        price: priceNum,
        hasPrice: String(item.price || "").trim() !== ""
      });
    });

    const aisleGroups = [];
    STORE_AISLES.forEach((aisle) => {
      const items = aisleMap.get(aisle) || [];
      if (items.length > 0) {
        const subtotal = items.reduce((acc, it) => round2(acc + it.price), 0);
        aisleGroups.push({ aisle, items, subtotal });
      }
    });

    const remainingBuffer = round2(weeklyBudget - estimatedCart);
    const isOverBudget = hasBudget && remainingBuffer < 0;
    const budgetUsedPct =
      weeklyBudget > 0 ? round2((estimatedCart / weeklyBudget) * 100) : 0;

    const isBlankGroceries = state.groceries.length === 0;
    const isCompletelyBlank = isBlankGroceries && !hasAnyMeal && !hasBudget;

    return {
      hasBudget,
      weeklyBudget,
      estimatedCart,
      remainingBuffer,
      isOverBudget,
      budgetUsedPct,
      mealRows,
      aisleGroups,
      itemCount: state.groceries.length,
      isBlankGroceries,
      isCompletelyBlank
    };
  }

  // ------------------------------------------------------------------------
  // Mode B: Pantry, Fridge & Freezer Inventory Model (Zone-Sorted)
  // ------------------------------------------------------------------------
  function computeModeBModel(state) {
    const zoneOrder = { Pantry: 0, Fridge: 1, Freezer: 2 };
    let pantryCount = 0;
    let fridgeFreezerCount = 0;
    let urgentCount = 0;

    const rows = state.inventory
      .map((item, idx) => {
        const zone = STORAGE_ZONES.includes(item.zone) ? item.zone : "Pantry";
        const status = INVENTORY_STATUSES.includes(item.status) ? item.status : "In Stock";

        if (zone === "Pantry") {
          pantryCount += 1;
        } else {
          fridgeFreezerCount += 1;
        }
        if (status === "Use First" || status === "Low - Restock") {
          urgentCount += 1;
        }

        return {
          id: item.id,
          originalIndex: idx,
          zone,
          name: String(item.name || "").trim(),
          qty: String(item.qty || "").trim(),
          bestBy: String(item.bestBy || "").trim(),
          status
        };
      })
      .sort((a, b) => {
        const zDiff = (zoneOrder[a.zone] ?? 9) - (zoneOrder[b.zone] ?? 9);
        if (zDiff !== 0) return zDiff;
        return a.originalIndex - b.originalIndex;
      });

    return {
      rows,
      isBlank: rows.length === 0,
      totalCount: rows.length,
      pantryCount,
      fridgeFreezerCount,
      urgentCount
    };
  }

  // ------------------------------------------------------------------------
  // Main Initializer
  // ------------------------------------------------------------------------
  function initMealPlanner() {
    const shell = document.getElementById("wmp-shell");
    if (!shell) {
      return;
    }

    const el = {
      shell,
      titleInput: document.getElementById("wmp-sheet-title"),
      subtitleInput: document.getElementById("wmp-sheet-subtitle"),
      currencySelect: document.getElementById("wmp-currency"),
      paperSelect: document.getElementById("wmp-paper-size"),
      weekStartSelect: document.getElementById("wmp-week-start"),
      tabModeA: document.getElementById("wmp-tab-mode-a"),
      tabModeB: document.getElementById("wmp-tab-mode-b"),
      panelModeA: document.getElementById("wmp-panel-mode-a"),
      panelModeB: document.getElementById("wmp-panel-mode-b"),
      form: document.getElementById("wmp-form"),
      weeklyBudgetInput: document.getElementById("wmp-weekly-budget"),
      snacksNoteInput: document.getElementById("wmp-snacks-note"),
      mealDaysList: document.getElementById("wmp-meal-days-list"),
      dayRowTpl: document.getElementById("wmp-day-row-tpl"),
      groceryList: document.getElementById("wmp-grocery-list"),
      groceryRowTpl: document.getElementById("wmp-grocery-row-tpl"),
      addGroceryBtn: document.getElementById("wmp-add-grocery-btn"),
      inventoryList: document.getElementById("wmp-inventory-list"),
      inventoryRowTpl: document.getElementById("wmp-inventory-row-tpl"),
      addInvBtn: document.getElementById("wmp-add-inv-btn"),
      notesInput: document.getElementById("wmp-notes"),
      builderSummary: document.getElementById("wmp-builder-summary"),
      sumLabel1: document.getElementById("wmp-sum-label-1"),
      sumVal1: document.getElementById("wmp-sum-val-1"),
      sumLabel2: document.getElementById("wmp-sum-label-2"),
      sumVal2: document.getElementById("wmp-sum-val-2"),
      sumCard3: document.getElementById("wmp-sum-card-3"),
      sumLabel3: document.getElementById("wmp-sum-label-3"),
      sumVal3: document.getElementById("wmp-sum-val-3"),
      sumLabel4: document.getElementById("wmp-sum-label-4"),
      sumVal4: document.getElementById("wmp-sum-val-4"),
      downloadBtn: document.getElementById("wmp-download-pdf-btn"),
      clearBtn: document.getElementById("wmp-clear-btn"),
      resetBtn: document.getElementById("wmp-reset-btn"),
      statusBox: document.getElementById("wmp-status"),
      toolbarMeta: document.getElementById("wmp-toolbar-meta"),
      paperSheet: document.getElementById("wmp-paper-sheet"),
      previewTitle: document.getElementById("wmp-preview-title"),
      previewSubtitle: document.getElementById("wmp-preview-subtitle"),
      previewModeBadge: document.getElementById("wmp-preview-mode-badge"),
      previewMeta: document.getElementById("wmp-preview-meta"),
      summaryGrid: document.getElementById("wmp-summary-grid"),
      previewBody: document.getElementById("wmp-preview-body"),
      previewNotes: document.getElementById("wmp-preview-notes"),
      mobilePreviewBtn: document.getElementById("wmp-mobile-preview-btn"),
      mobileDownloadBtn: document.getElementById("wmp-mobile-download-btn"),
      modal: document.getElementById("wmp-preview-modal"),
      modalZoomStage: document.getElementById("wmp-modal-zoom-stage"),
      modalSheetHost: document.getElementById("wmp-modal-sheet-host"),
      closeModalBtn: document.getElementById("wmp-close-modal-btn"),
      modalDownloadBtn: document.getElementById("wmp-modal-download-btn"),
      zoomOutBtn: document.getElementById("wmp-zoom-out"),
      zoomInBtn: document.getElementById("wmp-zoom-in"),
      zoomLevelOut: document.getElementById("wmp-zoom-level")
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

    function createCheckBoxSpan() {
      const box = document.createElement("span");
      box.className = "wmp-check-box";
      box.setAttribute("aria-hidden", "true");
      return box;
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
            // Safely ignore numeric input selection limitations
          }
        }
      });
    }

    // ----------------------------------------------------------------------
    // Batch Form Renderers (DocumentFragment — Single Paint)
    // ----------------------------------------------------------------------
    function renderMealDayCards() {
      if (!el.mealDaysList || !el.dayRowTpl) {
        return;
      }
      el.mealDaysList.innerHTML = "";
      const frag = document.createDocumentFragment();
      const ordered = getOrderedDayIndices(state.weekStart);

      ordered.forEach((dayIdx) => {
        const clone = el.dayRowTpl.content.cloneNode(true);
        const card = clone.querySelector(".wmp-day-card");
        const heading = clone.querySelector(".wmp-day-heading");
        const bInput = clone.querySelector('[data-meal="breakfast"]');
        const lInput = clone.querySelector('[data-meal="lunch"]');
        const dInput = clone.querySelector('[data-meal="dinner"]');
        const mealData = state.meals[dayIdx] || { breakfast: "", lunch: "", dinner: "" };

        if (card) card.dataset.dayIndex = String(dayIdx);
        if (heading) heading.textContent = DAY_NAMES[dayIdx];
        if (bInput) bInput.value = mealData.breakfast;
        if (lInput) lInput.value = mealData.lunch;
        if (dInput) dInput.value = mealData.dinner;

        frag.appendChild(clone);
      });

      el.mealDaysList.appendChild(frag);
    }

    function renderGroceryRows() {
      if (!el.groceryList || !el.groceryRowTpl) {
        return;
      }
      el.groceryList.innerHTML = "";
      if (state.groceries.length === 0) {
        el.groceryList.appendChild(
          createEmptyHint(
            "No grocery items listed. Click + Add Grocery Item to track prices, or download an 8-row blank printable checklist."
          )
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.groceries.forEach((item) => {
        const clone = el.groceryRowTpl.content.cloneNode(true);
        const card = clone.querySelector(".wmp-entry-card");
        const nameInput = clone.querySelector('[data-field="name"]');
        const aisleSel = clone.querySelector('[data-field="aisle"]');
        const qtyInput = clone.querySelector('[data-field="qty"]');
        const priceInput = clone.querySelector('[data-field="price"]');

        if (card) card.dataset.rowId = item.id;
        if (nameInput) nameInput.value = item.name;
        if (aisleSel) aisleSel.value = item.aisle;
        if (qtyInput) qtyInput.value = item.qty;
        if (priceInput) priceInput.value = item.price;

        frag.appendChild(clone);
      });

      el.groceryList.appendChild(frag);
    }

    function renderInventoryRows() {
      if (!el.inventoryList || !el.inventoryRowTpl) {
        return;
      }
      el.inventoryList.innerHTML = "";
      if (state.inventory.length === 0) {
        el.inventoryList.appendChild(
          createEmptyHint(
            "No kitchen inventory items logged. Click + Add Inventory Item, or download an 8-row blank inventory sheet."
          )
        );
        return;
      }

      const frag = document.createDocumentFragment();
      state.inventory.forEach((item) => {
        const clone = el.inventoryRowTpl.content.cloneNode(true);
        const card = clone.querySelector(".wmp-entry-card");
        const nameInput = clone.querySelector('[data-field="name"]');
        const zoneSel = clone.querySelector('[data-field="zone"]');
        const qtyInput = clone.querySelector('[data-field="qty"]');
        const bestByInput = clone.querySelector('[data-field="bestBy"]');
        const statusSel = clone.querySelector('[data-field="status"]');

        if (card) card.dataset.rowId = item.id;
        if (nameInput) nameInput.value = item.name;
        if (zoneSel) zoneSel.value = item.zone;
        if (qtyInput) qtyInput.value = item.qty;
        if (bestByInput) bestByInput.value = item.bestBy;
        if (statusSel) statusSel.value = item.status;

        frag.appendChild(clone);
      });

      el.inventoryList.appendChild(frag);
    }

    function syncControlsFromState() {
      const isModeA = state.mode === "mode-a";
      el.shell.setAttribute("data-mode", state.mode);

      if (el.paperSheet) {
        el.paperSheet.setAttribute("data-sheet-mode", state.mode);
        el.paperSheet.setAttribute("data-paper", state.paper);
      }

      if (el.tabModeA) {
        el.tabModeA.classList.toggle("is-active", isModeA);
        el.tabModeA.setAttribute("aria-selected", String(isModeA));
      }
      if (el.tabModeB) {
        el.tabModeB.classList.toggle("is-active", !isModeA);
        el.tabModeB.setAttribute("aria-selected", String(!isModeA));
      }
      if (el.panelModeA) {
        el.panelModeA.hidden = !isModeA;
      }
      if (el.panelModeB) {
        el.panelModeB.hidden = isModeA;
      }

      if (el.titleInput) el.titleInput.value = state.title;
      if (el.subtitleInput) el.subtitleInput.value = state.subtitle;
      if (el.currencySelect) el.currencySelect.value = state.currency;
      if (el.paperSelect) el.paperSelect.value = state.paper;
      if (el.weekStartSelect) el.weekStartSelect.value = state.weekStart;
      if (el.weeklyBudgetInput) el.weeklyBudgetInput.value = state.weeklyBudget;
      if (el.snacksNoteInput) el.snacksNoteInput.value = state.snacksNote;
      if (el.notesInput) el.notesInput.value = state.notes;

      if (el.toolbarMeta) {
        el.toolbarMeta.textContent =
          (state.paper === "a4" ? "A4" : "US Letter") + " \u2022 Ink-Saver B&W";
      }
    }

    // ----------------------------------------------------------------------
    // Single Live Preview & Summary Renderer
    // ----------------------------------------------------------------------
    function buildKpiBox(label, value, extraClass) {
      const box = document.createElement("div");
      box.className = "hbw-sheet-kpi" + (extraClass ? " " + extraClass : "");
      const span = document.createElement("span");
      span.textContent = label;
      const strong = document.createElement("strong");
      strong.textContent = value;
      box.appendChild(span);
      box.appendChild(strong);
      return box;
    }

    function renderModeAPreview(modelA, sym) {
      if (!el.previewBody) {
        return;
      }
      el.previewBody.innerHTML = "";
      const frag = document.createDocumentFragment();

      // 1. 7-Day Meal Plan Grid
      const mealSec = document.createElement("section");
      mealSec.className = "hbw-sheet-block";
      mealSec.setAttribute("aria-label", "7-day weekly meal plan");

      const mealH4 = document.createElement("h4");
      mealH4.className = "hbw-sheet-section-title";
      mealH4.textContent =
        "7-Day Meal Plan (" + (state.weekStart === "mon" ? "Mon\u2013Sun" : "Sun\u2013Sat") + ")";
      mealSec.appendChild(mealH4);

      const mealTable = document.createElement("table");
      mealTable.className = "hbw-sheet-table wmp-meal-table";

      const mThead = document.createElement("thead");
      const mHeadTr = document.createElement("tr");
      [
        { text: "Day", cls: "wmp-mcol-day" },
        { text: "Breakfast", cls: "wmp-mcol-b" },
        { text: "Lunch", cls: "wmp-mcol-l" },
        { text: "Dinner", cls: "wmp-mcol-d" }
      ].forEach((col) => {
        const th = document.createElement("th");
        th.scope = "col";
        th.className = col.cls;
        th.textContent = col.text;
        mHeadTr.appendChild(th);
      });
      mThead.appendChild(mHeadTr);
      mealTable.appendChild(mThead);

      const mTbody = document.createElement("tbody");
      modelA.mealRows.forEach((row) => {
        const tr = document.createElement("tr");

        const tdDay = document.createElement("td");
        tdDay.className = "wmp-mcol-day";
        tdDay.textContent = row.dayShort;

        const tdB = document.createElement("td");
        tdB.textContent = row.breakfast || "\u00A0";

        const tdL = document.createElement("td");
        tdL.textContent = row.lunch || "\u00A0";

        const tdD = document.createElement("td");
        tdD.textContent = row.dinner || "\u00A0";

        tr.appendChild(tdDay);
        tr.appendChild(tdB);
        tr.appendChild(tdL);
        tr.appendChild(tdD);
        mTbody.appendChild(tr);
      });
      mealTable.appendChild(mTbody);
      mealSec.appendChild(mealTable);

      const trimmedSnacks = state.snacksNote.trim();
      if (trimmedSnacks) {
        const snacksDiv = document.createElement("div");
        snacksDiv.className = "wmp-snacks-strip";
        const strongLbl = document.createElement("strong");
        strongLbl.textContent = "Snacks / Leftovers: ";
        snacksDiv.appendChild(strongLbl);
        snacksDiv.appendChild(document.createTextNode(trimmedSnacks));
        mealSec.appendChild(snacksDiv);
      }

      frag.appendChild(mealSec);

      // 2. Store-Aisle Grouped Grocery Shopping Table
      const grocSec = document.createElement("section");
      grocSec.className = "hbw-sheet-block";
      grocSec.setAttribute("aria-label", "Aisle-grouped grocery list");

      const grocH4 = document.createElement("h4");
      grocH4.className = "hbw-sheet-section-title";
      grocH4.textContent = "Aisle-Grouped Budget Grocery List";
      grocSec.appendChild(grocH4);

      const grocTable = document.createElement("table");
      grocTable.className = "hbw-sheet-table wmp-grocery-table";

      const gThead = document.createElement("thead");
      const gHeadTr = document.createElement("tr");
      [
        { text: "Aisle", cls: "wmp-gcol-aisle" },
        { text: "Item & Qty", cls: "wmp-gcol-item" },
        { text: "Est. Price", cls: "wmp-gcol-price" },
        { text: "Shop [\u2610]", cls: "wmp-gcol-chk" }
      ].forEach((col) => {
        const th = document.createElement("th");
        th.scope = "col";
        th.className = col.cls;
        th.textContent = col.text;
        gHeadTr.appendChild(th);
      });
      gThead.appendChild(gHeadTr);
      grocTable.appendChild(gThead);

      const gTbody = document.createElement("tbody");
      if (modelA.isBlankGroceries) {
        for (let i = 0; i < BLANK_ROW_COUNT; i += 1) {
          const tr = document.createElement("tr");
          const tdAisle = document.createElement("td");
          tdAisle.innerHTML = "&nbsp;";
          const tdItem = document.createElement("td");
          tdItem.innerHTML = "&nbsp;";
          const tdPrice = document.createElement("td");
          tdPrice.className = "hbw-num-cell";
          tdPrice.innerHTML = "&nbsp;";
          const tdChk = document.createElement("td");
          tdChk.className = "wmp-check-cell";
          tdChk.appendChild(createCheckBoxSpan());

          tr.appendChild(tdAisle);
          tr.appendChild(tdItem);
          tr.appendChild(tdPrice);
          tr.appendChild(tdChk);
          gTbody.appendChild(tr);
        }
      } else {
        modelA.aisleGroups.forEach((group) => {
          group.items.forEach((item, idx) => {
            const tr = document.createElement("tr");

            const tdAisle = document.createElement("td");
            tdAisle.textContent = idx === 0 ? group.aisle : "";

            const tdItem = document.createElement("td");
            const itemLabel = item.name || "(Untitled item)";
            tdItem.textContent = item.qty ? itemLabel + " (" + item.qty + ")" : itemLabel;

            const tdPrice = document.createElement("td");
            tdPrice.className = "hbw-num-cell";
            tdPrice.textContent = formatMoney(item.hasPrice ? item.price : 0, sym, false);

            const tdChk = document.createElement("td");
            tdChk.className = "wmp-check-cell";
            tdChk.appendChild(createCheckBoxSpan());

            tr.appendChild(tdAisle);
            tr.appendChild(tdItem);
            tr.appendChild(tdPrice);
            tr.appendChild(tdChk);
            gTbody.appendChild(tr);
          });

          // Aisle Subtotal Row
          const subTr = document.createElement("tr");
          subTr.className = "wmp-aisle-subtotal-row";

          const subLbl = document.createElement("td");
          subLbl.colSpan = 2;
          subLbl.textContent = group.aisle + " Subtotal (" + group.items.length + ")";

          const subPrice = document.createElement("td");
          subPrice.className = "hbw-num-cell";
          subPrice.textContent = formatMoney(group.subtotal, sym, false);

          const subEmpty = document.createElement("td");
          subEmpty.className = "wmp-center-cell";
          subEmpty.textContent = "\u2014";

          subTr.appendChild(subLbl);
          subTr.appendChild(subPrice);
          subTr.appendChild(subEmpty);
          gTbody.appendChild(subTr);
        });
      }
      grocTable.appendChild(gTbody);

      const gTfoot = document.createElement("tfoot");
      const gFootTr = document.createElement("tr");
      const gFootLbl = document.createElement("th");
      gFootLbl.scope = "row";
      gFootLbl.colSpan = 2;
      gFootLbl.textContent = "Estimated Cart Total";

      const gFootVal = document.createElement("td");
      gFootVal.className = "hbw-num-cell";
      gFootVal.textContent = modelA.isBlankGroceries
        ? "\u00A0"
        : formatMoney(modelA.estimatedCart, sym, false);

      const gFootCount = document.createElement("td");
      gFootCount.className = "wmp-center-cell";
      gFootCount.textContent = modelA.isBlankGroceries
        ? "\u00A0"
        : modelA.itemCount + (modelA.itemCount === 1 ? " item" : " items");

      gFootTr.appendChild(gFootLbl);
      gFootTr.appendChild(gFootVal);
      gFootTr.appendChild(gFootCount);
      gTfoot.appendChild(gFootTr);
      grocTable.appendChild(gTfoot);

      grocSec.appendChild(grocTable);
      frag.appendChild(grocSec);

      el.previewBody.appendChild(frag);
    }

    function renderModeBPreview(modelB) {
      if (!el.previewBody) {
        return;
      }
      el.previewBody.innerHTML = "";
      const frag = document.createDocumentFragment();

      const invSec = document.createElement("section");
      invSec.className = "hbw-sheet-block";
      invSec.setAttribute("aria-label", "Pantry, fridge, and freezer inventory table");

      const invH4 = document.createElement("h4");
      invH4.className = "hbw-sheet-section-title";
      invH4.textContent = "Pantry, Fridge & Freezer Inventory (Zone-Sorted)";
      invSec.appendChild(invH4);

      const invTable = document.createElement("table");
      invTable.className = "hbw-sheet-table wmp-inv-table";

      const thead = document.createElement("thead");
      const headTr = document.createElement("tr");
      [
        { text: "Zone", cls: "wmp-icol-zone" },
        { text: "Item Name", cls: "wmp-icol-item" },
        { text: "Qty on Hand", cls: "wmp-icol-qty" },
        { text: "Best-By / Note", cls: "wmp-icol-date" },
        { text: "Status", cls: "wmp-icol-status" },
        { text: "Restock", cls: "wmp-icol-chk" }
      ].forEach((col) => {
        const th = document.createElement("th");
        th.scope = "col";
        th.className = col.cls;
        th.textContent = col.text;
        headTr.appendChild(th);
      });
      thead.appendChild(headTr);
      invTable.appendChild(thead);

      const tbody = document.createElement("tbody");
      if (modelB.isBlank) {
        for (let i = 0; i < BLANK_ROW_COUNT; i += 1) {
          const tr = document.createElement("tr");
          for (let c = 0; c < 5; c += 1) {
            const td = document.createElement("td");
            if (c === 4) td.className = "wmp-center-cell";
            td.innerHTML = "&nbsp;";
            tr.appendChild(td);
          }
          const tdChk = document.createElement("td");
          tdChk.className = "wmp-check-cell";
          tdChk.appendChild(createCheckBoxSpan());
          tr.appendChild(tdChk);
          tbody.appendChild(tr);
        }
      } else {
        modelB.rows.forEach((row) => {
          const tr = document.createElement("tr");

          const tdZone = document.createElement("td");
          tdZone.textContent = row.zone;

          const tdName = document.createElement("td");
          tdName.textContent = row.name || "(Untitled item)";

          const tdQty = document.createElement("td");
          tdQty.textContent = row.qty || "\u2014";

          const tdBestBy = document.createElement("td");
          tdBestBy.textContent = row.bestBy || "\u2014";

          const tdStatus = document.createElement("td");
          tdStatus.className = "wmp-center-cell";
          const pill = document.createElement("span");
          const isUrgent = row.status === "Use First" || row.status === "Low - Restock";
          pill.className = "wmp-status-pill" + (isUrgent ? " is-urgent" : "");
          pill.textContent = row.status;
          tdStatus.appendChild(pill);

          const tdChk = document.createElement("td");
          tdChk.className = "wmp-check-cell";
          tdChk.appendChild(createCheckBoxSpan());

          tr.appendChild(tdZone);
          tr.appendChild(tdName);
          tr.appendChild(tdQty);
          tr.appendChild(tdBestBy);
          tr.appendChild(tdStatus);
          tr.appendChild(tdChk);
          tbody.appendChild(tr);
        });
      }
      invTable.appendChild(tbody);

      const tfoot = document.createElement("tfoot");
      const footTr = document.createElement("tr");
      const footLbl = document.createElement("th");
      footLbl.scope = "row";
      footLbl.colSpan = 4;
      footLbl.textContent = "Total Kitchen Inventory Logged";

      const footVal = document.createElement("td");
      footVal.colSpan = 2;
      footVal.className = "wmp-center-cell";
      footVal.textContent = modelB.isBlank
        ? "\u00A0"
        : modelB.totalCount +
          (modelB.totalCount === 1 ? " item" : " items") +
          " (" +
          modelB.urgentCount +
          " urgent)";

      footTr.appendChild(footLbl);
      footTr.appendChild(footVal);
      tfoot.appendChild(footTr);
      invTable.appendChild(tfoot);

      invSec.appendChild(invTable);
      frag.appendChild(invSec);

      el.previewBody.appendChild(frag);
    }

    function updateOutputs() {
      const sym = state.currency;
      const currencyCode = CURRENCY_CODE_MAP[sym] || "USD";
      const paperLabel = state.paper === "a4" ? "A4" : "US Letter";
      const isModeA = state.mode === "mode-a";

      const modelA = computeModeAModel(state);
      const modelB = computeModeBModel(state);

       // 1. Sheet Header Metadata
      const rawTitle = state.title.trim();
      const isDefaultModeATitle = rawTitle === "Weekly Family Meal Plan & Grocery List";
      const displayTitle = isModeA
        ? rawTitle || "Weekly Family Meal Plan & Grocery List"
        : !rawTitle || isDefaultModeATitle
          ? "Pantry, Fridge & Freezer Inventory"
          : rawTitle;


      if (el.previewTitle) {
        el.previewTitle.textContent = displayTitle;
      }
      if (el.previewSubtitle) {
        el.previewSubtitle.textContent = state.subtitle.trim() || "Week of ______________";
      }
      if (el.previewModeBadge) {
        el.previewModeBadge.textContent = isModeA
          ? "Meal Plan & Grocery List"
          : "Pantry & Freezer Inventory";
      }
      if (el.previewMeta) {
        el.previewMeta.textContent = currencyCode + " \u2022 " + paperLabel;
      }

      // 2. Left Builder Summary Bar + Right Sheet 4-Box KPI Grid
      if (isModeA) {
        const budgetText = modelA.hasBudget
          ? formatMoney(modelA.weeklyBudget, sym, false)
          : "\u2014";
        const bufferLabel = modelA.isOverBudget ? "Over Budget" : "Remaining Buffer";
        const bufferText = !modelA.hasBudget
          ? "\u2014"
          : modelA.isOverBudget
            ? "-" + formatMoney(Math.abs(modelA.remainingBuffer), sym, false)
            : formatMoney(modelA.remainingBuffer, sym, false);
        const pctText = modelA.hasBudget ? modelA.budgetUsedPct.toFixed(1) + "%" : "\u2014";

        if (el.sumLabel1) el.sumLabel1.textContent = "Weekly Budget";
        if (el.sumVal1) el.sumVal1.textContent = budgetText;
        if (el.sumLabel2) el.sumLabel2.textContent = "Estimated Cart";
        if (el.sumVal2) el.sumVal2.textContent = formatMoney(modelA.estimatedCart, sym, false);
        if (el.sumLabel3) el.sumLabel3.textContent = bufferLabel;
        if (el.sumVal3) el.sumVal3.textContent = bufferText;
        if (el.sumLabel4) el.sumLabel4.textContent = "Budget Used";
        if (el.sumVal4) el.sumVal4.textContent = pctText;


        if (el.sumCard3) {
          el.sumCard3.classList.toggle("is-over-budget", modelA.isOverBudget);
          el.sumCard3.classList.toggle("wmp-budget-over", modelA.isOverBudget);
          el.sumCard3.classList.toggle("wmp-budget-ok", !modelA.isOverBudget);
        }

        if (el.summaryGrid) {
          el.summaryGrid.innerHTML = "";
          const kFrag = document.createDocumentFragment();
          const blankKpi = modelA.isCompletelyBlank;
                    kFrag.appendChild(
            buildKpiBox("Weekly Budget", blankKpi ? "\u00A0" : budgetText, "")
          );
          kFrag.appendChild(
            buildKpiBox(
              "Estimated Cart",
              blankKpi ? "\u00A0" : formatMoney(modelA.estimatedCart, sym, false),
              ""
            )
          );
          kFrag.appendChild(
            buildKpiBox(
              bufferLabel,
              blankKpi ? "\u00A0" : bufferText,
              modelA.isOverBudget ? "is-over wmp-budget-over" : "wmp-budget-ok"
            )
          );
          kFrag.appendChild(
            buildKpiBox("Budget Used", blankKpi ? "\u00A0" : pctText, "")
          );
          el.summaryGrid.appendChild(kFrag);
        }

        renderModeAPreview(modelA, sym);
      } else {
        if (el.sumLabel1) el.sumLabel1.textContent = "Total Items Logged";
        if (el.sumVal1) el.sumVal1.textContent = String(modelB.totalCount);
        if (el.sumLabel2) el.sumLabel2.textContent = "Pantry Items";
        if (el.sumVal2) el.sumVal2.textContent = String(modelB.pantryCount);
        if (el.sumLabel3) el.sumLabel3.textContent = "Fridge & Freezer";
        if (el.sumVal3) el.sumVal3.textContent = String(modelB.fridgeFreezerCount);
        if (el.sumLabel4) el.sumLabel4.textContent = "Use-First / Restock";
        if (el.sumVal4) el.sumVal4.textContent = String(modelB.urgentCount);

        if (el.sumCard3) {
          el.sumCard3.classList.remove("is-over-budget", "wmp-budget-over", "wmp-budget-ok");
        }

        if (el.summaryGrid) {
          el.summaryGrid.innerHTML = "";
          const kFrag = document.createDocumentFragment();
          const blankKpi = modelB.isBlank;
          kFrag.appendChild(
            buildKpiBox("Total Items Logged", blankKpi ? "\u00A0" : String(modelB.totalCount), "")
          );
          kFrag.appendChild(
            buildKpiBox("Pantry Items", blankKpi ? "\u00A0" : String(modelB.pantryCount), "")
          );
          kFrag.appendChild(
            buildKpiBox(
              "Fridge & Freezer",
              blankKpi ? "\u00A0" : String(modelB.fridgeFreezerCount),
              ""
            )
          );
          kFrag.appendChild(
            buildKpiBox(
              "Use-First / Restock",
              blankKpi ? "\u00A0" : String(modelB.urgentCount),
              ""
            )
          );
          el.summaryGrid.appendChild(kFrag);
        }

        renderModeBPreview(modelB);
      }

      // 3. Shared Bottom Notes Box
      if (el.previewNotes) {
        el.previewNotes.innerHTML = "";
        const trimmedNotes = state.notes.trim();
        if (trimmedNotes) {
          const p = document.createElement("p");
          p.className = "hbw-sheet-notes-text";
          p.textContent = trimmedNotes;
          el.previewNotes.appendChild(p);
        } else {
          for (let i = 0; i < 3; i += 1) {
            const line = document.createElement("div");
            line.className = "hbw-note-line";
            el.previewNotes.appendChild(line);
          }
        }
      }
    }

    // Debounced 120ms + requestAnimationFrame sync for smooth typing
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

    function drawPdfHeader(doc, titleText, subtitleText, badgeText, metaText, margin, pageWidth, printableWidth) {
      let cursorY = margin;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(17, 17, 17);
      const titleLines = doc.splitTextToSize(titleText, printableWidth - 52).slice(0, 2);
      const extraOffset = titleLines.length > 1 ? 5 : 0;
      doc.text(titleLines.length ? titleLines : ["Weekly Meal Plan & Grocery List"], margin, cursorY + 4.8);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.3);
      doc.setTextColor(85, 85, 85);
      doc.text(subtitleText, margin, cursorY + 9.4 + extraOffset);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.2);
      doc.setTextColor(17, 17, 17);
      doc.text(badgeText.toUpperCase(), pageWidth - margin, cursorY + 3.8, { align: "right" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(85, 85, 85);
      doc.text(metaText, pageWidth - margin, cursorY + 8.8, { align: "right" });

      cursorY += 11.8 + extraOffset;
      doc.setDrawColor(17, 17, 17);
      doc.setLineWidth(0.5);
      doc.line(margin, cursorY, pageWidth - margin, cursorY);
      return cursorY + 3.2;
    }

    function drawKpiStrip(doc, items, x, y, width) {
      const boxH = 12.5;
      const colW = width / items.length;

      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(x, y, width, boxH, "FD");

      items.forEach((item, idx) => {
        const cellX = x + idx * colW;
        if (idx > 0) {
          doc.setDrawColor(204, 204, 204);
          doc.setLineWidth(0.25);
          doc.line(cellX, y, cellX, y + boxH);
        }

        doc.setFont("helvetica", "normal");
        doc.setFontSize(6.5);
        doc.setTextColor(85, 85, 85);
        doc.text(sanitizePdfText(item.label).toUpperCase(), cellX + 2.2, y + 4.1);

        const valStr = sanitizePdfText(item.value);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(valStr.length > 14 ? 7.8 : 9);
        doc.setTextColor(17, 17, 17);
        doc.text(valStr, cellX + 2.2, y + 9.8);
      });

      return y + boxH;
    }

    function drawNotesBox(doc, notesText, finalY, margin, printableWidth, pageWidth, pageHeight) {
      const boxH = 21;
      let notesY = finalY + 5.5;

      if (pageHeight - finalY - 18 < 38) {
        doc.addPage();
        notesY = margin;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(17, 17, 17);
      doc.text("KITCHEN PREP, LEFTOVERS & STORE NOTES", margin, notesY + 2.4);

      const notesBoxY = notesY + 4.2;
      doc.setDrawColor(204, 204, 204);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, notesBoxY, printableWidth, boxH, "FD");

      const notesClean = sanitizePdfText(String(notesText || "").trim());
      if (notesClean) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.2);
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

    function buildModeAPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const modelA = computeModeAModel(state);
      const sym = state.currency;
      const currencyCode = CURRENCY_CODE_MAP[sym] || "USD";
      const paperLabel = state.paper === "a4" ? "A4" : "US Letter";
      const weekLabel = state.weekStart === "mon" ? "Mon-Sun" : "Sun-Sat";

      const displayTitle = sanitizePdfText(
        state.title.trim() || "Weekly Family Meal Plan & Grocery List"
      );
      const subtitle = sanitizePdfText(state.subtitle.trim() || "Week of ______________");
      const metaLine = sanitizePdfText(currencyCode + " - " + paperLabel + " - " + weekLabel);

      let cursorY = drawPdfHeader(
        doc,
        displayTitle,
        subtitle,
        "Meal Plan & Budget Grocery List",
        metaLine,
        margin,
        pageWidth,
        printableWidth
      );

            // 4 KPI Boxes
      const budgetVal = modelA.hasBudget
        ? formatMoney(modelA.weeklyBudget, sym, true)
        : "-";
      const bufferLabel = modelA.isOverBudget ? "Over Budget" : "Remaining Buffer";
      const bufferVal = !modelA.hasBudget
        ? "-"
        : modelA.isOverBudget
          ? "-" + formatMoney(Math.abs(modelA.remainingBuffer), sym, true)
          : formatMoney(modelA.remainingBuffer, sym, true);
      const pctVal = modelA.hasBudget ? modelA.budgetUsedPct.toFixed(1) + "%" : "-";
      const blankKpi = modelA.isCompletelyBlank;

      cursorY = drawKpiStrip(
        doc,
        [
          {
            label: "Weekly Budget",
            value: blankKpi ? "" : budgetVal
          },

          {
            label: "Estimated Cart",
            value: blankKpi ? "" : formatMoney(modelA.estimatedCart, sym, true)
          },
          {
            label: bufferLabel,
            value: blankKpi ? "" : bufferVal
          },
          {
            label: "Budget Used",
            value: blankKpi ? "" : pctVal
          }
        ],
        margin,
        cursorY,
        printableWidth
      );
      cursorY += 4;

      // Table 1: 7-Day Meal Plan
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(17, 17, 17);
      doc.text("7-DAY MEAL PLAN (" + weekLabel.toUpperCase() + ")", margin, cursorY + 2);
      cursorY += 3.4;

      const mealBody = modelA.mealRows.map((row) => [
        row.dayShort,
        sanitizePdfText(row.breakfast),
        sanitizePdfText(row.lunch),
        sanitizePdfText(row.dinner)
      ]);

      doc.autoTable({
        startY: cursorY,
        margin: { top: margin, right: margin, bottom: 18, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        rowPageBreak: "avoid",
        head: [["Day", "Breakfast", "Lunch", "Dinner"]],
        body: mealBody,
        styles: {
          font: "helvetica",
          fontSize: 7.7,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 1.6, right: 1.8, bottom: 1.6, left: 1.8 },
          valign: "middle",
          minCellHeight: 6.4
        },
        headStyles: {
          fontStyle: "bold",
          fontSize: 7.7,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [17, 17, 17],
          lineWidth: 0.35
        },
        columnStyles: {
          0: { cellWidth: printableWidth * 0.12, halign: "left", fontStyle: "bold" },
          1: { cellWidth: printableWidth * 0.28, halign: "left", overflow: "linebreak" },
          2: { cellWidth: printableWidth * 0.28, halign: "left", overflow: "linebreak" },
          3: { cellWidth: printableWidth * 0.32, halign: "left", overflow: "linebreak" }
        }
      });

      let nextY = doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 55;

      // Optional Snacks / Leftovers Bar
      const snacksClean = sanitizePdfText(state.snacksNote.trim());
      if (snacksClean) {
        nextY += 2.2;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.6);
        doc.setTextColor(17, 17, 17);
        const snacksLines = doc.splitTextToSize("Snacks / Leftovers: " + snacksClean, printableWidth - 4);
        const snacksH = Math.max(5.8, snacksLines.length * 3.4 + 2.2);
        doc.setDrawColor(204, 204, 204);
        doc.setLineWidth(0.25);
        doc.setFillColor(255, 255, 255);
        doc.rect(margin, nextY, printableWidth, snacksH, "FD");
        doc.text(snacksLines, margin + 2, nextY + 3.9);
        nextY += snacksH;
      }

      // Table 2: Aisle-Grouped Budget Grocery List
      let grocStartY = nextY + 6;
      if (pageHeight - grocStartY - 18 < 28) {
        doc.addPage();
        grocStartY = margin;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(17, 17, 17);
      doc.text("AISLE-GROUPED BUDGET GROCERY LIST", margin, grocStartY + 2);
      grocStartY += 3.5;

      const grocBody = [];
      if (modelA.isBlankGroceries) {
        for (let i = 0; i < BLANK_ROW_COUNT; i += 1) {
          grocBody.push(["", "", "", "[ ]"]);
        }
      } else {
        modelA.aisleGroups.forEach((group) => {
          group.items.forEach((item, idx) => {
            const label = item.name || "(Untitled item)";
            const itemWithQty = item.qty ? label + " (" + item.qty + ")" : label;
            grocBody.push([
              idx === 0 ? sanitizePdfText(group.aisle) : "",
              sanitizePdfText(itemWithQty),
              formatMoney(item.hasPrice ? item.price : 0, sym, true),
              "[ ]"
            ]);
          });

          grocBody.push([
            {
              content: sanitizePdfText(group.aisle + " Subtotal (" + group.items.length + ")"),
              colSpan: 2,
              styles: { fontStyle: "bold", lineColor: [17, 17, 17] }
            },
            {
              content: formatMoney(group.subtotal, sym, true),
              styles: { fontStyle: "bold", halign: "right", lineColor: [17, 17, 17] }
            },
            {
              content: "-",
              styles: { halign: "center", lineColor: [17, 17, 17] }
            }
          ]);
        });
      }

      doc.autoTable({
        startY: grocStartY,
        margin: { top: margin, right: margin, bottom: 18, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Aisle", "Item & Qty", "Est. Price", "Shop [ ]"]],
        body: grocBody,
        foot: [[
          { content: "Estimated Cart Total", colSpan: 2 },
          modelA.isBlankGroceries ? "" : formatMoney(modelA.estimatedCart, sym, true),
          modelA.isBlankGroceries
            ? ""
            : modelA.itemCount + (modelA.itemCount === 1 ? " item" : " items")
        ]],
        styles: {
          font: "helvetica",
          fontSize: 7.9,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 },
          valign: "middle",
          minCellHeight: 6.4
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
          0: { cellWidth: printableWidth * 0.25, halign: "left", overflow: "linebreak" },
          1: { cellWidth: printableWidth * 0.43, halign: "left", overflow: "linebreak" },
          2: { cellWidth: printableWidth * 0.19, halign: "right" },
          3: { cellWidth: printableWidth * 0.13, halign: "center" }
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
        }
      });

      const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY : grocStartY + 50;
      drawNotesBox(doc, state.notes, finalY, margin, printableWidth, pageWidth, pageHeight);
      drawFooters(doc, margin, pageWidth, pageHeight);

      return sanitizeFilename(displayTitle, "Weekly-Meal-Plan-Grocery-List");
    }

    function buildModeBPdf(doc, margin, pageWidth, pageHeight, printableWidth) {
      const modelB = computeModeBModel(state);
      const sym = state.currency;
      const currencyCode = CURRENCY_CODE_MAP[sym] || "USD";
      const paperLabel = state.paper === "a4" ? "A4" : "US Letter";

            const rawTitle = state.title.trim();
      const isDefaultModeATitle = rawTitle === "Weekly Family Meal Plan & Grocery List";
      const displayTitle = sanitizePdfText(
        !rawTitle || isDefaultModeATitle
          ? "Pantry, Fridge & Freezer Inventory"
          : rawTitle
      );

      const subtitle = sanitizePdfText(state.subtitle.trim() || "Inventory Check Date: ______________");
      const metaLine = sanitizePdfText(currencyCode + " - " + paperLabel);

      let cursorY = drawPdfHeader(
        doc,
        displayTitle,
        subtitle,
        "Pantry, Fridge & Freezer Inventory",
        metaLine,
        margin,
        pageWidth,
        printableWidth
      );

      // 4 Zone KPI Boxes
      const blankKpi = modelB.isBlank;
      cursorY = drawKpiStrip(
        doc,
        [
          { label: "Total Items Logged", value: blankKpi ? "" : String(modelB.totalCount) },
          { label: "Pantry Items", value: blankKpi ? "" : String(modelB.pantryCount) },
          { label: "Fridge & Freezer", value: blankKpi ? "" : String(modelB.fridgeFreezerCount) },
          { label: "Use-First / Restock", value: blankKpi ? "" : String(modelB.urgentCount) }
        ],
        margin,
        cursorY,
        printableWidth
      );
      cursorY += 4.2;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(17, 17, 17);
      doc.text("KITCHEN INVENTORY CHECKLIST (PANTRY -> FRIDGE -> FREEZER)", margin, cursorY + 2);
      cursorY += 3.6;

      const invBody = modelB.isBlank
        ? Array.from({ length: BLANK_ROW_COUNT }, () => ["", "", "", "", "", "[ ]"])
        : modelB.rows.map((row) => [
            sanitizePdfText(row.zone),
            sanitizePdfText(row.name || "(Untitled item)"),
            sanitizePdfText(row.qty || "-"),
            sanitizePdfText(row.bestBy || "-"),
            sanitizePdfText(row.status),
            "[ ]"
          ]);

      doc.autoTable({
        startY: cursorY,
        margin: { top: margin, right: margin, bottom: 18, left: margin },
        tableWidth: printableWidth,
        theme: "grid",
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        head: [["Zone", "Item Name", "Qty on Hand", "Best-By / Note", "Status", "Restock [ ]"]],
        body: invBody,
        foot: [[
          { content: "Total Kitchen Inventory Logged", colSpan: 4 },
          {
            content: modelB.isBlank
              ? ""
              : modelB.totalCount +
                (modelB.totalCount === 1 ? " item" : " items") +
                " (" +
                modelB.urgentCount +
                " urgent)",
            colSpan: 2
          }
        ]],
        styles: {
          font: "helvetica",
          fontSize: 8,
          textColor: [17, 17, 17],
          fillColor: [255, 255, 255],
          lineColor: [204, 204, 204],
          lineWidth: 0.25,
          cellPadding: { top: 2.1, right: 2, bottom: 2.1, left: 2 },
          valign: "middle",
          minCellHeight: 7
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
          0: { cellWidth: printableWidth * 0.13, halign: "left", fontStyle: "bold" },
          1: { cellWidth: printableWidth * 0.28, halign: "left", overflow: "linebreak" },
          2: { cellWidth: printableWidth * 0.15, halign: "left" },
          3: { cellWidth: printableWidth * 0.17, halign: "left", overflow: "linebreak" },
          4: { cellWidth: printableWidth * 0.16, halign: "center" },
          5: { cellWidth: printableWidth * 0.11, halign: "center" }
        },
        didParseCell(data) {
          if (data.section === "head" || data.section === "foot") {
            if (data.column.index === 4 || data.column.index === 5) {
              data.cell.styles.halign = "center";
            } else {
              data.cell.styles.halign = "left";
            }
          }
          if (
            data.section === "body" &&
            data.column.index === 4 &&
            (data.cell.raw === "Use First" || data.cell.raw === "Low - Restock")
          ) {
            data.cell.styles.fontStyle = "bold";
          }
        }
      });

      const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY : cursorY + 50;
      drawNotesBox(doc, state.notes, finalY, margin, printableWidth, pageWidth, pageHeight);
      drawFooters(doc, margin, pageWidth, pageHeight);

            const pdfFileBase =
        !rawTitle || isDefaultModeATitle
          ? "Pantry-Fridge-Freezer-Inventory"
          : displayTitle + "-Inventory";
      return sanitizeFilename(pdfFileBase, "Pantry-Fridge-Freezer-Inventory");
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

      const MARGIN = 12.7; // 0.5 in binder-safe margins
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const printableWidth = pageWidth - MARGIN * 2;

      const filename =
        state.mode === "mode-b"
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
          (state.mode === "mode-b"
            ? "Pantry, Fridge & Freezer Inventory"
            : "Weekly Meal Plan & Budget Grocery List") +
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
          nextMode === "mode-a"
            ? "Switched to Mode A: Weekly Meal Plan & Budget Grocery List."
            : "Switched to Mode B: Pantry, Fridge & Freezer Inventory."
        );
      });
    });

    // Global Settings Controls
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

    if (el.currencySelect) {
      el.currencySelect.addEventListener("change", () => {
        if (VALID_CURRENCIES.includes(el.currencySelect.value)) {
          state.currency = el.currencySelect.value;
          flushSync();
        }
      });
    }

    if (el.paperSelect) {
      el.paperSelect.addEventListener("change", () => {
        if (VALID_PAPERS.includes(el.paperSelect.value)) {
          state.paper = el.paperSelect.value;
          syncControlsFromState();
          flushSync();
          setStatus(
            state.paper === "a4"
              ? "Paper size set to A4 (210 x 297 mm)."
              : 'Paper size set to US Letter (8.5" x 11").'
          );
        }
      });
    }

    if (el.weekStartSelect) {
      el.weekStartSelect.addEventListener("change", () => {
        if (VALID_WEEK_STARTS.includes(el.weekStartSelect.value)) {
          state.weekStart = el.weekStartSelect.value;
          renderMealDayCards();
          flushSync();
          setStatus(
            state.weekStart === "mon"
              ? "Week start updated to Monday - Sunday (all typed meals preserved)."
              : "Week start updated to Sunday - Saturday (all typed meals preserved)."
          );
        }
      });
    }

    if (el.weeklyBudgetInput) {
      el.weeklyBudgetInput.addEventListener("input", () => {
        state.weeklyBudget = el.weeklyBudgetInput.value;
        scheduleSync();
      });
      el.weeklyBudgetInput.addEventListener("focus", () => {
        safeSelectOnDesktop(el.weeklyBudgetInput);
      });
    }

    if (el.snacksNoteInput) {
      el.snacksNoteInput.addEventListener("input", () => {
        state.snacksNote = el.snacksNoteInput.value;
        scheduleSync();
      });
    }

    if (el.notesInput) {
      el.notesInput.addEventListener("input", () => {
        state.notes = el.notesInput.value;
        scheduleSync();
      });
    }

    // Delegated 7-Day Meal Plan Inputs
    if (el.mealDaysList) {
      el.mealDaysList.addEventListener("input", (event) => {
        const mealKey = event.target.getAttribute("data-meal");
        if (!mealKey || !["breakfast", "lunch", "dinner"].includes(mealKey)) {
          return;
        }
        const card = event.target.closest(".wmp-day-card");
        if (!card) {
          return;
        }
        const dayIdx = parseInt(card.dataset.dayIndex, 10);
        if (!Number.isInteger(dayIdx) || dayIdx < 0 || dayIdx > 6) {
          return;
        }
        state.meals[dayIdx][mealKey] = event.target.value;
        scheduleSync();
      });
    }

    // Add Grocery Item + Smooth Scroll & Auto-Focus
    if (el.addGroceryBtn) {
      el.addGroceryBtn.addEventListener("click", () => {
        const newItem = {
          id: nextId("groc"),
          name: "",
          aisle: "Produce",
          qty: "",
          price: ""
        };
        state.groceries.push(newItem);
        renderGroceryRows();
        flushSync();

        const domCard = el.groceryList
          ? el.groceryList.querySelector('[data-row-id="' + newItem.id + '"]')
          : null;
        if (domCard) {
          const nameInput = domCard.querySelector('[data-field="name"]');
          domCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
          if (nameInput) {
            nameInput.focus();
          }
        }
        setStatus("Added a new grocery item row.");
      });
    }

    // Delegated Grocery List Listeners
    if (el.groceryList) {
      const handleGroceryField = (event, immediate) => {
        const field = event.target.getAttribute("data-field");
        if (!field) {
          return;
        }
        const card = event.target.closest(".wmp-entry-card");
        if (!card) {
          return;
        }
        const entry = state.groceries.find((item) => item.id === card.dataset.rowId);
        if (!entry) {
          return;
        }

        if (field === "name") {
          entry.name = event.target.value;
        } else if (field === "aisle") {
          if (STORE_AISLES.includes(event.target.value)) entry.aisle = event.target.value;
        } else if (field === "qty") {
          entry.qty = event.target.value;
        } else if (field === "price") {
          entry.price = event.target.value;
        }

        if (immediate) {
          flushSync();
        } else {
          scheduleSync();
        }
      };

      el.groceryList.addEventListener("input", (event) => handleGroceryField(event, false));
      el.groceryList.addEventListener("change", (event) => handleGroceryField(event, true));

      el.groceryList.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".wmp-remove-btn");
        if (!removeBtn) {
          return;
        }
        const card = removeBtn.closest(".wmp-entry-card");
        if (!card) {
          return;
        }
        state.groceries = state.groceries.filter((item) => item.id !== card.dataset.rowId);
        renderGroceryRows();
        flushSync();
        setStatus("Removed grocery item.");
      });

      el.groceryList.addEventListener("focusin", (event) => {
        if (event.target.getAttribute("data-field") === "price") {
          safeSelectOnDesktop(event.target);
        }
      });
    }

    // Add Inventory Item + Smooth Scroll & Auto-Focus
    if (el.addInvBtn) {
      el.addInvBtn.addEventListener("click", () => {
        const newInv = {
          id: nextId("inv"),
          name: "",
          zone: "Pantry",
          qty: "",
          bestBy: "",
          status: "In Stock"
        };
        state.inventory.push(newInv);
        renderInventoryRows();
        flushSync();

        const domCard = el.inventoryList
          ? el.inventoryList.querySelector('[data-row-id="' + newInv.id + '"]')
          : null;
        if (domCard) {
          const nameInput = domCard.querySelector('[data-field="name"]');
          domCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
          if (nameInput) {
            nameInput.focus();
          }
        }
        setStatus("Added a new kitchen inventory row.");
      });
    }

    // Delegated Inventory List Listeners
    if (el.inventoryList) {
      const handleInvField = (event, immediate) => {
        const field = event.target.getAttribute("data-field");
        if (!field) {
          return;
        }
        const card = event.target.closest(".wmp-entry-card");
        if (!card) {
          return;
        }
        const entry = state.inventory.find((item) => item.id === card.dataset.rowId);
        if (!entry) {
          return;
        }

        if (field === "name") {
          entry.name = event.target.value;
        } else if (field === "zone") {
          if (STORAGE_ZONES.includes(event.target.value)) entry.zone = event.target.value;
        } else if (field === "qty") {
          entry.qty = event.target.value;
        } else if (field === "bestBy") {
          entry.bestBy = event.target.value;
        } else if (field === "status") {
          if (INVENTORY_STATUSES.includes(event.target.value)) entry.status = event.target.value;
        }

        if (immediate) {
          flushSync();
        } else {
          scheduleSync();
        }
      };

      el.inventoryList.addEventListener("input", (event) => handleInvField(event, false));
      el.inventoryList.addEventListener("change", (event) => handleInvField(event, true));

      el.inventoryList.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".wmp-remove-btn");
        if (!removeBtn) {
          return;
        }
        const card = removeBtn.closest(".wmp-entry-card");
        if (!card) {
          return;
        }
        state.inventory = state.inventory.filter((item) => item.id !== card.dataset.rowId);
        renderInventoryRows();
        flushSync();
        setStatus("Removed inventory item.");
      });
    }

    // Clear / Start Blank (Protected by window.confirm)
    if (el.clearBtn) {
      el.clearBtn.addEventListener("click", () => {
        const confirmed = window.confirm(
          "Clear all meals, groceries, and inventory to print a blank worksheet?"
        );
        if (!confirmed) {
          return;
        }
        state.subtitle = "";
        state.weeklyBudget = "";
        state.snacksNote = "";
        state.meals = createEmptyMeals();
        state.groceries = [];
        state.inventory = [];
        state.notes = "";

        syncControlsFromState();
        renderMealDayCards();
        renderGroceryRows();
        renderInventoryRows();
        flushSync();
        setStatus(
          "Cleared all entries. Type your own plan or download a blank printable worksheet."
        );
      });
    }

    // Reset Sample Plan
    if (el.resetBtn) {
      el.resetBtn.addEventListener("click", () => {
        const currentMode = state.mode;
        const currentPaper = state.paper;
        const currentCurrency = state.currency;
        const currentWeekStart = state.weekStart;

        state = createDefaultState();
        state.mode = currentMode;
        state.paper = currentPaper;
        state.currency = currentCurrency;
        state.weekStart = currentWeekStart;

        syncControlsFromState();
        renderMealDayCards();
        renderGroceryRows();
        renderInventoryRows();
        flushSync();
        setStatus("Restored sample weekly meal plan, budget grocery list, and pantry inventory.");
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
      renderMealDayCards();
      renderGroceryRows();
      renderInventoryRows();
      updateOutputs();
    } catch (err) {
      setStatus("Init error: " + (err && err.message ? err.message : String(err)));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMealPlanner);
  } else {
    initMealPlanner();
  }
})();
