const STORAGE_KEY = 'nihongo-app-progress-v1';

function readAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAll(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // localStorage 不可用（例如無痕模式）時安靜略過，不影響當次學習
  }
}

export function getMastery(itemId) {
  const all = readAll();
  return all.mastery?.[itemId] || 0;
}

export function setMastery(itemId, value) {
  const all = readAll();
  all.mastery = all.mastery || {};
  all.mastery[itemId] = value;
  writeAll(all);
}

export function markGroupComplete(groupId) {
  const all = readAll();
  all.completedGroups = all.completedGroups || [];
  if (!all.completedGroups.includes(groupId)) {
    all.completedGroups.push(groupId);
  }
  writeAll(all);
}

export function isGroupComplete(groupId) {
  const all = readAll();
  return (all.completedGroups || []).includes(groupId);
}

export function resetProgress() {
  writeAll({});
}
