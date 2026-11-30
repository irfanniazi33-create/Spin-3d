/**
 * Application bootstrap, resize listener, PWA offline registration, and Android lifecycle hooks.
 */
(function () {
  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    const ui = new window.GameUI();
    const game = new window.ArenaGame(canvas, ui);
    ui.attachGame(game);

    window.addEventListener('resize', () => game.resize());

    // Android lifecycle, hardware back & gyroscope sensor integration
    window.onAppPause = () => window.SoundEngine.pause();
    window.onAppResume = () => window.SoundEngine.resume();
    window.onAndroidBack = () => ui.closeTopModal();
    window.onGyroDelta = (dYaw, dPitch) => game.applyGyroDelta(dYaw, dPitch);
    window.onGyroCalibrated = () => ui.showToast('Gyroscope calibrated!');

    // Register PWA Service Worker when served over HTTPS/HTTP
    if ('serviceWorker' in navigator && location.protocol.startsWith('http') && location.hostname !== 'spinarena.local') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    game.start();
  });
})();
