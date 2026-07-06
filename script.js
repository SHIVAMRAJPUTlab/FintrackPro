// --- FinTrakaro ---

function getDB() {
  return JSON.parse(localStorage.getItem("fintrack_db")) || { users: {} };
}

function saveDB(db) {
  localStorage.setItem("fintrack_db", JSON.stringify(db));
}

// --- App state ---
let currentUserEmail = localStorage.getItem("fintrack_session");
let currentUser = null;
let authMode = "login"; 
let currentFilter = "all";
let currentMonthFilter = "all";
let txType = "income";
let chartInstance = null;
let categoryChartInstance = null;
let editingTxId = null;

// --- Init ---
function init() {
  if (currentUserEmail) {
    const db = getDB();
    if (db.users[currentUserEmail]) {
      currentUser = db.users[currentUserEmail];
      showApp();
    } else {
      logout();
    }
  } else {
    showAuth();
  }

  setupAuthListeners();
  setupAppListeners();
}

// --- Auth ---
function showAuth() {
  document.getElementById("view-app").classList.remove("active");
  document.getElementById("view-auth").classList.add("active");


  document.body.classList.add("dark");
}

function showApp() {
  document.getElementById("view-auth").classList.remove("active");
  document.getElementById("view-app").classList.add("active");

  applyUserSettings();
  refreshDashboard();

  // Set default date
  document.getElementById("form-date").value = new Date()
    .toISOString()
    .split("T")[0];
}

function login(email, password) {
  const db = getDB();
  const user = db.users[email];

  if (!user) return "User not found.";
  if (user.password !== password) return "Incorrect password.";

  currentUserEmail = email;
  localStorage.setItem("fintrack_session", email);
  currentUser = user;
  return null;
}

function signup(name, email, password) {
  const db = getDB();
  if (db.users[email]) return "Email already registered.";

  db.users[email] = {
    name: name || email.split("@")[0],
    password: password,
    currency: "USD",
    darkMode: true,
    transactions: [],
  };
  saveDB(db);

  currentUserEmail = email;
  localStorage.setItem("fintrack_session", email);
  currentUser = db.users[email];
  return null;
}

function logout() {
  currentUserEmail = null;
  currentUser = null;
  localStorage.removeItem("fintrack_session");
  showAuth();
}

function setupAuthListeners() {
  const authSwitch = document.getElementById("auth-switch");
  const authSubmitBtn = document.getElementById("auth-submit");
  const nameGroup = document.getElementById("name-group");
  const errorMsg = document.getElementById("auth-error");

  authSwitch.addEventListener("click", () => {
    authMode = authMode === "login" ? "signup" : "login";
    errorMsg.style.display = "none";

    if (authMode === "signup") {
      nameGroup.style.display = "block";
      authSubmitBtn.innerText = "Sign Up";
      document.getElementById("auth-prompt").innerHTML =
        'Already have an account? <a id="auth-switch">Log In</a>';
    } else {
      nameGroup.style.display = "none";
      authSubmitBtn.innerText = "Log In";
      document.getElementById("auth-prompt").innerHTML =
        'Don\'t have an account? <a id="auth-switch">Sign Up</a>';
    }
    setupAuthListeners(); 
  });

  document.getElementById("auth-form").addEventListener("submit", (e) => {
    e.preventDefault();
    errorMsg.style.display = "none";

    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;
    let name = "";
    if (document.getElementById("auth-name")) {
      name = document.getElementById("auth-name").value.trim();
    }

    let error = null;
    if (authMode === "login") {
      error = login(email, password);
    } else {
      if (!name) error = "Name is required.";
      else error = signup(name, email, password);
    }

    if (error) {
      errorMsg.innerText = error;
      errorMsg.style.display = "block";
    } else {
      document.getElementById("auth-form").reset();
      showApp();
    }
  });
}

// --- App core ---
function saveCurrentUser() {
  const db = getDB();
  db.users[currentUserEmail] = currentUser;
  saveDB(db);
}

function applyUserSettings() {
  if (currentUser.darkMode) {
    document.body.classList.add("dark");
  } else {
    document.body.classList.remove("dark");
  }

  document.getElementById("nav-user-name").innerText = currentUser.name;
  document.getElementById("setting-name").value = currentUser.name;
  document.getElementById("setting-budget").value = currentUser.budget || "";
  document.getElementById("setting-currency").value = currentUser.currency;
}

function formatMoney(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currentUser.currency || "USD",
  }).format(amount);
}

function refreshDashboard() {
  updateMonthFilterOptions();
  updateStats();
  renderTable();
  renderChart();
}

function getFilteredTransactions() {
  let txs = currentUser.transactions || [];
  if (currentMonthFilter !== "all") {
    txs = txs.filter((t) => t.date.startsWith(currentMonthFilter));
  }
  return txs;
}

function updateMonthFilterOptions() {
  const select = document.getElementById("month-filter");
  if (!select) return;

  const txs = currentUser.transactions || [];
  const months = new Set();

  txs.forEach((t) => {
    if (t.date) {
      const month = t.date.substring(0, 7);
      months.add(month);
    }
  });

  const sortedMonths = Array.from(months).sort().reverse();

  select.innerHTML = '<option value="all">All Time</option>';

  sortedMonths.forEach((m) => {
    const [year, month] = m.split("-");
    const dateObj = new Date(year, parseInt(month) - 1);
    const monthName = dateObj.toLocaleString("default", {
      month: "long",
      year: "numeric",
    });

    const option = document.createElement("option");
    option.value = m;
    option.textContent = monthName;
    select.appendChild(option);
  });

  if (months.has(currentMonthFilter)) {
    select.value = currentMonthFilter;
  } else if (currentMonthFilter !== "all") {
    select.value = "all";
    currentMonthFilter = "all";
  }
}

function updateStats() {
  let income = 0;
  let expense = 0;

  getFilteredTransactions().forEach((t) => {
    if (t.type === "income") {
      income += t.amount;
    } else {
      expense += t.amount;
    }
  });

  const balance = income - expense;

  const balEl = document.getElementById("stat-balance");
  balEl.innerText = formatMoney(balance);
  balEl.className = "stat-value " + (balance < 0 ? "text-expense" : "");

  document.getElementById("stat-income").innerText = formatMoney(income);
  document.getElementById("stat-expense").innerText = formatMoney(expense);

  const budgetValEl = document.getElementById("stat-budget-val");
  if (budgetValEl) {
    if (currentUser.budget && currentUser.budget > 0) {
      budgetValEl.innerText = `${formatMoney(expense)} / ${formatMoney(currentUser.budget)}`;
    } else {
      budgetValEl.innerText = `${formatMoney(expense)} / Not Set`;
    }
  }

  const countEl = document.getElementById("stat-count");
  if (countEl) countEl.innerText = getFilteredTransactions().length;
}

let currentSearch = "";
let currentSortCol = "date";
let currentSortDesc = true;

window.toggleSort = function (col) {
  if (currentSortCol === col) {
    currentSortDesc = !currentSortDesc;
  } else {
    currentSortCol = col;
    currentSortDesc = col === "date" || col === "amount"; 
  }
  renderTable();
};

function updateCategorySuggestions() {
  const datalist = document.getElementById("cat-suggestions");
  if (!datalist) return;

  const cats = new Set([
    "Food & Dining",
    "Salary",
    "Shopping",
    "Transportation",
    "Bills & Utilities",
    "Entertainment",
  ]);
  (currentUser.transactions || []).forEach((t) => {
    if (t.category) cats.add(t.category);
  });

  datalist.innerHTML = "";
  Array.from(cats)
    .sort()
    .forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      datalist.appendChild(opt);
    });
}

function updateSortIcons() {
  const cols = ["date", "description", "category", "amount"];
  cols.forEach((c) => {
    const iconEl = document.getElementById(`sort-icon-${c}`);
    if (iconEl) {
      if (currentSortCol === c) {
        iconEl.innerText = currentSortDesc ? "↓" : "↑";
      } else {
        iconEl.innerText = "";
      }
    }
  });
}

function renderTable() {
  updateCategorySuggestions();
  updateSortIcons();

  const list = document.getElementById("tx-tbody");
  if (!list) return;
  list.innerHTML = "";

  let filtered = getFilteredTransactions();
  if (currentFilter !== "all") {
    filtered = filtered.filter((t) => t.type === currentFilter);
  }

  if (currentSearch) {
    const s = currentSearch.toLowerCase();
    filtered = filtered.filter(
      (t) =>
        (t.description && t.description.toLowerCase().includes(s)) ||
        (t.category && t.category.toLowerCase().includes(s)),
    );
  }

  filtered.sort((a, b) => {
    let valA, valB;
    if (currentSortCol === "date") {
      valA = new Date(a.date).getTime();
      valB = new Date(b.date).getTime();
    } else if (currentSortCol === "amount") {
      valA = a.type === "expense" ? -a.amount : a.amount;
      valB = b.type === "expense" ? -b.amount : b.amount;
    } else {
      valA = (a[currentSortCol] || "").toLowerCase();
      valB = (b[currentSortCol] || "").toLowerCase();
    }

    if (valA < valB) return currentSortDesc ? 1 : -1;
    if (valA > valB) return currentSortDesc ? -1 : 1;
    return 0;
  });

  if (filtered.length === 0) {
    list.innerHTML =
      '<tr><td class="empty-state" colspan="5">No activity found.</td></tr>';
    return;
  }

  filtered.forEach((t) => {
    const tr = document.createElement("tr");
    tr.className = "tx-row";

    const isIncome = t.type === "income";
    const sign = isIncome ? "+" : "-";
    const amountClass = isIncome ? "text-income" : "text-expense";

    tr.innerHTML = `
      <td class="tx-td tx-td-date">${t.date}</td>
      <td class="tx-td tx-td-desc">${t.description}</td>
      <td class="tx-td tx-td-cat">${t.category || "-"}</td>
      <td class="tx-td tx-td-amount ${amountClass}">${sign}${formatMoney(t.amount)}</td>
      <td class="tx-td tx-td-actions"><div class="tx-td-actions-inner">
        <button class="btn-icon btn-icon-edit" onclick="editTx(${t.id})" title="Edit">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="btn-icon btn-icon-delete" onclick="deleteTx(${t.id})" title="Delete">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
        </button>
      </div></td>
    `;
    list.appendChild(tr);
  });
}

window.editTx = function (id) {
  const tx = currentUser.transactions.find((t) => t.id === id);
  if (!tx) return;

  editingTxId = id;
  document.getElementById("form-amount").value = tx.amount;
  document.getElementById("form-desc").value = tx.description;
  document.getElementById("form-cat").value = tx.category || "";
  document.getElementById("form-date").value = tx.date;

  const modal = document.getElementById("modal-add");
  modal.classList.add("active");
  document.querySelector(`.type-btn[data-type="${tx.type}"]`).click();
};

window.deleteTx = function (id) {
  if (!confirm("Are you sure you want to delete this transaction?")) return;

  if (!currentUser || !Array.isArray(currentUser.transactions)) {
    alert("No transactions found to delete.");
    return;
  }

  const targetId = Number(id);
  if (!Number.isFinite(targetId)) {
    alert("Invalid transaction id.");
    return;
  }

  const beforeCount = currentUser.transactions.length;

  currentUser.transactions = currentUser.transactions.filter((t) => {
    const txId = Number(t.id);
    return txId !== targetId;
  });

  const afterCount = currentUser.transactions.length;
  if (afterCount === beforeCount) {
    alert("Transaction not found (it may have already been deleted)." );
    return;
  }

  saveCurrentUser();
  closeModalIfOpen();
  refreshDashboard();
};

function renderChart() {

  const ctx = document.getElementById("mainChart").getContext("2d");
  if (chartInstance) chartInstance.destroy();

  const txs = getFilteredTransactions();

  const grouped = {};
  txs.forEach((t) => {
    if (!grouped[t.date]) grouped[t.date] = { income: 0, expense: 0 };
    grouped[t.date][t.type] += t.amount;
  });

  const dates = Object.keys(grouped).sort();
 
  const recentDates = dates.slice(-14);

  const incomes = recentDates.map((d) => grouped[d].income);
  const expenses = recentDates.map((d) => grouped[d].expense);

  const isDark = currentUser.darkMode;
  const textColor = isDark ? "#888" : "#666";
  const gridColor = isDark ? "#333" : "#eaeaea";

  const incomeColor = "#22c55e";
  const expenseColor = "#ef4444";

  chartInstance = new Chart(ctx, {
    type: "bar",
    data: {
      labels: recentDates,
      datasets: [
        {
          label: "Income",
          data: incomes,
          backgroundColor: incomeColor,
          borderRadius: 4,
          maxBarThickness: 30,
        },
        {
          label: "Expense",
          data: expenses,
          backgroundColor: expenseColor,
          borderRadius: 4,
          maxBarThickness: 30,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? "#0a0a0a" : "#fff",
          titleColor: isDark ? "#fff" : "#000",
          bodyColor: isDark ? "#888" : "#666",
          borderColor: isDark ? "#333" : "#eaeaea",
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: function (ctx) {
              return ctx.dataset.label + ": " + formatMoney(ctx.raw);
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: textColor, font: { family: "Inter" } },
        },
        y: {
          grid: { color: gridColor },
          ticks: { color: textColor, font: { family: "Inter" } },
          border: { display: false },
        },
      },
    },
  });

  // Category chart
  const catCtxEl = document.getElementById("categoryChart");
  if (catCtxEl) {
    const catCtx = catCtxEl.getContext("2d");
    if (categoryChartInstance) categoryChartInstance.destroy();

    const catData = {};
    txs.forEach((t) => {
      if (t.type === "expense" && t.category) {
        catData[t.category] = (catData[t.category] || 0) + t.amount;
      }
    });

    const cats = Object.keys(catData);
    const catAmounts = cats.map((c) => catData[c]);

    const colors = [
      "#ff6384",
      "#36a2eb",
      "#ffce56",
      "#4bc0c0",
      "#9966ff",
      "#ff9f40",
      "#c9cbcf",
      "#e6194b",
      "#3cb44b",
      "#ffe119",
      "#4363d8",
      "#f58231",
      "#911eb4",
      "#46f0f0",
    ];

    if (cats.length > 0) {
      categoryChartInstance = new Chart(catCtx, {
        type: "doughnut",
        data: {
          labels: cats,
          datasets: [
            {
              data: catAmounts,
              backgroundColor: colors.slice(0, cats.length),
              borderWidth: isDark ? 2 : 1,
              borderColor: isDark ? "#0a0a0a" : "#fff",
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "right",
              labels: {
                color: textColor,
                font: { family: "Inter", size: 12 },
              },
            },
            tooltip: {
              backgroundColor: isDark ? "#0a0a0a" : "#fff",
              titleColor: isDark ? "#fff" : "#000",
              bodyColor: isDark ? "#888" : "#666",
              borderColor: isDark ? "#333" : "#eaeaea",
              borderWidth: 1,
              callbacks: {
                label: function (ctx) {
                  return " " + ctx.label + ": " + formatMoney(ctx.raw);
                },
              },
            },
          },
          cutout: "70%",
        },
      });
    } else {
    }
  }
}

function closeModalIfOpen() {
  const modal = document.getElementById("modal-add");
  if (modal && modal.classList && modal.classList.contains("active")) {
    modal.classList.remove("active");
  }
}


function setupAppListeners() {

  // Navigation Routing
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      document
        .querySelectorAll(".nav-link")
        .forEach((l) => l.classList.remove("active"));
      e.target.classList.add("active");

      document
        .querySelectorAll(".app-section")
        .forEach((s) => (s.style.display = "none"));
      document.getElementById(
        "section-" + e.target.dataset.target,
      ).style.display = "block";
    });
  });

  // Tabs / Filtering
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", (e) => {
      document
        .querySelectorAll(".tab")
        .forEach((t) => t.classList.remove("active"));
      e.target.classList.add("active");
      currentFilter = e.target.dataset.filter;
      renderTable();
    });
  });

  // Month Filtering
  const monthFilterSelect = document.getElementById("month-filter");
  if (monthFilterSelect) {
    monthFilterSelect.addEventListener("change", (e) => {
      currentMonthFilter = e.target.value;
      updateStats();
      renderTable();
      renderChart();
    });
  }

  // Sample Data
  document.getElementById("btn-sample").addEventListener("click", () => {
    if (currentUser.transactions.length > 0 && !confirm("This will add sample transactions to your existing data. Continue?")) return;
    const samples = [
      { type: "income", amount: 5000, description: "Salary", category: "Salary", date: "2026-06-01" },
      { type: "income", amount: 200, description: "Freelance project", category: "Freelance", date: "2026-06-10" },
      { type: "expense", amount: 1200, description: "Rent", category: "Housing", date: "2026-06-03" },
      { type: "expense", amount: 350, description: "Groceries", category: "Food", date: "2026-06-05" },
      { type: "expense", amount: 45, description: "Netflix & Spotify", category: "Entertainment", date: "2026-06-07" },
      { type: "expense", amount: 60, description: "Electricity bill", category: "Utilities", date: "2026-06-08" },
      { type: "expense", amount: 80, description: "Internet", category: "Utilities", date: "2026-06-08" },
      { type: "expense", amount: 25, description: "Uber ride", category: "Transport", date: "2026-06-12" },
      { type: "expense", amount: 150, description: "Dinner out", category: "Food", date: "2026-06-14" },
      { type: "income", amount: 100, description: "Dividend payment", category: "Investment", date: "2026-06-15" },
      { type: "expense", amount: 200, description: "New headphones", category: "Shopping", date: "2026-06-18" },
      { type: "income", amount: 5000, description: "Salary", category: "Salary", date: "2026-07-01" },
      { type: "expense", amount: 1200, description: "Rent", category: "Housing", date: "2026-07-03" },
      { type: "expense", amount: 420, description: "Groceries", category: "Food", date: "2026-07-06" },
      { type: "expense", amount: 90, description: "Gym membership", category: "Health", date: "2026-07-10" },
      { type: "income", amount: 300, description: "Weekend gig", category: "Freelance", date: "2026-07-12" },
      { type: "expense", amount: 55, description: "Phone bill", category: "Utilities", date: "2026-07-15" },
      { type: "expense", amount: 180, description: "Gas refill", category: "Transport", date: "2026-07-18" },
      { type: "expense", amount: 75, description: "Doctor visit", category: "Health", date: "2026-07-20" },
      { type: "income", amount: 5000, description: "Salary", category: "Salary", date: "2026-08-01" },
    ];
    for (const tx of samples) {
      currentUser.transactions.push({ id: Date.now() + Math.random(), ...tx });
    }
    saveCurrentUser();
    refreshDashboard();
  });

  // Search filter
  const searchInput = document.getElementById("search-tx");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      currentSearch = e.target.value;
      renderTable();
    });
  }

  // Modal Triggers
  const modal = document.getElementById("modal-add");

  function closeModal() {
    modal.classList.remove("active");
  }

  document.getElementById("btn-add-tx").addEventListener("click", () => {
    editingTxId = null;
    document.getElementById("form-amount").value = "";
    document.getElementById("form-desc").value = "";
    document.getElementById("form-cat").value = "";
    document.getElementById("form-date").value = new Date()
      .toISOString()
      .split("T")[0];
    modal.classList.add("active");
    document.querySelector('.type-btn[data-type="income"]').click();
  });
  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal-cancel").addEventListener("click", closeModal);

  // Modal Type Toggle
  document.querySelectorAll(".type-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      document
        .querySelectorAll(".type-btn")
        .forEach((b) => b.classList.remove("active"));
      e.target.classList.add("active");
      txType = e.target.dataset.type;
    });
  });

  // Save Transaction
  document.getElementById("modal-save").addEventListener("click", () => {
    const amount = parseFloat(
      document.getElementById("form-amount").value
    );
    const desc = document.getElementById("form-desc").value.trim();
    let cat = document.getElementById("form-cat").value.trim();
    if (!cat) cat = "Other";
    const date = document.getElementById("form-date").value;

    if (!amount || amount <= 0 || !desc || !date) {
      alert("Please provide a valid amount, description, and date.");
      return;
    }

    if (!currentUser.transactions) currentUser.transactions = [];

    if (editingTxId) {
      const txIndex = currentUser.transactions.findIndex(
        (t) => t.id === editingTxId,
      );
      if (txIndex !== -1) {
        currentUser.transactions[txIndex] = {
          ...currentUser.transactions[txIndex],
          type: txType,
          amount,
          description: desc,
          category: cat,
          date,
        };
      }
      editingTxId = null;
    } else {
      currentUser.transactions.push({
        id: Date.now(),
        type: txType,
        amount,
        description: desc,
        category: cat,
        date,
      });
    }

    saveCurrentUser();
    closeModal();

    // Reset
    document.getElementById("form-amount").value = "";
    document.getElementById("form-desc").value = "";

    refreshDashboard();
  });

  // Settings Changes
  document.getElementById("btn-save-profile").addEventListener("click", () => {
    const newName =
      document.getElementById("setting-name").value.trim() ||
      currentUserEmail.split("@")[0];
    const newBudget =
      parseFloat(document.getElementById("setting-budget").value) || 0;
    const newCurrency = document.getElementById("setting-currency").value;

    currentUser.name = newName;
    currentUser.budget = newBudget;

    const currencyChanged = currentUser.currency !== newCurrency;
    currentUser.currency = newCurrency;

    saveCurrentUser();
    applyUserSettings();

    if (currencyChanged) {
      renderChart();
    }
    refreshDashboard();

    const btn = document.getElementById("btn-save-profile");
    btn.innerText = "Saved!";
    btn.style.background = "var(--success)";
    btn.style.borderColor = "var(--success)";
    setTimeout(() => {
      btn.innerText = "Save Changes";
      btn.style.background = "";
      btn.style.borderColor = "";
    }, 2000);
  });

  // Export CSV
  document.getElementById("btn-export-csv").addEventListener("click", () => {
    if (
      !currentUser ||
      !currentUser.transactions ||
      currentUser.transactions.length === 0
    ) {
      alert("No transactions to export.");
      return;
    }

    const headers = ["Date", "Type", "Category", "Amount", "Description"];
    const csvRows = [headers.join(",")];

    currentUser.transactions.forEach((t) => {
      let desc = t.description || "";
      if (desc.includes(",") || desc.includes('"')) {
        desc = '"' + desc.replace(/"/g, '""') + '"';
      }

      const row = [t.date, t.type, t.category, t.amount, desc];
      csvRows.push(row.join(","));
    });

    const csvString = csvRows.join("\n");
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "transactions.csv");
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  // Danger Zone
  document.getElementById("btn-reset").addEventListener("click", () => {
    if (
      confirm(
        "Are you sure you want to permanently delete all your records? This action cannot be reversed.",
      )
    ) {
      currentUser.transactions = [];
      saveCurrentUser();
      refreshDashboard();
      document.querySelector('.nav-link[data-target="dashboard"]').click();
    }
  });

  document.getElementById("btn-logout").addEventListener("click", () => {
    logout();
  });

  initCalculator();

  // Theme toggle
  const themeBtn = document.getElementById("theme-toggle-btn");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      currentUser.darkMode = !currentUser.darkMode;
      saveCurrentUser();
      applyUserSettings();
      renderChart();
    });
  }

}

// Run
init();

// --- made by Shivam Rajput ---
