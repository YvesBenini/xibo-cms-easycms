<?php
/*
 * Copyright (C) 2024 Xibo Signage Ltd
 *
 * Xibo - Digital Signage - https://xibosignage.com
 *
 * This file is part of Xibo.
 *
 * Xibo is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * any later version.
 *
 * Xibo is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with Xibo.  If not, see <http://www.gnu.org/licenses/>.
 */


namespace Xibo\XMR;

/**
 * An adstract class which implements a Player Action Interface
 * This class should be extended for each different action type
 *
 * When sending it will check that a default QOS/TTL has been configured. It is the responsibility
 * of the extending class to set this on initialisation.
 */
abstract class PlayerAction implements PlayerActionInterface
{
    /** @var string The Action */
    public $action;

    /** @var string Created Date */
    public $createdDt;

    /** @var int TTL */
    public $ttl;

    /** @var int QOS */
    private $qos;

    /** @var string Channel */
    private $channel;

    /** @var string Public Key */
    private $publicKey;

    /** @var bool Should the message be encrypted? */
    private bool $isEncrypted;

    /**
     * Set the identity of this Player Action
     * @param string $channel
     * @param bool $isEncrypted
     * @param string|null $key
     * @return $this
     * @throws \Xibo\XMR\PlayerActionException if the key is invalid
     */
    final public function setIdentity(string $channel, bool $isEncrypted, ?string $key): PlayerActionInterface
    {
        $this->channel = $channel;
        $this->isEncrypted = $isEncrypted;

        if ($isEncrypted) {
            $this->publicKey = openssl_get_publickey($key);
            if (!$this->publicKey) {
                throw new PlayerActionException('Invalid Public Key');
            }
        }

        return $this;
    }

    /**
     * Set the message TTL
     * @param int $ttl
     * @return $this
     */
    final public function setTtl(int $ttl = 120): PlayerAction
    {
        $this->ttl = $ttl;
        return $this;
    }

    /**
     * Set the message QOS
     * @param int $qos
     * @return $this
     */
    final public function setQos(int $qos = 1): PlayerAction
    {
        $this->qos = $qos;
        return $this;
    }

    /**
     * Serialize this object to its JSON representation
     * @param array $include
     * @return string
     */
    final public function serializeToJson(array $include = []): string
    {
        $include = array_merge(['action', 'createdDt', 'ttl'], $include);

        $json = [];
        foreach (get_object_vars($this) as $key => $value) {
            if (in_array($key, $include)) {
                $json[$key] = $value;
            }
        }
        return json_encode($json);
    }

    /**
     * Return the encrypted message and keys
     * @return array
     * @throws PlayerActionException
     */
    private function getEncryptedMessage(): array
    {
        $message = null;

        // easyCMS xmr-rc4 patch: begin (xibo/patches/xmr-rc4.sh in the easyCMS repo; edit it there).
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
        // easyCMS xmr-rc4 patch: end

        return [
            'key' => base64_encode($eKeys[0]),
            'message' => base64_encode($message)
        ];
    }

    /**
     * easyCMS xmr-rc4 patch: what openssl_seal($data, ..., [$publicKey], 'RC4') returns, without OpenSSL's RC4.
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

    /** easyCMS xmr-rc4 patch: RC4 (ARCFOUR), the same function encrypts and decrypts. */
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

    /**
     * Finalise the message to be sent
     * @throws \Xibo\XMR\PlayerActionException
     */
    final public function finaliseMessage(): array
    {
        // Set the message create date
        $this->createdDt = date('c');

        // Set the TTL if not already set
        if (empty($this->ttl)) {
            $this->setTtl();
        }

        // Set the QOS if not already set
        if (empty($this->qos)) {
            $this->setQos();
        }

        // Envelope our message
        $message = [
            'channel' => $this->channel,
            'qos' => $this->qos,
        ];

        // Encrypt the message if needed.
        if ($this->isEncrypted) {
            $encrypted = $this->getEncryptedMessage();
            $message['message'] = $encrypted['message'];
            $message['key'] = $encrypted['key'];
            $message['isWebSocket'] = false;
        } else {
            $message['message'] = $this->getMessage();
            $message['key'] = 'none';
            $message['isWebSocket'] = true;
        }

        return $message;
    }
}
