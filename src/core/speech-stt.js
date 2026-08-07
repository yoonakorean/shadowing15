// 跟讀驗證：
// 1) Chrome / Edge 等支援 SpeechRecognition 的瀏覽器 -> 自動辨識並比對答案
// 2) 其他瀏覽器（含 iOS Safari / iOS Chrome）-> 退化為「錄音＋重播＋使用者自我核對」模式
//
// 這個檔案刻意把每一步都做明確的成功/失敗回報，不吞掉任何錯誤，
// 是因為先前遇到「錄音其實沒成功，畫面卻沒有任何提示」的問題。

const SpeechRecognitionCtor =
  window.SpeechRecognition || window.webkitSpeechRecognition || null;

export function getSTTMode() {
  return SpeechRecognitionCtor ? 'auto' : 'self-check';
}

function normalize(s) {
  return (s || '').replace(/[\s。、！？.,!?]/g, '').trim();
}

// ---------- 自動辨識模式 ----------
// 回傳 { transcript, correct, heardSomething, timedOut, error }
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
        resolve({ transcript: '', correct: false, heardSomething: false, timedOut: true });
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
      resolve({ transcript: alts[0] || '', correct, heardSomething: !!alts[0] });
    };

    recognition.onerror = (event) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ transcript: '', correct: false, heardSomething: false, error: event.error || 'unknown' });
    };

    recognition.onend = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ transcript: '', correct: false, heardSomething: false });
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

// ---------- 錄音自我核對模式 ----------

// 依序嘗試瀏覽器實際支援的錄音格式，不寫死格式
// （iOS Safari/Chrome 底層都是 WebKit，不支援 audio/webm，只能用 audio/mp4）
const MIME_CANDIDATES = [
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
];

function pickSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return null; // 完全沒有 MediaRecorder，或太舊不支援檢查
  }
  return MIME_CANDIDATES.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  // 找不到明確支援的也回傳空字串，讓瀏覽器自己選預設格式，好過直接判定不支援
}

function describeGetUserMediaError(err) {
  const name = err && err.name;
  if (!window.isSecureContext) {
    return { code: 'insecure-context', message: '這個頁面不是 HTTPS 或 localhost，瀏覽器會直接封鎖麥克風存取。' };
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return { code: 'permission-denied', message: '麥克風權限被拒絕，請到瀏覽器或系統設定裡允許此網站使用麥克風。' };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return { code: 'no-device', message: '找不到麥克風裝置。' };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return { code: 'device-busy', message: '麥克風可能正被其他 App 占用，請關閉其他正在使用麥克風的程式再試一次。' };
  }
  return { code: 'unknown', message: `無法取得麥克風：${name || err}` };
}

// 開始錄音。成功時回傳 { stop } ；失敗時 reject 一個帶有 code/message 的物件。
export async function startRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw { code: 'unsupported', message: '這個瀏覽器不支援錄音功能（getUserMedia 不存在）。' };
  }
  if (typeof MediaRecorder === 'undefined') {
    throw { code: 'unsupported', message: '這個瀏覽器不支援 MediaRecorder，無法錄音。' };
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    throw describeGetUserMediaError(err);
  }

  const mimeType = pickSupportedMimeType();
  const recorderOptions = mimeType ? { mimeType } : undefined;

  let recorder;
  try {
    recorder = new MediaRecorder(stream, recorderOptions);
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    throw { code: 'recorder-init-failed', message: `建立錄音器失敗：${err.message || err}` };
  }

  const chunks = [];
  let recorderError = null;

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  recorder.onerror = (e) => {
    recorderError = e.error || e;
  };

  const stopped = new Promise((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start();

  return {
    stop: async () => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
        await stopped;
      }
      stream.getTracks().forEach((t) => t.stop());

      if (recorderError) {
        throw { code: 'recorder-error', message: `錄音過程發生錯誤：${recorderError}` };
      }
      if (chunks.length === 0) {
        throw { code: 'no-data', message: '沒有收到任何錄音資料（可能麥克風沒有實際收音）。' };
      }

      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
      if (blob.size === 0) {
        throw { code: 'empty-blob', message: '錄到的檔案是空的。' };
      }
      return blob;
    },
  };
}

// 驗證錄音是否「真的有內容」：能解碼、有長度、不是幾乎靜音。
// 回傳 { ok, reason, durationSec, rms }
export async function validateRecording(blob, { minDurationSec = 0.2, silenceRmsThreshold = 0.01 } = {}) {
  let arrayBuffer;
  try {
    arrayBuffer = await blob.arrayBuffer();
  } catch {
    return { ok: false, reason: 'unreadable', message: '無法讀取錄音檔案。' };
  }

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    // 沒有 AudioContext 可用時，退回只做基本的檔案大小檢查，不假裝驗證了音量
    return blob.size > 500
      ? { ok: true, reason: 'basic-size-check-only', durationSec: null, rms: null }
      : { ok: false, reason: 'too-small', message: '錄音檔案太小，可能沒有錄到聲音。' };
  }

  const ctx = new AudioCtx();
  let audioBuffer;
  try {
    // decodeAudioData 在部分瀏覽器只支援 callback 寫法，這裡兩種都相容
    audioBuffer = await new Promise((resolve, reject) => {
      const maybePromise = ctx.decodeAudioData(arrayBuffer.slice(0), resolve, reject);
      if (maybePromise && maybePromise.then) maybePromise.then(resolve, reject);
    });
  } catch {
    ctx.close();
    return { ok: false, reason: 'undecodable', message: '這段錄音無法解碼，可能格式有問題或完全沒有錄到東西。' };
  }

  const durationSec = audioBuffer.duration;
  const channelData = audioBuffer.getChannelData(0);
  let sumSquares = 0;
  for (let i = 0; i < channelData.length; i++) {
    sumSquares += channelData[i] * channelData[i];
  }
  const rms = Math.sqrt(sumSquares / channelData.length);
  ctx.close();

  if (durationSec < minDurationSec) {
    return { ok: false, reason: 'too-short', durationSec, rms, message: '錄音時間太短，再多念一下試試。' };
  }
  if (rms < silenceRmsThreshold) {
    return { ok: false, reason: 'silent', durationSec, rms, message: '幾乎沒有收到聲音，麥克風可能沒有正確收音，再試一次。' };
  }
  return { ok: true, reason: 'ok', durationSec, rms };
}
