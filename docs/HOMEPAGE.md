# Homepage

[gethomepage](https://gethomepage.dev) at `https://lab.<domain>`, LAN and tailnet only (no `public`
entrypoint, no login). Configuration lives in `cluster/apps/homepage/`; Renovate tracks the image.

## Tiles

Applications come from Ingress discovery: each app's Ingress (for Helm apps, the chart's ingress
annotations) carries its entry.

```yaml
gethomepage.dev/enabled: "true"
gethomepage.dev/name: Jellyfin
gethomepage.dev/group: Services
gethomepage.dev/icon: jellyfin.svg
gethomepage.dev/description: Watch and listen
gethomepage.dev/weight: "10"          # order in the Services grid
gethomepage.dev/pod-selector: "..."   # only if pods lack app.kubernetes.io/name=<ingress name>
```

Native Kubernetes stats show pod phase, CPU and memory (RBAC in `rbac.yaml`: list Ingresses, pods and pod
metrics; no Secrets, logs or exec). Native widgets (Sonarr, Radarr, Bazarr, Prowlarr, qBittorrent, Jellyfin,
Seerr) use only count endpoints; Jellyfin's now-playing, users and controls are off so no media names reach
the page. Never put credentials in Ingress annotations; use `{{HOMEPAGE_VAR_<KEY>}}`.

`services.yaml` holds what discovery cannot: the Anki panel, the Lab row and the Public access tile.

## Credentials

`secret.yaml` (SOPS) is injected with the `HOMEPAGE_VAR_` prefix. Homepage strips keys from the browser
config; widget calls run server-side.

| Key | Source |
|---|---|
| `SONARR_API_KEY`, `RADARR_API_KEY`, `PROWLARR_API_KEY`, `BAZARR_API_KEY`, `QBITTORRENT_USERNAME`, `QBITTORRENT_PASSWORD` | copies of the arr Secret |
| `JELLYFIN_API_KEY` | Jellyfin **Advanced > API Keys** (currently shared with Seerr; keep it while Seerr uses it) |
| `SEERR_API_KEY` | Seerr **Settings > General** (shared with Seerr's other clients) |
| `UPTIMEROBOT_API_KEY` | monitor-specific key of the public Jellyfin monitor |

To rotate: `sops cluster/apps/homepage/secret.yaml`, merge, then restart the Homepage Deployment (env is read
at start). Revoke the old key once the tile works.

## Lab row

Two `prometheusmetric` cards read the in-cluster Prometheus Service (no ingress, no credentials), refreshed
every minute:

- **Lab health**: firing `warning`/`critical` alerts (a not-ready node fires `KubeNodeNotReady` after 15 min),
  memory used across all nodes, tank pool used (computed from the datasets' shared free space; node_exporter has
  no zpool capacity), last successful `postgres-backup`. Links to Grafana's alert list. It has no pod stats:
  with `showStats` they would show Prometheus's own pod, not the cluster.
- **Assistant**: last successful Telegram call, overdue schedules, failed runs/routine steps/outbox messages
  in 24 h, plus the assistant pod's stats. Links to the assistant overview (`https://assistant.<domain>`).

Homepage's proxy forwards each metric's PromQL from the browser without checking it against the config, so
anyone who can open the dashboard can run read-only queries against Prometheus. Keep personal data out of
metric labels.

## Public access

The UptimeRobot widget shows status, uptime and the last outage of an external HTTPS monitor on
`https://jellyfin.<domain>`, which exercises public DNS, the netcup-chiller relay, Tailscale and Traefik (a
check from inside the cluster would bypass the relay through the CoreDNS rewrite). The widget fetches once
per page load.

## Anki panel

A full-width iframe on `/anki/` shows a year of reviews as a heat map plus today's study time. The page and its
tests live in [Anker](https://github.com/nsc99/anker) (`internal/exporter/web/`); Anker serves it at its root. A
private Ingress on Homepage's host (`cluster/apps/anker/ingress.yaml`) strips `/anki` and forwards `/anki/` to
Anker, so the panel and its `activity` requests stay same-origin. Anker's read-only `/stats`, `/healthz` and
`/readyz` are reachable there too.

## Offline page and stats cache

`custom.js` registers `sw.js`. The worker:

- serves `offline.html` with the cached photo when `/` fails or takes over 1.5 s;
- caches successful JSON from widget and Kubernetes-stats GETs for 60 s (stale-while-revalidate); pod status,
  config, auth and POSTs stay live, errors are never cached. This keeps API responses in the browser profile.

When `offline.html` or `background.asset` changes, set `CACHE` in `sw.js` to `homepage-offline-` plus the
first 12 hex characters of:

```sh
cat cluster/apps/homepage/offline.html cluster/apps/homepage/background.asset | shasum -a 256
```

`background.asset` is a JPEG; Flux drops `*.jpeg` from source artifacts, so the ConfigMap maps it to
`background.jpeg`. The ConfigMap disables Flux substitution (JavaScript template strings); domain variables
live in the Deployment and Ingress. The `postStart` hook regenerates the page from the mounted config, because
the image ships a prerendered demo page.

## Local testing

See [LOCAL.md](LOCAL.md); the dashboard is at `https://lab.lab.test`.

- UptimeRobot: `local/fixtures/uptimerobot.*` returns one synthetic monitor; set `status: 9` in its
  `monitor.json` to see the down state. Anker uses the synthetic `anki-sync` fixture.
- Jellyfin/Seerr keys differ locally. Seed them from mode-600 files, never shell arguments:

  ```sh
  local/cluster.sh kubectl -n homepage create secret generic homepage-local-widget-credentials \
    --from-file=JELLYFIN_API_KEY=/path/to/key --from-file=SEERR_API_KEY=/path/to/key
  local/cluster.sh kubectl -n homepage rollout restart deployment/homepage
  ```

- Browser preview at `http://localhost:3000`, serving `custom.css` from the worktree and `/anki/` from Anker:
  `tmux new-session -d -s lab-homepage-preview -c "$PWD" 'bash local/homepage-preview.sh'`.

Check `/api/services` and widget responses for keys and media names before merging.
