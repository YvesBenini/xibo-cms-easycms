#!/bin/sh
# A screen's faults, readable only by those who can see the screen.
#
# Players report what is wrong with them (XMDS ReportFaults, the player_faults
# table), and Studio shows it on a screen's page (xibo/studio/faults.js) through
# GET /json/display/faults/{displayId}. Xibo 4.5's PlayerFault::grid answers that
# for any displayId to any user with the displays.view feature, which every
# customer has: on our shared CMS a customer could read another customer's
# faults (reasons, file names, design ids) by trying ids.
#
# This patch makes PlayerFault::grid:
#
#   - with a displayId: look the display up the way the display list does, with
#     the user's view permissions (DisplayFactory::getById with the user check
#     on), and answer 403 when the user cannot see it. A customer reads the
#     faults of exactly the screens /json/display lists for them; a super admin
#     still reads any;
#   - without one (every display's faults, with filters): super admins only.
#
# Two files change: lib/Controller/PlayerFault.php (the check, and a
# DisplayFactory in its constructor) and lib/Dependencies/Controllers.php (which
# hands it that factory). Controllers.php goes in first: until PlayerFault.php
# follows, the old constructor just ignores the extra argument. A PlayerFault
# without its factory refuses everyone but super admins, so a half-applied patch
# fails closed.
#
# lib/ is inside the image, not a mounted folder: run this again after every
# CMS upgrade or container re-creation. It is safe to run twice, keeps
# <file>.orig-<date> next to each file it changes, and changes nothing if the
# Xibo code is not what it expects. To undo, copy the .orig files back.
#
#   ssh root@app.myeasycms.com 'sh -s' < xibo/patches/faults-ownership.sh
#   sh xibo/patches/faults-ownership.sh easycms-dev-cms-web-1     (local dev CMS)
#   XIBO_LIB=/tmp/lib-copy ...: patch a copy of lib/ instead (a dry run)
set -eu
CONTAINER="${1:-xibo-cms-web-1}"
LIB="${XIBO_LIB:-/var/www/cms/lib}"

docker exec -i -e XIBO_LIB="$LIB" "$CONTAINER" php <<'PHP'
<?php
$lib = getenv('XIBO_LIB');
$fail = function (string $why): void { fwrite(STDERR, "faults-ownership patch: $why\nNothing was changed.\n"); exit(1); };
$mark = 'easyCMS faults-ownership patch';

// 1. Controllers.php: the PlayerFault controller also gets the display factory.
$deps = [
    'path' => "$lib/Dependencies/Controllers.php",
    'old' => "                \$controller = new \\Xibo\\Controller\\PlayerFault(\n"
        . "                    \$c->get('playerFaultFactory')\n"
        . "                );\n",
    'new' => "                \$controller = new \\Xibo\\Controller\\PlayerFault(\n"
        . "                    \$c->get('playerFaultFactory'),\n"
        . "                    \$c->get('displayFactory') // $mark (xibo/patches/faults-ownership.sh)\n"
        . "                );\n",
];

// 2. PlayerFault.php: the factory in the constructor, and the check in grid().
$ctl = ['path' => "$lib/Controller/PlayerFault.php", 'swaps' => [
    [
        "use Xibo\\Factory\\PlayerFaultFactory;\n",
        "use Xibo\\Factory\\PlayerFaultFactory;\n"
        . "use Xibo\\Support\\Exception\\AccessDeniedException; // $mark\n"
        . "use Xibo\\Support\\Exception\\NotFoundException; // $mark\n",
    ],
    [
        "    /**\n     * PlayerFault constructor.\n     * @param PlayerFaultFactory \$playerFaultFactory\n     */\n"
        . "    public function __construct(PlayerFaultFactory \$playerFaultFactory)\n    {\n        \$this->playerFaultFactory = \$playerFaultFactory;\n    }\n",
        "    /** @var \\Xibo\\Factory\\DisplayFactory|null $mark: who may read which display's faults */\n"
        . "    private \$displayFactory;\n\n"
        . "    /**\n     * PlayerFault constructor.\n     * @param PlayerFaultFactory \$playerFaultFactory\n     * @param \\Xibo\\Factory\\DisplayFactory|null \$displayFactory\n     */\n"
        . "    public function __construct(PlayerFaultFactory \$playerFaultFactory, \$displayFactory = null)\n    {\n"
        . "        \$this->playerFaultFactory = \$playerFaultFactory;\n"
        . "        \$this->displayFactory = \$displayFactory;\n    }\n",
    ],
    [
        "        if (\$displayId != null) {\n            \$playerFaults = \$this->playerFaultFactory->getByDisplayId(",
        "        // $mark: begin (xibo/patches/faults-ownership.sh in the easyCMS repo; edit it there).\n"
        . "        // One display's faults: only for a user who can see that display, as the display\n"
        . "        // list decides (DisplayFactory query with the user check on). Every display's: super admins.\n"
        . "        if (!\$this->getUser()->isSuperAdmin()) {\n"
        . "            if (\$displayId == null || \$this->displayFactory === null) {\n"
        . "                throw new AccessDeniedException();\n"
        . "            }\n"
        . "            try {\n"
        . "                \$this->displayFactory->getById((int)\$displayId, false, false);\n"
        . "            } catch (NotFoundException \$e) {\n"
        . "                throw new AccessDeniedException();\n"
        . "            }\n"
        . "        }\n"
        . "        // $mark: end\n\n"
        . "        if (\$displayId != null) {\n            \$playerFaults = \$this->playerFaultFactory->getByDisplayId(",
    ],
]];

// Work everything out first; write only when both files are as expected.
$todo = [];
$report = [];

$source = @file_get_contents($deps['path']);
if ($source === false) $fail("{$deps['path']} is missing.");
if (str_contains($source, $deps['new'])) {
    $report['Controllers.php'] = 'already patched';
} elseif (substr_count($source, $deps['old']) === 1) {
    $todo['Controllers.php'] = [$deps['path'], str_replace($deps['old'], $deps['new'], $source)];
    $report['Controllers.php'] = 'PlayerFault gets the display factory';
} else {
    $fail('Controllers.php does not build PlayerFault the way this patch knows: check this CMS version.');
}

$source = @file_get_contents($ctl['path']);
if ($source === false) $fail("{$ctl['path']} is missing.");
$patched = $source;
$done = 0;
foreach ($ctl['swaps'] as [$old, $new]) {
    if (str_contains($patched, $new)) { $done++; continue; }
    if (substr_count($patched, $old) !== 1) $fail('PlayerFault.php is not the code this patch knows: check this CMS version.');
    $patched = str_replace($old, $new, $patched);
}
if ($done && $done < count($ctl['swaps'])) $fail('PlayerFault.php is partly patched: restore the .orig file and run again.');
if ($patched !== $source) {
    $todo['PlayerFault.php'] = [$ctl['path'], $patched];
    $report['PlayerFault.php'] = 'faults only for displays the user can see';
} else {
    $report['PlayerFault.php'] = 'already patched';
}

// Each new file must parse before either goes in.
foreach ($todo as $name => [$path, $content]) {
    $tmp = "$path.easycms-new";
    file_put_contents($tmp, $content);
    exec('php -l ' . escapeshellarg($tmp) . ' 2>&1', $out, $code);
    if ($code !== 0) {
        foreach ($todo as [$p]) @unlink("$p.easycms-new");
        $fail("the patched $name does not parse:\n" . implode("\n", $out));
    }
}

// Controllers.php first (see the top of this file), then PlayerFault.php.
foreach (['Controllers.php', 'PlayerFault.php'] as $name) {
    if (!isset($todo[$name])) continue;
    [$path] = $todo[$name];
    $backup = "$path.orig-" . date('Y-m-d');
    if (!file_exists($backup)) copy($path, $backup);
    $tmp = "$path.easycms-new";
    chmod($tmp, fileperms($path) & 0777);
    chown($tmp, fileowner($path));
    chgrp($tmp, filegroup($path));
    rename($tmp, $path);
}

foreach ($report as $name => $line) echo "$name: $line\n";
PHP

docker exec "$CONTAINER" php -l "$LIB/Controller/PlayerFault.php" >/dev/null
docker exec "$CONTAINER" php -l "$LIB/Dependencies/Controllers.php" >/dev/null
echo "Faults route limited to the user's own displays in $CONTAINER."
