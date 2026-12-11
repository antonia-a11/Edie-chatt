#!/usr/bin/env bash
# Step 3 blob smoke test — Edie chatt standalone against PostgreSQL.
# Usage: DATABASE_URL=<redacted>
#        bash scripts/smoke-test-blobs.sh
# Verifies the Render-Disk blob path end to end:
#   register -> setProfilePhoto -> GET /blobs/<key> (200, image/png,
#   bytes round-trip) -> removeProfilePhoto (URL then 404)
#   -> buyCoins -> payMediaGift (photo) -> listPaidMediaGifts
#   -> GET the media URL (200, image/png).
# Uses a fresh database (edie_chatt_blobs_test) and a throwaway
# BLOB_DIR (/tmp/edie-blobs-smoke), both wiped before/after.
# Requires: DATABASE_URL set, jq, curl, sudo access to postgres.
# Exits non-zero on any failure.
set -u
cd "$(dirname "$0")/.."

: "${DATABASE_URL:?DATABASE_URL must be set}"
PORT="${SMOKE_PORT:-3104}"
BASE="http://localhost:${PORT}"
LOG="/tmp/edie-blobs-smoke.log"
: > "$LOG"
FAIL=0
BLOB_DIR="${BLOB_DIR_OVERRIDE:-/tmp/edie-blobs-smoke}"
# 1x1 transparent PNG (70 bytes), base64
PNG_B64="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

step() { # step <name> <expected-substring> <json-body>
  local name="$1" expect="$2" body="$3"
  local out
  out=$(curl -s -X POST "$BASE/actions" -H 'Content-Type: application/json' -d "$body" 2>&1)
  echo "--- $name" >> "$LOG"
  echo "$out" >> "$LOG"
  if printf '%s' "$out" | grep -qF "$expect"; then
    echo "PASS $name" >&2
  else
    echo "FAIL $name (expected '$expect', got: $(printf '%s' "$out" | head -c 300))" >&2
    FAIL=1
  fi
  printf '%s' "$out"
}

act() { # act <action> <args-json>
  python3 -c 'import json,sys; print(json.dumps({"action":sys.argv[1],"args":json.loads(sys.argv[2])}))' "$1" "$2"
}

# --- fresh database + fresh blob dir ---
sudo -u postgres psql -c "DROP DATABASE IF EXISTS edie_chatt_blobs_test;" >/dev/null 2>&1
sudo -u postgres psql -c "CREATE DATABASE edie_chatt_blobs_test OWNER edie;" >/dev/null 2>&1 || { echo "FAIL cannot create test database"; exit 1; }
rm -rf "$BLOB_DIR"
TEST_DB_URL="postgres://edie:edie@localhost:5432/edie_chatt_blobs_test"

echo "== starting server (PORT=$PORT, BLOB_DIR=$BLOB_DIR) =="
DATABASE_URL="$TEST_DB_URL" BLOB_DIR="$BLOB_DIR" PORT="$PORT" bun run server.ts >> "$LOG" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null; wait $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do
  curl -s "$BASE/healthz" | grep -q '"ok":true' && break
  sleep 0.5
done
curl -s "$BASE/healthz"; echo
curl -s "$BASE/healthz" | grep -qF "\"blobDir\":\"$BLOB_DIR\"" || { echo "FAIL healthz blobDir is not $BLOB_DIR"; FAIL=1; }

# --- register + coins ---
A_OUT=$(step "register Anton (founder)" '"ok":true' "$(act register "{\"name\":\"Anton Schmid\",\"email\":\"anton@test.local\",\"password\":\"heslo1234\",\"dateOfBirth\":\"1990-01-01\",\"adultConfirmed\":true,\"termsAccepted\":true}")")
A_TOK=$(printf '%s' "$A_OUT" | jq -r '.result.token')
[ "$A_TOK" = "null" ] || [ -z "$A_TOK" ] && { echo "FAIL no token for Anton"; FAIL=1; }
step "buyCoins pack-3000" '"balanceCoins":3000' "$(act buyCoins "{\"token\":\"$A_TOK\",\"packId\":\"pack-3000\",\"paymentMethod\":\"card\"}")" >/dev/null

# --- profile photo: upload, fetch, remove ---
PHOTO_OUT=$(step "setProfilePhoto (1x1 PNG)" '"ok":true' "$(act setProfilePhoto "{\"token\":\"$A_TOK\",\"dataBase64\":\"$PNG_B64\",\"mimeType\":\"image/png\"}")")
PHOTO_URL=$(printf '%s' "$PHOTO_OUT" | jq -r '.result.user.photoUrl')
echo "photoUrl: $PHOTO_URL"
[ -n "$PHOTO_URL" ] && [ "$PHOTO_URL" != "null" ] || { echo "FAIL no photoUrl after setProfilePhoto"; FAIL=1; }
if [ -n "$PHOTO_URL" ] && [ "$PHOTO_URL" != "null" ]; then
  HTTP_CODE=$(curl -s -o /tmp/edie-photo.png -w "%{http_code}" "$BASE$PHOTO_URL")
  CT=$(curl -s -D - -o /dev/null "$BASE$PHOTO_URL" | grep -i '^content-type:' | tr -d '\r')
  SIZE=$(stat -c%s /tmp/edie-photo.png 2>/dev/null || echo 0)
  echo "GET $PHOTO_URL -> HTTP $HTTP_CODE, $CT, $SIZE bytes"
  [ "$HTTP_CODE" = "200" ] && echo "$CT" | grep -qi 'image/png' && [ "$SIZE" = "70" ] \
    && echo "PASS GET profile photo (200, image/png, 70 bytes round-trip)" >&2 \
    || { echo "FAIL GET profile photo (expected 200/image/png/70 bytes)"; FAIL=1; }
  # the file must live under the configured BLOB_DIR, not ./data/blobs
  KEY="${PHOTO_URL#/blobs/}"
  [ -f "$BLOB_DIR/$KEY" ] && echo "PASS photo file under BLOB_DIR ($BLOB_DIR/$KEY)" >&2 \
    || { echo "FAIL photo file not under BLOB_DIR"; FAIL=1; }
  step "removeProfilePhoto" '"ok":true' "$(act removeProfilePhoto "{\"token\":\"$A_TOK\"}")" >/dev/null
  CODE_AFTER=$(curl -s -o /dev/null -w "%{http_code}" "$BASE$PHOTO_URL")
  [ "$CODE_AFTER" = "404" ] && echo "PASS removed photo URL now 404" >&2 \
    || { echo "FAIL removed photo URL still returns $CODE_AFTER"; FAIL=1; }
fi

# --- own media gift: pay, list, fetch ---
MEDIA_OUT=$(step "payMediaGift photo (2500 coins)" '"balanceCoins":500' "$(act payMediaGift "{\"token\":\"$A_TOK\",\"mediaType\":\"photo\",\"dataBase64\":\"$PNG_B64\",\"mimeType\":\"image/png\"}")")
PURCHASE_ID=$(printf '%s' "$MEDIA_OUT" | jq -r '.result.purchaseId')
echo "media purchaseId: $PURCHASE_ID"
LIST_OUT=$(curl -s -X POST "$BASE/actions" -H 'Content-Type: application/json' -d "$(act listPaidMediaGifts "{\"token\":\"$A_TOK\"}")")
echo "$LIST_OUT" >> "$LOG"
MEDIA_URL=$(printf '%s' "$LIST_OUT" | jq -r '.result.purchases[0].mediaUrl')
echo "mediaUrl: $MEDIA_URL"
[ -n "$MEDIA_URL" ] && [ "$MEDIA_URL" != "null" ] || { echo "FAIL no mediaUrl in listPaidMediaGifts"; FAIL=1; }
if [ -n "$MEDIA_URL" ] && [ "$MEDIA_URL" != "null" ]; then
  HTTP_CODE=$(curl -s -o /tmp/edie-media.png -w "%{http_code}" "$BASE$MEDIA_URL")
  CT=$(curl -s -D - -o /dev/null "$BASE$MEDIA_URL" | grep -i '^content-type:' | tr -d '\r')
  SIZE=$(stat -c%s /tmp/edie-media.png 2>/dev/null || echo 0)
  echo "GET $MEDIA_URL -> HTTP $HTTP_CODE, $CT, $SIZE bytes"
  [ "$HTTP_CODE" = "200" ] && echo "$CT" | grep -qi 'image/png' && [ "$SIZE" = "70" ] \
    && echo "PASS GET media gift (200, image/png, 70 bytes round-trip)" >&2 \
    || { echo "FAIL GET media gift (expected 200/image/png/70 bytes)"; FAIL=1; }
fi

echo "== blob smoke test done: $([ $FAIL -eq 0 ] && echo ALL PASS || echo FAILURES) (full log $LOG) =="
exit $FAIL
