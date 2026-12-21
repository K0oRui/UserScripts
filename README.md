# UserScripts

Userscripts for Steam, SteamDB, PCGamingWiki and CS.RIN.RU. They install in Tampermonkey, Violentmonkey and ScriptCat.

## Install

1. Install a userscript manager: Tampermonkey, Violentmonkey or ScriptCat.
2. Click a script's Install button below. The manager opens the script and asks you to confirm.

The manager checks the same address for updates, so a new version reaches you without reinstalling. The first time a script requests another site, the manager asks you to allow it: RINLink talks to `cs.rin.ru`, and SteamDB Emu Tools downloads achievement icons from `cdn.steamstatic.com`.

## RINLink

[![Install RINLink](https://img.shields.io/badge/Install-RINLink-2ea44f?style=for-the-badge)](https://github.com/K0oRui/UserScripts/raw/refs/heads/master/dist/rinlink.user.js)

Adds a CS.RIN.RU topic link to Steam store pages, SteamDB app pages and PCGamingWiki articles. RINLink searches cs.rin.ru for the topic that matches the game and points the link at it. A result is cached for 24 hours. When nothing matches, a banner offers to create a topic or search the forum by hand.

The forum sometimes answers a search with a security check instead of results. RINLink then opens cs.rin.ru in a background tab, shows a verification panel there, and retries the search once the check clears.

Supported sites, from the `@match` lines in [`src/rinlink/meta.json`](src/rinlink/meta.json):

| Site         | Match                              |
| ------------ | ---------------------------------- |
| Steam store  | `*://store.steampowered.com/app/*` |
| SteamDB      | `*://steamdb.info/app/*`           |
| PCGamingWiki | `*://www.pcgamingwiki.com/wiki/*`  |
| CS.RIN.RU    | `*://cs.rin.ru/forum/*`            |
| CS.RIN.RU    | `*://cs.rin.ru/securitycheck/*`    |

The forum entries cover the index the verification tab opens and the security check page it redirects through. Nothing else on the host runs the script.

A debug build, [`rinlink-debug.user.js`](https://github.com/K0oRui/UserScripts/raw/refs/heads/master/dist/rinlink-debug.user.js), logs at debug level and adds a debug overlay. Install it instead of RINLink when a link goes wrong and you want to report it.

RINLink builds on two earlier projects. RoyalGamer06 and SubZeroPL wrote cs-rin-ru-enhanced-mod, and Altansar69, Reddiepoint and SubZeroPL wrote CS.RIN.RU-Enhanced-external. K0oRui rewrote and maintains this version.

## SteamDB Emu Tools

[![Install SteamDB Emu Tools](https://img.shields.io/badge/Install-SteamDB_Emu_Tools-2ea44f?style=for-the-badge)](https://github.com/K0oRui/UserScripts/raw/refs/heads/master/dist/steamdb-emu-tools.user.js)

Adds a copy button to the DLC, supported languages and achievements sections of a SteamDB app page.

The DLC button copies the id and name of every DLC row to the clipboard. You pick one of four formats.

| Choice                   | Line                                             |
| ------------------------ | ------------------------------------------------ |
| Goldberg                 | `12345=Name`                                     |
| STAR                     | `dlc.12345 = Name`                               |
| ALI213, plain list       | `12345 = Name`                                   |
| ALI213, numbered entries | `DLC001 = 12345` followed by `DLC001Name = Name` |

The languages button writes one Steam language token per line, such as `english` or `schinese`, and offers to download or copy it. Goldberg and STAR produce the same text. `formatLangStar` is an alias of `formatLangGoldberg` in [`src/steamdb-emu-tools/langs.js`](src/steamdb-emu-tools/langs.js), so the choice only sets the file name, `supported_languages.txt` for Goldberg and `languages.star` for STAR.

The achievements button reads the name, display name, description, hidden flag and icon file names of every achievement. You pick Goldberg or STAR, then one of three outputs. The ZIP holds `achievements.json` and the icons under `steam_settings/` for Goldberg or `STAR/` for STAR, with the icons in `images/` or `icons/`. The JSON download is that JSON on its own, named `achievements.json`. Copy puts it on the clipboard.

Supported site, from the `@match` line in [`src/steamdb-emu-tools/meta.json`](src/steamdb-emu-tools/meta.json): `*://steamdb.info/app/*`.

## Build

Source lives in `src/<script>/` as ES modules. `scripts/build.mjs` bundles each entry with esbuild, prepends the header from `src/<script>/meta.json`, and formats the result with Prettier. CI builds with Node 24.

```bash
npm install
npm run build        # check, then build
npm run build:fast   # build only
npm run build:debug  # debug bundles only
```

A full build writes `dist/<name>.user.js` for every script. A script with a `main.debug.js` also gets `dist/<name>-debug.user.js`, and only RINLink has one. A script without that file gets no debug bundle, since a second copy with a different name tells a reader nothing.

`npm run build:debug` writes the debug bundles alone. A full build removes every `*.user.js` in `dist/` that it did not write this run, so a renamed or deleted script leaves no bundle behind to be served.

## Development

```bash
npm run lint          # eslint
npm run format        # prettier --write .
npm run check         # prettier --check, eslint, node --test
npm test              # node --test
```

`npm run check` is the gate. CI runs it on every push and pull request to `master`, then rebuilds and fails when the rebuild changes `dist/`. A committed bundle has to match a fresh build.

## License

MIT. See [LICENSE](LICENSE), which also carries the copyright of the two projects RINLink builds on.
