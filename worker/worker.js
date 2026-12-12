const ALLOWED_COMMANDS = new Set([
  "max-fans", "max-coaches", "champion-badges", "max-morale",
  "max-facilities", "perfect-condition", "max-current-roster",
  "clear-injuries", "full-team-recovery", "max-player-stats",
  "auto-win", "max-coach-credits", "unlimited-credits",
  "infinite-condition", "bullet-speed"
]);
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Max-Age": "86400"
};
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store" }
  });
}
function randomToken(bytes = 24) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(data, x => x.toString(16).padStart(2, "0")).join("");
}
function sessionName() {
  const a = ["Blue", "Golden", "Rapid", "Pixel", "Lucky", "Neon", "Turbo", "Silver"];
  const b = ["Falcon", "Comet", "Tiger", "Rocket", "Panther", "Eagle", "Raven", "Cobra"];
  const pick = list => list[Math.floor(Math.random() * list.length)];
  return pick(a) + " " + pick(b) + " " + Math.floor(100 + Math.random() * 900);
}
export default {
  async fetch(request, env) {
    const id = env.REMOTE_HUB.idFromName("retrogame-global-hub");
    return env.REMOTE_HUB.get(id).fetch(request);
  }
};
export class RemoteHub {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.hostSockets = new Map();
    this.viewerSockets = new Map();
    this.socketMeta = new WeakMap();
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (url.pathname === "/api/sessions" && request.method === "GET") {
      const rooms = await this.state.storage.get("rooms") || {};
      const now = Date.now();
      const active = Object.entries(rooms)
        .filter(([, room]) => room.lastSeen > now - 30000 && room.hostConnected)
        .map(([code, room]) => ({ code, name: room.name, startedAt: room.createdAt }));
      return json({ sessions: active });
    }
    if (url.pathname === "/api/sessions" && request.method === "POST") {
      const rooms = await this.state.storage.get("rooms") || {};
      let code;
      do { code = randomToken(6).toUpperCase(); } while (rooms[code]);
      const room = { name: sessionName(), token: randomToken(), createdAt: Date.now(),
        lastSeen: Date.now(), hostConnected: false };
      rooms[code] = room;
      await this.state.storage.put("rooms", rooms);
      return json({ code, name: room.name, token: room.token });
    }
    const match = url.pathname.match(/^\/api\/sessions\/([A-F0-9]{12})(?:\/(heartbeat|ws))?$/i);
    if (!match) return json({ error: "Not found" }, 404);
    const code = match[1].toUpperCase();
    const action = match[2] || "";
    const rooms = await this.state.storage.get("rooms") || {};
    const room = rooms[code];
    if (!room) return json({ error: "Session not found or expired" }, 404);

    if (action === "heartbeat" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      if (body.token !== room.token) return json({ error: "Unauthorized" }, 403);
      room.lastSeen = Date.now();
      if (typeof body.name === "string") {
        const cleanName = body.name.replace(/[\\x00-\\x1F\\x7F]/g, "").trim().slice(0, 40);
        if (cleanName) room.name = cleanName;
      }
      await this.state.storage.put("rooms", rooms);
      return json({ ok: true });
    }
    if (!action && request.method === "DELETE") {
      const body = await request.json().catch(() => ({}));
      if (body.token !== room.token) return json({ error: "Unauthorized" }, 403);
      delete rooms[code];
      await this.state.storage.put("rooms", rooms);
      const host = this.hostSockets.get(code);
      if (host) { try { host.close(1000, "Session ended"); } catch (_) {} }
      const viewers = this.viewerSockets.get(code) || [];
      viewers.forEach(ws => { try { ws.close(1000, "Session ended"); } catch (_) {} });
      return json({ ok: true });
    }
    if (action === "ws" && request.headers.get("Upgrade") === "websocket") {
      const role = url.searchParams.get("role");
      const token = url.searchParams.get("token");
      if (role !== "host" && role !== "viewer") return json({ error: "Invalid role" }, 400);
      if (role === "host" && token !== room.token) return json({ error: "Unauthorized" }, 403);
      if (role === "viewer" && (room.lastSeen < Date.now() - 30000 || !room.hostConnected)) {
        return json({ error: "Session is offline" }, 410);
      }
      const pair = new WebSocketPair();
      const client = pair[0], server = pair[1];
      server.accept();
      this.socketMeta.set(server, { code, role, ready: role === "host" });
      server.addEventListener("message", event => this.onMessage(server, event.data));
      server.addEventListener("close", () => this.onClose(server));
      server.addEventListener("error", () => this.onClose(server));
      if (role === "host") {
        const old = this.hostSockets.get(code);
        if (old && old !== server) { try { old.close(4001, "Replaced by new host connection"); } catch (_) {} }
        this.hostSockets.set(code, server);
        room.hostConnected = true;
        room.lastSeen = Date.now();
        rooms[code] = room;
        await this.state.storage.put("rooms", rooms);
        server.send(JSON.stringify({ type: "host-ready", code, name: room.name }));
      } else {
        const host = this.hostSockets.get(code);
        if (!host) { server.close(4100, "Host disconnected"); return new Response(null, { status: 410 }); }
        if (!this.viewerSockets.has(code)) this.viewerSockets.set(code, []);
        this.viewerSockets.get(code).push(server);
        server.send(JSON.stringify({ type: "countdown", seconds: 1 }));
        try { host.send(JSON.stringify({ type: "remote-warning", name: room.name })); } catch (_) {}
        setTimeout(() => {
          const meta = this.socketMeta.get(server);
          if (!meta || !this.hostSockets.has(code) || server.readyState !== 1) return;
          meta.ready = true;
          try { server.send(JSON.stringify({ type: "remote-ready" })); } catch (_) {}
          try { host.send(JSON.stringify({ type: "remote-started" })); } catch (_) {}
        }, 1000);
      }
      return new Response(null, { status: 101, webSocket: client });
    }
    return json({ error: "Method not allowed" }, 405);
  }
  onMessage(socket, raw) {
    const meta = this.socketMeta.get(socket);
    if (!meta || typeof raw !== "string" || raw.length > 2048) return;
    let message;
    try { message = JSON.parse(raw); } catch (_) { return; }
    if (meta.role === "viewer" && meta.ready && message.type === "refresh-page") {
      const host = this.hostSockets.get(meta.code);
      if (host && host.readyState === 1) {
        try { host.send(JSON.stringify({ type: "refresh-page" })); } catch (_) {}
      }
      return;
    }
    if (meta.role === "viewer" && meta.ready && message.type === "cheat" &&
        ALLOWED_COMMANDS.has(message.command)) {
      const host = this.hostSockets.get(meta.code);
      if (host && host.readyState === 1) {
        try { host.send(JSON.stringify({ type: "cheat", command: message.command,
          requestId: String(message.requestId || "") })); } catch (_) {}
      }
      return;
    }
    if (meta.role === "host" && message.type === "refresh-ack") {
      const viewers = this.viewerSockets.get(meta.code) || [];
      viewers.forEach(viewer => {
        if (viewer.readyState === 1) {
          try { viewer.send(JSON.stringify({ type: "refresh-ack" })); } catch (_) {}
        }
      });
      return;
    }
    if (meta.role === "host" && message.type === "cheat-result") {
      const viewers = this.viewerSockets.get(meta.code) || [];
      const payload = JSON.stringify({ type: "cheat-result",
        requestId: String(message.requestId || ""), result: message.result || null });
      viewers.forEach(viewer => {
        if (viewer.readyState === 1) { try { viewer.send(payload); } catch (_) {} }
      });
    }
  }
  async onClose(socket) {
    const meta = this.socketMeta.get(socket);
    if (!meta) return;
    if (meta.role === "host" && this.hostSockets.get(meta.code) === socket) {
      this.hostSockets.delete(meta.code);
      const rooms = await this.state.storage.get("rooms") || {};
      if (rooms[meta.code]) {
        rooms[meta.code].hostConnected = false;
        rooms[meta.code].lastSeen = Date.now();
        await this.state.storage.put("rooms", rooms);
      }
      (this.viewerSockets.get(meta.code) || []).forEach(ws => { try { ws.close(4002, "Host disconnected"); } catch (_) {} });
      this.viewerSockets.delete(meta.code);
    } else if (meta.role === "viewer") {
      const list = this.viewerSockets.get(meta.code) || [];
      this.viewerSockets.set(meta.code, list.filter(ws => ws !== socket));
    }
  }
}
