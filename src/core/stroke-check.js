// 將 dx, dy 轉換成 8 方向之一
const DIRS = [
  'right', 'down-right', 'down', 'down-left',
  'left', 'up-left', 'up', 'up-right',
];

function categorize(dx, dy) {
  if (Math.hypot(dx, dy) < 8) return null; // 太短的抖動不算一筆有效方向
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI; // -180 ~ 180，畫面座標 dy 向下為正
  const normalized = (angleDeg + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return DIRS[index];
}

function dirDistance(a, b) {
  if (!a || !b) return 4;
  const ia = DIRS.indexOf(a);
  const ib = DIRS.indexOf(b);
  const diff = Math.abs(ia - ib);
  return Math.min(diff, 8 - diff); // 環狀距離 0~4
}

// strokes: [{points: [{x,y}, ...]}, ...]  使用者畫出的筆畫
// reference: ['right', 'down-left', ...]  參考方向序列
export function checkStrokes(strokes, reference) {
  const userDirs = strokes.map((s) => {
    const pts = s.points;
    if (pts.length < 2) return null;
    const start = pts[0];
    const end = pts[pts.length - 1];
    return categorize(end.x - start.x, end.y - start.y);
  });

  const countMatch = userDirs.length === reference.length;

  const perStroke = reference.map((refDir, i) => {
    const userDir = userDirs[i];
    const dist = dirDistance(userDir, refDir);
    // 0~1 格距離視為方向大致正確（寬鬆判定），2 以上視為方向不對
    return { index: i, refDir, userDir, ok: dist <= 1 };
  });

  const strokeCountOk = countMatch;
  const directionsOk = countMatch && perStroke.every((s) => s.ok);
  const passed = strokeCountOk && directionsOk;

  return {
    passed,
    strokeCountOk,
    expectedCount: reference.length,
    actualCount: userDirs.length,
    perStroke,
  };
}
