(function () {
  "use strict";

  function initLaundryCostCalculator() {
    const form = document.getElementById("laundryCostForm");
    if (!form) return;

    const currencySymbolInput = document.getElementById("currencySymbol");
    const loadsPerWeekInput = document.getElementById("loadsPerWeek");
    const washerCostInput = document.getElementById("washerCost");
    const dryerCostInput = document.getElementById("dryerCost");
    const suppliesCostInput = document.getElementById("suppliesCost");
    const waterCostInput = document.getElementById("waterCost");
    const otherCostInput = document.getElementById("otherCost");
    const statusMessage = document.getElementById("laundryCostStatus");
    const costPerLoadOutput = document.getElementById("costPerLoad");
    const weeklyLaundryCostOutput = document.getElementById("weeklyLaundryCost");
    const monthlyLaundryCostOutput = document.getElementById("monthlyLaundryCost");
    const yearlyLaundryCostOutput = document.getElementById("yearlyLaundryCost");
    const largestCostPartOutput = document.getElementById("largestCostPart");

    if (
      !currencySymbolInput ||
      !loadsPerWeekInput ||
      !washerCostInput ||
      !dryerCostInput ||
      !suppliesCostInput ||
      !waterCostInput ||
      !otherCostInput ||
      !statusMessage ||
      !costPerLoadOutput ||
      !weeklyLaundryCostOutput ||
      !monthlyLaundryCostOutput ||
      !yearlyLaundryCostOutput ||
      !largestCostPartOutput
    ) {
      return;
    }

    const calculateButton = form.querySelector('button[type="submit"]');
    const defaultButtonLabel = calculateButton
      ? calculateButton.textContent
      : "Calculate laundry cost";
    let submitTimer = null;
    let hasCalculated = false;

    function getCurrency() {
      const val = currencySymbolInput.value ? currencySymbolInput.value.trim() : "";
      return val !== "" ? val : "$";
    }

    function formatMoney(symbol, amount) {
      if (!Number.isFinite(amount)) return symbol + "0.00";
      const cleanVal = Math.abs(amount) < 0.005 ? 0 : amount;
      const formatted = Math.abs(cleanVal).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      return (cleanVal < 0 ? "-" : "") + symbol + formatted;
    }

    function formatLoads(value) {
      const roundedValue = Math.round((value + Number.EPSILON) * 100) / 100;
      if (Number.isInteger(roundedValue)) {
        return roundedValue.toString();
      }
      return roundedValue.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    }

    function clearSubmitTimer() {
      if (submitTimer) {
        window.clearTimeout(submitTimer);
        submitTimer = null;
      }
      if (calculateButton) {
        calculateButton.textContent = defaultButtonLabel;
      }
    }

    function flashSubmitButton() {
      if (!calculateButton) return;
      clearSubmitTimer();
      calculateButton.textContent = "Calculated ✓";
      submitTimer = window.setTimeout(function () {
        calculateButton.textContent = defaultButtonLabel;
        submitTimer = null;
      }, 1000);
    }

    function syncRestingCurrency() {
      const zeroMoney = getCurrency() + "0.00";
      costPerLoadOutput.textContent = zeroMoney;
      weeklyLaundryCostOutput.textContent = zeroMoney;
      monthlyLaundryCostOutput.textContent = zeroMoney;
      yearlyLaundryCostOutput.textContent = zeroMoney;
    }

    function resetResults(message) {
      clearSubmitTimer();
      syncRestingCurrency();
      largestCostPartOutput.textContent = "—";
      statusMessage.textContent =
        message || "Enter your laundry costs to estimate total laundry spending.";
      hasCalculated = false;
    }

    function clearResultsForError(message) {
      resetResults(message);
    }

    function getRequiredNumber(input, emptyMessage, invalidMessage) {
      const rawValue = input.value.trim();
      if (rawValue === "") {
        return { isValid: false, message: emptyMessage, value: 0 };
      }
      const numberValue = Number(rawValue);
      if (!Number.isFinite(numberValue) || numberValue < 0) {
        return { isValid: false, message: invalidMessage, value: 0 };
      }
      return { isValid: true, message: "", value: numberValue };
    }

    function getOptionalNumber(input, invalidMessage) {
      const rawValue = input.value.trim();
      if (rawValue === "") {
        return { isValid: true, message: "", value: 0 };
      }
      const numberValue = Number(rawValue);
      if (!Number.isFinite(numberValue) || numberValue < 0) {
        return { isValid: false, message: invalidMessage, value: 0 };
      }
      return { isValid: true, message: "", value: numberValue };
    }

    function getLargestCostPart(parts) {
      let largestValue = 0;
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].value > largestValue) {
          largestValue = parts[i].value;
        }
      }

      if (largestValue <= 0) {
        return "—";
      }

      const largestParts = parts.filter(function (part) {
        return Math.abs(part.value - largestValue) < 0.000001;
      });

      if (largestParts.length === 1) {
        return largestParts[0].label;
      }

      if (largestParts.length === 2) {
        return "Tied: " + largestParts[0].label + " & " + largestParts[1].label;
      }

      return (
        "Tied: " +
        largestParts
          .map(function (part) {
            return part.label;
          })
          .join(", ")
      );
    }

    function runCalculation(isSubmit) {
      const currencySymbol = getCurrency();
      const loadsPerWeekValue = loadsPerWeekInput.value.trim();
      const loadsPerWeek = Number(loadsPerWeekValue);

      if (loadsPerWeekValue === "") {
        clearResultsForError("Please enter loads per week.");
        return false;
      }

      if (!Number.isFinite(loadsPerWeek) || loadsPerWeek <= 0) {
        clearResultsForError("Loads per week must be greater than 0.");
        return false;
      }

      const washerCost = getRequiredNumber(
        washerCostInput,
        "Please enter washer cost per load.",
        "Washer cost must be 0 or greater."
      );
      if (!washerCost.isValid) {
        clearResultsForError(washerCost.message);
        return false;
      }

      const dryerCost = getRequiredNumber(
        dryerCostInput,
        "Please enter dryer cost per load. Use 0 if you do not use a dryer.",
        "Dryer cost must be 0 or greater."
      );
      if (!dryerCost.isValid) {
        clearResultsForError(dryerCost.message);
        return false;
      }

      const suppliesCost = getRequiredNumber(
        suppliesCostInput,
        "Please enter detergent or supplies cost per load.",
        "Detergent/supplies cost must be 0 or greater."
      );
      if (!suppliesCost.isValid) {
        clearResultsForError(suppliesCost.message);
        return false;
      }

      const waterCost = getOptionalNumber(
        waterCostInput,
        "Water cost must be 0 or greater."
      );
      if (!waterCost.isValid) {
        clearResultsForError(waterCost.message);
        return false;
      }

      const otherCost = getOptionalNumber(
        otherCostInput,
        "Other cost must be 0 or greater."
      );
      if (!otherCost.isValid) {
        clearResultsForError(otherCost.message);
        return false;
      }

      const costParts = [
        { label: "Washer", value: washerCost.value },
        { label: "Dryer", value: dryerCost.value },
        { label: "Detergent/supplies", value: suppliesCost.value },
        { label: "Water", value: waterCost.value },
        { label: "Other", value: otherCost.value }
      ];

      const costPerLoadValue =
        washerCost.value +
        dryerCost.value +
        suppliesCost.value +
        waterCost.value +
        otherCost.value;

      if (costPerLoadValue <= 0) {
        clearResultsForError("At least one cost field must be greater than 0.");
        return false;
      }

      const weeklyLaundryCostValue = costPerLoadValue * loadsPerWeek;
      const yearlyLaundryCostValue = weeklyLaundryCostValue * 52;
      const monthlyLaundryCostValue = yearlyLaundryCostValue / 12;
      const largestCostPartValue = getLargestCostPart(costParts);

      costPerLoadOutput.textContent = formatMoney(currencySymbol, costPerLoadValue);
      weeklyLaundryCostOutput.textContent = formatMoney(currencySymbol, weeklyLaundryCostValue);
      monthlyLaundryCostOutput.textContent = formatMoney(currencySymbol, monthlyLaundryCostValue);
      yearlyLaundryCostOutput.textContent = formatMoney(currencySymbol, yearlyLaundryCostValue);
      largestCostPartOutput.textContent = largestCostPartValue;

      statusMessage.textContent =
        "Calculated for " +
        formatLoads(loadsPerWeek) +
        " load" +
        (loadsPerWeek === 1 ? "" : "s") +
        " per week.";

      hasCalculated = true;

      if (isSubmit) {
        flashSubmitButton();
      }
      return true;
    }

    function areRequiredFieldsFilled() {
      return (
        loadsPerWeekInput.value.trim() !== "" &&
        washerCostInput.value.trim() !== "" &&
        dryerCostInput.value.trim() !== "" &&
        suppliesCostInput.value.trim() !== ""
      );
    }

    function hasEnteredData() {
      const fields = [
        loadsPerWeekInput,
        washerCostInput,
        dryerCostInput,
        suppliesCostInput,
        waterCostInput,
        otherCostInput
      ];
      for (let i = 0; i < fields.length; i++) {
        if (fields[i].value.trim() !== "") return true;
      }
      return currencySymbolInput.value !== "$";
    }

    function handleLiveUpdate() {
      if (areRequiredFieldsFilled()) {
        runCalculation(false);
      } else if (hasCalculated) {
        resetResults("Enter loads per week and required per-load costs to update the estimate.");
      } else {
        syncRestingCurrency();
      }
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (calculateButton) calculateButton.blur();
      runCalculation(true);
    });

    form.addEventListener("input", handleLiveUpdate);
    form.addEventListener("change", handleLiveUpdate);

    form.addEventListener("reset", function (event) {
      if (hasEnteredData() && !window.confirm("Clear all laundry inputs and reset the calculator?")) {
        event.preventDefault();
        return;
      }

      window.setTimeout(function () {
        resetResults("Enter your laundry costs to estimate total laundry spending.");
        loadsPerWeekInput.focus();
      }, 0);
    });

    resetResults("Enter your laundry costs to estimate total laundry spending.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLaundryCostCalculator);
  } else {
    initLaundryCostCalculator();
  }
})();
