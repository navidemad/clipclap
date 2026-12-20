(async () => {
  const post = (phase, data = {}) => fetch(location.pathname, { method: 'POST', body: JSON.stringify({ phase, ...data }) });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const once = (target, name) =>
    new Promise((resolve, reject) => {
      target.addEventListener(name, resolve, { once: true });
      target.addEventListener('error', () => reject(new Error(name + ' / ' + target.error?.message)), { once: true });
    });
  const result = {};
  try {
    await new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        if (document.querySelector('[aria-label="Nouveau projet"]')) {
          observer.disconnect();
          resolve();
        }
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    });
    await post('ready', { ua: navigator.userAgent });
    await wait(2000);
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.width = 360;
    document.body.prepend(v);
    const start = performance.now();
    const loaded = once(v, 'loadeddata');
    v.src = '/film.mp4';
    await loaded;

    result.dimensions = [v.videoWidth, v.videoHeight];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    function pixel() {
      ctx.drawImage(v, 0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    }
    const first = once(v, 'seeked');
    v.currentTime = 0.5;
    await first;
    result.red = pixel();
    result.frameMs = Math.round(performance.now() - start);
    const seek = once(v, 'seeked');
    v.currentTime = 3;
    await seek;
    result.blue = pixel();
    const audio = new OfflineAudioContext(1, 48000, 48000);
    const data = await (await fetch('/film.mp4')).arrayBuffer();
    const decoded = await audio.decodeAudioData(data);
    result.audioSeconds = decoded.duration;
    result.peak = decoded
      .getChannelData(0)
      .subarray(0, 48000)
      .reduce((max, x) => Math.max(max, Math.abs(x)), 0);
    try {
      await v.play();
      result.play = 'auto';
    } catch (e) {
      if (e.name !== 'NotAllowedError' || !navigator.userAgent.includes('AppleWebKit') || navigator.userAgent.includes('Chrome')) throw e;
      result.play = 'native';
      await new Promise((ok, fail) => {
        window.playFromHost = () => {
          delete window.playFromHost;
          v.play().then(ok, fail);
        };
      });
    }
    await post('playing', result);
    await wait(1650);
    result.position = v.currentTime;
    result.dropped = v.getVideoPlaybackQuality?.().droppedVideoFrames;
    v.pause();
    await post('done', result);
  } catch (e) {
    await post('error', { ...result, error: String(e) });
  }
})();
