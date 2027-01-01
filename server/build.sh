#!/bin/sh
# snow/ から、公開するファイルだけを public/ に集める。net.json があるとゲームにオンライン対戦のボタンが出る
set -e; cd "$(dirname "$0")"; rm -rf public; mkdir public; cp -r ../snow/index.html ../snow/style.css ../snow/js ../snow/assets ../snow/vendor public/
echo '{"v":1}' > public/net.json
cat > public/robots.txt <<'R'
User-agent: *
Disallow: /
R
cat > public/_headers <<'H'
/*
  X-Robots-Tag: noindex, nofollow
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
/assets/*
  Cache-Control: public, max-age=86400
/vendor/*
  Cache-Control: public, max-age=86400
H
