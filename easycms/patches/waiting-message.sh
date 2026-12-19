#!/bin/sh
# What a screen says while it is not connected to an account.
#
# Xibo's own text is "Display is Registered and awaiting Authorisation from an
# Administrator in the CMS" (older players: "…awaiting licensing approval from
# an Administrator"). On easyCMS nobody approves screens: the customer connects
# them in Studio, Add a screen, and a screen whose free trial ended is switched
# off until a licence covers it (functions/screen-trials.js). The text comes
# from the CMS (lib/Xmds/Soap3-5.php, the RegisterDisplay answer) and every
# player shows it on its status screen, so it is replaced there.
#
# lib/ is inside the image, not a mounted folder: run this again after every
# CMS upgrade or container re-creation. It is safe to run twice. PHP's opcache
# re-reads changed files within seconds; nothing needs restarting.
#
#   ssh root@app.myeasycms.com 'sh -s' < xibo/patches/waiting-message.sh
#   sh xibo/patches/waiting-message.sh easycms-dev-cms-web-1     (local dev CMS)
set -eu
CONTAINER="${1:-xibo-cms-web-1}"
XMDS=/var/www/cms/lib/Xmds

# No apostrophes: the text sits in single-quoted PHP strings. A white-label
# CMS passes its own (scripts/white-label/deploy.sh, from brand.json):
#   WAITING='…' ADDED='…' sh waiting-message.sh
WAITING="${WAITING:-Not connected yet. In easyCMS Studio, open Add a screen and press Connect. If the free trial of this screen has ended, add a licence in Studio under Plan and licences.}"
ADDED="${ADDED:-Registered. Now open Add a screen in easyCMS Studio and press Connect.}"
case "$WAITING$ADDED" in *\'*|*/*) echo "WAITING and ADDED may not contain ' or /" >&2; exit 1 ;; esac

docker exec "$CONTAINER" sed -i \
  -e "s/'Display is Registered and awaiting Authorisation from an Administrator in the CMS'/'$WAITING'/" \
  -e "s/'Display is now Registered and awaiting Authorisation from an Administrator in the CMS'/'$ADDED'/" \
  "$XMDS/Soap5.php"
docker exec "$CONTAINER" sed -i \
  -e "s/'Display is awaiting licensing approval from an Administrator.'/'$WAITING'/" \
  -e "s/'Display added and is awaiting licensing approval from an Administrator.'/'$ADDED'/" \
  "$XMDS/Soap4.php"
docker exec "$CONTAINER" sed -i \
  -e "s/'Display is awaiting licensing approval from an Administrator.'/'$WAITING'/" \
  "$XMDS/Soap3.php"

# Each file must still parse, and the old text must be gone.
for f in Soap3 Soap4 Soap5; do docker exec "$CONTAINER" php -l "$XMDS/$f.php" >/dev/null; done
if docker exec "$CONTAINER" grep -q "from an Administrator" "$XMDS/Soap3.php" "$XMDS/Soap4.php" "$XMDS/Soap5.php"; then
  echo "Some Xibo text was not replaced: check the strings above against this CMS version." >&2
  exit 1
fi
echo "Waiting message replaced in $CONTAINER."
