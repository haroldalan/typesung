// Chrome pauses requestAnimationFrame in a frame nobody can see; the model waits on it.
(() => {
  const ch = new MessageChannel();
  const q = [];
  ch.port1.onmessage = () => { const cb = q.shift(); if (cb) cb(performance.now()); };
  window.requestAnimationFrame = (cb) => { q.push(cb); ch.port2.postMessage(0); return q.length; };
})();
