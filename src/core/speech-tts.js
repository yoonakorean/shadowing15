// 語音合成：使用瀏覽器原生 SpeechSynthesis API 播放日文發音
let cachedVoice = null;
let voicesReady = false;

function loadVoices() {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth) return resolve([]);
    const existing = synth.getVoices();
    if (existing.length) {
      resolve(existing);
      return;
    }
    synth.onvoiceschanged = () => {
      resolve(synth.getVoices());
    };
    // 保險：部分瀏覽器不會觸發 onvoiceschanged
    setTimeout(() => resolve(synth.getVoices()), 800);
  });
}

export async function initTTS() {
  if (voicesReady) return;
  if (!window.speechSynthesis) {
    voicesReady = true;
    return;
  }
  const voices = await loadVoices();
  cachedVoice =
    voices.find((v) => v.lang === 'ja-JP') ||
    voices.find((v) => v.lang && v.lang.startsWith('ja')) ||
    null;
  voicesReady = true;
}

export function isTTSAvailable() {
  return !!window.speechSynthesis;
}

export function hasJapaneseVoice() {
  return !!cachedVoice;
}

export function speak(text, { rate = 0.85 } = {}) {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) {
      resolve(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ja-JP';
    if (cachedVoice) utter.voice = cachedVoice;
    utter.rate = rate;
    utter.onend = () => resolve(true);
    utter.onerror = () => resolve(false);
    window.speechSynthesis.speak(utter);
  });
}
