(function () {
  "use strict";

  const form = document.getElementById("bulkValueForm");
  if (!form) return;

  // Inputs
  const currencySelect = document.getElementById("currencySymbol");
  const stdPriceInput = document.getElementById("stdPrice");
  const stdWeightInput = document.getElementById("stdWeight");
  const bulkPriceInput = document.getElementById("bulkPrice");
  const bulkWeightInput = document.getElementById("bulkWeight");

  // Slider & Visualizer Elements
  const usageSlider = document.getElementById("usageSlider");
  const usageValueText = document.getElementById("usageValue");
  const bulkFill = document.getElementById("bulkFill");
  const bulkWasteLabel = document.getElementById("bulkWasteLabel");

  // Outputs
  const stdUnitPriceOut = document.getElementById("stdUnitPriceOut");
  const bulkIllusionOut = document.getElementById("bulkIllusionOut");
  const trueBulkOut = document.getElementById("trueBulkOut");
  const moneyWastedOut = document.getElementById("moneyWastedOut");
  const statusMsg = document.getElementById("calcStatus");

  // Action Buttons
  const calcBtn = document.getElementById("calcBtn");
  const saveBtn = document.getElementById("saveBtn");
  const copyBtn = document.getElementById("copyBtn");
  const pdfBtn = document.getElementById("pdfBtn");
  const resetBtn = document.getElementById("resetBtn");

  if (
    !stdPriceInput ||
    !stdWeightInput ||
    !bulkPriceInput ||
    !bulkWeightInput ||
    !usageSlider ||
    !usageValueText ||
    !bulkFill ||
    !bulkWasteLabel ||
    !stdUnitPriceOut ||
    !bulkIllusionOut ||
    !trueBulkOut ||
    !moneyWastedOut ||
    !statusMsg
  ) {
    return;
  }

  const storageKey = "saved_tool_" + window.location.pathname;
  const buttonTimers = new WeakMap();
  let hasCalculated = false;

  function getCurrency() {
    return currencySelect && currencySelect.value ? currencySelect.value : "$";
  }

  function formatCurrency(amount) {
    const cur = getCurrency();
    if (!Number.isFinite(amount)) return cur + "0.00";
    return (
      cur +
      amount.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    );
  }

  function formatUnitPrice(amount) {
    const cur = getCurrency();
    if (!Number.isFinite(amount)) return cur + "0.00";
    const decimals = amount < 1 ? 3 : 2;
    return (
      cur +
      amount.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      })
    );
  }

  function flashButton(btn, tempText, fallbackText, duration) {
    if (!btn) return;
    const prevTimer = buttonTimers.get(btn);
    if (prevTimer) window.clearTimeout(prevTimer);

    btn.textContent = tempText;
    const timer = window.setTimeout(function () {
      btn.textContent = fallbackText;
      buttonTimers.delete(btn);
    }, duration || 1800);
    buttonTimers.set(btn, timer);
  }

  function setStatus(prefix, body, color) {
    statusMsg.textContent = "";
    if (prefix) {
      const strong = document.createElement("strong");
      strong.textContent = prefix;
      statusMsg.appendChild(strong);
      statusMsg.appendChild(document.createTextNode(" " + body));
    } else {
      statusMsg.textContent = body;
    }
    statusMsg.style.color = color || "inherit";
  }

  function resetOutputs(message, color) {
    const zero = getCurrency() + "0.00";
    stdUnitPriceOut.textContent = zero;
    bulkIllusionOut.textContent = zero;
    trueBulkOut.textContent = zero;
    moneyWastedOut.textContent = zero;
    setStatus("", message, color || "inherit");
    hasCalculated = false;
  }

  function readSavedRaw() {
    try {
      return window.localStorage.getItem(storageKey);
    } catch (err) {
      return null;
    }
  }

  function updateVisualizer() {
    const usage = parseInt(usageSlider.value, 10) || 70;
    const waste = 100 - usage;

    usageValueText.textContent = usage + "%";
    bulkWasteLabel.textContent = waste + "% Wasted";
    bulkFill.style.height = usage + "%";
    bulkWasteLabel.style.color = waste > 0 ? "#b91c1c" : "var(--primary, #0f766e)";
  }

  function calculateValue(options) {
    const isSubmit = Boolean(options && options.fromSubmit);

    const rawStdPrice = stdPriceInput.value.trim();
    const rawStdWeight = stdWeightInput.value.trim();
    const rawBulkPrice = bulkPriceInput.value.trim();
    const rawBulkWeight = bulkWeightInput.value.trim();

    if (!rawStdPrice || !rawStdWeight || !rawBulkPrice || !rawBulkWeight) {
      if (isSubmit) {
        resetOutputs(
          "Please enter valid numbers greater than zero for all price and weight fields.",
          "#b91c1c"
        );
      } else {
        resetOutputs("Enter standard and bulk details to see the true math.", "inherit");
      }
      return false;
    }

    const stdPrice = Number(rawStdPrice);
    const stdWeight = Number(rawStdWeight);
    const bulkPrice = Number(rawBulkPrice);
    const bulkWeight = Number(rawBulkWeight);
    const usagePct = parseInt(usageSlider.value, 10) || 0;

    if (
      !Number.isFinite(stdPrice) ||
      !Number.isFinite(stdWeight) ||
      !Number.isFinite(bulkPrice) ||
      !Number.isFinite(bulkWeight) ||
      stdPrice <= 0 ||
      stdWeight <= 0 ||
      bulkPrice <= 0 ||
      bulkWeight <= 0 ||
      usagePct <= 0
    ) {
      resetOutputs(
        "Please enter valid numbers greater than zero for all price and weight fields.",
        "#b91c1c"
      );
      return false;
    }

    const stdUnitPrice = stdPrice / stdWeight;
    const bulkIllusionPrice = bulkPrice / bulkWeight;
    const usableWeight = bulkWeight * (usagePct / 100);
    const trueBulkPrice = bulkPrice / usableWeight;
    const wastePct = 100 - usagePct;
    const moneyWasted = bulkPrice * (wastePct / 100);

    stdUnitPriceOut.textContent = formatUnitPrice(stdUnitPrice) + " / unit";
    bulkIllusionOut.textContent = formatUnitPrice(bulkIllusionPrice) + " / unit";
    trueBulkOut.textContent = formatUnitPrice(trueBulkPrice) + " / unit";
    moneyWastedOut.textContent = formatCurrency(moneyWasted);

    const sizeNote =
      bulkWeight <= stdWeight
        ? " (Note: bulk quantity is not larger than standard quantity.)"
        : "";

    const tolerance = Math.max(stdUnitPrice, trueBulkPrice, bulkIllusionPrice) * 1e-6;
    const isIllusionEqual = Math.abs(bulkIllusionPrice - stdUnitPrice) <= tolerance;
    const isTrueEqual = Math.abs(trueBulkPrice - stdUnitPrice) <= tolerance;

    if (bulkIllusionPrice > stdUnitPrice && !isIllusionEqual) {
      setStatus(
        "Skip the bulk pack.",
        "Even at 100% usage, the bulk option (" +
          formatUnitPrice(bulkIllusionPrice) +
          " / unit) costs more per unit than the standard size (" +
          formatUnitPrice(stdUnitPrice) +
          " / unit)." +
          sizeNote,
        "#b91c1c"
      );
    } else if (isIllusionEqual && usagePct === 100) {
      setStatus(
        "Same unit price.",
        "At 100% usage, both options cost " + formatUnitPrice(stdUnitPrice) + " / unit." + sizeNote,
        "var(--primary, #0f766e)"
      );
    } else if (isIllusionEqual && usagePct < 100) {
      setStatus(
        "Skip the bulk pack.",
        "Both sizes start at the same unit price, so wasting " +
          wastePct +
          "% pushes your true bulk cost to " +
          formatUnitPrice(trueBulkPrice) +
          " / unit." +
          sizeNote,
        "#b91c1c"
      );
    } else if (usagePct === 100) {
      const savingsPerUnit = stdUnitPrice - bulkIllusionPrice;
      setStatus(
        "Great Deal!",
        "Using 100% of the bulk pack saves " +
          formatUnitPrice(savingsPerUnit) +
          " per unit compared to the standard size." +
          sizeNote,
        "var(--primary, #0f766e)"
      );
    } else if (isTrueEqual) {
      setStatus(
        "Breakeven.",
        "At " +
          usagePct +
          "% usage, your true bulk unit price matches the standard size (" +
          formatUnitPrice(stdUnitPrice) +
          " / unit)." +
          sizeNote,
        "var(--primary, #0f766e)"
      );
    } else if (trueBulkPrice > stdUnitPrice) {
      const breakevenWeight = bulkPrice / stdUnitPrice;
      const breakevenPct = Math.min(100, Math.ceil((breakevenWeight / bulkWeight) * 100));
      setStatus(
        "Spoilage Trap!",
        "Wasting " +
          wastePct +
          "% pushes your true cost to " +
          formatUnitPrice(trueBulkPrice) +
          " / unit. You need to use at least " +
          breakevenPct +
          "% of the bulk pack to beat the standard price." +
          sizeNote,
        "#b91c1c"
      );
    } else {
      setStatus(
        "Still a Deal.",
        "Even with " +
          wastePct +
          "% waste, the bulk pack (" +
          formatUnitPrice(trueBulkPrice) +
          " / unit) stays cheaper than the standard size (" +
          formatUnitPrice(stdUnitPrice) +
          " / unit)." +
          sizeNote,
        "var(--primary, #0f766e)"
      );
    }

    hasCalculated = true;
    return true;
  }

  function loadSavedData() {
    const saved = readSavedRaw();
    if (saved) {
      try {
        const data = JSON.parse(saved);
        if (currencySelect && typeof data.currency === "string") {
          const hasOption = Array.prototype.some.call(currencySelect.options, function (opt) {
            return opt.value === data.currency;
          });
          if (hasOption) currencySelect.value = data.currency;
        }
        if (typeof data.stdPrice === "string") stdPriceInput.value = data.stdPrice;
        if (typeof data.stdWeight === "string") stdWeightInput.value = data.stdWeight;
        if (typeof data.bulkPrice === "string") bulkPriceInput.value = data.bulkPrice;
        if (typeof data.bulkWeight === "string") bulkWeightInput.value = data.bulkWeight;
        if (data.usage !== undefined && data.usage !== null) {
          usageSlider.value = String(data.usage);
        }
      } catch (err) {
        // Ignore malformed localStorage data
      }
    }

    updateVisualizer();
    calculateValue({ fromSubmit: false });
  }

  function saveData() {
    if (saveBtn) saveBtn.blur();
    if (!calculateValue({ fromSubmit: true })) return;

    const data = {
      currency: getCurrency(),
      stdPrice: stdPriceInput.value.trim(),
      stdWeight: stdWeightInput.value.trim(),
      bulkPrice: bulkPriceInput.value.trim(),
      bulkWeight: bulkWeightInput.value.trim(),
      usage: usageSlider.value
    };

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(data));
      flashButton(saveBtn, "Saved!", "Save", 1800);
    } catch (err) {
      setStatus(
        "Storage unavailable.",
        "Your browser blocked localStorage, so this comparison could not be saved locally.",
        "#b91c1c"
      );
    }
  }

  function copySummary() {
    if (copyBtn) copyBtn.blur();
    if (!hasCalculated && !calculateValue({ fromSubmit: true })) return;

    const textToCopy =
      "Bulk-Buy Value & Spoilage Check:\n" +
      "-----------------------------------\n" +
      "Estimated Usage: " + usageValueText.textContent + "\n" +
      "Standard Unit Price: " + stdUnitPriceOut.textContent + "\n" +
      "Bulk Price (Illusion): " + bulkIllusionOut.textContent + "\n" +
      "True Bulk Unit Price (after waste): " + trueBulkOut.textContent + "\n" +
      "Money Wasted on Spoilage: " + moneyWastedOut.textContent + "\n" +
      "Verdict: " + statusMsg.textContent + "\n\n" +
      "Calculated privately at householdexpensetools.com";

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard
        .writeText(textToCopy)
        .then(function () {
          flashButton(copyBtn, "Copied!", "Copy", 1800);
        })
        .catch(function () {
          flashButton(copyBtn, "Copy failed", "Copy", 2000);
        });
    } else {
      flashButton(copyBtn, "Copy unsupported", "Copy", 2000);
    }
  }

  function downloadPDF() {
    if (pdfBtn) pdfBtn.blur();
    if (!hasCalculated && !calculateValue({ fromSubmit: true })) return;
    window.print();
  }

  function clearAll() {
    if (resetBtn) resetBtn.blur();

    const hasEnteredData =
      stdPriceInput.value.trim() !== "" ||
      stdWeightInput.value.trim() !== "" ||
      bulkPriceInput.value.trim() !== "" ||
      bulkWeightInput.value.trim() !== "" ||
      Boolean(readSavedRaw());

    if (hasEnteredData && !window.confirm("Clear all numbers and delete saved data?")) {
      return;
    }

    if (currencySelect) currencySelect.value = "$";
    stdPriceInput.value = "";
    stdWeightInput.value = "";
    bulkPriceInput.value = "";
    bulkWeightInput.value = "";
    usageSlider.value = "70";

    try {
      window.localStorage.removeItem(storageKey);
    } catch (err) {
      // Ignore storage errors
    }

    updateVisualizer();
    resetOutputs("Enter standard and bulk details to see the true math.", "inherit");
    flashButton(resetBtn, "Cleared!", "Clear All", 1500);
    stdPriceInput.focus();
  }

  // Event Listeners
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (calcBtn) calcBtn.blur();
    if (calculateValue({ fromSubmit: true })) {
      flashButton(calcBtn, "Calculated ✓", "Calculate True Value", 1000);
    }
  });

  usageSlider.addEventListener("input", function () {
    updateVisualizer();
    calculateValue({ fromSubmit: false });
  });

  [stdPriceInput, stdWeightInput, bulkPriceInput, bulkWeightInput].forEach(function (input) {
    input.addEventListener("input", function () {
      calculateValue({ fromSubmit: false });
    });
  });

  if (currencySelect) {
    currencySelect.addEventListener("change", function () {
      calculateValue({ fromSubmit: false });
    });
  }

  if (saveBtn) saveBtn.addEventListener("click", saveData);
  if (copyBtn) copyBtn.addEventListener("click", copySummary);
  if (pdfBtn) pdfBtn.addEventListener("click", downloadPDF);
  if (resetBtn) resetBtn.addEventListener("click", clearAll);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadSavedData);
  } else {
    loadSavedData();
  }
})();
