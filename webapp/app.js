/* Контроль дел — Telegram Mini App */
(() => {
  "use strict";
  const tg = window.Telegram && window.Telegram.WebApp;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------------- icons ----------------
  const P = {
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    tasks: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    arrow: '<path d="M7 17 17 7M7 7h10v10"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
    trash: '<path d="M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    snooze: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3 2 6M22 6l-3-3"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  };
  const ic = (n, cls = "") => `<svg viewBox="0 0 24 24" class="${cls}">${P[n]}</svg>`;

  // ---------------- consts ----------------
  const PRIO = { 1: "Важно", 2: "Обычно", 3: "Не срочно" };
  const PRIO_NAG = { 1: 15, 2: 30, 3: 120 };
  const REPEAT = { none: "Один раз", daily: "Каждый день", weekdays: "По будням", weekly: "Каждую неделю", monthly: "Каждый месяц" };
  const NAGS = [[5, "5 мин"], [15, "15 мин"], [30, "30 мин"], [60, "1 час"], [180, "3 часа"], [360, "6 часов"], [720, "12 часов"], [1440, "24 часа"], [0, "Один раз"]];
  const WD = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
  const MON = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
  const MON_G = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const MON_S = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  const ACCENTS = [["forest", "Лес", "#1e5a40"], ["ocean", "Океан", "#1f50c0"], ["plum", "Слива", "#5d2e91"], ["ember", "Янтарь", "#b5461c"]];
  const TABS = [["home", "Главная", "home"], ["tasks", "Задачи", "tasks"], ["calendar", "Календарь", "calendar"], ["analytics", "Аналитика", "chart"], ["settings", "Настройки", "settings"]];

  // ---------------- state ----------------
  let S = null;           // данные с сервера
  let fetchedAt = 0;
  let route = (location.hash || "#home").slice(1) || "home";
  let taskFilter = "all";
  let query = "";
  let calMonth = null;    // Date (1-е число)
  let calMode = localStorage.getItem("calMode") || "week"; // "week" | "month"
  let weekStart = null;   // Date — первый день показанной недели
  let suppressClick = false; // гасим «клик» сразу после перетаскивания
  let dragCleanup = null;
  let calSel = null;      // "YYYY-MM-DD"
  let animateNext = true;

  // ---------------- dates ----------------
  const D = (s) => { if (!s) return null; const [d, t = "00:00"] = s.split("T"); const [y, m, dd] = d.split("-").map(Number); const [h, mi] = t.split(":").map(Number); return new Date(y, m - 1, dd, h, mi); };
  const now = () => new Date(D(S.now).getTime() + (Date.now() - fetchedAt));
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const local = (d) => `${ymd(d)}T${hm(d)}`;
  const linkify = (s) => esc(s).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, (u) => `<a href="${u}" data-link="${u}" target="_blank" rel="noopener">${u.length > 60 ? u.slice(0, 57) + "…" : u}</a>`).replace(/\n/g, "<br>");
  const dayDiff = (a, b) => Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate())) / 864e5);
  function fmtDue(s) {
    const d = D(s); if (!d) return "Без срока";
    const diff = dayDiff(d, now());
    if (diff === 0) return `Сегодня, ${hm(d)}`;
    if (diff === 1) return `Завтра, ${hm(d)}`;
    if (diff === -1) return `Вчера, ${hm(d)}`;
    return `${WD[d.getDay()]}, ${d.getDate()} ${MON_S[d.getMonth()]} ${hm(d)}`;
  }
  function span(ms) {
    const m = Math.round(Math.abs(ms) / 6e4);
    if (m < 1) return "меньше минуты";
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    if (d) return `${d} д${h ? " " + h + " ч" : ""}`;
    if (h) return `${h} ч${mm ? " " + mm + " мин" : ""}`;
    return `${mm} мин`;
  }
  const isOver = (t) => t.status === "active" && t.due && D(t.due) < now();
  const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };

  // ---------------- api ----------------
  // Endpoints Telegram Serverless: tgcloud/endpoints/<name>.js.
  // В Telegram вызов идёт через Telegram.WebApp.Serverless.call (он сам передаёт initData),
  // вне Telegram (локальное демо) — обычный POST /api/<name>.
  function call(name, input = {}) {
    if (tg && tg.Serverless && tg.Serverless.call) {
      return new Promise((resolve, reject) => tg.Serverless.call(name, input, (err, result) => {
        if (!err) return resolve(result);
        const code = err.parameters && err.parameters.code;
        reject(new Error(code === "UNAUTHORIZED" ? "auth" : err.message || "Ошибка"));
      }));
    }
    return fetch(`/api/${name}`, { method: "POST", headers: { "Content-Type": "application/json", "X-Init-Data": (tg && tg.initData) || "" }, body: JSON.stringify(input) })
      .then(async (r) => {
        if (r.status === 401) throw new Error("auth");
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.ok === false) throw new Error(j.description || r.statusText);
        return "result" in j ? j.result : j;
      });
  }
  function api(path, body) {
    if (path === "/api/state") return call("state");
    if (path === "/api/settings") return call("saveSettings", body);
    if (path === "/api/tasks") return call("createTask", body);
    const m = /^\/api\/tasks\/(\d+)$/.exec(path);
    if (m) return call("taskOp", { id: +m[1], ...body });
    return Promise.reject(new Error("bad path " + path));
  }
  function apply(data) {
    S = data; fetchedAt = Date.now();
    document.documentElement.dataset.accent = S.user.accent || "forest";
    $("#meName").textContent = S.user.name || "Вы";
    $("#meTz").textContent = S.user.tz_label;
    $("#meAvatar").textContent = (S.user.name || "?").trim().charAt(0).toUpperCase();
    if (tg) { try { tg.setHeaderColor("#eef1ec"); tg.setBackgroundColor("#eef1ec"); } catch (e) { /* old clients */ } }
  }
  async function load() {
    try { apply(await api("/api/state")); render(); }
    catch (e) {
      $("#view").innerHTML = e.message === "auth"
        ? `<div class="lock card"><h2>🔒 Откройте через бота</h2><p class="muted">Это приложение работает внутри Telegram. Откройте его кнопкой «Задачи» в чате с ботом.</p></div>`
        : `<div class="lock card"><h2>Нет соединения</h2><p class="muted">${esc(e.message)}</p><button class="btn btn-primary" id="retry">Повторить</button></div>`;
      const r = $("#retry"); if (r) r.onclick = load;
    }
  }
  async function act(id, action, extra = {}) {
    try { apply(await api(`/api/tasks/${id}`, { action, ...extra })); animateNext = false; render(); return true; }
    catch (e) { toast("Ошибка: " + e.message); return false; }
  }

  // ---------------- ui helpers ----------------
  let toastTimer;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200); }
  const haptic = (k = "light") => { try { tg && tg.HapticFeedback && (k === "success" ? tg.HapticFeedback.notificationOccurred("success") : tg.HapticFeedback.impactOccurred(k)); } catch (e) { /* noop */ } };
  function confetti(x, y) {
    const colors = ["var(--accent)", "var(--accent-mid)", "#f5b82e", "#e5383b", "#4fae7c"];
    for (let i = 0; i < 22; i++) {
      const c = document.createElement("i"); c.className = "confetti";
      const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 90;
      c.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r - 40}px`;
      document.body.appendChild(c); setTimeout(() => c.remove(), 1000);
    }
  }
  function countUp(root) {
    root.querySelectorAll("[data-count]").forEach((el) => {
      const to = +el.dataset.count, suf = el.dataset.suffix || "";
      if (!animateNext || to === 0) { el.textContent = to + suf; return; }
      const t0 = performance.now(), dur = 900;
      const step = (t) => { const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + suf; if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  const stagger = (i) => `style="animation-delay:${animateNext ? i * 60 : 0}ms"`;

  // ---------------- navigation ----------------
  function nav() {
    $("#sideNav").innerHTML = TABS.map(([k, n, i]) => `<button data-go="${k}" class="${route === k ? "active" : ""}">${ic(i)}<span>${n}</span>${k === "tasks" && S && S.stats.overdue ? `<span class="badge">${S.stats.overdue}</span>` : ""}</button>`).join("");
    $("#tabbar").innerHTML = TABS.map(([k, n, i]) => `<button data-go="${k}" class="${route === k ? "active" : ""}">${ic(i)}<span>${n}</span></button>`).join("");
  }
  document.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) { e.preventDefault(); location.hash = go.dataset.go; }
  });
  window.addEventListener("hashchange", () => { route = location.hash.slice(1) || "home"; animateNext = true; render(); window.scrollTo({ top: 0 }); haptic(); });

  function render() {
    if (!S) return;
    nav();
    const v = $("#view");
    v.classList.toggle("no-anim", !animateNext);
    if (animateNext) { v.style.animation = "none"; void v.offsetWidth; v.style.animation = ""; }
    if (dragCleanup) dragCleanup();
    const views = { home: viewHome, tasks: viewTasks, calendar: viewCalendar, analytics: viewAnalytics, settings: viewSettings };
    (views[route] || viewHome)(v);
    countUp(v);
    animateNext = true;
  }

  // ---------------- derived ----------------
  const active = () => S.tasks.filter((t) => t.status === "active");
  const doneTasks = () => S.tasks.filter((t) => t.status === "done");
  const matches = (t) => !query || (t.title + " " + (t.note || "")).toLowerCase().includes(query);
  function dayCount(d) { return S.by_day[ymd(d)] || 0; }

  // ======================= HOME =======================
  function viewHome(v) {
    const n = now(), st = S.stats;
    const act_ = active().filter(matches);
    const todayEnd = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    const todayList = act_.filter((t) => t.due && D(t.due) < todayEnd).sort((a, b) => D(a.due) - D(b.due));
    const doing = act_.filter((t) => t.stage === "doing");
    const pendingToday = todayList.length;
    const doneToday = st.today;
    const pct = doneToday + pendingToday ? Math.round((100 * doneToday) / (doneToday + pendingToday)) : 0;
    const next = act_.filter((t) => t.due).sort((a, b) => D(a.due) - D(b.due))[0];
    const hello = n.getHours() < 5 ? "Доброй ночи" : n.getHours() < 12 ? "Доброе утро" : n.getHours() < 18 ? "Добрый день" : "Добрый вечер";

    // неделя
    const ws = S.user.week_start; // 1 — пн, 0 — вс
    const start = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() - ws + 7) % 7));
    const week = [...Array(7)].map((_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    const counts = week.map(dayCount);
    const max = Math.max(1, ...counts);
    const weekTotal = counts.reduce((a, b) => a + b, 0);

    v.innerHTML = `
      <div class="page-head">
        <div><h1>${hello}${S.user.name ? ", " + esc(S.user.name) : ""}!</h1><p>Планируй, выполняй и держи всё под контролем.</p></div>
        <div style="display:flex;gap:8px"><button class="btn btn-primary" id="addBtn">${ic("plus")} Задача</button></div>
      </div>
      ${S.scheduler && !S.scheduler.ok ? `<div class="card alert-card"><b>⚠️ Будильник не работает</b><span>${S.scheduler.last ? "Последний запуск: " + fmtDue(S.scheduler.last).toLowerCase() + "." : "Будильник ещё не запускался."} Напоминания по расписанию не приходят — проверьте воркер <code>notifyyy-cron</code> в Cloudflare (Cron <code>* * * * *</code> и секрет TGCLOUD_TOKEN).</span></div>` : ""}
      <div class="grid stats">
        ${statCard("Активные задачи", st.active, `${ic("zap")}`, `<i>↑</i> ${st.week} ${plural(st.week, "выполнена", "выполнено", "выполнено")} за неделю`, "hero", 0)}
        ${statCard("Выполнено", st.month, "", `<i>✓</i> за 30 дней · всего ${st.total}`, "", 1)}
        ${statCard("В работе", st.doing, "", `<i>▶</i> задачи в процессе`, "", 2)}
        ${statCard("Просрочено", st.overdue, "", st.overdue ? `<i style="background:var(--red-soft);color:var(--red)">!</i> требуют внимания` : `<i>✓</i> всё под контролем`, st.overdue ? "alert" : "", 3)}
      </div>
      <div class="grid dash">
        <div class="card" ${stagger(4)}>
          <div class="card-head"><h3>Активность за неделю</h3><span class="card-sub">${weekTotal} ${plural(weekTotal, "задача", "задачи", "задач")}</span></div>
          <div class="bars">${week.map((d, i) => {
            const c = counts[i], isT = ymd(d) === ymd(n);
            const cls = c === 0 ? "zero" : c === max ? "max" : "";
            return `<div class="bar-col ${isT ? "today" : ""}"><div class="bar ${cls}" data-h="${c ? Math.max(14, (100 * c) / max) : 22}">${c === max && c ? `<span class="bar-tip">${c}</span>` : ""}</div><span class="bar-day">${WD[d.getDay()]}</span></div>`;
          }).join("")}</div>
        </div>
        <div class="card" ${stagger(5)}>
          <div class="card-head"><h3>Ближайшее напоминание</h3>${ic("bell")}</div>
          ${next ? `
            <div class="next-title">${esc(next.title)}</div>
            <div class="next-meta">
              <span>${ic("clock")} ${fmtDue(next.due)}</span>
              <span class="${isOver(next) ? "over" : ""}" style="${isOver(next) ? "color:var(--red);font-weight:700" : ""}">${isOver(next) ? "просрочено на " + span(n - D(next.due)) : "через " + span(D(next.due) - n)}</span>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn btn-primary" style="flex:1" data-done="${next.id}">${ic("check")} Выполнено</button>
              <button class="btn btn-ghost" data-open="${next.id}">Открыть</button>
            </div>` : `<div class="empty"><b>Нет напоминаний</b>Добавь задачу со сроком — и я напомню.</div>`}
        </div>
        <div class="card" ${stagger(6)}>
          <div class="card-head"><h3>Задачи на сегодня</h3><button class="icon-btn" data-go="tasks">${ic("plus")}</button></div>
          <div class="mini-list">${todayList.length ? todayList.slice(0, 6).map(miniItem).join("") : `<div class="empty"><b>На сегодня всё 🎉</b>Свободный день или время добавить новую задачу.</div>`}</div>
        </div>
        <div class="card" ${stagger(7)}>
          <div class="card-head"><h3>Прогресс дня</h3><span class="card-sub">${doneToday}/${doneToday + pendingToday}</span></div>
          <div class="gauge-wrap">${gauge(pct)}
            <div class="gauge-val"><b data-count="${pct}" data-suffix="%">0%</b><span>задач закрыто</span></div>
            <div class="legend"><span><i style="background:var(--accent)"></i>Выполнено</span><span><i style="background:var(--accent-mid)"></i>В работе · ${doing.length}</span><span><i style="background:#dfe5dd"></i>Ожидает</span></div>
          </div>
        </div>
        <div class="card tracker" ${stagger(8)}>
          <h3>Фокус-таймер</h3>
          <div class="tracker-time" id="trackTime">00<span class="colon">:</span>00<span class="colon">:</span>00</div>
          <div class="tracker-btns">
            <button class="play" id="trackPlay" aria-label="Старт/пауза"></button>
            <button class="stop" id="trackStop" aria-label="Стоп">${ic("stop")}</button>
            <div class="tracker-sub">Сегодня в фокусе<b id="trackToday">0 мин</b></div>
          </div>
        </div>
        <div class="card" ${stagger(9)}>
          <div class="card-head"><h3>Серия</h3>${ic("flame")}</div>
          <div style="display:flex;align-items:baseline;gap:8px"><span class="stat-value" data-count="${st.streak}">0</span><span class="muted">${plural(st.streak, "день", "дня", "дней")} подряд</span></div>
          <div class="hint">Рекорд: ${st.best_streak} · В срок: ${st.on_time == null ? "—" : st.on_time + "%"}</div>
          <div class="progress" style="margin-top:14px"><i style="width:0" data-w="${Math.min(100, st.best_streak ? (100 * st.streak) / st.best_streak : 0)}"></i></div>
        </div>
      </div>`;
    $("#addBtn").onclick = () => openTask();
    requestAnimationFrame(() => {
      v.querySelectorAll(".bar").forEach((b) => (b.style.height = b.dataset.h + "%"));
      v.querySelectorAll("[data-w]").forEach((b) => (b.style.width = b.dataset.w + "%"));
      const g = v.querySelector(".gauge .fg"); if (g) g.style.strokeDashoffset = g.dataset.off;
    });
    tracker();
  }
  function statCard(label, value, _icon, foot, cls, i) {
    const go = { "Активные задачи": "tasks", "Выполнено": "analytics", "В работе": "tasks", "Просрочено": "tasks" }[label];
    return `<div class="card stat ${cls}" ${stagger(i)}><span class="stat-label">${label}</span><button class="icon-btn" data-go="${go}">${ic("arrow")}</button><div class="stat-value" data-count="${value}">0</div><div class="stat-foot">${foot}</div></div>`;
  }
  function miniItem(t) {
    const icon = t.repeat !== "none" ? "repeat" : t.priority === 1 ? "flag" : t.stage === "doing" ? "zap" : "clock";
    const over = isOver(t);
    return `<div class="mini-item"><span class="mini-ico p${t.priority}">${ic(icon)}</span>
      <button class="mini-body" data-open="${t.id}" style="text-align:left"><b>${esc(t.title)}</b><span class="${over ? "over" : ""}">${over ? "Просрочено · " : ""}${fmtDue(t.due)}</span></button>
      <button class="check" data-done="${t.id}" aria-label="Выполнено">${ic("check")}</button></div>`;
  }
  function gauge(pct) {
    const len = Math.PI * 80;
    return `<svg class="gauge" viewBox="0 0 200 110">
      <defs><pattern id="hatch" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#f1f4ef"/><line x1="0" y1="0" x2="0" y2="6" stroke="#dbe2d8" stroke-width="3"/></pattern></defs>
      <path d="M20 100 A80 80 0 0 1 180 100" stroke="url(#hatch)" stroke-width="22" fill="none" stroke-linecap="round"/>
      <path class="fg" d="M20 100 A80 80 0 0 1 180 100" stroke="var(--accent)" stroke-width="22" fill="none" stroke-linecap="round" stroke-dasharray="${len}" stroke-dashoffset="${len}" data-off="${len * (1 - pct / 100)}" ${pct === 0 ? 'stroke-opacity="0"' : ""}/>
    </svg>`;
  }

  // ---- фокус-таймер (локально в браузере) ----
  let trackInt;
  function tracker() {
    clearInterval(trackInt);
    const key = "focus-timer", dayKey = "focus-" + ymd(new Date());
    const get = () => JSON.parse(localStorage.getItem(key) || '{"acc":0,"start":0}');
    const set = (o) => localStorage.setItem(key, JSON.stringify(o));
    const elapsed = (o) => o.acc + (o.start ? Date.now() - o.start : 0);
    const draw = () => {
      const o = get(), s = Math.floor(elapsed(o) / 1000);
      const el = $("#trackTime"); if (!el) return clearInterval(trackInt);
      el.innerHTML = `${pad(Math.floor(s / 3600))}<span class="colon">:</span>${pad(Math.floor((s % 3600) / 60))}<span class="colon">:</span>${pad(s % 60)}`;
      $("#trackPlay").innerHTML = ic(o.start ? "pause" : "play");
      const today = +(localStorage.getItem(dayKey) || 0) + (o.start || o.acc ? elapsed(o) : 0);
      $("#trackToday").textContent = span(today) === "меньше минуты" ? "0 мин" : span(today);
    };
    $("#trackPlay").onclick = () => { const o = get(); if (o.start) { o.acc += Date.now() - o.start; o.start = 0; } else o.start = Date.now(); set(o); draw(); haptic("medium"); };
    $("#trackStop").onclick = () => {
      const o = get(), ms = elapsed(o); if (!ms) return;
      localStorage.setItem(dayKey, String(+(localStorage.getItem(dayKey) || 0) + ms));
      set({ acc: 0, start: 0 }); draw(); haptic("success"); toast(`Фокус: ${span(ms)} записано 💪`);
    };
    draw(); trackInt = setInterval(draw, 1000);
  }

  // ======================= TASKS (kanban) =======================
  function viewTasks(v) {
    const n = now();
    const todayEnd = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    const f = {
      all: () => true, important: (t) => t.priority === 1, today: (t) => t.due && D(t.due) < todayEnd,
      overdue: (t) => isOver(t), repeat: (t) => t.repeat !== "none", nodue: (t) => !t.due,
    }[taskFilter];
    const list = S.tasks.filter((t) => matches(t) && f(t));
    const cols = [
      ["todo", "К выполнению", "#9aa49b", list.filter((t) => t.status === "active" && t.stage !== "doing")],
      ["doing", "В работе", "var(--amber)", list.filter((t) => t.status === "active" && t.stage === "doing")],
      ["done", "Готово", "var(--accent)", list.filter((t) => t.status === "done").sort((a, b) => D(b.done) - D(a.done)).slice(0, 25)],
    ];
    const filters = [["all", "Все"], ["today", "Сегодня"], ["overdue", `Просрочено${S.stats.overdue ? " · " + S.stats.overdue : ""}`], ["important", "Важные"], ["repeat", "Повторяющиеся"], ["nodue", "Без срока"]];
    v.innerHTML = `
      <div class="page-head"><div><h1>Задачи</h1><p>Перетащи карточку между колонками или нажми, чтобы открыть.</p></div>
        <button class="btn btn-primary" id="addBtn">${ic("plus")} Новая задача</button></div>
      <div class="filters">${filters.map(([k, nme]) => `<button data-filter="${k}" class="${taskFilter === k ? "on" : ""}">${nme}</button>`).join("")}</div>
      <div class="board">${cols.map(([k, name, color, items]) => `
        <div class="col" data-col="${k}">
          <div class="col-head"><span class="dot" style="background:${color}"></span>${name}<span class="count">${items.length}</span></div>
          <div class="col-list">${items.length ? items.map((t, i) => taskCard(t, i)).join("") : `<div class="empty">${k === "done" ? "Здесь появятся выполненные задачи" : "Пусто"}</div>`}</div>
        </div>`).join("")}</div>`;
    $("#addBtn").onclick = () => openTask();
    v.querySelectorAll("[data-filter]").forEach((b) => (b.onclick = () => { taskFilter = b.dataset.filter; animateNext = false; render(); haptic(); }));
    dnd(v);
  }
  function ckBadge(t) {
    const ck = t.checklist || [];
    if (!ck.length) return "";
    const d = ck.filter((x) => x.d).length;
    return `<span class="ck-badge ${d === ck.length ? "full" : ""}">${ic("check")} ${d}/${ck.length}</span>`;
  }
  function taskCard(t, i) {
    const over = isOver(t), done = t.status === "done";
    const total = t.nag ? Math.max(1, t.reminders) : 0;
    return `<div class="tcard ${done ? "done-card" : ""}" draggable="true" data-id="${t.id}" data-open="${t.id}" ${stagger(i)}>
      <div class="tcard-top"><span class="chip chip-${t.priority}">${PRIO[t.priority]}</span>${t.repeat !== "none" ? `<span class="chip chip-rep">${ic("repeat")} ${REPEAT[t.repeat]}</span>` : ""}${over ? `<span class="chip chip-over">Просрочено</span>` : ""}</div>
      <b>${esc(t.title)}</b>${t.note ? `<div class="note">${esc(t.note)}</div>` : ""}
      ${t.last_log ? `<div class="tlog">📝 ${esc(t.last_log.text)}</div>` : ""}
      <div class="tcard-foot">
        <span class="${over ? "over" : ""}">${ic(done ? "check" : "clock")} ${done ? "Готово " + fmtDue(t.done).toLowerCase() : fmtDue(t.due)}</span>
        ${ckBadge(t)}${done ? "" : `<span>${ic("bell")} ${t.reminders}</span><button class="check" data-done="${t.id}" aria-label="Выполнено">${ic("check")}</button>`}
      </div>
      ${!done && t.reminders > 0 ? `<div class="progress"><i style="width:${Math.min(100, total * 12)}%;background:${t.reminders > 3 ? "var(--red)" : "var(--accent-mid)"}"></i></div>` : ""}
    </div>`;
  }
  function dnd(v) {
    let dragId = null;
    v.querySelectorAll(".tcard").forEach((c) => {
      c.addEventListener("dragstart", (e) => { dragId = +c.dataset.id; c.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; });
      c.addEventListener("dragend", () => c.classList.remove("dragging"));
    });
    v.querySelectorAll(".col").forEach((col) => {
      col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("drop"); });
      col.addEventListener("dragleave", () => col.classList.remove("drop"));
      col.addEventListener("drop", async (e) => {
        e.preventDefault(); col.classList.remove("drop");
        const t = S.tasks.find((x) => x.id === dragId); if (!t) return;
        const to = col.dataset.col;
        if (to === "done" && t.status === "active") return doneTask(t.id, e);
        if (to !== "done" && t.status === "done") await act(t.id, "reopen");
        if (to !== "done" && t.stage !== to) await act(t.id, "update", { fields: { stage: to } });
      });
    });
  }

  // ======================= CALENDAR =======================
  function occurrences(t, from, to) {
    const out = [];
    if (!t.due) return out;
    let d = D(t.due);
    if (t.repeat === "none" || t.status !== "active") { if (d >= from && d < to) out.push(d); return out; }
    for (let i = 0; i < 400 && d < to; i++) {
      if (d >= from) out.push(new Date(d));
      if (t.repeat === "daily") d.setDate(d.getDate() + 1);
      else if (t.repeat === "weekdays") { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); }
      else if (t.repeat === "weekly") d.setDate(d.getDate() + 7);
      else if (t.repeat === "monthly") d.setMonth(d.getMonth() + 1);
      else break;
    }
    return out;
  }
  const modeToggle = () => `<div class="segmented cal-mode">${[["week", "Неделя"], ["month", "Месяц"]].map(([k, l]) => `<button data-calmode="${k}" class="${calMode === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
  function bindMode(v) {
    v.querySelectorAll("[data-calmode]").forEach((b) => (b.onclick = () => { calMode = b.dataset.calmode; localStorage.setItem("calMode", calMode); animateNext = false; render(); haptic(); }));
  }
  function viewCalendar(v) {
    if (calMode === "week") return viewWeek(v);
    const n = now();
    if (!calMonth) calMonth = new Date(n.getFullYear(), n.getMonth(), 1);
    if (!calSel) calSel = ymd(n);
    const ws = S.user.week_start;
    const first = new Date(calMonth);
    const gridStart = new Date(first.getFullYear(), first.getMonth(), 1 - ((first.getDay() - ws + 7) % 7));
    const gridEnd = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + 42);
    const byDay = {};
    const push = (k, it) => (byDay[k] = byDay[k] || []).push(it);
    active().filter(matches).forEach((t) => occurrences(t, gridStart, gridEnd).forEach((d) => push(ymd(d), { t, d, done: false })));
    S.history.forEach((h) => { const d = D(h.done); if (d >= gridStart && d < gridEnd && (!query || h.title.toLowerCase().includes(query))) push(ymd(d), { t: { title: h.title, priority: h.priority }, d, done: true }); });
    Object.values(byDay).forEach((a) => a.sort((x, y) => x.d - y.d));
    const dows = [...Array(7)].map((_, i) => WD[(i + ws) % 7]);
    const cells = [...Array(42)].map((_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
    const sel = D(calSel + "T00:00");
    const selItems = byDay[calSel] || [];
    const upcoming = active().filter((t) => t.due && D(t.due) >= n).sort((a, b) => D(a.due) - D(b.due)).slice(0, 5);

    v.innerHTML = `
      <div class="page-head"><div><h1>Календарь</h1><p>Сроки, повторы и выполненные задачи по дням.</p></div>
        <div class="head-actions">${modeToggle()}<button class="btn btn-ghost" id="todayBtn">${ic("calendar")} Сегодня</button></div></div>
      <div class="grid cal-wrap">
        <div class="card">
          <div class="card-head"><span class="cal-title">${MON[calMonth.getMonth()]} ${calMonth.getFullYear()}</span>
            <div class="cal-nav"><button class="icon-btn" id="prevM">${ic("left")}</button><button class="icon-btn" id="nextM">${ic("right")}</button></div></div>
          <div class="cal-grid">${dows.map((d) => `<div class="cal-dow">${d}</div>`).join("")}
            ${cells.map((d) => {
              const k = ymd(d), items = byDay[k] || [];
              const cls = [d.getMonth() !== calMonth.getMonth() ? "out" : "", k === ymd(n) ? "today" : "", k === calSel ? "sel" : ""].join(" ");
              return `<button class="cal-day ${cls}" data-day="${k}"><span class="num">${d.getDate()}</span>
                ${items.slice(0, 2).map((it) => `<span class="cal-pill ${it.done ? "donebg" : "p" + it.t.priority + "bg"}">${esc(it.t.title)}</span>`).join("")}
                ${items.length > 2 ? `<span class="cal-pill" style="color:var(--muted)">+${items.length - 2}</span>` : ""}
                <span class="cal-dots">${items.slice(0, 4).map((it) => `<i class="${it.done ? "dotd" : "dot" + it.t.priority}"></i>`).join("")}</span></button>`;
            }).join("")}
          </div>
        </div>
        <div class="grid" style="align-content:start">
          <div class="card">
            <div class="card-head"><div><div class="card-sub">${dayDiff(sel, n) === 0 ? "Сегодня" : WD[sel.getDay()]}</div><h3>${sel.getDate()} ${MON_G[sel.getMonth()]}</h3></div>
              <button class="icon-btn" id="addDay">${ic("plus")}</button></div>
            ${selItems.length ? selItems.map((it) => `<button class="agenda-item ${it.done ? "done-it" : ""}" ${it.t.id && !it.done ? `data-open="${it.t.id}"` : ""}>
                <span class="agenda-time">${hm(it.d)}</span><span class="mini-body"><b>${esc(it.t.title)}</b><span>${it.done ? "Выполнено ✓" : PRIO[it.t.priority] + (it.t.repeat && it.t.repeat !== "none" ? " · " + REPEAT[it.t.repeat].toLowerCase() : "")}</span></span>
                ${it.done ? "" : `<span class="chip chip-${it.t.priority}">●</span>`}</button>`).join("") : `<div class="empty"><b>Свободный день</b>Нажми +, чтобы запланировать.</div>`}
          </div>
          <div class="card">
            <div class="card-head"><h3>Скоро</h3><span class="card-sub">${upcoming.length}</span></div>
            <div class="mini-list">${upcoming.length ? upcoming.map(miniItem).join("") : `<div class="empty">Ничего не запланировано</div>`}</div>
          </div>
        </div>
      </div>`;
    $("#prevM").onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); animateNext = false; render(); };
    $("#nextM").onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); animateNext = false; render(); };
    $("#todayBtn").onclick = () => { calMonth = new Date(n.getFullYear(), n.getMonth(), 1); calSel = ymd(n); animateNext = false; render(); };
    $("#addDay").onclick = () => { const d = D(calSel + "T" + (dayDiff(sel, n) === 0 ? hm(new Date(n.getTime() + 36e5)) : "09:00")); openTask(null, d); };
    bindMode(v);
    v.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => { calSel = b.dataset.day; const d = D(calSel + "T00:00"); if (d.getMonth() !== calMonth.getMonth()) calMonth = new Date(d.getFullYear(), d.getMonth(), 1); animateNext = false; render(); haptic(); }));
  }

  // ======================= НЕДЕЛЯ =======================
  function viewWeek(v) {
    const n = now();
    if (!weekStart) { const ws = S.user.week_start; weekStart = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() - ws + 7) % 7)); }
    const ws = weekStart, we = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 7);
    const days = [...Array(7)].map((_, i) => new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i));
    const todayStart = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    const act_ = active().filter(matches);
    const byDay = {};
    const push = (k, it) => (byDay[k] = byDay[k] || []).push(it);
    // у повторяющейся задачи переносится только ближайший срок; следующие повторы — бледные
    act_.forEach((t) => occurrences(t, ws, we).forEach((d) => push(ymd(d), { t, d, main: ymd(d) === ymd(D(t.due)) })));
    S.history.forEach((h) => { const d = D(h.done); if (d >= ws && d < we && (!query || h.title.toLowerCase().includes(query))) push(ymd(d), { t: { title: h.title, priority: h.priority }, d, done: true }); });
    Object.values(byDay).forEach((a) => a.sort((x, y) => x.d - y.d));
    const overdue = act_.filter((t) => t.due && D(t.due) < todayStart && !(D(t.due) >= ws && D(t.due) < we)).sort((a, b) => D(a.due) - D(b.due));
    const nodue = act_.filter((t) => !t.due);
    const last = days[6];
    const range = ws.getMonth() === last.getMonth() ? `${ws.getDate()}–${last.getDate()} ${MON_G[last.getMonth()]}` : `${ws.getDate()} ${MON_G[ws.getMonth()]} – ${last.getDate()} ${MON_G[last.getMonth()]}`;
    const item = (it) => {
      const t = it.t, over = !it.done && t.due && D(t.due) < n;
      const drag = !it.done && it.main !== false && t.id;
      const ck = t.checklist || [];
      return `<div class="wk-item p${t.priority} ${it.done ? "done" : ""} ${over ? "over" : ""} ${it.main === false ? "occ" : ""}" ${drag ? `data-drag="${t.id}"` : ""} ${t.id && !it.done ? `data-open="${t.id}"` : ""}>
        <span class="wk-time">${it.done ? "✓" : it.d ? (over && dayDiff(it.d, n) < 0 && it.inWeek === false ? fmtDue(t.due) : hm(it.d)) : ""}</span>
        <span class="wk-title">${esc(t.title)}</span>
        ${t.repeat && t.repeat !== "none" && !it.done ? `<span class="wk-meta">${ic("repeat")}</span>` : ""}${ck.length && !it.done ? `<span class="wk-meta">☑ ${ck.filter((x) => x.d).length}/${ck.length}</span>` : ""}</div>`;
    };
    v.innerHTML = `
      <div class="page-head"><div><h1>Календарь</h1><p>Перетащи задачу на другой день, чтобы перенести. На телефоне — удержи задачу и тяни.</p></div>
        <div class="head-actions">${modeToggle()}<button class="btn btn-ghost" id="todayBtn">${ic("calendar")} Сегодня</button></div></div>
      <div class="card wk-card">
        <div class="card-head"><span class="cal-title">${range}</span>
          <div class="cal-nav"><button class="icon-btn" id="prevW">${ic("left")}</button><button class="icon-btn" id="nextW">${ic("right")}</button></div></div>
        <div class="wk-tray">
          ${overdue.length ? `<div class="wk-zone over-zone"><div class="wk-zone-h">🚨 Просрочено · ${overdue.length}</div><div class="wk-list">${overdue.map((t) => item({ t, d: D(t.due), inWeek: false })).join("")}</div></div>` : ""}
          <div class="wk-zone" data-drop="none"><div class="wk-zone-h">♾ Без срока · ${nodue.length}</div><div class="wk-list">${nodue.length ? nodue.map((t) => item({ t, d: null })).join("") : `<div class="wk-empty">Перетащи сюда, чтобы убрать срок</div>`}</div></div>
        </div>
        <div class="wk-grid">${days.map((d) => {
          const k = ymd(d), items = byDay[k] || [];
          const cls = [k === ymd(n) ? "today" : "", d < todayStart ? "past" : ""].join(" ");
          return `<div class="wk-day ${cls}" data-drop="${k}">
            <div class="wk-day-h"><span>${WD[d.getDay()]}</span><b>${d.getDate()}</b>${k === ymd(n) ? `<em>сегодня</em>` : ""}<button class="wk-add" data-addday="${k}" aria-label="Добавить">${ic("plus")}</button></div>
            <div class="wk-list">${items.length ? items.map(item).join("") : `<div class="wk-empty">—</div>`}</div></div>`;
        }).join("")}</div>
      </div>`;
    bindMode(v);
    $("#prevW").onclick = () => { weekStart = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() - 7); animateNext = false; render(); haptic(); };
    $("#nextW").onclick = () => { weekStart = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + 7); animateNext = false; render(); haptic(); };
    $("#todayBtn").onclick = () => { weekStart = null; animateNext = false; render(); };
    v.querySelectorAll("[data-addday]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); openTask(null, D(b.dataset.addday + "T10:00")); }));
    enableDrag(v, moveTask);
  }

  /** Перенос задачи на день (YYYY-MM-DD) с сохранением времени или «none» — убрать срок. */
  async function moveTask(id, target) {
    const t = S.tasks.find((x) => x.id === id);
    if (!t) return;
    let due = null;
    if (target !== "none") {
      const n = now();
      let time = t.due ? hm(D(t.due)) : "10:00";
      if (target === ymd(n) && D(`${target}T${time}`) <= n) {
        const x = new Date(Math.ceil((n.getTime() + 36e5) / 18e5) * 18e5); // через час, по получасам
        if (ymd(x) === target) time = hm(x); else time = "23:30";
      }
      due = `${target}T${time}`;
      if (t.due === due) return;
    } else if (!t.due) return;
    const old = { due: t.due };
    t.due = due; animateNext = false; render(); // сразу показываем новое место
    try {
      apply(await api(`/api/tasks/${id}`, { action: "update", fields: { due } }));
      animateNext = false; render(); haptic("success");
      toast(due ? `Перенесено: ${fmtDue(due).toLowerCase()}` : "Срок убран");
    } catch (e) { t.due = old.due; animateNext = false; render(); toast("Ошибка: " + e.message); }
  }

  /**
   * Перетаскивание карточек [data-drag] на зоны [data-drop].
   * Мышь — сразу после сдвига; палец — после удержания ~0.4 с (обычный свайп остаётся прокруткой).
   */
  function enableDrag(root, onDrop) {
    let s = null;
    const zoneAt = (x, y) => { const el = document.elementFromPoint(x, y); return el ? el.closest("[data-drop]") : null; };
    const hi = (z) => { root.querySelectorAll("[data-drop].drop").forEach((q) => q !== z && q.classList.remove("drop")); if (z) z.classList.add("drop"); };
    const place = () => {
      s.ghost.style.transform = `translate(${s.x - s.dx}px, ${s.y - s.dy}px) rotate(2deg)`;
      s.zone = zoneAt(s.x, s.y); hi(s.zone);
    };
    const loop = () => {
      if (!s || !s.active) return;
      const edge = 80;
      if (s.y < edge) window.scrollBy(0, -12); else if (s.y > innerHeight - edge - 60) window.scrollBy(0, 12);
      place();
      s.raf = requestAnimationFrame(loop);
    };
    const begin = () => {
      const r = s.el.getBoundingClientRect();
      s.active = true; s.dx = s.x - r.left; s.dy = s.y - r.top;
      const g = s.el.cloneNode(true);
      g.classList.add("drag-ghost"); g.style.width = r.width + "px";
      document.body.appendChild(g); s.ghost = g; s.el.classList.add("dragging");
      try { if (tg && tg.disableVerticalSwipes) tg.disableVerticalSwipes(); } catch (e) { /* старый клиент */ }
      haptic("medium"); place(); s.raf = requestAnimationFrame(loop);
    };
    const finish = (drop) => {
      if (!s) return;
      clearTimeout(s.timer);
      const st = s; s = null;
      if (!st.active) return;
      cancelAnimationFrame(st.raf); st.ghost.remove(); st.el.classList.remove("dragging"); hi(null);
      try { if (tg && tg.enableVerticalSwipes) tg.enableVerticalSwipes(); } catch (e) { /* старый клиент */ }
      suppressClick = true; setTimeout(() => (suppressClick = false), 400);
      if (drop && st.zone) onDrop(st.id, st.zone.dataset.drop);
    };
    const start = (e, x, y, touch) => {
      const card = e.target.closest("[data-drag]");
      if (!card || !root.contains(card) || e.target.closest("button")) return;
      s = { id: +card.dataset.drag, el: card, x, y, sx: x, sy: y, touch, active: false };
      if (touch) s.timer = setTimeout(() => { if (s && !s.active) begin(); }, 420);
    };
    const moveTo = (x, y, e) => {
      if (!s) return;
      if (s.active) { if (e && e.cancelable) e.preventDefault(); s.x = x; s.y = y; place(); return; }
      const dist = Math.hypot(x - s.sx, y - s.sy);
      if (s.touch) { if (dist > 10) { clearTimeout(s.timer); s = null; } } // палец поехал — это прокрутка
      else if (dist > 6) { s.x = x; s.y = y; begin(); }
    };
    const onMouseDown = (e) => { if (e.button === 0) start(e, e.clientX, e.clientY, false); };
    const onMouseMove = (e) => moveTo(e.clientX, e.clientY, e);
    const onMouseUp = () => finish(true);
    const onTouchStart = (e) => { if (e.touches.length === 1) start(e, e.touches[0].clientX, e.touches[0].clientY, true); };
    const onTouchMove = (e) => { if (s) moveTo(e.touches[0].clientX, e.touches[0].clientY, e); };
    const onTouchEnd = () => finish(true);
    const onTouchCancel = () => finish(false);
    const onCtx = (e) => { if (s) e.preventDefault(); };
    root.addEventListener("mousedown", onMouseDown);
    root.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("contextmenu", onCtx);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchCancel);
    dragCleanup = () => {
      finish(false);
      root.removeEventListener("mousedown", onMouseDown);
      root.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("contextmenu", onCtx);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
      dragCleanup = null;
    };
  }

  // ======================= ANALYTICS =======================
  function viewAnalytics(v) {
    const n = now(), st = S.stats;
    const days = (from, cnt) => [...Array(cnt)].map((_, i) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - from - (cnt - 1 - i)));
    const cur = days(0, 30), prev = days(30, 30);
    const curC = cur.map(dayCount), prevC = prev.map(dayCount);
    const sumC = curC.reduce((a, b) => a + b, 0), sumP = prevC.reduce((a, b) => a + b, 0);
    const delta = sumP ? Math.round((100 * (sumC - sumP)) / sumP) : null;
    const avg = (sumC / 30).toFixed(1).replace(".", ",");
    const bp = S.by_priority, bpT = bp[1] + bp[2] + bp[3];
    const top = Object.entries(S.history.reduce((a, h) => ((a[h.title] = (a[h.title] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]).slice(0, 5);

    v.innerHTML = `
      <div class="page-head"><div><h1>Аналитика</h1><p>Как ты справляешься с задачами — за последние 30 дней.</p></div></div>
      <div class="grid kpis">
        ${kpi("Выполнено", sumC, delta == null ? "за 30 дней" : `<span class="${delta >= 0 ? "up" : "down"}">${delta >= 0 ? "↑" : "↓"} ${Math.abs(delta)}%</span> к прошлому периоду`, curC, 0)}
        ${kpi("Вовремя", st.on_time == null ? 0 : st.on_time, "задач закрыто в срок", null, 1, "%")}
        ${kpi("Серия", st.streak, `${plural(st.streak, "день", "дня", "дней")} подряд · рекорд ${st.best_streak}`, null, 2)}
        ${kpi("В среднем", avg, "задач в день", null, 3, "", true)}
      </div>
      <div class="grid an-grid">
        <div class="card" ${stagger(4)}>
          <div class="card-head"><div><h3>Выполнение по дням</h3><div class="card-sub">Задачи в день за 30 дней в сравнении с прошлым периодом</div></div>
            <div class="chart-legend"><span><i></i>Сейчас</span><span><i class="dash"></i>Ранее</span></div></div>
          <div class="chart" id="chart"></div>
        </div>
        <div class="card" ${stagger(5)}>
          <div class="card-head"><h3>По приоритетам</h3><span class="card-sub">30 дней</span></div>
          <div class="donut-wrap">${donut([[bp[1], "var(--red)"], [bp[2], "#f0b429"], [bp[3], "var(--accent-mid)"]], bpT)}
            <div class="donut-legend">
              <div><i style="background:var(--red)"></i>Важные<b>${bp[1]}</b></div>
              <div><i style="background:#f0b429"></i>Обычные<b>${bp[2]}</b></div>
              <div><i style="background:var(--accent-mid)"></i>Не срочные<b>${bp[3]}</b></div>
            </div></div>
        </div>
        <div class="card" ${stagger(6)}>
          <div class="card-head"><h3>Активность</h3><span class="card-sub">16 недель</span></div>
          <div class="heat">${heat()}</div>
          <div class="legend" style="justify-content:flex-start">Меньше <span class="heat" style="display:inline-flex;grid-template-rows:none;gap:3px"><i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i></span> Больше</div>
        </div>
        <div class="card" ${stagger(7)}>
          <div class="card-head"><h3>Чаще всего выполняешь</h3></div>
          <div class="top-list">${top.length ? top.map(([t, c]) => `<div><span>${esc(t)}</span><b>${c}×</b></div>`).join("") : `<div class="empty">Пока нет данных</div>`}</div>
        </div>
      </div>`;
    areaChart($("#chart"), cur, curC, prevC);
    requestAnimationFrame(() => v.querySelectorAll(".donut .seg").forEach((c) => (c.style.strokeDasharray = c.dataset.da)));
  }
  function kpi(label, value, foot, spark, i, suffix = "", raw = false) {
    let sp = "";
    if (spark) {
      const mx = Math.max(1, ...spark), w = 100, h = 28;
      const pts = spark.map((c, j) => `${(j / (spark.length - 1)) * w},${h - (c / mx) * (h - 4) - 2}`).join(" ");
      sp = `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="var(--accent-mid)" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
    }
    return `<div class="card" ${stagger(i)}><div class="kpi-label">${label}</div><div class="kpi-value" ${raw ? "" : `data-count="${value}" data-suffix="${suffix}"`}>${raw ? value : 0}</div><div class="kpi-foot">${foot}</div>${sp}</div>`;
  }
  function donut(parts, total) {
    const r = 60, c = 2 * Math.PI * r;
    let off = 0;
    const segs = total ? parts.map(([v, col]) => {
      const len = (v / total) * c, s = `<circle class="seg" cx="80" cy="80" r="${r}" fill="none" stroke="${col}" stroke-width="20" stroke-dasharray="0 ${c}" data-da="${Math.max(0, len - 2)} ${c}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)" stroke-linecap="butt"/>`;
      off += len; return s;
    }).join("") : "";
    return `<svg class="donut" viewBox="0 0 160 160"><circle cx="80" cy="80" r="${r}" fill="none" stroke="#eef1ec" stroke-width="20"/>${segs}
      <text x="80" y="78" text-anchor="middle" font-size="26" font-weight="800" fill="var(--text)" font-family="inherit">${total}</text><text x="80" y="98" text-anchor="middle" font-size="11" fill="var(--muted)" font-family="inherit">${plural(total, "задача", "задачи", "задач")}</text></svg>`;
  }
  function heat() {
    const n = now(), ws = S.user.week_start, weeks = 16;
    const end = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - ((end.getDay() - ws + 7) % 7) - (weeks - 1) * 7);
    const out = [];
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (d > end) { out.push('<i style="visibility:hidden"></i>'); continue; }
      const c = dayCount(d), l = c === 0 ? "" : c === 1 ? "l1" : c <= 3 ? "l2" : c <= 5 ? "l3" : "l4";
      out.push(`<i class="${l}" title="${d.getDate()} ${MON_G[d.getMonth()]}: ${c}" style="animation-delay:${animateNext ? i * 4 : 0}ms"></i>`);
    }
    return out.join("");
  }
  function smooth(pts, maxY = 1e9) {
    if (pts.length < 2) return "";
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0]},${Math.min(c1[1], maxY)} ${c2[0]},${Math.min(c2[1], maxY)} ${p2[0]},${p2[1]}`;
    }
    return d;
  }
  function areaChart(el, dates, cur, prev) {
    const W = el.clientWidth || 600, H = 220, L = 26, R = 8, T = 10, B = 24;
    const mx = Math.max(4, ...cur, ...prev), step = Math.ceil(mx / 4);
    const top = step * 4;
    const x = (i) => L + (i / (cur.length - 1)) * (W - L - R);
    const y = (v) => T + (1 - v / top) * (H - T - B);
    const pc = cur.map((v, i) => [x(i), y(v)]), pp = prev.map((v, i) => [x(i), y(v)]);
    const line = smooth(pc, H - B);
    const grid = [0, 1, 2, 3, 4].map((k) => `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${y(k * step)}" y2="${y(k * step)}"/><text class="axis" x="${L - 8}" y="${y(k * step) + 3}" text-anchor="end">${k * step}</text>`).join("");
    const labels = [0, 7, 14, 21, 29].map((i) => `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${dates[i].getDate()} ${MON_S[dates[i].getMonth()]}</text>`).join("");
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent-mid)" stop-opacity=".45"/><stop offset="1" stop-color="var(--accent-mid)" stop-opacity="0"/></linearGradient></defs>
      ${grid}${labels}
      <path class="prev-line" d="${smooth(pp, H - B)}"/>
      <path class="area-fill" d="${line} L${x(cur.length - 1)},${y(0)} L${x(0)},${y(0)} Z" fill="url(#ag)"/>
      <path class="area-line" d="${line}"/>
      <line id="cx" y1="${T}" y2="${H - B}" stroke="var(--accent)" stroke-dasharray="3 3" opacity="0"/>
      <circle id="cd" r="5" fill="#fff" stroke="var(--accent)" stroke-width="2.5" opacity="0"/>
    </svg><div class="chart-tip" id="ctip"></div>`;
    const svg = el.querySelector("svg"), tip = $("#ctip"), cx = $("#cx"), cd = $("#cd");
    const move = (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(cur.length - 1, Math.round(((px - L) / (W - L - R)) * (cur.length - 1))));
      cx.setAttribute("x1", x(i)); cx.setAttribute("x2", x(i)); cx.setAttribute("opacity", 1);
      cd.setAttribute("cx", x(i)); cd.setAttribute("cy", y(cur[i])); cd.setAttribute("opacity", 1);
      tip.style.left = (x(i) / W) * 100 + "%"; tip.style.top = (y(cur[i]) / H) * 100 + "%"; tip.style.opacity = 1;
      tip.innerHTML = `${dates[i].getDate()} ${MON_G[dates[i].getMonth()]}<b>${cur[i]} ${plural(cur[i], "задача", "задачи", "задач")}</b>ранее: ${prev[i]}`;
    };
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerdown", move);
    svg.addEventListener("pointerleave", () => { tip.style.opacity = 0; cx.setAttribute("opacity", 0); cd.setAttribute("opacity", 0); });
  }

  // ======================= SETTINGS =======================
  function viewSettings(v) {
    const u = S.user;
    const timeRow = (key, label, sub) => `<div class="set-row"><label>${label}<span>${sub}</span></label>
      <div style="display:flex;gap:10px;align-items:center"><input type="time" class="field" data-time="${key}" value="${u[key] || ""}" ${u[key] ? "" : "disabled"}><button class="toggle ${u[key] ? "on" : ""}" data-toggle="${key}"></button></div></div>`;
    v.innerHTML = `
      <div class="page-head"><div><h1>Настройки</h1><p>Уведомления, часовой пояс и внешний вид.</p></div></div>
      <div class="grid settings">
        <div class="card" ${stagger(0)}>
          <div class="card-head"><h3>Уведомления</h3>${ic("bell")}</div>
          ${timeRow("morning", "☀️ Утренний план", "Список задач на день")}
          ${timeRow("evening", "🌙 Вечерний отчёт", "Итоги и контроль невыполненного")}
          <div class="set-row"><label>🔕 Тихие часы<span>Без повторных напоминаний</span></label>
            <div style="display:flex;gap:6px;align-items:center"><input type="time" class="field" data-time="quiet_start" value="${u.quiet_start || ""}" ${u.quiet_start ? "" : "disabled"}>—<input type="time" class="field" data-time="quiet_end" value="${u.quiet_end || ""}" ${u.quiet_start ? "" : "disabled"}><button class="toggle ${u.quiet_start ? "on" : ""}" data-toggle="quiet"></button></div></div>
        </div>
        <div class="card" ${stagger(1)}>
          <div class="card-head"><h3>Часовой пояс</h3></div>
          <div class="set-row"><label>Город<span>Сейчас: ${hm(now())}</span></label>
            <select class="field" id="tzSel">${S.timezones.map((z) => `<option value="${z.id}" ${z.id === u.tz ? "selected" : ""}>${esc(z.label)}</option>`).join("")}${S.timezones.some((z) => z.id === u.tz) ? "" : `<option selected value="${esc(u.tz)}">${esc(u.tz_label)}</option>`}</select></div>
        </div>
        <div class="card" ${stagger(2)}>
          <div class="card-head"><div><h3>Внешний вид</h3><div class="card-sub">Акцент перекрашивает всё приложение</div></div></div>
          <div class="set-row" style="display:block"><div class="card-sub" style="margin-bottom:8px;font-weight:700;letter-spacing:.04em">АКЦЕНТ</div>
            <div class="accents">${ACCENTS.map(([k, n, c]) => `<button class="accent-opt ${u.accent === k ? "on" : ""}" data-accent="${k}"><i style="background:${c}"></i>${n}</button>`).join("")}</div></div>
          <div class="set-row" style="display:block"><div class="card-sub" style="margin-bottom:8px;font-weight:700;letter-spacing:.04em">НЕДЕЛЯ НАЧИНАЕТСЯ С</div>
            <div class="segmented"><button data-ws="1" class="${u.week_start === 1 ? "on" : ""}">Понедельника</button><button data-ws="0" class="${u.week_start === 0 ? "on" : ""}">Воскресенья</button></div></div>
        </div>
      </div>`;
    const save = async (body, msg = "Сохранено ✓") => { try { apply(await api("/api/settings", body)); animateNext = false; render(); toast(msg); haptic("success"); } catch (e) { toast("Ошибка: " + e.message); } };
    v.querySelectorAll("[data-accent]").forEach((b) => (b.onclick = () => { document.documentElement.dataset.accent = b.dataset.accent; save({ accent: b.dataset.accent }, "Акцент обновлён ✓"); }));
    v.querySelectorAll("[data-ws]").forEach((b) => (b.onclick = () => save({ week_start: +b.dataset.ws })));
    $("#tzSel").onchange = (e) => save({ tz: e.target.value });
    v.querySelectorAll("[data-time]").forEach((inp) => (inp.onchange = () => { if (inp.value) save({ [inp.dataset.time]: inp.value }); }));
    v.querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = () => {
      const k = b.dataset.toggle, on = b.classList.contains("on");
      if (k === "quiet") save(on ? { quiet_start: null, quiet_end: null } : { quiet_start: "23:00", quiet_end: "08:00" });
      else save({ [k]: on ? null : k === "morning" ? "09:00" : "21:00" });
    }));
  }

  // ======================= TASK SHEET =======================
  function openSheet(html) {
    const sh = $("#sheet");
    sh.innerHTML = `<div class="sheet-grab"></div>${html}`;
    sh.classList.add("open"); $("#backdrop").classList.add("open");
    if (tg && tg.BackButton) { tg.BackButton.show(); tg.BackButton.onClick(closeSheet); }
    haptic();
  }
  function closeSheet() {
    $("#sheet").classList.remove("open"); $("#backdrop").classList.remove("open");
    if (tg && tg.BackButton) { tg.BackButton.offClick(closeSheet); tg.BackButton.hide(); }
  }
  $("#backdrop").onclick = closeSheet;

  function openTask(id = null, presetDate = null) {
    const t = id ? S.tasks.find((x) => x.id === id) : null;
    const n = now();
    const due = t ? D(t.due) : presetDate;
    const f = { ck: t ? (t.checklist || []).map((x) => ({ ...x })) : [], title: t ? t.title : "", note: t ? t.note || "" : "", priority: t ? t.priority : 2, repeat: t ? t.repeat : "none", nag: t ? t.nag : PRIO_NAG[2], stage: t ? t.stage : "todo", date: due ? ymd(due) : "", time: due ? hm(due) : "" };
    let nagTouched = !!t;
    const done = t && t.status === "done";
    const quick = [["+1ч", () => new Date(n.getTime() + 36e5)], ["+3ч", () => new Date(n.getTime() + 3 * 36e5)], ["Сегодня 18:00", () => new Date(n.getFullYear(), n.getMonth(), n.getDate(), 18, 0)], ["Завтра 9:00", () => new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 9, 0)], ["Без срока", () => null]];
    openSheet(`
      <h2>${t ? (done ? "Выполненная задача" : "Задача") : "Новая задача"}<button class="icon-btn" id="shClose">${ic("x")}</button></h2>
      ${t && !done ? `<div class="sheet-actions">
          <button class="btn btn-primary" id="shDone">${ic("check")} Готово</button>
          <button class="btn btn-soft" id="shSnooze">${ic("snooze")} +1 час</button>
          ${t.repeat !== "none" ? `<button class="btn btn-ghost" id="shSkip">⏭ Пропуск</button>` : `<button class="btn btn-ghost" id="shStage">${t.stage === "doing" ? "⏸ В очередь" : "▶ В работу"}</button>`}
        </div>` : ""}
      ${done ? `<button class="btn btn-soft btn-block" id="shReopen" style="margin-bottom:14px">↩️ Вернуть в работу</button>` : ""}
      <label class="form-row"><span>Что сделать</span><input class="field" id="fTitle" maxlength="200" placeholder="Например: Оплатить интернет завтра в 10:00" value="${esc(f.title)}"></label>
      ${t ? "" : `<div class="hint" style="margin:-8px 0 12px">Можно написать время прямо в тексте — я пойму.</div>`}
      <label class="form-row"><span>Заметка</span><textarea class="field" id="fNote" rows="2" placeholder="Подробности (необязательно)">${esc(f.note)}</textarea></label>
      <div class="form-row"><span>Подзадачи <em id="ckCount"></em></span>
        <div class="ck-list" id="ckList"></div>
        <div class="ck-add"><input class="field" id="ckInput" maxlength="120" placeholder="Добавить подзадачу"><button class="icon-btn" id="ckAdd" aria-label="Добавить">${ic("plus")}</button></div>
      </div>
      ${t ? `<div class="form-row"><span>Ход работы <em id="logCount"></em></span>
        <div class="log-add"><textarea class="field" id="logInput" rows="2" maxlength="1000" placeholder="Что сделано или выяснилось? Можно вставить ссылку"></textarea><button class="btn btn-soft" id="logAdd">Записать</button></div>
        <div class="log-list" id="logList"><div class="hint">Загрузка…</div></div></div>` : ""}
      <div class="form-row"><span>Срок и напоминание</span>
        <div class="row2"><input type="date" class="field" id="fDate" value="${f.date}"><input type="time" class="field" id="fTime" value="${f.time}"></div>
        <div class="quick">${quick.map(([l], i) => `<button data-q="${i}">${l}</button>`).join("")}</div></div>
      <div class="form-row"><span>Приоритет</span><div class="segmented" id="fPrio">${[1, 2, 3].map((p) => `<button data-v="${p}" class="${f.priority === p ? "on" : ""}">${["", "🔴", "🟡", "🟢"][p]} ${PRIO[p]}</button>`).join("")}</div></div>
      <div class="form-row"><span>Повтор</span><div class="quick" id="fRepeat">${Object.entries(REPEAT).map(([k, l]) => `<button data-v="${k}" class="${f.repeat === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
      <div class="form-row"><span>Напоминать, пока не выполню</span><div class="quick" id="fNag">${NAGS.map(([m, l]) => `<button data-v="${m}" class="${f.nag === m ? "on" : ""}">${m ? "каждые " + l : l}</button>`).join("")}</div></div>
      <div class="form-row"><span>Статус</span><div class="segmented" id="fStage"><button data-v="todo" class="${f.stage !== "doing" ? "on" : ""}">К выполнению</button><button data-v="doing" class="${f.stage === "doing" ? "on" : ""}">В работе</button></div></div>
      <button class="btn btn-primary btn-block" id="shSave">${t ? "Сохранить" : "Создать задачу"}</button>
      ${t ? `<button class="btn btn-danger btn-block" id="shDel" style="margin-top:8px">${ic("trash")} Удалить</button>` : ""}
    `);
    const sh = $("#sheet");
    const pick = (box, key, cast = (x) => x, after) => box.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { box.querySelectorAll("[data-v]").forEach((x) => x.classList.remove("on")); b.classList.add("on"); f[key] = cast(b.dataset.v); after && after(); haptic(); }));
    const syncNag = () => { $("#fNag").querySelectorAll("[data-v]").forEach((x) => x.classList.toggle("on", +x.dataset.v === f.nag)); };
    pick($("#fPrio"), "priority", Number, () => { if (!nagTouched) { f.nag = PRIO_NAG[f.priority]; syncNag(); } });
    pick($("#fRepeat"), "repeat");
    pick($("#fNag"), "nag", Number, () => (nagTouched = true));
    pick($("#fStage"), "stage");
    sh.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { const d = quick[+b.dataset.q][1](); $("#fDate").value = d ? ymd(d) : ""; $("#fTime").value = d ? hm(d) : ""; haptic(); }));
    $("#shClose").onclick = closeSheet;
    if (!t) setTimeout(() => $("#fTitle").focus(), 350);

    // подзадачи: у существующей задачи каждое изменение сохраняется сразу
    let ckSave = Promise.resolve();
    const persistCk = () => {
      if (!t || done) return;
      const list = f.ck.map((x) => ({ ...x }));
      ckSave = ckSave.then(() => api(`/api/tasks/${t.id}`, { action: "update", fields: { checklist: list } }))
        .then((d) => { apply(d); animateNext = false; render(); })
        .catch((e) => toast("Ошибка: " + e.message));
    };
    const renderCk = () => {
      const d = f.ck.filter((x) => x.d).length;
      $("#ckCount").textContent = f.ck.length ? `${d}/${f.ck.length}` : "";
      $("#ckList").innerHTML = f.ck.map((x, i) => `<div class="ck-item ${x.d ? "on" : ""}"><button class="ck-box" data-ck="${i}" aria-label="Отметить">${ic("check")}</button><span>${esc(x.t)}</span><button class="ck-del" data-ckdel="${i}" aria-label="Удалить">${ic("x")}</button></div>`).join("");
      $("#ckList").querySelectorAll("[data-ck]").forEach((b) => (b.onclick = () => {
        const x = f.ck[+b.dataset.ck]; x.d = x.d ? 0 : 1; renderCk(); persistCk();
        haptic(x.d && f.ck.every((y) => y.d) ? "success" : "light");
        if (x.d && f.ck.every((y) => y.d) && t && !done) toast("Все подзадачи готовы 🎉 Можно закрыть задачу");
      }));
      $("#ckList").querySelectorAll("[data-ckdel]").forEach((b) => (b.onclick = () => { f.ck.splice(+b.dataset.ckdel, 1); renderCk(); persistCk(); haptic(); }));
    };
    const addCk = () => {
      const lines = $("#ckInput").value.split(/\n/).map((x) => x.trim()).filter(Boolean);
      if (!lines.length) return;
      lines.forEach((x) => f.ck.push({ t: x.slice(0, 120), d: 0 }));
      $("#ckInput").value = ""; renderCk(); persistCk(); haptic();
    };
    $("#ckAdd").onclick = addCk;

    // ход работы (только у существующей задачи)
    let logOp = null;
    if (t) {
      const renderLog = (items) => {
        $("#logCount").textContent = items.length ? String(items.length) : "";
        $("#logList").innerHTML = items.length
          ? items.map((r) => `<div class="log-item"><div class="log-meta"><span>${fmtDue(r.at)}</span><button class="ck-del" data-logdel="${r.id}" aria-label="Удалить">${ic("x")}</button></div><div class="log-text">${linkify(r.text)}</div></div>`).join("")
          : `<div class="hint">Записей пока нет. Пиши, что сделано и что выяснилось — так легко вспомнить, на чём остановился.</div>`;
        $("#logList").querySelectorAll("[data-logdel]").forEach((b) => (b.onclick = async () => {
          const ok = await new Promise((res) => (tg && tg.showConfirm ? tg.showConfirm("Удалить запись?", res) : res(confirm("Удалить запись?"))));
          if (ok) logOp({ del: +b.dataset.logdel });
        }));
      };
      logOp = async (extra, changed = true) => {
        try {
          const r = await call("taskLog", { id: t.id, ...extra });
          if ($("#logList")) renderLog(r.items);
          const i = S.tasks.findIndex((x) => x.id === t.id);
          if (i >= 0) S.tasks[i] = { ...S.tasks[i], ...r.task };
          if (changed) { animateNext = false; render(); }
          return true;
        } catch (e) { toast("Ошибка: " + e.message); return false; }
      };
      $("#logAdd").onclick = async () => {
        const text = $("#logInput").value.trim();
        if (!text) { $("#logInput").focus(); return; }
        if (await logOp({ add: text })) { $("#logInput").value = ""; haptic("success"); toast("Записано 📝"); }
      };
      logOp({}, false);
    }
    $("#ckInput").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addCk(); } };
    renderCk();

    $("#shSave").onclick = async () => {
      const title = $("#fTitle").value.trim();
      if (!title) { $("#fTitle").focus(); toast("Напиши, что нужно сделать"); return; }
      const date = $("#fDate").value, time = $("#fTime").value;
      const dueS = date ? `${date}T${time || "09:00"}` : null;
      if ($("#ckInput").value.trim()) addCk();
      if (logOp && $("#logInput").value.trim()) await logOp({ add: $("#logInput").value.trim() }, false);
      const body = { title, note: $("#fNote").value, priority: f.priority, repeat: dueS ? f.repeat : "none", nag: f.nag, stage: f.stage, due: dueS, checklist: f.ck };
      await ckSave;
      try {
        if (t) apply(await api(`/api/tasks/${t.id}`, { action: "update", fields: body }));
        else apply(await api("/api/tasks", { ...body, smart: !dueS }));
        closeSheet(); animateNext = false; render(); haptic("success"); toast(t ? "Сохранено ✓" : "Задача создана — я напомню 🔔");
      } catch (e) { toast("Ошибка: " + e.message); }
    };
    if ($("#shDel")) $("#shDel").onclick = async () => {
      const ok = await new Promise((res) => (tg && tg.showConfirm ? tg.showConfirm("Удалить задачу?", res) : res(confirm("Удалить задачу?"))));
      if (ok && (await act(t.id, "delete"))) { closeSheet(); toast("Удалено"); }
    };
    if ($("#shDone")) $("#shDone").onclick = (e) => { closeSheet(); doneTask(t.id, e); };
    if ($("#shSnooze")) $("#shSnooze").onclick = async () => { if (await act(t.id, "snooze", { value: "60" })) { closeSheet(); toast("Напомню через час 😴"); } };
    if ($("#shSkip")) $("#shSkip").onclick = async () => { if (await act(t.id, "skip")) { closeSheet(); toast("Пропущено ⏭"); } };
    if ($("#shStage")) $("#shStage").onclick = async () => { if (await act(t.id, "update", { fields: { stage: t.stage === "doing" ? "todo" : "doing" } })) { closeSheet(); toast(t.stage === "doing" ? "Возвращено в очередь" : "Взято в работу ▶"); } };
    if ($("#shReopen")) $("#shReopen").onclick = async () => { if (await act(t.id, "reopen")) { closeSheet(); toast("Снова в работе ↩️"); } };
  }

  const PRAISE = ["Так держать! 💪", "Отлично! 🔥", "Минус одна задача 🎯", "Супер! ⭐️", "Вот это контроль 👏"];
  async function doneTask(id, e) {
    const el = e && e.target && e.target.closest && e.target.closest(".check");
    if (el) el.classList.add("on");
    const x = e && e.clientX ? e.clientX : innerWidth / 2, y = e && e.clientY ? e.clientY : innerHeight / 2;
    confetti(x, y); haptic("success");
    await new Promise((r) => setTimeout(r, el ? 280 : 0));
    if (await act(id, "done")) toast(PRAISE[Math.floor(Math.random() * PRAISE.length)]);
  }

  // глобальные клики по задачам
  document.addEventListener("click", (e) => {
    if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); return; }
    const a = e.target.closest("a[data-link]");
    if (a) { e.preventDefault(); e.stopPropagation(); if (tg && tg.openLink) tg.openLink(a.dataset.link); else window.open(a.dataset.link, "_blank"); return; }
    const d = e.target.closest("[data-done]");
    if (d) { e.stopPropagation(); e.preventDefault(); doneTask(+d.dataset.done, e); return; }
    const o = e.target.closest("[data-open]");
    if (o && !e.target.closest(".sheet")) { openTask(+o.dataset.open); }
  }, true);

  $("#fab").innerHTML = ic("plus");
  $(".side-card-icon").innerHTML = ic("bell");
  $("#fab").onclick = () => openTask();
  let searchT;
  $("#search").addEventListener("input", (e) => { clearTimeout(searchT); searchT = setTimeout(() => { query = e.target.value.trim().toLowerCase(); animateNext = false; render(); }, 200); });

  if (tg) { tg.ready(); tg.expand(); try { tg.disableVerticalSwipes && tg.disableVerticalSwipes(); } catch (e) { /* noop */ } }
  $("#view").innerHTML = `<div class="grid stats">${'<div class="skeleton"></div>'.repeat(4)}</div>`;
  load();
  setInterval(() => { if (S && !$("#sheet").classList.contains("open")) api("/api/state").then((d) => { apply(d); animateNext = false; render(); }).catch(() => {}); }, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && S) api("/api/state").then((d) => { apply(d); animateNext = false; render(); }).catch(() => {}); });
})();
