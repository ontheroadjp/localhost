# Localhost Docker Dashboard

This is a web dashboard for managing and monitoring Docker containers running on localhost.

## Key Features

- **Dashboard (Real-Time Monitoring)**
  - Live display of the number of running containers, total CPU/memory usage, and network I/O (RX/TX)
  - Real-time graphs (CPU, memory, network) updated every 2 seconds via WebSocket (`/api/ws/stats`)
- **Container Management**
  - Container list, search, and status filters (All / Running / Stopped)
  - One-click access to `http://localhost:<PORT>` via public ports
  - Start / Stop / Restart actions
- **Container Details Modal**
  - Real-time CPU, memory, and network graphs, block I/O, and PIDs for individual containers
  - Command, entrypoint, working directory, restart policy, and environment variables (automatic secret masking)
  - Mount (Bind / Volume, RW/RO) and network (IP / Gateway / MAC) information
  - List of labels
- **Image / Volume Management**
  - Image list (tags, size, containers using them) and deletion of unused images
  - Volume list (driver, mount point, containers using it) and deletion of unused volumes

## Technology Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons
- **Backend**: Python 3.13, FastAPI, Uvicorn, Docker SDK for Python (`docker`), `uv`

## How to Start

### 1. Start on a Local Development Server

Install dependencies only the first time:

```bash
# Backend (using uv)
cd backend && uv sync
# Or using pip
# cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt

# Frontend
cd ../frontend && npm install
```

Use the startup script to launch the backend (`:8000`) and frontend (`:5173`) simultaneously:

```bash
./dev.sh
```

Open `http://localhost:5173` in your browser.

### 2. Running as a Daemon with Docker Compose

```bash
docker compose up -d --build
```

Open `http://localhost:3080` in your browser (if you’ve changed the port, use `DASHBOARD_PORT=3090 docker compose up -d`).

To stop the service:

```bash
docker compose down
```

> **Security Note**: Since this dashboard manages containers via `/var/run/docker.sock`, it is bound to `127.0.0.1:3080` (localhost only) by default. Do not expose it to the external network.

