/* ===================== Eatings — app logic ===================== */
(function () {
  "use strict";

  var LS_ENTRIES = "eatings_entries_v1";
  var LS_FOODS = "eatings_foods_v1";
  var LS_SETTINGS = "eatings_settings_v1";
  var LS_PROFILE = "eatings_profile_v1";
  var LS_WEIGHTS = "eatings_weights_v1";

  var MEAL_ORDER = ["breakfast", "lunch", "dinner", "snack"];
  var MEAL_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" };
  var MEAL_ICON = { breakfast: "🌅", lunch: "☀️", dinner: "🌙", snack: "🍪" };

  var FOOD_ICONS = ["🍎","🍌","🥑","🍗","🍕","🍚","🥗","🍳","🥛","☕","🍞","🍫","🍜","🥩","🐟","🥦","🍇","🍔","🥪","🍲"];

  // activity level -> TDEE multiplier (standard Harris/Mifflin activity factors)
  var ACTIVITY_MULT = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, veryactive: 1.9 };
  var ACTIVITY_LABEL = { sedentary: "Sedentary", light: "Lightly active", moderate: "Moderately active", active: "Active", veryactive: "Very active" };

  // goal type -> macro split (protein/carbs/fat as fraction of calories)
  var MACRO_SPLIT = {
    lose: { p: 0.35, c: 0.35, f: 0.30 },
    maintain: { p: 0.30, c: 0.40, f: 0.30 },
    gain: { p: 0.30, c: 0.45, f: 0.25 }
  };

  var KCAL_PER_KG = 7700; // approx kcal stored per kg of body fat
  var MAX_WEEKLY_CHANGE_KG = 1; // safe upper limit for weekly weight change (loss or gain)

  var DEFAULT_PROFILE = {
    sex: null, age: null, heightCm: null, weightKg: null,
    activityLevel: "sedentary", goalType: "maintain",
    targetWeightKg: null, timeframeDays: null,
    startDate: null, startWeightKg: null
  };

  var state = {
    entries: [],
    foods: [],
    weights: [],
    settings: { calorieGoal: null, proteinGoal: null, carbsGoal: null, fatGoal: null, theme: "system", textSize: "medium", weighinDismissedOn: null },
    profile: Object.assign({}, DEFAULT_PROFILE),
    viewDate: todayStr(),
    activePage: "today",
    editingEntryId: null,
    editingFoodId: null,
    entryMealPreset: "breakfast",
    entrySelectedMeal: "breakfast",
    entryPickedIcon: null,
    foodSelectedIcon: FOOD_ICONS[0],
    profileSexSel: null,
    profileGoalSel: "maintain",
    activeCalcTab: "calculate",
    quickLogFoodId: null,
    lastDeleted: null // { type:'entry'|'food', data, index }
  };

  // ---------------- utils ----------------
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function nowTimeStr() {
    var d = new Date();
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function daysBetween(dateStrA, dateStrB) {
    var a = dateStrA.split("-").map(Number), b = dateStrB.split("-").map(Number);
    var da = new Date(a[0], a[1] - 1, a[2]).getTime();
    var db = new Date(b[0], b[1] - 1, b[2]).getTime();
    return Math.round((db - da) / 86400000);
  }

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function addDays(dateStr, delta) {
    var parts = dateStr.split("-").map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    d.setDate(d.getDate() + delta);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function formatDateHuman(dateStr) {
    var t = todayStr();
    if (dateStr === t) return "Today";
    if (dateStr === addDays(t, -1)) return "Yesterday";
    if (dateStr === addDays(t, 1)) return "Tomorrow";
    var parts = dateStr.split("-").map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  function formatTimeShort(t) {
    if (!t) return "";
    var parts = t.split(":");
    var h = parseInt(parts[0], 10), m = parts[1];
    var ampm = h >= 12 ? "PM" : "AM";
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return h12 + ":" + m + " " + ampm;
  }

  function num(v) {
    if (v === "" || v === null || v === undefined) return null;
    var n = parseFloat(v);
    return isNaN(n) ? null : n;
  }

  function fmtCal(n) { return (n === null || n === undefined) ? 0 : Math.round(n); }

  // ---------------- storage ----------------
  function load() {
    try { state.entries = JSON.parse(localStorage.getItem(LS_ENTRIES)) || []; } catch (e) { state.entries = []; }
    try { state.foods = JSON.parse(localStorage.getItem(LS_FOODS)) || []; } catch (e) { state.foods = []; }
    try { state.weights = JSON.parse(localStorage.getItem(LS_WEIGHTS)) || []; } catch (e) { state.weights = []; }
    try {
      var s = JSON.parse(localStorage.getItem(LS_SETTINGS));
      if (s) state.settings = Object.assign(state.settings, s);
    } catch (e) {}
    try {
      var p = JSON.parse(localStorage.getItem(LS_PROFILE));
      if (p) state.profile = Object.assign({}, DEFAULT_PROFILE, p);
    } catch (e) {}
    state.profileSexSel = state.profile.sex;
    state.profileGoalSel = state.profile.goalType || "maintain";
  }
  function saveEntries() { localStorage.setItem(LS_ENTRIES, JSON.stringify(state.entries)); }
  function saveFoods() { localStorage.setItem(LS_FOODS, JSON.stringify(state.foods)); }
  function saveSettings() { localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings)); }
  function saveProfile() { localStorage.setItem(LS_PROFILE, JSON.stringify(state.profile)); }
  function saveWeights() { localStorage.setItem(LS_WEIGHTS, JSON.stringify(state.weights)); }

  // ---------------- goal calculator (Mifflin-St Jeor based) ----------------
  function calcBMR(sex, weightKg, heightCm, age) {
    var base = 10 * weightKg + 6.25 * heightCm - 5 * age;
    return sex === "male" ? base + 5 : base - 161;
  }

  function calcTDEE(bmr, activityLevel) {
    return bmr * (ACTIVITY_MULT[activityLevel] || 1.2);
  }

  // Returns a full goal plan from a profile object, or null if required fields are missing.
  function computeGoalPlan(profile) {
    if (!profile.sex || !profile.age || !profile.heightCm || !profile.weightKg) return null;
    var goalType = profile.goalType || "maintain";
    var bmr = calcBMR(profile.sex, profile.weightKg, profile.heightCm, profile.age);
    var tdee = calcTDEE(bmr, profile.activityLevel);

    var dailyAdjustment = 0;
    if (goalType !== "maintain") {
      if (!profile.targetWeightKg || !profile.timeframeDays || profile.timeframeDays <= 0) return null;
      var diffKg = profile.targetWeightKg - profile.weightKg;
      var totalCal = diffKg * KCAL_PER_KG;
      dailyAdjustment = totalCal / profile.timeframeDays;
      // safety cap: never more than 25% of TDEE or 1000 kcal/day, whichever is smaller
      var maxSwing = Math.min(1000, tdee * 0.25);
      dailyAdjustment = clamp(dailyAdjustment, -maxSwing, maxSwing);
    }

    var floor = profile.sex === "male" ? 1500 : 1200;
    var calorieGoal = Math.round(Math.max(floor, tdee + dailyAdjustment));

    var split = MACRO_SPLIT[goalType] || MACRO_SPLIT.maintain;
    var proteinGoal = Math.round((calorieGoal * split.p) / 4);
    var carbsGoal = Math.round((calorieGoal * split.c) / 4);
    var fatGoal = Math.round((calorieGoal * split.f) / 9);

    return {
      bmr: Math.round(bmr), tdee: Math.round(tdee), dailyAdjustment: Math.round(dailyAdjustment),
      calorieGoal: calorieGoal, proteinGoal: proteinGoal, carbsGoal: carbsGoal, fatGoal: fatGoal
    };
  }

  function expectedWeightOn(profile, dateStr) {
    if (!profile.startDate || profile.startWeightKg == null || !profile.timeframeDays) return null;
    if (profile.goalType === "maintain" || !profile.targetWeightKg) return profile.startWeightKg;
    var elapsed = daysBetween(profile.startDate, dateStr);
    var t = clamp(elapsed / profile.timeframeDays, 0, 1);
    return profile.startWeightKg + (profile.targetWeightKg - profile.startWeightKg) * t;
  }

  // ---------------- theme ----------------
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.settings.theme || "system");
  }

  // ---------------- text size ----------------
  var TEXT_SIZE_ZOOM = { small: 0.9, medium: 1, large: 1.15, xlarge: 1.3 };
  function applyTextSize() {
    var zoom = TEXT_SIZE_ZOOM[state.settings.textSize] || 1;
    document.documentElement.style.zoom = zoom;
  }

  // ---------------- toast ----------------
  var toastTimer = null;
  function showToast(msg, undoFn) {
    var toast = document.getElementById("toast");
    var msgEl = document.getElementById("toastMsg");
    var undoBtn = document.getElementById("toastUndoBtn");
    msgEl.textContent = msg;
    undoBtn.style.display = undoFn ? "inline-block" : "none";
    undoBtn.onclick = function () {
      if (undoFn) undoFn();
      hideToast();
    };
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4200);
  }
  function hideToast() { document.getElementById("toast").classList.remove("show"); }

  // ---------------- overlays ----------------
  function openOverlay(id) { document.getElementById(id).classList.add("show"); }
  function closeOverlay(id) { document.getElementById(id).classList.remove("show"); }

  function confirmDialog(title, sub, onOk) {
    document.getElementById("confirmTitle").textContent = title;
    document.getElementById("confirmSub").textContent = sub;
    openOverlay("confirmOverlay");
    var okBtn = document.getElementById("confirmOkBtn");
    var cancelBtn = document.getElementById("confirmCancelBtn");
    function cleanup() {
      okBtn.removeEventListener("click", onOkHandler);
      cancelBtn.removeEventListener("click", onCancelHandler);
    }
    function onOkHandler() { cleanup(); closeOverlay("confirmOverlay"); onOk(); }
    function onCancelHandler() { cleanup(); closeOverlay("confirmOverlay"); }
    okBtn.addEventListener("click", onOkHandler);
    cancelBtn.addEventListener("click", onCancelHandler);
  }

  // ---------------- page switching ----------------
  var SETTINGS_PAGES = ["more", "settings-calc", "settings-data", "settings-appearance", "settings-textsize"];
  function switchPage(page) {
    state.activePage = page;
    document.querySelectorAll(".page").forEach(function (p) { p.classList.remove("active"); });
    document.getElementById("page-" + page).classList.add("active");
    // settings sub-pages all belong under the "Settings" tab for nav-highlight purposes
    var navPage = SETTINGS_PAGES.indexOf(page) > -1 ? "more" : page;
    document.querySelectorAll(".nav-item").forEach(function (n) {
      n.classList.toggle("active", n.getAttribute("data-page") === navPage);
    });
    // the + button doesn't apply inside Settings — logging food happens from Today/Foods
    document.getElementById("fabBtn").style.display = SETTINGS_PAGES.indexOf(page) > -1 ? "none" : "flex";
    renderAll();
    window.scrollTo(0, 0);
  }

  // ---------------- render: today ----------------
  function dayTotals(dateStr) {
    var dayEntries = state.entries.filter(function (e) { return e.date === dateStr; });
    var totals = { calories: 0, protein: 0, carbs: 0, fat: 0, count: dayEntries.length };
    dayEntries.forEach(function (e) {
      totals.calories += e.calories || 0;
      totals.protein += e.protein || 0;
      totals.carbs += e.carbs || 0;
      totals.fat += e.fat || 0;
    });
    return totals;
  }

  function renderToday() {
    var dateStr = state.viewDate;
    document.getElementById("dayTitle").textContent = formatDateHuman(dateStr);
    var parts = dateStr.split("-").map(Number);
    var d = new Date(parts[0], parts[1] - 1, parts[2]);
    document.getElementById("daySub").textContent = d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

    var jumpBtn = document.getElementById("jumpTodayBtn");
    jumpBtn.style.display = (dateStr === todayStr()) ? "none" : "block";

    var dayEntries = state.entries.filter(function (e) { return e.date === dateStr; });
    var totals = dayTotals(dateStr);

    var goal = state.settings.calorieGoal;
    var pct = goal && goal > 0 ? Math.min(100, Math.round((totals.calories / goal) * 100)) : 0;
    document.getElementById("calRing").style.setProperty("--pct", pct);
    document.getElementById("calValue").textContent = fmtCal(totals.calories);
    document.getElementById("calGoalStat").textContent = goal ? goal + " cal" : "Not set";
    document.getElementById("calRemainStat").textContent = goal ? Math.max(0, goal - Math.round(totals.calories)) + " cal" : "—";
    document.getElementById("calCountStat").textContent = totals.count;

    // macro bars
    var macroBarsEl = document.getElementById("macroBars");
    macroBarsEl.innerHTML = "";
    var macroDefs = [
      { key: "protein", label: "Protein", goal: state.settings.proteinGoal, val: totals.protein, color: "var(--blue)" },
      { key: "carbs", label: "Carbs", goal: state.settings.carbsGoal, val: totals.carbs, color: "var(--green)" },
      { key: "fat", label: "Fat", goal: state.settings.fatGoal, val: totals.fat, color: "var(--accent)" }
    ];
    var anyGoal = macroDefs.some(function (m) { return m.goal; });
    if (anyGoal) {
      macroDefs.forEach(function (m) {
        if (!m.goal) return;
        var pctM = Math.min(100, Math.round((m.val / m.goal) * 100));
        var row = document.createElement("div");
        row.className = "macro-bar-row";
        row.innerHTML =
          '<div class="macro-bar-label">' + m.label + '</div>' +
          '<div class="macro-bar-track"><div class="macro-bar-fill" style="width:' + pctM + '%;background:' + m.color + ';"></div></div>' +
          '<div class="macro-bar-val">' + Math.round(m.val) + '/' + m.goal + 'g</div>';
        macroBarsEl.appendChild(row);
      });
    }

    // meal sections
    var container = document.getElementById("mealSections");
    container.innerHTML = "";

    if (dayEntries.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      empty.innerHTML = '<div class="es-icon">🍽️</div><p>Nothing logged ' + (dateStr === todayStr() ? "today" : "this day") + ' yet.<br>Tap + to add your first entry.</p>';
      container.appendChild(empty);
      return;
    }

    MEAL_ORDER.forEach(function (mealKey) {
      var mealEntries = dayEntries.filter(function (e) { return e.meal === mealKey; })
        .sort(function (a, b) { return (a.time || "").localeCompare(b.time || ""); });
      if (mealEntries.length === 0) return;

      var mealCal = mealEntries.reduce(function (s, e) { return s + (e.calories || 0); }, 0);

      var section = document.createElement("div");
      section.className = "meal-section";

      var head = document.createElement("div");
      head.className = "meal-section-head";
      head.innerHTML = '<h3>' + MEAL_ICON[mealKey] + ' ' + MEAL_LABEL[mealKey] + '</h3><div class="meal-total">' + fmtCal(mealCal) + ' cal</div>';
      section.appendChild(head);

      mealEntries.forEach(function (entry) {
        section.appendChild(renderEntryRow(entry));
      });

      container.appendChild(section);
    });
  }

  function renderEntryRow(entry) {
    var row = document.createElement("div");
    row.className = "entry-row";
    var macroBits = [];
    if (entry.protein) macroBits.push(Math.round(entry.protein) + "gP");
    if (entry.carbs) macroBits.push(Math.round(entry.carbs) + "gC");
    if (entry.fat) macroBits.push(Math.round(entry.fat) + "gF");
    var metaStr = formatTimeShort(entry.time) + (macroBits.length ? " · " + macroBits.join(" ") : "");
    row.innerHTML =
      '<div class="entry-icon">' + (entry.icon || MEAL_ICON[entry.meal] || "🍴") + '</div>' +
      '<div class="entry-main"><div class="entry-name"></div><div class="entry-meta"></div></div>' +
      '<div class="entry-cal">' + fmtCal(entry.calories) + '<span>cal</span></div>';
    row.querySelector(".entry-name").textContent = entry.name;
    row.querySelector(".entry-meta").textContent = metaStr;
    row.addEventListener("click", function () { openEntryActionSheet(entry.id); });
    return row;
  }

  // ---------------- calorie heat color ----------------
  function hexRgb(hex) {
    var h = hex.replace("#", "");
    return [parseInt(h.substring(0, 2), 16), parseInt(h.substring(2, 4), 16), parseInt(h.substring(4, 6), 16)];
  }
  function mixRgb(c1, c2, t) {
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * t),
      Math.round(c1[1] + (c2[1] - c1[1]) * t),
      Math.round(c1[2] + (c2[2] - c1[2]) * t)
    ];
  }
  var HEAT_GREEN = hexRgb("4C8C4A");
  var HEAT_AMBER = hexRgb("E3A335");
  var HEAT_RED = hexRgb("C24B3F");

  // pct = calories / goal. Returns {bg, border, fg} css color strings for the day box.
  // Two-color read: calories at or under the goal -> green, over the goal -> red.
  function heatColorForPct(pct) {
    if (pct === null) {
      return { bg: "var(--card)", border: "var(--border)", fg: "var(--ink)", sub: "var(--gray)" };
    }
    var rgb = pct > 1 ? HEAT_RED : HEAT_GREEN;
    var solid = "rgb(" + rgb.join(",") + ")";
    var bg = "rgba(" + rgb.join(",") + ",0.14)";
    return { bg: bg, border: "rgba(" + rgb.join(",") + ",0.45)", fg: solid, sub: solid };
  }

  // ---------------- render: history ----------------
  function renderHistory() {
    var container = document.getElementById("historyContent");
    var statsEl = document.getElementById("historyStats");
    var legendEl = document.getElementById("heatLegend");
    container.innerHTML = "";
    statsEl.innerHTML = "";

    var dates = {};
    state.entries.forEach(function (e) { dates[e.date] = true; });
    var dateList = Object.keys(dates).sort(function (a, b) { return b.localeCompare(a); });
    var goal = state.settings.calorieGoal;

    if (dateList.length === 0) {
      statsEl.style.display = "none";
      legendEl.style.display = "none";
      container.innerHTML = '<div class="empty-state"><div class="es-icon">📅</div><p>No history yet.<br>Log a meal to see it appear here.</p></div>';
      renderWeightHistory();
      return;
    }
    statsEl.style.display = "grid";
    legendEl.style.display = goal ? "flex" : "none";

    // ---- stats: days logged, avg calories, current streak ----
    var totalCal = 0;
    dateList.forEach(function (d) { totalCal += dayTotals(d).calories; });
    var avgCal = Math.round(totalCal / dateList.length);

    var streak = 0;
    var cursor = todayStr();
    // if today has no entries yet, start the streak check from yesterday
    if (dates[cursor] === undefined) cursor = addDays(cursor, -1);
    while (dates[cursor]) { streak++; cursor = addDays(cursor, -1); }

    var statsDefs = [
      { label: "Days logged", val: dateList.length },
      { label: "Avg cal/day", val: fmtCal(avgCal) },
      { label: "Day streak", val: streak }
    ];
    statsDefs.forEach(function (s) {
      var box = document.createElement("div");
      box.className = "hs-box";
      box.innerHTML = '<div class="hs-val">' + s.val + '</div><div class="hs-label">' + s.label + '</div>';
      statsEl.appendChild(box);
    });

    // ---- day boxes, colored by how calories compared to the goal ----
    var grid = document.createElement("div");
    grid.className = "history-grid";
    dateList.forEach(function (dateStr) {
      var totals = dayTotals(dateStr);
      var pct = goal ? totals.calories / goal : null;
      var heat = heatColorForPct(pct);
      var box = document.createElement("div");
      box.className = "day-box";
      box.style.background = heat.bg;
      box.style.borderColor = heat.border;

      box.innerHTML =
        '<div class="db-date">' + formatDateHuman(dateStr) + '</div>' +
        '<div class="db-cal" style="color:' + heat.fg + ';">' + fmtCal(totals.calories) + '<span>cal</span></div>';
      box.addEventListener("click", function () {
        state.viewDate = dateStr;
        switchPage("today");
      });
      grid.appendChild(box);
    });
    container.appendChild(grid);

    renderWeightHistory();
  }

  function renderWeightHistory() {
    var titleEl = document.getElementById("weightHistTitle");
    var listEl = document.getElementById("weightHistContent");
    listEl.innerHTML = "";
    if (!state.weights.length) { titleEl.style.display = "none"; return; }
    titleEl.style.display = "block";

    var sorted = state.weights.slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
    sorted.forEach(function (w, i) {
      var prev = sorted[i + 1];
      var row = document.createElement("div");
      row.className = "weight-hist-row";
      var deltaHtml = "";
      if (prev) {
        var d = Math.round((w.weight - prev.weight) * 10) / 10;
        var cls = d < 0 ? "down" : (d > 0 ? "up" : "flat");
        var arrow = d < 0 ? "↓" : (d > 0 ? "↑" : "→");
        deltaHtml = '<span class="wh-delta ' + cls + '">' + arrow + " " + Math.abs(d) + " kg</span>";
      }
      row.innerHTML =
        '<div class="wh-date">' + formatDateHuman(w.date) + '</div>' +
        '<div class="wh-right"><span class="wh-val">' + w.weight + ' kg</span>' + deltaHtml + '</div>';
      listEl.appendChild(row);
    });
  }

  // ---------------- render: foods ----------------
  function renderFoods() {
    var container = document.getElementById("foodsContent");
    container.innerHTML = "";

    var addBtn = document.createElement("button");
    addBtn.className = "foods-add-btn";
    addBtn.textContent = "+ Add a saved food";
    addBtn.addEventListener("click", function () { openFoodForm(null); });
    container.appendChild(addBtn);

    if (state.foods.length === 0) {
      container.innerHTML += '<div class="empty-state"><div class="es-icon">⭐</div><p>No saved foods yet.<br>Add your regulars for one-tap logging.</p></div>';
      return;
    }

    state.foods.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (food) {
      var card = document.createElement("div");
      card.className = "food-card";
      var macroBits = [];
      if (food.protein) macroBits.push(Math.round(food.protein) + "gP");
      if (food.carbs) macroBits.push(Math.round(food.carbs) + "gC");
      if (food.fat) macroBits.push(Math.round(food.fat) + "gF");
      card.innerHTML =
        '<div class="fc-icon">' + (food.icon || "🍴") + '</div>' +
        '<div class="fc-main"><div class="fc-name"></div><div class="fc-macros">' + fmtCal(food.calories) + ' cal' + (macroBits.length ? " · " + macroBits.join(" ") : "") + '</div></div>' +
        '<div class="fc-edit">✎</div>';
      card.querySelector(".fc-name").textContent = food.name;
      card.querySelector(".fc-edit").addEventListener("click", function (ev) {
        ev.stopPropagation();
        openFoodForm(food.id);
      });
      card.addEventListener("click", function () { openQuickLog(food.id); });
      container.appendChild(card);
    });
  }

  // ---------------- render: more ----------------
  function renderMore() {
    document.getElementById("goalCalories").value = state.settings.calorieGoal || "";
    document.getElementById("goalProtein").value = state.settings.proteinGoal || "";
    document.getElementById("goalCarbs").value = state.settings.carbsGoal || "";
    document.getElementById("goalFat").value = state.settings.fatGoal || "";
    document.querySelectorAll("#themeToggle .seg-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-theme") === (state.settings.theme || "system"));
    });
    document.querySelectorAll("#textSizeToggle .seg-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-textsize") === (state.settings.textSize || "medium"));
    });
    renderProfileForm();
    renderWeighInRecent();
  }

  // ---------------- profile / goal calculator UI ----------------
  // "Calculate" (this section) is a plain calculator: it previews a suggested
  // target from the profile fields but never touches the saved goal until the
  // person explicitly taps "Use this as my goal". The saved goal itself lives
  // in the separate "My Data" tab (see #goalCalories etc. below).
  function renderProfileForm() {
    var p = state.profile;
    document.getElementById("pAge").value = p.age || "";
    document.getElementById("pHeight").value = p.heightCm || "";
    document.getElementById("pWeight").value = p.weightKg || "";
    document.getElementById("pActivity").value = p.activityLevel || "sedentary";
    document.getElementById("pTargetWeight").value = p.targetWeightKg || "";
    document.getElementById("pTimeframe").value = p.timeframeDays || "";

    document.querySelectorAll("#sexToggle .seg-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-sex") === state.profileSexSel);
    });
    document.querySelectorAll("#goalTypeToggle .seg-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-goal") === state.profileGoalSel);
    });
    document.getElementById("goalTargetRow").style.display = state.profileGoalSel === "maintain" ? "none" : "flex";

    // Re-run the calculation against whatever is currently in the form, so the
    // result/error shown always matches the latest inputs and never lingers stale.
    showGoalTargetError(null);
    updateCalculator(false);
  }

  // Reads the current state of the profile/goal form fields into a plain object.
  function readProfileForm() {
    return {
      sex: state.profileSexSel,
      age: num(document.getElementById("pAge").value),
      heightCm: num(document.getElementById("pHeight").value),
      weightKg: num(document.getElementById("pWeight").value),
      activityLevel: document.getElementById("pActivity").value,
      goalType: state.profileGoalSel,
      targetWeightKg: num(document.getElementById("pTargetWeight").value),
      timeframeDays: num(document.getElementById("pTimeframe").value)
    };
  }

  // Validates the target weight against the goal direction and a safe rate of change.
  // Returns an error message string if the target should be blocked, or null if it's OK.
  // Only called once target weight + timeframe are both present (goalType !== maintain).
  function validateGoalTarget(p) {
    if (p.goalType === "lose" && p.targetWeightKg >= p.weightKg) {
      return "Target weight must be lower than your current weight (" + p.weightKg + " kg).";
    }
    if (p.goalType === "gain" && p.targetWeightKg <= p.weightKg) {
      return "Target weight must be higher than your current weight (" + p.weightKg + " kg).";
    }
    var weeks = p.timeframeDays / 7;
    var weeklyChangeKg = Math.abs(p.targetWeightKg - p.weightKg) / weeks;
    if (weeklyChangeKg > MAX_WEEKLY_CHANGE_KG) {
      return "That's about " + round1(weeklyChangeKg) + " kg/week — too fast to be safe. " +
        "Try a longer timeframe (max recommended is " + MAX_WEEKLY_CHANGE_KG + " kg/week).";
    }
    return null;
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  function showGoalTargetError(msg) {
    var el = document.getElementById("goalTargetError");
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.style.display = "block";
    } else {
      el.textContent = "";
      el.style.display = "none";
    }
  }

  // Reads the profile form, validates it, and either shows a fresh result preview
  // or blocks with an inline error — nothing is saved until "Use this as my goal".
  // Runs on every form change so the result never goes stale; `explicit` is true
  // only when triggered by the Calculate button, to surface reminder toasts for
  // fields that are simply still empty (not shown on every keystroke).
  function updateCalculator(explicit) {
    var p = readProfileForm();
    var resultEl = document.getElementById("goalResult");

    function clearResult() {
      resultEl.style.display = "none";
      // wipe the stale numbers too, not just hide them, so nothing outdated
      // lingers behind an invalid/incomplete state (e.g. for assistive tech)
      document.getElementById("grBmr").textContent = "—";
      document.getElementById("grTdee").textContent = "—";
      document.getElementById("grGoal").textContent = "—";
      document.getElementById("grNote").textContent = "";
      state.calcPreviewProfile = null;
      state.calcPreviewPlan = null;
    }

    if (!p.sex || !p.age || !p.heightCm || !p.weightKg) {
      clearResult();
      showGoalTargetError(null);
      if (explicit) {
        showToast(!p.sex ? "Pick a sex so I can estimate your calories" : "Fill in age, height and weight first");
      }
      return;
    }

    if (p.goalType !== "maintain") {
      if (p.targetWeightKg == null || p.timeframeDays == null || p.timeframeDays <= 0) {
        clearResult();
        showGoalTargetError(null);
        if (explicit) showToast("Add a target weight and timeframe");
        return;
      }
      var err = validateGoalTarget(p);
      if (err) {
        clearResult();
        showGoalTargetError(err);
        return;
      }
    }

    showGoalTargetError(null);

    var plan = computeGoalPlan(p);
    if (!plan) {
      clearResult();
      if (explicit) showToast("Couldn't calculate — check your numbers");
      return;
    }

    state.calcPreviewProfile = p;
    state.calcPreviewPlan = plan;

    resultEl.style.display = "block";
    document.getElementById("grBmr").textContent = plan.bmr + " cal";
    document.getElementById("grTdee").textContent = plan.tdee + " cal";
    document.getElementById("grGoal").textContent = plan.calorieGoal + " cal/day";
    var noteEl = document.getElementById("grNote");
    if (p.goalType === "maintain") {
      noteEl.textContent = "This keeps your weight steady based on your activity level.";
    } else {
      var verb = p.goalType === "lose" ? "deficit" : "surplus";
      // use the actual gap between the target and maintenance calories, since a safety
      // cap or the minimum-calorie floor can trim the theoretical daily adjustment
      var actualAdjustment = Math.abs(plan.calorieGoal - plan.tdee);
      noteEl.textContent = "Includes a " + actualAdjustment + " cal/day " + verb + " to reach " +
        p.targetWeightKg + " kg in about " + p.timeframeDays + " days.";
    }
  }

  // Saves the previewed plan as the actual goal ("My Data").
  function applyPreviewToGoals() {
    var p = state.calcPreviewProfile;
    var plan = state.calcPreviewPlan;
    if (!p || !plan) return;

    var profile = state.profile;
    profile.sex = p.sex;
    profile.age = p.age;
    profile.heightCm = p.heightCm;
    profile.weightKg = p.weightKg;
    profile.activityLevel = p.activityLevel;
    profile.goalType = p.goalType;
    profile.targetWeightKg = p.targetWeightKg;
    profile.timeframeDays = p.timeframeDays;
    // start a fresh trajectory baseline from today, so weekly check-ins track against this plan
    profile.startDate = todayStr();
    profile.startWeightKg = p.weightKg;
    saveProfile();

    state.settings.calorieGoal = plan.calorieGoal;
    state.settings.proteinGoal = plan.proteinGoal;
    state.settings.carbsGoal = plan.carbsGoal;
    state.settings.fatGoal = plan.fatGoal;
    saveSettings();

    renderAll();
    showToast("Daily target set to " + plan.calorieGoal + " cal");
    setCalcTab("mydata");
  }

  // ---------------- calculator tabs (Calculate / My Data) ----------------
  function setCalcTab(tab) {
    state.activeCalcTab = tab;
    document.querySelectorAll("#calcTabToggle .seg-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-calctab") === tab);
    });
    document.getElementById("calcTabCalculate").style.display = tab === "calculate" ? "block" : "none";
    document.getElementById("calcTabMyData").style.display = tab === "mydata" ? "block" : "none";
  }

  // ---------------- weekly weigh-in ----------------
  function checkWeighInDue() {
    var p = state.profile;
    if (!p.startDate) return false; // no goal/plan set up yet
    var lastLog = state.weights.length ? state.weights[state.weights.length - 1] : null;
    var dueSince = lastLog ? lastLog.date : p.startDate;
    if (daysBetween(dueSince, todayStr()) < 7) return false;
    if (state.settings.weighinDismissedOn === todayStr()) return false;
    return true;
  }

  function renderWeighInBanner() {
    var banner = document.getElementById("weighinBanner");
    banner.style.display = checkWeighInDue() ? "flex" : "none";
  }

  function renderWeighInRecent() {
    var el = document.getElementById("weighInRecent");
    var statusEl = document.getElementById("weighInStatus");
    el.innerHTML = "";
    if (!state.weights.length) {
      statusEl.textContent = "Log your weight once a week and I'll keep your calorie goal on track toward your target.";
      return;
    }
    var last = state.weights[state.weights.length - 1];
    statusEl.textContent = "Last logged " + formatDateHuman(last.date) + " · " + last.weight + " kg";
    var recent = state.weights.slice(-5).reverse();
    recent.forEach(function (w) {
      var row = document.createElement("div");
      row.className = "weight-hist-row";
      row.style.boxShadow = "none";
      row.style.border = "1px solid var(--border)";
      row.innerHTML = '<div class="wh-date">' + formatDateHuman(w.date) + '</div><div class="wh-right"><span class="wh-val">' + w.weight + ' kg</span></div>';
      el.appendChild(row);
    });
  }

  function logWeightEntry(weightVal) {
    weightVal = num(weightVal);
    if (!weightVal || weightVal <= 0) { showToast("Enter a valid weight"); return; }
    var today = todayStr();
    var existingIdx = state.weights.findIndex(function (w) { return w.date === today; });
    if (existingIdx > -1) state.weights[existingIdx].weight = weightVal;
    else state.weights.push({ id: uid(), date: today, weight: weightVal });
    saveWeights();

    var p = state.profile;
    var msg = "Weight logged";

    if (p.startDate && p.goalType !== "maintain" && p.targetWeightKg && p.timeframeDays) {
      var expected = expectedWeightOn(p, today);
      var diff = Math.round((weightVal - expected) * 10) / 10;
      if (Math.abs(diff) > 0.3) {
        var elapsed = Math.max(0, daysBetween(p.startDate, today));
        var remainingDays = Math.max(7, p.timeframeDays - elapsed);
        var tempProfile = Object.assign({}, p, { weightKg: weightVal, timeframeDays: remainingDays });
        var plan = computeGoalPlan(tempProfile);
        if (plan) {
          state.settings.calorieGoal = plan.calorieGoal;
          state.settings.proteinGoal = plan.proteinGoal;
          state.settings.carbsGoal = plan.carbsGoal;
          state.settings.fatGoal = plan.fatGoal;
          saveSettings();
          msg = "Off pace by " + Math.abs(diff) + " kg — goal adjusted to " + plan.calorieGoal + " cal/day";
        }
      } else {
        msg = "Right on track! Logged " + weightVal + " kg";
      }
    }

    p.weightKg = weightVal;
    saveProfile();
    state.settings.weighinDismissedOn = null;
    saveSettings();
    renderAll();
    showToast(msg);
  }

  function renderAll() {
    renderToday();
    renderHistory();
    renderFoods();
    renderMore();
    renderWeighInBanner();
  }

  // ---------------- entry form ----------------
  function setSeg(containerId, attr, value) {
    document.querySelectorAll("#" + containerId + " .seg-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute(attr) === value);
    });
  }

  function openEntryForm(entryId, mealPreset) {
    state.editingEntryId = entryId;
    state.entryPickedIcon = null;
    var titleEl = document.getElementById("entryFormTitle");
    var macroFields = document.getElementById("macroFields");
    macroFields.style.display = "none";
    document.getElementById("eSaveFoodToggle").classList.remove("on");
    hideSuggestions();

    if (entryId) {
      var entry = state.entries.find(function (e) { return e.id === entryId; });
      titleEl.textContent = "Edit entry";
      state.entrySelectedMeal = entry.meal;
      document.getElementById("eName").value = entry.name;
      document.getElementById("eCalories").value = entry.calories || "";
      document.getElementById("eProtein").value = entry.protein || "";
      document.getElementById("eCarbs").value = entry.carbs || "";
      document.getElementById("eFat").value = entry.fat || "";
      document.getElementById("eTime").value = entry.time || nowTimeStr();
      if (entry.protein || entry.carbs || entry.fat) macroFields.style.display = "flex";
    } else {
      titleEl.textContent = "Log food";
      state.entrySelectedMeal = mealPreset || "breakfast";
      document.getElementById("eName").value = "";
      document.getElementById("eCalories").value = "";
      document.getElementById("eProtein").value = "";
      document.getElementById("eCarbs").value = "";
      document.getElementById("eFat").value = "";
      document.getElementById("eTime").value = nowTimeStr();
    }
    setSeg("mealToggle", "data-meal", state.entrySelectedMeal);
    openOverlay("entryOverlay");
    document.getElementById("eName").focus();
  }

  function closeEntryForm() { closeOverlay("entryOverlay"); state.editingEntryId = null; }

  function saveEntryForm() {
    var name = document.getElementById("eName").value.trim();
    if (!name) { document.getElementById("eName").focus(); return; }
    var calories = num(document.getElementById("eCalories").value);
    var protein = num(document.getElementById("eProtein").value);
    var carbs = num(document.getElementById("eCarbs").value);
    var fat = num(document.getElementById("eFat").value);
    var time = document.getElementById("eTime").value || nowTimeStr();
    var meal = state.entrySelectedMeal;
    var saveAsFood = document.getElementById("eSaveFoodToggle").classList.contains("on");

    if (state.editingEntryId) {
      var entry = state.entries.find(function (e) { return e.id === state.editingEntryId; });
      entry.name = name; entry.calories = calories; entry.protein = protein;
      entry.carbs = carbs; entry.fat = fat; entry.time = time; entry.meal = meal;
    } else {
      state.entries.push({
        id: uid(), date: state.viewDate, time: time, meal: meal,
        name: name, calories: calories, protein: protein, carbs: carbs, fat: fat, icon: state.entryPickedIcon
      });
    }
    saveEntries();

    if (saveAsFood) {
      var exists = state.foods.some(function (f) { return f.name.toLowerCase() === name.toLowerCase(); });
      if (!exists) {
        state.foods.push({ id: uid(), name: name, calories: calories, protein: protein, carbs: carbs, fat: fat, icon: state.entryPickedIcon || FOOD_ICONS[Math.floor(Math.random() * FOOD_ICONS.length)] });
        saveFoods();
      }
    }

    closeEntryForm();
    renderAll();
    showToast("Logged to " + MEAL_LABEL[meal]);
  }

  // ---------------- food name suggestions (prefix match on saved foods) ----------------
  function hideSuggestions() {
    var dd = document.getElementById("eSuggestDropdown");
    dd.classList.remove("show");
    dd.innerHTML = "";
  }

  function renderSuggestions(query) {
    var dd = document.getElementById("eSuggestDropdown");
    query = (query || "").trim().toLowerCase();
    if (query.length < 3 || !state.foods.length) { hideSuggestions(); return; }

    var starts = state.foods.filter(function (f) { return f.name.toLowerCase().indexOf(query) === 0; });
    var contains = state.foods.filter(function (f) {
      return starts.indexOf(f) === -1 && f.name.toLowerCase().indexOf(query) > -1;
    });
    var matches = starts.concat(contains).slice(0, 6);

    if (!matches.length) { hideSuggestions(); return; }

    dd.innerHTML = "";
    matches.forEach(function (food) {
      var item = document.createElement("div");
      item.className = "suggest-item";
      item.innerHTML =
        '<div class="si-icon">' + (food.icon || "🍴") + '</div>' +
        '<div class="si-main"><div class="si-name"></div><div class="si-cal">' + fmtCal(food.calories) + ' cal</div></div>';
      item.querySelector(".si-name").textContent = food.name;
      item.addEventListener("mousedown", function (ev) {
        ev.preventDefault(); // keep input from blurring before click registers
        fillEntryFromFood(food);
        hideSuggestions();
      });
      dd.appendChild(item);
    });
    dd.classList.add("show");
  }

  function fillEntryFromFood(food) {
    document.getElementById("eName").value = food.name;
    document.getElementById("eCalories").value = food.calories || "";
    document.getElementById("eProtein").value = food.protein || "";
    document.getElementById("eCarbs").value = food.carbs || "";
    document.getElementById("eFat").value = food.fat || "";
    state.entryPickedIcon = food.icon || null;
    var macroFields = document.getElementById("macroFields");
    if (food.protein || food.carbs || food.fat) macroFields.style.display = "flex";
    document.getElementById("eCalories").focus();
  }

  // ---------------- preset foods picker (inside the add flow) ----------------
  function openFoodPicker() {
    var listEl = document.getElementById("foodPickerList");
    listEl.innerHTML = "";
    if (!state.foods.length) {
      listEl.innerHTML = '<div class="empty-state"><div class="es-icon">⭐</div><p>No saved foods yet.<br>Log something and turn on "Save to Foods" to build your list.</p></div>';
    } else {
      state.foods.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (food) {
        var card = document.createElement("div");
        card.className = "food-card";
        var macroBits = [];
        if (food.protein) macroBits.push(Math.round(food.protein) + "gP");
        if (food.carbs) macroBits.push(Math.round(food.carbs) + "gC");
        if (food.fat) macroBits.push(Math.round(food.fat) + "gF");
        card.innerHTML =
          '<div class="fc-icon">' + (food.icon || "🍴") + '</div>' +
          '<div class="fc-main"><div class="fc-name"></div><div class="fc-macros">' + fmtCal(food.calories) + ' cal' + (macroBits.length ? " · " + macroBits.join(" ") : "") + '</div></div>';
        card.querySelector(".fc-name").textContent = food.name;
        card.addEventListener("click", function () {
          fillEntryFromFood(food);
          closeOverlay("foodPickerOverlay");
        });
        listEl.appendChild(card);
      });
    }
    openOverlay("foodPickerOverlay");
  }

  // ---------------- entry action sheet ----------------
  function openEntryActionSheet(entryId) {
    state.editingEntryId = entryId;
    var entry = state.entries.find(function (e) { return e.id === entryId; });
    document.getElementById("actionSub").textContent = entry.name + " · " + fmtCal(entry.calories) + " cal";
    openOverlay("actionOverlay");
  }

  // ---------------- food form ----------------
  function buildIconPicker() {
    var picker = document.getElementById("foodIconPicker");
    picker.innerHTML = "";
    FOOD_ICONS.forEach(function (icon) {
      var btn = document.createElement("div");
      btn.className = "icon-opt";
      btn.textContent = icon;
      btn.addEventListener("click", function () {
        state.foodSelectedIcon = icon;
        picker.querySelectorAll(".icon-opt").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
      });
      picker.appendChild(btn);
    });
  }

  function openFoodForm(foodId) {
    state.editingFoodId = foodId;
    var deleteBtn = document.getElementById("foodFormDelete");
    if (foodId) {
      var food = state.foods.find(function (f) { return f.id === foodId; });
      document.getElementById("foodFormTitle").textContent = "Edit food";
      document.getElementById("fName").value = food.name;
      document.getElementById("fCalories").value = food.calories || "";
      document.getElementById("fProtein").value = food.protein || "";
      document.getElementById("fCarbs").value = food.carbs || "";
      document.getElementById("fFat").value = food.fat || "";
      state.foodSelectedIcon = food.icon || FOOD_ICONS[0];
      deleteBtn.style.display = "block";
    } else {
      document.getElementById("foodFormTitle").textContent = "Add food";
      document.getElementById("fName").value = "";
      document.getElementById("fCalories").value = "";
      document.getElementById("fProtein").value = "";
      document.getElementById("fCarbs").value = "";
      document.getElementById("fFat").value = "";
      state.foodSelectedIcon = FOOD_ICONS[Math.floor(Math.random() * FOOD_ICONS.length)];
      deleteBtn.style.display = "none";
    }
    document.querySelectorAll("#foodIconPicker .icon-opt").forEach(function (b) {
      b.classList.toggle("active", b.textContent === state.foodSelectedIcon);
    });
    openOverlay("foodFormOverlay");
  }

  function closeFoodForm() { closeOverlay("foodFormOverlay"); state.editingFoodId = null; }

  function saveFoodForm() {
    var name = document.getElementById("fName").value.trim();
    if (!name) { document.getElementById("fName").focus(); return; }
    var calories = num(document.getElementById("fCalories").value);
    var protein = num(document.getElementById("fProtein").value);
    var carbs = num(document.getElementById("fCarbs").value);
    var fat = num(document.getElementById("fFat").value);

    if (state.editingFoodId) {
      var food = state.foods.find(function (f) { return f.id === state.editingFoodId; });
      food.name = name; food.calories = calories; food.protein = protein;
      food.carbs = carbs; food.fat = fat; food.icon = state.foodSelectedIcon;
    } else {
      state.foods.push({ id: uid(), name: name, calories: calories, protein: protein, carbs: carbs, fat: fat, icon: state.foodSelectedIcon });
    }
    saveFoods();
    closeFoodForm();
    renderAll();
    showToast("Food saved");
  }

  // ---------------- quick log ----------------
  function openQuickLog(foodId) {
    state.quickLogFoodId = foodId;
    var food = state.foods.find(function (f) { return f.id === foodId; });
    document.getElementById("quickLogSub").textContent = food.name + " · " + fmtCal(food.calories) + " cal";
    openOverlay("quickLogOverlay");
  }

  function quickLogTo(meal) {
    var food = state.foods.find(function (f) { return f.id === state.quickLogFoodId; });
    if (!food) return;
    var entry = {
      id: uid(), date: todayStr(), time: nowTimeStr(), meal: meal,
      name: food.name, calories: food.calories, protein: food.protein, carbs: food.carbs, fat: food.fat, icon: food.icon
    };
    state.entries.push(entry);
    saveEntries();
    closeOverlay("quickLogOverlay");
    if (state.viewDate !== todayStr() && state.activePage === "today") {
      // keep browsing wherever the user was; today's data updated silently
    }
    renderAll();
    showToast("Logged " + food.name + " to " + MEAL_LABEL[meal], function () {
      var idx = state.entries.findIndex(function (e) { return e.id === entry.id; });
      if (idx > -1) { state.entries.splice(idx, 1); saveEntries(); renderAll(); }
    });
  }

  // ---------------- export / import ----------------
  function exportBackup() {
    var data = { entries: state.entries, foods: state.foods, settings: state.settings, profile: state.profile, weights: state.weights, exportedAt: new Date().toISOString(), app: "eatings", version: 2 };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "eatings-backup-" + todayStr() + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast("Backup downloaded");
  }

  function importBackup(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try { data = JSON.parse(reader.result); } catch (e) { showToast("Couldn't read that file"); return; }
      confirmDialog("Import backup?", "This replaces all current entries, foods, and goals on this device with the backup's data.", function () {
        state.entries = Array.isArray(data.entries) ? data.entries : [];
        state.foods = Array.isArray(data.foods) ? data.foods : [];
        state.settings = Object.assign({ calorieGoal: null, proteinGoal: null, carbsGoal: null, fatGoal: null, theme: "system", textSize: "medium" }, data.settings || {});
        state.profile = Object.assign({}, DEFAULT_PROFILE, data.profile || {});
        state.weights = Array.isArray(data.weights) ? data.weights : [];
        state.profileSexSel = state.profile.sex;
        state.profileGoalSel = state.profile.goalType || "maintain";
        saveEntries(); saveFoods(); saveSettings(); saveProfile(); saveWeights();
        applyTheme();
        applyTextSize();
        state.viewDate = todayStr();
        renderAll();
        showToast("Backup imported");
      });
    };
    reader.readAsText(file);
  }

  // ---------------- init / wiring ----------------
  function wireEvents() {
    // bottom nav
    document.querySelectorAll(".nav-item").forEach(function (item) {
      item.addEventListener("click", function () { switchPage(item.getAttribute("data-page")); });
    });

    // fab
    document.getElementById("fabBtn").addEventListener("click", function () {
      if (state.activePage === "foods") { openFoodForm(null); }
      else { openEntryForm(null, "breakfast"); }
    });

    // settings gear -> More page
    document.getElementById("settingsBtn").addEventListener("click", function () { switchPage("more"); });

    // day nav
    document.getElementById("prevDayBtn").addEventListener("click", function () { state.viewDate = addDays(state.viewDate, -1); renderToday(); });
    document.getElementById("nextDayBtn").addEventListener("click", function () { state.viewDate = addDays(state.viewDate, 1); renderToday(); });
    document.getElementById("jumpTodayBtn").addEventListener("click", function () { state.viewDate = todayStr(); renderToday(); });

    // weekly weigh-in banner (today page)
    document.getElementById("wbLogBtn").addEventListener("click", function () {
      var input = document.getElementById("wbWeightInput");
      logWeightEntry(input.value);
      input.value = "";
    });
    document.getElementById("wbDismissBtn").addEventListener("click", function () {
      state.settings.weighinDismissedOn = todayStr();
      saveSettings();
      renderWeighInBanner();
    });

    // entry form
    document.querySelectorAll("#mealToggle .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.entrySelectedMeal = btn.getAttribute("data-meal");
        setSeg("mealToggle", "data-meal", state.entrySelectedMeal);
      });
    });
    document.getElementById("macroToggleBtn").addEventListener("click", function () {
      var mf = document.getElementById("macroFields");
      mf.style.display = mf.style.display === "none" ? "flex" : "none";
    });
    document.getElementById("eSaveFoodToggle").addEventListener("click", function () {
      this.classList.toggle("on");
    });
    document.getElementById("entryFormCancel").addEventListener("click", closeEntryForm);
    document.getElementById("entryCloseX").addEventListener("click", closeEntryForm);
    document.getElementById("entryFormSave").addEventListener("click", saveEntryForm);

    // food-name suggestions, matched against saved foods
    var eNameInput = document.getElementById("eName");
    eNameInput.addEventListener("input", function () { renderSuggestions(eNameInput.value); });
    eNameInput.addEventListener("focus", function () { if (eNameInput.value.trim().length >= 3) renderSuggestions(eNameInput.value); });
    eNameInput.addEventListener("blur", function () { setTimeout(hideSuggestions, 120); });
    document.getElementById("pickSavedBtn").addEventListener("click", openFoodPicker);
    document.getElementById("foodPickerCloseX").addEventListener("click", function () { closeOverlay("foodPickerOverlay"); });

    // entry action sheet
    document.getElementById("actionCancel").addEventListener("click", function () { closeOverlay("actionOverlay"); });
    document.getElementById("actionEdit").addEventListener("click", function () {
      closeOverlay("actionOverlay");
      openEntryForm(state.editingEntryId, null);
    });
    document.getElementById("actionDelete").addEventListener("click", function () {
      var id = state.editingEntryId;
      var idx = state.entries.findIndex(function (e) { return e.id === id; });
      if (idx === -1) return;
      var removed = state.entries.splice(idx, 1)[0];
      saveEntries();
      closeOverlay("actionOverlay");
      renderAll();
      showToast("Entry deleted", function () {
        state.entries.splice(idx, 0, removed);
        saveEntries();
        renderAll();
      });
    });

    // food form
    buildIconPicker();
    document.getElementById("foodFormCancel").addEventListener("click", closeFoodForm);
    document.getElementById("foodFormCloseX").addEventListener("click", closeFoodForm);
    document.getElementById("foodFormSave").addEventListener("click", saveFoodForm);
    document.getElementById("foodFormDelete").addEventListener("click", function () {
      var id = state.editingFoodId;
      closeFoodForm();
      confirmDialog("Delete this food?", "It'll be removed from your Foods list. Entries you've already logged with it are unaffected.", function () {
        var idx = state.foods.findIndex(function (f) { return f.id === id; });
        if (idx > -1) { state.foods.splice(idx, 1); saveFoods(); renderAll(); showToast("Food deleted"); }
      });
    });

    // quick log
    document.querySelectorAll(".quick-meal-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { quickLogTo(btn.getAttribute("data-meal")); });
    });
    document.getElementById("quickLogCancel").addEventListener("click", function () { closeOverlay("quickLogOverlay"); });

    // more page: profile + goal calculator
    document.querySelectorAll("#sexToggle .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.profileSexSel = btn.getAttribute("data-sex");
        setSeg("sexToggle", "data-sex", state.profileSexSel);
        updateCalculator(false);
      });
    });
    document.querySelectorAll("#goalTypeToggle .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.profileGoalSel = btn.getAttribute("data-goal");
        setSeg("goalTypeToggle", "data-goal", state.profileGoalSel);
        document.getElementById("goalTargetRow").style.display = state.profileGoalSel === "maintain" ? "none" : "flex";
        showGoalTargetError(null);
        updateCalculator(false);
      });
    });
    document.getElementById("calcGoalBtn").addEventListener("click", function () { updateCalculator(true); });
    document.getElementById("applyCalcBtn").addEventListener("click", applyPreviewToGoals);
    document.querySelectorAll("#calcTabToggle .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { setCalcTab(btn.getAttribute("data-calctab")); });
    });

    // live recalculation: any change to the profile/goal fields immediately
    // re-runs the calculator so the result (or error) is never stale.
    ["pAge", "pHeight", "pWeight", "pTargetWeight", "pTimeframe"].forEach(function (id) {
      document.getElementById(id).addEventListener("input", function () { updateCalculator(false); });
    });
    document.getElementById("pActivity").addEventListener("change", function () { updateCalculator(false); });

    // more page: weekly weigh-in
    document.getElementById("wiLogBtn").addEventListener("click", function () {
      var input = document.getElementById("wiWeight");
      logWeightEntry(input.value);
      input.value = "";
    });

    // more page
    document.getElementById("saveGoalsBtn").addEventListener("click", function () {
      state.settings.calorieGoal = num(document.getElementById("goalCalories").value);
      state.settings.proteinGoal = num(document.getElementById("goalProtein").value);
      state.settings.carbsGoal = num(document.getElementById("goalCarbs").value);
      state.settings.fatGoal = num(document.getElementById("goalFat").value);
      saveSettings();
      renderAll();
      showToast("Goals saved");
    });
    document.querySelectorAll("#themeToggle .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.settings.theme = btn.getAttribute("data-theme");
        saveSettings();
        applyTheme();
        renderMore();
      });
    });
    document.getElementById("moreExportBtn").addEventListener("click", exportBackup);
    document.getElementById("moreImportBtn").addEventListener("click", function () { document.getElementById("importFile").click(); });
    document.getElementById("importFile").addEventListener("change", function (ev) {
      if (ev.target.files && ev.target.files[0]) importBackup(ev.target.files[0]);
      ev.target.value = "";
    });
    document.getElementById("moreResetBtn").addEventListener("click", function () {
      confirmDialog("Reset all data?", "This permanently deletes every entry, saved food, goal, profile, and weigh-in on this device. This can't be undone.", function () {
        localStorage.removeItem(LS_ENTRIES);
        localStorage.removeItem(LS_FOODS);
        localStorage.removeItem(LS_SETTINGS);
        localStorage.removeItem(LS_PROFILE);
        localStorage.removeItem(LS_WEIGHTS);
        location.reload();
      });
    });

    // settings: list navigation + back buttons
    document.querySelectorAll(".settings-list-item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-settings-target");
        if (target === "settings-calc") { setCalcTab("calculate"); }
        switchPage(target);
      });
    });
    document.querySelectorAll(".settings-back-btn").forEach(function (btn) {
      btn.addEventListener("click", function () { switchPage(btn.getAttribute("data-back")); });
    });

    // settings: text size
    document.querySelectorAll("#textSizeToggle .seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.settings.textSize = btn.getAttribute("data-textsize");
        saveSettings();
        applyTextSize();
        renderMore();
      });
    });

    // close overlays by tapping backdrop
    document.querySelectorAll(".overlay").forEach(function (ov) {
      ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.classList.remove("show"); });
    });
  }

  function revealApp() {
    document.getElementById("bootSkeleton").style.display = "none";
    document.getElementById("appContent").classList.remove("app-content-hidden");
  }

  function init() {
    load();
    applyTheme();
    applyTextSize();
    wireEvents();
    setCalcTab(state.activeCalcTab);
    renderAll();
    revealApp();

    if ("serviceWorker" in navigator) {
      // no service worker file shipped by default; placeholder for future offline caching
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
