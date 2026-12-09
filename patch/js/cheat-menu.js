(function () {
  "use strict";

  var panel;
  var status;
  var bulletIndicator;
  var bulletMode = false;
  var bulletTimer = null;
  var runnerHookInstalled = false;
  var bulletMultiplier = 10;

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
    var firstMaster = masters[Object.keys(masters)[0]];
    try {
      if (typeof gml_Script_s_set_team_morale === "function") {
        gml_Script_s_set_team_morale(firstMaster, firstMaster, 100, 100);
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

  function fillTeamWithMaxedPlayers() {
    var master = getMaster();
    if (!master || !master.gmlroster ||
        typeof ds_list_size !== "function" ||
        typeof ds_list_find_value !== "function" ||
        typeof ds_list_add !== "function" ||
        typeof gml_Script_s_create_player !== "function" ||
        typeof ds_map_set !== "function") {
      setStatus("Load a career first. Player creation is not ready.");
      return;
    }

    var roster = master.gmlroster;
    var oldSize = ds_list_size(roster);
    var rosterLimit = Number(master.gmlsalary_cap) > 150 ? 12 : 10;
    var positions = [3, 8, 6, 7, 5, 4, 2, 1, 9, 10];
    var removed = 0;
    var added = 0;

    // Remove every existing roster entry first. This deliberately replaces
    // the team instead of merely upgrading the players already on it.
    try {
      while (ds_list_size(roster) > 0) {
        ds_list_delete(roster, ds_list_size(roster) - 1);
        removed++;
      }
    } catch (error) {
      setStatus("Could not clear the existing roster. No new players were added.");
      return;
    }

    var best = {
      speed: 10, strength: 10, stamina: 10, skill: 10,
      max_speed: 10, max_strength: 10, max_stamina: 10, max_skill: 10,
      attitude: 100, condition: 100, max_condition: 100,
      contract: 8, signed_year: -1, teamid: master.gmlmyteam_id,
      salary: 0, injury_week: 0, resting: 0
    };

    for (var slot = 0; slot < rosterLimit; slot++) {
      var position = positions[slot % positions.length];
      var playerMap = null;
      try {
        playerMap = gml_Script_s_create_player(master, master, position, 0, 10, 10);
      } catch (error) {
        playerMap = null;
      }

      if (!playerMap) {
        setStatus("Replaced " + removed + " old players, but the game could only create " + added + " new players. Reload your career and try again.");
        return;
      }

      Object.keys(best).forEach(function (key) {
        ds_map_set(playerMap, key, best[key]);
      });
      ds_list_add(roster, playerMap);
      added++;
    }

    setStatus("Team rebuilt: replaced " + oldSize + " old players with " + added + " brand-new max-stat players.");
  }

  function installRunnerHook() {
    if (runnerHookInstalled) return true;
    try {
      var manager = window._H3;
      if (!manager || !manager._W72) return false;

      var playerDefinition = null;
      for (var i = 0; i < manager._W72.length; i++) {
        var definition = manager._W72[i];
        if (definition && definition._2F === "obj_player") {
          playerDefinition = definition;
          break;
        }
      }
      if (!playerDefinition || !playerDefinition.Event) return false;

      // GameMaker Step End event: event type 3, subtype 2.
      // 0x703 is the player's Animation End event, so never hook that.
      var stepEndIndex = 0x302;
      var original = playerDefinition.Event[stepEndIndex];
      if (typeof original !== "function") return false;

      // Remember which player instances were boosted on the previous frame.
      // This lets us remove the boost before their next Step End event, even
      // after the ball is released, the game returns to a menu, or the toggle
      // is switched off.
      var boostedPlayers = new WeakSet();

      playerDefinition.Event[stepEndIndex] = function (instance, other) {
        var wasBoosted = false;
        try {
          wasBoosted = !!(instance && boostedPlayers.has(instance));
          if (wasBoosted) {
            instance.hspeed /= bulletMultiplier;
            instance.vspeed /= bulletMultiplier;
            boostedPlayers.delete(instance);
          }
        } catch (error) {}

        var ball = null;
        var controller = null;
        try {
          if (typeof global !== "undefined" && global.gmlmaster_ball &&
              typeof yyInst === "function") {
            ball = yyInst(instance, other, global.gmlmaster_ball);
            // The player's normal Step events only run during match state 2.
            // Require that same state so a stale ball-holder ID cannot keep
            // the 10× boost active in menus, audibles, or between plays.
            controller = yyInst(instance, other, 105);
          }
        } catch (error) {}

        var carrying = !!(
          bulletMode && instance && controller && controller.gmlstate === 2 &&
          ball && !ball.gmlis_dead &&
          Number(ball.gmlholder) === Number(instance.id) &&
          (ball.gmlstate === 5 || ball.gmlstate === 6 ||
           ball.gmlstate === 9 || ball.gmlstate === 10 ||
           ball.gmlstate === 19) &&
          instance.gmloffense && !instance.gmldead &&
          instance.visible !== false
        );

        // Run the game's movement logic at normal speed first. Only apply the
        // multiplier to a live ball carrier during active player movement.
        var result = original.call(this, instance, other);
        if (carrying) {
          instance.hspeed *= bulletMultiplier;
          instance.vspeed *= bulletMultiplier;
          try { boostedPlayers.add(instance); } catch (error) {}
        }
        return result;
      };

      runnerHookInstalled = true;
      return true;
    } catch (error) {
      return false;
    }
  }

  function setBulletMode(enabled) {
    bulletMode = enabled;
    if (bulletMode) {
      runnerHookInstalled = installRunnerHook();
      if (!runnerHookInstalled && bulletTimer === null) {
        bulletTimer = setInterval(function () {
          if (bulletMode && installRunnerHook()) {
            clearInterval(bulletTimer);
            bulletTimer = null;
            setStatus("Runner ON: the ball carrier now gets 10× movement.");
          }
        }, 250);
      }
    } else {
      if (bulletTimer !== null) {
        clearInterval(bulletTimer);
        bulletTimer = null;
      }
    }

    var button = panel.querySelector("#bullet-speed");
    button.textContent = bulletMode ? "✓ Bullet runner is ON (10×)" : "Bullet runner (10×)";
    if (bulletIndicator) {
      bulletIndicator.hidden = !bulletMode;
      bulletIndicator.textContent = "✓ RUNNER 10×";
    }
    setStatus(bulletMode
      ? (runnerHookInstalled
          ? "RUNNER ON: only your ball carrier gets 10× movement."
          : "Runner enabled; waiting for the game's player movement event.")
      : "RUNNER OFF: all players move normally.");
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
      '<button id="max-player-stats" type="button">Fill team with maxed players</button>' +
      '<button id="bullet-speed" type="button">Bullet runner (10x)</button>' +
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
    style.textContent +=
      "#bullet-runner-indicator{position:fixed;z-index:2147483646;top:12px;right:12px;padding:8px 12px;" +
      "background:#087b35;color:#fff;border:2px solid #8dffad;border-radius:8px;font:bold 14px Arial,sans-serif;" +
      "box-shadow:0 2px 10px #0008;pointer-events:none}#bullet-runner-indicator[hidden]{display:none}";
    bulletIndicator = document.createElement("div");
    bulletIndicator.id = "bullet-runner-indicator";
    bulletIndicator.textContent = "✓ RUNNER 10×";
    bulletIndicator.hidden = true;
    document.body.appendChild(bulletIndicator);
    document.head.appendChild(style);
    document.body.appendChild(panel);
    status = panel.querySelector("#cheat-status");

    panel.querySelector("#add-coach-credits").addEventListener("click", addCredits);
    panel.querySelector("#max-morale").addEventListener("click", maxMorale);
    panel.querySelector("#max-facilities").addEventListener("click", maxFacilities);
    panel.querySelector("#perfect-condition").addEventListener("click", perfectCondition);
    panel.querySelector("#max-player-stats").addEventListener("click", fillTeamWithMaxedPlayers);
    panel.querySelector("#bullet-speed").addEventListener("click", function () {
      setBulletMode(!bulletMode);
    });
    panel.querySelector("#close-cheat-menu").addEventListener("click", toggleMenu);
  }

  function toggleMenu() {
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) setStatus("Choose an option. Changes apply to the active career.");
  }

  document.addEventListener("keydown", function (event) {
    var target = event.target;
    var isTyping = target && (
      target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
    );
    if (!isTyping && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey &&
        event.key && event.key.toLowerCase() === "c") {
      // Only cancel the cheat-menu shortcut itself. Never stop propagation:
      // the game's own keyboard/UI handlers must continue receiving input.
      event.preventDefault();
      toggleMenu();
    }
  }, false);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createMenu, { once: true });
  } else {
    createMenu();
  }
})();