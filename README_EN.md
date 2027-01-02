# OpenCodeUI

[中文](./README.md) | English

A third-party Web frontend for [OpenCode](https://github.com/anomalyco/opencode).

**This project is entirely built with AI-assisted programming (Vibe Coding)** — from the first line of code to the final release, all features were developed through conversations with AI.

> **Disclaimer**: This project is for learning and communication purposes only. We are not responsible for any issues arising from the use of this project. The project is in its early stages and may contain bugs and instabilities.

## Preview

<img width="2298" height="1495" alt="image" src="https://github.com/user-attachments/assets/dc68837b-0560-4701-b6ab-ecb13fdc1f4f" />
<img width="2296" height="1500" alt="image" src="https://github.com/user-attachments/assets/7a8d9754-69c4-49c5-99ee-6452d94f5420" />

## Features

- **Full Chat Interface** — Message streaming, Markdown rendering, code highlighting (Shiki)
- **Built-in Terminal** — Web terminal based on xterm.js with WebGL rendering
- **File Browsing & Diff** — Browse workspace files, multi-file diff comparison
- **Theme System** — 7 built-in themes (Eucalyptus / Claude / Breeze / Sakura / Ocean / Dracula / Obsidian), light/dark mode toggle and custom CSS
- **PWA Support** — Installable as a desktop/mobile app
- **Mobile Friendly** — Safe area handling, touch optimization, responsive layout
- **Browser Notifications** — Push notifications when AI replies are complete
- **@ Mentions & / Slash Commands** — Quickly reference files and execute commands in conversations
- **Custom Shortcuts** — Configurable key bindings
- **Docker Deployment** — Containerized frontend and backend separation, ready to use out of the box
- **Desktop App** — Native client based on Tauri (macOS / Linux / Windows)
- **Dynamic Port Routing** — Auto-discovery of dev services inside containers, generates preview links

## Tech Stack

| Category          | Technology                     |
| ----------------- | ------------------------------ |
| Framework         | React 19 + TypeScript          |
| Build             | Vite 8                         |
| Styling           | Tailwind CSS v4                |
| Code Highlighting | Shiki                          |
| Terminal          | xterm.js (WebGL)               |
| Markdown          | marked + KaTeX + Mermaid       |
| Desktop           | Tauri 2                        |
| Deployment        | Docker (Caddy + Python Router) |

## Quick Start

No deployment needed — after starting the OpenCode backend locally, access the hosted frontend directly:

```bash
opencode serve --cors "https://lehhair.github.io"
```

Then open https://lehhair.github.io/OpenCodeUI/

## Docker Deployment (Frontend Only)

For scenarios where `opencode serve` is already running, you only need a frontend UI container to connect to the existing backend.

> The frontend is built against the OpenCode v2 SDK, so the backend must be **opencode v2** (`opencode --version` reports 2.x). The v1 binary behind GitHub's `releases/latest` will not connect.

```bash
git clone https://github.com/lehhair/OpenCodeUI.git
cd OpenCodeUI

# Start (connects to host's opencode serve :4096 by default)
docker compose -f docker-compose.standalone.yml up -d
```

Visit `http://localhost:3000`.

**Connect to a remote backend:**

```bash
BACKEND_URL=your-server.com:4096 PORT=8080 docker compose -f docker-compose.standalone.yml up -d
```

| Environment Variable       | Default                     | Description                                                   |
| -------------------------- | --------------------------- | ------------------------------------------------------------- |
| `BACKEND_URL`              | `host.docker.internal:4096` | opencode serve address (without protocol prefix)              |
| `PORT`                     | `3000`                      | Frontend listening port                                       |

**When the backend enables password auth (`OPENCODE_SERVER_PASSWORD`):**

The auth model matches upstream: the frontend container does not hold backend credentials. Enter the username/password matching the backend in OpenCodeUI Settings → Servers → Local (default username `opencode`); every request sent by the UI automatically carries `Authorization: Basic` and is validated by the backend. Requests with missing or wrong credentials are rejected with 401. Terminal WebSockets pass the backend origin check via the Caddy Origin rewrite (`header_up Origin`), so access via a LAN IP works too.

**The mobile-only entry `/mobile/*` (for opencode-mobile):**

The app sends its own `Authorization: Basic` header from the connection settings (username/password matching the backend `OPENCODE_SERVER_USERNAME`/`OPENCODE_SERVER_PASSWORD`), and the backend validates it uniformly. Requests without credentials are rejected with 401 by the backend. When the frontend is accessed via a LAN IP, the Origin rewrite (`header_up Origin`) for terminal WebSockets is still applied on this entry.

If you use a custom Caddyfile, the same pass-through pattern is required in the `handle_path /api/*` block (credentials are supplied by the client and validated by the backend; `header_up Origin` passes the backend's origin check for terminal WebSockets):

```caddyfile
handle_path /api/* {
	reverse_proxy your-opencode-serve:4096 {
		header_up Host {upstream_hostport}
		header_up Authorization {http.request.header.Authorization}
		header_up Origin "http://localhost:3000"
		flush_interval -1
	}
}
```

Mount the custom config via `docker-compose.standalone.yml`:

```yaml
volumes:
  - ./Caddyfile.standalone:/etc/caddy/Caddyfile.standalone:ro
```

## Docker Deployment

### Architecture & Ports

The deployment consists of three services, unified through the Gateway:

| Service  | Port                  | Description                                         |
| -------- | --------------------- | --------------------------------------------------- |
| Gateway  | 6658 (`GATEWAY_PORT`) | Unified entry point, reverse proxy for all requests |
| Gateway  | 6659 (`PREVIEW_PORT`) | Dev service preview                                 |
| Frontend | 3000 (internal)       | Static frontend                                     |
| Backend  | 4096 (internal)       | OpenCode API                                        |
| Router   | 7070 (internal)       | Dynamic port routing (built into Gateway)           |

### Gateway Routing Rules

Requests on port `6658` are forwarded according to these rules:

| Path         | Target         | Description                    |
| ------------ | -------------- | ------------------------------ |
| `/api/*`     | Backend :4096  | OpenCode API, supports SSE     |
| `/routes`    | Router :7070   | Dynamic route management panel |
| `/preview/*` | Router :7070   | Preview port switching API     |
| Other        | Frontend :3000 | Frontend static assets         |

Port `6659` is used to access dev services inside the container. The Router automatically scans ports `3000-9999` and generates preview links via the `/p/{token}/` path.

### Deployment Steps

```bash
git clone https://github.com/lehhair/OpenCodeUI.git
cd OpenCodeUI

# Copy and edit environment variables, fill in at least one LLM API Key
cp .env.example .env

# Start
docker compose up -d
```

Visit `http://localhost:6658`.

### Environment Persistence (Simplified)

The backend now retains only one core persistent volume: `opencode-home` (mounted at `/root`).

The backend entry script automatically verifies and supplements `opencode` / `mise` on startup to prevent toolchain loss after container rebuilds.

- OpenCode configuration and session cache
- npm / cargo / pip and other user-space caches
- Node / Python multi-version runtimes installed via `mise`

All of the above will be preserved after container rebuilds — no need to split into multiple small volumes.

When upgrading from older versions, the original `opencode-data/opencode-config/opencode-cache/opencode-npm/opencode-cargo/opencode-local/opencode-opt` volumes become orphaned and can be manually cleaned up after confirming data has been migrated.

First time entering the backend container, you can install and persist runtime versions directly:

```bash
docker compose exec backend mise use -g node@22 python@3.12
docker compose exec backend node -v
docker compose exec backend python -V
```

The `gateway` still retains a separate volume `opencode-router-data` for storing dynamic routing state.

### Page Access Authentication

In the main deployment (gateway architecture), `OPENCODE_SERVER_PASSWORD` doubles as the page access credential: when it is set, the UI prompts for Basic auth in the browser before entering, and the API/terminal reuse the same credentials automatically (no extra password entry in the UI). Therefore:

- **Use it behind HTTPS only** — over plain HTTP the credentials can be sniffed;
- **Do not configure a different server password in the OpenCodeUI settings**, otherwise requests from the UI will override the browser's automatic credentials and fail with 401;
- To change the credential, update the same `.env` entry and run `docker compose up -d`; clearing it disables both page auth and backend auth;
- Only applies to `docker-compose.yml` (gateway architecture): standalone deployments have no page Basic auth; credentials are entered per server in OpenCodeUI Settings → Servers (use the same username/password as the backend for Local); the simple/nginx image has no page-auth logic either;
- The preview port `6659` has no page auth (its URLs carry a random token); keep it bound to `127.0.0.1` for public deployments. `/routes` and `/preview/*` are guarded by the gateway's built-in router using the same credentials.

### Environment Variables

Edit the `.env` file with the key configuration:

```env
# LLM API Key (fill in at least one)
ANTHROPIC_API_KEY=
OPENAI_API_KEY=

# Ports
GATEWAY_PORT=6658
PREVIEW_PORT=6659

# Working directory (mounted to /workspace in the container)
WORKSPACE=./workspace

# Must be set for public deployment (opencode v2: the username is always
# `opencode`; the password can be OPENCODE_PASSWORD, the legacy
# OPENCODE_SERVER_PASSWORD is still accepted)
OPENCODE_SERVER_USERNAME=opencode
OPENCODE_SERVER_PASSWORD=your-strong-password

# Router service
ROUTER_SCAN_INTERVAL=5
ROUTER_PORT_RANGE=3000-9999
ROUTER_EXCLUDE_PORTS=4096
```

### Reverse Proxy

Docker listens on `127.0.0.1` by default; public deployment requires a reverse proxy in front.

**Nginx:**

```nginx
server {
    listen 443 ssl;
    server_name opencode.example.com;

    ssl_certificate     /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://127.0.0.1:6658;
        proxy_http_version 1.1;

        # SSE (required)
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;

        # WebSocket
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400s;
    }
}

# Preview (optional, recommended to use a separate domain)
server {
    listen 443 ssl;
    server_name preview.example.com;

    ssl_certificate     /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://127.0.0.1:6659;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 86400s;
    }
}
```

**Caddy:**

```caddyfile
opencode.example.com {
    reverse_proxy 127.0.0.1:6658 {
        flush_interval -1
    }
}

preview.example.com {
    reverse_proxy 127.0.0.1:6659
}
```

> **Important**: SSE requires buffering to be disabled. Nginx needs `proxy_buffering off`, Caddy needs `flush_interval -1`.

## Reasonix Web UI Reverse Proxy (Optional)

The frontend image ships an isolated site block from `docker/Caddyfile.reasonix` (default `:3001`) that fully proxies the Web UI bundled with [DeepSeek-Reasonix](https://github.com/esengine/DeepSeek-Reasonix) `reasonix serve`.

Reasonix's pages and API live on root-absolute paths, so it must be proxied on its **own port as a whole site** — it cannot be mounted under a `/reasonix/*` path suffix. Authentication is handled by reasonix serve itself (the proxy adds no lock and rewrites no Host/Origin; the token-for-cookie flow via URL fragment relies on pass-through).

```yaml
# docker-compose.standalone.yml (frontend service)
ports:
  - '${PORT:-3000}:3000'
  - '${REASONIX_PORT:-3001}:3001'
environment:
  # When reasonix runs on the host, set REASONIX_URL=host.docker.internal:8787 in .env
  # (compose default 127.0.0.1:8787 = disabled)
  - REASONIX_URL=${REASONIX_URL:-127.0.0.1:8787}
```

```bash
# Start reasonix on the host (token mode must be explicit; serve defaults to none)
reasonix serve --addr 0.0.0.0:8787 --auth token --token <long-random-string> --behind-proxy

# Open in a browser (the token is exchanged for an HttpOnly cookie via the #token=... URL fragment)
http://<IP>:3001/#token=<token>
```

| Auth mode | Command | Access |
| --- | --- | --- |
| token | `--auth token` (random per launch unless fixed with `--token`) | `http://<IP>:3001/#token=<token>` |
| password | `--auth password --password <secret>` | login page |
| none (serve default) | reads are open, writes still need the launch token; avoid on untrusted networks | direct access |

See the `REASONIX_*` section in `.env.example`: the default `127.0.0.1:8787` means disabled (hitting `:3001` yields 502); when running on the host use `reasonix serve --addr 0.0.0.0:8787`.

For containerized deployment (this repo's `docker/Dockerfile.reasonix`, with the `opencodeui-reasonix` image published by CI) you must define the reasonix service in compose **first**, then set `REASONIX_URL=http://reasonix:8787` — reversing the order makes the frontend fail to start because the upstream hostname cannot be resolved. Set the token via `REASONIX_TOKEN=<long-random-string>` in `.env` (injected into the `command` below by compose interpolation):

```yaml
  reasonix:
    image: ghcr.io/<owner>/opencodeui-reasonix:latest
    restart: unless-stopped
    volumes:
      - ./workspace:/workspace        # project root (shares the real directory with backend)
      - ./reasonix-home:/reasonix-home
    environment:
      - DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY:-}
    # command: replaces CMD only (i.e. the reasonix args); the image ENTRYPOINT
    # (entrypoint-reasonix.sh) provisions credentials first, then execs these
    command: ["serve", "--addr", "0.0.0.0:8787", "--auth", "token", "--token", "${REASONIX_TOKEN}", "--behind-proxy"]
    healthcheck:
      test: ["CMD", "curl", "-fsS", "http://127.0.0.1:8787/"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
    networks:
      - opencode-net
```

When bound to a non-loopback address, Reasonix's web-based provider setup page is unavailable, so credentials must be pre-provisioned: the image ENTRYPOINT (`entrypoint-reasonix.sh`) copies the in-image `/defaults/config.toml` into `REASONIX_HOME` at startup and writes `DEEPSEEK_API_KEY` to `/reasonix-home/.env` (see `docker/reasonix-config.toml`).

## Local Development

Requires a running [OpenCode](https://github.com/anomalyco/opencode) backend.

```bash
opencode serve

# In another terminal
git clone https://github.com/lehhair/OpenCodeUI.git
cd OpenCodeUI
npm install
npm run dev
```

Vite starts at `http://localhost:5173`, `/api` is automatically proxied to `http://127.0.0.1:4096`.

### Pre-PR Validation

Before opening a PR, run the same validation steps locally that CI uses:

```bash
npm run validate
```

This command runs TypeScript validation, ESLint, unit tests, and a production build in sequence.

If you prefer the hyphenated name, this alias is also available:

```bash
npm run type-check
```

GitHub Actions runs the same checks in the `Build Validation` workflow for every PR and every push to `main`.

### Live Integration Tests

Regular unit tests skip real-server cases. The live smoke tests expect OpenCode 2.x servers on ports `4096` and `4199` with password `test123` by default (see the comments atop each live test):

```bash
# Terminals 1 and 2
OPENCODE_PASSWORD=test123 opencode serve --port 4096 --hostname 127.0.0.1
OPENCODE_PASSWORD=test123 opencode serve --port 4199 --hostname 127.0.0.1

# Terminal 3
npm run test:live
npm run test:live:reconnect
```

The PowerShell equivalent is `$env:OPENCODE_PASSWORD='test123'; opencode serve --port 4096 --hostname 127.0.0.1`. `test:live` sends a real `pong` prompt through an OpenCode free model, so it needs network access and valid provider credentials. The reconnect test requires killing and restarting the 4096 server while it runs.

### Release Preparation

For a real release, prefer the command below. It runs the full validation suite first, then updates versions and the changelog:

```bash
npm run release:prepare -- 0.2.0
```

After it finishes, follow the printed `git commit`, `git tag`, and `git push` steps.

## Desktop App

Download the installer from [Releases](https://github.com/lehhair/OpenCodeUI/releases), or build locally:

```bash
npm install
npm run tauri build
```

> **macOS users**: If the app shows "cannot be opened because the developer cannot be verified" and gets moved to Trash, run this command in Terminal to remove the quarantine attribute:
>
> ```bash
> xattr -d com.apple.quarantine /Applications/OpenCode.app
> ```

## Project Structure

```
src/
├── api/                 # API request wrappers
├── components/          # Common components (Terminal, DiffView, etc.)
├── features/            # Business modules
│   ├── chat/            #   Chat interface
│   ├── message/         #   Message rendering
│   ├── sessions/        #   Session management
│   ├── settings/        #   Settings panel
│   ├── mention/         #   @ mentions
│   └── slash-command/   #   Slash commands
├── hooks/               # Custom Hooks
├── store/               # State management
├── themes/              # Theme presets
└── utils/               # Utility functions

src-tauri/               # Tauri desktop app (Rust)
docker/                  # Docker config (Gateway / Frontend / Backend)
```

## Design Notes

Some UI styles are inspired by the [Claude](https://claude.ai) interface design.

## Related Project

- [PiUI](https://github.com/lehhair/PiUI) — A frontend for the Pi coding agent that shares OpenCodeUI's UI design and interaction patterns

## License

[GPL-3.0](./LICENSE)

## Star History

<a href="https://www.star-history.com/#lehhair/OpenCodeUI&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=lehhair/OpenCodeUI&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=lehhair/OpenCodeUI&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=lehhair/OpenCodeUI&type=Date" />
 </picture>
</a>

---

_This project is driven by Vibe Coding. If you're also interested in AI-assisted programming, feel free to connect._
