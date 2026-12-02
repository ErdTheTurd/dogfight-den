/**
 * Samples keyboard, mouse, and touch into one SimInput.
 * The object returned is reused. Nothing here touches the sim.
 *
 * SimInput:
 *   pointer     "keys" | "mouse" | "touch" | "none"
 *   usePointer  aim with aimX/aimY in world space
 *   mouseActive the mouse moved in the last fraction of a second
 *   aimX, aimY
 *   turn        -1..1 when the keyboard is steering
 *   burn, brake booleans
 */

export class Input {
  constructor(canvas, burnBtn, brakeBtn) {
    this.canvas = canvas;
    this.burnBtn = burnBtn;
    this.brakeBtn = brakeBtn;
    this.out = {
      pointer: "none",
      usePointer: false,
      mouseActive: false,
      aimX: 0,
      aimY: 0,
      turn: 0,
      burn: false,
      brake: false,
    };
    this.chosen = "none";
    this.lastMouseMove = 0;
    this.sx = 0;
    this.sy = 0;
    this.kind = "none";
    this.mouseInside = false;
    this.touching = false;
    this.touchId = -1;
    this.mouseBurn = false;
    this.mouseBrake = false;
    this.btnBurn = false;
    this.btnBrake = false;
    this.left = false;
    this.right = false;
    this.keyBurn = false;
    this.keyBrake = false;
    this._bind();
  }

  _bind() {
    const canvas = this.canvas;
    canvas.addEventListener("pointerdown", (e) => this.onDown(e));
    canvas.addEventListener("pointermove", (e) => this.onMove(e));
    canvas.addEventListener("pointerup", (e) => this.onUp(e));
    canvas.addEventListener("pointercancel", (e) => this.onUp(e));
    canvas.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") this.mouseInside = false;
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("keydown", (e) => this.onKey(e, true));
    window.addEventListener("keyup", (e) => this.onKey(e, false));
    window.addEventListener("blur", () => this.clearHeld());

    this.bindPad(this.burnBtn, true);
    this.bindPad(this.brakeBtn, false);
  }

  bindPad(btn, burn) {
    if (!btn) return;
    const set = (v) => {
      if (burn) this.btnBurn = v;
      else this.btnBrake = v;
      btn.classList.toggle("held", v);
    };
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      btn.setPointerCapture(e.pointerId);
      set(true);
    });
    btn.addEventListener("pointerup", (e) => {
      e.preventDefault();
      set(false);
    });
    btn.addEventListener("pointercancel", () => set(false));
    btn.addEventListener("lostpointercapture", () => set(false));
  }

  clearHeld() {
    this.left = this.right = this.keyBurn = this.keyBrake = false;
    this.mouseBurn = this.mouseBrake = false;
    this.touching = false;
    this.btnBurn = this.btnBrake = false;
    if (this.burnBtn) this.burnBtn.classList.remove("held");
    if (this.brakeBtn) this.brakeBtn.classList.remove("held");
  }

  onKey(e, down) {
    if (e.target && e.target.matches && e.target.matches("input, textarea")) return;
    let handled = true;
    switch (e.code) {
      case "ArrowLeft":
      case "KeyA":
        this.left = down;
        if (down) this.chosen = "keys";
        break;
      case "ArrowRight":
      case "KeyD":
        this.right = down;
        if (down) this.chosen = "keys";
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
      case "ShiftLeft":
      case "ShiftRight":
        this.keyBurn = down;
        break;
      case "ArrowDown":
      case "KeyS":
        this.keyBrake = down;
        break;
      default:
        handled = false;
    }
    if (handled) e.preventDefault();
  }

  localPos(e) {
    const r = this.canvas.getBoundingClientRect();
    this.sx = e.clientX - r.left;
    this.sy = e.clientY - r.top;
  }

  onDown(e) {
    if (e.pointerType === "touch") {
      if (this.touching) return;
      this.touching = true;
      this.touchId = e.pointerId;
      this.kind = "touch";
      this.chosen = "touch";
      this.localPos(e);
      return;
    }
    this.kind = "mouse";
    this.mouseInside = true;
    this.localPos(e);
    if (e.button === 0) this.mouseBurn = true;
    else if (e.button === 2) this.mouseBrake = true;
  }

  onMove(e) {
    if (e.pointerType === "touch") {
      if (!this.touching || e.pointerId !== this.touchId) return;
      this.localPos(e);
      return;
    }
    this.kind = "mouse";
    this.chosen = "mouse";
    this.lastMouseMove = performance.now();
    this.mouseInside = true;
    this.localPos(e);
  }

  onUp(e) {
    if (e.pointerType === "touch") {
      if (e.pointerId !== this.touchId) return;
      this.touching = false;
      this.touchId = -1;
      return;
    }
    if (e.button === 0) this.mouseBurn = false;
    else if (e.button === 2) this.mouseBrake = false;
  }

  /**
   * @param {number} camX
   * @param {number} camY
   * @param {number} zoom
   * @param {number} w
   * @param {number} h
   */
  sample(camX, camY, zoom, w, h) {
    const out = this.out;
    const turn = (this.right ? 1 : 0) - (this.left ? 1 : 0);
    const keys = this.left || this.right;
    const mouseActive = performance.now() - this.lastMouseMove < 160;
    if (keys) {
      out.pointer = "keys";
      out.usePointer = false;
      out.mouseActive = false;
      out.turn = turn;
    } else if (this.touching) {
      out.pointer = "touch";
      out.usePointer = true;
      out.mouseActive = false;
      out.turn = 0;
    } else if (this.chosen === "mouse" && this.mouseInside) {
      out.pointer = "mouse";
      out.usePointer = true;
      out.mouseActive = mouseActive;
      out.turn = 0;
    } else {
      out.pointer = "none";
      out.usePointer = false;
      out.mouseActive = false;
      out.turn = 0;
    }
    const z = zoom || 1;
    out.aimX = (this.sx - w * 0.5) / z + camX;
    out.aimY = (this.sy - h * 0.5) / z + camY;
    out.burn = this.keyBurn || this.mouseBurn || this.btnBurn;
    out.brake = this.keyBrake || this.mouseBrake || this.btnBrake;
    return out;
  }
}
