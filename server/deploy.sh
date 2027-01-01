#!/bin/sh
set -e; cd "$(dirname "$0")"; ./build.sh; npx --yes wrangler@4 deploy
