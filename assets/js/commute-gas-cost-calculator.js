(() => {
  "use strict";

  const DEFAULTS = {
    us: {
      distance: "18",
      efficiency: "28",
      fuelPrice: "3.45"
    },
    metric: {
      distance: "25",
      efficiency: "8.5",
      fuelPrice: "1.55"
    }
  };

  const currencyFormatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const quantityFormatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });

  const toCents = (value) => {
    if (!Number.isFinite(value) || value === 0) {
      return 0;
    }
    const sign = value < 0 ? -1 : 1;
    return sign * Math.round((Math.abs(value) + Number.EPSILON) * 100);
  };

  const roundToDecimals = (value, decimals) => {
    if (!Number.isFinite(value) || value === 0) {
      return 0;
    }
    const factor = 10 ** decimals;
    const sign = value < 0 ? -1 : 1;
    return (sign * Math.round((Math.abs(value) + Number.EPSILON) * factor)) / factor;
  };

  const formatCurrency = (amount, symbol) => {
    const cents = toCents(amount);
    const normalized = cents === 0 ? 0 : cents / 100;
    if (normalized < 0) {
      return `-${symbol}${currencyFormatter.format(Math.abs(normalized))}`;
    }
    return `${symbol}${currencyFormatter.format(normalized)}`;
  };

  const formatQuantity = (value, decimals = 2) => {
    const rounded = roundToDecimals(value, decimals);
    const normalized = rounded === 0 ? 0 : rounded;
    return quantityFormatter.format(normalized);
  };

  const parseNumber = (rawValue) => {
    if (typeof rawValue !== "string") {
      return NaN;
    }
    const trimmed = rawValue.trim();
    if (trimmed === "") {
      return NaN;
    }
    return Number(trimmed);
  };

  const clampInteger = (value, min, max) => {
    const rounded = Math.round(value);
    return Math.min(max, Math.max(min, rounded));
  };

  const matchesDefault = (rawValue, defaultValue) => {
    const trimmed = rawValue.trim();
    if (trimmed === "") {
      return true;
    }
    const numericValue = Number(trimmed);
    return Number.isFinite(numericValue) && numericValue === Number(defaultValue);
  };

  document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("commute-form");
    if (!form) {
      return;
    }

    const currencySelect = document.getElementById("commute-currency");
    const unitSelect = document.getElementById("commute-unit");
    const distanceInput = document.getElementById("one-way-distance");
    const daysInput = document.getElementById("days-per-week");
    const weeksInput = document.getElementById("weeks-per-year");
    const efficiencyInput = document.getElementById("fuel-efficiency");
    const fuelPriceInput = document.getElementById("fuel-price");
    const dailyExtrasInput = document.getElementById("daily-extras");
    const resetButton = document.getElementById("commute-reset");

    const labelDistance = document.getElementById("label-distance");
    const labelEfficiency = document.getElementById("label-efficiency");
    const hintEfficiency = document.getElementById("hint-efficiency");
    const labelFuelPrice = document.getElementById("label-fuel-price");

    const statusEl = document.getElementById("commute-status");
    const resDailyEl = document.getElementById("res-daily");
    const resWeeklyEl = document.getElementById("res-weekly");
    const resWeeklyDistEl = document.getElementById("res-weekly-dist");
    const resMonthlyEl = document.getElementById("res-monthly");
    const resAnnualEl = document.getElementById("res-annual");
    const resAnnualFuelEl = document.getElementById("res-annual-fuel");
    const resWfhMonthEl = document.getElementById("res-wfh-month");
    const resWfhYearEl = document.getElementById("res-wfh-year");

    let resetTimerId = null;

    const getCurrencySymbol = () => (currencySelect && currencySelect.value ? currencySelect.value : "$");
    const getUnit = () => (unitSelect && unitSelect.value === "metric" ? "metric" : "us");

    const updateUnitLabels = () => {
      const unit = getUnit();
      const symbol = getCurrencySymbol();

      if (unit === "metric") {
        if (labelDistance) {
          labelDistance.textContent = "One-way commute distance (km)";
        }
        if (labelEfficiency) {
          labelEfficiency.textContent = "Vehicle fuel consumption (L/100km)";
        }
        if (hintEfficiency) {
          hintEfficiency.textContent = "Average liters used per 100 kilometers.";
        }
        if (labelFuelPrice) {
          labelFuelPrice.textContent = `Fuel price per liter (${symbol})`;
        }
      } else {
        if (labelDistance) {
          labelDistance.textContent = "One-way commute distance (miles)";
        }
        if (labelEfficiency) {
          labelEfficiency.textContent = "Vehicle fuel efficiency (MPG)";
        }
        if (hintEfficiency) {
          hintEfficiency.textContent = "Combined city/highway miles per gallon.";
        }
        if (labelFuelPrice) {
          labelFuelPrice.textContent = `Gas price per gallon (${symbol})`;
        }
      }
    };

    const renderOutputs = ({
      symbol,
      unit,
      dailyTotal,
      weeklyTotal,
      weeklyDist,
      monthlyTotal,
      annualTotal,
      annualFuel,
      wfhMonthlySavings,
      wfhAnnualSavings
    }) => {
      const roundedWeeklyDist = roundToDecimals(weeklyDist, 2);
      const roundedAnnualFuel = roundToDecimals(annualFuel, 2);

      const distUnitLabel = unit === "metric" ? "km" : roundedWeeklyDist === 1 ? "mile" : "miles";
      const fuelUnitLabel =
        unit === "metric"
          ? roundedAnnualFuel === 1
            ? "liter"
            : "liters"
          : roundedAnnualFuel === 1
            ? "gallon"
            : "gallons";

      if (resDailyEl) {
        resDailyEl.textContent = formatCurrency(dailyTotal, symbol);
      }
      if (resWeeklyEl) {
        resWeeklyEl.textContent = formatCurrency(weeklyTotal, symbol);
      }
      if (resWeeklyDistEl) {
        resWeeklyDistEl.textContent = `${formatQuantity(roundedWeeklyDist)} ${distUnitLabel} / week`;
      }
      if (resMonthlyEl) {
        resMonthlyEl.textContent = formatCurrency(monthlyTotal, symbol);
      }
      if (resAnnualEl) {
        resAnnualEl.textContent = formatCurrency(annualTotal, symbol);
      }
      if (resAnnualFuelEl) {
        resAnnualFuelEl.textContent = `${formatQuantity(roundedAnnualFuel)} ${fuelUnitLabel} / year`;
      }
      if (resWfhMonthEl) {
        resWfhMonthEl.textContent = `${formatCurrency(wfhMonthlySavings, symbol)}/month`;
      }
      if (resWfhYearEl) {
        resWfhYearEl.textContent = `${formatCurrency(wfhAnnualSavings, symbol)}/year`;
      }
    };

    const setZeroOutputs = (symbol, unit) => {
      renderOutputs({
        symbol,
        unit,
        dailyTotal: 0,
        weeklyTotal: 0,
        weeklyDist: 0,
        monthlyTotal: 0,
        annualTotal: 0,
        annualFuel: 0,
        wfhMonthlySavings: 0,
        wfhAnnualSavings: 0
      });
    };

    const calculate = () => {
      const symbol = getCurrencySymbol();
      const unit = getUnit();

      const oneWay = distanceInput ? parseNumber(distanceInput.value) : NaN;
      const rawDays = daysInput ? parseNumber(daysInput.value) : NaN;
      const rawWeeks = weeksInput ? parseNumber(weeksInput.value) : NaN;
      const efficiency = efficiencyInput ? parseNumber(efficiencyInput.value) : NaN;
      const fuelPrice = fuelPriceInput ? parseNumber(fuelPriceInput.value) : NaN;
      const rawExtras = dailyExtrasInput ? dailyExtrasInput.value.trim() : "";
      const dailyExtras = rawExtras === "" ? 0 : Number(rawExtras);

      if (
        !Number.isFinite(oneWay) ||
        oneWay < 0 ||
        !Number.isFinite(rawDays) ||
        !Number.isFinite(rawWeeks) ||
        !Number.isFinite(efficiency) ||
        efficiency <= 0 ||
        !Number.isFinite(fuelPrice) ||
        fuelPrice < 0 ||
        !Number.isFinite(dailyExtras) ||
        dailyExtras < 0
      ) {
        setZeroOutputs(symbol, unit);
        if (statusEl) {
          if (!Number.isFinite(efficiency) || efficiency <= 0) {
            statusEl.textContent =
              unit === "metric"
                ? "Enter a fuel consumption value greater than 0 L/100km to calculate commute costs."
                : "Enter a vehicle fuel efficiency greater than 0 MPG to calculate commute costs.";
          } else {
            statusEl.textContent = "Enter valid non-negative numbers to calculate your estimated commute costs.";
          }
        }
        return;
      }

      const daysPerWeek = clampInteger(rawDays, 1, 7);
      const weeksPerYear = clampInteger(rawWeeks, 1, 52);

      const roundTripDist = oneWay * 2;
      const fuelPerDay =
        unit === "metric"
          ? (roundTripDist / 100) * efficiency
          : efficiency > 0
            ? roundTripDist / efficiency
            : 0;

      const dailyFuelCost = fuelPerDay * fuelPrice;
      const dailyTotal = dailyFuelCost + dailyExtras;
      const weeklyTotal = dailyTotal * daysPerWeek;
      const annualTotal = weeklyTotal * weeksPerYear;
      const monthlyTotal = annualTotal / 12;

      const weeklyDist = roundTripDist * daysPerWeek;
      const annualFuel = fuelPerDay * daysPerWeek * weeksPerYear;

      const wfhDays = Math.min(2, daysPerWeek);
      const wfhAnnualSavings = dailyTotal * wfhDays * weeksPerYear;
      const wfhMonthlySavings = wfhAnnualSavings / 12;

      renderOutputs({
        symbol,
        unit,
        dailyTotal,
        weeklyTotal,
        weeklyDist,
        monthlyTotal,
        annualTotal,
        annualFuel,
        wfhMonthlySavings,
        wfhAnnualSavings
      });

      if (statusEl) {
        const dayWord = daysPerWeek === 1 ? "day" : "days";
        const weekWord = weeksPerYear === 1 ? "week" : "weeks";
        const clampedNote =
          rawDays < 1 || rawDays > 7 || rawWeeks < 1 || rawWeeks > 52
            ? " (schedule values clamped to valid calendar limits)"
            : "";
        statusEl.textContent = `Showing estimated commute costs for ${daysPerWeek} ${dayWord}/week across ${weeksPerYear} work ${weekWord}/year${clampedNote}.`;
      }
    };

    const handleUnitChange = () => {
      const nextUnit = getUnit();
      const prevUnit = nextUnit === "metric" ? "us" : "metric";

      if (distanceInput && matchesDefault(distanceInput.value, DEFAULTS[prevUnit].distance)) {
        distanceInput.value = DEFAULTS[nextUnit].distance;
      }
      if (efficiencyInput && matchesDefault(efficiencyInput.value, DEFAULTS[prevUnit].efficiency)) {
        efficiencyInput.value = DEFAULTS[nextUnit].efficiency;
      }
      if (fuelPriceInput && matchesDefault(fuelPriceInput.value, DEFAULTS[prevUnit].fuelPrice)) {
        fuelPriceInput.value = DEFAULTS[nextUnit].fuelPrice;
      }

      updateUnitLabels();
      calculate();
    };

    const handleCurrencyChange = () => {
      updateUnitLabels();
      calculate();
    };

    const scheduleResetRecalc = () => {
      if (resetTimerId !== null) {
        window.clearTimeout(resetTimerId);
      }
      resetTimerId = window.setTimeout(() => {
        resetTimerId = null;
        updateUnitLabels();
        calculate();
      }, 0);
    };

    if (unitSelect) {
      unitSelect.addEventListener("change", handleUnitChange);
    }

    if (currencySelect) {
      currencySelect.addEventListener("change", handleCurrencyChange);
    }

    form.addEventListener("input", calculate);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (daysInput) {
        const parsedDays = parseNumber(daysInput.value);
        if (Number.isFinite(parsedDays)) {
          daysInput.value = String(clampInteger(parsedDays, 1, 7));
        }
      }
      if (weeksInput) {
        const parsedWeeks = parseNumber(weeksInput.value);
        if (Number.isFinite(parsedWeeks)) {
          weeksInput.value = String(clampInteger(parsedWeeks, 1, 52));
        }
      }
      calculate();
    });

    form.addEventListener("reset", scheduleResetRecalc);

    if (resetButton) {
      resetButton.addEventListener("click", scheduleResetRecalc);
    }

    updateUnitLabels();
    calculate();
  });
})();
