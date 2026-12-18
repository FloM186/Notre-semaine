#!/usr/bin/env bash
# Lance, émulateurs déjà démarrés (firebase emulators:exec), le serveur de développement
# puis les scénarios de bout en bout donnés en argument. Chaque scénario a droit à un second essai.
set -u
VITE_USE_EMULATORS=true VITE_DROPBOX_APP_KEY=test-key npx vite --port 5173 --strictPort --host 127.0.0.1 > /tmp/vite.log 2>&1 &
for i in $(seq 1 60); do curl -sf http://127.0.0.1:5173/ > /dev/null && break; sleep 1; done
export NODE_PATH="$(npm root -g):$(pwd)/node_modules"
failed=0
for name in "$@"; do
  if [ "$name" = "rules" ]; then
    npm run --silent test:rules || failed=1
    continue
  fi
  echo "::group::$name"
  if ! node "scripts/$name.cjs" http://127.0.0.1:5173/; then
    echo "Second essai pour $name"
    node "scripts/$name.cjs" http://127.0.0.1:5173/ || failed=1
  fi
  echo "::endgroup::"
done
exit $failed
