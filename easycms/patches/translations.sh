#!/bin/sh
# Our own translations on top of Xibo's: xibo/translations/<lang>.po merged
# into locale/<lang>.mo in the CMS container.
#
# Xibo 4.5.1's German leaves the sign-in page half English ("Enter username",
# "Enter password", "Forgot Password?"...): those strings are new in its React
# sign-in page and not in de.mo yet. The .po holds what is missing; this script
# merges it with the gettext library Xibo already ships (vendor/gettext) and
# writes the .mo back. Our entries win over Xibo's.
#
# locale/ is inside the image, not a mounted folder: run this again after every
# CMS upgrade or container re-creation (deploy.sh <slug> settings does). It is
# safe to run twice: the first run keeps Xibo's file as <lang>.mo.xibo and
# every run merges from that, never from an already merged file. Nothing needs
# restarting: Xibo reads the .mo on every request.
#
# The .po must be in the container first, at custom/translations/<lang>.po
# (/opt/xibo/shared/cms/custom is mounted there):
#   sh -s xibo-cms-web-1 de < xibo/patches/translations.sh
set -eu
CONTAINER="${1:-xibo-cms-web-1}"
LANG_CODE="${2:?language, e.g. de}"
case "$LANG_CODE" in *[!a-zA-Z_]*) echo "bad language: $LANG_CODE" >&2; exit 1 ;; esac

docker exec -i -e LANG_CODE="$LANG_CODE" "$CONTAINER" php <<'PHP'
<?php
require '/var/www/cms/vendor/autoload.php';
use Gettext\Loader\MoLoader;
use Gettext\Loader\PoLoader;
use Gettext\Generator\MoGenerator;

$lang = getenv('LANG_CODE');
$mo = "/var/www/cms/locale/$lang.mo";
$orig = "$mo.xibo";
$po = "/var/www/cms/custom/translations/$lang.po";
if (!is_file($po)) { fwrite(STDERR, "no $po\n"); exit(1); }
if (!is_file($mo) && !is_file($orig)) { fwrite(STDERR, "Xibo has no $lang.mo\n"); exit(1); }
if (!is_file($orig)) { copy($mo, $orig); }

$translations = (new MoLoader())->loadFile($orig);
$ours = (new PoLoader())->loadFile($po);
$n = 0;
foreach ($ours as $t) {
    if ($t->getOriginal() === '' || !$t->isTranslated()) continue;
    $found = $translations->find($t->getContext(), $t->getOriginal());
    if ($found) {
        $found->translate($t->getTranslation());
    } else {
        $translations->add($t);
    }
    $n++;
}
$tmp = "$mo.tmp";
(new MoGenerator())->generateFile($translations, $tmp);
rename($tmp, $mo);
@chown($mo, 'www-data');

// Read it back the way Xibo does, and check each of ours.
$check = (new MoLoader())->loadFile($mo);
$bad = 0;
foreach ($ours as $t) {
    if ($t->getOriginal() === '' || !$t->isTranslated()) continue;
    $f = $check->find($t->getContext(), $t->getOriginal());
    if (!$f || $f->getTranslation() !== $t->getTranslation()) { fwrite(STDERR, "not in $lang.mo: {$t->getOriginal()}\n"); $bad++; }
}
if ($bad) exit(1);
echo "$n translations merged into locale/$lang.mo.\n";
PHP
