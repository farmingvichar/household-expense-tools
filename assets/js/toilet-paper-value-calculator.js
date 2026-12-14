(function () {
  "use strict";

  function initToiletPaperCalculator() {
    const form = document.getElementById("toiletPaperValueForm");
    if (!form) return;

    const currencySymbolInput = document.getElementById("currencySymbol");

    const packANameInput = document.getElementById("packAName");
    const packAPriceInput = document.getElementById("packAPrice");
    const packARollsInput = document.getElementById("packARolls");
    const packASheetsPerRollInput = document.getElementById("packASheetsPerRoll");
    const packAPlyInput = document.getElementById("packAPly");
    const packASquareFeetInput = document.getElementById("packASquareFeet");

    const packBNameInput = document.getElementById("packBName");
    const packBPriceInput = document.getElementById("packBPrice");
    const packBRollsInput = document.getElementById("packBRolls");
    const packBSheetsPerRollInput = document.getElementById("packBSheetsPerRoll");
    const packBPlyInput = document.getElementById("packBPly");
    const packBSquareFeetInput = document.getElementById("packBSquareFeet");

    const statusMessage = document.getElementById("toiletPaperValueStatus");

    const packATotalSheetsOutput = document.getElementById("packATotalSheets");
    const packBTotalSheetsOutput = document.getElementById("packBTotalSheets");

    const packACostPer100SheetsOutput = document.getElementById("packACostPer100Sheets");
    const packBCostPer100SheetsOutput = document.getElementById("packBCostPer100Sheets");

    const packACostPer100PlySheetsOutput = document.getElementById("packACostPer100PlySheets");
    const packBCostPer100PlySheetsOutput = document.getElementById("packBCostPer100PlySheets");

    const betterValueBySheetsOutput = document.getElementById("betterValueBySheets");
    const betterValueByPlyOutput = document.getElementById("betterValueByPly");

    const differencePer100SheetsOutput = document.getElementById("differencePer100Sheets");
    const differencePercentageOutput = document.getElementById("differencePercentage");
    const costPerSquareFootOutput = document.getElementById("costPerSquareFoot");

    if (
      !currencySymbolInput ||
      !packANameInput ||
      !packAPriceInput ||
      !packARollsInput ||
      !packASheetsPerRollInput ||
      !packAPlyInput ||
      !packASquareFeetInput ||
      !packBNameInput ||
      !packBPriceInput ||
      !packBRollsInput ||
      !packBSheetsPerRollInput ||
      !packBPlyInput ||
      !packBSquareFeetInput ||
      !statusMessage ||
      !packATotalSheetsOutput ||
      !packBTotalSheetsOutput ||
      !packACostPer100SheetsOutput ||
      !packBCostPer100SheetsOutput ||
      !packACostPer100PlySheetsOutput ||
      !packBCostPer100PlySheetsOutput ||
      !betterValueBySheetsOutput ||
      !betterValueByPlyOutput ||
      !differencePer100SheetsOutput ||
      !differencePercentageOutput ||
      !costPerSquareFootOutput
    ) {
      return;
    }

    const calculateButton = form.querySelector('button[type="submit"]');
    const defaultButtonLabel = calculateButton
      ? calculateButton.textContent
      : "Compare toilet paper value";
    let submitTimer = null;
    let hasCalculated = false;

    function getCurrency() {
      const val = currencySymbolInput.value ? currencySymbolInput.value.trim() : "";
      return val !== "" ? val : "$";
    }

    function formatMoney(symbol, amount) {
      if (!Number.isFinite(amount)) return symbol + "0.00";
      const cleanVal = Math.abs(amount) < 0.005 ? 0 : amount;
      const cleanAmount = Math.abs(cleanVal).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      return (cleanVal < 0 ? "-" : "") + symbol + cleanAmount;
    }

    function formatSheets(value) {
      if (!Number.isFinite(value)) return "0";
      return value.toLocaleString("en-US");
    }

    function formatPercentage(value) {
      if (!Number.isFinite(value)) return "0.0%";
      const cleanVal = Math.abs(value) < 0.05 ? 0 : value;
      return cleanVal.toFixed(1) + "%";
    }

    function formatUnitAreaCost(symbol, amount) {
      if (!Number.isFinite(amount)) return "—";
      const cleanSqFt = Math.abs(amount) < 0.0005 ? 0 : amount;
      const perSqFt = Math.abs(cleanSqFt).toLocaleString("en-US", {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3
      });
      const per100SqFt = formatMoney(symbol, amount * 100);
      return (cleanSqFt < 0 ? "-" : "") + symbol + perSqFt + "/sq ft (" + per100SqFt + "/100 sq ft)";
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
      packACostPer100SheetsOutput.textContent = zeroMoney;
      packBCostPer100SheetsOutput.textContent = zeroMoney;
      packACostPer100PlySheetsOutput.textContent = zeroMoney;
      packBCostPer100PlySheetsOutput.textContent = zeroMoney;
      differencePer100SheetsOutput.textContent = zeroMoney;
    }

    function resetResults(message) {
      clearSubmitTimer();
      packATotalSheetsOutput.textContent = "0";
      packBTotalSheetsOutput.textContent = "0";
      syncRestingCurrency();
      betterValueBySheetsOutput.textContent = "—";
      betterValueByPlyOutput.textContent = "—";
      differencePercentageOutput.textContent = "—";
      costPerSquareFootOutput.textContent = "—";
      statusMessage.textContent = message || "Enter two toilet paper packs to compare value.";
      hasCalculated = false;
    }

    function clearResultsForError(message) {
      resetResults(message);
    }

    function getDisplayName(inputValue, fallbackName) {
      const trimmedName = inputValue.trim();
      return trimmedName === "" ? fallbackName : trimmedName;
    }

    function getRequiredPositiveNumber(input, emptyMessage, invalidMessage) {
      const rawValue = input.value.trim();
      if (rawValue === "") {
        return { isValid: false, message: emptyMessage, value: 0 };
      }
      const numberValue = Number(rawValue);
      if (!Number.isFinite(numberValue) || numberValue <= 0) {
        return { isValid: false, message: invalidMessage, value: 0 };
      }
      return { isValid: true, message: "", value: numberValue };
    }

    function getRequiredPositiveWholeNumber(input, emptyMessage, invalidMessage) {
      const result = getRequiredPositiveNumber(input, emptyMessage, invalidMessage);
      if (!result.isValid) return result;
      if (!Number.isInteger(result.value)) {
        return { isValid: false, message: invalidMessage, value: 0 };
      }
      return result;
    }

    function getOptionalPositiveNumber(input, invalidMessage) {
      const rawValue = input.value.trim();
      if (rawValue === "") {
        return { isValid: true, message: "", value: null };
      }
      const numberValue = Number(rawValue);
      if (!Number.isFinite(numberValue) || numberValue <= 0) {
        return { isValid: false, message: invalidMessage, value: null };
      }
      return { isValid: true, message: "", value: numberValue };
    }

    function getBetterValue(labelA, valueA, labelB, valueB) {
      const difference = Math.abs(valueA - valueB);
      if (difference < 0.000001) {
        return "Both packs are tied.";
      }
      return valueA < valueB ? labelA + " is cheaper." : labelB + " is cheaper.";
    }

    function getSquareFootText(symbol, labelA, squareFeetA, priceA, labelB, squareFeetB, priceB) {
      const hasA = squareFeetA !== null;
      const hasB = squareFeetB !== null;

      if (!hasA && !hasB) {
        return "—";
      }

      if (hasA && !hasB) {
        return labelA + ": " + formatUnitAreaCost(symbol, priceA / squareFeetA) + ". Add " + labelB + " square feet to compare.";
      }

      if (!hasA && hasB) {
        return labelB + ": " + formatUnitAreaCost(symbol, priceB / squareFeetB) + ". Add " + labelA + " square feet to compare.";
      }

      const costA = priceA / squareFeetA;
      const costB = priceB / squareFeetB;
      const difference = Math.abs(costA - costB);
      let cheaperText = "Both packs are tied per sq ft.";

      if (difference >= 0.000001) {
        cheaperText = costA < costB ? labelA + " is cheaper." : labelB + " is cheaper.";
      }

      return (
        labelA +
        ": " +
        formatUnitAreaCost(symbol, costA) +
        " · " +
        labelB +
        ": " +
        formatUnitAreaCost(symbol, costB) +
        " · " +
        cheaperText
      );
    }

    function runComparison(isSubmit) {
      const currencySymbol = getCurrency();
      const packAName = getDisplayName(packANameInput.value, "Pack A");
      const packBName = getDisplayName(packBNameInput.value, "Pack B");

      const packAPrice = getRequiredPositiveNumber(
        packAPriceInput,
        "Please enter Pack A final price.",
        "Pack A final price must be greater than 0."
      );
      if (!packAPrice.isValid) {
        clearResultsForError(packAPrice.message);
        return false;
      }

      const packARolls = getRequiredPositiveWholeNumber(
        packARollsInput,
        "Please enter Pack A rolls.",
        "Pack A rolls must be a whole number greater than 0."
      );
      if (!packARolls.isValid) {
        clearResultsForError(packARolls.message);
        return false;
      }

      const packASheetsPerRoll = getRequiredPositiveWholeNumber(
        packASheetsPerRollInput,
        "Please enter Pack A sheets per roll.",
        "Pack A sheets per roll must be a whole number greater than 0."
      );
      if (!packASheetsPerRoll.isValid) {
        clearResultsForError(packASheetsPerRoll.message);
        return false;
      }

      const packAPly = getRequiredPositiveWholeNumber(
        packAPlyInput,
        "Please enter Pack A ply.",
        "Pack A ply must be a whole number greater than 0."
      );
      if (!packAPly.isValid) {
        clearResultsForError(packAPly.message);
        return false;
      }

      const packASquareFeet = getOptionalPositiveNumber(
        packASquareFeetInput,
        "Pack A total square feet must be greater than 0."
      );
      if (!packASquareFeet.isValid) {
        clearResultsForError(packASquareFeet.message);
        return false;
      }

      const packBPrice = getRequiredPositiveNumber(
        packBPriceInput,
        "Please enter Pack B final price.",
        "Pack B final price must be greater than 0."
      );
      if (!packBPrice.isValid) {
        clearResultsForError(packBPrice.message);
        return false;
      }

      const packBRolls = getRequiredPositiveWholeNumber(
        packBRollsInput,
        "Please enter Pack B rolls.",
        "Pack B rolls must be a whole number greater than 0."
      );
      if (!packBRolls.isValid) {
        clearResultsForError(packBRolls.message);
        return false;
      }

      const packBSheetsPerRoll = getRequiredPositiveWholeNumber(
        packBSheetsPerRollInput,
        "Please enter Pack B sheets per roll.",
        "Pack B sheets per roll must be a whole number greater than 0."
      );
      if (!packBSheetsPerRoll.isValid) {
        clearResultsForError(packBSheetsPerRoll.message);
        return false;
      }

      const packBPly = getRequiredPositiveWholeNumber(
        packBPlyInput,
        "Please enter Pack B ply.",
        "Pack B ply must be a whole number greater than 0."
      );
      if (!packBPly.isValid) {
        clearResultsForError(packBPly.message);
        return false;
      }

      const packBSquareFeet = getOptionalPositiveNumber(
        packBSquareFeetInput,
        "Pack B total square feet must be greater than 0."
      );
      if (!packBSquareFeet.isValid) {
        clearResultsForError(packBSquareFeet.message);
        return false;
      }

      const packATotalSheets = packARolls.value * packASheetsPerRoll.value;
      const packBTotalSheets = packBRolls.value * packBSheetsPerRoll.value;

      const packACostPer100Sheets = (packAPrice.value / packATotalSheets) * 100;
      const packBCostPer100Sheets = (packBPrice.value / packBTotalSheets) * 100;

      const packATotalPlySheets = packATotalSheets * packAPly.value;
      const packBTotalPlySheets = packBTotalSheets * packBPly.value;

      const packACostPer100PlySheets = (packAPrice.value / packATotalPlySheets) * 100;
      const packBCostPer100PlySheets = (packBPrice.value / packBTotalPlySheets) * 100;

      const sheetDifference = Math.abs(packACostPer100Sheets - packBCostPer100Sheets);
      const higherSheetCost = Math.max(packACostPer100Sheets, packBCostPer100Sheets);
      const differencePercent = higherSheetCost > 0 ? (sheetDifference / higherSheetCost) * 100 : 0;

      packATotalSheetsOutput.textContent = formatSheets(packATotalSheets);
      packBTotalSheetsOutput.textContent = formatSheets(packBTotalSheets);

      packACostPer100SheetsOutput.textContent = formatMoney(currencySymbol, packACostPer100Sheets);
      packBCostPer100SheetsOutput.textContent = formatMoney(currencySymbol, packBCostPer100Sheets);

      packACostPer100PlySheetsOutput.textContent = formatMoney(currencySymbol, packACostPer100PlySheets);
      packBCostPer100PlySheetsOutput.textContent = formatMoney(currencySymbol, packBCostPer100PlySheets);

      betterValueBySheetsOutput.textContent = getBetterValue(
        packAName,
        packACostPer100Sheets,
        packBName,
        packBCostPer100Sheets
      );

      betterValueByPlyOutput.textContent = getBetterValue(
        packAName,
        packACostPer100PlySheets,
        packBName,
        packBCostPer100PlySheets
      );

      differencePer100SheetsOutput.textContent = formatMoney(currencySymbol, sheetDifference);
      differencePercentageOutput.textContent = formatPercentage(differencePercent);

      costPerSquareFootOutput.textContent = getSquareFootText(
        currencySymbol,
        packAName,
        packASquareFeet.value,
        packAPrice.value,
        packBName,
        packBSquareFeet.value,
        packBPrice.value
      );

      statusMessage.textContent = "Calculated. For different ply counts, check the ply-adjusted result first.";
      hasCalculated = true;

      if (isSubmit) {
        flashSubmitButton();
      }
      return true;
    }

    function areRequiredFieldsFilled() {
      return (
        packAPriceInput.value.trim() !== "" &&
        packARollsInput.value.trim() !== "" &&
        packASheetsPerRollInput.value.trim() !== "" &&
        packAPlyInput.value.trim() !== "" &&
        packBPriceInput.value.trim() !== "" &&
        packBRollsInput.value.trim() !== "" &&
        packBSheetsPerRollInput.value.trim() !== "" &&
        packBPlyInput.value.trim() !== ""
      );
    }

    function hasEnteredData() {
      const fields = [
        packANameInput,
        packAPriceInput,
        packARollsInput,
        packASheetsPerRollInput,
        packAPlyInput,
        packASquareFeetInput,
        packBNameInput,
        packBPriceInput,
        packBRollsInput,
        packBSheetsPerRollInput,
        packBPlyInput,
        packBSquareFeetInput
      ];
      for (let i = 0; i < fields.length; i++) {
        if (fields[i].value.trim() !== "") return true;
      }
      return currencySymbolInput.value !== "$";
    }

    function handleLiveUpdate() {
      if (areRequiredFieldsFilled()) {
        runComparison(false);
      } else if (hasCalculated) {
        resetResults("Enter all required Pack A and Pack B details to compare value.");
      } else {
        syncRestingCurrency();
      }
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (calculateButton) calculateButton.blur();
      runComparison(true);
    });

    form.addEventListener("input", handleLiveUpdate);
    form.addEventListener("change", handleLiveUpdate);

    form.addEventListener("reset", function (event) {
      if (hasEnteredData() && !window.confirm("Clear all pack details and reset the calculator?")) {
        event.preventDefault();
        return;
      }

      window.setTimeout(function () {
        resetResults("Enter two toilet paper packs to compare value.");
        packAPriceInput.focus();
      }, 0);
    });

    resetResults("Enter two toilet paper packs to compare value.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initToiletPaperCalculator);
  } else {
    initToiletPaperCalculator();
  }
})();
