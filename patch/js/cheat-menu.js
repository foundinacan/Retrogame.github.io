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

  function setBulletMode(enabled) {
    bulletMode = enabled;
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
      '<div class="cheat-menu-heading"><h2>Retro Bowl Cheat Menu</h2><span>v1.1</span></div>' +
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


  // Fix touch selection for both post-touchdown choices. The stock game
  // only recognizes the 1-point action in this special selection branch.
  if (typeof window !== "undefined" && typeof window.gml_Script_s_find_default_button === "function") {
    window.gml_Script_s_find_default_button = function gml_Script_s_find_default_button(_inst,_other,argument0,
argument1){{if(!yyGetBool(global.gmlgamepad)){return;};if(yyGetBool(is_undefined(argument1))){argument1=global.gmlgp_1;};if(yyGetBool(argument0)){yyInst(_inst,_other,argument1).gmlui_selected=(-4);};if((yyGetBool(yyfnotequal(g_pBuiltIn.get_current_room(),2)))&&(yyGetBool((yyGetBool(yyInst(_inst,_other,98).gmlintro))||(yyGetBool(yyfequal(g_pBuiltIn.get_current_room(),0)))))){{{var __yy__v1698=GetWithArray(35);for(var __yy__v1699 in __yy__v1698){if(!__yy__v1698.hasOwnProperty(__yy__v1699))continue;var __yy__v1700=__yy__v1698[__yy__v1699];
{if(!yyGetBool(__yy__v1700.visible)){continue;};if((yyGetBool(__yy__v1700.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1700.layer))))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1700.id,"active")))&&(yyGetBool(!yyGetBool(__yy__v1700.gmlactive)))){continue;};if((yyGetBool(instance_exists(79)))&&(yyGetBool(yyfgreater(__yy__v1700.depth,yyInst(_inst,_other,79).depth)))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1700.id,"gp_mapped_button")))&&(yyGetBool(yyfnotequal(__yy__v1700.gmlgp_mapped_button,
(-1))))){continue;};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1700.gmlgp_allowed)),0)){continue;};var gmlsname=script_get_name(__yy__v1700.gmlonClickAction);if(yyGetBool(__yy__v1700.gmlflash)){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1700.id;return;};}else {{var ___sw1360___=ds_map_find_value(yyInst(_inst,_other,98).gmlmap_options,"saveslot");var ___swc1361___=-1;if(yyCompareVal(___sw1360___,2,g_GMLMathEpsilon,false)==0){___swc1361___=1;
}else if(yyCompareVal(___sw1360___,3,g_GMLMathEpsilon,false)==0){___swc1361___=2;}else if(yyCompareVal(___sw1360___,4,g_GMLMathEpsilon,false)==0){___swc1361___=3;}else if(yyCompareVal(___sw1360___,5,g_GMLMathEpsilon,false)==0){___swc1361___=4;}switch(___swc1361___){default :{if(yyGetBool(string_count("_LoadSlot1",gmlsname))){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1700.id;return;};};break;}case 1:{if(yyGetBool(string_count("_LoadSlot2",gmlsname))){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1700.id;
return;};};break;}case 2:{if(yyGetBool(string_count("_LoadSlot3",gmlsname))){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1700.id;return;};};break;}case 3:{if(yyGetBool(string_count("_LoadSlot4",gmlsname))){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1700.id;return;};};break;}case 4:{if(yyGetBool(string_count("_LoadSlot5",gmlsname))){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1700.id;return;};};break;}};};};}}};};};var ___sw1362___=g_pBuiltIn.get_current_room();var ___swc1363___=-1;
if(yyCompareVal(___sw1362___,10,g_GMLMathEpsilon,false)==0||yyCompareVal(___sw1362___,13,g_GMLMathEpsilon,false)==0||yyCompareVal(___sw1362___,12,g_GMLMathEpsilon,false)==0||yyCompareVal(___sw1362___,11,g_GMLMathEpsilon,false)==0){___swc1363___=0;}switch(___swc1363___){case 0:{{var __yy__v1701=GetWithArray(35);for(var __yy__v1702 in __yy__v1701){if(!__yy__v1701.hasOwnProperty(__yy__v1702))continue;var __yy__v1703=__yy__v1701[__yy__v1702];{if(yyfequal(__yy__v1703.gmlcolour,global.gmlc_primary)){{yyInst(_inst,
_other,argument1).gmlui_selected=__yy__v1703.id;return;};};}}};break;}};var gmllsi=gml_Script_s_get_last_selected(_inst,_other,g_pBuiltIn.get_current_room());if(yyfnotequal(gmllsi,(-1))){{gml_Script_slog(_inst,_other,yyfplus("last selected: ",__yy_gml_errCheck(string(gmllsi))));{var __yy__v1704=GetWithArray(35);for(var __yy__v1705 in __yy__v1704){if(!__yy__v1704.hasOwnProperty(__yy__v1705))continue;var __yy__v1706=__yy__v1704[__yy__v1705];{if(!yyGetBool(__yy__v1706.visible)){continue;};if((yyGetBool(__yy__v1706.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1706.layer))))){
continue;};if((yyGetBool(variable_instance_exists(__yy__v1706.id,"active")))&&(yyGetBool(!yyGetBool(__yy__v1706.gmlactive)))){continue;};if((yyGetBool(instance_exists(79)))&&(yyGetBool(yyfgreater(__yy__v1706.depth,yyInst(_inst,_other,79).depth)))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1706.id,"gp_mapped_button")))&&(yyGetBool(yyfnotequal(__yy__v1706.gmlgp_mapped_button,(-1))))){continue;};if((yyGetBool(yyInst(_inst,_other,global.gmlcustkb).gmlactive))&&(yyGetBool(!yyGetBool(__yy__v1706.gmlgp_active_editing)))){
continue;};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1706.gmlgp_allowed)),0)){continue;};if(yyfequal(gmllsi,__yy__v1706.id)){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1706.id;return;};};}}};{var __yy__v1707=GetWithArray(72);for(var __yy__v1708 in __yy__v1707){if(!__yy__v1707.hasOwnProperty(__yy__v1708))continue;var __yy__v1709=__yy__v1707[__yy__v1708];{if(!yyGetBool(__yy__v1709.visible)){continue;};if((yyGetBool(__yy__v1709.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1709.layer))))){
continue;};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1709.gmlgp_allowed)),0)){continue;};if(yyfequal(gmllsi,__yy__v1709.id)){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1709.id;return;};};}}};{var __yy__v1710=GetWithArray(40);for(var __yy__v1711 in __yy__v1710){if(!__yy__v1710.hasOwnProperty(__yy__v1711))continue;var __yy__v1712=__yy__v1710[__yy__v1711];{if(!yyGetBool(__yy__v1712.visible)){continue;};if((yyGetBool(__yy__v1712.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1712.layer))))){
continue;};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1712.gmlgp_allowed)),0)){continue;};if(yyfequal(gmllsi,__yy__v1712.id)){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1712.id;return;};};}}};};};{var __yy__v1713=GetWithArray(21);for(var __yy__v1714 in __yy__v1713){if(!__yy__v1713.hasOwnProperty(__yy__v1714))continue;var __yy__v1715=__yy__v1713[__yy__v1714];{if(!yyGetBool(__yy__v1715.visible)){continue;};if((yyGetBool(__yy__v1715.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1715.layer))))){
continue;};if((yyGetBool(variable_instance_exists(__yy__v1715.id,"active")))&&(yyGetBool(!yyGetBool(__yy__v1715.gmlactive)))){continue;};if((yyGetBool(instance_exists(79)))&&(yyGetBool(yyfgreater(__yy__v1715.depth,yyInst(_inst,_other,79).depth)))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1715.id,"gp_mapped_button")))&&(yyGetBool(yyfnotequal(__yy__v1715.gmlgp_mapped_button,(-1))))){continue;};if((yyGetBool(yyInst(_inst,_other,global.gmlcustkb).gmlactive))&&(yyGetBool(!yyGetBool(__yy__v1715.gmlgp_active_editing)))){
continue;};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1715.gmlgp_allowed)),0)){continue;};if(!yyGetBool(yyInst(_inst,_other,global.gmlcustkb).gmlactive)){continue;};if((yyGetBool(yyfequal(yyInst(_inst,_other,global.gmlcustkb).gmldefault_key,__yy__v1715.id)))||(yyGetBool(yyfequal(__yy__v1715.gmlimage,145)))){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1715.id;return;};};}}};{var __yy__v1716=GetWithArray(35);for(var __yy__v1717 in __yy__v1716){
if(!__yy__v1716.hasOwnProperty(__yy__v1717))continue;var __yy__v1718=__yy__v1716[__yy__v1717];{if(!yyGetBool(__yy__v1718.visible)){continue;};if((yyGetBool(__yy__v1718.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1718.layer))))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1718.id,"active")))&&(yyGetBool(!yyGetBool(__yy__v1718.gmlactive)))){continue;};if((yyGetBool(instance_exists(79)))&&(yyGetBool(yyfgreater(__yy__v1718.depth,yyInst(_inst,_other,79).depth)))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1718.id,
"gp_mapped_button")))&&(yyGetBool(yyfnotequal(__yy__v1718.gmlgp_mapped_button,(-1))))){continue;};if((yyGetBool(yyInst(_inst,_other,global.gmlcustkb).gmlactive))&&(yyGetBool(!yyGetBool(__yy__v1718.gmlgp_active_editing)))){continue;};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1718.gmlgp_allowed)),0)){continue;};var gmlsname=script_get_name(__yy__v1718.gmlonClickAction);if((yyGetBool(string_count("_Continue",gmlsname)))||(yyGetBool(string_count("_Back",
gmlsname)))||(yyGetBool(string_count("s_do_postmatch_dilemma",gmlsname)))||(yyGetBool(yyfequal(__yy__v1718.gmlonClickAction,kgml_Script_btn_response_1pt)))||(yyGetBool(yyfequal(__yy__v1718.gmlonClickAction,kgml_Script_btn_response_2pt)))){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1718.id;return;};};}}};{var __yy__v1719=GetWithArray(35);for(var __yy__v1720 in __yy__v1719){if(!__yy__v1719.hasOwnProperty(__yy__v1720))continue;var __yy__v1721=__yy__v1719[__yy__v1720];{if(!yyGetBool(__yy__v1721.visible)){continue;};if((yyGetBool(__yy__v1721.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1721.layer))))){
continue;};if((yyGetBool(variable_instance_exists(__yy__v1721.id,"active")))&&(yyGetBool(!yyGetBool(__yy__v1721.gmlactive)))){continue;};if((yyGetBool(instance_exists(79)))&&(yyGetBool(yyfgreater(__yy__v1721.depth,yyInst(_inst,_other,79).depth)))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1721.id,"gp_mapped_button")))&&(yyGetBool(yyfnotequal(__yy__v1721.gmlgp_mapped_button,(-1))))){continue;};if((yyGetBool(yyInst(_inst,_other,global.gmlcustkb).gmlactive))&&(yyGetBool(!yyGetBool(__yy__v1721.gmlgp_active_editing)))){
continue;};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1721.gmlgp_allowed)),0)){continue;};var gmlsname=script_get_name(__yy__v1721.gmlonClickAction);if((yyGetBool(string_count("Home",gmlsname)))||(yyGetBool(string_count("Back",gmlsname)))||(yyGetBool(string_count("Done",gmlsname)))||(yyGetBool(string_count("btn_click_HallOfFame",gmlsname)))||(yyGetBool(string_count("s_msg_clear",gmlsname)))||(yyGetBool(string_count("_no",gmlsname)))||(yyGetBool(string_count("_ChooseAFC",
gmlsname)))){{yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1721.id;return;};};}}};{var __yy__v1722=GetWithArray(35);for(var __yy__v1723 in __yy__v1722){if(!__yy__v1722.hasOwnProperty(__yy__v1723))continue;var __yy__v1724=__yy__v1722[__yy__v1723];{if(!yyGetBool(__yy__v1724.visible)){continue;};if((yyGetBool(__yy__v1724.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1724.layer))))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1724.id,"active")))&&(yyGetBool(!yyGetBool(__yy__v1724.gmlactive)))){
continue;};if((yyGetBool(instance_exists(79)))&&(yyGetBool(yyfgreater(__yy__v1724.depth,yyInst(_inst,_other,79).depth)))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1724.id,"gp_mapped_button")))&&(yyGetBool(yyfnotequal(__yy__v1724.gmlgp_mapped_button,(-1))))){continue;};if((yyGetBool(yyInst(_inst,_other,global.gmlcustkb).gmlactive))&&(yyGetBool(!yyGetBool(__yy__v1724.gmlgp_active_editing)))){continue;};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1724.gmlgp_allowed)),
0)){continue;};yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1724.id;return;}}};{var __yy__v1725=GetWithArray(34);for(var __yy__v1726 in __yy__v1725){if(!__yy__v1725.hasOwnProperty(__yy__v1726))continue;var __yy__v1727=__yy__v1725[__yy__v1726];{if(!yyGetBool(__yy__v1727.visible)){continue;};if((yyGetBool(__yy__v1727.layer))&&(yyGetBool(!yyGetBool(layer_get_visible(__yy__v1727.layer))))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1727.id,"active")))&&(yyGetBool(!yyGetBool(__yy__v1727.gmlactive)))){
continue;};if((yyGetBool(instance_exists(79)))&&(yyGetBool(yyfgreater(__yy__v1727.depth,yyInst(_inst,_other,79).depth)))){continue;};if((yyGetBool(variable_instance_exists(__yy__v1727.id,"gp_mapped_button")))&&(yyGetBool(yyfnotequal(__yy__v1727.gmlgp_mapped_button,(-1))))){continue;};if(!yyGetBool(variable_instance_exists(__yy__v1727.id,"onClickAction"))){continue;};if((yyGetBool(yyInst(_inst,_other,global.gmlcustkb).gmlactive))&&(yyGetBool(!yyGetBool(__yy__v1727.gmlgp_active_editing)))){continue;
};if(yyfequal(yyfbitand(__yy_gml_errCheck(yyInst(_inst,_other,argument1).id),__yy_gml_errCheck(__yy__v1727.gmlgp_allowed)),0)){continue;};yyInst(_inst,_other,argument1).gmlui_selected=__yy__v1727.id;return;}}};}};
  }
})();