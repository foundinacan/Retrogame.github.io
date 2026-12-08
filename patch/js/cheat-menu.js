(function () {
  "use strict";

  var panel;
  var status;
  var originalSpeed = null;

  function getMaster() {
    if (typeof yyInst === "function") {
      try { return yyInst(null, null, 98) || yyInst(undefined, undefined, 98); } catch (error) {}
    }
    if (typeof GetWithArray === "function") {
      try {
        var masters = GetWithArray(98);
        if (masters) {
          for (var id in masters) {
            if (masters.hasOwnProperty(id)) return masters[id];
          }
        }
      } catch (error) {}
    }
    return null;
  }

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function addNumber(master, key, amount, label) {
    if (!master || typeof master[key] !== "number") {
      setStatus(label + " is not available in the current game state.");
      return false;
    }
    master[key] += amount;
    setStatus("Added " + amount.toLocaleString() + " " + label + ".");
    return true;
  }

  function createMenu() {
    panel = document.createElement("section");
    panel.id = "cheat-menu";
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
      '<button id="perfect-condition" type="button">Perfect player condition</button>' +
      '<label class="cheat-check"><input id="super-speed" type="checkbox"> Super fast players</label>' +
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
      "#cheat-menu label{display:flex;flex-direction:column;gap:6px}#cheat-menu .cheat-check{grid-column:1/-1;flex-direction:row;align-items:center}" +
      "#cheat-menu input[type=number]{width:100%;padding:8px}#cheat-menu button{padding:9px 12px;cursor:pointer}" +
      "#cheat-menu p{min-height:18px;font-size:13px;color:#ddd}";
    document.head.appendChild(style);
    document.body.appendChild(panel);
    status = panel.querySelector("#cheat-status");

    panel.querySelector("#add-coach-credits").addEventListener("click", function () {
      var amount = Number(panel.querySelector("#coach-credit-amount").value);
      if (!Number.isFinite(amount) || amount <= 0) return setStatus("Enter a positive coach-credit amount.");
      addNumber(getMaster(), "gmlcoach_credit", amount, "coach credits");
    });

    panel.querySelector("#add-recruitment-credits").addEventListener("click", function () {
      var amount = Number(panel.querySelector("#recruitment-credit-amount").value);
      if (!Number.isFinite(amount) || amount <= 0) return setStatus("Enter a positive recruitment-credit amount.");
      addNumber(getMaster(), "gmlrecruitment_credits", amount, "recruitment credits");
    });

    panel.querySelector("#max-morale").addEventListener("click", function () {
      var master = getMaster();
      if (!master) return setStatus("Game is still loading. Try again when gameplay is active.");
      master.gmlmorale = 100;
      setStatus("Team morale set to 100.");
    });

    panel.querySelector("#max-facilities").addEventListener("click", function () {
      var master = getMaster();
      if (!master) return setStatus("Game is still loading. Try again when gameplay is active.");
      ["gmlfacility_training", "gmlfacility_rehab", "gmlfacility_stadium"].forEach(function (key) {
        if (typeof master[key] === "number") master[key] = 10;
      });
      setStatus("Facilities set to level 10 where supported.");
    });

    panel.querySelector("#perfect-condition").addEventListener("click", function () {
      var master = getMaster();
      if (!master) return setStatus("Game is still loading. Try again when gameplay is active.");
      var changed = 0;
      if (master.gmlroster && typeof master.gmlroster.forEach === "function") {
        master.gmlroster.forEach(function (player) {
          if (player && typeof player === "object" && typeof player.condition === "number") {
            player.condition = 100;
            changed++;
          }
        });
      }
      setStatus(changed ? "Set " + changed + " roster players to perfect condition." : "No active roster player condition values were found.");
    });

    panel.querySelector("#super-speed").addEventListener("change", function (event) {
      var master = getMaster();
      if (!master) {
        event.target.checked = false;
        setStatus("Game is still loading. Try again when gameplay is active.");
        return;
      }
      if (event.target.checked) {
        master.gmlspeed_multiplier = (typeof master.gmlspeed_multiplier === "number" ? master.gmlspeed_multiplier : 1) * 2;
        setStatus("Super speed enabled.");
      } else {
        master.gmlspeed_multiplier = 1;
        setStatus("Super speed disabled.");
      }
    });

    panel.querySelector("#close-cheat-menu").addEventListener("click", toggleMenu);
  }

  function toggleMenu() {
    if (!panel) return;
    panel.hidden = !panel.hidden;
  }

  document.addEventListener("keydown", function (event) {
    if (event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && event.key && event.key.toLowerCase() === "c") {
      event.preventDefault();
      event.stopImmediatePropagation();
      toggleMenu();
    }
  }, true);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", createMenu, { once: true });
  else createMenu();
})();
