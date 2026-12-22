# Xibo CMS 4.5.1 as easyCMS runs it

This branch, `easycms-4.5.1`, is the complete source of the Xibo CMS that runs
[easyCMS](https://www.myeasycms.com) (app.myeasycms.com) and the white-label
CMSs built on it. It is offered to their users under section 13 of the
GNU Affero General Public License, version 3.

[README.md](README.md) is the short version; this file lists every change in
detail. It starts from Xibo's release tag [`4.5.1`](https://github.com/xibosignage/xibo-cms/tree/4.5.1)
and adds one commit per change. The servers run the official
`ghcr.io/xibosignage/xibo-cms:release-4.5.1` Docker image with these changes
installed into it by the scripts in [`easycms/patches/`](easycms/patches).

## Licence

Xibo is Copyright (C) 2006-2026 Xibo Signage Ltd and Contributors. Our changes
are Copyright (C) 2026 DynamicDigital sp. z o.o., the company behind easyCMS.
Both are free software under the
[GNU Affero General Public License, version 3](LICENSE) or any later version,
WITHOUT ANY WARRANTY.

## The changes

| Commit | Xibo files | Installed by |
|---|---|---|
| XMDS: easyCMS text for a screen that is not connected yet | `lib/Xmds/Soap3.php`, `Soap4.php`, `Soap5.php` | `waiting-message.sh` |
| XMDS: log a refused CMS key, accept it with stray spaces or another case | `lib/Xmds/Soap.php`, `Soap3.php` to `Soap7.php` | `server-key.sh` |
| Player faults: only for users who can see the display | `lib/Controller/PlayerFault.php`, `lib/Dependencies/Controllers.php` | `faults-ownership.sh` |
| XMR: seal player actions without OpenSSL's RC4 when it is unavailable | `lib/XMR/PlayerAction.php` | `xmr-rc4.sh` |
| XMR relay (Xibo's separate `xibo-xmr` 1.3, AGPL-3.0): pace ZeroMQ pushes, one per channel per poll, a poll every second, none next to the heartbeat, so players that read one message per network read get every one | `index.php`, `src/Entity/Queue.php` of the `ghcr.io/xibosignage/xibo-xmr:1.3` image | `xmr-pacing.sh` (the script holds the complete change) |
| OAuth authorize page: return to it after signing in | `frontend/src/routes/index.tsx` | `authorize-login.sh` |
| German: translations missing from 4.5.1's sign-in page | `locale/de.mo`, `locale/easycms/de.po` (new) | `translations.sh` |
| Menu board products say which section they are in | `lib/Widget/DataType/Product.php`, `lib/Listener/MenuBoardProviderListener.php` | `menu-sections.sh` |
| Menu boards: a menu change runs Widget Sync at the next minute (runNow), as DataSets do | `lib/Service/DisplayNotifyService.php` | `menu-sync-now.sh` |
| easyCMS widget types and templates | `custom/modules/` (new) | copied into the custom modules folder, then enabled |

Each commit message explains the change. The PHP files in this branch are
byte for byte the files the servers run (checked against the running
containers).

Three of the changes are installed differently from how they appear here:

- **The sign-in page fix** is a one-word change to the React source
  (`frontend/src/routes/index.tsx`). The servers do not rebuild the front end:
  `authorize-login.sh` makes the same change in the built bundle
  (`web/app/assets/main-<hash>.js`, written as `main-<hash>-easycms.js`, with
  `web/app/.vite/manifest.json` pointing at it). Building this branch's
  `frontend/` gives the same behaviour.
- **The waiting text** in `Soap3-5.php` is easyCMS's own wording. A white-label
  CMS installs the same change with its own wording (the `WAITING` and `ADDED`
  values of `waiting-message.sh`).
- **The German translations** are only installed on CMSs whose language is
  German. `locale/de.mo` here is that merged file as it runs.

## Our widget types and templates

`custom/modules/` holds the widget types and templates easyCMS adds to Xibo,
exactly as the servers run them (Xibo loads custom modules from
`/var/www/cms/custom/modules`, a mounted folder):

- `custom/modules/easycms-*.xml`: 14 widget types (Promotion, Welcome, Opening
  hours, Info bar, Notice, Timetable, Counter, People, Now & next, Directory,
  Menu wall, Sports, QR code, News frame);
- `custom/modules/templates/*.xml`: 8 templates for Xibo's own widgets (menu
  boards, brand panels, the brand wall, food, effects, rooms, weather);
- `custom/modules/assets/`: the fonts they use (SIL Open Font License, the
  licence next to each font), country flags (flag-icons, MIT, see
  `flags/LICENSE-flag-icons.txt`) and weather backgrounds.

Three templates are generated, and their source is in `easycms/src/`:
`easycms-studio-food.xml` from `xibo/templates/build-food.py` (Python 3.12+),
`easycms-studio-rooms.xml` from `xibo/templates/build-rooms.mjs` (Node),
which embeds `xibo/studio/rooms-board.js`, and `easycms-studio-brand-wall.xml`
from `xibo/templates/build-brand-wall.mjs` (Node), which embeds
`xibo/studio/brand-wall.js`. Run them from `easycms/src`; each
writes its XML next to itself, identical to the one in `custom/modules/templates/`.

They are free software under the same licence as Xibo, the GNU Affero
General Public License version 3 or any later version (the fonts and flags
keep their own licences).

## Not in this branch

- The CMS configuration (database, mail, keys), which is not source code.
- The brand pack in the library's `brand/` folder (logo, colours,
  `config.json` with the product name and the About text), which Xibo's
  branding feature reads as configuration.
- Our own programs that talk to the CMS over its HTTP API (easyCMS Studio, the
  website, the shop). They are separate works and are not part of Xibo.

## Xibo 3.3.12

The older easyCMS CMS (cms.myeasycms.com) runs Xibo 3.3.12 with one change, a
custom theme. Its source is the branch
[`easycms-3.3.12`](https://github.com/YvesBenini/xibo-cms-easycms/tree/easycms-3.3.12).

## Contact

info@myeasycms.com

## Rebuilding this branch from Xibo's tag

The scripts in `easycms/patches/` change a running container through
`docker exec`. To apply them to a checkout of Xibo's `4.5.1` tag instead,
put `easycms/bin` first on the PATH: its `docker` runs the same commands
locally, with `/var/www/cms` replaced by the checkout.

```bash
git checkout 4.5.1
PATH=$PWD/easycms/bin:$PATH XIBO_ROOT=$PWD sh easycms/patches/waiting-message.sh x
# then server-key.sh, faults-ownership.sh, xmr-rc4.sh, each the same way
```

This gives the PHP files of this branch byte for byte. (PHP 8 with the
openssl and mbstring extensions is needed; `authorize-login.sh` and
`translations.sh` need the built front end and Composer's `vendor/`, which a
checkout does not have: their results are in this branch as source.)
