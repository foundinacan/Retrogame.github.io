(function () {
  "use strict";

  var panel;
  var status;

  function getMaster() {
    try {
      if (typeof GetWithArray === "function") {
        var all = GetWithArray(98);
        if (all) {
          for (var id in all) {
            if (Object.prototype.hasOwnProperty.call(all, id) && all[id]) return all[id];
          }
        }
      }
    } catch (error) {}
    try {
      if (typeof yyInst === "function") return yyInst(null, null, 98) || yyInst(undefined, undefined, 98);
    } catch (error) {}
    return null;
  }

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function setListMaps(list, key, value) {
    if (list === undefined || list === null ||
        typeof ds_list_size !== "function" ||
        typeof ds_list_find_value !== "function" ||
        typeof ds_map_set !== "function") return 0;

    var changed = 0;
    try {
      for (var i = 0, length = ds_list_size(list); i < length; i++) {
        var map = ds_list_find_value(list, i);
        if (map !== undefined && map !== null) {
          ds_map_set(map, key, value);
          changed++;
        }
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
      setStatus("Game state is not available. Open or load a career first.");
      return;
    }
    if (typeof master[property] !== "number") {
      setStatus(label + " are not available in this game mode.");
      return;
    }

    master[property] += Math.floor(amount);
    setStatus("Added " + Math.floor(amount).toLocaleString() + " " + label + ".");
  }

  function addRecruitmentCredits() {
    var amount = Number(panel.querySelector("#recruitment-credit-amount").value);
    if (!Number.isFinite(amount) || amount <= 0) {
      setStatus("Enter a positive amount.");
      return;
    }

    var master = getMaster();
    if (!master || typeof master.gmlrecruitment_credits !== "number") {
      setStatus("Recruitment credits are not available. Load a career first.");
      return;
    }

    amount = Math.floor(amount);
    // Recruitment credits cannot exceed the combined base and bonus cap.
    master.gmlrecruitment_credits_cap = Math.max(
      Number(master.gmlrecruitment_credits_cap) || 25,
      (Number(master.gmlrecruitment_credits) || 0) + amount
    );
    master.gmlrecruitment_credits = (Number(master.gmlrecruitment_credits) || 0) + amount;
    setStatus("Added " + amount.toLocaleString() + " recruitment credits.");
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
      '<button id="super-speed" type="button">Max roster speed</button>' +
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
    panel.querySelector("#add-recruitment-credits").addEventListener("click", addRecruitmentCredits);

    panel.querySelector("#max-morale").addEventListener("click", function () {
      var master = getMaster();
      if (!master) return setStatus("Load a career first, then try again.");
      var count = setListMaps(master.gmlroster, "attitude", 100);
      count += setListMaps(master.gmlstafflist, "attitude", 100);
      setStatus(count ? "Set morale to 100 for " + count + " players and staff." : "No player or staff records were found.");
    });

    panel.querySelector("#max-facilities").addEventListener("click", function () {
      var master = getMaster();
      if (!master) return setStatus("Load a career first, then try again.");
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
      setStatus(changed ? "Maxed " + changed + " facilities (level 10)." : "Facility values were not found. Load a career first.");
    });

    panel.querySelector("#perfect-condition").addEventListener("click", function () {
      var master = getMaster();
      var count = master ? setListMaps(master.gmlroster, "condition", 100) : 0;
      setStatus(count ? "Set condition to 100 for " + count + " roster players." : "No roster was found. Load a career first.");
    });

    panel.querySelector("#super-speed").addEventListener("click", function () {
      var master = getMaster();
      var count = master ? setListMaps(master.gmlroster, "speed", 10) : 0;
      setStatus(count ? "Set speed to 10 for " + count + " roster players." : "No roster was found. Load a career first.");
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
