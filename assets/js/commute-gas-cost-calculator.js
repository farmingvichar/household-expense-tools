(() => {
  "use strict";

  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

  const parseNum = (value) => {
    const num = parseFloat(value);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  };

  const formatMoney = (amount, symbol) => {
    const safe = round2(amount);
    const formatted = safe.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${symbol}${formatted}`;
  };

  document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("commute-form");
    if (!form) return;

    const currencyEl = document.getElementById("commute-currency");
    const unitEl = document.getElementById("commute-unit");
    const distanceEl = document.getElementById("one-way-distance");
    const daysEl = document.getElementById("days-per-week");
    const weeksEl = document.getElementById("weeks-per-year");
    const efficiencyEl = document.getElementById("fuel-efficiency");
    const priceEl = document.getElementById("fuel-price");
    const extrasEl = document.getElementById("daily-extras");
    const resetBtn = document.getElementById("commute-reset");

    const labelDistance = document.getElementById("label-distance");
    const labelEfficiency = document.getElementById("label-efficiency");
    const hintEfficiency = document.getElementById("hint-efficiency");
    const labelFuelPrice = document.getElementById("label-fuel-price");

    const resDaily = document.getElementById("res-daily");
    const resWeekly = document.getElementById("res-weekly");
    const resWeeklyDist = document.getElementById("res-weekly-dist");
    const resMonthly = document.getElementById("res-monthly");
    const resAnnual = document.getElementById("res-annual");
    const resAnnualFuel = document.getElementById("res-annual-fuel");
    const resWfhMonth = document.getElementById("res-wfh-month");
    const resWfhYear = document.getElementById("res-wfh-year");
    const statusEl = document.getElementById("commute-status");

    function updateUnitLabels() {
      const symbol = currencyEl ? currencyEl.value : "$";
      const isMetric = unitEl && unitEl.value === "metric";

      if (labelDistance) {
        labelDistance.textContent = isMetric
          ? "One-way commute distance (km)"
          : "One-way commute distance (miles)";
      }
      if (labelEfficiency) {
        labelEfficiency.textContent = isMetric
          ? "Vehicle fuel consumption (L/100km)"
          : "Vehicle fuel efficiency (MPG)";
      }
      if (hintEfficiency) {
        hintEfficiency.textContent = isMetric
          ? "Average liters used per 100 kilometers."
          : "Combined city/highway miles per gallon.";
      }
      if (labelFuelPrice) {
        labelFuelPrice.textContent = isMetric
          ? `Fuel price per liter (${symbol})`
          : `Gas price per gallon (${symbol})`;
      }
    }

    function calculate() {
      const symbol = currencyEl ? currencyEl.value : "$";
      const isMetric = unitEl && unitEl.value === "metric";

      const oneWay = parseNum(distanceEl ? distanceEl.value : 0);
      const daysPerWeek = Math.min(7, Math.max(0, parseNum(daysEl ? daysEl.value : 0)));
      const weeksPerYear = Math.min(52, Math.max(0, parseNum(weeksEl ? weeksEl.value : 0)));
      const efficiency = parseNum(efficiencyEl ? efficiencyEl.value : 0);
      const fuelPrice = parseNum(priceEl ? priceEl.value : 0);
      const dailyExtras = parseNum(extrasEl ? extrasEl.value : 0);

      const roundTripDist = oneWay * 2;
      let fuelPerDay = 0;

      if (isMetric) {
        fuelPerDay = (roundTripDist / 100) * efficiency;
      } else if (efficiency > 0) {
        fuelPerDay = roundTripDist / efficiency;
      }

      const dailyFuelCost = fuelPerDay * fuelPrice;
      const dailyTotal = dailyFuelCost + dailyExtras;
      const weeklyTotal = dailyTotal * daysPerWeek;
      const annualTotal = weeklyTotal * weeksPerYear;
      const monthlyTotal = weeksPerYear > 0 ? annualTotal / 12 : weeklyTotal * 4.3333;

      const weeklyDist = round2(roundTripDist * daysPerWeek);
      const annualFuel = round2(fuelPerDay * daysPerWeek * weeksPerYear);

      const wfhDays = Math.min(2, daysPerWeek);
      const wfhAnnualSavings = dailyTotal * wfhDays * weeksPerYear;
      const wfhMonthlySavings = weeksPerYear > 0 ? wfhAnnualSavings / 12 : dailyTotal * wfhDays * 4.3333;

      if (resDaily) resDaily.textContent = formatMoney(dailyTotal, symbol);
      if (resWeekly) resWeekly.textContent = formatMoney(weeklyTotal, symbol);
      if (resWeeklyDist) {
        resWeeklyDist.textContent = `${weeklyDist.toLocaleString("en-US")} ${isMetric ? "km" : "miles"} / week`;
      }
      if (resMonthly) resMonthly.textContent = formatMoney(monthlyTotal, symbol);
      if (resAnnual) resAnnual.textContent = formatMoney(annualTotal, symbol);
      if (resAnnualFuel) {
        resAnnualFuel.textContent = `${annualFuel.toLocaleString("en-US")} ${isMetric ? "liters" : "gallons"} / year`;
      }
      if (resWfhMonth) resWfhMonth.textContent = `${formatMoney(wfhMonthlySavings, symbol)}/month`;
      if (resWfhYear) resWfhYear.textContent = `${formatMoney(wfhAnnualSavings, symbol)}/year`;

      if (statusEl) {
        if (oneWay <= 0 || (!isMetric && efficiency <= 0)) {
          statusEl.textContent = "Enter your commute distance and vehicle fuel efficiency to calculate.";
        } else {
          statusEl.textContent = `Showing estimated ${isMetric ? "metric" : "US"} commute costs for ${daysPerWeek} office day(s) per week.`;
        }
      }
    }

    unitEl?.addEventListener("change", () => {
      if (unitEl.value === "metric") {
        if (distanceEl && distanceEl.value === "18") distanceEl.value = "25";
        if (efficiencyEl && efficiencyEl.value === "28") efficiencyEl.value = "8.5";
        if (priceEl && priceEl.value === "3.45") priceEl.value = "1.55";
      } else {
        if (distanceEl && distanceEl.value === "25") distanceEl.value = "18";
        if (efficiencyEl && efficiencyEl.value === "8.5") efficiencyEl.value = "28";
        if (priceEl && priceEl.value === "1.55") priceEl.value = "3.45";
      }
      updateUnitLabels();
      calculate();
    });

    currencyEl?.addEventListener("change", () => {
      updateUnitLabels();
      calculate();
    });

    form.addEventListener("input", calculate);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      calculate();
    });

    const handleReset = () => {
      window.setTimeout(() => {
        updateUnitLabels();
        calculate();
      }, 0);
    };

    form.addEventListener("reset", handleReset);
    resetBtn?.addEventListener("click", handleReset);

    updateUnitLabels();
    calculate();
  });
})();
