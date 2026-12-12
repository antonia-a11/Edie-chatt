#!/usr/bin/env bash
# Step 2 smoke test — Edie chatt standalone against PostgreSQL.
# Usage: DATABASE_URL=postgres://edie:edie@localhost:5432/edie_chatt_test \
#        bash scripts/smoke-test-pg.sh
# Starts the server on PORT 3103, runs register/login/gift/hotel flows
# via /actions, prints PASS/FAIL per step, stops the server.
# Requires: DATABASE_URL set, jq, curl. Exits non-zero on any failure.
set -u
cd "$(dirname "$0")/.."

: "${DATABASE_URL:?DATABASE_URL must be set}"
PORT="${SMOKE_PORT:-3103}"
BASE="http://localhost:${PORT}"
LOG="/tmp/edie-pg-smoke.log"
: > "$LOG"
FAIL=0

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

act() { # act <action> <args-json> -> {"action":...,"args":...}
  python3 -c 'import json,sys; print(json.dumps({"action":sys.argv[1],"args":json.loads(sys.argv[2])}))' "$1" "$2"
}

echo "== starting server (PORT=$PORT) =="
DATABASE_URL="$DATABASE_URL" PORT="$PORT" bun run server.ts >> "$LOG" 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null; wait $SRV 2>/dev/null' EXIT
for i in $(seq 1 30); do
  curl -s "$BASE/healthz" | grep -q '"ok":true' && break
  sleep 0.5
done
curl -s "$BASE/healthz"; echo
curl -s "$BASE/healthz" | grep -q '"db":"postgres"' || { echo "FAIL healthz not postgres"; FAIL=1; }

DOB='{"dateOfBirth":"1990-01-01","adultConfirmed":true,"termsAccepted":true}'

# --- register founder Anton + second user ---
A_OUT=$(step "register Anton (founder)" '"ok":true' "$(act register "{\"name\":\"Anton Schmid\",\"email\":\"ediechatt@gmail.com\",\"password\":\"heslo1234\",\"dateOfBirth\":\"1990-01-01\",\"adultConfirmed\":true,\"termsAccepted\":true}")")
A_TOK=$(printf '%s' "$A_OUT" | jq -r '.result.token')
[ "$A_TOK" = "null" ] || [ -z "$A_TOK" ] && { echo "FAIL no token for Anton"; FAIL=1; }
echo "Anton user id: $(printf '%s' "$A_OUT" | jq -r '.result.user.id') terms: $(printf '%s' "$A_OUT" | jq -r '.result.user.termsVersion')"

B_OUT=$(step "register Mama" '"ok":true' "$(act register "{\"name\":\"Test Mama\",\"email\":\"mama@test.local\",\"password\":\"heslo1234\",\"dateOfBirth\":\"1985-05-05\",\"adultConfirmed\":true,\"termsAccepted\":true}")")
B_TOK=$(printf '%s' "$B_OUT" | jq -r '.result.token')
B_ID=$(printf '%s' "$B_OUT" | jq -r '.result.user.id')

step "register under-18 refused" '18' "$(act register "{\"name\":\"Kid\",\"email\":\"kid@test.local\",\"password\":\"heslo1234\",\"dateOfBirth\":\"2015-01-01\",\"adultConfirmed\":true,\"termsAccepted\":true}")" >/dev/null
step "login Anton" '"ok":true' "$(act login "{\"email\":\"ediechatt@gmail.com\",\"password\":\"heslo1234\"}")" >/dev/null
step "login wrong password refused" 'Nespr' "$(act login "{\"email\":\"ediechatt@gmail.com\",\"password\":\"wrongpass1\"}")" >/dev/null
step "me" '"ok":true' "$(act me "{\"token\":\"$A_TOK\"}")" >/dev/null

# --- shop / coins ---
SHOP=$(step "getShop lion+17 banknotes ownerShare 350" '"ownerShareEurCents":350' "$(act getShop "{\"token\":\"$A_TOK\"}")")
echo "gifts count: $(printf '%s' "$SHOP" | jq -r '.result.gifts | length')"
# Coin purchases go through the virtual Bankomat (ATM) since 11 Dec 2026:
# consent + PIN first; every ATM transaction deducts the 10-coin receipt
# fee, so pack-3000 credits 2990 net. Buy 3000+3000+100 = 6070c net.
step "acceptAtmTerms" '"ok":true' "$(act acceptAtmTerms "{\"token\":\"$A_TOK\"}")" >/dev/null
step "createAtmPin" '"ok":true' "$(act createAtmPin "{\"token\":\"$A_TOK\",\"pin\":\"1234\"}")" >/dev/null
step "atmBuyCoins pack-3000" '"balanceCoins":2990' "$(act atmBuyCoins "{\"token\":\"$A_TOK\",\"pin\":\"1234\",\"packId\":\"pack-3000\",\"paymentMethod\":\"card\"}")" >/dev/null
step "atmBuyCoins pack-3000 again" '"balanceCoins":5980' "$(act atmBuyCoins "{\"token\":\"$A_TOK\",\"pin\":\"1234\",\"packId\":\"pack-3000\",\"paymentMethod\":\"card\"}")" >/dev/null
step "atmBuyCoins pack-100" '"balanceCoins":6070' "$(act atmBuyCoins "{\"token\":\"$A_TOK\",\"pin\":\"1234\",\"packId\":\"pack-100\",\"paymentMethod\":\"card\"}")" >/dev/null

# --- friend request / accept / message ---
FR=$(step "sendFriendRequest Anton->Mama" '"ok":true' "$(act sendFriendRequest "{\"token\":\"$A_TOK\",\"userId\":$B_ID}")")
REQ_LIST=$(curl -s -X POST "$BASE/actions" -H 'Content-Type: application/json' -d "$(act listFriendRequests "{\"token\":\"$B_TOK\"}")")
REQ_ID=$(printf '%s' "$REQ_LIST" | jq -r '.result.requests[0].id // .result[0].id // empty')
echo "friend request id: $REQ_ID"
if [ -n "$REQ_ID" ]; then
  ACC=$(step "respondFriendRequest accept" '"ok":true' "$(act respondFriendRequest "{\"token\":\"$B_TOK\",\"requestId\":$REQ_ID,\"accept\":true}")")
  CONTACT_ID=$(printf '%s' "$ACC" | jq -r '.result.contact.id // empty')
  echo "contact id: $CONTACT_ID"
  if [ -n "$CONTACT_ID" ]; then
    step "sendMessage" '"ok":true' "$(act sendMessage "{\"token\":\"$A_TOK\",\"contactId\":$CONTACT_ID,\"body\":\"Ahoj, test z Postgresu!\"}")" >/dev/null
    MSGS=$(curl -s -X POST "$BASE/actions" -H 'Content-Type: application/json' -d "$(act listMessages "{\"token\":\"$B_TOK\",\"contactId\":$CONTACT_ID}")")
    echo "messages: $(printf '%s' "$MSGS" | jq -r '.result.messages | length') last: $(printf '%s' "$MSGS" | jq -r '.result.messages[-1].body')"
    # --- gift: banka-10 = 1000 coins (6070 -> 5070) ---
    GIFT_OUT=$(step "sendGift banka-10" '"balanceCoins":5070' "$(act sendGift "{\"token\":\"$A_TOK\",\"contactId\":$CONTACT_ID,\"giftId\":\"banka-10\"}")")
    echo "gift totalCoins: $(printf '%s' "$GIFT_OUT" | jq -r '.result.totalCoins') messageId: $(printf '%s' "$GIFT_OUT" | jq -r '.result.messageId')"
    GIFT_FAIL=$(step "sendGift banka-500 refused (insufficient)" 'error' "$(act sendGift "{\"token\":\"$A_TOK\",\"contactId\":$CONTACT_ID,\"giftId\":\"banka-500\"}")")
    step "sendGift srdce refused (removed gift)" 'error' "$(act sendGift "{\"token\":\"$A_TOK\",\"contactId\":$CONTACT_ID,\"giftId\":\"srdce\"}")"
  fi
fi

# --- hotel ---
HOTEL=$(step "getHotel 30 rooms" '"ok":true' "$(act getHotel "{\"token\":\"$A_TOK\"}")")
echo "hotel rooms: $(printf '%s' "$HOTEL" | jq -r '.result.rooms | length') price: $(printf '%s' "$HOTEL" | jq -r '.result.priceCoins') coins"
RENT=$(step "rentHotelRoom 7" '"ok":true' "$(act rentHotelRoom "{\"token\":\"$A_TOK\",\"roomNumber\":7,\"paymentMethod\":\"card\"}")")
echo "rent result: $(printf '%s' "$RENT" | jq -c '.result' | head -c 300)"
CODE=$(printf '%s' "$RENT" | jq -r '.result.code // empty')
if [ -n "$CODE" ]; then
  step "enterHotelRoom with code" '"ok":true' "$(act enterHotelRoom "{\"token\":\"$B_TOK\",\"roomNumber\":7,\"code\":\"$CODE\"}")" >/dev/null
  step "sendHotelMessage" '"ok":true' "$(act sendHotelMessage "{\"token\":\"$A_TOK\",\"roomNumber\":7,\"body\":\"Vitaj v izbe 7\"}")" >/dev/null
fi

# --- founder-only / refusals ---
step "getOwnerRevenue as founder" '"ok":true' "$(act getOwnerRevenue "{\"token\":\"$A_TOK\"}")" >/dev/null
step "getOwnerRevenue as non-founder refused" 'error' "$(act getOwnerRevenue "{\"token\":\"$B_TOK\"}")" >/dev/null

echo "== smoke test done: $([ $FAIL -eq 0 ] && echo ALL PASS || echo FAILURES) (full log $LOG) =="
exit $FAIL
