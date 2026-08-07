import { KANA_GROUPS } from './data/kana.js';
import { WORD_GROUPS } from './data/words.js';
import { LessonEngine } from './core/lesson-engine.js';
import { initTTS, speak, isTTSAvailable, hasJapaneseVoice } from './core/speech-tts.js';
import { getSTTMode, listenAndCheck, startRecording, validateRecording } from './core/speech-stt.js';
import { checkStrokes } from './core/stroke-check.js';
import { createTraceCanvas } from './ui/trace-canvas.js';
import { stampHanko } from './ui/hanko.js';
import { markGroupComplete, isGroupComplete } from './core/progress-store.js';

const app = document.getElementById('app');

let engine = null;
let phaseConfig = null; // { label, items, includeWriting, onComplete }
let cardState = null;
let traceCtl = null;

initTTS();

// ---------- 畫面：開始 ----------
function renderStart() {
  const sttMode = getSTTMode();
  app.innerHTML = `
    <section class="screen start-screen">
      <p class="eyebrow">開口練習・五十音</p>
      <h1 class="title">聲になる</h1>
      <p class="subtitle">先開口，再過關。看字會念、聽音會選，才算真的學會。</p>

      <div class="start-cards">
        <div class="info-card">
          <span class="info-icon">🔊</span>
          <p>看字＋聽發音</p>
        </div>
        <div class="info-card">
          <span class="info-icon">🎙️</span>
          <p>跟讀＋開口驗證</p>
        </div>
        <div class="info-card">
          <span class="info-icon">✏️</span>
          <p>臨摹＋筆畫檢查</p>
        </div>
      </div>

      <button id="start-btn" class="btn btn-primary btn-lg">開始學習 あ行</button>

      <p class="note">
        ${
          sttMode === 'auto'
            ? '這個瀏覽器支援自動語音辨識，會即時判斷你念得對不對。'
            : '這個瀏覽器不支援自動語音辨識，會改用「錄音重播、自我核對」的方式練習開口。'
        }
        ${isTTSAvailable() ? '' : '（注意：此瀏覽器不支援語音播放）'}
      </p>
    </section>
  `;
  document.getElementById('start-btn').addEventListener('click', beginKanaPhase);
}

// ---------- 流程控制 ----------
function beginKanaPhase() {
  const group = KANA_GROUPS.find((g) => g.id === 'a-row');
  engine = new LessonEngine(group.items, { masteryTarget: 2, minGap: 1 });
  phaseConfig = {
    label: group.label,
    includeWriting: true,
    onComplete: () => {
      markGroupComplete(group.id);
      renderIntermission({
        title: 'あ行 五個字都學會了！',
        desc: '接下來挑戰 8 個只用 あいうえお 組成的單字。',
        buttonLabel: '挑戰單字關卡',
        onNext: beginWordPhase,
      });
    },
  };
  advanceCard();
}

function beginWordPhase() {
  const group = WORD_GROUPS.find((g) => g.id === 'a-row-words');
  engine = new LessonEngine(group.items, { masteryTarget: 2, minGap: 1 });
  phaseConfig = {
    label: group.label,
    includeWriting: false,
    onComplete: () => {
      markGroupComplete(group.id);
      renderFinal();
    },
  };
  advanceCard();
}

function advanceCard() {
  const card = engine.next();
  if (!card) {
    phaseConfig.onComplete();
    return;
  }
  cardState = {
    audioPlayed: false,
    shadowAttempted: false,
    shadowResult: null,
    traceAttempted: false,
    tracePassed: false,
    quiz: { selectedId: null, confirmed: false, correct: null },
  };
  if (card.type === 'teach') {
    renderTeachCard(card);
  } else {
    renderQuizCard(card);
  }
}

// ---------- 共用：進度條 ----------
function renderProgressDots() {
  const dots = engine.items
    .map((it) => {
      const m = engine.mastery.get(it.id) || 0;
      const state = m >= engine.masteryTarget ? 'done' : engine.taught.has(it.id) ? 'active' : 'pending';
      return `<span class="dot dot-${state}" title="${it.char || it.romaji}">${
        state === 'done' ? '✓' : it.char ? it.char[0] : ''
      }</span>`;
    })
    .join('');
  return `
    <div class="progress-head">
      <span class="progress-label">${phaseConfig.label}</span>
      <div class="progress-dots">${dots}</div>
    </div>
  `;
}

// ---------- 教學卡 ----------
function renderTeachCard(card) {
  const item = card.item;
  const displayChar = item.char;
  const includeWriting = phaseConfig.includeWriting;

  app.innerHTML = `
    <section class="screen lesson-screen">
      ${renderProgressDots()}
      <div class="card teach-card">
        <p class="card-kicker">新字卡</p>
        <div class="kana-display">${displayChar}</div>
        <p class="romaji">${item.romaji}${item.meaning ? ` ・ ${item.meaning}` : ''}</p>
        <button id="play-audio" class="btn btn-audio">🔊 播放發音</button>

        <div class="step-block">
          <p class="step-title">1. 跟著念一次</p>
          <div id="shadow-area"></div>
        </div>

        ${
          includeWriting
            ? `<div class="step-block">
                <p class="step-title">2. 臨摹寫一次</p>
                <div id="trace-area"></div>
               </div>`
            : ''
        }

        <button id="next-btn" class="btn btn-primary btn-lg" disabled>下一張</button>
      </div>
    </section>
  `;

  document.getElementById('play-audio').addEventListener('click', () => {
    speak(displayChar);
  });
  // 進卡自動播放一次
  speak(displayChar);

  mountShadowPractice(document.getElementById('shadow-area'), displayChar, () => {
    cardState.shadowAttempted = true;
    checkNextEnabled();
  });

  if (includeWriting) {
    mountTracePractice(document.getElementById('trace-area'), item, () => {
      cardState.traceAttempted = true;
      checkNextEnabled();
    });
  }

  document.getElementById('next-btn').addEventListener('click', advanceCard);
}

function checkNextEnabled() {
  const nextBtn = document.getElementById('next-btn');
  if (!nextBtn) return;
  const needsWriting = phaseConfig.includeWriting;
  const ok = cardState.shadowAttempted && (!needsWriting || cardState.traceAttempted);
  nextBtn.disabled = !ok;
}

// ---------- 跟讀練習（自動辨識 or 自我核對）----------
function mountShadowPractice(container, targetText, onAttempted) {
  const mode = getSTTMode();
  let failCount = 0;

  function renderSkipLink(status) {
    if (failCount < 2) return;
    if (container.querySelector('#skip-shadow')) return;
    const p = document.createElement('p');
    p.innerHTML = '<a href="#" id="skip-shadow" class="skip-link">麥克風一直不順利？先跳過這步，用眼睛學就好</a>';
    container.appendChild(p);
    p.querySelector('#skip-shadow').addEventListener('click', (e) => {
      e.preventDefault();
      status.innerHTML = '<span class="warn">已跳過跟讀練習。</span>';
      onAttempted();
    });
  }

  if (mode === 'auto') {
    container.innerHTML = `
      <button id="shadow-btn" class="btn btn-secondary">🎙️ 開始跟讀</button>
      <p id="shadow-status" class="shadow-status"></p>
    `;
    const btn = container.querySelector('#shadow-btn');
    const status = container.querySelector('#shadow-status');
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      status.textContent = '聆聽中…請開口念出來';
      try {
        const result = await listenAndCheck(targetText);
        if (result.correct) {
          status.innerHTML = '<span class="ok">✓ 念對了！</span>';
          stampHanko(container);
          onAttempted();
        } else if (result.timedOut || !result.heardSomething) {
          failCount++;
          status.innerHTML = '<span class="warn">沒聽到聲音，確認一下麥克風權限，再試一次？</span>';
          renderSkipLink(status);
        } else {
          failCount++;
          status.innerHTML = `<span class="warn">好像不太一樣，聽到的是「${
            result.transcript || '…'
          }」，再試一次？</span>`;
          renderSkipLink(status);
        }
      } catch (e) {
        failCount++;
        status.innerHTML = '<span class="warn">麥克風權限未開啟，無法自動辨識。</span>';
        renderSkipLink(status);
      }
      btn.disabled = false;
    });
  } else {
    container.innerHTML = `
      <button id="rec-btn" class="btn btn-secondary">🎙️ 開始錄音</button>
      <p id="shadow-status" class="shadow-status"></p>
      <div id="playback-area"></div>
    `;
    const btn = container.querySelector('#rec-btn');
    const status = container.querySelector('#shadow-status');
    const playbackArea = container.querySelector('#playback-area');
    let activeRecorder = null;
    let isRecording = false;

    btn.addEventListener('click', async () => {
      if (!isRecording) {
        // 開始錄音
        playbackArea.innerHTML = '';
        btn.disabled = true;
        status.textContent = '準備麥克風中…';
        try {
          activeRecorder = await startRecording();
          isRecording = true;
          btn.disabled = false;
          btn.textContent = '⏹ 停止錄音';
          status.textContent = '錄音中…念完再按一次停止';
        } catch (err) {
          btn.disabled = false;
          failCount++;
          status.innerHTML = `<span class="warn">${err.message || '無法開始錄音。'}</span>`;
          renderSkipLink(status);
        }
      } else {
        // 停止錄音並驗證
        btn.disabled = true;
        btn.textContent = '檢查錄音中…';
        try {
          const blob = await activeRecorder.stop();
          activeRecorder = null;
          isRecording = false;
          btn.disabled = false;
          btn.textContent = '🎙️ 開始錄音';

          const check = await validateRecording(blob);
          if (!check.ok) {
            failCount++;
            status.innerHTML = `<span class="warn">${check.message || '這段錄音好像不太對，再試一次？'}</span>`;
            renderSkipLink(status);
            return;
          }

          const url = URL.createObjectURL(blob);
          status.textContent = '錄好了，聽聽看念得像不像：';
          playbackArea.innerHTML = `
            <audio controls src="${url}"></audio>
            <div class="self-check-btns">
              <button id="sound-ok" class="btn btn-small btn-ok">念對了</button>
              <button id="sound-retry" class="btn btn-small">再試一次</button>
            </div>
          `;
          playbackArea.querySelector('#sound-ok').addEventListener('click', () => {
            status.innerHTML = '<span class="ok">✓ 太好了！</span>';
            stampHanko(container);
            onAttempted();
          });
          playbackArea.querySelector('#sound-retry').addEventListener('click', () => {
            playbackArea.innerHTML = '';
            status.textContent = '';
          });
        } catch (err) {
          isRecording = false;
          btn.disabled = false;
          btn.textContent = '🎙️ 開始錄音';
          failCount++;
          status.innerHTML = `<span class="warn">${err.message || '錄音失敗，再試一次？'}</span>`;
          renderSkipLink(status);
        }
      }
    });
  }
}

// ---------- 描寫練習 ----------
function mountTracePractice(container, item, onAttempted) {
  container.innerHTML = `
    <div id="trace-canvas-slot"></div>
    <div class="trace-btns">
      <button id="trace-undo" class="btn btn-small">上一筆</button>
      <button id="trace-clear" class="btn btn-small">重寫</button>
      <button id="trace-done" class="btn btn-secondary">完成描寫</button>
    </div>
    <p id="trace-status" class="shadow-status"></p>
  `;
  const slot = container.querySelector('#trace-canvas-slot');
  const status = container.querySelector('#trace-status');

  traceCtl = createTraceCanvas({ char: item.char, size: Math.min(340, window.innerWidth - 64) });
  slot.appendChild(traceCtl.element);

  container.querySelector('#trace-undo').addEventListener('click', () => traceCtl.undo());
  container.querySelector('#trace-clear').addEventListener('click', () => traceCtl.reset());
  container.querySelector('#trace-done').addEventListener('click', () => {
    const result = checkStrokes(traceCtl.getStrokes(), item.strokes);
    if (result.passed) {
      status.innerHTML = '<span class="ok">✓ 筆畫方向大致正確！</span>';
      stampHanko(container);
    } else if (!result.strokeCountOk) {
      status.innerHTML = `<span class="warn">筆畫數畫了 ${result.actualCount} 筆，這個字大約是 ${result.expectedCount} 筆，要不要重寫看看？</span>`;
    } else {
      status.innerHTML = '<span class="warn">方向好像不太一樣，可以參考底圖再寫一次，也可以直接繼續。</span>';
    }
    onAttempted();
  });
}

// ---------- 測驗卡 ----------
function renderQuizCard(card) {
  const item = card.item;
  const options = engine.quizOptions(card.itemId, 4);

  app.innerHTML = `
    <section class="screen lesson-screen">
      ${renderProgressDots()}
      <div class="card quiz-card">
        <p class="card-kicker">聽音選字</p>
        <button id="play-audio" class="btn btn-audio btn-audio-lg">🔊 再聽一次</button>
        <div id="options-grid" class="options-grid"></div>
        <button id="confirm-btn" class="btn btn-primary btn-lg" disabled>確認</button>
        <p id="quiz-status" class="shadow-status"></p>
      </div>
    </section>
  `;

  speak(item.char);
  document.getElementById('play-audio').addEventListener('click', () => speak(item.char));

  const grid = document.getElementById('options-grid');
  options.forEach((opt) => {
    const b = document.createElement('button');
    b.className = 'option-btn';
    b.textContent = opt.char;
    b.dataset.id = opt.id;
    b.addEventListener('click', () => {
      speak(opt.char);
      if (cardState.quiz.confirmed) return;
      grid.querySelectorAll('.option-btn').forEach((el) => el.classList.remove('selected'));
      b.classList.add('selected');
      cardState.quiz.selectedId = opt.id;
      document.getElementById('confirm-btn').disabled = false;
    });
    grid.appendChild(b);
  });

  document.getElementById('confirm-btn').addEventListener('click', () => {
    if (cardState.quiz.confirmed || !cardState.quiz.selectedId) return;
    cardState.quiz.confirmed = true;
    const correct = cardState.quiz.selectedId === card.itemId;
    cardState.quiz.correct = correct;
    engine.recordQuizResult(card.itemId, correct);

    const status = document.getElementById('quiz-status');
    grid.querySelectorAll('.option-btn').forEach((el) => {
      el.disabled = true;
      if (el.dataset.id === card.itemId) el.classList.add('correct');
      else if (el.classList.contains('selected')) el.classList.add('wrong');
    });

    if (correct) {
      status.innerHTML = '<span class="ok">✓ 答對了！</span>';
      stampHanko(document.querySelector('.quiz-card'));
    } else {
      status.innerHTML = `<span class="warn">答錯了，正確答案是「${item.char}」，等等會再考一次。</span>`;
    }

    const confirmBtn = document.getElementById('confirm-btn');
    confirmBtn.textContent = '下一張';
    confirmBtn.disabled = false;
    confirmBtn.onclick = advanceCard;
  });
}

// ---------- 過場 / 結束畫面 ----------
function renderIntermission({ title, desc, buttonLabel, onNext }) {
  app.innerHTML = `
    <section class="screen intermission-screen">
      <div class="hanko-big">合格</div>
      <h2 class="title">${title}</h2>
      <p class="subtitle">${desc}</p>
      <button id="next-phase-btn" class="btn btn-primary btn-lg">${buttonLabel}</button>
    </section>
  `;
  document.getElementById('next-phase-btn').addEventListener('click', onNext);
}

function renderFinal() {
  app.innerHTML = `
    <section class="screen intermission-screen">
      <div class="hanko-big">皆伝</div>
      <h2 class="title">あ行單字關卡完成！</h2>
      <p class="subtitle">
        あ・い・う・え・お 這五個字，還有 8 個相關單字，你已經能聽、能說、能寫了。<br />
        か行等更多關卡開發中，敬請期待。
      </p>
      <button id="restart-btn" class="btn btn-primary btn-lg">重新複習 あ行</button>
    </section>
  `;
  document.getElementById('restart-btn').addEventListener('click', beginKanaPhase);
}

renderStart();
