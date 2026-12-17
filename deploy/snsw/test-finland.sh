#!/bin/bash
# Checks the Finland block in a built image: deploy/snsw/test-finland.sh <image>
# Runs it like the server does and plays the proxy's part by sending X-Forwarded-For.
set -euo pipefail
image="$1"; name="kg-finland-$$"; tmp="$(mktemp -d)"
trap 'docker rm -f "$name" >/dev/null 2>&1; rm -rf "$tmp"' EXIT
secret=testsecret0123456789abcdef
echo "\"$secret\" 1;" > "$tmp/team-link.conf"; chmod 755 "$tmp"; chmod 644 "$tmp/team-link.conf"
docker run -d --name "$name" --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true --memory 64m \
  -v "$tmp/team-link.conf:/etc/nginx/private/team-link.conf:ro" -p 127.0.0.1::8080 "$image" >/dev/null
base="http://$(docker port "$name" 8080/tcp | head -1)"
for _ in $(seq 1 40); do curl -fs -o /dev/null "$base/" && break; sleep 0.25; done

FI=193.166.3.2      # Funet, Finland
ELSE="1.1.1.1 8.8.8.8 139.130.4.5"
fail=0
want() { if [ "$2" = "$3" ]; then echo "ok    $1 -> $2"; else echo "FAIL  $1 -> $2 (want $3)"; fail=1; fi; }
code() { curl -s -o /dev/null -w '%{http_code}' -H "X-Forwarded-For: $1" "${@:3}" "$base$2"; }

for path in / /en /fi /thank-you /oci.html /app.js /assets/img/koivikko-autumn.webp /team/ /team/wrong /nope; do want "Finland $path" "$(code $FI $path)" 451; done
for ip in $ELSE; do want "$ip /en" "$(code "$ip" /en)" 200; done
want "health check (no proxy)" "$(curl -s -o /dev/null -w '%{http_code}' "$base/")" 200
page="$(curl -s -H "X-Forwarded-For: $FI" "$base/en")"
want "message shown" "$(grep -c 'Donations are currently unavailable in your selected location' <<<"$page")" 1
want "nothing else shown" "$(grep -ciE 'donateForm|app\.js' <<<"$page" || true)" 0
headers="$(curl -sI -H "X-Forwarded-For: $FI" "$base/en")"
want "message not cached" "$(grep -ci '^cache-control: no-store' <<<"$headers")" 1
want "message has security headers" "$(grep -ci '^x-frame-options: DENY' <<<"$headers")" 1

want "private link opens the page" "$(code $FI /team/$secret -c "$tmp/jar")" 302
want "private link leads to /en" "$(curl -s -o /dev/null -D - -H "X-Forwarded-For: $FI" "$base/team/$secret" | grep -ci '^location: /en')" 1
want "browser with the link" "$(code $FI /en -H "Cookie: koivikko_team=$secret")" 200
want "browser with the link, script" "$(code $FI /app.js -H "Cookie: koivikko_team=$secret")" 200
visitor() { curl -s -H "X-Forwarded-For: $1" "${@:2}" "$base/visitor.js"; }
want "page knows: Finland, with the link" "$(visitor $FI -H "Cookie: koivikko_team=$secret" | grep -c 'IN_FINLAND = true')" 1
want "page knows: elsewhere" "$(visitor 1.1.1.1 | grep -c 'IN_FINLAND = false')" 1
want "that answer is a script, never cached" "$(curl -sI -H "X-Forwarded-For: $FI" -H "Cookie: koivikko_team=$secret" "$base/visitor.js" | grep -ciE '^(content-type: (application|text)/javascript|cache-control: no-store)')" 2
want "made-up cookie" "$(code $FI /en -H 'Cookie: koivikko_team=1')" 451
want "empty cookie" "$(code $FI /en -H 'Cookie: koivikko_team=')" 451
: > "$tmp/team-link.conf"; docker restart "$name" >/dev/null
base="http://$(docker port "$name" 8080/tcp | head -1)"
for _ in $(seq 1 40); do curl -fs -o /dev/null "$base/" && break; sleep 0.25; done
want "link switched off, old cookie" "$(code $FI /en -H "Cookie: koivikko_team=$secret")" 451
want "link switched off, link" "$(code $FI /team/$secret)" 451
if docker logs "$name" 2>&1 | grep -iE '\[(emerg|alert|crit)\]'; then fail=1; fi
exit $fail
