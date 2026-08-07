// 單字關卡：全部只由 あ い う え お 組成
// confusable: 音節數相同、容易聽混或看混的單字（手動整理），出測驗選項時優先使用。
export const WORD_GROUPS = [
  {
    id: 'a-row-words',
    label: 'あ行單字',
    requiresGroup: 'a-row',
    unlocked: true,
    items: [
      { id: 'w-ai', char: 'あい', romaji: 'ai', meaning: '愛、喜歡的心情', confusable: ['w-ao', 'w-oi'] },
      { id: 'w-ie', char: 'いえ', romaji: 'ie', meaning: '家、房子', confusable: ['w-ue'] },
      { id: 'w-ue', char: 'うえ', romaji: 'ue', meaning: '上面', confusable: ['w-ie'] },
      { id: 'w-oi', char: 'おい', romaji: 'oi', meaning: '喂！（打招呼用語）', confusable: ['w-ai', 'w-ao'] },
      { id: 'w-ao', char: 'あお', romaji: 'ao', meaning: '藍色、青色', confusable: ['w-ai', 'w-oi'] },
      { id: 'w-iie', char: 'いいえ', romaji: 'iie', meaning: '不、不是', confusable: ['w-aoi', 'w-ooi'] },
      { id: 'w-aoi', char: 'あおい', romaji: 'aoi', meaning: '藍色的（形容詞）', confusable: ['w-ooi', 'w-iie'] },
      { id: 'w-ooi', char: 'おおい', romaji: 'ooi', meaning: '多的', confusable: ['w-aoi', 'w-iie'] },
    ],
  },
];

export function getWordGroup(groupId) {
  return WORD_GROUPS.find((g) => g.id === groupId);
}
