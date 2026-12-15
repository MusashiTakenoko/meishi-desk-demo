// Only start the local OCR worker when the user selects a photo.
(() => {
  const workerURL = new URL('vendor/ocr/worker.js', document.currentScript.src);
  let active = null;

  window.cancelBusinessCardRead = () => active?.abort();

  window.readBusinessCard = async (imageDataUrl, onProgress = () => {}) => {
    active?.abort();
    if (!/^data:image\/(?:png|jpeg|webp|bmp|gif|avif);base64,/i.test(imageDataUrl)) {
      throw new TypeError('画像を読み込めませんでした');
    }
    const controller = new AbortController();
    const worker = new Worker(workerURL);
    active = controller;
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('読み取りがタイムアウトしました')), 90000);
        controller.signal.onabort = () => reject(new DOMException('読み取りを中止しました', 'AbortError'));
        worker.onerror = () => reject(new Error('読み取り機能を起動できませんでした'));
        worker.onmessage = ({data}) => {
          if (controller.signal.aborted) return;
          if (data.error) reject(new Error(data.error));
          else if (data.result) resolve(data.result);
          else onProgress(data.progress);
        };
        worker.postMessage(imageDataUrl);
      });
    } finally {
      clearTimeout(timer);
      worker.terminate();
      if (active === controller) active = null;
    }
  };
})();
