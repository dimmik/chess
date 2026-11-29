// «Башня»: управление одним пальцем. Только распознавание жеста — без экрана и без игры.
//
// Палец можно поставить где угодно. Сдвинул вбок — герой бежит туда, пока палец сдвинут. Точка отсчёта
// едет за пальцем, поэтому для разворота хватает короткого движения назад, далеко возвращаться не надо.
// Потянул вверх — прыжок, и на бегу тоже. Чтобы прыгнуть ещё раз, нужно снова потянуть вверх;
// опускать палец не обязательно: хватит короткой остановки.
(function (root) {
  'use strict';

  const RUN = 10;       // px вбок от точки отсчёта, чтобы побежать
  const LEASH = 26;     // дальше этого точка отсчёта едет за пальцем
  const JUMP = 24;      // px вверх, чтобы прыгнуть
  const FORGET = 400;   // мс: медленный случайный увод пальца вверх забывается и прыжком не считается
  const PAUSE = 100;    // мс без движения — следующий рывок вверх считается новым
  const AGAIN = 300;    // мс после прыжка, когда можно тянуть дальше вверх ради следующего
  const DOWN = 6;       // px вниз — тоже готов к новому прыжку
  const TAP = 300;      // мс: короткое касание без движения

  class Swipe {
    // x, y — точка касания в px, t — время в мс.
    constructor(x, y, t) {
      this.ax = x; this.x = x; this.y = y; this.t = t;
      this.x0 = x; this.y0 = y; this.t0 = t;
      this.low = y;          // откуда меряем движение вверх
      this.peak = y;
      this.armed = true;     // готов к прыжку
      this.jumpAt = 0;
      this.moved = false;
      this.dir = 0;          // −1 влево, 1 вправо, 0 стоять
    }

    // Палец сдвинулся. Возвращает true, если пора прыгать.
    move(x, y, t) {
      const dt = Math.max(0, t - this.t);
      this.ax = Math.max(x - LEASH, Math.min(x + LEASH, this.ax));
      this.dir = x - this.ax >= RUN ? 1 : x - this.ax <= -RUN ? -1 : 0;

      let jump = false;
      this.peak = Math.min(this.peak, y);
      if (!this.armed && (dt > PAUSE || y - this.peak >= DOWN || t - this.jumpAt > AGAIN)) {
        this.armed = true;
        this.low = this.y;
      }
      if (this.armed) {
        this.low = Math.max(y, this.y + (this.low - this.y) * Math.exp(-dt / FORGET));
        if (this.low - y >= JUMP) {
          jump = true;
          this.armed = false;
          this.jumpAt = t;
          this.peak = y;
        }
      }
      if (Math.hypot(x - this.x0, y - this.y0) > RUN) this.moved = true;
      this.x = x; this.y = y; this.t = t;
      return jump;
    }

    // Палец убрали: было ли это просто касание.
    tap(t) { return !this.moved && t - this.t0 < TAP; }
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { Swipe, LEASH };
  else root.TowerTouch = { Swipe, LEASH };
})(this);
