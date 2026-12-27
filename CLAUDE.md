# Teleleht (tv-riiel.vercel.app)

Seda faili loeb Claude igas vestluses, mis selle hoidlaga töötab. Siin on reeglid ja kaart, et kõik vestlused (Koduvaade, Sport, IPTV) teeksid asju ühtemoodi.

## Reeglid
- Räägi kasutajaga **eesti keeles**.
- Pane muudatused **kohe live'i**, ära küsi luba: commit → `git push origin main` (Vercel avaldab mõne minutiga).
- **Enne muutmist** tõmba uusim versioon: `git pull origin main`. Teine vestlus võis vahepeal midagi muuta.
- Ainult **üks haru: `main`**. Kõrvalharusid ei kasuta.
- Kui `git push` keeldub (keegi muutis vahepeal), tee `git pull --rebase origin main`, kontrolli ja proovi uuesti. Mitte kunagi `--force`.
- Hoidla on **avalik**: ära pane koodi võtmeid, paroole, e-posti ega tokeneid. IPTV ligipääs on ainult Verceli keskkonnamuutujates (`IPTV_AUTH`, `IPTV_PIN`, `IPTV_ADULT_PIN`).
- Täiskasvanute kanalid on alati `IPTV_ADULT_PIN` taga.
- Ei mingeid piraatsaite ega tasuliste teenuste (Go3, Delfi Kogupakett jne) lukust möödahiilimist. Delfi lehti ei kraabita.

## Kaart
| Leht | Aadress | Fail(id) |
|---|---|---|
| Koduvaade (avaleht) | `/` | `index.html` |
| Kaardivaade (uue avalehe PROOV, 26.12) | `/kaart` | `kaart/index.html` (iseseisev leht: Eesti kaart, kihid ilm/tuul/rand/virmalised/homme, elekter, raadio, sport; paremal valitud tund juhib kogu kaarti (`setAt`), sajualad Open-Meteo 13×9 võrgust (`loadRain`, localStorage 1 h), värvid päikese kõrguse järgi (`palette`); aknad `openModal('muusika'|'kes'|'heledus')` (Raadio/Spotify, külastajad, heledus), teated `buildAlerts`; Sport avaneb kaardi peal iframe'is nagu koduvaates, nii et raadio ei katke (`window.koduRadio`, `closeSport`, `koduDimReload`); virmaliste kihil lüliti Eesti/Maailm = poolusevaade NOAA OVATION andmetest, `/api/ovation` `points` + `south`; kihid vahetuvad ise iga 20 s järel (`keriSamm`, `KERI`), puudutus/klõps/puldinupp peatab 2 min, nupp `#keri` lülitab välja (localStorage `kaart_keri`), ise vahetunud kihti ei salvestata; link koduvaate jaluses „Kaart (proov)”) |
| Spordileht | `/sport` | `sport/index.html`, `sport/data.json`; kaardivaate sees (`window.koduKaart`, klass `html.uus`) kujundus `sport/kaart.css`: päis, kell, raadio ja alumine riba on kaardilehe omad, iframe'is ainult sisu; eraldi avatud `/sport/` suunab `/kaart/?v=sport`; vana koduvaate iframe'is jääb vana kujundus |
| IPTV | `/iptv` | `iptv/index.html` (üks suur leht), logod `iptv/logos/` |
| Android-äpp „Koduvaade” (Shield + telefon) | – | `android/` |
| Varukoopia | `/Tagavara.html` | vana koduvaade, ei muuda |

Kõigil kolmel lehel on üleval sama lehevahetaja **Koduvaade · Sport · IPTV**. Kui seda muudad, muuda kõigis kolmes failis ühtemoodi.

## Serveri pool (Vercel, `api/`)
- Verceli tasuta paketis on **kuni 12 funktsiooni**. Iga `api/*.js` ilma alakriipsuta on üks funktsioon; praegu on neid 11. **Uut faili `api/` alla ära lisa.**
- IPTV kõik aadressid käivad ühe funktsiooni kaudu: `api/iptv.js?f=...` (playlist, stream, epg, logos, archive, vod, jupiter, duo, movies, series, eps, delfi, health, yt, img, sync, raku, xpick). Duoplay osa mängib meie pleieris (HLS aadress Duoplay embed-lehelt, `f=duo&id&slug&ep`; kasutaja otsus 03.12); kui see ei mängi, siis Duoplay enda embed-mängijas. Uus IPTV asi = uus moodul `api/_iptv-<nimi>.js` + rida `api/iptv.js` loendisse.
- `_`-ga algavad failid on abimoodulid, mitte eraldi funktsioonid (`_kv.js` = Upstash Redis, `_iptv.js` = ühised abifunktsioonid, `_kanalid.js`, `_epgmap.js`).
- Koduvaate ja spordilehe API-d: `calendar`, `elering`, `laketemp`, `market(s)`, `online`, `ovation`, `radio`, `solarwind`, `sport`.
- Profiili sünkroonimine (`f=sync&p=<profiil>`, `api/_iptv-sync.js`): Jätka vaatamist, vaadatud osad, lemmikud, lemmikkanalid (veerg `c`, kanali id järgi) ja YouTube'i videote koht/vaadatud (veerg `y`; YouTube'i mängija `enablejsapi` sõnumitest) kõigis seadmetes, Upstash'is võtmega `iptv:sync:<profiil>`, ainult PIN-iga. Profiil on IPTV seadetes (vaikimisi „kodu”).
- Rakuten TV tasuta kanalid (`f=raku`, `api/_iptv-raku.js`): nimekiri ja kava serverist; video aadressi annab Rakuten ainult Eesti aadressile ja brauserist ei luba (CORS), seepärast küsib selle Android-äpp ise (`IptvPlayerActivity.rakuOpen`). Brauseris on kanalid nimekirjas ja kavas, aga mängimisel avaneb Rakuteni enda leht uues aknas (`rakuten.tv/ee/live_channels/<id>`).
- AmazerTV spordikanalid: `_kanalid.js` on käsitsi nimekiri, aga `f=playlist` lisab AmazerTV kavast (`/api/guide/forday`, kategooria „Sport”) puuduvad spordikanalid automaatselt gruppi „Sport” (`amazerSport`, 6 h vahemälu). Lisa-IPTV ja Rakuteni kanalid on tavalistes gruppides (Sport, Uudised, Muusika …), mitte eraldi kaustades.
- Lisa-IPTV (kasutaja makstud teenus): Verceli muutuja `IPTV_EXTRA_M3U` (üks või mitu M3U linki) (kanalid lähevad gruppi „Sport”; `IPTV_EXTRA_NAME` enam ei kasutata). `f=playlist` liidab need kanalid juurde; lingid ainult Vercelis, mitte koodis. Veebimängija lehtedelt loetakse ülekande nimi (schema.org ld+json); ESTLAT kanalitele (`api/_iptv-xpick.js`) tuleb kava 24sport.app avalikest nimekirjadest (`/api/v1/league-games`, `/api/v1/videos`). 24sport valib mängule kanali ise ja ei ütle seda avalikult → kõigil ESTLAT kanalitel kõik ülekanded, kasutaja märgib kanali infos „Mis siin käib?” (`f=xpick`, Upstash `iptv:xpick`). Meeskond sulgudes kanali nimes ei kehti ja lõigatakse nimest ära.
- Spotify (koduvaate raadioploki vahekaart „Spotify”): `api/_spotify.js`, kutsutakse `api/radio.js?sp=...` kaudu (state, devices, playlists, play/pause/next/prev/like/liked/ctx/transfer, login, logout). Sisselogimine OAuth PKCE, Redirect URI `https://tv-riiel.vercel.app/api/radio`. Client ID ja tokenid Upstash'is (`spotify:cid`, `spotify:auth`), mitte koodis. Muusika mängib kasutaja Spotify äpis (Shield/telefon/arvuti), leht on pult. Spotify Development Mode: vajab Premiumit, kuni 5 kasutajat.
- `vercel.json`: IPTV funktsiooni aeg 60 s; öine kanalite kontroll (cron 03:30 UTC).

## Android-äpp
- Push `main`-i, mis muudab `android/`, ehitab GitHub Actionsis APK (`.github/workflows/android.yml`) → GitHubi release „latest” → `koduvaade.apk`.
- Kontroll: `gh run list -R riiel/tv -L 1 --workflow android.yml`.
- Uuendamine: koduvaate jaluses nupp „Äpp v… / Uuenda äpp” (ainult Androidis). Uusim versioon = GitHubi viimane väljalase `koduvaade-N`, äpi versioon = `KoduvaadeApp.appVersion()` (sama N, `versionCode` = run_number). `KoduvaadeApp.updateApp(url)` laeb APK alla ja avab paigaldusakna (FileProvider, `REQUEST_INSTALL_PACKAGES`). Lühiaadress `tv-riiel.vercel.app/apk` (vercel.json redirect) → uusim APK.
- Äpp näitab veebilehti (WebView); IPTV pleier on oma Java-tegevus (`IptvPlayerActivity`, Media3).

## Kontrollimine enne pushi
- IPTV/koduvaate skript: võta viimane `<script>` failist välja ja `node --check`.
- Võimalusel Playwright brauseris (arvuti ~1600×900, teler 960×540, telefon 390×844), andmed mockidega.
- Pärast pushi: `gh api repos/riiel/tv/commits/$(git rev-parse HEAD)/status --jq .state` → `success`.
