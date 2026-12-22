#!/bin/sh
# Push to Samsung and LG players: pace XMR's ZeroMQ messages so the players read every one.
#
# Samsung Tizen and LG webOS players (Xibo's R417 player for both, client types sssp and lg)
# receive pushes (Collect Now, data updates, "a layout was published"...) over the old ZeroMQ
# XMR. Their ZeroMQ client is Xibo's own JavaScript (lib/ZmqClient.js in the player): it takes
# ONE message from each network read and throws the rest of that read away (frameBodyDecoder
# sets dataBuffer = []). When a message is cut across two reads, the second half is then parsed
# as if it were a new message, and its "key" is random text: the player logs "Could not decrypt
# message with private key <hex>" and drops it.
#
# The XMR relay (xibo-xmr 1.3, container xibo-cms-xmr-1) sends its queue in bursts: every
# queuePoll seconds (5) up to queueSize messages (10) back to back, and every 30 seconds a
# heartbeat to every channel, often in the same instant. Xibo's Widget Sync sends one
# dataUpdate per widget per screen, so a menu with 40 product widgets is 40 messages to one
# screen, 10 at a time. Those 10 reach the player in one or two reads: it opens one, loses the
# rest, and logs a decrypt error for the cut one. Measured with the player's own code (its
# xmrclient.js and ZmqClient.js over TCP, its own RSA and RC4): 3 of 40 messages arrive in
# bursts of 10; all 40 arrive one second apart.
#
# The players cannot be changed (Xibo's signed builds), so the relay paces them:
#   - at most one ZeroMQ message per channel per poll;
#   - a poll every second (queuePoll above 1 is lowered to 1), so a 40-widget burst is out in
#     40 seconds, inside the messages' 120-second lifetime, which the player checks;
#   - no ZeroMQ message within half a second of the heartbeat, which goes to every channel,
#     and the other way round.
# WebSocket players (Android R408+, Windows R407+, Linux, ChromeOS) are not paced: one message
# per WebSocket frame reaches them whole. They only gain the shorter poll.
#
# This changes two files of the xibo-xmr image: index.php (the queue processor and heartbeat)
# and src/Entity/Queue.php (a getItemWhere next to getItem). They are inside the image, not
# mounted: run this again after every XMR upgrade or container re-creation (docker restart
# keeps them). The relay is a long-running PHP process, so the container is restarted after
# patching. Any relay restart (this one, an upgrade, a reboot) does this to the screens:
#   - messages queued at that moment are lost (screens still collect on their own schedule);
#   - WebSocket players (newer Android and Windows) reconnect at once but the relay refuses
#     them ("onMessage: Invalid key" in its log) until the CMS sends its key again, which
#     Regular Maintenance does every 5 minutes: up to 5 minutes without pushes;
#   - Samsung and LG players (R417, ZeroMQ) reconnect only at a later check-in: their own
#     retry after 70 quiet seconds calls connect without the address and fails, so the next
#     RegisterDisplay that finds the address "changed" reconnects them. On 22 Dec 2026 one of
#     two Upstairs Samsungs had still not reconnected after three check-ins; restarting the
#     player app (or a power cycle) reconnects it.
# It is safe to run twice (no restart then), keeps <file>.orig-<date> next to each file it
# changes, and changes nothing if the code is not what it expects.
# To undo: copy both .orig files back and restart the container.
#
#   ssh root@app.myeasycms.com 'sh -s' < xibo/patches/xmr-pacing.sh
#   sh xibo/patches/xmr-pacing.sh easycms-dev-cms-xmr-1        (local dev CMS)
#   sh xibo/patches/tests/xmr-pacing-test.sh                    (dry run on copies, no XMR)
#   XMR_ROOT=/tmp/xmr-copy sh xibo/patches/xmr-pacing.sh --local  (patch a copy: a dry run)
#   docker logs --since 10s xibo-cms-xmr-1 2>&1 | sh xibo/patches/xmr-pacing.sh --check-log
#                                              (the after-restart check alone, changes nothing)
set -eu

# Reads the relay's log from just after the restart (stdin) and fails on real errors.
# "onMessage: Invalid key" is expected there and is not one: the relay keeps the CMS key that
# WebSocket players sign in with only in memory, so after any restart it refuses them until
# the CMS sends the key again (Regular Maintenance, assertXmrKey, every 5 minutes). Those
# players get their pushes again from then on; nothing needs doing.
check_restart_log() {
  log=$(cat)
  real=$(printf '%s\n' "$log" | grep 'xmr.ERROR\|PHP Fatal\|PHP Parse' | grep -v 'onMessage: Invalid key' || true)
  if [ -n "$real" ]; then
    echo "xmr-pacing patch: the relay logged errors after the restart:" >&2
    printf '%s\n' "$real" >&2
    return 1
  fi
  if printf '%s\n' "$log" | grep -q 'onMessage: Invalid key'; then
    echo "Newer players (WebSocket) cannot sign in to the relay until the CMS sends its key again"
    echo "(Regular Maintenance, within 5 minutes); expected after a restart."
  fi
  return 0
}

if [ "${1:-}" = "--check-log" ]; then
  check_restart_log
  exit $?
fi

CONTAINER="${1:-xibo-cms-xmr-1}"
# XMR_ROOT: the folder holding index.php and src/Entity/Queue.php.
ROOT="${XMR_ROOT:-/opt/xmr}"
LOCAL=0
if [ "$CONTAINER" = "--local" ]; then
  LOCAL=1
  [ -n "${XMR_ROOT:-}" ] || { echo "xmr-pacing patch: --local needs XMR_ROOT." >&2; exit 1; }
fi

run_php() {
  if [ "$LOCAL" = 1 ]; then
    XMR_ROOT="$ROOT" php
  else
    docker exec -i -e XMR_ROOT="$ROOT" "$CONTAINER" php
  fi
}

# The patcher is a quoted heredoc so the PHP below is written as PHP, not as shell. Its report
# goes to a file (a heredoc inside $(...) trips older shells).
REPORT=$(mktemp)
trap 'rm -f "$REPORT"' EXIT
run_php > "$REPORT" <<'PHP'
<?php
$root = rtrim(getenv('XMR_ROOT'), '/');
$fail = function (string $why): void { fwrite(STDERR, "xmr-pacing patch: $why\nNothing was changed.\n"); exit(1); };
$mark = 'easyCMS xmr-pacing patch';

// [file, exact text in xibo-xmr 1.3, its replacement]
$edits = [];

$edits[] = ['src/Entity/Queue.php', <<<'OLD'
    public function getItem(): Message
    {
        $this->stats['messageCounters']['sent']++;

        return array_pop($this->queue);
    }

OLD, <<<'NEW'
    public function getItem(): Message
    {
        $this->stats['messageCounters']['sent']++;

        return array_pop($this->queue);
    }

    /**
     * __MARK__: the next message, in getItem's order, that $mayGo accepts, taken off the
     * queue; null when no message may go (the others stay queued, in their order).
     * @param callable $mayGo function (Message $message): bool
     */
    public function getItemWhere(callable $mayGo): ?Message
    {
        for ($i = count($this->queue) - 1; $i >= 0; $i--) {
            if ($mayGo($this->queue[$i])) {
                $message = $this->queue[$i];
                array_splice($this->queue, $i, 1);
                $this->stats['messageCounters']['sent']++;
                return $message;
            }
        }
        return null;
    }

NEW];

$edits[] = ['index.php', <<<'OLD'
$queuePoll = $config->queuePoll ?? 5;

OLD, <<<'NEW'
$queuePoll = $config->queuePoll ?? 5;
// __MARK__: poll at least every second (see the queue processor below).
$queuePoll = min((float)$queuePoll, 1.0);

NEW];

$edits[] = ['index.php', <<<'OLD'
    // Queue Processor
    // ---------------
    $log->debug('Adding a queue processor for every ' . $queuePoll . ' seconds');
    $loop->addPeriodicTimer($queuePoll, function() use ($log, $messagingServer, $relay, $publisher, $messageQueue, $queueSize) {
        // Is there work to be done
        if ($messageQueue->hasItems()) {
            $log->debug('Queue Poll - work to be done.');

            $messageQueue->sortQueue();

            $log->debug('Queue Poll - message queue sorted');

            // Send up to X messages.
            for ($i = 0; $i < $queueSize; $i++) {
                if ($i > $messageQueue->queueSize()) {
                    $log->debug('Queue Poll - queue size reached');
                    break;
                }

                // Pop an element
                $msg = $messageQueue->getItem();

OLD, <<<'NEW'
    // Queue Processor
    // ---------------
    // __MARK__: begin (xibo/patches/xmr-pacing.sh in the easyCMS repo; edit it there).
    // Samsung and LG players (Xibo's JavaScript ZeroMQ client) take one message per network
    // read and drop the rest of it, so ZeroMQ messages are paced: one per channel per poll, and
    // none within $easycmsZmqGap seconds of the heartbeat (which goes to every channel).
    $easycmsZmqGap = 0.5;
    $easycmsZmqSentAt = 0.0;
    $easycmsZmqHeartbeatAt = 0.0;
    $easycmsIsZmq = function ($msg) use ($relay, $publisher): bool {
        return !$msg->isWebSocket && !$relay->isRelayOld() && $publisher !== null;
    };
    // __MARK__: end
    $log->debug('Adding a queue processor for every ' . $queuePoll . ' seconds');
    $loop->addPeriodicTimer($queuePoll, function() use ($log, $messagingServer, $relay, $publisher, $messageQueue, $queueSize, $easycmsZmqGap, &$easycmsZmqSentAt, &$easycmsZmqHeartbeatAt, $easycmsIsZmq) {
        // Is there work to be done
        if ($messageQueue->hasItems()) {
            $log->debug('Queue Poll - work to be done.');

            $messageQueue->sortQueue();

            $log->debug('Queue Poll - message queue sorted');

            // __MARK__: the channels that had a ZeroMQ message in this poll.
            $zmqChannels = [];
            $zmqHold = microtime(true) - $easycmsZmqHeartbeatAt < $easycmsZmqGap;

            // Send up to X messages.
            for ($i = 0; $i < $queueSize; $i++) {
                // Pop an element (__MARK__: the next one that may go now)
                $msg = $messageQueue->getItemWhere(function ($msg) use ($easycmsIsZmq, &$zmqChannels, $zmqHold): bool {
                    return !$easycmsIsZmq($msg) || (!$zmqHold && !isset($zmqChannels[$msg->channel]));
                });
                if ($msg === null) {
                    $log->debug('Queue Poll - nothing more may go in this poll');
                    break;
                }

NEW];

$edits[] = ['index.php', <<<'OLD'
                } else if ($publisher !== null) {
                    $publisher->sendmulti([$msg->channel, $msg->key, $msg->message], \ZMQ::MODE_DONTWAIT);
                } else {

OLD, <<<'NEW'
                } else if ($publisher !== null) {
                    $publisher->sendmulti([$msg->channel, $msg->key, $msg->message], \ZMQ::MODE_DONTWAIT);
                    // __MARK__
                    $zmqChannels[$msg->channel] = true;
                    $easycmsZmqSentAt = microtime(true);
                } else {

NEW];

$edits[] = ['index.php', <<<'OLD'
    // Periodic updater
    $loop->addPeriodicTimer(30, function() use ($log, $messagingServer, $publisher) {
        $log->debug('Heartbeat...');

        // Send to all connected WS clients
        $messagingServer->heartbeat();

        // Send to PUB queue
        $publisher?->sendmulti(["H", "", ""], \ZMQ::MODE_DONTWAIT);
    });

OLD, <<<'NEW'
    // Periodic updater
    $loop->addPeriodicTimer(30, function() use ($log, $messagingServer, $publisher, $loop, $easycmsZmqGap, &$easycmsZmqSentAt, &$easycmsZmqHeartbeatAt) {
        // (__MARK__: $loop and the pacing state are passed in for the heartbeat below.)
        $log->debug('Heartbeat...');

        // Send to all connected WS clients
        $messagingServer->heartbeat();

        // Send to PUB queue (__MARK__: not within $easycmsZmqGap seconds of a ZeroMQ message)
        if ($publisher !== null) {
            $sendHeartbeat = function () use (&$sendHeartbeat, $publisher, $loop, $easycmsZmqGap, &$easycmsZmqSentAt, &$easycmsZmqHeartbeatAt) {
                $wait = $easycmsZmqGap - (microtime(true) - $easycmsZmqSentAt);
                if ($wait > 0) {
                    $loop->addTimer($wait, $sendHeartbeat);
                    return;
                }
                $publisher->sendmulti(["H", "", ""], \ZMQ::MODE_DONTWAIT);
                $easycmsZmqHeartbeatAt = microtime(true);
            };
            $sendHeartbeat();
        }
    });

NEW];

// Apply all edits in memory first; write nothing unless every one applies.
$files = [];
foreach ($edits as [$file, $old, $new]) {
    $path = "$root/$file";
    if (!isset($files[$file])) {
        $source = @file_get_contents($path);
        if ($source === false) $fail("$path is missing.");
        $files[$file] = ['path' => $path, 'source' => $source, 'patched' => $source];
    }
}
$state = [];
foreach ($files as $file => $f) {
    $state[$file] = str_contains($f['source'], $mark) ? 'marked' : 'plain';
}
foreach ($edits as [$file, $old, $new]) {
    $new = str_replace('__MARK__', $mark, $new);
    if ($state[$file] === 'marked') {
        if (!str_contains($files[$file]['source'], $new)) {
            $fail("$file has an older or edited copy of this patch: restore its .orig file and run again.");
        }
        continue;
    }
    if (substr_count($files[$file]['patched'], $old) !== 1) {
        $fail("$file is not the code this patch knows: check this XMR version (written for xibo-xmr 1.3).");
    }
    $files[$file]['patched'] = str_replace($old, $new, $files[$file]['patched']);
}

$changed = 0;
foreach ($files as $file => $f) {
    if ($f['patched'] === $f['source']) {
        echo "$file: already patched\n";
        continue;
    }
    // The new file must parse before it goes in.
    $tmp = $f['path'] . '.easycms-new';
    file_put_contents($tmp, $f['patched']);
    exec('php -l ' . escapeshellarg($tmp) . ' 2>&1', $out, $code);
    if ($code !== 0) {
        @unlink($tmp);
        $fail("the patched $file does not parse:\n" . implode("\n", $out));
    }
    $files[$file]['tmp'] = $tmp;
}
foreach ($files as $file => $f) {
    if (empty($f['tmp'])) continue;
    $path = $f['path'];
    $backup = "$path.orig-" . date('Y-m-d');
    if (!file_exists($backup)) copy($path, $backup);
    chmod($f['tmp'], fileperms($path) & 0777);
    // Keep the owner and group: the relay runs as nobody and must still read the file.
    if (fileowner($f['tmp']) !== fileowner($path)) @chown($f['tmp'], fileowner($path));
    if (filegroup($f['tmp']) !== filegroup($path)) @chgrp($f['tmp'], filegroup($path));
    rename($f['tmp'], $path);
    $changed++;
    echo "$file: patched\n";
}
echo $changed ? "CHANGED\n" : "UNCHANGED\n";
PHP
grep -v '^\(UN\)\{0,1\}CHANGED$' "$REPORT" || true

if [ "$LOCAL" = 1 ]; then
  echo "XMR pacing patched in $ROOT."
  exit 0
fi

# The relay reads its code once, at start: restart it when something changed.
if grep -q '^CHANGED$' "$REPORT"; then
  echo "Restarting $CONTAINER (push connections drop for a few seconds and reconnect)..."
  docker restart "$CONTAINER" >/dev/null
  sleep 5
  [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER")" = true ] || {
    echo "xmr-pacing patch: $CONTAINER is not running after the restart. Undo: copy the .orig files back and restart it." >&2
    docker logs --tail 20 "$CONTAINER" >&2
    exit 1
  }
  docker logs --since 10s "$CONTAINER" > "$REPORT" 2>&1 || true
  check_restart_log < "$REPORT" || exit 1
fi
echo "XMR pacing patched in $CONTAINER."
