// Input: keyboard state, mouse position, and the canvas button registry.
// Buttons are drawn by render.js and registered here with a rect + action,
// so a click anywhere on the canvas resolves to exactly one action.
export function createInput() {
  return {
    keys: new Set(),
    pressed: new Set(),   // keys pressed this frame (consumed by main)
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    clicked: null,        // {x, y} once per click
    buttons: [],          // {x, y, w, h, action, label} rebuilt each frame
  };
}

export function attachInputListeners(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.keys.add(e.code);
    input.pressed.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    const r = canvas.getBoundingClientRect();
    input.clicked = {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
  window.addEventListener('blur', () => { input.keys.clear(); });
}

export function keyDown(input, code) {
  return input.keys.has(code);
}

export function keyPressed(input, code) {
  return input.pressed.has(code);
}

export function endFrameInput(input) {
  input.pressed.clear();
  input.clicked = null;
  input.buttons = [];
}

export function registerButton(input, x, y, w, h, action, label) {
  input.buttons.push({ x, y, w, h, action, label });
}

// Returns the action of the button under the click, if any.
export function clickAction(input) {
  if (!input.clicked) return null;
  for (const b of input.buttons) {
    if (input.clicked.x >= b.x && input.clicked.x <= b.x + b.w
      && input.clicked.y >= b.y && input.clicked.y <= b.y + b.h) {
      return b.action;
    }
  }
  return null;
}

export function hoverButton(input) {
  for (const b of input.buttons) {
    if (input.mouseX >= b.x && input.mouseX <= b.x + b.w
      && input.mouseY >= b.y && input.mouseY <= b.y + b.h) {
      return b;
    }
  }
  return null;
}
