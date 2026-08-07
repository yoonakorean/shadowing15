export function createTraceCanvas({ char, size = 320 }) {
  const wrap = document.createElement('div');
  wrap.className = 'trace-canvas-wrap';

  const canvas = document.createElement('canvas');
  canvas.className = 'trace-canvas';
  wrap.appendChild(canvas);

  const dpr = window.devicePixelRatio || 1;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.width = size + 'px';
  canvas.style.height = size + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  let strokes = [];
  let currentStroke = null;
  let drawing = false;

  function drawGuide() {
    ctx.clearRect(0, 0, size, size);
    // 米字格輔助線
    ctx.strokeStyle = 'rgba(43, 76, 126, 0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(43, 76, 126, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, size);
    ctx.moveTo(size, 0);
    ctx.lineTo(0, size);
    ctx.stroke();

    // 淡字底圖，供臨摹
    ctx.font = `${size * 0.72}px "Klee One", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(36, 48, 59, 0.16)';
    ctx.fillText(char, size / 2, size / 2 + size * 0.03);
  }

  function redrawStrokes() {
    drawGuide();
    ctx.strokeStyle = '#1D3557';
    ctx.lineWidth = size * 0.045;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    strokes.forEach((s) => {
      if (s.points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      s.points.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.stroke();
    });
  }

  function getPos(evt) {
    const rect = canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (evt) => {
    drawing = true;
    canvas.setPointerCapture(evt.pointerId);
    currentStroke = { points: [getPos(evt)] };
  });

  canvas.addEventListener('pointermove', (evt) => {
    if (!drawing || !currentStroke) return;
    currentStroke.points.push(getPos(evt));
    redrawStrokes();
    // 畫出正在畫的這一筆
    ctx.strokeStyle = '#1D3557';
    ctx.lineWidth = size * 0.045;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(currentStroke.points[0].x, currentStroke.points[0].y);
    currentStroke.points.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.stroke();
  });

  function endStroke() {
    if (!drawing || !currentStroke) return;
    drawing = false;
    if (currentStroke.points.length >= 2) {
      strokes.push(currentStroke);
    }
    currentStroke = null;
    redrawStrokes();
  }

  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointerleave', endStroke);

  drawGuide();

  return {
    element: wrap,
    getStrokes: () => strokes,
    reset: () => {
      strokes = [];
      currentStroke = null;
      drawGuide();
    },
    undo: () => {
      strokes.pop();
      redrawStrokes();
    },
  };
}
