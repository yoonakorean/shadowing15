// 跟讀驗證：
// 1) Chrome / Edge 等支援 SpeechRecognition 的瀏覽器 -> 自動辨識並比對答案
// 2) 其他瀏覽器 -> 退化為「錄音＋重播＋使用者自我核對」模式
//    （所有主流瀏覽器都支援 MediaRecorder，至少能做到「開口練習」這個動作）

const SpeechRecognitionCtor =
  window.SpeechRecognition || window.webkitSpeechRecognition || null;

export function getSTTMode() {
  return SpeechRecognitionCtor ? 'auto' : 'self-check';
}

function normalize(s) {
  return (s || '')
    .replace(/[\s。、！？\.\,\!\?]/g, '')
    .trim();
}

// 自動辨識模式：回傳 { transcript, correct }
export function listenAndCheck(target, { timeoutMs = 4000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!SpeechRecognitionCtor) {
      reject(new Error('SpeechRecognition not supported'));
      return;
    }
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'ja-JP';
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;

    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        recognition.stop();
        resolve({ transcript: '', correct: false, timedOut: true });
      }
    }, timeoutMs);

    recognition.onresult = (event) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const alts = Array.from(event.results[0]).map((r) => normalize(r.transcript));
      const targetNorm = normalize(target);
      const correct = alts.some(
        (a) => a === targetNorm || a.includes(targetNorm) || targetNorm.includes(a)
      );
      resolve({ transcript: alts[0] || '', correct });
    };

    recognition.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ transcript: '', correct: false, error: true });
    };

    recognition.onend = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ transcript: '', correct: false });
      }
    };

    try {
      recognition.start();
    } catch (e) {
      clearTimeout(timer);
      reject(e);
    }
  });
}

// 自我核對模式：錄音後回傳一個可播放的 URL，由使用者自行判斷念得對不對
let mediaStream = null;

export async function startRecording() {
  mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(mediaStream);
  const chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const stopped = new Promise((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'audio/webm' });
      resolve(URL.createObjectURL(blob));
    };
  });
  recorder.start();
  return {
    stop: async () => {
      recorder.stop();
      const url = await stopped;
      if (mediaStream) {
        mediaStream.getTracks().forEach((t) => t.stop());
        mediaStream = null;
      }
      return url;
    },
  };
}
