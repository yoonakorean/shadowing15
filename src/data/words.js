// 單字關卡：全部只由 あ い う え お 組成
export const WORD_GROUPS = [
  {
    id: 'a-row-words',
    label: 'あ行單字',
    requiresGroup: 'a-row',
    unlocked: true,
    items: [
      { id: 'w-ai', char: 'あい', romaji: 'ai', meaning: '愛、喜歡的心情' },
      { id: 'w-ie', char: 'いえ', romaji: 'ie', meaning: '家、房子' },
      { id: 'w-ue', char: 'うえ', romaji: 'ue', meaning: '上面' },
      { id: 'w-oi', char: 'おい', romaji: 'oi', meaning: '喂！（打招呼用語）' },
      { id: 'w-ao', char: 'あお', romaji: 'ao', meaning: '藍色、青色' },
      { id: 'w-iie', char: 'いいえ', romaji: 'iie', meaning: '不、不是' },
      { id: 'w-aoi', char: 'あおい', romaji: 'aoi', meaning: '藍色的（形容詞）' },
      { id: 'w-ooi', char: 'おおい', romaji: 'ooi', meaning: '多的' },
    ],
  },
];

export function getWordGroup(groupId) {
  return WORD_GROUPS.find((g) => g.id === groupId);
}
