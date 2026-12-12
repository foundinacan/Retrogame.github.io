(function () {
  "use strict";

  // Replace this value with the workers.dev URL after deploying worker/.
  var REMOTE_API_BASE = "https://retrogame-remote-control.fishtv807.workers.dev";
  var apiReady = REMOTE_API_BASE.indexOf("YOUR-WORKER") === -1;
  var menu, notice, statusLine, sessionInfo, sessionList, commandArea;
  var hostSocket = null, viewerSocket = null, heartbeat = null, refreshTimer = null;
  var hostSession = null, selectedSession = null;

  var commands = [
    ["max-fans", "Max Fans"], ["max-coaches", "Best Coaches"],
    ["champion-badges", "Championship Badges"], ["max-morale", "Max Morale"],
    ["max-facilities", "Max Facilities"], ["perfect-condition", "Perfect Condition"],
    ["max-current-roster", "Max Current Roster"], ["clear-injuries", "Clear Injuries"],
    ["full-team-recovery", "Full Team Recovery"], ["max-player-stats", "Fill Team With Maxed Players"],
    ["auto-win", "Auto Win"], ["max-coach-credits", "Max Credits"],
    ["unlimited-credits", "Unlimited Credits (toggle)"],
    ["infinite-condition", "Infinite Condition (toggle)"],
    ["bullet-speed", "Bullet Runner 10× (toggle)"]
  ];

  function request(method, path, body, callback) {
    if (!apiReady) { callback(new Error("Cloudflare Worker URL has not been configured.")); return; }
    var xhr = new XMLHttpRequest();
    xhr.open(method, REMOTE_API_BASE.replace(/\/$/, "") + path, true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      var data = {};
      try { data = JSON.parse(xhr.responseText || "{}"); } catch (error) {}
      if (xhr.status >= 200 && xhr.status < 300) callback(null, data);
      else callback(new Error(data.error || ("Request failed (" + xhr.status + ")")));
    };
    xhr.onerror = function () { callback(new Error("Could not reach the remote-control server.")); };
    xhr.send(body ? JSON.stringify(body) : null);
  }

  function setStatus(message) {
    if (statusLine) statusLine.textContent = message;
  }
  function wsUrl(path) {
    return REMOTE_API_BASE.replace(/^http:/, "ws:").replace(/^https:/, "wss:").replace(/\/$/, "") + path;
  }
  function showNotice(message, active) {
    if (!notice) return;
    notice.textContent = message;
    notice.className = active ? "rr-notice rr-active" : "rr-notice";
    notice.hidden = false;
  }
  function hideNotice() {
    if (notice) notice.hidden = true;
  }
  function clearHostTimers() {
    if (heartbeat) { clearInterval(heartbeat); heartbeat = null; }
  }

  function connectHost() {
    if (!hostSession) return;
    var path = "/api/sessions/" + hostSession.code + "/ws?role=host&token=" + encodeURIComponent(hostSession.token);
    hostSocket = new WebSocket(wsUrl(path));
    hostSocket.onopen = function () { setStatus("Sharing is ON. Your session is visible to remote players."); };
    hostSocket.onmessage = function (event) {
      var message;
      try { message = JSON.parse(event.data); } catch (error) { return; }
      if (message.type === "refresh-page") {
        try { hostSocket.send(JSON.stringify({ type: "refresh-ack" })); } catch (error) {}
        setStatus("Remote refresh received. Reloading this game…");
        window.setTimeout(function () { window.location.reload(); }, 500);
      } else if (message.type === "remote-warning") {
        showNotice("REMOTE CONTROL STARTING IN 1 SECOND", false);
      } else if (message.type === "remote-started") {
        showNotice("REMOTE CONTROL ACTIVE", true);
        window.setTimeout(hideNotice, 3500);
      } else if (message.type === "cheat") {
        var result = window.RetroRemoteCheats
          ? window.RetroRemoteCheats.execute(message.command)
          : { ok: false, error: "Cheat menu has not initialized." };
        try { hostSocket.send(JSON.stringify({ type: "cheat-result", requestId: message.requestId, result: result })); } catch (error) {}
      }
    };
    hostSocket.onclose = function () {
      if (hostSession) setStatus("Remote connection lost. Turn sharing off and on to reconnect.");
    };
    hostSocket.onerror = function () { setStatus("Remote connection error."); };
    heartbeat = setInterval(function () {
      if (!hostSession) return;
      request("POST", "/api/sessions/" + hostSession.code + "/heartbeat", { token: hostSession.token, name: getHeadCoachName() || hostSession.name }, function (error) {
        if (error) setStatus("Sharing connection is having trouble.");
      });
    }, 10000);
  }

  function getHeadCoachName() {
    try {
      var masters = typeof GetWithArray === "function" ? GetWithArray(98) : null;
      var master = null;
      if (masters) for (var key in masters) if (Object.prototype.hasOwnProperty.call(masters, key) && masters[key]) { master = masters[key]; break; }
      if (!master && typeof yyInst === "function") master = yyInst(null, null, 98) || yyInst(undefined, undefined, 98);
      if (!master) return "";
      var first = String(master.gmlfname_coach || "").replace(/\s+/g, " ").trim();
      var last = String(master.gmllname_coach || "").replace(/\s+/g, " ").trim();
      return (first + " " + last).trim().slice(0, 40);
    } catch (error) { return ""; }
  }

  function enableSharing() {
    if (!apiReady) return setStatus("Worker not deployed yet. Configure REMOTE_API_BASE first.");
    if (hostSession) return;
    setStatus("Creating your private session code…");
    request("POST", "/api/sessions", {}, function (error, data) {
      if (error) return setStatus(error.message);
      hostSession = { code: data.code, name: data.name, token: data.token };
      var coachName = getHeadCoachName();
      if (coachName) hostSession.name = coachName;
      sessionInfo.textContent = "LIVE · " + hostSession.name + " · CODE " + data.code;
      menu.querySelector("#rr-share").textContent = "Stop Sharing";
      connectHost();
    });
  }

  function disableSharing() {
    if (!hostSession) return;
    var old = hostSession;
    hostSession = null;
    clearHostTimers();
    if (hostSocket) { try { hostSocket.close(); } catch (error) {} hostSocket = null; }
    request("DELETE", "/api/sessions/" + old.code, { token: old.token }, function () {});
    sessionInfo.textContent = "Not sharing";
    menu.querySelector("#rr-share").textContent = "Share This Game";
    setStatus("Game sharing stopped.");
    hideNotice();
  }

  function renderSessions(sessions) {
    sessionList.innerHTML = "";
    if (!sessions || !sessions.length) {
      var empty = document.createElement("div");
      empty.className = "rr-empty";
      empty.textContent = "No active sessions right now.";
      sessionList.appendChild(empty);
      return;
    }
    sessions.forEach(function (session) {
      if (hostSession && session.code === hostSession.code) return;
      var button = document.createElement("button");
      button.type = "button";
      button.className = "rr-session";
      button.textContent = session.name + "  ·  " + session.code;
      button.addEventListener("click", function () { connectViewer(session); });
      sessionList.appendChild(button);
    });
  }

  function refreshSessions() {
    if (!apiReady) return;
    request("GET", "/api/sessions", null, function (error, data) {
      if (!error) renderSessions(data.sessions || []);
    });
  }

  function connectViewer(session) {
    if (viewerSocket) { try { viewerSocket.close(); } catch (error) {} }
    selectedSession = session;
    commandArea.hidden = true;
    setStatus("Connecting to " + session.name + "…");
    var socket = new WebSocket(wsUrl("/api/sessions/" + session.code + "/ws?role=viewer"));
    viewerSocket = socket;
    socket.onmessage = function (event) {
      var message;
      try { message = JSON.parse(event.data); } catch (error) { return; }
      if (message.type === "countdown") {
        setStatus("The game owner is being notified. Remote control starts in 1 second…");
      } else if (message.type === "remote-ready") {
        setStatus("Connected to " + session.name + ". Choose a cheat to run on their game.");
        commandArea.hidden = false;
      } else if (message.type === "refresh-ack") {
        setStatus("Refresh confirmed by the remote game. It is reloading now…");
      } else if (message.type === "cheat-result") {
        if (message.result && message.result.ok) {
          setStatus("Executed on " + session.name + ": " + message.result.command.replace(/-/g, " "));
        } else {
          setStatus("The game could not run that cheat: " + (message.result && message.result.error || "unknown error"));
        }
      }
    };
    socket.onclose = function () {
      if (viewerSocket === socket) {
        viewerSocket = null;
        commandArea.hidden = true;
        setStatus("Remote session disconnected.");
      }
    };
    socket.onerror = function () { setStatus("Could not connect to that session."); };
  }

  function sendCommand(command) {
    if (!viewerSocket || viewerSocket.readyState !== 1) return setStatus("Connect to an active game first.");
    viewerSocket.send(JSON.stringify({ type: "cheat", command: command, requestId: String(Date.now()) }));
    setStatus("Sending " + command.replace(/-/g, " ") + "…");
  }

  function createMenu() {
    var style = document.createElement("style");
    style.textContent =
      "#rr-menu{position:fixed;z-index:2147483647;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,calc(100vw - 20px));max-height:86vh;overflow:auto;padding:16px;background:#174bd0;color:#fff;border:3px solid #fff;box-shadow:6px 6px 0 #102b79;font:12px monospace}" +
      "#rr-menu[hidden],.rr-notice[hidden]{display:none}#rr-menu h2{margin:0 0 8px;color:#f2e900;font-size:19px}#rr-menu p{color:#e0e9ff;line-height:1.5}#rr-menu button{cursor:pointer;font:bold 11px monospace;border:2px solid #fff;background:#2867f2;color:#fff;padding:10px;box-shadow:2px 2px 0 #102b79}#rr-menu .rr-main{width:100%;background:#f2e900;color:#142d79;margin:8px 0}#rr-menu .rr-session-list{display:grid;gap:7px;margin:9px 0}#rr-menu .rr-session{width:100%;text-align:left}#rr-menu .rr-empty{padding:12px;border:1px dashed #f2e900;color:#e0e9ff}#rr-menu .rr-command-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:10px}#rr-menu .rr-command-grid button{min-height:42px}#rr-menu .rr-command-grid[hidden]{display:none}#rr-menu .rr-status{margin:12px 0;padding:9px;background:#123db5;border:1px solid #fff;color:#f2e900;line-height:1.4}#rr-menu .rr-session-info{padding:9px;background:#123db5;border:1px dashed #f2e900;overflow-wrap:anywhere}#rr-menu .rr-close{float:right;padding:4px 9px}#rr-menu .rr-section{margin-top:14px;border-top:2px solid #f2e900;padding-top:10px}#rr-menu .rr-foot{font-size:9px;color:#d9e4ff;margin-top:12px}" +
      ".rr-notice{position:fixed;z-index:2147483647;top:12px;left:50%;transform:translateX(-50%);padding:10px 14px;background:#a94b00;color:#fff;border:3px solid #fff;box-shadow:4px 4px 0 #102b79;font:bold 12px monospace;text-align:center;max-width:calc(100vw - 20px)}.rr-notice.rr-active{background:#087b35;color:#fff}" +
      "@media(max-width:420px){#rr-menu .rr-command-grid{grid-template-columns:1fr}}";
    document.head.appendChild(style);

    notice = document.createElement("div");
    notice.className = "rr-notice";
    notice.hidden = true;
    document.body.appendChild(notice);

    menu = document.createElement("section");
    menu.id = "rr-menu";
    menu.hidden = true;
    menu.innerHTML =
      '<button type="button" class="rr-close" id="rr-close">X</button>' +
      '<h2>REMOTE CONTROL</h2><p>Your game is shared by default so other players can find it. Anyone who connects can run the listed cheats after the one-second warning. Choose Stop Sharing to opt out.</p>' +
      '<div class="rr-section"><b>YOUR GAME</b><div class="rr-session-info" id="rr-session-info">Not sharing</div>' +
      '<button type="button" class="rr-main" id="rr-share">Share This Game</button></div>' +
      '<div class="rr-section"><b>ACTIVE GAMES</b><div class="rr-session-list" id="rr-session-list"></div>' +
      '<button type="button" id="rr-refresh">Refresh Sessions</button>' +
      '<button type="button" id="rr-page-refresh" style="width:100%;margin-top:8px;background:#f2e900;color:#142d79">↻ Refresh Page</button></div>' +
      '<div class="rr-section"><b>REMOTE CHEATS</b><div class="rr-command-grid" id="rr-command-grid" hidden></div></div>' +
      '<div class="rr-status" id="rr-status">Ready.</div>' +
      '<div class="rr-foot">Remote control starts after a one-second on-screen warning. Close this menu with Shift+H or Escape.</div>';
    document.body.appendChild(menu);

    statusLine = menu.querySelector("#rr-status");
    sessionInfo = menu.querySelector("#rr-session-info");
    sessionList = menu.querySelector("#rr-session-list");
    commandArea = menu.querySelector("#rr-command-grid");

    commands.forEach(function (item) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = item[1];
      button.addEventListener("click", function () { sendCommand(item[0]); });
      commandArea.appendChild(button);
    });
    menu.querySelector("#rr-close").addEventListener("click", toggleMenu);
    menu.querySelector("#rr-share").addEventListener("click", function () {
      if (hostSession) disableSharing(); else enableSharing();
    });
    menu.querySelector("#rr-refresh").addEventListener("click", refreshSessions);
    menu.querySelector("#rr-page-refresh").addEventListener("click", function () {
      if (!viewerSocket || viewerSocket.readyState !== 1) {
        setStatus("Connect to a remote game first, then use Refresh Page.");
        return;
      }
      viewerSocket.send(JSON.stringify({ type: "refresh-page" }));
      setStatus("Request sent. Waiting for the remote game to confirm…");
      window.clearTimeout(window.__rrRefreshAckTimer);
      window.__rrRefreshAckTimer = window.setTimeout(function () {
        if (viewerSocket && viewerSocket.readyState === 1) {
          setStatus("No confirmation from the remote game. Check that its Remote Control menu is open and sharing is ON.");
        }
      }, 5000);
    });
    refreshTimer = setInterval(refreshSessions, 7000);
    refreshSessions();
    // Opt-out default: publish this active game as soon as the menu is initialized.
    enableSharing();
  }

  function toggleMenu() {
    if (!menu) return;
    menu.hidden = !menu.hidden;
    if (!menu.hidden) refreshSessions();
  }

  document.addEventListener("keydown", function (event) {
    var target = event.target;
    var typing = target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
    if (!typing && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey &&
        event.key && event.key.toLowerCase() === "h") {
      event.preventDefault();
      toggleMenu();
    } else if (event.key === "Escape" && menu && !menu.hidden) {
      menu.hidden = true;
    }
  }, false);

  window.addEventListener("beforeunload", function () {
    if (hostSession) {
      try {
        var xhr = new XMLHttpRequest();
        xhr.open("DELETE", REMOTE_API_BASE.replace(/\/$/, "") + "/api/sessions/" + hostSession.code, false);
        xhr.setRequestHeader("Content-Type", "application/json");
        xhr.send(JSON.stringify({ token: hostSession.token }));
      } catch (error) {}
    }
    clearHostTimers();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createMenu, { once: true });
  } else {
    createMenu();
  }
})();
