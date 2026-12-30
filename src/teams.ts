export const teams = [
  ["Атлас", "ATL", "#00d5be", "#123453"],
  ["Феникс", "PHX", "#ff394f", "#fff4e3"],
  ["Орион", "ORN", "#f3f6ff", "#162056"],
  ["Вольт", "VLT", "#fbb91d", "#251d38"],
  ["Риф", "RIF", "#336aff", "#fafafa"],
  ["Нова", "NOV", "#9d42eb", "#181436"],
];
export const shapes = ["4-3-3", "4-4-2", "4-2-3-1", "3-5-2", "3-4-3"];
export function shape(i: number) {
  const lines = shapes[i].split("-").map(Number);
  return [
    { x: -49, z: 0, role: "ВР" },
    ...lines.flatMap((n, j) =>
      Array.from({ length: n }, (_, k) => ({
        x: -30 + (47 * j) / (lines.length - 1),
        z: (k - (n - 1) / 2) * (n === 1 ? 0 : Math.min(19, 48 / (n - 1))),
        role: j === 0 ? "ЗАЩ" : j === lines.length - 1 ? "НАП" : "ПЗ",
      })),
    ),
  ];
}
const names =
  "Вега Силва Марин Торо Лукас Лима Альба Круз Риос Коста Рей Мора Сантос Нери Боас Гомес Леон Диас Кейл Роша Грант Лопес Мейер Ким Найт Чен Коул Бруно Ромеро Рауль Фокс Хилл Флорес Саид Рид Антон".split(
    " ",
  );
export function card(team: number, id: number) {
  const role = shape(0)[id % 11].role;
  const [pace, shot, pass, tech, def, power, save] = Array.from(
    { length: 7 },
    (_, i) =>
      Math.round(
        61 +
          36 *
            Math.abs(Math.sin((team * 41 + id * 17 + i * 13 + 2) * 37.17)) ** 2,
      ),
  );
  const rating = Math.round(
    (pace +
      shot +
      pass +
      tech +
      def +
      power +
      4 * ({ ВР: save, ЗАЩ: def, ПЗ: pass, НАП: shot }[role] || 0)) /
      10,
  );
  return {
    name: names[(team * 18 + id) % 36],
    id,
    role,
    pace,
    shot,
    pass,
    tech,
    def,
    power,
    save,
    rating,
    foot: id % 4 ? "П" : "Л",
    weak: 2 + ((id * 7 + team) % 4),
  };
}
export const defaults = {
  home: 0,
  away: 1,
  formation: 0,
  depth: 50,
  width: 50,
  press: 50,
  level: 2,
  weather: 0,
  time: 0,
  minutes: 5,
  cam: 0,
  zoom: 100,
  hud: 100,
  opacity: 85,
  auto: true,
  vibration: true,
  volume: 55,
  fps: 144,
  height: 50,
  angle: 50,
  offset: 30,
  raise: 30,
  quality: 1,
  show: false,
  assist: true,
  sensitivity: 100,
  order: Array.from({ length: 18 }, (_, i) => i),
};
export type Config = typeof defaults;
