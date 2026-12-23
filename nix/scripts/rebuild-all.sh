#!/bin/bash
# Usage: rebuild-all.sh
# Rebuilds nix-optiplex2 on itself, then every other host in cluster.nix with
# nix-optiplex2 as build host, the bootstrap server last. Stops at the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."

builder=nix-optiplex2
server=$(nix eval --raw -f cluster.nix serverHost)
server=${server%%.*}
hosts=$(nix eval --raw -f cluster.nix hosts --apply 'h: toString (builtins.attrNames h)')

order="$builder"
for host in $hosts; do
  [[ $host == "$builder" || $host == "$server" ]] || order="$order $host"
done
order="$order $server"

for host in $order; do
  echo "==> $host (built on $builder)"
  ./scripts/rebuild.sh "$host" "$builder"
done
