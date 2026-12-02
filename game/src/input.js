// Keyboard + mouse input. Keys are read as a held set every frame; the menu uses
// edge-triggered "pressed" events and click regions the renderer reports.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';
export const ACTION_BACK = 'back';

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_RESTART,
  Backspace: ACTION_BACK,
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, clicked: false, down: false };
  let anyKey = false;

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      pressed.add(e.code);
      const action = KEY_ACTIONS[e.code];
      if (action) pressed.add(action);
    }
    held.add(e.code);
    anyKey = true;
  }
  function onKeyUp(e) {
    held.delete(e.code);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    mouse.clicked = true;
  }
  function onMouseUp() {
    mouse.down = false;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** Driving state: -1..1 steer, 0..1 throttle/brake, drift held. */
    drive() {
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      const up = held.has('ArrowUp') || held.has('KeyW');
      const down = held.has('ArrowDown') || held.has('KeyS');
      return {
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        drift: held.has('Space') || held.has('ShiftLeft') || held.has('ShiftRight'),
      };
    },
    /** Edge-triggered action: true once per physical press. */
    action(name) {
      return pressed.has(name);
    },
    keyPressed(code) {
      return pressed.has(code);
    },
    get mouse() {
      return mouse;
    },
    get anyKey() {
      return anyKey;
    },
    /** Menu navigation: up/down/left/right as edge events. */
    menuMove() {
      let dx = 0;
      let dy = 0;
      if (pressed.has('ArrowLeft') || pressed.has('KeyA')) dx -= 1;
      if (pressed.has('ArrowRight') || pressed.has('KeyD')) dx += 1;
      if (pressed.has('ArrowUp') || pressed.has('KeyW')) dy -= 1;
      if (pressed.has('ArrowDown') || pressed.has('KeyS')) dy += 1;
      return { dx, dy };
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
      anyKey = false;
    },
  };
}
