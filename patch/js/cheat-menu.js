(function () {
  "use strict";

  var panel;
  var status;

  function getMaster() {
    if (typeof yyInst === "function") {
      try {
        var master = yyInst(null, null, 98);
        if (master) return master;
      } catch (error) {}
      try {
        var fallbackMaster = yyInst(undefined, undefined, 98);
        if (fallbackMaster) return fallbackMaster;
      } catch (error) {}
    }
    if (typeof GetWithArray === "function") {
      try {
        var masters = GetWithArray(98);
        if (masters) {
          for (var id in masters) {
            if (Object.prototype.hasOwnProperty.call(masters, id)) return masters[id];
          }
        }
      } catch (error) {}
    }
    return null;
  }

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function setMapValue(mapId, key, value) {
    if (mapId === undefined || mapId === null || typeof ds_map_set !== "function") return false;
    try {
      ds_map_set(mapId, key, value);
      return true;
    } catch (error) {
      return false;
    }
  }

  function updateRoster(master, key, value) {
    if (!master || master.gmlroster === undefined || typeof ds_list_size !== "function" ||
        typeof ds_list_find_value !== "function") return 0;

    var changed = 0;
    try {
      var count = ds_list_size(master.gmlroster);
      for (var i = 0; i < count; i++) {
        var playerMap = ds_list_find_value(master.gmlroster, i);
        if (playerMap !== undefined && playerMap !== null && setMapValue(playerMap, key, value)) changed++;
      }
    } catch (error) {}
    return changed;
  }

  function addCredits(inputId, property, label) {
    var amount = Number(panel.querySelector(inputId).value);
    if (!Number.isFinite(amount) || amount <= 0) {
      setStatus("Enter a positive amount.");
      return;
    }
    var master = getMaster();
    if (!master) {
      setStatus("Game state is not available yet. Try again after starting a career.");
      return;
    }
    if (typeof master[property] !== "number") {
      setStatus(label + " is not available in the current game mode.");
      return;
    }
    master[property] += amount;
    setStatus("Added " + amount.toLocaleString() + " " + label + ".");
  }

  function createMenu() {
    panel = document.createElement("section");
    panel.id = "cheat-menu";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "Retro Bowl cheat menu");
    panel.hidden = true;
    panel.innerHTML =
      '<h2>Retro Bowl Cheat Menu</h2>' +
      '<div class="cheat-grid">' +
      '<label>Coach credits<input id="coach-credit-amount" type="number" min="1" step="1" value="1000"></label>' +
      '<button id="add-coach-credits" type="button">Add coach credits</button>' +
      '<label>Recruitment credits<input id="recruitment-credit-amount" type="number" min="1" step="1" value="100"></label>' +
      '<button id="add-recruitment-credits" type="button">Add recruitment credits</button>' +
      '<button id="max-morale" type="button">Max team morale</button>' +
      '<button id="max-facilities" type="button">Max facilities</button>' +
      '<button id="perfect-condition" type="button">Perfect roster condition</button>' +
      '<button id="super-speed" type="button">Boost roster speed</button>' +
      '</div>' +
      '<p id="cheat-status" aria-live="polite">Choose an option.</p>' +
      '<button id="close-cheat-menu" type="button">Close</button>';

    var style = document.createElement("style");
    style.textContent =
      "#cheat-menu{position:fixed;z-index:2147483647;left:50%;top:50%;transform:translate(-50%,-50%);" +
      "width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;padding:22px;background:#202020;color:#fff;" +
      "border:2px solid #f4c542;border-radius:10px;box-shadow:0 12px 40px #000;font:16px Arial,sans-serif}" +
      "#cheat-menu[hidden]{display:none}#cheat-menu h2{margin:0 0 14px;color:#f4c542}" +
      "#cheat-menu .cheat-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}" +
      "#cheat-menu label{display:flex;flex-direction:column;gap:6px}#cheat-menu input[type=number]{width:100%;padding:8px}" +
      "#cheat-menu button{padding:9px 12px;cursor:pointer}#cheat-menu p{min-height:18px;font-size:13px;color:#ddd}";
    document.head.appendChild(style);
    document.body.appendChild(panel);
    status = panel.querySelector("#cheat-status");

    panel.querySelector("#add-coach-credits").addEventListener("click", function () {
      addCredits("#coach-credit-amount", "gmlcoach_credit", "coach credits");
    });
    panel.querySelector("#add-recruitment-credits").addEventListener("click", function () {
      addCredits("#recruitment-credit-amount", "gmlrecruitment_credits", "recruitment credits");
    });

    panel.querySelector("#max-morale").addEventListener("click", function () {
      var master = getMaster();
      if (!master) return setStatus("Game state is not available yet. Start a career, then try again.");
      var changed = false;
      if (master.gmlmyteam !== undefined) changed = setMapValue(master.gmlmyteam, "morale", 100) || changed;
      if (typeof master.gmlmorale === "number") {
        master.gmlmorale = 100;
        changed = true;
      }
      if (changed) setStatus("Team morale set to 100. If it does not refresh immediately, return to the hub.");
      else setStatus("Could not find the team's morale value in this save.");
    });

    panel.querySelector("#max-facilities").addEventListener("click", function () {
      var master = getMaster();
      if (!master) return setStatus("Game state is not available yet. Start a career, then try again.");
      var changed = 0;
      ["gmlfacility_training", "gmlfacility_rehab", "gmlfacility_stadium"].forEach(function (key) {
        if (typeof master[key] === "number") {
          master[key] = 10;
          changed++;
        }
      });
      setStatus(changed ? "Upgraded " + changed + " facilities where supported." : "Could not find facility values in this save.");
    });

    panel.querySelector("#perfect-condition").addEventListener("click", function () {
      var count = updateRoster(getMaster(), "condition", 100);
      setStatus(count ? "Set condition to 100 for " + count + " roster players." : "Could not update roster condition in this game version.");
    });

    panel.querySelector("#super-speed").addEventListener("click", function () {
      var count = updateRoster(getMaster(), "speed", 10);
      setStatus(count ? "Boosted speed for " + count + " roster players. Start or replay a match to see the change." : "Could not update roster speed in this game version.");
    });

    panel.querySelector("#close-cheat-menu").addEventListener("click", toggleMenu);
  }

  function toggleMenu() {
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) setStatus("Choose an option. Changes apply to the active career.");
  }

  document.addEventListener("keydown", function (event) {
    if (event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey &&
        event.key && event.key.toLowerCase() === "c") {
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
