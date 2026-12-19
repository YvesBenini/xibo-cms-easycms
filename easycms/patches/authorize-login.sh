#!/bin/sh
# Sign-in from the website must come back to the website.
#
# "Add a display" (www.myeasycms.com/add-display/, /account/) signs people in
# with OAuth: /api/authorize stores the request in the CMS session and sends
# the browser to /application/authorize, a page of the CMS's React app. When
# nobody is signed in to the CMS, that page's loader sends them to /login
# WITHOUT a priorRoute (every other page passes one), so after the password
# they land on / (Studio, via Caddy) and the website never hears back. Seen
# 2026-11-04: a customer signed in twice from the website, paid licences in
# hand, and never reached Connect. Customers already signed in to the CMS
# were not affected, which is why it looked fine in testing.
#
# The fix gives that route the loader the other pages use (it adds
# ?priorRoute=/application/authorize?...); logging in keeps the session, so
# the stored request is still there. The asset has no Cache-Control header
# and browsers keep it for days, so the patched bundle gets a new name and
# the Vite manifest (read on every page) points at it; the original stays.
#
# web/app is inside the image, not a mounted folder: run this again after
# every CMS upgrade or container re-creation. It is safe to run twice.
#
#   ssh root@app.myeasycms.com 'sh -s' < xibo/patches/authorize-login.sh
#   sh xibo/patches/authorize-login.sh easycms-dev-cms-web-1     (local dev CMS)
set -eu
CONTAINER="${1:-xibo-cms-web-1}"
# XIBO_APP: another copy of web/app, for a dry run.
APP="${XIBO_APP:-/var/www/cms/web/app}"

docker exec -i -e XIBO_APP="$APP" "$CONTAINER" php <<'PHP'
<?php
$app = getenv('XIBO_APP');
$manifestFile = "$app/.vite/manifest.json";
$manifest = json_decode(file_get_contents($manifestFile), true);
$entry = $manifest['index.html']['file'] ?? null;
if (!$entry) { fwrite(STDERR, "No index.html entry in the Vite manifest.\n"); exit(1); }

$id = '[\w$]+';
$route = "/path:`application\\/authorize`,loader:($id)/";

if (str_contains($entry, '-easycms.js')) {
    $js = file_get_contents("$app/$entry");
    echo "Already patched: $entry\n";
    exit(preg_match($route, $js) ? 0 : 1);
}

$js = file_get_contents("$app/$entry");
// The loader that sends a signed-out visitor to /login?priorRoute=<this page>.
$withReturn = "/async function ($id)\\(\\{request:$id\\}\\)\\{let $id=await $id\\(\\);if\\(!$id\\)\\{let $id=new URL\\($id\\.url\\);throw $id\\(`\\/login\\?priorRoute=/";
if (!preg_match($withReturn, $js, $loader)) { fwrite(STDERR, "Loader with priorRoute not found: check this CMS version.\n"); exit(1); }
if (preg_match_all($route, $js, $found) !== 1) { fwrite(STDERR, "application/authorize route not found exactly once.\n"); exit(1); }
if ($found[1][0] === $loader[1]) { echo "The authorize page already returns after sign-in: nothing to do.\n"; exit(0); }

$patched = preg_replace($route, 'path:`application/authorize`,loader:' . $loader[1], $js, 1);
$newEntry = preg_replace('/\.js$/', '-easycms.js', $entry);
file_put_contents("$app/$newEntry", $patched);
chown("$app/$newEntry", 'www-data');
copy($manifestFile, "$manifestFile.orig-" . date('Y-m-d'));
// Only the entry's file name changes; the rest of the manifest stays byte for byte.
$raw = file_get_contents($manifestFile);
$raw = str_replace(json_encode($entry, JSON_UNESCAPED_SLASHES), json_encode($newEntry, JSON_UNESCAPED_SLASHES), $raw, $times);
if ($times !== 1) { fwrite(STDERR, "Entry named $times times in the manifest, expected once: nothing changed.\n"); unlink("$app/$newEntry"); exit(1); }
file_put_contents($manifestFile, $raw);
if ((json_decode($raw, true)['index.html']['file'] ?? '') !== $newEntry) { fwrite(STDERR, "Manifest check failed.\n"); exit(1); }
echo "Patched: $entry -> $newEntry (authorize loader {$found[1][0]} -> {$loader[1]})\n";
PHP
