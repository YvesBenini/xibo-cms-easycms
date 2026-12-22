#!/bin/sh
# A saved menu change reaches the screens in about a minute instead of up to 3-4 minutes.
#
# Screens get a menu board's products from XMDS GetData (lib/Xmds/Soap7.php), which only ever
# returns the widget data cache. Only the Widget Sync task (lib/XTR/WidgetSyncTask.php, task
# "Widget Sync", schedule */3) rebuilds that cache and then sends each screen a "dataUpdate".
# When a menu changes (every Studio save: the menu page, the shop form, the assistant), the
# CMS's menu board controllers call MenuBoard::touch()/save(), then notify(), which ends in
# DisplayNotifyService::notifyByMenuBoardId(). That only sends Collect Now, so a change waits
# for the next Widget Sync turn (0-180 s), then for the design's next cycle.
#
# Xibo already handles DataSets this way: notifyByDataSetId() sets the Widget Sync task's
# runNow flag. This patch adds the same statement to notifyByMenuBoardId(). The XTR cron runs
# every minute (/etc/cron.d/cms_maintenance_cron) and runs a task flagged runNow at once, so the
# cache is rebuilt at the next full minute (0-60 s), the dataUpdate follows within seconds, and
# the screen shows it on the design's next cycle (up to 20 s): about 5-85 s, about 45 s on
# average. Widget Sync's schedule (*/3) is unchanged. A flagged task runs once however many
# saves set the flag, and it only notifies screens whose widget data really changed.
# Like the DataSet case, the flag is cleared when a running Widget Sync finishes: a save that
# lands during a run (which takes under a second today) can wait for the next */3 turn.
#
# One file changes: lib/Service/DisplayNotifyService.php.
#
# lib/ is inside the image, not a mounted folder: run this again after every CMS upgrade or
# container re-creation. It is safe to run twice, keeps DisplayNotifyService.php.orig-<date>
# next to the file, and changes nothing if the Xibo code is not what it expects. Opcache picks
# the new file up within 2 seconds (validate_timestamps): no restart. To undo, copy the .orig
# file back.
#
#   ssh root@app.myeasycms.com 'sh -s' < xibo/patches/menu-sync-now.sh
#   sh xibo/patches/menu-sync-now.sh easycms-dev-cms-web-1     (local dev CMS)
#   sh xibo/patches/tests/menu-sync-now-test.sh                (dry run, no CMS)
#   XIBO_LIB=/tmp/lib-copy ...: patch a copy of lib/ instead (a dry run)
set -eu
CONTAINER="${1:-xibo-cms-web-1}"
LIB="${XIBO_LIB:-/var/www/cms/lib}"

docker exec -i -e XIBO_LIB="$LIB" "$CONTAINER" php <<'PHP'
<?php
$path = getenv('XIBO_LIB') . '/Service/DisplayNotifyService.php';
$fail = function (string $why): void { fwrite(STDERR, "menu-sync-now patch: $why\nNothing was changed.\n"); exit(1); };
$mark = 'easyCMS menu-sync-now patch';

// The start of notifyByMenuBoardId(), up to its "already processed" check.
$old = "    public function notifyByMenuBoardId(\$menuId)\n"
    . "    {\n"
    . "        \$this->log->debug('Notify by MenuBoard ID ' . \$menuId);\n"
    . "\n"
    . "        if (in_array('menuBoard_' . \$menuId, \$this->keysProcessed)) {\n"
    . "            \$this->log->debug('Already processed ' . \$menuId . ' skipping this time.');\n"
    . "            return;\n"
    . "        }\n";
// The same, then the statement notifyByDataSetId() uses.
$new = $old
    . "\n"
    . "        // $mark: begin (xibo/patches/menu-sync-now.sh in the easyCMS repo; edit it there).\n"
    . "        // Screens read menu data from the widget data cache, which only Widget Sync rebuilds:\n"
    . "        // run it at the next XTR minute instead of its next */3 turn, as notifyByDataSetId() does.\n"
    . "        \$this->store->update('UPDATE `task` SET `runNow` = 1 WHERE `class` LIKE :taskClassLike', [\n"
    . "            'taskClassLike' => '%WidgetSyncTask%',\n"
    . "        ]);\n"
    . "        // $mark: end\n";

$source = @file_get_contents($path);
if ($source === false) $fail("$path is missing.");
if (str_contains($source, $new)) { echo "DisplayNotifyService.php: already patched\n"; exit(0); }
if (str_contains($source, $mark)) $fail("DisplayNotifyService.php is partly patched: restore the .orig file and run again.");
if (substr_count($source, $old) !== 1) $fail("DisplayNotifyService.php is not the code this patch knows: check this CMS version.");
$patched = str_replace($old, $new, $source);

// The new file must parse before it goes in.
$tmp = "$path.easycms-new";
file_put_contents($tmp, $patched);
exec('php -l ' . escapeshellarg($tmp) . ' 2>&1', $out, $code);
if ($code !== 0) { @unlink($tmp); $fail("the patched file does not parse:\n" . implode("\n", $out)); }

$backup = "$path.orig-" . date('Y-m-d');
if (!file_exists($backup)) copy($path, $backup);
@chmod($tmp, fileperms($path) & 0777);
@chown($tmp, fileowner($path));
@chgrp($tmp, filegroup($path));
rename($tmp, $path);
echo "DisplayNotifyService.php: a menu change flags Widget Sync to run now\n";
PHP

docker exec "$CONTAINER" php -l "$LIB/Service/DisplayNotifyService.php" >/dev/null
echo "Menu changes run Widget Sync at the next minute in $CONTAINER."
