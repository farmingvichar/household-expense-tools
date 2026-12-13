(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    const form = document.getElementById("recipeCostForm");
    if (!form) return;

    const currencySelect = document.getElementById("currencySymbol");
    const recipeNameInput = document.getElementById("recipeName");
    const servingsInput = document.getElementById("servings");
    const ingredientsContainer = document.getElementById("ingredientsContainer");
    const addIngredientBtn = document.getElementById("addIngredientBtn");
    const statusMessage = document.getElementById("recipeStatus");

    const totalRecipeCostOutput = document.getElementById("totalRecipeCost");
    const costPerServingOutput = document.getElementById("costPerServing");
    const totalIngredientsCountOutput = document.getElementById("totalIngredientsCount");
    const breakdownContainer = document.getElementById("breakdownContainer");
    const printBtn = document.getElementById("printRecipeBtn");
    const downloadBtn = document.getElementById("downloadTxtBtn");
    const calculateButton = form.querySelector('button[type="submit"]');

    if (
      !servingsInput ||
      !ingredientsContainer ||
      !addIngredientBtn ||
      !statusMessage ||
      !totalRecipeCostOutput ||
      !costPerServingOutput ||
      !totalIngredientsCountOutput ||
      !breakdownContainer
    ) {
      return;
    }

    const defaultCalcLabel = calculateButton ? calculateButton.textContent : "Calculate recipe cost";
    const defaultDownloadLabel = downloadBtn ? downloadBtn.textContent : "Download Text File";
    let rowCounter = 0;
    let hasCalculatedResult = false;
    let latestCalculation = null;
    let calcBtnTimer = null;
    let downloadBtnTimer = null;

    function getCurrency() {
      return currencySelect && currencySelect.value ? currencySelect.value : "$";
    }

    function getUnitDetails(unit) {
      const units = {
        g: { category: "mass", factor: 1, label: "g" },
        kg: { category: "mass", factor: 1000, label: "kg" },
        oz: { category: "mass", factor: 28.349523125, label: "oz" },
        lb: { category: "mass", factor: 453.59237, label: "lb" },
        ml: { category: "volume", factor: 1, label: "ml" },
        l: { category: "volume", factor: 1000, label: "L" },
        each: { category: "count", factor: 1, label: "each" }
      };
      return units[unit] || null;
    }

    function formatUnitLabel(unit) {
      const details = getUnitDetails(unit);
      return details ? details.label : unit;
    }

    function escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function formatMoney(amount, symbolOverride) {
      const sym = symbolOverride || getCurrency();
      if (!Number.isFinite(amount)) return sym + "0.00";
      const cleanVal = Math.abs(amount) < 0.005 ? 0 : amount;
      const formatted = Math.abs(cleanVal).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      return (cleanVal < 0 ? "-" : "") + sym + formatted;
    }

    function setExportButtonsVisible(isVisible) {
      const displayVal = isVisible ? "inline-block" : "none";
      if (printBtn) printBtn.style.display = displayVal;
      if (downloadBtn) downloadBtn.style.display = displayVal;
    }

    function flashCalcButton(label) {
      if (!calculateButton) return;
      if (calcBtnTimer) window.clearTimeout(calcBtnTimer);
      calculateButton.textContent = label;
      calcBtnTimer = window.setTimeout(function () {
        calculateButton.textContent = defaultCalcLabel;
        calcBtnTimer = null;
      }, 1000);
    }

    function syncPriceLabels() {
      const cur = getCurrency();
      ingredientsContainer.querySelectorAll(".ing-price-label").forEach(function (label) {
        label.textContent = "Package price (" + cur + ")";
      });
    }

    function createIngredientRow(data) {
      const rowData = data || {};
      rowCounter += 1;
      const uid = "ingRow" + rowCounter;
      const cur = getCurrency();

      const row = document.createElement("div");
      row.className = "ingredient-row";
      row.style.cssText =
        "background: var(--color-surface, #f8fafc); padding: 1rem; border-radius: 10px; border: 1px solid var(--color-border, #e2e8f0);";

      row.innerHTML = `
        <div class="form-field" style="margin-bottom: 0;">
          <label for="${uid}-name">Ingredient name</label>
          <input type="text" id="${uid}-name" class="ing-name" placeholder="e.g. Flour" value="" required autocomplete="off" />
        </div>
        <div class="form-field" style="margin-bottom: 0;">
          <label for="${uid}-price" class="ing-price-label">Package price (${escapeHtml(cur)})</label>
          <input type="number" id="${uid}-price" class="ing-price" placeholder="e.g. 3.49" min="0" step="0.01" inputmode="decimal" value="${rowData.price !== undefined ? escapeHtml(rowData.price) : ""}" required />
        </div>
        <div class="form-field" style="margin-bottom: 0;">
          <label for="${uid}-pkg-qty">Package qty</label>
          <input type="number" id="${uid}-pkg-qty" class="ing-pkg-qty" placeholder="e.g. 1000" min="0.0001" step="any" inputmode="decimal" value="${rowData.pkgQty !== undefined ? escapeHtml(rowData.pkgQty) : ""}" required />
        </div>
        <div class="form-field" style="margin-bottom: 0;">
          <label for="${uid}-pkg-unit">Package unit</label>
          <select id="${uid}-pkg-unit" class="ing-pkg-unit" required>
            <option value="g" ${rowData.pkgUnit === "g" ? "selected" : ""}>g</option>
            <option value="kg" ${rowData.pkgUnit === "kg" ? "selected" : ""}>kg</option>
            <option value="oz" ${rowData.pkgUnit === "oz" ? "selected" : ""}>oz</option>
            <option value="lb" ${rowData.pkgUnit === "lb" ? "selected" : ""}>lb</option>
            <option value="ml" ${rowData.pkgUnit === "ml" ? "selected" : ""}>ml</option>
            <option value="l" ${rowData.pkgUnit === "l" ? "selected" : ""}>L</option>
            <option value="each" ${rowData.pkgUnit === "each" ? "selected" : ""}>each</option>
          </select>
        </div>
        <div class="form-field" style="margin-bottom: 0;">
          <label for="${uid}-rec-qty">Recipe qty</label>
          <input type="number" id="${uid}-rec-qty" class="ing-rec-qty" placeholder="e.g. 250" min="0.0001" step="any" inputmode="decimal" value="${rowData.recQty !== undefined ? escapeHtml(rowData.recQty) : ""}" required />
        </div>
        <div class="form-field" style="margin-bottom: 0;">
          <label for="${uid}-rec-unit">Recipe unit</label>
          <select id="${uid}-rec-unit" class="ing-rec-unit" required>
            <option value="g" ${rowData.recUnit === "g" ? "selected" : ""}>g</option>
            <option value="kg" ${rowData.recUnit === "kg" ? "selected" : ""}>kg</option>
            <option value="oz" ${rowData.recUnit === "oz" ? "selected" : ""}>oz</option>
            <option value="lb" ${rowData.recUnit === "lb" ? "selected" : ""}>lb</option>
            <option value="ml" ${rowData.recUnit === "ml" ? "selected" : ""}>ml</option>
            <option value="l" ${rowData.recUnit === "l" ? "selected" : ""}>L</option>
            <option value="each" ${rowData.recUnit === "each" ? "selected" : ""}>each</option>
          </select>
        </div>
        <div style="display: flex; align-items: flex-end;">
          <button type="button" class="button-secondary remove-ing-btn" aria-label="Remove ingredient" style="min-width: 42px; min-height: 42px; padding: 0.45rem 0.8rem; border-radius: 999px; background: #ffffff; color: #b91c1c; border: 1px solid #fca5a5; font-weight: 700; cursor: pointer;">✕</button>
        </div>
      `;

      const nameInput = row.querySelector(".ing-name");
      if (rowData.name && nameInput) {
        nameInput.value = rowData.name;
      }

      const removeBtn = row.querySelector(".remove-ing-btn");
      if (removeBtn) {
        removeBtn.addEventListener("click", function () {
          if (ingredientsContainer.querySelectorAll(".ingredient-row").length > 1) {
            row.remove();
            calculateRecipe(false);
          } else {
            statusMessage.textContent = "A recipe must have at least one ingredient.";
          }
        });
      }

      row.querySelectorAll("input, select").forEach(function (input) {
        input.addEventListener("input", function () {
          calculateRecipe(false);
        });
        input.addEventListener("change", function () {
          calculateRecipe(false);
        });
      });

      ingredientsContainer.appendChild(row);
      return row;
    }

    function resetResults(message) {
      const zero = getCurrency() + "0.00";
      hasCalculatedResult = false;
      latestCalculation = null;
      totalRecipeCostOutput.textContent = zero;
      costPerServingOutput.textContent = zero;
      totalIngredientsCountOutput.textContent = "0";
      breakdownContainer.innerHTML =
        '<p style="color: var(--color-text-muted); font-style: italic;">No calculations performed yet.</p>';
      statusMessage.textContent =
        message || "Add your ingredients and tap Calculate recipe cost to view individual costs, total cost, and cost per serving.";
      setExportButtonsVisible(false);
    }

    function clearResultsForError(message) {
      const zero = getCurrency() + "0.00";
      hasCalculatedResult = false;
      latestCalculation = null;
      totalRecipeCostOutput.textContent = zero;
      costPerServingOutput.textContent = zero;
      totalIngredientsCountOutput.textContent = "0";
      breakdownContainer.innerHTML =
        '<p style="color: var(--color-text-muted); font-style: italic;">Please check input values.</p>';
      statusMessage.textContent = message;
      setExportButtonsVisible(false);
    }

    function calculateRecipe(isExplicitSubmit) {
      const servingsValue = servingsInput.value.trim();
      const servings = Number(servingsValue);

      if (servingsValue === "" || !Number.isFinite(servings) || servings <= 0) {
        if (isExplicitSubmit || hasCalculatedResult) {
          clearResultsForError("Servings must be a number greater than zero.");
        }
        return false;
      }

      const rows = ingredientsContainer.querySelectorAll(".ingredient-row");
      if (rows.length === 0) {
        resetResults();
        return false;
      }

      const cur = getCurrency();
      let totalRecipeCost = 0;
      const breakdownItems = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const nameInput = row.querySelector(".ing-name");
        const priceInput = row.querySelector(".ing-price");
        const pkgQtyInput = row.querySelector(".ing-pkg-qty");
        const pkgUnitSelect = row.querySelector(".ing-pkg-unit");
        const recQtyInput = row.querySelector(".ing-rec-qty");
        const recUnitSelect = row.querySelector(".ing-rec-unit");

        const rawName = nameInput.value.trim();
        const name = rawName !== "" ? rawName : "Ingredient " + (i + 1);
        const priceVal = priceInput.value.trim();
        const pkgQtyVal = pkgQtyInput.value.trim();
        const recQtyVal = recQtyInput.value.trim();
        const pkgUnit = pkgUnitSelect.value;
        const recUnit = recUnitSelect.value;

        const isRowEmpty = priceVal === "" && pkgQtyVal === "" && recQtyVal === "";
        if (isRowEmpty && !isExplicitSubmit) {
          continue;
        }

        const isPartiallyFilled = priceVal === "" || pkgQtyVal === "" || recQtyVal === "";
        if (isPartiallyFilled && !isExplicitSubmit) {
          resetResults('Finish entering price, package quantity, and recipe quantity for "' + name + '" to update the total.');
          return false;
        }

        const price = Number(priceVal);
        const pkgQty = Number(pkgQtyVal);
        const recQty = Number(recQtyVal);

        if (priceVal === "" || !Number.isFinite(price) || price < 0) {
          clearResultsForError('Ingredient "' + name + '": Package price must be zero or greater.');
          return false;
        }

        if (pkgQtyVal === "" || !Number.isFinite(pkgQty) || pkgQty <= 0) {
          clearResultsForError('Ingredient "' + name + '": Package quantity must be greater than zero.');
          return false;
        }

        if (recQtyVal === "" || !Number.isFinite(recQty) || recQty <= 0) {
          clearResultsForError('Ingredient "' + name + '": Recipe quantity used must be greater than zero.');
          return false;
        }

        const pkgDetails = getUnitDetails(pkgUnit);
        const recDetails = getUnitDetails(recUnit);

        if (!pkgDetails || !recDetails || pkgDetails.category !== recDetails.category) {
          clearResultsForError(
            'Ingredient "' +
              name +
              '": Unit mismatch. Cannot convert between ' +
              formatUnitLabel(pkgUnit) +
              " and " +
              formatUnitLabel(recUnit) +
              "."
          );
          return false;
        }

        const normalizedPkgQty = pkgQty * pkgDetails.factor;
        const normalizedRecQty = recQty * recDetails.factor;
        const ingredientCost = (price / normalizedPkgQty) * normalizedRecQty;
        totalRecipeCost += ingredientCost;

        breakdownItems.push({
          name: name,
          cost: ingredientCost,
          pkgQty: pkgQty,
          pkgUnit: formatUnitLabel(pkgUnit),
          recQty: recQty,
          recUnit: formatUnitLabel(recUnit),
          price: price
        });
      }

      if (breakdownItems.length === 0) {
        if (isExplicitSubmit) {
          clearResultsForError("Please enter at least one ingredient with price and quantities.");
        } else {
          resetResults();
        }
        return false;
      }

      const costPerServing = totalRecipeCost / servings;

      latestCalculation = {
        currency: cur,
        recipeName: recipeNameInput && recipeNameInput.value.trim() ? recipeNameInput.value.trim() : "Homemade Recipe",
        servings: servings,
        totalRecipeCost: totalRecipeCost,
        costPerServing: costPerServing,
        breakdownItems: breakdownItems
      };

      totalRecipeCostOutput.textContent = formatMoney(totalRecipeCost, cur);
      costPerServingOutput.textContent = formatMoney(costPerServing, cur);
      totalIngredientsCountOutput.textContent = String(breakdownItems.length);

      breakdownContainer.innerHTML = "";
      const table = document.createElement("table");
      table.style.cssText = "width: 100%; border-collapse: collapse; text-align: left; font-size: 0.95rem;";

      const thead = document.createElement("thead");
      thead.innerHTML = `
        <tr style="border-bottom: 2px solid var(--color-border, #e2e8f0);">
          <th style="padding: 0.75rem;">Ingredient</th>
          <th style="padding: 0.75rem;">Amount Used</th>
          <th style="padding: 0.75rem; text-align: right;">Cost</th>
        </tr>
      `;
      table.appendChild(thead);

      const tbody = document.createElement("tbody");
      breakdownItems.forEach(function (item) {
        const tr = document.createElement("tr");
        tr.style.borderBottom = "1px solid var(--color-border, #e2e8f0)";

        const tdName = document.createElement("td");
        tdName.style.cssText = "padding: 0.75rem; font-weight: 500;";
        tdName.textContent = item.name;

        const tdAmount = document.createElement("td");
        tdAmount.style.cssText = "padding: 0.75rem; color: var(--color-text-muted);";
        tdAmount.textContent = item.recQty + " " + item.recUnit + " (pkg: " + item.pkgQty + " " + item.pkgUnit + ")";

        const tdCost = document.createElement("td");
        tdCost.style.cssText = "padding: 0.75rem; text-align: right; font-weight: 600;";
        tdCost.textContent = formatMoney(item.cost, cur);

        tr.appendChild(tdName);
        tr.appendChild(tdAmount);
        tr.appendChild(tdCost);
        tbody.appendChild(tr);
      });

      table.appendChild(tbody);
      breakdownContainer.appendChild(table);

      hasCalculatedResult = true;
      statusMessage.textContent = "Recipe cost calculated successfully.";
      setExportButtonsVisible(true);
      return true;
    }

    function hasEnteredData() {
      if (recipeNameInput && recipeNameInput.value.trim() !== "") return true;
      if (servingsInput.value.trim() !== "" && servingsInput.value.trim() !== "4") return true;
      const rows = ingredientsContainer.querySelectorAll(".ingredient-row");
      if (rows.length > 1) return true;
      return Array.prototype.some.call(rows, function (row) {
        const inputs = row.querySelectorAll("input");
        return Array.prototype.some.call(inputs, function (inp) {
          return inp.value.trim() !== "";
        });
      });
    }

    addIngredientBtn.addEventListener("click", function () {
      const newRow = createIngredientRow();
      const firstInput = newRow.querySelector(".ing-name");
      if (firstInput) firstInput.focus();
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (calculateButton) calculateButton.blur();
      if (calculateRecipe(true)) {
        flashCalcButton("Calculated ✓");
      }
    });

    if (currencySelect) {
      currencySelect.addEventListener("change", function () {
        syncPriceLabels();
        if (!calculateRecipe(false)) {
          const zero = getCurrency() + "0.00";
          totalRecipeCostOutput.textContent = zero;
          costPerServingOutput.textContent = zero;
        }
      });
    }

    [servingsInput, recipeNameInput].forEach(function (element) {
      if (!element) return;
      element.addEventListener("input", function () {
        calculateRecipe(false);
      });
      element.addEventListener("change", function () {
        calculateRecipe(false);
      });
    });

    form.addEventListener("reset", function (event) {
      if (hasEnteredData() && !window.confirm("Clear all ingredients and reset the recipe calculator?")) {
        event.preventDefault();
        return;
      }

      window.setTimeout(function () {
        if (currencySelect) currencySelect.value = "$";
        servingsInput.value = "4";
        ingredientsContainer.innerHTML = "";
        createIngredientRow();
        syncPriceLabels();
        resetResults("All ingredients cleared. Enter your recipe details to calculate.");
        if (recipeNameInput) recipeNameInput.focus();
      }, 0);
    });

    // Print / Save 1-Page PDF Report
    if (printBtn) {
      printBtn.addEventListener("click", function () {
        printBtn.blur();
        if (!hasCalculatedResult || !latestCalculation) {
          statusMessage.textContent = "Please calculate the recipe cost before printing.";
          return;
        }

        const cur = latestCalculation.currency;
        const recipeName = latestCalculation.recipeName;
        const servings = latestCalculation.servings;
        const totalCost = formatMoney(latestCalculation.totalRecipeCost, cur);
        const perServing = formatMoney(latestCalculation.costPerServing, cur);

        let printWindowContent = `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <title>${escapeHtml(recipeName)} - Cost Report</title>
            <style>
              body { font-family: Arial, sans-serif; color: #121826; margin: 0; padding: 20px; background: #fff; }
              .header { border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 20px; }
              .brand { font-size: 13px; text-transform: uppercase; letter-spacing: 1px; color: #0f766e; font-weight: bold; margin-bottom: 4px; }
              h1 { font-size: 20px; margin: 0; color: #0f172a; }
              .summary-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
              .summary-table td { border: 1px solid #cbd5e1; background: #f8fafc; padding: 12px; text-align: center; width: 33.33%; }
              .summary-label { font-size: 11px; color: #64748b; margin-bottom: 4px; text-transform: uppercase; }
              .summary-value { font-size: 16px; font-weight: bold; color: #0f766e; }
              table.main-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
              table.main-table th, table.main-table td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; font-size: 12px; }
              table.main-table th { background-color: #f1f5f9; color: #334155; }
              .footer { margin-top: 30px; font-size: 10px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px; }
            </style>
          </head>
          <body>
            <div class="header">
              <div class="brand">Household Expense Tools</div>
              <h1>Recipe Cost Report: ${escapeHtml(recipeName)}</h1>
            </div>
            <table class="summary-table">
              <tr>
                <td>
                  <div class="summary-label">Total Servings</div>
                  <div class="summary-value">${escapeHtml(servings)}</div>
                </td>
                <td>
                  <div class="summary-label">Total Recipe Cost</div>
                  <div class="summary-value">${escapeHtml(totalCost)}</div>
                </td>
                <td>
                  <div class="summary-label">Cost Per Serving</div>
                  <div class="summary-value">${escapeHtml(perServing)}</div>
                </td>
              </tr>
            </table>
            <h3 style="font-size: 14px; color: #0f172a; margin-top: 20px; margin-bottom: 8px;">Ingredient Breakdown</h3>
            <table class="main-table">
              <thead>
                <tr>
                  <th style="width: 5%;">#</th>
                  <th style="width: 30%;">Ingredient Name</th>
                  <th style="width: 17%;">Amount Used</th>
                  <th style="width: 18%;">Package Quantity</th>
                  <th style="width: 15%;">Package Price</th>
                  <th style="width: 15%;">Ingredient Cost</th>
                </tr>
              </thead>
              <tbody>
        `;

        latestCalculation.breakdownItems.forEach(function (item, index) {
          printWindowContent += `
            <tr>
              <td>${index + 1}</td>
              <td><strong>${escapeHtml(item.name)}</strong></td>
              <td>${escapeHtml(item.recQty)} ${escapeHtml(item.recUnit)}</td>
              <td>${escapeHtml(item.pkgQty)} ${escapeHtml(item.pkgUnit)}</td>
              <td>${escapeHtml(formatMoney(Number(item.price), cur))}</td>
              <td><strong>${escapeHtml(formatMoney(Number(item.cost), cur))}</strong></td>
            </tr>
          `;
        });

        printWindowContent += `
              <tr>
                <td colspan="5" style="text-align: right; font-weight: bold; background: #f1f5f9;">Total Recipe Cost:</td>
                <td style="font-weight: bold; background: #f1f5f9;">${escapeHtml(totalCost)}</td>
              </tr>
            </tbody>
          </table>
            <div class="footer">
              Generated via Household Expense Tools &bull; Free browser-based utility calculators.<br>
              https://householdexpensetools.com/
            </div>
          </body>
          </html>
        `;

        let iframe = document.getElementById("printIframe");
        if (!iframe) {
          iframe = document.createElement("iframe");
          iframe.id = "printIframe";
          iframe.style.position = "fixed";
          iframe.style.right = "0";
          iframe.style.bottom = "0";
          iframe.style.width = "0";
          iframe.style.height = "0";
          iframe.style.border = "0";
          document.body.appendChild(iframe);
        }

        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(printWindowContent);
        doc.close();
        iframe.contentWindow.focus();
        window.setTimeout(function () {
          iframe.contentWindow.print();
        }, 400);
      });
    }

    // Download Plain-Text (.txt) Recipe Cost Report
    if (downloadBtn) {
      downloadBtn.addEventListener("click", function () {
        downloadBtn.blur();
        if (!hasCalculatedResult || !latestCalculation) {
          statusMessage.textContent = "Please calculate the recipe cost before downloading.";
          return;
        }

        const cur = latestCalculation.currency;
        const lines = [
          "HOUSEHOLD EXPENSE TOOLS - RECIPE COST REPORT",
          "============================================",
          "Recipe: " + latestCalculation.recipeName,
          "Total Servings: " + latestCalculation.servings,
          "Total Recipe Cost: " + formatMoney(latestCalculation.totalRecipeCost, cur),
          "Cost Per Serving: " + formatMoney(latestCalculation.costPerServing, cur),
          "",
          "Ingredient Breakdown:",
          "--------------------------------------------"
        ];

        latestCalculation.breakdownItems.forEach(function (item, index) {
          lines.push(
            (index + 1) +
              ". " +
              item.name +
              " — " +
              item.recQty +
              " " +
              item.recUnit +
              " (pkg: " +
              item.pkgQty +
              " " +
              item.pkgUnit +
              " @ " +
              formatMoney(Number(item.price), cur) +
              ") => " +
              formatMoney(Number(item.cost), cur)
          );
        });

        lines.push("--------------------------------------------");
        lines.push("Total Recipe Cost: " + formatMoney(latestCalculation.totalRecipeCost, cur));
        lines.push("");
        lines.push("Generated privately at https://householdexpensetools.com/tools/recipe-cost-calculator/");

        const slug =
          latestCalculation.recipeName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "") || "recipe";
        const filename = slug + "-cost-report.txt";

        try {
          const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.setTimeout(function () {
            URL.revokeObjectURL(url);
          }, 1000);

          if (downloadBtnTimer) window.clearTimeout(downloadBtnTimer);
          downloadBtn.textContent = "Downloaded ✓";
          statusMessage.textContent = "Recipe cost summary downloaded as " + filename + ".";
          downloadBtnTimer = window.setTimeout(function () {
            downloadBtn.textContent = defaultDownloadLabel;
            downloadBtnTimer = null;
          }, 2000);
        } catch (err) {
          statusMessage.textContent = "Unable to download the text file in this browser.";
        }
      });
    }

    createIngredientRow();
    resetResults();
  });
})();
