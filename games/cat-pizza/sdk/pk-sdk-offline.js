/* Offline stub for the Poki Games SDK (no ads, no network, no tracking). */
(function () {
  "use strict";
  window.PokiSDK = {
    init: function () {
      return Promise.resolve();
    },
    gameLoadingFinished: function () {},
    gameplayStart: function () {},
    gameplayStop: function () {},
    commercialBreak: function (onStart) {
      try {
        if (typeof onStart === "function") onStart();
      } catch (e) {}
      return Promise.resolve();
    },
    rewardedBreak: function (onStart) {
      try {
        if (typeof onStart === "function") onStart();
      } catch (e) {}
      // Pretend the rewarded video was watched, so in-game rewards are granted offline.
      return Promise.resolve(true);
    }
  };
})();
