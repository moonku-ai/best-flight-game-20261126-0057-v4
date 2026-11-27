// Keyboard + mouse input, with lost-keyup protection: keys are tracked in a Set
// and cleared on blur, so a stuck key can never hold the plane in a turn.
export function createInput(canvas) {
  const keys = new Set();
  let mouseDown = false;
  let mouseDX = 0;
  let mouseDY = 0;
  let lastX = 0;
  let lastY = 0;

  const CODE = {
    ArrowUp: 'up', KeyW: 'throttleUp', ArrowDown: 'down', KeyS: 'throttleDown',
    ArrowLeft: 'left', ArrowRight: 'right', Space: 'brake', KeyX: 'drop',
    KeyC: 'camera', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute', KeyA: 'autopilot',
    F3: 'debug',
  };

  function onKeyDown(e) {
    const action = CODE[e.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) keys.add(action);
  }
  function onKeyUp(e) {
    const action = CODE[e.code];
    if (action) keys.delete(action);
  }
  function onBlur() { keys.clear(); mouseDown = false; }
  function onMouseDown(e) { mouseDown = true; lastX = e.clientX; lastY = e.clientY; }
  function onMouseMove(e) {
    if (!mouseDown) return;
    mouseDX += e.clientX - lastX;
    mouseDY += e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
  }
  function onMouseUp() { mouseDown = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  let throttle = 0.7;

  return {
    // one-shot actions, consumed by the caller each frame
    consume(action) {
      if (!keys.has(action)) return false;
      keys.delete(action);
      return true;
    },
    read(sim) {
      if (keys.has('throttleUp')) throttle = Math.min(1, throttle + 0.012);
      if (keys.has('throttleDown')) throttle = Math.max(0, throttle - 0.012);
      let pitch = 0;
      let bank = 0;
      if (keys.has('up')) pitch -= 1;
      if (keys.has('down')) pitch += 1;
      if (keys.has('left')) bank -= 1;
      if (keys.has('right')) bank += 1;
      // mouse drag adds gentle pitch and roll
      if (mouseDown) {
        pitch += Math.max(-1, Math.min(1, mouseDY * 0.004));
        bank += Math.max(-1, Math.min(1, mouseDX * 0.004));
        mouseDX *= 0.9;
        mouseDY *= 0.9;
      }
      // while parked, keep the throttle the player set; the sim handles liftoff
      if (!sim.airborne && sim.stage === 0) throttle = 1;
      return {
        pitch: Math.max(-1, Math.min(1, pitch)),
        bank: Math.max(-1, Math.min(1, bank)),
        throttle,
        airbrake: keys.has('brake'),
        drop: keys.has('drop'),
      };
    },
    resetThrottle() { throttle = 0.7; },
  };
}
