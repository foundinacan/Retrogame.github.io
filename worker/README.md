# RetroGame Remote Control Worker

This Worker provides temporary public session discovery and WebSocket relay for the RetroGame remote menu.

## Deploy

1. In Cloudflare, open **Workers & Pages** and create a Worker named `retrogame-remote-control`.
2. From this repository's root, install Wrangler and authenticate:
   `npm install -g wrangler`
   `wrangler login`
3. Run `wrangler deploy --config wrangler.toml` from the folder containing `worker.js` and `wrangler.toml`.
4. Copy the Worker URL (for example, `https://retrogame-remote-control.<your-subdomain>.workers.dev`).
5. Put that URL into `REMOTE_API_BASE` at the top of `patch/js/remote-menu.js`, then commit the change to GitHub.

## How it works

- A player must explicitly enable **Share this game** in the remote menu before their session is listed.
- Session names and 8-character codes are randomly generated and expire when the host disconnects.
- Selecting a session starts a one-second warning on the host screen. Remote commands begin automatically after the warning; there is no cancel button during that countdown.
- Only an allowlist of existing cheat actions is relayed. No game state, account data, or personal information is sent.
- Disabling sharing or closing the game ends the session.

The Worker uses a single Durable Object as a small live-session directory and WebSocket relay. It does not require a database or KV namespace.
