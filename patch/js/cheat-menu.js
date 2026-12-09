(function () {
  "use strict";

  var panel;
  var status;
  var bulletIndicator;
  var bulletMode = false;
  var bulletTimer = null;
  var bulletResumeTimer = null;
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

  function maxCurrentRoster() {
    var master = getMaster();
    if (!master || !master.gmlroster) {
      setStatus("Load a career first.");
      return;
    }
    var changed = setListMaps(master.gmlroster, {
      speed: 10, strength: 10, stamina: 10, skill: 10,
      max_speed: 10, max_strength: 10, max_stamina: 10, max_skill: 10,
      attitude: 100, condition: 100, max_condition: 100
    });
    setStatus(changed
      ? "Maxed stats for " + changed + " current roster players. Existing players were kept."
      : "No player records found. Load a career first.");
  }

  // Finish the active career game as a win for the human team, using the
  // game's own end-of-match routine so the result is recorded normally.
  function autoWin() {
    var controllers = typeof GetWithArray === "function" ? GetWithArray(105) : null;
    var controller = null;
    if (controllers) {
      for (var id in controllers) {
        if (Object.prototype.hasOwnProperty.call(controllers, id) &&
            controllers[id] && controllers[id].gmlstate === 2) {
          controller = controllers[id];
          break;
        }
      }
    }
    if (!controller || !Array.isArray(controller.gmlteam_score) ||
        typeof window.gml_Script_s_end_match !== "function") {
      setStatus("Start a career game first, then use Auto Win during the match.");
      return;
    }

    var humanTeam = Number(controller.gmlhuman_team);
    if (humanTeam !== 0 && humanTeam !== 1) {
      setStatus("Could not identify your team in this match.");
      return;
    }

    var scores = controller.gmlteam_score;
    var opponent = humanTeam === 0 ? 1 : 0;
    scores[humanTeam] = Math.max(50, Number(scores[opponent] || 0) + 1);
    scores[opponent] = 0;

    try {
      window.gml_Script_s_end_match(controller, getMaster() || controller, 1);
      setStatus("Auto Win applied. Your win is being recorded.");
    } catch (error) {
      setStatus("Could not finish the match automatically. Your score was changed; finish the game normally.");
    }
  }

  // Call the game's native conversion handlers from the cheat menu.
  function chooseConversion(twoPoints) {
    var master = getMaster();
    var controllers = typeof GetWithArray === "function" ? GetWithArray(105) : null;
    if (!master || !controllers) { setStatus("Load a career and reach the conversion choice first."); return; }
    var active = false;
    for (var id in controllers) {
      if (Object.prototype.hasOwnProperty.call(controllers, id) && controllers[id] && controllers[id].gmlstate === 2) active = true;
    }
    if (!active) { setStatus("The 1-point / 2-point choice is only available after a touchdown."); return; }
    var action = twoPoints ? window.gml_Script_btn_match_goforit : window.gml_Script_btn_match_gofor1pt;
    if (typeof action !== "function") { setStatus("The game's conversion handler is not available."); return; }
    try { action(master, master); setStatus(twoPoints ? "Selected the 2-point attempt." : "Selected the 1-point kick."); }
    catch (error) { setStatus("Could not select the conversion. Use the game's normal button."); }
  }

  function clearInjuriesAndFatigue() {
    var master = getMaster();
    if (!master || !master.gmlroster) {
      setStatus("Load a career first.");
      return;
    }
    var changed = setListMaps(master.gmlroster, {
      condition: 100, injury_week: 0, resting: 0
    });
    setStatus(changed
      ? "Cleared injuries and restored condition for " + changed + " players."
      : "No player records found. Load a career first.");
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

  // Suppress only the two tutorial popups. Do not disable the Audible button,
  // touchback gameplay, or the gamepad guide graphics.
  if (typeof window.gml_Script_s_create_message === "function") {
    var originalCreateMessage = window.gml_Script_s_create_message;
    window.gml_Script_s_create_message = function (
      _inst, _other, title, message, button1, button2,
      action1, action2, colour, alpha
    ) {
      try {
        if (typeof window.gml_Script_s_str === "function") {
          var touchbackText = window.gml_Script_s_str(_inst, _other, "msg_TouchBack");
          var audibleText = window.gml_Script_s_str(_inst, _other, "msg_Audibles");
          var audibleHtmlText = window.gml_Script_s_str(_inst, _other, "msg_AudiblesHtml");
          var audibleQbText = window.gml_Script_s_str(_inst, _other, "msg_AudiblesQB");
          if (message === touchbackText ||
              message === audibleText ||
              message === audibleHtmlText ||
              message === audibleQbText) {
            return;
          }
        }
      } catch (error) {}
      return originalCreateMessage.apply(this, arguments);
    };
  }

  // Do not wrap GameMaker's global script_execute dispatcher. That function
  // handles every in-game popup button (audibles, touchbacks, and conversions);
  // replacing it can interfere with native UI callbacks. Keep native input intact.

  // The working runner implementation updates the carrier's acceleration
  // directly. The later Step End velocity hook interfered with game movement.
  function updateBulletSpeed() {
    if (!bulletMode || typeof GetWithArray !== "function") return;

    // Always undo the previous frame's temporary boost first. This also
    // guarantees that no boosted acceleration is left behind when the game
    // returns to a popup, menu, or pre-match screen.
    var players = GetWithArray(107);
    if (!players) return;

    for (var id in players) {
      if (!Object.prototype.hasOwnProperty.call(players, id)) continue;
      var player = players[id];
      if (player && player.__cheatBulletBoosted) {
        if (typeof player.gmlmy_accel === "number") {
          player.gmlmy_accel /= bulletMultiplier;
        }
        player.__cheatBulletBoosted = false;
      }
    }

    // Retro Bowl's controller state 2 is the active match. Do not touch
    // player acceleration in menus, audibles, popups, or between plays.
    var controllers = GetWithArray(105);
    var matchActive = false;
    if (controllers) {
      for (var controllerId in controllers) {
        if (!Object.prototype.hasOwnProperty.call(controllers, controllerId)) continue;
        var controller = controllers[controllerId];
        if (controller && controller.gmlstate === 2) {
          matchActive = true;
          break;
        }
      }
    }
    if (!matchActive || typeof global === "undefined" ||
        global.gmlmaster_ball === undefined) return;

    var balls = GetWithArray(global.gmlmaster_ball);
    var ball = null;
    if (balls) {
      for (var b in balls) {
        if (Object.prototype.hasOwnProperty.call(balls, b) && balls[b]) {
          ball = balls[b];
          break;
        }
      }
    }
    if (!ball || ball.gmlis_dead) return;

    var holder = ball.gmlholder;
    if (!(ball.gmlstate === 5 || ball.gmlstate === 6 ||
          ball.gmlstate === 9 || ball.gmlstate === 10 ||
          ball.gmlstate === 19)) return;

    for (var playerId in players) {
      if (!Object.prototype.hasOwnProperty.call(players, playerId)) continue;
      var carrier = players[playerId];
      if (carrier && Number(carrier.id) === Number(holder) &&
          typeof carrier.gmlmy_accel === "number") {
        carrier.gmlmy_accel *= bulletMultiplier;
        carrier.__cheatBulletBoosted = true;
      }
    }
  }

  function stopBulletSpeed() {
    if (bulletTimer !== null) {
      clearInterval(bulletTimer);
      bulletTimer = null;
    }
    try {
      var players = typeof GetWithArray === "function" ? (GetWithArray(107) || []) : [];
      for (var id in players) {
        if (!Object.prototype.hasOwnProperty.call(players, id)) continue;
        var player = players[id];
        if (player && player.__cheatBulletBoosted) {
          if (typeof player.gmlmy_accel === "number") {
            player.gmlmy_accel /= bulletMultiplier;
          }
          player.__cheatBulletBoosted = false;
        }
      }
    } catch (error) {}
  }

  // Pause the acceleration loop briefly whenever the player presses the game.
  // This gives GameMaker's native controls an uncontended input/update window.
  function pauseBulletForInput() {
    if (!bulletMode) return;
    if (bulletResumeTimer !== null) clearTimeout(bulletResumeTimer);
    stopBulletSpeed();
    bulletResumeTimer = setTimeout(function () {
      bulletResumeTimer = null;
      if (!bulletMode || bulletTimer !== null) return;
      updateBulletSpeed();
      bulletTimer = setInterval(updateBulletSpeed, 16);
    }, 1800);
  }

  document.addEventListener("pointerdown", pauseBulletForInput, true);
  document.addEventListener("touchstart", pauseBulletForInput, true);
  document.addEventListener("keydown", pauseBulletForInput, true);

  function setBulletMode(enabled) {
    bulletMode = enabled;
    if (!enabled && bulletResumeTimer !== null) {
      clearTimeout(bulletResumeTimer);
      bulletResumeTimer = null;
    }
    if (bulletMode) {
      updateBulletSpeed();
      if (bulletTimer === null) {
        bulletTimer = setInterval(updateBulletSpeed, 16);
      }
    } else {
      stopBulletSpeed();
    }

    var button = panel.querySelector("#bullet-speed");
    button.textContent = bulletMode ? "✓ Bullet runner is ON (10×)" : "Bullet runner (10×)";
    if (bulletIndicator) {
      bulletIndicator.hidden = !bulletMode;
      bulletIndicator.textContent = "✓ RUNNER 10×";
    }
    setStatus(bulletMode
      ? "RUNNER ON: only the player carrying the ball gets 10× acceleration."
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
      '<div class="cheat-menu-heading"><h2>Retro Bowl Cheat Menu</h2><span>v1.3</span></div>' +
      '<div class="cheat-grid">' +
      '<label>Coach credits<input id="coach-credit-amount" type="number" min="1" step="1" value="1000"></label>' +
      '<button id="add-coach-credits" type="button">Add coach credits</button>' +
      '<button id="max-morale" type="button">Max team morale</button>' +
      '<button id="max-facilities" type="button">Max facilities</button>' +
      '<button id="perfect-condition" type="button">Restore all condition</button>' +
      '<button id="max-current-roster" type="button">Max current roster stats</button>' +
      '<button id="clear-injuries" type="button">Clear injuries & fatigue</button>' +
      '<button id="max-player-stats" type="button">Fill team with maxed players</button>' +
      '<button id="auto-win" type="button">Auto Win (finish match)</button>' +
      '<button id="choose-one-point" type="button">Choose 1-point kick</button>' +
      '<button id="choose-two-points" type="button">Choose 2-point try</button>' +
      '<button id="bullet-speed" type="button">Bullet runner (10x)</button>' +
      '<button id="close-cheat-menu" type="button">Close</button>' +
      '</div>' +
      '<p id="cheat-status" aria-live="polite">Choose an option.</p>';

    var style = document.createElement("style");
    style.textContent =
      "#cheat-menu{position:fixed;z-index:2147483647;left:50%;top:50%;transform:translate(-50%,-50%);" +
      "width:min(440px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;padding:22px;background:#202020;color:#fff;" +
      "border:2px solid #f4c542;border-radius:10px;box-shadow:0 12px 40px #000;font:16px Arial,sans-serif}" +
      "#cheat-menu[hidden]{display:none}#cheat-menu .cheat-menu-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}#cheat-menu h2{margin:0 0 14px;color:#f4c542}#cheat-menu .cheat-menu-heading span{margin:0 0 14px;color:#aaa;font-size:12px;font-weight:bold}" +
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
    panel.querySelector("#max-current-roster").addEventListener("click", maxCurrentRoster);
    panel.querySelector("#clear-injuries").addEventListener("click", clearInjuriesAndFatigue);
    panel.querySelector("#max-player-stats").addEventListener("click", fillTeamWithMaxedPlayers);
    panel.querySelector("#auto-win").addEventListener("click", autoWin);
    panel.querySelector("#choose-one-point").addEventListener("click", function () { chooseConversion(false); });
    panel.querySelector("#choose-two-points").addEventListener("click", function () { chooseConversion(true); });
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

  // Escape closes only the cheat panel; it does not interfere with game input
  // while the panel is hidden.
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && panel && !panel.hidden) {
      event.preventDefault();
      panel.hidden = true;
    }
  }, false);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createMenu, { once: true });
  } else {
    createMenu();
  }

})();