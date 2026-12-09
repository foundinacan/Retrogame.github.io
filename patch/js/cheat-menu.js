(function () {
  "use strict";

  var panel;
  var status;
  var turboEnabled = false;
  var normalGameSpeed = 60;
  var turboGameSpeed = 300;

  function getMasters() {
    try {
      if (typeof GetWithArray === "function") {
        var all = GetWithArray(98);
        if (all) return all;
      }
    } catch (error) {}
    try {
      if (typeof yyInst === "function") {
        var one = yyInst(null, null, 98) || yyInst(undefined, undefined, 98);
        if (one) return [one];
      }
    } catch (error) {}
    return [];
  }

  function getMaster() {
    var all = getMasters();
    for (var id in all) {
      if (Object.prototype.hasOwnProperty.call(all, id) && all[id]) return all[id];
    }
    return null;
  }

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function setListMaps(list, values) {
    if (list === undefined || list === null ||
        typeof ds_list_size !== "function" ||
        typeof ds_list_find_value !== "function" ||
        typeof ds_map_set !== "function") return 0;

    var changed = 0;
    try {
      for (var i = 0, length = ds_list_size(list); i < length; i++) {
        var map = ds_list_find_value(list, i);
        if (map !== undefined && map !== null) {
          Object.keys(values).forEach(function (key) {
            ds_map_set(map, key, values[key]);
          });
          changed++;
        }
      }
    } catch (error) {}
    return changed;
  }

  function addCredits() {
    var amount = Number(panel.querySelector("#coach-credit-amount").value);
    if (!Number.isFinite(amount) || amount <= 0) {
      setStatus("Enter a positive amount.");
      return;
    }
    var master = getMaster();
    if (!master || typeof master.gmlcoach_credit !== "number") {
      setStatus("Load a career first.");
      return;
    }
    amount = Math.floor(amount);
    master.gmlcoach_credit += amount;
    setStatus("Added " + amount.toLocaleString() + " coach credits.");
  }

  function maxMorale() {
    var masters = getMasters();
    if (!masters.length) {
      setStatus("Load a career first.");
      return;
    }

    var changed = 0;
    // Use the game's own routine for player morale, then include staff.
    try {
      if (typeof gml_Script_s_set_team_morale === "function") {
        gml_Script_s_set_team_morale(masters[Object.keys(masters)[0]], masters[Object.keys(masters)[0]], 100, 100);
      }
    } catch (error) {}

    masters.forEach(function (master) {
      changed += setListMaps(master.gmlroster, { attitude: 100 });
      changed += setListMaps(master.gmlstafflist, { attitude: 100 });
    });
    setStatus(changed ? "Team morale maxed: players and staff set to 100." : "No player or staff records found. Load a career first.");
  }

  function maxFacilities() {
    var master = getMaster();
    if (!master) return setStatus("Load a career first.");
    var keys = ["gmlfacility_training", "gmlfacility_rehab", "gmlfacility_stadium"];
    var changed = 0;
    keys.forEach(function (key) {
      if (typeof master[key] === "number") {
        master[key] = 10;
        changed++;
      }
    });
    if (changed && typeof master.gmlweek === "number") {
      master.gmlfacility_upgraded_training = master.gmlweek;
      master.gmlfacility_upgraded_rehab = master.gmlweek;
      master.gmlfacility_upgraded_stadium = master.gmlweek;
    }
    setStatus(changed ? "All " + changed + " facilities set to level 10." : "Facility data not found. Load a career first.");
  }

  function perfectCondition() {
    var master = getMaster();
    var count = master ? setListMaps(master.gmlroster, { condition: 100 }) : 0;
    setStatus(count ? "Restored " + count + " roster players to 100% condition." : "No roster found. Load a career first.");
  }

  function maxPlayerStats() {
    var master = getMaster();
    var count = master ? setListMaps(master.gmlroster, {
      speed: 10,
      strength: 10,
      stamina: 10,
      catching: 10,
      kicking: 10
    }) : 0;
    setStatus(count ? "Maxed speed, strength, stamina, catching and kicking for " + count + " players." : "No roster found. Load a career first.");
  }

  function setTurbo(enabled) {
    if (typeof game_set_speed !== "function") {
      setStatus("This game build does not expose the speed control.");
      return;
    }
    try {
      game_set_speed(enabled ? turboGameSpeed : normalGameSpeed, gamespeed_fps);
      turboEnabled = enabled;
      var button = panel.querySelector("#super-speed");
      button.textContent = turboEnabled ? "Turn off 5x turbo" : "2-second field turbo (5x)";
      setStatus(turboEnabled
        ? "Turbo enabled: gameplay runs at 5x speed. Players should cross the field much faster."
        : "Turbo disabled. Game speed returned to normal.");
    } catch (error) {
      setStatus("Could not change game speed in this game build.");
    }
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
      '<button id="max-morale" type="button">Max team morale</button>' +
      '<button id="max-facilities" type="button">Max facilities</button>' +
      '<button id="perfect-condition" type="button">Restore all condition</button>' +
      '<button id="max-player-stats" type="button">Max all player stats</button>' +
      '<button id="super-speed" type="button">2-second field turbo (5x)</button>' +
      '<button id="close-cheat-menu" type="button">Close</button>' +
      '</div>' +
      '<p id="cheat-status" aria-live="polite">Choose an option.</p>';

    var style = document.createElement("style");
    style.textContent =
      "#cheat-menu{position:fixed;z-index:2147483647;left:50%;top:50%;transform:translate(-50%,-50%);" +
      "width:min(440px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;padding:22px;background:#202020;color:#fff;" +
      "border:2px solid #f4c542;border-radius:10px;box-shadow:0 12px 40px #000;font:16px Arial,sans-serif}" +
      "#cheat-menu[hidden]{display:none}#cheat-menu h2{margin:0 0 14px;color:#f4c542}" +
      "#cheat-menu .cheat-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}" +
      "#cheat-menu label{display:flex;flex-direction:column;gap:6px}#cheat-menu input[type=number]{width:100%;padding:8px;box-sizing:border-box}" +
      "#cheat-menu button{padding:9px 12px;cursor:pointer}#cheat-menu p{min-height:18px;font-size:13px;color:#ddd}";
    document.head.appendChild(style);
    document.body.appendChild(panel);
    status = panel.querySelector("#cheat-status");

    panel.querySelector("#add-coach-credits").addEventListener("click", addCredits);
    panel.querySelector("#max-morale").addEventListener("click", maxMorale);
    panel.querySelector("#max-facilities").addEventListener("click", maxFacilities);
    panel.querySelector("#perfect-condition").addEventListener("click", perfectCondition);
    panel.querySelector("#max-player-stats").addEventListener("click", maxPlayerStats);
    panel.querySelector("#super-speed").addEventListener("click", function () {
      setTurbo(!turboEnabled);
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