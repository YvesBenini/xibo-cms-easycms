#!/bin/sh
# Push to Samsung, LG and older players: seal XMR messages without OpenSSL's RC4.
#
# The CMS pushes actions (Collect Now, "a layout was published", screenshot,
# change layout...) to players over XMR. Players that use the old ZeroMQ XMR
# (Samsung Tizen, LG webOS, Android below R408, Windows below R407: see
# XmrClientTrait::isWebSocketXmrSupported) get each message sealed for them:
# PlayerAction::getEncryptedMessage calls openssl_seal(..., 'RC4'). The 4.5.1
# image has PHP 8.4 on OpenSSL 3, where RC4 lives in the "legacy" provider,
# which the image does not load. openssl_seal returns false, Xibo throws
# "Cannot seal message", and the push never leaves the CMS. The Log page shows
# "Player action connection failed. E = Cannot seal message" for every
# publish, Collect Now and screenshot request aimed at those players. They only
# learn about changes at their next collection, and Collect Now does nothing.
#
# The players cannot take another cipher: the Tizen R417 player unwraps the key
# with RSA PKCS#1 v1.5 and decrypts the message with its own RC4. So this patch
# keeps the format and only changes who does the RC4. getEncryptedMessage
# still tries openssl_seal first (an OpenSSL that has RC4 is used as before);
# when that fails, it seals the same way openssl_seal does: a random 16-byte
# key, encrypted with the display's public key (PKCS#1 v1.5), and RC4 over the
# message in PHP. The result is the {key, message} pair openssl_seal gives.
#
# Turning on the legacy provider in the container's openssl.cnf would also work
# but needs an Apache restart, and enables every legacy cipher for the whole
# CMS. This changes one method.
#
# lib/ is inside the image, not a mounted folder: run this again after every
# CMS upgrade or container re-creation. It is safe to run twice, keeps
# PlayerAction.php.orig-<date> next to the file it changes, and changes nothing
# if the Xibo code is not what it expects. Opcache picks the new file up within
# 2 seconds (validate_timestamps): no restart. To undo, copy the .orig file back.
#
#   ssh root@app.myeasycms.com 'sh -s' < xibo/patches/xmr-rc4.sh
#   sh xibo/patches/xmr-rc4.sh easycms-dev-cms-web-1     (local dev CMS)
#   sh xibo/patches/tests/xmr-rc4-test.sh                (dry run, no CMS)
#   XIBO_PLAYER_ACTION=/tmp/copy.php ...: patch a copy (a dry run)
set -eu
CONTAINER="${1:-xibo-cms-web-1}"
# XIBO_PLAYER_ACTION: another copy of PlayerAction.php, for a dry run.
TARGET="${XIBO_PLAYER_ACTION:-/var/www/cms/lib/XMR/PlayerAction.php}"
# --local: run the PHP on this machine, against XIBO_PLAYER_ACTION (the dry-run test).
LOCAL=0
if [ "$CONTAINER" = "--local" ]; then
  LOCAL=1
  [ -n "${XIBO_PLAYER_ACTION:-}" ] || { echo "xmr-rc4 patch: --local needs XIBO_PLAYER_ACTION." >&2; exit 1; }
fi

run_php() {
  if [ "$LOCAL" = 1 ]; then
    XIBO_PLAYER_ACTION="$TARGET" php
  else
    docker exec -i -e XIBO_PLAYER_ACTION="$TARGET" "$CONTAINER" php
  fi
}

# The patcher is a quoted heredoc so the PHP below is written as PHP, not as shell.
run_php <<'PHP'
<?php
$path = getenv('XIBO_PLAYER_ACTION');
$fail = function (string $why): void { fwrite(STDERR, "xmr-rc4 patch: $why\nNothing was changed.\n"); exit(1); };
$mark = 'easyCMS xmr-rc4 patch';

$source = @file_get_contents($path);
if ($source === false) $fail("$path is missing.");

// Exact 4.5.1 text of getEncryptedMessage, and what replaces it.
$old = <<<'OLD'
    private function getEncryptedMessage(): array
    {
        $message = null;

        $seal = openssl_seal($this->getMessage(), $message, $eKeys, [$this->publicKey], 'RC4');
        if (!$seal) {
            throw new PlayerActionException('Cannot seal message');
        }

        return [
            'key' => base64_encode($eKeys[0]),
            'message' => base64_encode($message)
        ];
    }

OLD;

$new = <<<'NEW'
    private function getEncryptedMessage(): array
    {
        $message = null;

        // __MARK__: begin (xibo/patches/xmr-rc4.sh in the easyCMS repo; edit it there).
        // OpenSSL 3 has RC4 only in its legacy provider, which this image does not load, so
        // openssl_seal fails. The players only read RC4: seal the same way by hand instead.
        $seal = @openssl_seal($this->getMessage(), $message, $eKeys, [$this->publicKey], 'RC4');
        if (!$seal) {
            $sealed = self::easycmsSealRc4($this->getMessage(), $this->publicKey);
            if ($sealed === null) {
                throw new PlayerActionException('Cannot seal message');
            }
            [$message, $eKeys] = $sealed;
        }
        // __MARK__: end

        return [
            'key' => base64_encode($eKeys[0]),
            'message' => base64_encode($message)
        ];
    }

    /**
     * __MARK__: what openssl_seal($data, ..., [$publicKey], 'RC4') returns, without OpenSSL's RC4.
     * A random 16-byte key (RC4's key length in OpenSSL), encrypted with the public key using
     * PKCS#1 v1.5 padding (what EVP_SealInit uses for RSA), and RC4 over the data with that key.
     * @return array|null [sealed data, [encrypted key]], or null if the key cannot be encrypted
     */
    private static function easycmsSealRc4(string $data, $publicKey): ?array
    {
        $key = random_bytes(16);
        if (!openssl_public_encrypt($key, $encryptedKey, $publicKey, OPENSSL_PKCS1_PADDING)) {
            return null;
        }
        return [self::easycmsRc4($key, $data), [$encryptedKey]];
    }

    /** __MARK__: RC4 (ARCFOUR), the same function encrypts and decrypts. */
    private static function easycmsRc4(string $key, string $data): string
    {
        $s = range(0, 255);
        $keyLength = strlen($key);
        for ($i = 0, $j = 0; $i < 256; $i++) {
            $j = ($j + $s[$i] + ord($key[$i % $keyLength])) & 255;
            [$s[$i], $s[$j]] = [$s[$j], $s[$i]];
        }
        $out = '';
        $length = strlen($data);
        for ($n = 0, $i = 0, $j = 0; $n < $length; $n++) {
            $i = ($i + 1) & 255;
            $j = ($j + $s[$i]) & 255;
            [$s[$i], $s[$j]] = [$s[$j], $s[$i]];
            $out .= $data[$n] ^ chr($s[($s[$i] + $s[$j]) & 255]);
        }
        return $out;
    }

NEW;
$new = str_replace('__MARK__', $mark, $new);

if (str_contains($source, $new)) {
    echo "PlayerAction.php: already patched\n";
    exit(0);
}
if (str_contains($source, $mark)) $fail('PlayerAction.php has an older or edited copy of this patch: restore the .orig file and run again.');
if (substr_count($source, $old) !== 1) $fail('PlayerAction.php is not the code this patch knows: check this CMS version.');
$patched = str_replace($old, $new, $source);

// The new file must parse before it goes in.
$tmp = "$path.easycms-new";
file_put_contents($tmp, $patched);
exec('php -l ' . escapeshellarg($tmp) . ' 2>&1', $out, $code);
if ($code !== 0) {
    @unlink($tmp);
    $fail("the patched PlayerAction.php does not parse:\n" . implode("\n", $out));
}

$backup = "$path.orig-" . date('Y-m-d');
if (!file_exists($backup)) copy($path, $backup);
chmod($tmp, fileperms($path) & 0777);
// Inside the container the patch runs as root and must keep www-data's
// ownership. A --local dry run is the same user as the copy, so this is a no-op.
if (fileowner($tmp) !== fileowner($path) && !@chown($tmp, fileowner($path))) {
    @unlink($tmp);
    $fail('could not set the owner of the patched file.');
}
if (filegroup($tmp) !== filegroup($path) && !@chgrp($tmp, filegroup($path))) {
    @unlink($tmp);
    $fail('could not set the group of the patched file.');
}
rename($tmp, $path);

echo "PlayerAction.php: XMR messages are sealed with RC4 in PHP when OpenSSL has no RC4\n";
PHP

# Check it in place: the file parses, and a message sealed by the patched class
# opens again with the private key (RSA PKCS#1 v1.5, then RC4), as a player does.
run_php <<'PHP'
<?php
$path = getenv('XIBO_PLAYER_ACTION');
$fail = function (string $why): void { fwrite(STDERR, "xmr-rc4 check: $why\n"); exit(1); };
$src = file_get_contents($path);
if (!str_contains($src, 'easyCMS xmr-rc4 patch: begin')) $fail('the patch marker is missing.');

// Load the patched class on its own, under another namespace, next to stand-ins for
// the two Xibo types it needs. Nothing of the running CMS is loaded or touched.
$code = preg_replace('/^<\?php/', '', $src);
$code = str_replace('namespace Xibo\XMR;', 'namespace EasycmsXmrRc4Check;', $code);
eval('namespace EasycmsXmrRc4Check; interface PlayerActionInterface {} class PlayerActionException extends \Exception {}');
eval($code);
eval('namespace EasycmsXmrRc4Check; class CheckAction extends PlayerAction { public function getMessage(): string { $this->action = "collectNow"; return $this->serializeToJson(); } }');

$pair = openssl_pkey_new(['private_key_bits' => 1024, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
$public = openssl_pkey_get_details($pair)['key'];
$action = new \EasycmsXmrRc4Check\CheckAction();
$action->setIdentity('check-channel', true, $public);
$sent = $action->finaliseMessage();
if (($sent['key'] ?? '') === 'none' || empty($sent['message'])) $fail('no sealed message came out.');

// Open it like the Tizen player: RSA without padding, then strip PKCS#1 v1.5 type 2 by hand
// (PHP 8.4 refuses PKCS#1 v1.5 decryption), then RC4.
openssl_private_decrypt(base64_decode($sent['key']), $block, $pair, OPENSSL_NO_PADDING) || $fail('the key did not decrypt.');
if (ord($block[0]) !== 0 || ord($block[1]) !== 2 || ($zero = strpos($block, "\0", 2)) === false) $fail('the key is not PKCS#1 v1.5 padded.');
$key = substr($block, $zero + 1);
if (strlen($key) !== 16) $fail('the key is ' . strlen($key) . ' bytes, not 16.');
$rc4 = new \ReflectionMethod(\EasycmsXmrRc4Check\PlayerAction::class, 'easycmsRc4');
$plain = $rc4->invoke(null, $key, base64_decode($sent['message']));
$json = json_decode($plain, true);
if (($json['action'] ?? null) !== 'collectNow') $fail("the message did not open: " . substr($plain, 0, 80));
echo "Checked: a sealed collectNow opens with the private key (PKCS#1 v1.5 + RC4).\n";
PHP

if [ "$LOCAL" = 1 ]; then
  echo "XMR seal patched in $TARGET."
else
  echo "XMR seal patched in $CONTAINER."
fi
