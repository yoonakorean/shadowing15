// あ行五十音資料
// strokes: 簡化版筆畫「方向」序列，用來做粗略的臨摹檢查（筆畫數 + 大致方向）。
// 這不是精確的書法筆順資料，只是足以分辨「方向明顯畫反」的寬鬆檢查依據，
// 之後若要更精確，建議換成真正的筆順座標資料（例如 KanjiVG 專案）。
export const KANA_GROUPS = [
  {
    id: 'a-row',
    label: 'あ行',
    unlocked: true,
    items: [
      { id: 'a', char: 'あ', romaji: 'a', strokes: ['right', 'down-left', 'down'] },
      { id: 'i', char: 'い', romaji: 'i', strokes: ['down', 'down-left'] },
      { id: 'u', char: 'う', romaji: 'u', strokes: ['right', 'down-left'] },
      { id: 'e', char: 'え', romaji: 'e', strokes: ['right', 'down-left'] },
      { id: 'o', char: 'お', romaji: 'o', strokes: ['right', 'down-left', 'down-right'] },
    ],
  },
  {
    id: 'ka-row',
    label: 'か行',
    unlocked: false,
    items: [],
  },
];

export function getGroup(groupId) {
  return KANA_GROUPS.find((g) => g.id === groupId);
}

export function getAllUnlockedKana() {
  return KANA_GROUPS.filter((g) => g.unlocked).flatMap((g) => g.items);
}
