#!/bin/sh
# A refused CMS key: say what was sent, and forgive spaces and letter case.
#
# Players send the CMS key (Settings, SERVER_KEY) with every XMDS call. Xibo
# compares it exactly and, when it differs, answers "The Server key you
# entered does not match with the server key at this address" and logs
# nothing. On 2026-11-05 a new customer's Android player was refused 14 times
# and all support could see was HTTP 500 in the web access log: not which key
# was typed. The key is 8 mixed-case characters typed on a TV remote, so a
# capitalised first letter or a space after it is the usual suspect.
#
# This patch replaces all 16 comparisons in lib/Xmds/Soap.php and Soap3-7.php
# (every XMDS method, because a player re-sends its stored key on every call)
# with one helper in Soap.php that:
#
#   - accepts what Xibo accepts, unchanged;
#   - also accepts the key with spaces or invisible characters around it, or in
#     another letter case;
#   - refuses anything else with the same SoapFault as before, and writes one
#     ERROR line to the CMS log (Log page, channel XMDS):
#       Server key refused: method=RegisterDisplay hardwareKey="…"
#       displayName="…" clientType="android" ip=… sent="jnKeoNsx" (8 characters,
#       the CMS key has 8, wrong at position 8)
#
# What is logged of the key. A key within 3 edits of the real one is logged in
# full: that is the case support needs (which character is wrong), and such a
# string is all but the CMS key, which every welcome email prints. Anything
# further away is not a mistyped key but something else typed in that field (a
# password, an email address), so only its first one or two characters and
# its length are kept: enough for the customer to recognise it, not enough to
# use. The same refusal (method, player, key) is logged once per 10 minutes,
# because a player retries by itself, and Xibo deletes log lines after
# MAINTENANCE_LOG_MAXAGE days.
#
# Letter case makes the key 36^8 instead of 62^8 guesses; it only lets a player
# register, and a registered screen plays nothing until its owner claims it.
#
# lib/ is inside the image, not a mounted folder: run this again after every
# CMS upgrade or container re-creation. It is safe to run twice, keeps
# Soap*.php.orig-<date> next to each file it changes, and changes nothing if
# the Xibo code is not what it expects. To undo, copy the .orig files back.
#
#   ssh root@app.myeasycms.com 'sh -s' < xibo/patches/server-key.sh
#   sh xibo/patches/server-key.sh easycms-dev-cms-web-1     (local dev CMS)
#   sh xibo/patches/tests/server-key-test.sh                (checks it, local dev CMS only)
set -eu
CONTAINER="${1:-xibo-cms-web-1}"
# XIBO_XMDS: another copy of lib/Xmds, for a dry run.
XMDS="${XIBO_XMDS:-/var/www/cms/lib/Xmds}"

docker exec -i -e XIBO_XMDS="$XMDS" "$CONTAINER" php <<'PHP'
<?php
$dir = getenv('XIBO_XMDS');
$files = ['Soap', 'Soap3', 'Soap4', 'Soap5', 'Soap6', 'Soap7'];
$fail = function (string $why): void { fwrite(STDERR, "server-key patch: $why\nNothing was changed.\n"); exit(1); };

// Xibo's comparison, the same text in all 16 places, and what replaces it.
// "?? null": not every method has a display name or a client type.
$old = "if (\$serverKey != \$this->getConfig()->getSetting('SERVER_KEY'))";
$new = "if (!\$this->easycmsServerKeyOk(\$serverKey, \$hardwareKey ?? null, \$displayName ?? null, \$clientType ?? null))";

// The helper goes into the base class, in front of getLog().
$anchor = "    /**\n     * Get Log\n     * @return LogServiceInterface\n     */\n    protected function getLog()\n";
$begin = "    // easyCMS server-key patch: begin (xibo/patches/server-key.sh in the easyCMS repo; edit it there)\n";
$end = "    // easyCMS server-key patch: end\n";
$helper = $begin . <<<'HELPER'
    /**
     * Is this the CMS key? Xibo's own comparison first; then the same key with spaces or
     * invisible characters around it, or in another letter case, is accepted as well.
     * Anything else is refused, and one ERROR line says what was sent.
     */
    protected function easycmsServerKeyOk($sent, $hardwareKey = null, $displayName = null, $clientType = null): bool
    {
        // Constant time, and strict: PHP's == takes "1e3" and "1000" for the same string.
        $real = (string)$this->getConfig()->getSetting('SERVER_KEY');
        if (hash_equals($real, (string)$sent)) {
            return true;
        }

        $fold = function ($value): string {
            $value = (string)$value;
            $trimmed = preg_replace('/^[\s\p{Z}\p{C}]+|[\s\p{Z}\p{C}]+$/u', '', $value);
            return strtolower($trimmed ?? trim($value));
        };
        $want = $fold($real);
        $got = $fold($sent);
        if ($want !== '' && hash_equals($want, $got)) {
            return true;
        }

        try {
            $method = debug_backtrace(DEBUG_BACKTRACE_IGNORE_ARGS, 2)[1]['function'] ?? '';
            $this->easycmsServerKeyRefused(
                preg_replace('/^do(?=[A-Z])/', '', $method),
                (string)$sent,
                $got,
                $want,
                $hardwareKey,
                $displayName,
                $clientType
            );
        } catch (\Throwable $e) {
            // The log line must never change the answer.
        }
        return false;
    }

    /**
     * One ERROR line for a refused CMS key. $got and $want are the sent and the real key
     * without surrounding spaces and in small letters.
     */
    private function easycmsServerKeyRefused($method, $sent, $got, $want, $hardwareKey, $displayName, $clientType): void
    {
        // A player retries by itself: the same refusal once per 10 minutes.
        $seen = $this->getPool()->getItem(
            'easycms/serverKeyRefused/' . md5($method . "\0" . $hardwareKey . "\0" . $sent)
        );
        if ($seen->isHit()) {
            return;
        }
        $seen->set(1);
        $seen->expiresAfter(600);
        $this->getPool()->save($seen);

        // Quoted, so that spaces show; anything not plain ASCII, and < > & ' ", as \u codes.
        $show = function ($value, $max = 80): string {
            $value = (string)$value;
            $cut = mb_strlen($value, 'UTF-8') > $max;
            $json = json_encode(
                $cut ? mb_substr($value, 0, $max, 'UTF-8') : $value,
                JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_SLASHES
                | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
            );
            return $json . ($cut ? '...' : '');
        };

        $length = mb_strlen($sent, 'UTF-8');
        $keyLength = mb_strlen($want, 'UTF-8');
        // A mistyped key, or something else typed in that field?
        $near = $got !== '' && strlen($got) <= 64
            && levenshtein($got, $want) <= min(3, intdiv(strlen($want), 2));

        if ($sent === '') {
            $what = 'sent="" (empty)';
        } elseif ($got === '') {
            $what = 'sent=' . $show($sent) . ' (' . $length . ' characters, only spaces or invisible characters)';
        } elseif ($near) {
            $what = 'sent=' . $show($sent) . ' (' . $length . ' characters, the CMS key has ' . $keyLength;
            $a = mb_str_split($got, 1, 'UTF-8');
            $b = mb_str_split($want, 1, 'UTF-8');
            if (count($a) === count($b)) {
                $wrong = [];
                foreach ($a as $i => $character) {
                    if ($character !== $b[$i]) {
                        $wrong[] = $i + 1;
                    }
                }
                $what .= ', wrong at position' . (count($wrong) > 1 ? 's ' : ' ') . implode(', ', $wrong);
            }
            $what .= ')';
        } else {
            $what = 'sent=' . $show(mb_substr($sent, 0, min(2, intdiv($length, 4)), 'UTF-8')) . '... (masked: '
                . $length . ' characters, the CMS key has ' . $keyLength;
            if (str_contains($sent, '://') || stripos($sent, 'www.') === 0) {
                $what .= ', looks like a web address';
            } elseif (preg_match('/^[^@\s]+@[^@\s]+\.[^@\s]+$/', trim($sent))) {
                $what .= ', looks like an email address';
            }
            $what .= ')';
        }

        $who = 'method=' . $method;
        foreach (['hardwareKey' => $hardwareKey, 'displayName' => $displayName, 'clientType' => $clientType] as $name => $value) {
            if ($value !== null && $value !== '') {
                $who .= ' ' . $name . '=' . $show($value);
            }
        }
        $ip = $this->getIp();
        if ($ip !== '') {
            $who .= ' ip=' . $ip;
        }

        $this->getLog()->error('Server key refused: ' . $who . ' ' . $what);
    }

HELPER . $end . "\n";

// Work everything out first; write only when all six files are as expected.
$todo = [];
$report = [];
foreach ($files as $name) {
    $path = "$dir/$name.php";
    $source = @file_get_contents($path);
    if ($source === false) $fail("$path is missing.");
    $patched = str_replace($old, $new, $source, $replaced);
    $note = [];
    if ($replaced) $note[] = "$replaced comparison" . ($replaced > 1 ? 's' : '') . ' replaced';

    if ($name === 'Soap') {
        foreach (['getLog', 'getPool', 'getConfig', 'getIp'] as $needs) {
            if (!str_contains($patched, "function $needs(")) $fail("Soap.php has no $needs(): check this CMS version.");
        }
        $block = '~' . preg_quote($begin, '~') . '.*?' . preg_quote($end, '~') . "\n~s";
        if (preg_match($block, $patched, $found)) {
            if ($found[0] !== $helper) {
                $patched = str_replace($found[0], $helper, $patched);
                $note[] = 'helper updated';
            }
        } else {
            if (substr_count($patched, $anchor) !== 1) $fail('the place for the helper (getLog() in Soap.php) was not found exactly once: check this CMS version.');
            $patched = str_replace($anchor, $helper . $anchor, $patched);
            $note[] = 'helper added';
        }
    }

    // Every check in this file must now go through the helper.
    $calls = substr_count($patched, $new);
    $left = substr_count($name === 'Soap' ? str_replace($helper, '', $patched) : $patched, 'SERVER_KEY');
    if ($left) $fail("$name.php compares the key in a way this patch does not know ($left place" . ($left > 1 ? 's' : '') . ' left): check this CMS version.');
    if (!$calls) $fail("$name.php has no key comparison at all: check this CMS version.");

    $report[$name] = ($note ? implode(', ', $note) : 'already patched') . " ($calls check" . ($calls > 1 ? 's' : '') . ')';
    if ($patched !== $source) $todo[$name] = $patched;
}

// Each new file must parse before any of them goes in.
foreach ($todo as $name => $patched) {
    $tmp = "$dir/$name.php.easycms-new";
    file_put_contents($tmp, $patched);
    exec('php -l ' . escapeshellarg($tmp) . ' 2>&1', $out, $code);
    if ($code !== 0) {
        foreach (array_keys($todo) as $n) @unlink("$dir/$n.php.easycms-new");
        $fail("the patched $name.php does not parse:\n" . implode("\n", $out));
    }
}

// Soap.php first: the others call its helper. PHP's opcache re-reads a changed file only
// every opcache.revalidate_freq seconds, so wait that long before the callers go in.
$install = function (string $name) use ($dir): void {
    $path = "$dir/$name.php";
    $backup = "$path.orig-" . date('Y-m-d');
    if (!file_exists($backup)) copy($path, $backup);
    $tmp = "$path.easycms-new";
    chmod($tmp, fileperms($path) & 0777);
    chown($tmp, fileowner($path));
    chgrp($tmp, filegroup($path));
    rename($tmp, $path);
};
if (isset($todo['Soap'])) {
    $install('Soap');
    if (count($todo) > 1) sleep((int)ini_get('opcache.revalidate_freq') + 2);
}
foreach (array_keys($todo) as $name) {
    if ($name !== 'Soap') $install($name);
}

foreach ($report as $name => $line) echo "$name.php: $line\n";
if ($todo && !ini_get('opcache.validate_timestamps')) {
    echo "opcache.validate_timestamps is off: restart the web container for the change to load.\n";
}
PHP

# Each file must parse, and no comparison may be left outside the helper.
for f in Soap Soap3 Soap4 Soap5 Soap6 Soap7; do docker exec "$CONTAINER" php -l "$XMDS/$f.php" >/dev/null; done
if docker exec "$CONTAINER" grep -q "!= \$this->getConfig()->getSetting('SERVER_KEY')" \
  "$XMDS/Soap.php" "$XMDS/Soap3.php" "$XMDS/Soap4.php" "$XMDS/Soap5.php" "$XMDS/Soap6.php" "$XMDS/Soap7.php"; then
  echo "A key comparison was not replaced: check the code above against this CMS version." >&2
  exit 1
fi
echo "Server key check patched in $CONTAINER."
