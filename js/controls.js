// Unified Desktop (Keyboard + Mouse) and Mobile (Virtual Joystick + Touch Buttons) Controls

export class GameControls {
  constructor() {
    this.keys = Object.create(null);
    this.joyVector = { x: 0, z: 0 };
    this.aim = { x: 0, y: 0.25 }; // Normalized aim (-1..1 horizontal, 0..1 vertical)

    this.chargingShoot = false;
    this.chargePower = 0;
    this.shootTriggered = false;
    this.shootPowerRelease = 0;
    this.passTriggered = false;
    this.specialTriggered = false;
    this.cameraSwitchRequested = false;
    this.touchSprint = false;

    this._joyPointerId = null;
    this._canvasEl = null;
    this._bound = false;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onPointerMoveCanvas = this._handleCanvasPointerMove.bind(this);
    this._onJoyDown = this._handleJoyDown.bind(this);
    this._onJoyMove = this._handleJoyMove.bind(this);
    this._onJoyUp = this._handleJoyUp.bind(this);
  }

  bind(canvasContainer) {
    if (this._bound) this.unbind();
    this._bound = true;
    this._canvasEl = canvasContainer;

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    if (canvasContainer) {
      canvasContainer.addEventListener('pointermove', this._onPointerMoveCanvas);
    }

    // Virtual joystick
    const joyZone = document.getElementById('virtual-joystick-zone');
    if (joyZone) {
      joyZone.addEventListener('pointerdown', this._onJoyDown);
      window.addEventListener('pointermove', this._onJoyMove);
      window.addEventListener('pointerup', this._onJoyUp);
      window.addEventListener('pointercancel', this._onJoyUp);
    }

    // Touch action buttons
    this._bindTouchBtn('touch-shoot-btn', {
      onDown: () => {
        this.chargingShoot = true;
      },
      onUp: () => {
        if (this.chargingShoot) {
          this.chargingShoot = false;
          this.shootTriggered = true;
          this.shootPowerRelease = Math.max(0.35, this.chargePower);
          this.chargePower = 0;
        }
      }
    });

    this._bindTouchBtn('touch-pass-btn', {
      onDown: () => {
        this.passTriggered = true;
      }
    });

    this._bindTouchBtn('touch-special-btn', {
      onDown: () => {
        this.specialTriggered = true;
      }
    });

    this._bindTouchBtn('touch-sprint-btn', {
      onDown: () => {
        this.touchSprint = true;
      },
      onUp: () => {
        this.touchSprint = false;
      }
    });
  }

  _bindTouchBtn(id, { onDown, onUp }) {
    const el = document.getElementById(id);
    if (!el) return;
    const downHandler = (e) => {
      e.preventDefault();
      el.classList.add('pressed');
      if (onDown) onDown();
    };
    const upHandler = (e) => {
      e.preventDefault();
      el.classList.remove('pressed');
      if (onUp) onUp();
    };
    el.onpointerdown = downHandler;
    el.onpointerup = upHandler;
    el.onpointercancel = upHandler;
    el.onpointerleave = () => {
      if (el.classList.contains('pressed')) {
        el.classList.remove('pressed');
        if (onUp) onUp();
      }
    };
  }

  unbind() {
    this._bound = false;
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    if (this._canvasEl) {
      this._canvasEl.removeEventListener('pointermove', this._onPointerMoveCanvas);
    }
    const joyZone = document.getElementById('virtual-joystick-zone');
    if (joyZone) {
      joyZone.removeEventListener('pointerdown', this._onJoyDown);
    }
    window.removeEventListener('pointermove', this._onJoyMove);
    window.removeEventListener('pointerup', this._onJoyUp);
    window.removeEventListener('pointercancel', this._onJoyUp);

    this.keys = Object.create(null);
    this.joyVector.x = 0;
    this.joyVector.z = 0;
    this.chargingShoot = false;
    this.chargePower = 0;
    this.touchSprint = false;
  }

  _handleKeyDown(e) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      const modal = document.getElementById('game-modal');
      if (modal && !modal.classList.contains('hidden')) {
        e.preventDefault();
      }
    }

    const wasDown = this.keys[e.code];
    this.keys[e.code] = true;

    if (e.code === 'Space' && !wasDown) {
      this.chargingShoot = true;
    }
    if (e.code === 'KeyE' && !wasDown) {
      this.passTriggered = true;
    }
    if (e.code === 'KeyQ' && !wasDown) {
      this.specialTriggered = true;
    }
    if (e.code === 'KeyC' && !wasDown) {
      this.cameraSwitchRequested = true;
    }
  }

  _handleKeyUp(e) {
    this.keys[e.code] = false;
    if (e.code === 'Space' && this.chargingShoot) {
      this.chargingShoot = false;
      this.shootTriggered = true;
      this.shootPowerRelease = Math.max(0.38, this.chargePower);
      this.chargePower = 0;
    }
  }

  _handleCanvasPointerMove(e) {
    if (!this._canvasEl) return;
    const rect = this._canvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - (e.clientY - rect.top) / rect.height;
    this.aim.x = Math.max(-1, Math.min(1, nx));
    this.aim.y = Math.max(0.05, Math.min(0.95, ny));
  }

  _handleJoyDown(e) {
    e.preventDefault();
    this._joyPointerId = e.pointerId;
    this._updateJoystick(e.clientX, e.clientY);
  }

  _handleJoyMove(e) {
    if (this._joyPointerId === null || e.pointerId !== this._joyPointerId) return;
    this._updateJoystick(e.clientX, e.clientY);
  }

  _handleJoyUp(e) {
    if (this._joyPointerId === null || e.pointerId !== this._joyPointerId) return;
    this._joyPointerId = null;
    this.joyVector.x = 0;
    this.joyVector.z = 0;
    const knob = document.getElementById('joystick-knob');
    if (knob) {
      knob.style.transform = 'translate(0px, 0px)';
    }
  }

  _updateJoystick(clientX, clientY) {
    const base = document.getElementById('joystick-base');
    const knob = document.getElementById('joystick-knob');
    if (!base || !knob) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    this.joyVector.x = dx / maxR;
    this.joyVector.z = dy / maxR;
  }

  step(dt) {
    if (this.chargingShoot) {
      this.chargePower = Math.min(1, this.chargePower + dt * 1.35);
    }
  }

  getMoveVector() {
    let x = this.joyVector.x;
    let z = this.joyVector.z;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) x -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) x += 1;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) z -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) z += 1;

    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  isSprinting() {
    return Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchSprint);
  }

  consumeShoot() {
    if (!this.shootTriggered) return null;
    this.shootTriggered = false;
    return this.shootPowerRelease;
  }

  consumePass() {
    if (!this.passTriggered) return false;
    this.passTriggered = false;
    return true;
  }

  consumeSpecial() {
    if (!this.specialTriggered) return false;
    this.specialTriggered = false;
    return true;
  }

  consumeCameraSwitch() {
    if (!this.cameraSwitchRequested) return false;
    this.cameraSwitchRequested = false;
    return true;
  }
}
