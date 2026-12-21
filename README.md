# easyCMS: the source of the Xibo CMS we run

[easyCMS](https://www.myeasycms.com) is digital signage software: design what your screens show
in the browser, schedule it, and manage it from your phone, with a licence you pay once. It is
made by DynamicDigital and runs on [Xibo](https://xibosignage.com), the open-source digital
signage CMS.

This repository is the complete source code of the Xibo CMS that runs easyCMS
(app.myeasycms.com) and the white-label CMSs built on it, with our changes. Xibo is licensed
under the GNU Affero General Public License, so every user of those CMSs may read, download and
reuse this code. The CMS's About dialog links here.

- **Website:** [www.myeasycms.com](https://www.myeasycms.com)
- **The version that runs:** branch [`easycms-4.5.1`](https://github.com/YvesBenini/xibo-cms-easycms/tree/easycms-4.5.1), Xibo 4.5.1 plus our changes
- **The older CMS** (cms.myeasycms.com): branch [`easycms-3.3.12`](https://github.com/YvesBenini/xibo-cms-easycms/tree/easycms-3.3.12), Xibo 3.3.12 with our theme
- **Every change in detail:** [EASYCMS.md](EASYCMS.md)
- **Xibo itself:** [xibosignage/xibo-cms](https://github.com/xibosignage/xibo-cms) and [Xibo's README](README.xibo.md)

## What we change

The servers run Xibo's official Docker image, `ghcr.io/xibosignage/xibo-cms:release-4.5.1`.
We add the following, one commit each on top of Xibo's `4.5.1` tag:

| Change | Why |
|---|---|
| The text a screen shows before it is connected | Tells the customer what to do next, in easyCMS's words |
| Players' CMS key: a refused key is logged; stray spaces or another case are accepted | A key typed on a remote control often has a stray space |
| Player faults are shown only to users who can see the display | Each customer sees only their own screens |
| Commands to Samsung and LG players work where OpenSSL has no RC4 | Those players can only read RC4; Xibo 4.5.2 fixes this too |
| After signing in, you return to the page that connects an app (OAuth) | Connecting an app works on the first try |
| German translations missing from the sign-in page | For German-speaking CMSs |
| Menu board products say which section they are in | A whole shop menu fits in one widget, so the screen shows it at once |
| 14 widget types and 8 templates (`custom/modules/`) | easyCMS's own designs: promotions, menus, opening hours, rooms and more |

The scripts that install each change on a running server are in
[`easycms/patches/`](easycms/patches). [EASYCMS.md](EASYCMS.md) lists the files of each change and
how to rebuild this branch from Xibo's tag.

## Licence

Xibo is Copyright © 2006–2026 Xibo Signage Ltd and contributors. Our changes are Copyright ©
2026 DynamicDigital sp. z o.o. Both are free software: you may use, change and share them under
the [GNU Affero General Public License](LICENSE), version 3 or any later version. They come
WITHOUT ANY WARRANTY. The fonts and country flags in `custom/modules/assets/` keep their own
licences, which are next to them.

## Contact

[info@myeasycms.com](mailto:info@myeasycms.com). For Xibo itself, see
[xibosignage.com](https://xibosignage.com) and Xibo's
[community forum](https://community.xibo.org.uk).
