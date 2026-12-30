import "./style.css";
import { Replay } from "./replay";
import { card, defaults, teams, shapes, type Config } from "./teams";
import { Match } from "./game";
import { H, clamp } from "./physics";
import { bind, read, $ } from "./input";
import { Link, remote, apply, snapshot } from "./net";
import { init, sound } from "./audio";
import { compatible } from "./compat";
import type { engine, sceneFor } from "./view";
const ui = $("#ui"),
  hud = $("#hud");
let canvas = $<HTMLCanvasElement>("#world");
const cfg: Config = { ...defaults, ...JSON.parse(localStorage.strike || "{}") };
let profile = JSON.parse(
  localStorage.record || '{"games":0,"wins":0,"goals":0}',
);
let match: Match,
  renderer: Awaited<ReturnType<typeof engine>> | undefined,
  view: ReturnType<typeof sceneFor> | ReturnType<typeof compatible> | undefined;
let replay = new Replay();
let link: Link | undefined,
  me = 0,
  playing = false,
  paused = false,
  recorded = false;
const revision = "S11 · 3.0";
const errors: string[] = [];
function diagnose(phase: string, e: unknown) {
  const msg =
    phase + " — " + (e instanceof Error ? (e.stack ?? e.message) : String(e));
  console.warn(msg);
  errors.push(msg.slice(0, 800));
  if (errors.length > 6) errors.shift();
  try {
    localStorage.strikeErrors = JSON.stringify(errors);
  } catch {}
}
const save = () => (localStorage.strike = JSON.stringify(cfg));
const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  next: "M9 5l7 7-7 7",
  back: "M15 5l-7 7 7 7",
  team: "M3 5h18v14H3zM12 5v14M3 9h4v6H3m18-6h-4v6h4M12 9a3 3 0 1 0 .1 0",
  friends:
    "M8 12a4 4 0 1 0-.1 0M1 21v-2q0-4 7-4t7 4v2m0-17q7 4 0 8m3 3q5 0 5 6",
  train: "M12 3a9 9 0 1 0 .01 0M12 7a5 5 0 1 0 .01 0M12 12l9-9m-3 0v3h3",
  settings:
    "M3 6h5m4 0h9M3 12h11m4 0h3M3 18h4m4 0h10M10 4a2 2 0 1 0 .01 0M16 10a2 2 0 1 0 .01 0M9 16a2 2 0 1 0 .01 0",
  user: "M12 12a4.5 4.5 0 1 0-.1 0M4 21q0-6 8-6t8 6",
  cam: "M2 6h5l2-3h6l2 3h5v14H2zM12 9a4 4 0 1 0 .01 0",
  full: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
};
const icon = (n: keyof typeof paths) =>
  '<svg viewBox="0 0 24 24"><path d="' + paths[n] + '"/></svg>';
const btn = (id: string, label: string, cls = "") =>
  '<button id="' + id + '" class="' + cls + '">' + label + "</button>";
const on = (s: string, fn: () => void) => ($(s).onclick = fn);
function full() {
  if (document.fullscreenElement) document.exitFullscreen();
  else
    document.documentElement
      .requestFullscreen?.()
      .then(() => (screen.orientation as any).lock?.("landscape"))
      .catch(() => {});
}
function menu() {
  disposeGraphics();
  view = undefined;
  playing = false;
  paused = false;
  hud.hidden = true;
  link?.close();
  link = undefined;
  me = 0;
  ui.innerHTML = `<section class="home"><header><div class="brand"><i></i>STRIKE <em>11</em><small class="revision">3.0</small></div><nav>
 <button id="profile">${icon("user")} Профиль</button><button id="settings" aria-label="Настройки">${icon("settings")}</button><button id="full" aria-label="Во весь экран">${icon("full")}</button></nav></header>
 <div><div class="eyebrow">11 × 11 &nbsp; / &nbsp; против ИИ</div><h1>Быстрый<br>матч</h1>
 ${btn("play", "Играть " + icon("arrow"), "primary play")}</div>
 <div class="tiles">${(
   [
     ["friends", "С друзьями", "Сетевая игра 1 на 1"],
     ["train", "Тренировка", "Удары и дриблинг"],
     ["team", "Мой состав", shapes[cfg.formation] + " · " + teams[cfg.home][0]],
   ] as const
 )
   .map(([id, title, sub]) =>
     btn(
       id,
       icon(id) +
         "<span><b>" +
         title +
         "</b><small>" +
         sub +
         "</small></span>" +
         icon("next"),
     ),
   )
   .join("")}</div></section>`;
  on("#play", setup);
  on("#train", () => start(true));
  on("#team", () => squad(menu));
  on("#settings", settings);
  on("#full", full);
  on("#friends", friends);
  on("#profile", () =>
    panel(
      "Профиль",
      table(["Матчи", "Победы", "Голы"], Object.values(profile)),
    ),
  );
}
function panel(title: string, content: string, back = menu, footer = "") {
  ui.innerHTML =
    '<section class="panel"><header>' +
    btn("back", icon("back"), "back") +
    "<h2>" +
    title +
    "</h2></header>" +
    content +
    "<footer>" +
    footer +
    "</footer></section>";
  ui.scrollTop = 0;
  on("#back", back);
}
function table(names: string[], data: unknown[], other?: unknown[]) {
  return (
    "<div>" +
    names
      .map(
        (s, i) =>
          '<div class="stat"><b>' +
          data[i] +
          "</b>" +
          s +
          (other ? "<b>" + other[i] + "</b>" : "") +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
type Option = [keyof Config, string, (readonly (string | number)[])?];
function options(rows: Option[]) {
  return (
    '<div class="grid">' +
    rows
      .map(([id, title, items]) => {
        const v = cfg[id];
        const direct = typeof items?.[0] === "number";
        return (
          "<label>" +
          title +
          (items
            ? '<select data-key="' +
              id +
              '">' +
              items
                .map(
                  (s, i) =>
                    '<option value="' +
                    (direct ? s : i) +
                    '" ' +
                    (v === (direct ? s : i) ? "selected" : "") +
                    ">" +
                    s +
                    "</option>",
                )
                .join("") +
              "</select>"
            : typeof v === "boolean"
              ? '<input type="checkbox" data-key="' +
                id +
                '" ' +
                (v ? "checked" : "") +
                ">"
              : '<input type="range" data-key="' +
                id +
                '" min="' +
                (["hud", "zoom", "sensitivity"].includes(id) ? 60 : 0) +
                '" max="' +
                (["hud", "zoom", "sensitivity"].includes(id) ? 145 : 100) +
                '" value="' +
                v +
                '">') +
          "</label>"
        );
      })
      .join("") +
    "</div>"
  );
}
ui.onchange = (e) => {
  const el = e.target as HTMLInputElement,
    key = el.dataset.key;
  if (!key) return;
  Object.assign(cfg, {
    [key]: el.type === "checkbox" ? el.checked : +el.value,
  });
  if (cfg.home === cfg.away) {
    const other = key === "home" ? "away" : "home";
    cfg[other] = (cfg.home + 1) % teams.length;
    $<HTMLSelectElement>("[data-key=" + other + "]").value = String(cfg[other]);
  }
  save();
};
const cameras = [
  "Трансляция",
  "Динамическая",
  "Классика",
  "Высокая",
  "Низкая",
  "Широкая",
  "Тактика",
  "За игроком",
  "За воротами",
];
const tactic: Option[] = [
  ["formation", "Схема", shapes],
  ["width", "Ширина"],
  ["depth", "Глубина"],
  ["press", "Прессинг"],
];
function setup() {
  const clubs = teams.map((t) => t[0]);
  panel(
    "Быстрый матч",
    options([
      ["home", "Ваша команда", clubs],
      ["away", "Соперник", clubs],
      ["minutes", "Тайм, мин", Array.from({ length: 16 }, (_, i) => 5 + i)],
      [
        "level",
        "Сложность",
        ["Новичок", "Любитель", "Профи", "Эксперт", "Легенда"],
      ],
      [
        "weather",
        "Погода",
        [
          "Ясно",
          "Облачно",
          "Дождь",
          "Ливень",
          "Снег",
          "Туман",
          "Жара",
          "Ветер",
          "Холод",
        ],
      ],
      ["time", "Время", ["День", "Закат", "Ночь"]],
      ...tactic,
    ]),
    menu,
    btn("go", "Начать матч " + icon("arrow"), "primary") +
      btn("edit", "Состав"),
  );
  on("#go", () => start(false));
  on("#edit", () => squad(setup));
}
function settings() {
  panel(
    "Настройки",
    options([
      ["cam", "Камера", cameras],
      ["zoom", "Приближение"],
      ["height", "Высота камеры"],
      ["angle", "Наклон камеры"],
      ["offset", "Отступ кнопок"],
      ["raise", "Высота кнопок"],
      ["quality", "Детализация", ["Низкая", "Средняя", "Высокая"]],
      ["fps", "Лимит FPS", [30, 60, 90, 120, 144]],
      ["show", "Счётчик FPS"],
      ["volume", "Звук"],
      ["hud", "Размер кнопок"],
      ["opacity", "Видимость"],
      ["sensitivity", "Чувствительность"],
      ["auto", "Автосмена"],
      ["assist", "Помощь при пасах и ударах"],
      ["vibration", "Вибрация"],
    ]) +
      "<p>WASD или стрелки — движение. J / K / L — пас, разрез и удар. Shift — спринт. В защите — смена, подкат и отбор. Удерживайте для силы. Свайп по удару вверх — подсечка, вниз — точный, вправо — сильный, влево — финт. Свайп вверх по пасу — навес. Свайп по спринту — уход.</p>" +
      btn("diag", "Отчёт о запуске"),
  );
  on("#diag", () => {
    panel(
      "Диагностика",
      '<textarea id="report" readonly rows="14" style="max-width:100%"></textarea>',
      settings,
    );
    $<HTMLTextAreaElement>("#report").value = [
      revision,
      navigator.userAgent,
      JSON.stringify((window as any).strikeStats ?? {}, null, 2),
      ...JSON.parse(localStorage.strikeErrors || "[]"),
    ].join("\n");
  });
}
function squad(back: () => void) {
  let selected = -1;
  panel(
    "Мой состав",
    options(tactic) +
      '<div id="detail">Выберите двух игроков для перестановки</div><div id="list"></div>',
    back,
  );
  function draw() {
    const cards = cfg.order.map((n, i) => {
      const a = card(cfg.home, n);
      return btn(
        "p" + i,
        "<b>" +
          a.rating +
          " · " +
          a.role +
          "</b>" +
          a.name +
          "<small>№ " +
          (n + 1) +
          " · " +
          a.foot +
          " / " +
          a.weak +
          " ★</small>",
        "card " + (i === selected ? "selected" : ""),
      );
    });
    $("#list").innerHTML =
      '<div class="cards">' +
      cards.slice(0, 11).join("") +
      '</div><p>Запасные</p><div class="cards">' +
      cards.slice(11).join("") +
      "</div>";
    cards.forEach((_, i) =>
      on("#p" + i, () => {
        if (selected < 0) {
          selected = i;
          const a = card(cfg.home, cfg.order[i]);
          $("#detail").textContent =
            a.name +
            " • Скорость " +
            a.pace +
            " • Удар " +
            a.shot +
            " • Пас " +
            a.pass +
            " • Техника " +
            a.tech +
            " • Защита " +
            a.def +
            " • Сила " +
            a.power +
            " • Вратарь " +
            a.save;
        } else {
          const order = cfg.order;
          [order[i], order[selected]] = [order[selected], order[i]];
          selected = -1;
          save();
          $("#detail").textContent = "Состав сохранён";
        }
        draw();
      }),
    );
  }
  draw();
}
function friends() {
  const room = new Link();
  link = room;
  panel(
    "С друзьями",
    '<div class="row">' +
      btn("host", "Создать комнату", "primary") +
      '<input id="code" placeholder="Код комнаты" size="12">' +
      btn("join", "Войти") +
      '</div><div id="status">Хозяин выбирает параметры в быстром матче. Для кода нужен PeerJS Cloud.</div><details><summary>Ручное соединение WebRTC</summary><p>Создайте предложение и передайте его другу. Друг вставляет его и создаёт ответ. Вставьте ответ вместо предложения и нажмите ещё раз.</p><textarea id="sdp" rows="4"></textarea>' +
      btn("manual", "Создать / принять") +
      '</details><details><summary>Дополнительный TURN</summary><p>Введите параметры своего ретранслятора до соединения. Данные остаются в этой вкладке.</p><div class="grid"><input placeholder="turn:host:port" id="turn"><input placeholder="Логин" id="login"><input placeholder="Пароль" id="credential" type="password" autocomplete="off"></div></details>',
  );
  function relay() {
    const url = $<HTMLInputElement>("#turn").value.trim();
    if (/^turns?:/.test(url) && !room.rtc && !room.peer)
      room.config.iceServers = [
        { urls: "stun:stun.l.google.com:19302" },
        {
          urls: url,
          username: $<HTMLInputElement>("#login").value,
          credential: $<HTMLInputElement>("#credential").value,
        },
      ];
  }
  const field = $<HTMLInputElement>("#code"),
    area = $<HTMLTextAreaElement>("#sdp"),
    status = $("#status");
  field.value = location.hash.slice(1, 9);
  history.replaceState(null, "", location.pathname);
  room.status = (s) => {
    status.textContent = s;
    if (/^[0-9a-f]{8}$/.test(s)) {
      field.value = s;
      const a = document.createElement("input");
      a.value = location.href.split("#")[0] + "#" + s;
      a.onclick = () => a.select();
      status.append(" • Ссылка ", a);
    }
    if (playing && !room.connected && link === room) {
      stop();
      panel("Связь потеряна", "Вернитесь в меню для новой игры.");
    }
  };
  room.start = () => {
    if (room.host) {
      room.send({ config: cfg });
      start(false);
    }
  };
  room.receive = (v) => {
    if (room.host) {
      if (playing) remote(match, v);
      return;
    }
    if (v.config && !playing) {
      const c = v.config;
      if (
        !Array.isArray(c.order) ||
        c.order.length !== 18 ||
        !c.order.every(
          (v: number) => Number.isInteger(v) && v >= 0 && v < 18,
        ) ||
        ![
          "home",
          "away",
          "formation",
          "minutes",
          "weather",
          "time",
          "width",
          "depth",
          "press",
          "level",
        ].every((k) => Number.isInteger(c[k])) ||
        !teams[c.home] ||
        !teams[c.away] ||
        !shapes[c.formation]
      )
        return;
      const local = { ...cfg };
      for (const key of [
        "home",
        "away",
        "minutes",
        "weather",
        "time",
        "formation",
        "width",
        "depth",
        "press",
        "level",
        "order",
      ])
        Object.assign(local, { [key]: c[key] });
      start(false, local);
    } else if (playing && v.state) apply(match, v);
  };
  on("#host", () => {
    status.textContent = "Создаём…";
    relay();
    room.room();
  });
  on("#join", () => {
    if (/^[a-f0-9]{8}$/.test(field.value)) {
      status.textContent = "Подключение…";
      relay();
      room.room(field.value);
    }
  });
  on("#manual", async () => {
    try {
      status.textContent = "Поиск маршрута…";
      relay();
      area.value = await room.manual(area.value.trim());
      area.select();
      if (!room.connected)
        status.textContent = !area.value
          ? "Подключение…"
          : area.value.includes("a=candidate:")
            ? "Передайте данные другу"
            : "Браузер не нашёл сетевых адресов. Откройте раздел заново и укажите TURN или смените сеть.";
    } catch {
      status.textContent = "Проверьте данные и откройте раздел заново";
    }
  });
}
function stop() {
  paused = true;
  hud.hidden = true;
  bind(match, me, false);
}
function resume() {
  paused = false;
  ui.innerHTML = "";
  hud.hidden = false;
  bind(match, me);
}
function substitutions() {
  const team = match.team(0);
  let out = -1;
  const page = () =>
    panel(
      "Замены • " + (5 - match.used.length) + " осталось",
      '<p>Выберите игрока на поле, затем запасного.</p><div class="cards">' +
        team
          .map((p) =>
            btn(
              "out" + p.i,
              p.card.name + " · " + Math.round(p.energy * 100) + "%",
              out === p.i ? "selected card" : "card",
            ),
          )
          .join("") +
        '</div><h3>Скамейка</h3><div class="cards">' +
        cfg.order
          .slice(11)
          .filter((n) => !match.used.includes(n))
          .map((n) =>
            btn(
              "in" + n,
              card(cfg.home, n).name + " · " + card(cfg.home, n).role,
            ),
          )
          .join("") +
        "</div>",
      summary,
    );
  function draw() {
    page();
    team.forEach((p) =>
      on("#out" + p.i, () => {
        out = p.i;
        draw();
      }),
    );
    cfg.order
      .slice(11)
      .filter((n) => !match.used.includes(n))
      .forEach((n) =>
        on("#in" + n, () => {
          if (out < 0) return;
          const p = match.players[out],
            old = p.card.id + 1;
          p.card = card(cfg.home, n);
          p.energy = 1;
          p.yellow = 0;
          match.used.push(n);
          view?.number(p.i, n + 1);
          startAfterSub(old, n + 1);
        }),
      );
  }
  draw();
}
function startAfterSub(old: number, n: number) {
  panel(
    "Замена",
    '<h2 class="well" style="background:black"><span style="color:#ff4242">↓ ' +
      old +
      '</span><span style="color:#43ef6b">↑ ' +
      n +
      "</span></h2>",
    summary,
    btn("done", "Продолжить", "primary"),
  );
  on("#done", () => {
    if (match.phase === "break") match.next();
    resume();
  });
}
function summary() {
  const m = match;
  stop();
  const titles: Record<string, string> = {
    break: "Перерыв",
    draw: "Ничья",
    series: "Серия пенальти",
    end: "Матч завершён",
  };
  const data = m.stats.map((s) => [
    Math.round(
      (s.pos * 100) / Math.max(0.01, m.stats[0].pos + m.stats[1].pos),
    ) + "%",
    Number(s.shots),
    Number(s.target),
    Number(s.xg).toFixed(2),
    Number(s.ok) + " / " + Number(s.passes),
    Number(s.fouls),
    Number(s.off),
    Number(s.saves),
  ]);
  if (m.phase === "end" && !recorded && !m.training) {
    recorded = true;
    profile.games++;
    profile.goals += m.score[me];
    if (m.score[me] + m.pens[me] > m.score[1 - me] + m.pens[1 - me])
      profile.wins++;
    localStorage.record = JSON.stringify(profile);
  }
  const end = m.phase === "end",
    draw = m.phase === "draw";
  panel(
    titles[m.phase] || "Пауза",
    '<h3 class="result">' +
      teams[m.c.home][0] +
      " " +
      m.score.map(Number).join(" : ") +
      " " +
      teams[m.c.away][0] +
      (m.series ? " (" + m.pens.map(Number).join(" : ") + ")" : "") +
      "</h3>" +
      table(
        [
          "Владение",
          "Удары",
          "В створ",
          "xG",
          "Точные пасы",
          "Фолы",
          "Офсайды",
          "Сейвы",
        ],
        data[0],
        data[1],
      ),
    end
      ? menu
      : () => {
          if (m.phase === "play" || m.phase === "goal") resume();
          else menu();
        },
    (end || me
      ? ""
      : btn("continue", draw ? "Доп. время" : "Продолжить", "primary")) +
      (draw && !me
        ? btn("gold", "Золотой гол") +
          btn("pens", "Пенальти") +
          btn("finish", "Завершить")
        : "") +
      (!link &&
      !m.training &&
      m.used.length < 5 &&
      (m.restart || m.phase === "break")
        ? btn("sub", "Замена")
        : "") +
      btn("quit", "Главное меню"),
  );
  $(".panel").classList.add("summary");
  if (document.getElementById("sub")) on("#sub", substitutions);
  on("#quit", menu);
  if (!end && !me)
    on("#continue", () => {
      if (m.phase === "series") m.nextPen();
      else if (draw || m.phase === "break") m.next();
      resume();
    });
  if (draw && !me) {
    on("#gold", () => {
      m.gold = true;
      m.next();
      resume();
    });
    on("#pens", () => {
      m.nextPen();
      resume();
    });
    on("#finish", () => {
      m.phase = "end";
      summary();
    });
  }
}
hud.addEventListener("pointerdown", () => {
  if (replay.running) replay.end();
});
$("#cam").innerHTML = icon("cam");
on("#cam", () => {
  match.c.cam = (match.c.cam + 1) % 9;
  match.say(cameras[match.c.cam]);
  if (!me) save();
});
on("#pause", () => {
  if (link) {
    if (confirm("Выйти из сетевой игры?")) menu();
  } else summary();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && playing && !link) {
    if (!paused) summary();
    else if (match.phase === "play") resume();
  }
});
window.addEventListener("resize", () => renderer?.resize());
const map = $<HTMLCanvasElement>("#map").getContext("2d")!;
function display(m: Match) {
  map.canvas.classList.toggle("side-map", m.c.cam === 7);

  const c = m.c,
    total = Math.floor(m.clock) + [0, 0, 2700, 5400, 6300][m.half];
  const score = $("#score");
  const clock = m.series
    ? "Пен. " + m.pens.map(Number).join(":")
    : m.training
      ? "Арена"
      : Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
  if (!score.childElementCount) {
    score.innerHTML = "<b></b><strong></strong><b></b><span></span>";
  }
  const slots = score.children;
  const values = [
    teams[c.home][1],
    m.score.map(Number).join("  –  "),
    teams[c.away][1],
    clock,
  ];
  values.forEach((v, i) => {
    if (slots[i].textContent !== v) slots[i].textContent = v;
  });
  score.style.setProperty("--home", teams[c.home][2]);
  score.style.setProperty("--away", teams[c.away][2]);
  $("#notice").textContent = m.restart
    ? m.restart + (m.side === me ? "  •  " + (m.dir(me) > 0 ? "→" : "←") : "")
    : m.notice > 0
      ? m.event
      : "";
  const p = m.players[m.active[me]];
  const label = $("#name"),
    title = p.card.id + 1 + "   " + p.card.name;
  if (label.textContent !== title) label.textContent = title;
  label.style.setProperty("--energy", Math.round(p.energy * 100) + "%");
  label.style.setProperty("--tank", p.energy > 0.4 ? "#93ff67" : "#ffab44");
  map.clearRect(0, 0, 216, 140);
  map.lineWidth = 1;
  map.strokeStyle = "#ffffff75";
  map.strokeRect(108, 0, 1, 140);
  map.strokeRect(0, 30, 32, 80);
  map.strokeRect(184, 30, 32, 80);
  map.strokeRect(0, 51, 12, 38);
  map.strokeRect(204, 51, 12, 38);

  map.beginPath();
  map.arc(108, 70, 18, 0, 7);
  map.stroke();
  for (const a of m.players)
    if (!a.out) {
      map.fillStyle = a === p ? "#c0ff36" : teams[a.t ? c.away : c.home][2];
      map.beginPath();
      map.arc(108 + a.x * 2, 70 - a.z * 2, a === p ? 6 : 4, 0, 7);
      map.fill();
      map.strokeStyle = a === p ? "white" : "#06182d";
      map.lineWidth = 1.4;
      map.stroke();
    }
  map.fillStyle = "white";
  map.fillRect(104 + m.b.x * 2, 66 - m.b.z * 2, 8, 8);
}

function disposeGraphics() {
  try {
    view?.scene.dispose();
  } catch (e) {
    console.warn(e);
  }
  view = undefined;
  try {
    const gl =
      canvas.dataset.backend === "webgl" ? canvas.getContext("webgl2") : null;
    renderer?.dispose();
    if (gl && !gl.isContextLost())
      gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch (e) {
    console.warn(e);
  }
  renderer = undefined;
}
function freshCanvas() {
  const next = canvas.cloneNode(false) as HTMLCanvasElement;
  canvas.replaceWith(next);
  canvas = next;
  canvas.removeAttribute("style");
  delete canvas.dataset.backend;
  delete canvas.dataset.lost;
  delete canvas.dataset.gpuError;
  return canvas;
}
const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
function timeout<T>(task: Promise<T>, ms: number) {
  let id = 0;
  return Promise.race([
    task,
    new Promise<never>((_, reject) => {
      id = window.setTimeout(() => reject(Error("Graphics timeout")), ms);
    }),
  ]).finally(() => clearTimeout(id));
}
async function graphics(scaling: number, restore = false) {
  const query = new URLSearchParams(location.search);
  if (!query.has("lite")) {
    try {
      const v = await timeout(import("./view"), 15000);
      const gpu =
        !restore &&
        !!navigator.gpu &&
        (!mobile || query.has("webgpu")) &&
        !query.has("webgl");
      for (const useGPU of gpu ? [true, false] : [false]) {
        try {
          const target = freshCanvas();
          const pending = v.engine(target, useGPU, match.c.quality > 0);
          pending.then(
            (e) => {
              if (canvas !== target) e.dispose();
            },
            () => {},
          );
          renderer = await timeout(pending, 8000);
          target.dataset.backend = useGPU ? "webgpu" : "webgl";
          renderer.setHardwareScalingLevel(scaling);
          renderer.resize();
          const stage = v.sceneFor(renderer, match, me);
          stage.render(0);
          return stage;
        } catch (e) {
          diagnose(useGPU ? "WebGPU" : "WebGL", e);
          disposeGraphics();
        }
      }
    } catch (e) {
      diagnose("Engine load", e);
    }
  }
  return lite();
}
function lite() {
  disposeGraphics();
  const stage = compatible(freshCanvas(), match, me);
  canvas.dataset.backend = "canvas";
  $("#fps").textContent = "Резервный режим · Canvas";
  stage.render(0);
  return stage;
}
async function start(training: boolean, c = cfg) {
  playing = true;
  me = link && !link.host ? 1 : 0;
  paused = true;
  recorded = false;
  try {
    init(c.volume);
  } catch (e) {
    console.warn(e);
  }
  if (navigator.maxTouchPoints && !document.fullscreenElement) full();
  ui.innerHTML = '<div class="panel"><h2>Выход на поле…</h2></div>';
  replay = new Replay();
  match = new Match(c, training);
  match.sound = sound;
  if (link) match.humans[1] = true;
  try {
    $("#fps").textContent = "";
    $("#score").replaceChildren();
    const minScale = Math.max(
      c.quality === 0 ? 1.25 : mobile && c.quality === 2 ? 0.72 : 1,
      innerWidth / 1600,
    );
    let scaling = minScale;
    let current = (view = await graphics(scaling));
    let lost = false,
      recovering = false,
      attempts = 0,
      nextFrame = 0;
    const watch = () =>
      canvas.addEventListener(
        "webglcontextlost",
        (event) => {
          event.preventDefault();
          lost = true;
        },
        { once: true },
      );
    watch();
    const render = (dt: number) => {
      try {
        if (lost || canvas.dataset.gpuError)
          throw Error(canvas.dataset.gpuError || "Context lost");
        current.render(dt);
      } catch (e) {
        if (!renderer) throw e;
        diagnose("Render / context", e);
        lost = false;
        if (attempts++ > 0) {
          current = view = lite();
          return;
        }
        recovering = true;
        cancelAnimationFrame(nextFrame);
        disposeGraphics();
        graphics(scaling, true)
          .then((stage) => {
            current = view = stage;
            watch();
            recovering = false;
            requestAnimationFrame(loop);
          })
          .catch((err) => {
            diagnose("Recovery", err);
            menu();
          });
      }
    };
    resume();
    let last = performance.now(),
      acc = 0,
      net = 0,
      sample = last,
      nextDue = last,
      warm = true,
      frames = 0;
    function loop(now: number) {
      if (recovering || view !== current) return;
      nextFrame = requestAnimationFrame(loop);
      if (document.hidden) {
        last = sample = now;
        frames = 0;
        return;
      }
      // Keep fractional frame credit on 90/120/144 Hz screens and after a late vsync.
      if (now < nextDue - 1) return;
      const frameTime = 1000 / c.fps;
      nextDue =
        now - nextDue >= frameTime ? now + frameTime : nextDue + frameTime;
      const dt = Math.min(0.18, (now - last) / 1000);
      last = now;
      if (paused) {
        if (
          me &&
          ["play", "goal", "miss"].includes(match.phase) &&
          link?.connected
        )
          resume();
        else return;
      }
      if (replay.running) {
        $("#notice").textContent = "Повтор  •  Нажмите, чтобы пропустить";
        replay.draw(match, dt, render);
        return;
      }
      const physicsStart = performance.now();
      read(match, me);
      if (!me) {
        acc += dt;
        while (acc >= H) {
          match.step();
          if (!link) replay.record(match);
          acc -= H;
        }
      }
      if (c.show || location.search.includes("profile"))
        Object.assign(((window as any).strikeStats ??= {}), {
          revision,
          backend: canvas.dataset.backend,
          physicsMs: performance.now() - physicsStart,
          heapMB: ((performance as any).memory?.usedJSHeapSize || 0) / 1048576,
          limit: c.fps,
        });
      if (now - net > 47 || match.controls[me].action) {
        if (link) link.send(me ? match.controls[1] : snapshot(match));
        if (me) match.controls[1].action = "";
        net = now;
        display(match);
      }
      frames++;
      if (!warm && now - sample > 2500 && frames > 4) {
        const fps = (frames * 1000) / (now - sample);
        if ((window as any).strikeStats) (window as any).strikeStats.fps = fps;
        $("#fps").textContent = c.show
          ? (fps < 1 ? "<1" : Math.round(fps)) +
            " FPS · " +
            (renderer?.name || "Canvas")
          : renderer
            ? ""
            : "Резервный режим · Canvas";
        const next =
          fps < Math.min(40, c.fps * 0.78)
            ? Math.min(Math.max(1.45, minScale), scaling + 0.12)
            : fps > c.fps * 0.94
              ? Math.max(minScale, scaling - 0.06)
              : scaling;
        if (renderer && next !== scaling) {
          scaling = next;
          renderer.setHardwareScalingLevel(scaling);
          renderer.resize();
        }
        sample = now;
        frames = 0;
      }
      render(dt);
      if (warm) {
        sample = performance.now();
        frames = 0;
        warm = false;
      }
      if (!["play", "goal", "miss"].includes(match.phase)) {
        if (link && !me) link.send(snapshot(match));
        summary();
      }
    }
    requestAnimationFrame(loop);
  } catch (err) {
    diagnose("Start", err);
    stop();
    disposeGraphics();
    panel(
      "Ошибка запуска",
      '<p id="cause"></p>' + btn("retry", "Повторить", "primary"),
    );
    $("#cause").textContent = String(err);
    on("#retry", () => start(training, c));
  }
}
document.addEventListener("visibilitychange", () => {
  if (!playing || paused) return;
  bind(match, me, !document.hidden);
  if (!document.hidden) renderer?.resize();
});
menu();
if (/^#[0-9a-f]{8}$/.test(location.hash)) friends();
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const controlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (controlled && !playing) location.reload();
  });
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .catch(console.warn);
}
