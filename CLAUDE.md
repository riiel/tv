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
| Koduvaade (avaleht, alates 27.12 Eesti kaart) | `/` | `index.html` (iseseisev leht, muuda otse; pikad read alguses on kaardi kontuurid). Sakid (`LAYERS`): `ilm`,`homme` (5 päeva),`virmalised`,`elekter`. Sakil „Ilm” on kolm vaadet (`VAATED`: `ilm` = temperatuur,`tuul`,`rand`; nupud `#vaade`): kaart, värv ja vasak veerg ei muutu, vahetuvad linnade numbrid ja paremal tunnid (`setVaade`; tunnid näitavad alati sama asja mis kaart, kasutaja soov 29.12); vajutatud vaade jääb ette (`kinni`) ja siis näitab ka vasak veerg just seda (`vorm()`). `layer` on alati üks neist kuuest. `rand` = nupp „Vesi”: mere (Open-Meteo Marine `sea_surface_temperature`, `vesi(t,ms)`) ja järvede veetemperatuur; **laineid ei näidata** (kasutaja soov 29.12), 15.05–15.09 (`suvi()`) lisaks ujumisilm ja UV; paremal vesi järgmistel päevadel. Samal kihil Eesti järved Peipsi, Võrtsjärv, Tamula (`ee` väli linnade loendis, `jsel`): mõõdetud veetemperatuur `/api/laketemp?ee=1` (Keskkonnaagentuur, ilmateenistus.ee XML, varuks tabel; allikaviide on aknas „Seaded” ja peab alles jääma). `homme` = „5 päeva”: `paev` 1–5, paremal päevad ja valitud päeva 08/14/20 (`setPaev`). Paremal valitud tund juhib kogu kaarti (`setAt`). Sadu Open-Meteo 13×9 võrgust 6 päeva (`loadRain`; sakil „Ilm” ja valitud tunnil; „5 päeva” näitab päeva sadu millimeetrites linna all, teleris olid laigud liiga kirjud; sinised vihmapilved, astmed ja värvid `RC`, igal pool samad; teleri ekraan tugevdab sinist, seepärast rohelised laigud ja vihmatriibud ei sobinud), taust on kogu aeg sama ja päikese järgi ei muutu (`palette`, `PAL`; „Ilm” = neutraalne meri + liivakas maa, et vihmapilved paistaksid; kasutaja soov 29.12). Ilmamärgil (`wxIcon`) näitab piiskade või helveste arv saju tugevust: nõrk 1, mõõdukas 2, tugev 3. Ise vahetumine (`keriSamm`, `sammud`): Ilm 3×10 s → 5 päeva 5×6 s → Virmalised Eesti 15 s + maailm 15 s → Elekter 20 s (kasutaja soov 29.12: kõik sakid peavad ise vahetuma, ka päeval); puudutus/klõps/puldinupp peatab 2 min, nupp `#keri` lülitab välja (`kaart_keri`). Asukoht: `leiaKoht` (GPS/IP, `koduvaade_place`); kui oled Eestist väljas, lisab `siinLinn` kaardi ülaserva sinu koha. Kiht `elekter` („Elekter”): kaardi asemel `#elk` tänaste ja homsete tundidega (`drawElk`; homne päev loeb alles siis, kui tunde on ≥20, sest tund 00 on teada juba päev varem, `elPaev`), vasakul kokkuvõte (`elInfo`; 7/30 päeva keskmine `/api/elering?paevad=30`). All ribal järgmised 13 tundi (telefonis kõik allesolevad), vajutus avab kihi. Aknad `openModal('muusika'|'kes'|'heledus')`; `heledus` = „Seaded” (heledus, äpi uuendamine, link vanale lehele), teated `buildAlerts`. Sport avaneb iframe'is lehe peal, raadio ei katke (`window.koduRadio`, `window.koduKaart`, `closeSport`). Virmaliste kihil lüliti Eesti/Maailm = NOAA OVATION, `/api/ovation` `points` + `south` |
| Vana koduvaade | `/vana` | `vana/index.html` (kuni 27.12 avaleht; alles varuks, uut siia ei tee) |
| Vana aadress | `/kaart` | `kaart/index.html` ainult suunab `/` peale |
| Spordileht | `/sport` | `sport/index.html`, `sport/data.json`; koduvaate sees (`window.koduKaart`, klass `html.uus`) kujundus `sport/kaart.css`: päis, kell, raadio ja alumine riba on koduvaate omad, iframe'is ainult sisu; eraldi avatud `/sport/` suunab `/?v=sport`; vana koduvaate iframe'is jääb vana kujundus. Puldiga liikumine koduvaate sees on `kaardiSees` (keri kuni 55% vaatest korraga, valik liigub alles siis, kui nupp on nähtaval). Suurused `remPx()` järgi, mitte `getComputedStyle` fontSize: Shieldi WebView tõstab alla 8 px kirja 8-ks (testis Chromium `--blink-settings=minimumFontSize=8`) |
| IPTV | `/iptv` | `iptv/index.html` (üks suur leht), logod `iptv/logos/` |
| Android-äpp „Koduvaade” (Shield + telefon) | – | `android/` |
| Varukoopia | `/Tagavara.html` | veel vanem koduvaade, ei muuda |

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
- Uuendamine: koduvaate all paremal nupp „Uuenda äpp” (ainult äpis ja ainult siis, kui on uuem versioon), versioon on kirjas aknas „Seaded” (nupp „Heledus”). Uusim versioon = GitHubi viimane väljalase `koduvaade-N`, äpi versioon = `KoduvaadeApp.appVersion()` (sama N, `versionCode` = run_number). `KoduvaadeApp.updateApp(url)` laeb APK alla ja avab paigaldusakna (FileProvider, `REQUEST_INSTALL_PACKAGES`). Lühiaadress `tv-riiel.vercel.app/apk` (vercel.json redirect) → uusim APK.
- Äpp näitab veebilehti (WebView); IPTV pleier on oma Java-tegevus (`IptvPlayerActivity`, Media3).

## Kontrollimine enne pushi
- IPTV/koduvaate skript: võta viimane `<script>` failist välja ja `node --check`.
- Võimalusel Playwright brauseris (arvuti ~1600×900, teler 960×540, telefon 390×844), andmed mockidega.
- Pärast pushi: `gh api repos/riiel/tv/commits/$(git rev-parse HEAD)/status --jq .state` → `success`.
