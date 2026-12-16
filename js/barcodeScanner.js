/**
 * NutriSnap バーコードスキャナー (Android Chrome BarcodeDetector + フォールバック対応)
 */
window.NutriSnap = window.NutriSnap || {};

(function (NS) {
  let mediaStream = null;
  let rafId = null;
  let html5Scanner = null;
  let isScanning = false;

  const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

  function loadFallbackLibrary() {
    return new Promise((resolve, reject) => {
      if (window.Html5Qrcode) {
        resolve(window.Html5Qrcode);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
      // CDN改ざん対策: 実ファイルから計算したSRIハッシュで検証する
      script.integrity = 'sha384-c9d8RFSL+u3exBOJ4Yp3HUJXS4znl9f+z66d1y54ig+ea249SpqR+w1wyvXz/lk+';
      script.crossOrigin = 'anonymous';
      script.async = true;
      script.onload = () => {
        if (window.Html5Qrcode) resolve(window.Html5Qrcode);
        else reject(new Error('バーコード読み取りライブラリの初期化に失敗しました'));
      };
      script.onerror = () => reject(new Error('バーコード読み取りライブラリの読み込みに失敗しました（オフラインの可能性があります）'));
      document.head.appendChild(script);
    });
  }

  function supportsNativeDetector() {
    return typeof window.BarcodeDetector === 'function';
  }

  async function stop() {
    isScanning = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    if (html5Scanner) {
      try {
        await html5Scanner.stop();
      } catch (_) {}
      try {
        html5Scanner.clear();
      } catch (_) {}
      html5Scanner = null;
    }
  }

  /**
   * 背面カメラを起動してリアルタイムにバーコードを読み取る
   */
  async function start(videoEl, fallbackContainerId, onDetected, onError) {
    await stop();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onError(new Error('このブラウザ環境ではカメラを起動できません。HTTPS接続（スマホ）か、下のバーコード番号手入力・写真読み取りをお使いください。'));
      return;
    }

    isScanning = true;

    // 1. Android Chrome 等のネイティブ BarcodeDetector（最速・オフラインOK）
    if (supportsNativeDetector()) {
      try {
        const detector = new window.BarcodeDetector({ formats: FORMATS });
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          },
          audio: false
        });

        videoEl.srcObject = mediaStream;
        videoEl.setAttribute('playsinline', 'true');
        await videoEl.play();

        let lastScanTime = 0;
        const loop = async (now) => {
          if (!isScanning) return;
          if (now - lastScanTime >= 160 && videoEl.readyState >= 2) {
            lastScanTime = now;
            try {
              const barcodes = await detector.detect(videoEl);
              if (barcodes && barcodes.length > 0) {
                const rawVal = (barcodes[0].rawValue || '').replace(/\D/g, '');
                if (rawVal.length >= 8) {
                  if (navigator.vibrate) navigator.vibrate(70);
                  await stop();
                  onDetected(rawVal);
                  return;
                }
              }
            } catch (_) {}
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
        return 'native';
      } catch (err) {
        await stop();
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          onError(new Error('カメラの使用が許可されていません。ブラウザの設定でカメラを許可してください。'));
          return;
        }
        // カメラ未接続やネイティブ失敗時はフォールバックまたはエラー通知
      }
    }

    // 2. フォールバック（html5-qrcode）
    try {
      const Html5Qrcode = await loadFallbackLibrary();
      html5Scanner = new Html5Qrcode(fallbackContainerId);
      await html5Scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 130 } },
        async (decodedText) => {
          const clean = String(decodedText || '').replace(/\D/g, '');
          if (clean.length >= 8) {
            if (navigator.vibrate) navigator.vibrate(70);
            await stop();
            onDetected(clean);
          }
        },
        () => {}
      );
      return 'fallback';
    } catch (err) {
      await stop();
      onError(new Error(err && err.message ? err.message : 'カメラの起動に失敗しました。下のJANコード手入力をお試しください。'));
    }
  }

  /**
   * 撮影した写真ファイルからバーコードを読み取る
   */
  async function scanImageFile(file) {
    if (!file) throw new Error('画像ファイルがありません');

    if (supportsNativeDetector()) {
      const bitmap = await createImageBitmap(file);
      const detector = new window.BarcodeDetector({ formats: FORMATS });
      const codes = await detector.detect(bitmap);
      if (codes && codes.length > 0) {
        const val = (codes[0].rawValue || '').replace(/\D/g, '');
        if (val.length >= 8) return val;
      }
    }

    // フォールバック
    try {
      const Html5Qrcode = await loadFallbackLibrary();
      const tempId = 'barcodeTempFileRegion';
      let tempDiv = document.getElementById(tempId);
      if (!tempDiv) {
        tempDiv = document.createElement('div');
        tempDiv.id = tempId;
        tempDiv.style.display = 'none';
        document.body.appendChild(tempDiv);
      }
      const scanner = new Html5Qrcode(tempId);
      const text = await scanner.scanFile(file, false);
      scanner.clear();
      const clean = String(text || '').replace(/\D/g, '');
      if (clean.length >= 8) return clean;
    } catch (_) {}

    throw new Error('画像からバーコードを読み取れませんでした。バーコードにピントを合わせて撮影するか、数字を手入力してください。');
  }

  NS.BarcodeScanner = {
    supportsNativeDetector,
    start,
    stop,
    scanImageFile
  };
})(window.NutriSnap);
