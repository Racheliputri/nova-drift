// input.js — keyboard and mouse state, kept apart from the game logic so
// the ship never reads the DOM directly.

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: null, down: false };

  function keyName(event) {
    const k = event.key;
    if (k === ' ') return 'space';
    if (k.length === 1) return k.toLowerCase();
    return k.toLowerCase();
  }

  window.addEventListener('keydown', (event) => {
    const k = keyName(event);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k) || k === 'space') {
      event.preventDefault();
    }
    if (!event.repeat) {
      keys.add(k);
      pressed.add(k);
    }
  });
  window.addEventListener('keyup', (event) => keys.delete(keyName(event)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    mouse.down = true;
    const rect = canvas.getBoundingClientRect();
    mouse.clicked = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      button: event.button,
    };
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  return {
    keys,
    mouse,
    down(...names) {
      return names.some((n) => keys.has(n));
    },
    pressed(...names) {
      return names.some((n) => keys.has(n));
    },
    // True once per physical key press, so a held key never double-fires.
    consume(...names) {
      const hit = names.some((n) => pressed.has(n));
      if (hit) for (const n of names) pressed.delete(n);
      return hit;
    },
    endFrame() {
      pressed.clear();
    },
    takeClick() {
      const c = mouse.clicked;
      mouse.clicked = null;
      return c;
    },
  };
}
