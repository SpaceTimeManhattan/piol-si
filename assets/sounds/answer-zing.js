/* Shared answer-arrival zing for every SI app. The sound is a short clip
   from https://www.youtube.com/watch?v=otXeMtlJaOk (the blade zing run at
   0:20.57–0:21.78, the high blade ring Jered picked), used at Jered's direction after the copyright concern
   was raised. Plays once when answer text first appears, never on page load
   or errors, and also when the Booby Trap button is pressed open. The submit gesture primes playback on mobile Safari/Chrome. */
(function (root) {
  "use strict";
  var STORAGE_KEY = "si-answer-sound";
  var VOLUME = 1.0;
  var MP3 = "/assets/sounds/zing.mp3?v=ytclip-f56e8840";
  var OGG = "/assets/sounds/zing.ogg?v=ytclip-f56e8840";
  var audio = null;
  var unlocked = false;
  var played = false;

  function enabled() {
    try {
      return localStorage.getItem(STORAGE_KEY) !== "off";
    } catch (err) {
      return true;
    }
  }

  function setEnabled(on) {
    try {
      localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
    } catch (err) {}
    syncToggles();
  }

  function ensureAudio() {
    if (audio) return audio;
    audio = document.getElementById("si-answer-zing");
    if (!audio) {
      audio = document.createElement("audio");
      audio.id = "si-answer-zing";
      audio.preload = "auto";
      audio.setAttribute("playsinline", "");
      audio.setAttribute("preload", "auto");
      var ogg = document.createElement("source");
      ogg.src = OGG;
      ogg.type = "audio/ogg";
      var mp3 = document.createElement("source");
      mp3.src = MP3;
      mp3.type = "audio/mpeg";
      audio.appendChild(ogg);
      audio.appendChild(mp3);
      (document.body || document.documentElement).appendChild(audio);
    }
    audio.volume = VOLUME;
    try { audio.load(); } catch (err) {}
    return audio;
  }

  function unlock() {
    var a = ensureAudio();
    if (!a || unlocked) return;
    try {
      a.muted = true;
      a.volume = 0;
      var p = a.play();
      function reset() {
        try {
          a.pause();
          a.currentTime = 0;
        } catch (err) {}
        a.muted = false;
        a.volume = VOLUME;
        unlocked = true;
      }
      if (p && typeof p.then === "function") {
        p.then(reset).catch(function () {
          a.muted = false;
          a.volume = VOLUME;
        });
      } else {
        reset();
      }
    } catch (err) {
      try {
        a.muted = false;
        a.volume = VOLUME;
      } catch (e2) {}
    }
  }

  function resetForNewQuestion() {
    played = false;
  }

  function playOnce() {
    if (played) return;
    played = true;
    if (!enabled()) return;
    var a = ensureAudio();
    if (!a) return;
    try {
      a.muted = false;
      a.volume = VOLUME;
      try { a.currentTime = 0; } catch (err) {}
      var p = a.play();
      if (p && typeof p.catch === "function") p.catch(function () {});
    } catch (err) {}
  }

  function playNow() {
    if (!enabled()) return;
    var a = ensureAudio();
    if (!a) return;
    try {
      a.muted = false;
      a.volume = VOLUME;
      try { a.currentTime = 0; } catch (err) {}
      var p = a.play();
      if (p && typeof p.catch === "function") p.catch(function () {});
    } catch (err) {}
  }

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest(".syltrap-summary") : null;
    if (!t) return;
    var d = t.closest("details");
    if (d && d.open) return;
    playNow();
  }, true);

  function syncToggles() {
    var on = enabled();
    var buttons = document.querySelectorAll("[data-si-sound-toggle]");
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-label", on ? "Answer sound on" : "Answer sound muted");
      btn.setAttribute("title", "Answer sound");
      btn.classList.toggle("is-muted", !on);
    }
  }

  function bindToggle(btn) {
    if (!btn || btn.getAttribute("data-si-sound-bound") === "1") return;
    btn.setAttribute("data-si-sound-bound", "1");
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      var next = !enabled();
      setEnabled(next);
      if (next) unlock();
    });
    syncToggles();
  }

  function bindAll() {
    ensureAudio();
    var buttons = document.querySelectorAll("[data-si-sound-toggle]");
    for (var i = 0; i < buttons.length; i++) bindToggle(buttons[i]);
    syncToggles();
  }

  root.SIAnswerSound = {
    unlock: unlock,
    playOnce: playOnce,
    playNow: playNow,
    resetForNewQuestion: resetForNewQuestion,
    enabled: enabled,
    setEnabled: setEnabled,
    bindToggle: bindToggle,
    ensureAudio: ensureAudio
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindAll);
  } else {
    bindAll();
  }
})(window);
