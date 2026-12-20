(async () => {
  const post = (phase, data = {}) => fetch(location.pathname, { method: 'POST', body: JSON.stringify({ phase, ...data }) });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const once = (target, name) =>
    new Promise((resolve, reject) => {
      target.addEventListener(name, resolve, { once: true });
      target.addEventListener('error', () => reject(new Error(name + ' / ' + target.error?.message)), { once: true });
    });
  window.addEventListener('error', (event) => {
    if (event.message) void post('error', { error: event.message });
  });
  window.addEventListener('unhandledrejection', (event) => void post('error', { error: String(event.reason) }));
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
    canvas.width = 360;
    canvas.height = 640;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const timings = [];
    for (const time of [0.5, 5, 1, 4, 1.5, 3]) {
      const t = performance.now();
      const seek = once(v, 'seeked');
      v.currentTime = time;
      await seek;
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const [red, , blue] = ctx.getImageData(10, 10, 1, 1).data;
      if (time < 2 ? red < 200 || blue > 70 : blue < 200 || red > 70) throw new Error(`Image incorrecte à ${time} s`);
      if (!canvas.toDataURL('image/jpeg', 0.85).startsWith('data:image/jpeg;')) throw new Error('Capture JPEG impossible');
      timings.push(performance.now() - t);
      if (time === 0.5) result.frameMs = Math.round(performance.now() - start);
    }
    result.sixMs = Math.round(performance.now() - start);
    result.seeks = timings;
    result.seekMs = timings.slice(1).sort((a, b) => a - b)[2];
    const decode = performance.now();
    const audio = new OfflineAudioContext(1, 48000, 48000);
    const data = await (await fetch('/film.mp4')).arrayBuffer();
    const decoded = await audio.decodeAudioData(data);
    result.audioMs = Math.round(performance.now() - decode);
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
    // Mesurer le chemin du clic au recalcul de la mise en page, avant la peinture.
    const navigation = [];
    for (const label of ['Réglages', 'Dépannage et journal', 'Réglages', 'Dépannage et journal']) {
      const button = document.querySelector(`nav[aria-label="Studio"] button[aria-label="${label}"]`);
      const t = performance.now();
      button.click();
      await Promise.resolve();
      if (document.querySelector('main h1')?.textContent.trim() !== label || !document.querySelector('main').offsetHeight)
        throw new Error(`Navigation impossible vers ${label}`);
      navigation.push(performance.now() - t);
    }
    result.settingsMs = navigation[0];
    result.helpMs = navigation[1];
    await wait(1650);
    result.position = v.currentTime;
    result.dropped = v.getVideoPlaybackQuality?.().droppedVideoFrames;
    v.pause();
    await post('done', result);
  } catch (e) {
    await post('error', { ...result, error: String(e) });
  }
})();
