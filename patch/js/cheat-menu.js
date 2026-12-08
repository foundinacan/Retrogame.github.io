(function () {
  "use strict";

  var panel;
  var status;
  var speedChanges = [];
  var speedEnabled = false;

  function getGameGlobals() {
    return window.g_gmlGlobal && typeof window.g_gmlGlobal === "object"
      ? window.g_gmlGlobal
      : null;
  }

  function showStatus(message) {
    status.textContent = message;
  }

  function createMenu() {
    panel = document.createElement("section");
    panel.id = "cheat-menu";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "cheat-menu-title");
    panel.hidden = true;
    panel.innerHTML =
      '<h2 id="cheat-menu-title">Cheat menu</h2>' +
      '<label for="credit-amount">Credits to add</label>' +
      '<div class="cheat-row"><input id="credit-amount" type="number" min="1" step="1" value="1000">' +
      '<button id="add-credits" type="button">Add credits</button></div>' +
      '<label class="cheat-speed"><input id="fast-players" type="checkbox"> Super fast players</label>' +
      '<p id="cheat-status" aria-live="polite">Press Shift+C to close.</p>' +
      '<button id="close-cheat-menu" type="button">Close</button>';

    var style = document.createElement("style");
    style.textContent =
      "#cheat-menu{position:fixed;z-index:99999;left:50%;top:50%;transform:translate(-50%,-50%);" +
      "width:min(360px,calc(100vw - 32px));padding:22px;background:#202020;color:#fff;border:2px solid #f4c542;" +
      "border-radius:10px;box-shadow:0 12px 40px #000b;font:16px Arial,sans-serif}" +
      "#cheat-menu[hidden]{display:none}#cheat-menu h2{margin:0 0 18px;color:#f4c542}" +
      "#cheat-menu label{display:block;margin:12px 0 6px}#cheat-menu .cheat-row{display:flex;gap:8px}" +
      "#cheat-menu input[type=number]{min-width:0;width:100px;padding:8px}#cheat-menu button{padding:9px 12px;cursor:pointer}" +
      "#cheat-menu .cheat-speed{display:flex;align-items:center;gap:8px}#cheat-menu p{min-height:18px;font-size:13px;color:#ddd}";
    document.head.appendChild(style);
    document.body.appendChild(panel);
    status = panel.querySelector("#cheat-status");

    panel.querySelector("#add-credits").addEventListener("click", function () {
      var amount = Number(panel.querySelector("#credit-amount").value);
      var globals = getGameGlobals();
      if (!Number.isFinite(amount) || amount <= 0) {
        showStatus("Enter a positive credit amount.");
        return;
      }
      if (!globals) {
        showStatus("Game is still loading. Try again shortly.");
        return;
      }
      var keys = Object.keys(globals).filter(function (key) {
        return /credit|money|cash/i.test(key) && typeof globals[key] === "number";
      });
      if (!keys.length) {
        showStatus("Could not find a credits value in this game version.");
        return;
      }
      keys.forEach(function (key) { globals[key] += amount; });
      showStatus("Added " + amount.toLocaleString() + " credits.");
    });

    panel.querySelector("#fast-players").addEventListener("change", function (event) {
      var globals = getGameGlobals();
      if (!globals) {
        event.target.checked = false;
        showStatus("Game is still loading. Try again shortly.");
        return;
      }
      if (event.target.checked) {
        speedChanges = Object.keys(globals).filter(function (key) {
          return /speed/i.test(key) && typeof globals[key] === "number" && Number.isFinite(globals[key]);
        }).map(function (key) {
          var change = { key: key, original: globals[key] };
          globals[key] *= 2;
          return change;
        });
        speedEnabled = true;
        showStatus(speedChanges.length ? "Player speed increased." : "Could not find a speed value in this game version.");
      } else {
        if (speedEnabled) {
          speedChanges.forEach(function (change) {
            if (typeof globals[change.key] === "number") globals[change.key] = change.original;
          });
        }
        speedChanges = [];
        speedEnabled = false;
        showStatus("Player speed restored where supported.");
      }
    });

    panel.querySelector("#close-cheat-menu").addEventListener("click", toggleMenu);
  }

  function toggleMenu() {
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) {
      showStatus("Choose a cheat. Press Shift+C to close.");
      panel.querySelector("#credit-amount").focus();
    }
  }

  document.addEventListener("keydown", function (event) {
    if (event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === "c") {
      event.preventDefault();
      event.stopImmediatePropagation();
      toggleMenu();
    }
  }, true);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createMenu, { once: true });
  } else {
    createMenu();
  }
})();
