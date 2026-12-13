(function () {
  "use strict";

  var panel;
  var status;
  var bulletIndicator;
  var bulletMode = false;
  var bulletTimer = null;
  var bulletMultiplier = 10;
  var infiniteCondition = false;
  var conditionTimer = null;
  var unlimitedCredits = false;
  var creditsTimer = null;
  var settingsKey = "retroBowlCheatSettingsV30";
  var secretPanel = null;
  var flyMode = false;
  var flySpeed = 5;
  var flyTurbo = false;
  var flyHover = true;
  var flyAltitude = 55;
  var flyDirection = { forward: false, backward: false, up: false, down: false };
  var flightCarrier = null;
  var flyTimer = null;
  var flightWingsSprite = -1;
  var originalPlayerDraw = null;
  var flightDrawPatchTimer = null;
  var savedSettings = {};

  function loadSettings() {
    try { savedSettings = JSON.parse(localStorage.getItem(settingsKey) || "{}"); }
    catch (error) { savedSettings = {}; }
  }

  function saveSetting(key, value) {
    savedSettings[key] = value;
    try { localStorage.setItem(settingsKey, JSON.stringify(savedSettings)); } catch (error) {}
  }
  var menuLauncher;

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

  function fullTeamRecovery() {
    maxMorale();
    clearInjuriesAndFatigue();
    setStatus("FULL RECOVERY complete: morale restored, injuries cleared, and condition set to 100%.");
  }

  function maxCoachCredits() {
    var master = getMaster();
    if (!master || typeof master.gmlcoach_credit !== "number") {
      setStatus("Load a career first.");
      return;
    }
    master.gmlcoach_credit = 999999;
    setStatus("Coach credits set to 999,999.");
  }

  function addCredits() {
    var rawAmount = String(panel.querySelector("#coach-credit-amount").value || "").replace(/[,_\s]/g, "");
    var amount = Number(rawAmount);
    if (!/^\d+$/.test(rawAmount) || !Number.isSafeInteger(amount) || amount <= 0) {
      setStatus("Enter a positive amount.");
      return;
    }
    var master = getMaster();
    if (!master || typeof master.gmlcoach_credit !== "number") {
      setStatus("Load a career first.");
      return;
    }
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

  function maxFans() {
    var master = getMaster();
    if (!master) return setStatus("Load a career first.");
    var changed = [];
    Object.keys(master).forEach(function (key) {
      if (!/fan/i.test(key) || typeof master[key] !== "number") return;
      master[key] = /morale|happiness|approval/i.test(key) ? 100 : 999999;
      changed.push(key);
    });
    setStatus(changed.length
      ? "Maxed fan settings: " + changed.join(", ") + "."
      : "No fan counter was exposed by this game version; no data was changed.");
  }

  function maxCoaches() {
    var master = getMaster();
    if (!master || !master.gmlstafflist) return setStatus("Load a career first. No coaching staff list was found.");
    var changed = setListMaps(master.gmlstafflist, {
      attitude: 100, skill: 10, max_skill: 10, level: 10, rating: 10
    });
    setStatus(changed
      ? "Upgraded " + changed + " coaching staff records."
      : "No coach records found. Load a career first.");
  }

  function awardChampionshipBadges() {
    var master = getMaster();
    if (!master || !master.gmlroster) return setStatus("Load a career first.");
    if (typeof ds_list_size !== "function" || typeof ds_list_find_value !== "function" ||
        typeof ds_map_exists !== "function" || typeof ds_map_set !== "function") {
      return setStatus("This game build does not expose editable player award fields.");
    }
    var changed = 0;
    var possibleFields = ["champion", "championship", "championships", "ring", "rings", "super_bowl", "superbowl", "badge"];
    try {
      for (var i = 0; i < ds_list_size(master.gmlroster); i++) {
        var player = ds_list_find_value(master.gmlroster, i);
        if (!player) continue;
        var awarded = false;
        possibleFields.forEach(function (field) {
          try {
            if (ds_map_exists(player, field)) {
              ds_map_set(player, field, field === "championships" || field === "rings" ? 1 : 1);
              awarded = true;
            }
          } catch (error) {}
        });
        if (awarded) changed++;
      }
    } catch (error) {}
    setStatus(changed
      ? "Championship award flags set on " + changed + " players."
      : "This game version does not expose championship badge fields, so no player data was changed.");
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
      return false;
    }

    var humanTeam = Number(controller.gmlhuman_team);
    if (humanTeam !== 0 && humanTeam !== 1) {
      setStatus("Could not identify your team in this match.");
      return false;
    }

    var scores = controller.gmlteam_score;
    var opponent = humanTeam === 0 ? 1 : 0;
    scores[humanTeam] = Math.max(50, Number(scores[opponent] || 0) + 1);
    scores[opponent] = 0;

    try {
      window.gml_Script_s_end_match(controller, getMaster() || controller, 1);
      setStatus("Auto Win applied. Your win is being recorded.");
      return true;
    } catch (error) {
      setStatus("Could not finish the match automatically. Your score was changed; finish the game normally.");
      return false;
    }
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
    // Flight owns carrier movement; do not apply the separate 10x runner boost.
    if (flyMode) return;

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

    // Do not gate the boost on a short list of ball animation states.
    // Those states can change when the carrier turns or moves vertically,
    // which used to drop the 10x boost while pressing up/down.
    var holder = ball.gmlholder;
    if (holder === undefined || holder === null || Number(holder) < 0) return;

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

  function setBulletMode(enabled) {
    bulletMode = enabled;
    saveSetting("bulletMode", bulletMode);
    if (bulletMode) {
      updateBulletSpeed();
      if (bulletTimer === null) {
        bulletTimer = setInterval(updateBulletSpeed, 16);
      }
    } else {
      stopBulletSpeed();
    }

    var button = panel && panel.querySelector("#bullet-speed");
    if (button) button.textContent = bulletMode ? "✓ Bullet runner is ON (10×)" : "Bullet runner (10×)";
    if (bulletIndicator) {
      bulletIndicator.hidden = !bulletMode;
      bulletIndicator.textContent = "✓ RUNNER 10×";
    }
    setStatus(bulletMode
      ? "RUNNER ON: only the player carrying the ball gets 10× acceleration."
      : "RUNNER OFF: all players move normally.");
  }

  function toggleInfiniteCondition(forceValue) {
    infiniteCondition = typeof forceValue === "boolean" ? forceValue : !infiniteCondition;
    saveSetting("infiniteCondition", infiniteCondition);
    if (conditionTimer !== null) {
      clearInterval(conditionTimer);
      conditionTimer = null;
    }
    if (infiniteCondition) {
      var keepHealthy = function () {
        var master = getMaster();
        if (master && master.gmlroster) setListMaps(master.gmlroster, { condition: 100 });
      };
      keepHealthy();
      conditionTimer = setInterval(keepHealthy, 500);
    }
    var button = panel.querySelector("#infinite-condition");
    if (button) {
      button.querySelector("b").textContent = infiniteCondition ? "INFINITE CONDITION · ON" : "INFINITE CONDITION";
      button.querySelector("small").textContent = infiniteCondition ? "Roster condition is being kept at 100%" : "Keep your roster at 100% condition automatically";
    }
    setStatus(infiniteCondition ? "Infinite condition enabled." : "Infinite condition disabled.");
  }

  function toggleUnlimitedCredits(forceValue) {
    unlimitedCredits = typeof forceValue === "boolean" ? forceValue : !unlimitedCredits;
    saveSetting("unlimitedCredits", unlimitedCredits);
    if (creditsTimer !== null) {
      clearInterval(creditsTimer);
      creditsTimer = null;
    }
    var keepCredits = function () {
      var master = getMaster();
      if (master && typeof master.gmlcoach_credit === "number") master.gmlcoach_credit = 999999;
    };
    if (unlimitedCredits) {
      keepCredits();
      creditsTimer = setInterval(keepCredits, 1000);
    }
    var button = panel.querySelector("#unlimited-credits");
    if (button) {
      button.querySelector("b").textContent = unlimitedCredits ? "UNLIMITED COACH CREDITS · ON" : "UNLIMITED COACH CREDITS";
      button.querySelector("small").textContent = unlimitedCredits ? "Credits are kept at 999,999" : "Automatically keep coach credits at 999,999";
    }
    setStatus(unlimitedCredits ? "Unlimited coach credits enabled." : "Unlimited coach credits disabled.");
  }


  function getCarrierAndController() {
    var controllers = typeof GetWithArray === "function" ? GetWithArray(105) : null;
    var controller = null;
    if (controllers) for (var cid in controllers) {
      if (Object.prototype.hasOwnProperty.call(controllers, cid) && controllers[cid] && controllers[cid].gmlstate === 2) { controller = controllers[cid]; break; }
    }
    var players = typeof GetWithArray === "function" ? GetWithArray(107) : null;
    var balls = typeof GetWithArray === "function" && typeof global !== "undefined" && global.gmlmaster_ball !== undefined ? GetWithArray(global.gmlmaster_ball) : null;
    var ball = null;
    if (balls) for (var bid in balls) if (Object.prototype.hasOwnProperty.call(balls, bid) && balls[bid]) { ball = balls[bid]; break; }
    var carrier = null;
    if (players && ball && ball.gmlholder !== undefined) for (var pid in players) {
      if (Object.prototype.hasOwnProperty.call(players, pid) && players[pid] && Number(players[pid].id) === Number(ball.gmlholder)) { carrier = players[pid]; break; }
    }
    return { controller: controller, players: players || [], carrier: carrier };
  }

  // Load the uploaded pixel-art wings and draw them behind the active carrier.
  function installFlightWings() {
    if (flightWingsSprite < 0 && typeof sprite_add === "function") {
      try { flightWingsSprite = sprite_add("patch/assets/flight-wings.svg", 1, false, false, 64, 39); } catch (error) {}
    }
    if (!originalPlayerDraw && typeof window.gml_Object_obj_player_Draw_0 === "function" &&
        typeof draw_sprite_ext === "function") {
      originalPlayerDraw = window.gml_Object_obj_player_Draw_0;
      window.gml_Object_obj_player_Draw_0 = function (_inst, _other) {
        if (flyMode && flightWingsSprite >= 0 && _inst) {
          var active = getCarrierAndController();
          if (active.carrier === _inst && typeof _inst.x === "number" && typeof _inst.y === "number") {
            var height = typeof _inst.gmlz === "number" ? _inst.gmlz : 0;
            // The 128x78 transparent sprite is scaled to sit just behind the player's shoulders.
            draw_sprite_ext(flightWingsSprite, 0, _inst.x, _inst.y - height - 18, 0.55, 0.55, 0, 16777215, 1);
          }
        }
        return originalPlayerDraw.apply(this, arguments);
      };
    }
    if (originalPlayerDraw && flightDrawPatchTimer !== null) {
      clearInterval(flightDrawPatchTimer);
      flightDrawPatchTimer = null;
    }
  }

  function applyFlight() {
    if (!flyMode) return;
    var found = getCarrierAndController();
    var p = found.carrier;
    if (!found.controller || !p) { flightCarrier = null; return; }
    flightCarrier = p;

    // Keep the ball carrier in a stable airborne state while flight is active.
    // The game uses gmlz/gmlzvel for vertical height and gravity.
    if (typeof p.gmlz === "number" && flyHover) p.gmlz = flyAltitude;
    if (typeof p.gmlzvel === "number" && flyHover) p.gmlzvel = 0;
    p.__retroFlightProtected = true;
    if (p.gmltackling !== undefined) p.gmltackling = -4;
    if (p.gmlanim === 3 || p.gmlanim === 4 || p.gmlanim === 5 || p.gmlanim === 8 || p.gmlanim === 10) {
      p.gmlanim = 0;
    }

    var dx = (flyDirection.forward ? 1 : 0) - (flyDirection.backward ? 1 : 0);
    var dy = (flyDirection.down ? 1 : 0) - (flyDirection.up ? 1 : 0);
    if (!dx && !dy) return;
    var magnitude = Math.sqrt(dx * dx + dy * dy) || 1;
    var currentSpeed = flySpeed * (flyTurbo ? 2.5 : 1);
    dx = dx / magnitude * currentSpeed;
    dy = dy / magnitude * currentSpeed;
    var xKey = typeof p.x === "number" ? "x" : (typeof p.gmlx === "number" ? "gmlx" : null);
    var yKey = typeof p.y === "number" ? "y" : (typeof p.gmly === "number" ? "gmly" : null);
    if (xKey) p[xKey] += dx;
    if (yKey) p[yKey] += dy;
    if (typeof p.hspeed === "number") p.hspeed = 0;
    if (typeof p.vspeed === "number") p.vspeed = 0;
    if (typeof p.gmlmy_x === "number") p.gmlmy_x = 0;
    if (typeof p.gmlmy_y === "number") p.gmlmy_y = 0;
  }

  // Bypass the game's native tackle check while the ball carrier is flying.
  // Restore the original routine's normal behavior as soon as flight is off.
  var originalFlightTackleCheck = null;
  function installFlightTackleProtection() {
    if (originalFlightTackleCheck || typeof window.gml_Script_s_check_tackling !== "function") return;
    originalFlightTackleCheck = window.gml_Script_s_check_tackling;
    window.gml_Script_s_check_tackling = function (_inst, _other) {
      if (flyMode) {
        var active = getCarrierAndController();
        if (active.carrier && active.controller) {
          active.carrier.__retroFlightProtected = true;
          return;
        }
      }
      return originalFlightTackleCheck.apply(this, arguments);
    };
  }

  function setFlyMode(enabled) {
    flyMode = enabled;
    if (flyMode) {
      installFlightTackleProtection();
      installFlightWings();
      if (flightDrawPatchTimer === null) flightDrawPatchTimer = setInterval(installFlightWings, 250);
    }
    if (flyTimer !== null) { clearInterval(flyTimer); flyTimer = null; }
    if (flyMode) { flyDirection.forward = flyDirection.backward = flyDirection.up = flyDirection.down = false; flyTimer = setInterval(applyFlight, 16); } else { flyDirection.forward = flyDirection.backward = flyDirection.up = flyDirection.down = false; flightCarrier = null; }
    if (secretPanel) {
      var b = secretPanel.querySelector("#secret-fly-toggle");
      if (b) b.textContent = flyMode ? "FLIGHT: ON" : "FLIGHT: OFF";
      var s = secretPanel.querySelector("#secret-fly-status");
      if (s) s.textContent = flyMode ? "Hold an arrow key to move; release to stop. Separate from 10×." : "Flight is off.";
    }
  }

  var uiOutlineEnabled = false;
  var uiOutlineStyle = null;

  function setUIOutlines(enabled) {
    uiOutlineEnabled = !!enabled;
    document.documentElement.classList.toggle("retro-ui-outlines", uiOutlineEnabled);
    if (!uiOutlineStyle) {
      uiOutlineStyle = document.createElement("style");
      uiOutlineStyle.id = "retro-ui-outline-style";
      uiOutlineStyle.textContent =
        "html.retro-ui-outlines body * { outline: 1px solid rgba(255, 70, 70, .78) !important; outline-offset: -1px !important; }" +
        "html.retro-ui-outlines body canvas { outline: 2px solid #00e5ff !important; }" +
        "html.retro-ui-outlines body button, html.retro-ui-outlines body input, html.retro-ui-outlines body select, html.retro-ui-outlines body textarea { outline: 2px solid #ffe600 !important; }" +
        "html.retro-ui-outlines body img, html.retro-ui-outlines body video, html.retro-ui-outlines body iframe { outline: 2px solid #b56bff !important; }";
      document.head.appendChild(uiOutlineStyle);
    }
    if (secretPanel) {
      var outlineButton = secretPanel.querySelector("#secret-ui-outlines");
      if (outlineButton) outlineButton.textContent = uiOutlineEnabled ? "▣ UI OUTLINES: ON" : "▣ UI OUTLINES: OFF";
      var outlineStatus = secretPanel.querySelector("#secret-fly-status");
      if (outlineStatus) outlineStatus.textContent = uiOutlineEnabled
        ? "UI outlines are visible. Yellow = controls, cyan = game canvas, purple = media."
        : (flyMode ? "Flight is on. Hold an arrow key to move." : "Flight is off.");
    }
  }

  function createSecretPanel() {
    secretPanel = document.createElement("aside");
    secretPanel.id = "retro-secret-flight";
    secretPanel.hidden = true;
    secretPanel.innerHTML =
      '<div class="rs-head"><b>☢ SECRET FLIGHT LAB</b><button id="secret-close" type="button" title="Hide secret menu">×</button></div>' +
      '<button id="secret-fly-toggle" type="button">FLIGHT: OFF</button>' +
      '<div class="rs-tools"><button id="secret-turbo" type="button">⚡ TURBO: OFF</button><button id="secret-dash" type="button">➤ SKY DASH</button></div>' +
      '<div class="rs-tools"><button id="secret-hover" type="button">☁ HOVER: ON</button><button id="secret-ui-outlines" type="button">▣ UI OUTLINES: OFF</button></div>' +
      '<div class="rs-label">FLIGHT SPEED <b id="secret-speed-value">5</b></div><input id="secret-speed" type="range" min="1" max="24" value="5">' +
      '<div class="rs-label">ALTITUDE <b id="secret-altitude-value">55</b></div><input id="secret-altitude" type="range" min="20" max="160" value="55">' +
      '<p class="rs-keys">ARROWS: steer · TURBO: 2.5× · DASH: burst forward</p>' +
      '<p id="secret-fly-status">Flight is off.</p>' +
      '<small>Open the main cheat menu, then press F. Arrow keys fly.</small>';
    document.body.appendChild(secretPanel);
    secretPanel.querySelector("#secret-fly-toggle").addEventListener("click", function () { setFlyMode(!flyMode); });
    secretPanel.querySelector("#secret-turbo").addEventListener("click", function () {
      flyTurbo = !flyTurbo;
      secretPanel.querySelector("#secret-turbo").textContent = flyTurbo ? "⚡ TURBO: ON" : "⚡ TURBO: OFF";
    });
    secretPanel.querySelector("#secret-hover").addEventListener("click", function () {
      flyHover = !flyHover;
      secretPanel.querySelector("#secret-hover").textContent = flyHover ? "☁ HOVER: ON" : "☁ HOVER: OFF";
    });
    secretPanel.querySelector("#secret-ui-outlines").addEventListener("click", function () {
      setUIOutlines(!uiOutlineEnabled);
    });
    secretPanel.querySelector("#secret-dash").addEventListener("click", function () {
      if (!flyMode) { secretPanel.querySelector("#secret-fly-status").textContent = "Turn Flight on first."; return; }
      var active = getCarrierAndController();
      var p = active.carrier;
      if (!p || !active.controller) { secretPanel.querySelector("#secret-fly-status").textContent = "Get the ball first, then dash."; return; }
      var xKey = typeof p.x === "number" ? "x" : (typeof p.gmlx === "number" ? "gmlx" : null);
      if (xKey) {
        p[xKey] += 220;
        if (typeof p.gmlz === "number" && flyHover) p.gmlz = flyAltitude;
        if (typeof p.gmlzvel === "number" && flyHover) p.gmlzvel = 0;
        secretPanel.querySelector("#secret-fly-status").textContent = "SKY DASH! Burst forward.";
      } else secretPanel.querySelector("#secret-fly-status").textContent = "Could not find player position.";
    });
    secretPanel.querySelector("#secret-speed").addEventListener("input", function (e) {
      flySpeed = Number(e.target.value) || 5;
      secretPanel.querySelector("#secret-speed-value").textContent = String(flySpeed);
    });
    secretPanel.querySelector("#secret-altitude").addEventListener("input", function (e) {
      flyAltitude = Number(e.target.value) || 55;
      secretPanel.querySelector("#secret-altitude-value").textContent = String(flyAltitude);
    });
    secretPanel.querySelector("#secret-close").addEventListener("click", function () { setFlyMode(false); secretPanel.hidden = true; });
  }

  function createMenu() {
    panel = document.createElement("section");
    panel.id = "cheat-menu";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", "Retro Bowl cheat menu");
    panel.hidden = true;
    panel.innerHTML =
      '<div class="cm-topline"><span class="cm-live"><i></i> GAME TOOLS</span><span class="cm-version">V3.4.0</span></div>' +
      '<header class="cm-header"><div><div class="cm-eyebrow">RETRO BOWL</div><h2>CHEAT <b>CONTROL</b></h2><p>Customize your career. Play your way.</p></div><button class="cm-close" id="close-cheat-menu" type="button" aria-label="Close menu">×</button></header>' +
      '<div class="cm-speedbar"><div><strong>⚡ BULLET RUNNER</strong><small>Only the ball carrier gets boosted speed</small></div><button id="bullet-speed" class="cm-toggle" type="button">OFF · 10×</button></div>' +
      '<div class="cm-search-wrap"><span>⌕</span><input id="cm-cheat-search" type="search" autocomplete="off" placeholder="Find a cheat… (e.g. fans, roster, credits)" aria-label="Search cheats"><kbd> / </kbd></div>' +
      '<div class="cm-section"><button class="cm-section-title cm-dropdown-toggle" type="button" aria-expanded="false" aria-controls="cm-team-options"><span>01</span> TEAM & ROSTER <em>＋</em></button><div class="cheat-grid cm-dropdown-content" id="cm-team-options" hidden>' +
      '<button class="cm-action cm-feature" id="max-player-stats" type="button"><span class="cm-icon">★</span><span><b>BUILD A GOD SQUAD</b><small>Replace roster with max-stat players</small></span><em>›</em></button>' +
      '<button class="cm-action" id="max-current-roster" type="button"><span class="cm-icon">↗</span><span><b>Max player stats</b><small>Upgrade current roster</small></span></button>' +
      '<button class="cm-action" id="max-morale" type="button"><span class="cm-icon">♥</span><span><b>Max morale</b><small>Players and staff to 100</small></span></button>' +
      '<button class="cm-action" id="perfect-condition" type="button"><span class="cm-icon">✚</span><span><b>Full condition</b><small>Restore player condition</small></span></button>' +
      '<button class="cm-action" id="clear-injuries" type="button"><span class="cm-icon">＋</span><span><b>Clear injuries</b><small>Recover the whole roster</small></span></button>' +
      '<button class="cm-action cm-feature" id="full-team-recovery" type="button"><span class="cm-icon">✦</span><span><b>FULL TEAM RECOVERY</b><small>One tap: max morale, clear injuries, restore condition</small></span><em>›</em></button>' +
      '<button class="cm-action" id="max-facilities" type="button"><span class="cm-icon">⌂</span><span><b>Max facilities</b><small>Training, rehab, stadium</small></span></button>' +
      '</div></div>' +
      '<div class="cm-section"><button class="cm-section-title cm-dropdown-toggle" type="button" aria-expanded="false" aria-controls="cm-career-options"><span>02</span> CAREER & MATCH <em>＋</em></button><div class="cheat-grid cm-dropdown-content" id="cm-career-options" hidden>' +
      '<button class="cm-action" id="max-fans" type="button"><span class="cm-icon">★</span><span><b>MAX FANS</b><small>Max fan count and fan morale when available</small></span></button>' +
      '<button class="cm-action" id="max-coaches" type="button"><span class="cm-icon">♟</span><span><b>BEST COACHES</b><small>Upgrade coaching staff ratings</small></span></button>' +
      '<button class="cm-action" id="champion-badges" type="button"><span class="cm-icon">🏆</span><span><b>CHAMPION BADGES</b><small>Add championship flags when supported</small></span></button>' +
      '' +
      '<button class="cm-action cm-feature" id="auto-win" type="button"><span class="cm-icon">🏆</span><span><b>AUTO WIN</b><small>Finish the active match as a win</small></span><em>›</em></button>' +
      '<button class="cm-action" id="unlimited-credits" type="button"><span class="cm-icon">∞</span><span><b>UNLIMITED COACH CREDITS</b><small>Automatically keep credits at 999,999</small></span></button>' +
      '</div></div>' +
      '<div class="cm-section"><button class="cm-section-title cm-dropdown-toggle" type="button" aria-expanded="false" aria-controls="cm-player-options"><span>03</span> PLAYER BOOSTS <em>＋</em></button><div class="cheat-grid cm-dropdown-content" id="cm-player-options" hidden>' +
      '<button class="cm-action cm-feature" id="infinite-condition" type="button"><span class="cm-icon">∞</span><span><b>INFINITE CONDITION</b><small>Keep your roster at 100% condition automatically</small></span><em>›</em></button>' +
      '</div></div>' +
      '<div class="cm-section"><div class="cm-section-title"><span>04</span> COACH CREDITS</div><div class="cm-credit-row"><label for="coach-credit-amount">Add any amount</label><input id="coach-credit-amount" type="text" inputmode="decimal" autocomplete="off" autocapitalize="off" spellcheck="false" value="1000" aria-label="Coach credits amount"></div><div class="cm-credit-actions"><button id="add-coach-credits" type="button">＋ Add credits</button><button id="max-coach-credits" type="button">MAX 999,999</button></div></div>' +
      '<div class="cm-footer"><span>✓ Changes apply to your active career</span><span>SHIFT + C</span></div>' +
      '<p id="cheat-status" aria-live="polite">Choose a feature to get started.</p>';

    var style = document.createElement("style");
    style.textContent =
      "#cheat-menu{--cm-muted:#9eb0c5;position:fixed;z-index:2147483647;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,calc(100vw - 24px));max-height:min(92dvh,900px);overflow:auto;padding:clamp(15px,3vw,25px);background:radial-gradient(ellipse at 90% 0%,#263e5c 0%,transparent 42%),linear-gradient(145deg,#14243a,#0b1422 78%);color:#f4f7fb;border:1px solid #536982;border-radius:22px;box-shadow:0 28px 90px #000c,0 0 0 1px #ffffff0c inset;font:14px/1.35 system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}";
    style.textContent +=
      "#cheat-menu .cm-dropdown-toggle{display:flex;width:100%;align-items:center;justify-content:space-between;gap:10px;text-align:left;cursor:pointer;padding:13px 15px;border:2px solid #f2e900;border-radius:3px;background:#174bd0;color:#fff;font:900 13px monospace;box-shadow:4px 4px 0 #102b79;margin:8px 0 10px}#cheat-menu .cm-dropdown-toggle em{font-style:normal;color:#f2e900;font-size:20px}#cheat-menu .cm-dropdown-content{padding:5px 2px 12px;animation:cmDropIn .14s ease-out}#cheat-menu .cm-dropdown-content[hidden]{display:none}@keyframes cmDropIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}" +
      "#cheat-menu[hidden]{display:none}#cheat-menu *{box-sizing:border-box}#cheat-menu .cm-topline{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}#cheat-menu .cm-live{font-size:10px;letter-spacing:2px;font-weight:900;color:#9db1c8}#cheat-menu .cm-live i{display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:#54e39b;box-shadow:0 0 12px #54e39b}#cheat-menu .cm-version{font-size:10px;font-weight:900;letter-spacing:1px;color:#a8bbd0;background:#ffffff10;border:1px solid #ffffff16;padding:5px 9px;border-radius:20px}";
    style.textContent +=
      "#cheat-menu .cm-header{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:17px}#cheat-menu .cm-eyebrow{font-size:10px;font-weight:900;letter-spacing:3px;color:#ffd45a;margin-bottom:3px}#cheat-menu h2{font-size:clamp(25px,6vw,34px);line-height:1;margin:0;font-weight:950;letter-spacing:-1.5px;color:#fff}#cheat-menu h2 b{color:#ffd45a}#cheat-menu .cm-header p{margin:8px 0 0;color:var(--cm-muted);font-size:12px}#cheat-menu .cm-close{width:36px;height:36px;border-radius:11px;border:1px solid #ffffff22;background:#ffffff0c;color:#fff;font-size:25px;line-height:1;cursor:pointer}";
    style.textContent +=
      "#cheat-menu .cm-speedbar{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:13px 14px;margin-bottom:20px;border:1px solid #a5d5ff35;border-radius:14px;background:linear-gradient(100deg,#1d4560,#1a2d43)}#cheat-menu .cm-speedbar strong{display:block;font-size:12px;letter-spacing:.7px;color:#fff}#cheat-menu .cm-speedbar small{display:block;color:#b8cde0;font-size:10px;margin-top:3px}#cheat-menu .cm-toggle{min-width:90px;padding:9px 12px;border:1px solid #78a9c6;border-radius:10px;background:#10263a;color:#cce9ff;font-weight:900;font-size:11px;cursor:pointer}";
    style.textContent +=
      "#cheat-menu .cm-section{margin:0 0 18px}#cheat-menu .cm-section-title{display:flex;align-items:center;gap:9px;margin:0 0 9px;color:#dce8f5;font-size:10px;font-weight:900;letter-spacing:1.5px}#cheat-menu .cm-section-title span{color:#ffd45a;font-variant-numeric:tabular-nums}#cheat-menu .cheat-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}#cheat-menu .cm-action{min-width:0;min-height:63px;display:flex;align-items:center;gap:10px;text-align:left;padding:10px;border:1px solid #2b4059;border-radius:12px;background:linear-gradient(145deg,#1c3048,#142337);color:#f4f7fb;cursor:pointer;transition:transform .12s,border-color .12s,background .12s}#cheat-menu .cm-action:active{transform:scale(.98)}#cheat-menu .cm-action:hover{border-color:#8aa7c4;background:#243b55}#cheat-menu .cm-action .cm-icon{flex:0 0 30px;width:30px;height:30px;display:grid;place-items:center;border-radius:9px;background:#ffffff12;color:#ffd45a;font-size:17px;font-weight:900}#cheat-menu .cm-action b{display:block;font-size:11px;font-weight:850;line-height:1.25}#cheat-menu .cm-action small{display:block;color:var(--cm-muted);font-size:9px;line-height:1.3;margin-top:4px}#cheat-menu .cm-action em{margin-left:auto;color:#ffd45a;font-size:23px;font-style:normal}#cheat-menu .cm-action.cm-feature{grid-column:1/-1;min-height:67px;border-color:#927b42;background:linear-gradient(100deg,#3b3424,#1c2b3d)}#cheat-menu .cm-action.cm-feature .cm-icon{background:#ffd45a20}";
    style.textContent +=
      "#cheat-menu .cm-credit-row{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px;color:#dce8f5;font-size:11px}#cheat-menu input[type=number]{width:130px;min-width:0;padding:9px 10px;border:1px solid #3b536d;border-radius:9px;background:#0d1928;color:#fff;font:700 13px system-ui}#cheat-menu .cm-credit-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}#cheat-menu .cm-credit-actions button{padding:10px;border-radius:10px;border:1px solid #6b8ba8;background:#203b54;color:#fff;font-size:11px;font-weight:900;cursor:pointer}#cheat-menu .cm-credit-actions button:last-child{border-color:#a68a43;background:#4b4024;color:#ffe28a}#cheat-menu .cm-footer{display:flex;justify-content:space-between;gap:10px;padding-top:12px;border-top:1px solid #ffffff17;color:#93a9c0;font-size:9px}#cheat-menu .cm-footer span:last-child{font-weight:900;letter-spacing:1px;color:#d3dfec}#cheat-menu #cheat-status{min-height:18px;margin:9px 0 0;padding:9px 10px;border-radius:9px;background:#ffffff09;color:#c5d6e7;font-size:11px}";
    style.textContent +=
      "#cheat-menu{left:calc(50% + (env(safe-area-inset-left) - env(safe-area-inset-right))/2);width:min(600px,calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 28px));padding:clamp(18px,3.2vw,28px)}#cheat-menu .cm-action b{font-size:12px;line-height:1.35}#cheat-menu .cm-action small{font-size:10px;line-height:1.4}#cheat-menu .cm-section-title{font-size:11px}#cheat-menu #cheat-status{font-size:12px;line-height:1.45}#cheat-menu .cm-credit-row{font-size:12px}#cheat-menu input[type=text]{width:150px;min-width:0;padding:11px 12px;border:2px solid #fff;border-radius:2px;background:#123db5;color:#fff;font:700 16px monospace;box-shadow:inset 2px 2px 0 #0b2e91}#cheat-menu-launcher{position:fixed;z-index:2147483645;top:calc(10px + env(safe-area-inset-top));left:calc(10px + env(safe-area-inset-left));width:42px;height:42px;border:2px solid #fff;border-radius:4px;background:#174bd0;color:#f2e900;font:900 22px monospace;box-shadow:3px 3px 0 #102b79;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}#cheat-menu-launcher:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #102b79}#cheat-menu-launcher:focus-visible{outline:3px dashed #f2e900;outline-offset:3px}" +
      "#bullet-runner-indicator{position:fixed;z-index:2147483646;top:12px;right:12px;padding:9px 13px;background:linear-gradient(100deg,#087b35,#075b2b);color:#fff;border:1px solid #8dffad;border-radius:10px;font:bold 12px system-ui;box-shadow:0 4px 18px #0008;pointer-events:none}#bullet-runner-indicator[hidden]{display:none}@media(max-width:420px){#cheat-menu .cheat-grid{grid-template-columns:1fr}#cheat-menu .cm-action.cm-feature{grid-column:auto}#cheat-menu .cm-footer{font-size:8px}}@media(orientation:landscape) and (max-height:520px){#cheat-menu{max-height:96dvh;padding:12px}#cheat-menu .cm-header{margin-bottom:9px}#cheat-menu .cm-section{margin-bottom:10px}#cheat-menu .cm-action{min-height:52px}}";


    // Retro Bowl scoreboard palette: royal blue, bright yellow, and white pixel accents.
    style.textContent +=
      "#cheat-menu{--cm-muted:#d9e4ff;background:linear-gradient(180deg,#2867f2 0%,#174bd0 100%);color:#fff;border:3px solid #fff;border-radius:5px;box-shadow:7px 7px 0 #102b79,0 0 0 9999px #06174799;font-family:monospace;image-rendering:pixelated}" +
      "#cheat-menu .cm-topline{padding:7px 9px;margin:-5px -5px 13px;background:#174bd0;border:2px solid #fff;color:#fff;box-shadow:0 3px 0 #f2e900}" +
      "#cheat-menu .cm-live{color:#fff;font-size:10px;letter-spacing:2px;text-shadow:1px 1px #102b79}#cheat-menu .cm-live i{border-radius:0;background:#f2e900;box-shadow:2px 2px 0 #102b79}#cheat-menu .cm-version{border:2px solid #fff;border-radius:2px;background:#2867f2;color:#fff;padding:4px 7px;box-shadow:2px 2px 0 #102b79}" +
      "#cheat-menu .cm-eyebrow{color:#f2e900;letter-spacing:2px;text-shadow:1px 1px #102b79}#cheat-menu h2{color:#fff;letter-spacing:-1px;text-shadow:2px 2px 0 #102b79}#cheat-menu h2 b{color:#f2e900}#cheat-menu .cm-header p{color:#e0e9ff;font-weight:700}#cheat-menu .cm-close{border:2px solid #fff;border-radius:2px;background:#174bd0;color:#fff;box-shadow:3px 3px 0 #102b79;font-family:monospace;font-weight:900}" +
      "#cheat-menu .cm-speedbar{border:3px solid #fff;border-radius:3px;background:#174bd0;box-shadow:4px 4px 0 #102b79}#cheat-menu .cm-speedbar strong{color:#f2e900;font-family:monospace;letter-spacing:1px}#cheat-menu .cm-speedbar small{color:#e0e9ff}#cheat-menu .cm-toggle{border:2px solid #fff;border-radius:2px;background:#f2e900;color:#142d79;box-shadow:3px 3px 0 #102b79;font-family:monospace;font-weight:900}" +
      "#cheat-menu .cm-section-title{color:#fff;border-bottom:2px solid #f2e900;padding-bottom:6px;font-family:monospace;letter-spacing:1px;text-shadow:1px 1px #102b79}#cheat-menu .cm-section-title span{color:#f2e900}#cheat-menu .cheat-grid{gap:9px}#cheat-menu .cm-action{border:2px solid #fff;border-radius:3px;background:#1b55dc;color:#fff;box-shadow:3px 3px 0 #102b79;font-family:monospace;transition:transform .08s,box-shadow .08s,background .08s}#cheat-menu .cm-action:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #102b79}#cheat-menu .cm-action:hover{border-color:#f2e900;background:#3475ff}#cheat-menu .cm-action .cm-icon{border:2px solid #fff;border-radius:2px;background:#1044c3;color:#f2e900;font-family:monospace}#cheat-menu .cm-action b{font-family:monospace;font-size:11px;letter-spacing:.2px;color:#fff}#cheat-menu .cm-action small{color:#d9e4ff;font-family:monospace;font-weight:700}#cheat-menu .cm-action em{color:#f2e900}#cheat-menu .cm-action.cm-feature{border:3px solid #f2e900;border-radius:3px;background:linear-gradient(100deg,#1743bd,#2867f2);box-shadow:4px 4px 0 #102b79}#cheat-menu .cm-action.cm-feature .cm-icon{background:#103daF;color:#f2e900}" +
      "#cheat-menu .cm-credit-row{color:#fff;font-family:monospace;font-weight:700}#cheat-menu #coach-credit-amount{display:block;position:relative;z-index:2147483647;pointer-events:auto!important;user-select:text;-webkit-user-select:text;touch-action:pan-y;width:170px;min-width:100px;min-height:46px;padding:12px;font-size:18px;opacity:1}#cheat-menu input[type=number]{border:2px solid #fff;border-radius:2px;background:#123db5;color:#fff;font-family:monospace;box-shadow:inset 2px 2px 0 #0b2e91}#cheat-menu .cm-credit-actions button{border:2px solid #fff;border-radius:2px;background:#174bd0;color:#fff;box-shadow:3px 3px 0 #102b79;font-family:monospace}#cheat-menu .cm-credit-actions button:last-child{border:2px solid #fff;border-radius:2px;background:#f2e900;color:#142d79;box-shadow:3px 3px 0 #102b79}#cheat-menu .cm-footer{border-top:2px solid #f2e900;color:#e0e9ff;font-family:monospace;font-weight:700}#cheat-menu .cm-footer span:last-child{color:#f2e900}#cheat-menu #cheat-status{border:2px solid #fff;border-radius:2px;background:#123db5;color:#fff;font-family:monospace;font-weight:700}" +
      "#bullet-runner-indicator{border:3px solid #fff;border-radius:2px;background:#174bd0;color:#f2e900;font-family:monospace;box-shadow:4px 4px 0 #102b79}#cheat-menu button:focus-visible,#cheat-menu input:focus-visible{outline:3px dashed #f2e900;outline-offset:3px}";



    style.textContent +=
      "#retro-secret-flight .rs-tools{display:flex;gap:7px;margin:8px 0}#retro-secret-flight .rs-tools button{flex:1;font-size:10px;padding:8px 5px}#retro-secret-flight{position:fixed;z-index:2147483646;right:14px;top:50%;transform:translateY(-50%);width:min(270px,calc(100vw - 24px));padding:14px;background:#174bd0;color:#fff;border:3px solid #fff;box-shadow:5px 5px 0 #102b79;font:12px monospace}#retro-secret-flight[hidden]{display:none}#retro-secret-flight .rs-head{display:flex;justify-content:space-between;align-items:center;color:#f2e900;margin-bottom:12px}#retro-secret-flight button{border:2px solid #fff;background:#2867f2;color:#fff;padding:10px;font:900 11px monospace;cursor:pointer;box-shadow:2px 2px 0 #102b79}#retro-secret-flight .rs-head button{padding:3px 9px;font-size:18px}#retro-secret-flight #secret-fly-toggle{width:100%;background:#f2e900;color:#142d79}#retro-secret-flight .rs-label{display:flex;justify-content:space-between;margin:14px 0 5px}#retro-secret-flight input{width:100%;accent-color:#f2e900}#retro-secret-flight .rs-keys{padding:10px;border:2px dashed #f2e900;text-align:center;font-weight:900;letter-spacing:1px}#retro-secret-flight p{color:#e0e9ff;font-size:10px;line-height:1.4}#retro-secret-flight hr{border:0;border-top:2px solid #f2e900;margin:13px 0}#retro-secret-flight small{display:block;color:#d9e4ff;margin-top:12px;line-height:1.4}@media(max-width:600px){#retro-secret-flight{right:8px;top:auto;bottom:8px;transform:none;width:min(250px,calc(100vw - 16px))}}";

    style.textContent +=
      "#cheat-menu .cm-search-wrap{display:flex;align-items:center;gap:10px;margin:0 0 15px;padding:9px 12px;border:2px solid #fff;background:#123db5;box-shadow:3px 3px 0 #102b79;color:#f2e900}#cheat-menu .cm-search-wrap>span{font-size:22px;font-weight:900}#cheat-menu #cm-cheat-search{flex:1;min-width:0;border:0!important;outline:0!important;background:transparent!important;box-shadow:none!important;color:#fff;font:700 12px monospace;padding:7px 2px}#cheat-menu #cm-cheat-search::placeholder{color:#c8d8ff;opacity:1}#cheat-menu .cm-search-wrap kbd{padding:3px 6px;border:1px solid #fff;color:#fff;font:10px monospace}#cheat-menu .cm-action[hidden],#cheat-menu .cm-section.cm-no-results{display:none!important}#cheat-menu .cm-search-empty{display:none;padding:13px;border:2px dashed #f2e900;color:#fff;text-align:center;font:11px monospace}#cheat-menu .cm-search-empty.cm-visible{display:block}#cheat-menu .cm-section-title{user-select:none}#cheat-menu .cm-dropdown-toggle:focus-visible,#cheat-menu #cm-cheat-search:focus-visible{outline:3px dashed #f2e900!important;outline-offset:3px}";
 
    menuLauncher = document.createElement("button");
    menuLauncher.id = "cheat-menu-launcher";
    menuLauncher.type = "button";
    menuLauncher.setAttribute("aria-label", "Open cheat menu");
    menuLauncher.title = "Open cheat menu";
    menuLauncher.textContent = "⚙";
    menuLauncher.addEventListener("click", toggleMenu);
    document.body.appendChild(menuLauncher);

    bulletIndicator = document.createElement("div");
    bulletIndicator.id = "bullet-runner-indicator";
    bulletIndicator.textContent = "✓ RUNNER 10×";
    bulletIndicator.hidden = true;
    document.body.appendChild(bulletIndicator);
    document.head.appendChild(style);
    document.body.appendChild(panel);
    createSecretPanel();
    status = panel.querySelector("#cheat-status");

    panel.querySelectorAll(".cm-dropdown-toggle").forEach(function (toggle) {
      toggle.addEventListener("click", function () {
        var content = panel.querySelector("#" + toggle.getAttribute("aria-controls"));
        var open = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", open ? "false" : "true");
        content.hidden = open;
        toggle.querySelector("em").textContent = open ? "＋" : "−";
      });
    });

    // Live cheat finder: searches action names and descriptions without hiding
    // the normal category layout when the search box is empty.
    var cheatSearch = panel.querySelector("#cm-cheat-search");
    var cheatSections = Array.prototype.slice.call(panel.querySelectorAll(".cm-section"));
    var searchEmpty = document.createElement("div");
    searchEmpty.className = "cm-search-empty";
    searchEmpty.textContent = "NO MATCHING CHEATS — TRY ANOTHER SEARCH";
    cheatSearch.parentNode.insertAdjacentElement("afterend", searchEmpty);
    cheatSearch.addEventListener("input", function () {
      var query = cheatSearch.value.trim().toLowerCase();
      var matches = 0;
      cheatSections.forEach(function (section) {
        var actions = Array.prototype.slice.call(section.querySelectorAll(".cm-action"));
        var sectionMatches = 0;
        actions.forEach(function (action) {
          var found = !query || action.textContent.toLowerCase().indexOf(query) !== -1;
          action.hidden = !found;
          if (found) sectionMatches++;
        });
        if (actions.length) {
          section.classList.toggle("cm-no-results", !!query && sectionMatches === 0);
          if (query && sectionMatches) {
            var content = section.querySelector(".cm-dropdown-content");
            var toggle = section.querySelector(".cm-dropdown-toggle");
            if (content && toggle) {
              content.hidden = false;
              toggle.setAttribute("aria-expanded", "true");
              toggle.querySelector("em").textContent = "−";
            }
          } else if (!query) {
            var normalContent = section.querySelector(".cm-dropdown-content");
            var normalToggle = section.querySelector(".cm-dropdown-toggle");
            if (normalContent && normalToggle) {
              var shouldOpen = !!savedSettings["section" + Array.prototype.indexOf.call(panel.querySelectorAll(".cm-dropdown-toggle"), normalToggle)];
              normalContent.hidden = !shouldOpen;
              normalToggle.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
              normalToggle.querySelector("em").textContent = shouldOpen ? "−" : "＋";
            }
          }
        }
        matches += sectionMatches;
      });
      searchEmpty.classList.toggle("cm-visible", !!query && matches === 0);
    });
    cheatSearch.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        cheatSearch.value = "";
        cheatSearch.dispatchEvent(new Event("input", { bubbles: true }));
        cheatSearch.blur();
      }
    });
    panel.querySelector("#add-coach-credits").addEventListener("click", addCredits);
    panel.querySelector("#max-coach-credits").addEventListener("click", maxCoachCredits);
    panel.querySelector("#max-fans").addEventListener("click", maxFans);
    panel.querySelector("#max-coaches").addEventListener("click", maxCoaches);
    panel.querySelector("#champion-badges").addEventListener("click", awardChampionshipBadges);
    panel.querySelector("#unlimited-credits").addEventListener("click", function () { toggleUnlimitedCredits(); });
    var creditField = panel.querySelector("#coach-credit-amount");
    creditField.readOnly = false;
    creditField.disabled = false;
    creditField.tabIndex = 0;
    creditField.addEventListener("focus", function () { this.select(); });
    ["touchstart", "touchend", "pointerdown", "mousedown", "click"].forEach(function (type) {
      creditField.addEventListener(type, function (event) {
        event.stopPropagation();
        if (type === "touchend" || type === "pointerdown" || type === "mousedown" || type === "click") {
          creditField.focus();
        }
      }, { passive: type === "touchstart" || type === "touchend" });
    });
    creditField.addEventListener("keydown", function (event) { event.stopPropagation(); });
    creditField.addEventListener("input", function (event) { event.stopPropagation(); });
    panel.querySelector("#coach-credit-amount").addEventListener("click", function (event) { event.stopPropagation(); });
    panel.querySelector("#coach-credit-amount").addEventListener("touchstart", function (event) { event.stopPropagation(); }, { passive: true });
    panel.querySelector("#max-morale").addEventListener("click", maxMorale);
    panel.querySelector("#max-facilities").addEventListener("click", maxFacilities);
    panel.querySelector("#perfect-condition").addEventListener("click", perfectCondition);
    panel.querySelector("#max-current-roster").addEventListener("click", maxCurrentRoster);
    panel.querySelector("#clear-injuries").addEventListener("click", clearInjuriesAndFatigue);
    panel.querySelector("#full-team-recovery").addEventListener("click", fullTeamRecovery);
    panel.querySelector("#max-player-stats").addEventListener("click", fillTeamWithMaxedPlayers);
    panel.querySelector("#auto-win").addEventListener("click", autoWin);
    panel.querySelector("#infinite-condition").addEventListener("click", function () { toggleInfiniteCondition(); });
    panel.querySelector("#bullet-speed").addEventListener("click", function () {
      setBulletMode(!bulletMode);
      panel.querySelector("#bullet-speed").textContent = bulletMode ? "ON · 10×" : "OFF · 10×";
    });
    panel.querySelector("#close-cheat-menu").addEventListener("click", toggleMenu);

    // Restore saved toggles and open sections on every visit/reload.
    panel.querySelectorAll(".cm-dropdown-toggle").forEach(function (toggle, index) {
      var open = !!savedSettings["section" + index];
      var content = panel.querySelector("#" + toggle.getAttribute("aria-controls"));
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      content.hidden = !open;
      toggle.querySelector("em").textContent = open ? "−" : "＋";
      toggle.addEventListener("click", function () { saveSetting("section" + index, toggle.getAttribute("aria-expanded") === "true"); });
    });
    setBulletMode(!!savedSettings.bulletMode);
    if (savedSettings.infiniteCondition) toggleInfiniteCondition(true);
    if (savedSettings.unlimitedCredits) toggleUnlimitedCredits(true);
  }

  // Narrow command bridge used by the remote-control relay. Only named,
  // existing cheat actions are exposed; arbitrary JavaScript is never accepted.
  window.RetroRemoteCheats = {
    execute: function (command) {
      var actions = {
        "max-fans": maxFans,
        "max-coaches": maxCoaches,
        "champion-badges": awardChampionshipBadges,
        "max-morale": maxMorale,
        "max-facilities": maxFacilities,
        "perfect-condition": perfectCondition,
        "max-current-roster": maxCurrentRoster,
        "clear-injuries": clearInjuriesAndFatigue,
        "full-team-recovery": fullTeamRecovery,
        "max-player-stats": fillTeamWithMaxedPlayers,
        "auto-win": autoWin,
        "max-coach-credits": maxCoachCredits,
        "unlimited-credits": function () { toggleUnlimitedCredits(); },
        "infinite-condition": function () { toggleInfiniteCondition(); },
        "bullet-speed": function () { setBulletMode(!bulletMode); }
      };
      if (!Object.prototype.hasOwnProperty.call(actions, command)) return false;
      try {
        var outcome = actions[command]();
        if (command === "auto-win" && outcome !== true) {
          return { ok: false, command: command, error: "Start a career game and run Auto Win during the match." };
        }
        return { ok: true, command: command, bulletMode: bulletMode };
      } catch (error) {
        return { ok: false, command: command, error: String(error && error.message || error) };
      }
    }
  };

  function toggleMenu() {
    if (!panel) return;
    panel.hidden = !panel.hidden;
    // Keep the secret flight panel independent; closing the main menu must not hide it.
    if (!panel.hidden) setStatus("Choose an option. Changes apply to the active career.");
  }

  // Let the credit field receive normal desktop keyboard input instead of
  // allowing the GameMaker game's keyboard handlers to consume those keys.
  ["keydown", "keypress", "keyup"].forEach(function (type) {
    window.addEventListener(type, function (event) {
      var target = event.target;
      if (target && target.id === "coach-credit-amount") {
        event.stopImmediatePropagation();
      }
    }, true);
  });

  document.addEventListener("keydown", function (event) {
    var target = event.target;
    var isTyping = target && (
      target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
    );
    if (!isTyping && !event.ctrlKey && !event.altKey && !event.metaKey && event.key && event.key.toLowerCase() === "f" && panel && !panel.hidden) {
      event.preventDefault();
      if (secretPanel) { var hideSecret = !secretPanel.hidden; if (hideSecret) setFlyMode(false); secretPanel.hidden = hideSecret; }
      return;
    }
    if (!isTyping && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey &&
        event.key && event.key.toLowerCase() === "c") {
      // Only cancel the cheat-menu shortcut itself. Never stop propagation:
      // the game's own keyboard/UI handlers must continue receiving input.
      event.preventDefault();
      toggleMenu();
    }
  }, false);


  document.addEventListener("keydown", function (event) {
    if (!flyMode || !secretPanel || secretPanel.hidden) return;
    var map = { ArrowRight: "forward", ArrowLeft: "backward", ArrowUp: "up", ArrowDown: "down" };
    var direction = map[event.key];
    if (direction) { event.preventDefault(); flyDirection[direction] = true; }
  }, true);
  document.addEventListener("keyup", function (event) {
    var map = { ArrowRight: "forward", ArrowLeft: "backward", ArrowUp: "up", ArrowDown: "down" };
    var direction = map[event.key];
    if (direction) flyDirection[direction] = false;
  }, true);
  window.addEventListener("blur", function () {
    flyDirection.forward = flyDirection.backward = flyDirection.up = flyDirection.down = false;
  });

  // Escape closes only the cheat panel; it does not interfere with game input
  // while the panel is hidden.
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && panel && !panel.hidden) {
      event.preventDefault();
      panel.hidden = true;
    }
  }, false);

  loadSettings();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createMenu, { once: true });
  } else {
    createMenu();
  }

})();