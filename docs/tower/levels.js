// 20 башен. Маршрут — участки по порядку, обозначения — в engine.js (класс Builder).
// Проверка, что каждую можно пройти: tests/tower.test.js.
(function (root) {
  'use strict';

  const LEVELS = [
    // Сад
    { name: 'Первый огонёк', theme: 'garden', weather: 'clear', hint: 'Беги и прыгай вверх, к фонарю на вершине!',
      route: 'f3 u3 f3 g1 u2 k t u2 g1 f3 u3' },
    { name: 'Ямки и ступеньки', theme: 'garden', weather: 'clear', hint: 'Прыгай с разбега — так пролетишь дальше.',
      route: 'f2 u2 g1 U1 G1 u2 k g2 u2 t U2 g2 u3 G1' },
    { name: 'Сквозь башню', theme: 'garden', weather: 'clear', hint: 'Дверь ведёт на другую сторону башни. Встань напротив и нажми 🚪.',
      route: 'f3 u3 d u2 U1 g1 k U2 d u2 G1 U1 u2 t u2 U1 d u3' },
    { name: 'Чернильные кляксы', theme: 'garden', weather: 'wind', hint: 'На кляксу можно прыгнуть сверху. А ветер то стихает, то толкает.',
      route: 'f3 u2 U1 w5 u3 k t U1 w5 g1 u3 d u2 U1 w6 k G1 U2 w5 u2' },
    // Осень
    { name: 'Хрупкие листья', theme: 'autumn', weather: 'clear', hint: 'Хрупкие полки скоро осыпаются — не стой на них!',
      route: 'f2 u2 U1 c3 u3 k G1 c4 t u2 C2 U1 k U1 u2 d u3 c5 u2 C3 u2' },
    { name: 'Подъёмники под дождём', theme: 'autumn', weather: 'rain', hint: 'Под дождём скользко. Подъёмник приедет сам — дождись.',
      route: 'f3 u2 l5 g1 u2 k w5 u2 l4 t U2 g2 k u3 d U1 l6 u2 G1 w5' },
    { name: 'Пружинки', theme: 'autumn', weather: 'wind', hint: 'Пружина подбросит высоко — в полёте держи направление.',
      route: 'f3 u2 s g2 k w5 s t u3 c4 k s U2 d l5 u3 h s U1 G1' },
    { name: 'Злые колючки', theme: 'autumn', weather: 'rain', hint: 'На колючку прыгать нельзя — только перепрыгнуть!',
      route: 'f3 u3 b6 U1 k U2 d l5 b7 t G1 U2 k x1 u3 d u3 b6 s u2 x1 u2' },
    // Зима
    { name: 'Скользкая горка', theme: 'winter', weather: 'snow', hint: 'На снегу и льду тормози заранее.',
      route: 'f3 u3 i4 u2 k G1 i5 U1 t w5 u2 i5 k u3 d u3 g2 i4 U2 u2' },
    { name: 'Сосульки', theme: 'winter', weather: 'snow', hint: 'Сосулька сначала дрожит, а потом падает. Пробегай сразу после неё.',
      route: 'f3 u2 U1 p5 u3 k U2 d l5 p6 t U2 i4 k u3 d u3 p5 s G1 p6 u3' },
    { name: 'Ледяной паром', theme: 'winter', weather: 'clear', hint: 'Паром возит через широкий провал.',
      route: 'f3 u3 o5 u2 k u2 w6 U1 o5 t u3 i5 k u3 d u3 o6 C2 u2 p5 s u2' },
    // Болото
    { name: 'В тумане', theme: 'swamp', weather: 'fog', hint: 'Видно только рядом с фонариком. Не спеши.',
      route: 'f3 u2 j2 w5 k u3 d U2 d u3 g2 u2 t j3 x1 k l5 G1 w6 u3' },
    { name: 'Ночные мотыльки', theme: 'swamp', weather: 'fog', hint: 'Мотыльки облетают башню по кругу. На них тоже можно прыгнуть.',
      route: 'f3 u3 m4 U1 j2 k u3 d u3 m5 s t u2 m4 U2 d u3 k U2 b6 l5 m5 G2 u2' },
    { name: 'Болотные ленты', theme: 'swamp', weather: 'rain', hint: 'Лента везёт сама — иногда не туда.',
      route: 'f3 u2 U1 v4 G1 a4 u2 k h U2 a5 t l5 v5 x1 k U1 u3 d C3 a4 s b6 u2' },
    // Гроза
    { name: 'Гром и молнии', theme: 'storm', weather: 'storm', hint: 'Ветер, дождь и темнота. Пережди порыв и беги дальше.',
      route: 'f3 u3 g2 w5 k u3 d U2 l6 p5 t C2 u3 k U1 u2 d j3 b6 s G1 w6 u2' },
    { name: 'Медные шестерни', theme: 'storm', weather: 'wind', hint: 'Считай про себя, когда приедет паром.',
      route: 'f3 u2 o5 u2 a4 U2 k U2 d l5 o6 x1 t u3 m4 k u3 d u3 v5 o5 C3 s b7 U2' },
    { name: 'Сердце бури', theme: 'storm', weather: 'storm', hint: 'Здесь пригодится всё, чему ты научился!',
      route: 'f3 u2 U1 x2 j3 k b6 s p6 u3 d t U2 c5 m4 k l7 a4 G2 u2 w6 U1 u3 d u3 x1 U2' },
    // Звёзды
    { name: 'Лёгкий шаг', theme: 'stars', weather: 'stars', hint: 'Тут всё легче: прыжки выше и дольше.',
      route: 'f3 U2 g3 j3 k u2 m4 s o6 U2 t g3 C3 u2 k u3 U1 t d U1 t l6 b6 G2 U3' },
    { name: 'Лунные часы', theme: 'stars', weather: 'stars', hint: 'Капли, ленты и мотыльки — лови момент.',
      route: 'f3 u2 U1 a5 j4 p6 k U1 s m5 x2 t U3 o7 k U1 u3 U1 t d U1 t u3 v5 U1 b7 C4 l6 U2 d U2 u2 G2 w6 U2' },
    { name: 'Маяк Вселенной', theme: 'stars', weather: 'wind', hint: 'Последний фонарь — самый высокий. Удачи, Фитиль!',
      route: 'f3 u2 g2 C3 b6 k U2 d l6 m4 o6 U1 u3 x2 l5 t U2 p6 k s a5 j4 U1 d u3 w6 G2 k u2 c5 s o7 u3 b7 t U2 m5 u3 d u3 x1 U3' },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
  else root.TowerLevels = LEVELS;
})(this);
