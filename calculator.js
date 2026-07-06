// --- Calculator ---

function initCalculator() {
  const calcDisplay = document.getElementById("calc-display");
  const calcExpression = document.getElementById("calc-expression");
  const calcButtons = document.getElementById("calc-buttons");
  if (!calcDisplay || !calcButtons) return;

  let currentCalc = "";

  function updateDisplay() {
    calcDisplay.value = currentCalc || "";
  }

  function backspace() {
    currentCalc = currentCalc.slice(0, -1);
    updateDisplay();
  }

  calcButtons.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;

    const val = btn.dataset.val;

    if (val === "C") {
      currentCalc = "";
      if (calcExpression) calcExpression.textContent = "";
      updateDisplay();
    } else if (val === "DEL") {
      backspace();
    } else if (val === "=") {
      try {
        const sanitized = currentCalc.replace(/[^0-9+\-*/.]+/g, "");
        if (sanitized) {
          if (calcExpression) calcExpression.textContent = sanitized;
          const res = new Function("return " + sanitized)();
          currentCalc = String(res);
          updateDisplay();
        }
      } catch {
        calcDisplay.value = "Error";
        currentCalc = "";
      }
    } else {
      currentCalc += val;
      updateDisplay();
    }
  });
}

// --- made by Shivam Rsjput ---
