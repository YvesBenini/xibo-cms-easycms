#!/bin/sh
# Menu board products say which section they are in, so ONE widget can draw a whole menu.
#
# Studio's brand wall (design "Brand panels", the template easycms_studio_brand_wall,
# xibo/studio/brand-wall.js) draws every section of a shop's menu from one
# "Menu Board: Products" widget whose category is left empty: one data request
# instead of one widget per section. Xibo 4.5 then sends every product of the
# menu, but a product (lib/Widget/DataType/Product.php) carries only its name,
# price, description, availability, allergens, calories, photo and options: not
# its category, so the widget cannot tell the sections apart.
#
# This patch adds three fields to the products a widget receives:
#
#   menuCategoryId     the category's id
#   menuCategory       its name ("Holigram -- Wiet")
#   menuCategoryCode   its code (Studio keeps the sections' order there)
#
# Two files change: lib/Widget/DataType/Product.php (the fields, in the data
# type's definition and in its JSON) and lib/Listener/MenuBoardProviderListener.php
# (fills them in, looking each category up once per request). Product.php goes
# in first: until the listener follows, the fields are simply empty. Nothing
# else reads them, so widgets that show one category are unchanged, and a
# brand wall on a CMS without this patch draws every product in one card.
#
# lib/ is inside the image, not a mounted folder: run this again after every
# CMS upgrade or container re-creation. It is safe to run twice, keeps
# <file>.orig-<date> next to each file it changes, and changes nothing if the
# Xibo code is not what it expects. To undo, copy the .orig files back.
#
#   ssh root@app.myeasycms.com 'sh -s' < xibo/patches/menu-sections.sh
#   sh xibo/patches/menu-sections.sh easycms-dev-cms-web-1     (local dev CMS)
#   XIBO_LIB=/tmp/lib-copy ...: patch a copy of lib/ instead (a dry run)
set -eu
CONTAINER="${1:-xibo-cms-web-1}"
LIB="${XIBO_LIB:-/var/www/cms/lib}"

docker exec -i -e XIBO_LIB="$LIB" "$CONTAINER" php <<'PHP'
<?php
$lib = getenv('XIBO_LIB');
$fail = function (string $why): void { fwrite(STDERR, "menu-sections patch: $why\nNothing was changed.\n"); exit(1); };
$mark = 'easyCMS menu-sections patch';

$files = [
    // 1. Product.php: the three fields, in the definition and in the JSON a widget receives.
    'Product.php' => ['path' => "$lib/Widget/DataType/Product.php", 'swaps' => [
        [
            "    public \$productOptions;\n",
            "    public \$productOptions;\n\n"
            . "    /** @var int|null $mark: the product's category (section) */\n"
            . "    public \$menuCategoryId;\n"
            . "    /** @var string|null $mark */\n"
            . "    public \$menuCategory;\n"
            . "    /** @var string|null $mark */\n"
            . "    public \$menuCategoryCode;\n",
        ],
        [
            "        \$dataType->addField('productOptions', __('Product Options'), 'array');\n",
            "        \$dataType->addField('productOptions', __('Product Options'), 'array');\n"
            . "        // $mark (xibo/patches/menu-sections.sh in the easyCMS repo; edit it there).\n"
            . "        \$dataType->addField('menuCategoryId', __('Category ID'), 'int');\n"
            . "        \$dataType->addField('menuCategory', __('Category'), 'string');\n"
            . "        \$dataType->addField('menuCategoryCode', __('Category Code'), 'string');\n",
        ],
        [
            "            'productOptions' => \$this->productOptions,\n",
            "            'productOptions' => \$this->productOptions,\n"
            . "            'menuCategoryId' => \$this->menuCategoryId, // $mark\n"
            . "            'menuCategory' => \$this->menuCategory,\n"
            . "            'menuCategoryCode' => \$this->menuCategoryCode,\n",
        ],
    ]],
    // 2. The listener: each product gets its category's id, name and code.
    'MenuBoardProviderListener.php' => ['path' => "$lib/Listener/MenuBoardProviderListener.php", 'swaps' => [
        [
            "        \$products = \$this->menuBoardCategoryFactory->getProductData([\$sort], \$filter);\n\n"
            . "        foreach (\$products as \$menuBoardProduct) {\n"
            . "            \$menuBoardProduct->productOptions = \$menuBoardProduct->getOptions();\n"
            . "            \$product = \$menuBoardProduct->toProduct();\n",
            "        \$products = \$this->menuBoardCategoryFactory->getProductData([\$sort], \$filter);\n\n"
            . "        // $mark: begin (xibo/patches/menu-sections.sh in the easyCMS repo; edit it there).\n"
            . "        // Each product says which category it is in, so one widget can draw a whole menu\n"
            . "        // (every category) with its sections. Each category is looked up once.\n"
            . "        \$easycmsSections = [];\n"
            . "        // $mark: end\n\n"
            . "        foreach (\$products as \$menuBoardProduct) {\n"
            . "            \$menuBoardProduct->productOptions = \$menuBoardProduct->getOptions();\n"
            . "            \$product = \$menuBoardProduct->toProduct();\n"
            . "            // $mark: begin\n"
            . "            \$easycmsSectionId = (int)\$menuBoardProduct->menuCategoryId;\n"
            . "            if (!array_key_exists(\$easycmsSectionId, \$easycmsSections)) {\n"
            . "                try {\n"
            . "                    \$easycmsSections[\$easycmsSectionId] = \$this->menuBoardCategoryFactory->getById(\$easycmsSectionId);\n"
            . "                } catch (NotFoundException \$e) {\n"
            . "                    \$easycmsSections[\$easycmsSectionId] = null;\n"
            . "                }\n"
            . "            }\n"
            . "            \$product->menuCategoryId = \$easycmsSectionId;\n"
            . "            \$product->menuCategory = \$easycmsSections[\$easycmsSectionId]?->name;\n"
            . "            \$product->menuCategoryCode = \$easycmsSections[\$easycmsSectionId]?->code;\n"
            . "            // $mark: end\n",
        ],
    ]],
];

// Work everything out first; write only when both files are as expected.
$todo = [];
$report = [];
foreach ($files as $name => $f) {
    $source = @file_get_contents($f['path']);
    if ($source === false) $fail("{$f['path']} is missing.");
    $patched = $source;
    $done = 0;
    foreach ($f['swaps'] as [$old, $new]) {
        if (str_contains($patched, $new)) { $done++; continue; }
        if (substr_count($patched, $old) !== 1) $fail("$name is not the code this patch knows: check this CMS version.");
        $patched = str_replace($old, $new, $patched);
    }
    if ($done && $done < count($f['swaps'])) $fail("$name is partly patched: restore the .orig file and run again.");
    if ($patched === $source) { $report[$name] = 'already patched'; continue; }
    $todo[$name] = [$f['path'], $patched];
    $report[$name] = $name === 'Product.php' ? 'products have menuCategoryId, menuCategory, menuCategoryCode' : 'fills them in';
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

// Product.php first (see the top of this file), then the listener.
foreach (['Product.php', 'MenuBoardProviderListener.php'] as $name) {
    if (!isset($todo[$name])) continue;
    [$path] = $todo[$name];
    $backup = "$path.orig-" . date('Y-m-d');
    if (!file_exists($backup)) copy($path, $backup);
    $tmp = "$path.easycms-new";
    @chmod($tmp, fileperms($path) & 0777);
    @chown($tmp, fileowner($path));
    @chgrp($tmp, filegroup($path));
    rename($tmp, $path);
}

foreach ($report as $name => $line) echo "$name: $line\n";
PHP

docker exec "$CONTAINER" php -l "$LIB/Widget/DataType/Product.php" >/dev/null
docker exec "$CONTAINER" php -l "$LIB/Listener/MenuBoardProviderListener.php" >/dev/null
echo "Menu board products carry their section in $CONTAINER."
