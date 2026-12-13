(function () {
  "use strict";

  function initDiningCalculator() {
    const form = document.getElementById("diningCalcForm");
    if (!form) return;

    const currencySelect = document.getElementById("currencySelect");

    // Form Inputs
    const dinersInput = document.getElementById("diners");
    const mealsOutInput = document.getElementById("mealsOut");
    const costOutInput = document.getElementById("costOut");
    const markupInput = document.getElementById("markup");
    const costHomeInput = document.getElementById("costHome");

    // Result Outputs
    const outMonthlyTotalEl = document.getElementById("outMonthlyTotal");
    const homeMonthlyTotalEl = document.getElementById("homeMonthlyTotal");
    const monthlySavingsEl = document.getElementById("monthlySavings");
    const annualSavingsEl = document.getElementById("annualSavings");
    const statusMsg = document.getElementById("calcStatus");

    // Action Buttons
    const calcBtn = document.getElementById("calcBtn");
    const saveBtn = document.getElementById("saveBtn");
    const copyBtn = document.getElementById("copyBtn");
    const pdfBtn = document.getElementById("pdfBtn");
    const resetBtn = document.getElementById("resetBtn");

    if (
      !dinersInput ||
      !mealsOutInput ||
      !costOutInput ||
      !markupInput ||
      !costHomeInput ||
      !outMonthlyTotalEl ||
      !homeMonthlyTotalEl ||
      !monthlySavingsEl ||
      !annualSavingsEl ||
      !statusMsg
    ) {
      return;
    }

    const storageKey = "saved_tool_" + window.location.pathname;
    const buttonTimers = new WeakMap();
    const weeksPerMonth = 4.333;
    let hasCalculated = false;

    function getCurrency() {
      return currencySelect && currencySelect.value ? currencySelect.value : "$";
    }

    function roundCents(value) {
      return Math.round((value + Number.EPSILON) * 100) / 100;
    }

    function formatCurrency(amount, symOverride) {
      const sym = symOverride || getCurrency();
      if (!Number.isFinite(amount)) return sym + "0.00";
      const cleanVal = Math.abs(amount) < 0.005 ? 0 : amount;
      const formatted = Math.abs(cleanVal).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      return (cleanVal < 0 ? "-" : "") + sym + formatted;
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

    function setStatus(message, color) {
      statusMsg.textContent = message;
      statusMsg.style.color = color || "inherit";
    }

    function resetOutputs(message, color) {
      const sym = getCurrency();
      const zero = formatCurrency(0, sym);
      outMonthlyTotalEl.textContent = zero;
      homeMonthlyTotalEl.textContent = zero;
      monthlySavingsEl.textContent = zero;
      annualSavingsEl.textContent = zero;
      setStatus(message || "Enter your details to estimate the result.", color || "inherit");
      hasCalculated = false;
    }

    function readSavedRaw() {
      try {
        return window.localStorage.getItem(storageKey);
      } catch (err) {
        return null;
      }
    }

    function calculateSavings(options) {
      const isSubmit = Boolean(options && options.fromSubmit);
      const sym = getCurrency();

      const rawDiners = dinersInput.value.trim();
      const rawMealsOut = mealsOutInput.value.trim();
      const rawCostOut = costOutInput.value.trim();
      const rawMarkup = markupInput.value.trim();
      const rawCostHome = costHomeInput.value.trim();

      if (!rawDiners || !rawMealsOut || !rawCostOut || !rawMarkup || !rawCostHome) {
        if (isSubmit) {
          resetOutputs("Please fill in all fields with valid numbers to calculate your savings.", "#b91c1c");
        } else {
          resetOutputs("Enter your details to estimate the result.", "inherit");
        }
        return false;
      }

      const diners = Number(rawDiners);
      const mealsOut = Number(rawMealsOut);
      const costOut = Number(rawCostOut);
      const markup = Number(rawMarkup);
      const costHome = Number(rawCostHome);

      if (!Number.isFinite(diners) || !Number.isInteger(diners) || diners < 1) {
        resetOutputs("Household size (diners) must be a whole number of at least 1.", "#b91c1c");
        return false;
      }

      if (
        !Number.isFinite(mealsOut) ||
        !Number.isFinite(costOut) ||
        !Number.isFinite(markup) ||
        !Number.isFinite(costHome) ||
        mealsOut < 0 ||
        costOut < 0 ||
        markup < 0 ||
        costHome < 0
      ) {
        resetOutputs("Meals per week, meal costs, and tax/tip percentage must be zero or higher.", "#b91c1c");
        return false;
      }

      const trueCostOut = roundCents(costOut * (1 + markup / 100));
      const weeklyOut = roundCents(trueCostOut * diners * mealsOut);
      const weeklyHome = roundCents(costHome * diners * mealsOut);
      const monthlyOut = roundCents(weeklyOut * weeksPerMonth);
      const monthlyHome = roundCents(weeklyHome * weeksPerMonth);
      const monthlySavings = roundCents(monthlyOut - monthlyHome);
      const annualSavings = roundCents(monthlySavings * 12);

      outMonthlyTotalEl.textContent = formatCurrency(monthlyOut, sym);
      homeMonthlyTotalEl.textContent = formatCurrency(monthlyHome, sym);
      monthlySavingsEl.textContent = formatCurrency(monthlySavings, sym);
      annualSavingsEl.textContent = formatCurrency(annualSavings, sym);

      if (mealsOut === 0) {
        setStatus(
          "With 0 restaurant or takeout meals per week, both monthly dining out and replacement home-cooking costs are " +
            formatCurrency(0, sym) +
            ".",
          "inherit"
        );
      } else if (monthlySavings > 0) {
        setStatus(
          "Success! By cooking these meals at home, you save " +
            formatCurrency(annualSavings, sym) +
            " per year (" +
            formatCurrency(monthlySavings, sym) +
            " per month).",
          "var(--primary, #0f766e)"
        );
      } else if (monthlySavings === 0) {
        setStatus(
          "Breakeven. Your estimated dining out cost matches your estimated home-cooking cost at " +
            formatCurrency(monthlyOut, sym) +
            " per month.",
          "inherit"
        );
      } else {
        setStatus(
          "Based on these numbers, home cooking costs " +
            formatCurrency(Math.abs(monthlySavings), sym) +
            " more per month (" +
            formatCurrency(Math.abs(annualSavings), sym) +
            " per year) than dining out.",
          "#b91c1c"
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
          if (typeof data.diners === "string") dinersInput.value = data.diners;
          if (typeof data.mealsOut === "string") mealsOutInput.value = data.mealsOut;
          if (typeof data.costOut === "string") costOutInput.value = data.costOut;
          if (typeof data.markup === "string") markupInput.value = data.markup;
          if (typeof data.costHome === "string") costHomeInput.value = data.costHome;
        } catch (err) {
          // Ignore malformed localStorage data
        }
      }

      calculateSavings({ fromSubmit: false });
    }

    function saveData() {
      if (saveBtn) saveBtn.blur();
      if (!calculateSavings({ fromSubmit: true })) return;

      const data = {
        currency: getCurrency(),
        diners: dinersInput.value.trim(),
        mealsOut: mealsOutInput.value.trim(),
        costOut: costOutInput.value.trim(),
        markup: markupInput.value.trim(),
        costHome: costHomeInput.value.trim()
      };

      try {
        window.localStorage.setItem(storageKey, JSON.stringify(data));
        flashButton(saveBtn, "Saved!", "Save", 1800);
      } catch (err) {
        setStatus("Your browser blocked localStorage, so this estimate could not be saved locally.", "#b91c1c");
      }
    }

    function copySummary() {
      if (copyBtn) copyBtn.blur();
      if (!hasCalculated && !calculateSavings({ fromSubmit: true })) return;

      const textToCopy =
        "Dining Out vs. Home Cooking Breakdown:\n" +
        "----------------------------------------\n" +
        "Monthly Dining Out: " + outMonthlyTotalEl.textContent + "\n" +
        "Monthly Home Cooking: " + homeMonthlyTotalEl.textContent + "\n" +
        "Net Monthly Savings: " + monthlySavingsEl.textContent + "\n" +
        "Annual Savings Potential: " + annualSavingsEl.textContent + "\n\n" +
        "Calculated privately at https://householdexpensetools.com/tools/dining-out-vs-cooking-calculator/";

      function fallbackCopy() {
        const tempInput = document.createElement("textarea");
        tempInput.value = textToCopy;
        tempInput.setAttribute("readonly", "");
        tempInput.style.position = "fixed";
        tempInput.style.opacity = "0";
        document.body.appendChild(tempInput);
        tempInput.select();
        let copied = false;
        try {
          copied = document.execCommand("copy");
        } catch (err) {
          copied = false;
        }
        document.body.removeChild(tempInput);

        if (copied) {
          flashButton(copyBtn, "Copied!", "Copy", 1800);
        } else {
          flashButton(copyBtn, "Copy failed", "Copy", 2000);
        }
      }

      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard
          .writeText(textToCopy)
          .then(function () {
            flashButton(copyBtn, "Copied!", "Copy", 1800);
          })
          .catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    }

    function downloadPDF() {
      if (pdfBtn) pdfBtn.blur();
      if (!hasCalculated && !calculateSavings({ fromSubmit: true })) return;
      window.print();
    }

    function clearAll() {
      if (resetBtn) resetBtn.blur();

      const hasEnteredData =
        dinersInput.value.trim() !== "" ||
        mealsOutInput.value.trim() !== "" ||
        costOutInput.value.trim() !== "" ||
        markupInput.value.trim() !== "" ||
        costHomeInput.value.trim() !== "" ||
        Boolean(readSavedRaw());

      if (hasEnteredData && !window.confirm("Clear all numbers and delete saved data?")) {
        return;
      }

      if (currencySelect) currencySelect.value = "$";
      dinersInput.value = "";
      mealsOutInput.value = "";
      costOutInput.value = "";
      markupInput.value = "";
      costHomeInput.value = "";

      try {
        window.localStorage.removeItem(storageKey);
      } catch (err) {
        // Ignore storage errors
      }

      resetOutputs("Enter your details to estimate the result.", "inherit");
      flashButton(resetBtn, "Cleared!", "Clear All", 1500);
      dinersInput.focus();
    }

    // Event Listeners
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (calcBtn) calcBtn.blur();
      if (calculateSavings({ fromSubmit: true })) {
        flashButton(calcBtn, "Calculated ✓", "Calculate Savings", 1000);
      }
    });

    [dinersInput, mealsOutInput, costOutInput, markupInput, costHomeInput].forEach(function (input) {
      input.addEventListener("input", function () {
        calculateSavings({ fromSubmit: false });
      });
    });

    if (currencySelect) {
      currencySelect.addEventListener("change", function () {
        calculateSavings({ fromSubmit: false });
      });
    }

    if (saveBtn) saveBtn.addEventListener("click", saveData);
    if (copyBtn) copyBtn.addEventListener("click", copySummary);
    if (pdfBtn) pdfBtn.addEventListener("click", downloadPDF);
    if (resetBtn) resetBtn.addEventListener("click", clearAll);

    loadSavedData();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDiningCalculator);
  } else {
    initDiningCalculator();
  }
})();
