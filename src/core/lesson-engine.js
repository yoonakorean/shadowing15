// 課程引擎：管理「教學卡」與「測驗卡」的出牌順序
// 規則：
// - 一開始依序教前兩個字，之後教學卡與測驗卡交錯出現
// - 測驗答對 -> 該字熟練度 +1，達標即視為學會
// - 測驗答錯 -> 熟練度 -1（下限 0），並重新插入「教學卡 + 測驗卡」，
//   但保證跟目前卡片之間至少間隔 minGap 張其他卡片（不會連續出現同一張）
// - 全部字熟練度達標即完成
export class LessonEngine {
  constructor(items, { masteryTarget = 2, minGap = 1 } = {}) {
    this.items = items;
    this.masteryTarget = masteryTarget;
    this.minGap = minGap;
    this.mastery = new Map(items.map((i) => [i.id, 0]));
    this.taught = new Set();
    this.queue = [];
    this.recentIds = [];
    this.finished = false;

    items.slice(0, 2).forEach((it) => {
      this.queue.push({ type: 'teach', itemId: it.id });
    });
  }

  get masteredCount() {
    return [...this.mastery.values()].filter((v) => v >= this.masteryTarget).length;
  }

  get progress() {
    return { mastered: this.masteredCount, total: this.items.length };
  }

  isComplete() {
    return this.masteredCount >= this.items.length;
  }

  _nextUntaughtItem() {
    return this.items.find((it) => !this.taught.has(it.id));
  }

  _pickReviewItemId({ excludeIds = [] } = {}) {
    const taughtItems = this.items.filter(
      (it) => this.taught.has(it.id) && !excludeIds.includes(it.id)
    );
    if (!taughtItems.length) return null;

    // 先滿足「跟最近顯示過的卡片間隔 minGap」這個硬性條件，
    // 只有在真的沒有其他候選字時（例如只學了一個字）才允許違反。
    const recentTail = this.recentIds.slice(-this.minGap);
    const spaced = taughtItems.filter((it) => !recentTail.includes(it.id));
    const candidates = spaced.length ? spaced : taughtItems;

    // 在滿足間隔條件的候選裡，優先選熟練度還沒達標的字；
    // 如果候選裡沒有未達標的字（例如唯一沒學會的字剛好被間隔排除），
    // 就退而求其次複習已學會的字，而不是違反間隔去選同一個字。
    const belowTarget = candidates.filter(
      (it) => this.mastery.get(it.id) < this.masteryTarget
    );
    const finalPool = belowTarget.length ? belowTarget : candidates;

    const weighted = [];
    finalPool.forEach((it) => {
      const w = this.masteryTarget - this.mastery.get(it.id) + 1;
      for (let i = 0; i < Math.max(w, 1); i++) weighted.push(it.id);
    });
    return weighted[Math.floor(Math.random() * weighted.length)];
  }

  _makeFillerCard(excludeId) {
    const untaught = this._nextUntaughtItem();
    if (untaught && untaught.id !== excludeId) {
      return { type: 'teach', itemId: untaught.id };
    }
    const reviewId = this._pickReviewItemId({ excludeIds: [excludeId] });
    if (reviewId) {
      return { type: 'quiz', itemId: reviewId };
    }
    return null; // 理論上不會發生（群組至少有 2 個字才會開始測驗）
  }

  _insertWithGap(card, minIndex = 0) {
    let idx = Math.max(minIndex, 0);
    // eslint-disable-next-line no-constant-condition
    while (true) {
      // 往前看：跟已經出過（recentIds）或即將排在插入點之前的卡片是否撞名
      const behindIds = [...this.recentIds, ...this.queue.slice(0, idx).map((c) => c.itemId)]
        .slice(-this.minGap);
      // 往後看：插入後緊接在後面的既有卡片是否撞名（否則會夾在兩張同字卡中間）
      const aheadIds = this.queue.slice(idx, idx + this.minGap).map((c) => c.itemId);
      const blocked = behindIds.includes(card.itemId) || aheadIds.includes(card.itemId);
      if (!blocked) break;
      if (idx >= this.queue.length) {
        const filler = this._makeFillerCard(card.itemId);
        if (!filler) break; // 找不到填補卡就只好直接放了
        this.queue.splice(idx, 0, filler);
      }
      idx++;
    }
    this.queue.splice(idx, 0, card);
    return idx;
  }

  next() {
    if (this.finished) return null;

    if (this.queue.length === 0) {
      const untaught = this._nextUntaughtItem();
      if (untaught) {
        this.queue.push({ type: 'teach', itemId: untaught.id });
      } else {
        const reviewId = this._pickReviewItemId();
        if (reviewId) this.queue.push({ type: 'quiz', itemId: reviewId });
      }
    }

    const card = this.queue.shift();
    if (!card) {
      this.finished = true;
      return null;
    }
    if (card.type === 'teach') this.taught.add(card.itemId);

    this.recentIds.push(card.itemId);
    if (this.recentIds.length > 12) this.recentIds.shift();

    return { ...card, item: this.items.find((i) => i.id === card.itemId) };
  }

  quizOptions(correctItemId, maxOptions = 4) {
    const taughtItems = this.items.filter((it) => this.taught.has(it.id));
    const distractors = taughtItems
      .filter((it) => it.id !== correctItemId)
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.min(maxOptions - 1, taughtItems.length - 1));
    const options = [this.items.find((i) => i.id === correctItemId), ...distractors];
    return options.sort(() => Math.random() - 0.5);
  }

  recordQuizResult(itemId, correct) {
    const cur = this.mastery.get(itemId) || 0;
    if (correct) {
      this.mastery.set(itemId, cur + 1);
    } else {
      this.mastery.set(itemId, Math.max(0, cur - 1));
      const teachIdx = this._insertWithGap({ type: 'teach', itemId }, 0);
      this._insertWithGap({ type: 'quiz', itemId }, teachIdx + 1);
    }
    if (this.isComplete()) this.finished = true;
  }
}
