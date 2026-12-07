// Kanalite nimekiri ILMA isikliku võtmeta (repo on avalik).
// {AUTH} asendatakse serveris Verceli muutujaga IPTV_AUTH (streamkey=...&email=...&leisertvToken=...).
// Kanali lisamiseks kopeeri kaks rida ja muuda nime ning .stream/ ees olevat osa.
export default "#EXTM3U\n" +
  "#EXTINF:-1 tvg-id=\"etv\" tvg-name=\"ETV\" group-title=\"Eesti\",ETV\n" +
  "https://wowza2.amazertv.com/live/etv.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"kanal2\" tvg-name=\"Kanal2\" group-title=\"Eesti\",Kanal2\n" +
  "https://wowza2.amazertv.com/live/kanal2.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"tv3\" tvg-name=\"TV3\" group-title=\"Eesti\",TV3\n" +
  "https://wowza2.amazertv.com/live/tv3.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"tv6\" tvg-name=\"TV6\" group-title=\"Eesti\",TV6\n" +
  "https://wowza1.amazertv.com/live/tv6.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"etv2\" tvg-name=\"ETV2\" group-title=\"Eesti\",ETV2\n" +
  "https://wowza2.amazertv.com/live/etv2.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"etvplusshd\" tvg-name=\"ETV+ HD\" group-title=\"Eesti\",ETV+ HD\n" +
  "https://wowza2.amazertv.com/live/etvplusshd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"eestikanal\" tvg-name=\"Eesti Kanal\" group-title=\"Eesti\",Eesti Kanal\n" +
  "https://wowza1.amazertv.com/live/eestikanal.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"kanal11\" tvg-name=\"Duo4\" group-title=\"Eesti\",Duo4\n" +
  "https://wowza1.amazertv.com/live/kanal11.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"kanal12\" tvg-name=\"Duo5\" group-title=\"Eesti\",Duo5\n" +
  "https://wowza1.amazertv.com/live/kanal12.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"fox\" tvg-name=\"FOX\" group-title=\"Eesti\",FOX\n" +
  "https://wowza1.amazertv.com/live/fox.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"sony\" tvg-name=\"DUO 3\" group-title=\"Eesti\",DUO 3\n" +
  "https://wowza1.amazertv.com/live/sony.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"sonyturbo\" tvg-name=\"DUO 6\" group-title=\"Eesti\",DUO 6\n" +
  "https://wowza1.amazertv.com/live/sonyturbo.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"duo7\" tvg-name=\"Duo7\" group-title=\"Vene\",Duo7\n" +
  "https://wowza1.amazertv.com/live/duo7.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"1plus2\" tvg-name=\"1+2\" group-title=\"Vene\",1+2\n" +
  "https://wowza1.amazertv.com/live/1plus2.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"super\" tvg-name=\"Super+\" group-title=\"Vene\",Super+\n" +
  "https://wowza1.amazertv.com/live/super.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"tv3life\" tvg-name=\"TV3 Life\" group-title=\"Eesti\",TV3 Life\n" +
  "https://wowza1.amazertv.com/live/tv3life.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"foxlife\" tvg-name=\"FX Life\" group-title=\"Eesti\",FX Life\n" +
  "https://wowza1.amazertv.com/live/foxlife.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"epicdramahd\" tvg-name=\"Epic Drama\" group-title=\"Sarjad\",Epic Drama\n" +
  "https://wowza1.amazertv.com/live/epicdramahd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skyone\" tvg-name=\"Sky One\" tvg-country=\"UK\" group-title=\"Sarjad\",Sky One\n" +
  "https://wowza1.amazertv.com/live/skyone.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skyatlantic\" tvg-name=\"Sky Atlantic\" tvg-country=\"UK\" group-title=\"Sarjad\",Sky Atlantic\n" +
  "https://wowza1.amazertv.com/live/skyatlantic.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skywitness\" tvg-name=\"Sky Witness\" tvg-country=\"UK\" group-title=\"Sarjad\",Sky Witness\n" +
  "https://wowza1.amazertv.com/live/skywitness.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"alibi\" tvg-name=\"Alibi\" tvg-country=\"UK\" group-title=\"Sarjad\",Alibi\n" +
  "https://wowza1.amazertv.com/live/alibi.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"viasatnature\" tvg-name=\"Viasat nature\" group-title=\"Discovery\",Viasat nature\n" +
  "https://wowza1.amazertv.com/live/viasatnature.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"history\" tvg-name=\"History\" group-title=\"Eesti\",History\n" +
  "https://wowza1.amazertv.com/live/history.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"discovery\" tvg-name=\"Discovery\" group-title=\"Discovery\",Discovery\n" +
  "https://wowza1.amazertv.com/live/discovery.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"investigation\" tvg-name=\"Investigation Discovery\" group-title=\"Discovery\",Investigation Discovery\n" +
  "https://wowza1.amazertv.com/live/investigation.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"crimeplusinvhd\" tvg-name=\"Crime+Inv HD\" tvg-country=\"UK\" group-title=\"Discovery\",Crime+Inv HD\n" +
  "https://wowza1.amazertv.com/live/crimeplusinvhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skycrime\" tvg-name=\"Sky Crime\" tvg-country=\"UK\" group-title=\"Discovery\",Sky Crime\n" +
  "https://wowza1.amazertv.com/live/skycrime.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"tlc\" tvg-name=\"Tlc\" group-title=\"Dokumentaal\",Tlc\n" +
  "https://wowza1.amazertv.com/live/tlc.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"hgtv\" tvg-name=\"HGTV\" group-title=\"Discovery\",HGTV\n" +
  "https://wowza1.amazertv.com/live/hgtv.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"foodnetwork\" tvg-name=\"Food Network\" group-title=\"Discovery\",Food Network\n" +
  "https://wowza1.amazertv.com/live/foodnetwork.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"animal\" tvg-name=\"Animal Planet\" group-title=\"Dokumentaal\",Animal Planet\n" +
  "https://wowza1.amazertv.com/live/animal.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"nationalgeo\" tvg-name=\"National Geo\" group-title=\"Dokumentaal\",National Geo\n" +
  "https://wowza1.amazertv.com/live/nationalgeo.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"natgeowild\" tvg-name=\"National Geographic Wild\" group-title=\"Dokumentaal\",National Geographic Wild\n" +
  "https://wowza1.amazertv.com/live/natgeowild.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"viahistory\" tvg-name=\"Viasat History\" group-title=\"Dokumentaal\",Viasat History\n" +
  "https://wowza1.amazertv.com/live/viahistory.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"viaexplore\" tvg-name=\"Viasat Explore\" group-title=\"Dokumentaal\",Viasat Explore\n" +
  "https://wowza1.amazertv.com/live/viaexplore.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"travelchannel\" tvg-name=\"Travel Channel\" group-title=\"Discovery\",Travel Channel\n" +
  "https://wowza1.amazertv.com/live/travelchannel.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"travelxp\" tvg-name=\"Travelxp\" group-title=\"Dokumentaal\",Travelxp\n" +
  "https://wowza1.amazertv.com/live/travelxp.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skyhistoryfhd\" tvg-name=\"Sky History FHD\" tvg-country=\"UK\" group-title=\"Dokumentaal\",Sky History FHD\n" +
  "https://wowza1.amazertv.com/live/skyhistoryfhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skyhistoryh2fhd\" tvg-name=\"Sky History H2 FHD\" tvg-country=\"UK\" group-title=\"Dokumentaal\",Sky History H2 FHD\n" +
  "https://wowza1.amazertv.com/live/skyhistoryh2fhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skydocumentariesfhd\" tvg-name=\"Sky Documentaries FHD\" tvg-country=\"UK\" group-title=\"Dokumentaal\",Sky Documentaries FHD\n" +
  "https://wowza1.amazertv.com/live/skydocumentariesfhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skynature\" tvg-name=\"Sky Nature\" tvg-country=\"UK\" group-title=\"Dokumentaal\",Sky Nature\n" +
  "https://wowza1.amazertv.com/live/skynature.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"docubox\" tvg-name=\"DocuBox\" group-title=\"Dokumentaal\",DocuBox\n" +
  "https://wowza1.amazertv.com/live/docubox.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"gofilms\" tvg-name=\"Go3 Films\" group-title=\"Filmid\",Go3 Films\n" +
  "https://wowza1.amazertv.com/live/gofilms.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"tv1000\" tvg-name=\"TV1000\" group-title=\"Filmid\",TV1000\n" +
  "https://wowza1.amazertv.com/live/gofilms.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"tv1000action\" tvg-name=\"Viasat Kino Action\" group-title=\"Filmid\",Viasat Kino Action\n" +
  "https://wowza1.amazertv.com/live/tv1000action.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"tv1000russiakino\" tvg-name=\"Viasat Kino World\" group-title=\"Filmid\",Viasat Kino World\n" +
  "https://wowza1.amazertv.com/live/tv1000russiakino.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"vipcomedyhd\" tvg-name=\"Viasat Kino Comedy\" group-title=\"Filmid\",Viasat Kino Comedy\n" +
  "https://wowza1.amazertv.com/live/vipcomedyhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"filmzone\" tvg-name=\"Filmzone\" group-title=\"Filmid\",Filmzone\n" +
  "https://wowza1.amazertv.com/live/filmzone.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"filmzoneplus\" tvg-name=\"Filmzone+\" group-title=\"Filmid\",Filmzone+\n" +
  "https://wowza1.amazertv.com/live/filmzoneplus.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"kino7\" tvg-name=\"Kino 7\" group-title=\"Vene\",Kino 7\n" +
  "https://wowza1.amazertv.com/live/kino7.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"filmbox\" tvg-name=\"FilmBox\" group-title=\"Filmid\",FilmBox\n" +
  "https://wowza1.amazertv.com/live/filmbox.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"film4hd\" tvg-name=\"Film4 HD\" tvg-country=\"UK\" group-title=\"Filmid\",Film4 HD\n" +
  "https://wowza1.amazertv.com/live/film4hd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skycinemagreatsfhd\" tvg-name=\"Sky Cinema Greats FHD\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Cinema Greats FHD\n" +
  "https://wowza1.amazertv.com/live/skycinemagreatsfhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skycinemaanimationhd\" tvg-name=\"Sky Cinema Family\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Cinema Family\n" +
  "https://wowza1.amazertv.com/live/skycinemaanimationhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skycinemacomedy\" tvg-name=\"Sky Cinema Comedy\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Cinema Comedy\n" +
  "https://wowza1.amazertv.com/live/skycinemacomedy.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skymoviesdramahd\" tvg-name=\"Sky Movies Drama HD\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Movies Drama HD\n" +
  "https://wowza1.amazertv.com/live/skymoviesdramahd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skymovieshitshd\" tvg-name=\"Sky Movies Hits HD\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Movies Hits HD\n" +
  "https://wowza1.amazertv.com/live/skymoviesdramahd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skymoviespremierehd\" tvg-name=\"Sky Movies Premiere HD\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Movies Premiere HD\n" +
  "https://wowza1.amazertv.com/live/skymoviespremierehd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skymoviesscifihd\" tvg-name=\"Sky Movies SciFi & Hor HD\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Movies SciFi & Hor HD\n" +
  "https://wowza1.amazertv.com/live/skymoviesscifihd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skyscifi\" tvg-name=\"Sky Sci-Fi\" tvg-country=\"UK\" group-title=\"Sarjad\",Sky Sci-Fi\n" +
  "https://wowza1.amazertv.com/live/skyscifi.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skymoviesthrillerhd\" tvg-name=\"Sky Movies Thriller HD\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Movies Thriller HD\n" +
  "https://wowza1.amazertv.com/live/skymoviesthrillerhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skymoviesactiondhd\" tvg-name=\"Sky Movies Action HD\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Movies Action HD\n" +
  "https://wowza1.amazertv.com/live/skymoviesactiondhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skycinemabooktoscreen\" tvg-name=\"Sky Cinema Book to Screen\" tvg-country=\"UK\" group-title=\"Filmid\",Sky Cinema Book to Screen\n" +
  "https://wowza1.amazertv.com/live/skycinemabooktoscreen.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"babytv\" tvg-name=\"BabyTV\" group-title=\"Lastele\",BabyTV\n" +
  "https://wowza1.amazertv.com/live/babytv.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"kidzonemini\" tvg-name=\"Kidzone Mini\" group-title=\"Lastele\",Kidzone Mini\n" +
  "https://wowza1.amazertv.com/live/kidzonemini.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"kidszone\" tvg-name=\"Kidzone Max\" group-title=\"Lastele\",Kidzone Max\n" +
  "https://wowza1.amazertv.com/live/kidszone.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"tv3mini\" tvg-name=\"TV3 Mini\" group-title=\"Lastele\",TV3 Mini\n" +
  "https://wowza1.amazertv.com/live/tv3mini.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"nicktoons\" tvg-name=\"NickToons\" group-title=\"Lastele\",NickToons\n" +
  "https://wowza1.amazertv.com/live/nicktoons.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"nickelodeon\" tvg-name=\"Nickelodeon\" group-title=\"Lastele\",Nickelodeon\n" +
  "https://wowza1.amazertv.com/live/nickelodeon.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"cartoon\" tvg-name=\"Cartoon Network\" group-title=\"Lastele\",Cartoon Network\n" +
  "https://wowza1.amazertv.com/live/cartoon.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"boomerang\" tvg-name=\"Boomerang\" tvg-country=\"UK\" group-title=\"Lastele\",Boomerang\n" +
  "https://wowza1.amazertv.com/live/boomerang.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"cartoonito\" tvg-name=\"Cartoonito\" tvg-country=\"UK\" group-title=\"Lastele\",Cartoonito\n" +
  "https://wowza1.amazertv.com/live/cartoonito.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"cbbchd\" tvg-name=\"CBBC FHD\" tvg-country=\"UK\" group-title=\"Lastele\",CBBC FHD\n" +
  "https://wowza1.amazertv.com/live/cbbchd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"cbeebieshd\" tvg-name=\"CBeebies HD\" tvg-country=\"UK\" group-title=\"Lastele\",CBeebies HD\n" +
  "https://wowza1.amazertv.com/live/cbeebieshd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"disneychannel\" tvg-name=\"Disney Channel\" group-title=\"Lastele\",Disney Channel\n" +
  "https://wowza1.amazertv.com/live/disneychannel.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skykidsfhd\" tvg-name=\"Sky Kids\" tvg-country=\"UK\" group-title=\"Lastele\",Sky Kids\n" +
  "https://wowza1.amazertv.com/live/skykidsfhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"nickjrfhd\" tvg-name=\"Nick Jr\" tvg-country=\"UK\" group-title=\"Lastele\",Nick Jr\n" +
  "https://wowza1.amazertv.com/live/nickjrfhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"viasatsportbaltic\" tvg-name=\"Go Sport 1\" group-title=\"Sport\",Go Sport 1\n" +
  "https://wowza1.amazertv.com/live/viasatsportbaltic.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"gosport2\" tvg-name=\"Go Sport 2\" group-title=\"Sport\",Go Sport 2\n" +
  "https://wowza1.amazertv.com/live/gosport2.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"gosportopen\" tvg-name=\"Go Sport Open\" group-title=\"Sport\",Go Sport Open\n" +
  "https://wowza1.amazertv.com/live/gosportopen.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"setantasport\" tvg-name=\"Setanta Sports\" group-title=\"Sport\",Setanta Sports\n" +
  "https://wowza1.amazertv.com/live/setantasport.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"setantasports2\" tvg-name=\"Setanta Sports 2\" group-title=\"Sport\",Setanta Sports 2\n" +
  "https://wowza1.amazertv.com/live/setantasports2.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"primefight\" tvg-name=\"Prime Fight\" group-title=\"Sport\",Prime Fight\n" +
  "https://wowza1.amazertv.com/live/primefight.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"eurosport1\" tvg-name=\"Eurosport\" group-title=\"Sport\",Eurosport\n" +
  "https://wowza1.amazertv.com/live/eurosport1.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"eurosport2\" tvg-name=\"Eurosport 2\" group-title=\"Sport\",Eurosport 2\n" +
  "https://wowza1.amazertv.com/live/eurosport2.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"premiersport1hd\" tvg-name=\"PREMIER SPORT 1 FHD (UK)\" tvg-country=\"UK\" group-title=\"Sport\",PREMIER SPORT 1 FHD (UK)\n" +
  "https://wowza1.amazertv.com/live/premiersport1hd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"premiersport2hd\" tvg-name=\"PREMIER SPORT 2 FHD (UK)\" tvg-country=\"UK\" group-title=\"Sport\",PREMIER SPORT 2 FHD (UK)\n" +
  "https://wowza1.amazertv.com/live/premiersport2hd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsmainevent\" tvg-name=\"Sky Sports Main Event\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Main Event\n" +
  "https://wowza1.amazertv.com/live/skysportsmainevent.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportscrickethd\" tvg-name=\"SKY SPORTS CRICKET HD\" tvg-country=\"UK\" group-title=\"Sport\",SKY SPORTS CRICKET HD\n" +
  "https://wowza1.amazertv.com/live/skysportscrickethd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsmixhd\" tvg-name=\"Sky Sports Mix HD\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Mix HD\n" +
  "https://wowza1.amazertv.com/live/skysportsmixhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsaction\" tvg-name=\"Sky Sports Action\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Action\n" +
  "https://wowza1.amazertv.com/live/skysportsaction.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsplus\" tvg-name=\"Sky Sports Plus\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Plus\n" +
  "https://wowza1.amazertv.com/live/skysportsplus.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skyportspremierleaguehd\" tvg-name=\"Sky Sports Premier League HD\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Premier League HD\n" +
  "https://wowza1.amazertv.com/live/skyportspremierleaguehd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsfootball\" tvg-name=\"Sky Sports Football\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Football\n" +
  "https://wowza1.amazertv.com/live/skysportsfootball.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsgolfhd\" tvg-name=\"Sky Sports Golf HD\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Golf HD\n" +
  "https://wowza1.amazertv.com/live/skysportsgolfhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportstennis\" tvg-name=\"Sky Sports Tennis\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Tennis\n" +
  "https://wowza1.amazertv.com/live/skysportstennis.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsf1hd\" tvg-name=\"Sky Sports F1 HD\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports F1 HD\n" +
  "https://wowza1.amazertv.com/live/skysportsf1hd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsracing\" tvg-name=\"Sky Sports Racing\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports Racing\n" +
  "https://wowza1.amazertv.com/live/skysportsracing.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skysportsnews\" tvg-name=\"Sky Sports News\" tvg-country=\"UK\" group-title=\"Sport\",Sky Sports News\n" +
  "https://wowza1.amazertv.com/live/skysportsnews.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"btsports1hd\" tvg-name=\"TNT SPORTS 1 FHD\" tvg-country=\"UK\" group-title=\"Sport\",TNT SPORTS 1 FHD\n" +
  "https://wowza1.amazertv.com/live/btsports1hd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"btsports2hd\" tvg-name=\"TNT SPORTS 2 FHD\" tvg-country=\"UK\" group-title=\"Sport\",TNT SPORTS 2 FHD\n" +
  "https://wowza1.amazertv.com/live/btsports2hd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"btsports3hd\" tvg-name=\"TNT SPORTS 3 FHD\" tvg-country=\"UK\" group-title=\"Sport\",TNT SPORTS 3 FHD\n" +
  "https://wowza1.amazertv.com/live/btsports3hd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"btsportsespnhd\" tvg-name=\"TNT SPORTS ESPN FHD\" tvg-country=\"UK\" group-title=\"Sport\",TNT SPORTS ESPN FHD\n" +
  "https://wowza1.amazertv.com/live/btsportsespnhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"yletv1\" tvg-name=\"YLE TV1\" group-title=\"Varia\",YLE TV1\n" +
  "https://wowza1.amazertv.com/live/yletv1.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"cnn\" tvg-name=\"CNN\" group-title=\"Uudised\",CNN\n" +
  "https://wowza1.amazertv.com/live/cnn.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"cnbceuropehd\" tvg-name=\"CNBC Europe HD\" group-title=\"Uudised\",CNBC Europe HD\n" +
  "https://wowza1.amazertv.com/live/cnbceuropehd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"bbc\" tvg-name=\"BBC\" group-title=\"Uudised\",BBC\n" +
  "https://wowza1.amazertv.com/live/bbc.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skynews\" tvg-name=\"Sky News\" tvg-country=\"UK\" group-title=\"Uudised\",Sky News\n" +
  "https://wowza1.amazertv.com/live/skynews.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"euronews\" tvg-name=\"Euronews\" group-title=\"Uudised\",Euronews\n" +
  "https://wowza1.amazertv.com/live/euronews.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"radatv\" tvg-name=\"RADA TV\" group-title=\"Uudised\",RADA TV\n" +
  "https://wowza1.amazertv.com/live/radatv.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"channel4hd\" tvg-name=\"Channel 4 HD\" tvg-country=\"UK\" group-title=\"Varia\",Channel 4 HD\n" +
  "https://wowza1.amazertv.com/live/channel4hd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"myhitshd\" tvg-name=\"MyHits\" group-title=\"Muusika\",MyHits\n" +
  "https://wowza1.amazertv.com/live/myhitshd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"atv\" tvg-name=\"A TV\" group-title=\"Muusika\",A TV\n" +
  "https://wowza1.amazertv.com/live/atv.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"mcmtop\" tvg-name=\"MCM TOP\" group-title=\"Muusika\",MCM TOP\n" +
  "https://wowza1.amazertv.com/live/mcmtop.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"bbconehd\" tvg-name=\"BBC One HD\" tvg-country=\"UK\" group-title=\"Varia\",BBC One HD\n" +
  "https://wowza1.amazertv.com/live/bbconehd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"bbctwohd\" tvg-name=\"BBC Two HD\" tvg-country=\"UK\" group-title=\"Varia\",BBC Two HD\n" +
  "https://wowza1.amazertv.com/live/bbctwohd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"comedycentralhd\" tvg-name=\"ComedyCentral HD\" tvg-country=\"UK\" group-title=\"Sarjad\",ComedyCentral HD\n" +
  "https://wowza1.amazertv.com/live/comedycentralhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skycomedyhd\" tvg-name=\"Sky Comedy HD\" tvg-country=\"UK\" group-title=\"Sarjad\",Sky Comedy HD\n" +
  "https://wowza1.amazertv.com/live/skycomedyhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"gold\" tvg-name=\"GOLD\" tvg-country=\"UK\" group-title=\"Sarjad\",GOLD\n" +
  "https://wowza1.amazertv.com/live/gold.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"ukmtv\" tvg-name=\"UK MTV\" tvg-country=\"UK\" group-title=\"Muusika\",UK MTV\n" +
  "https://wowza1.amazertv.com/live/ukmtv.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"skyarts\" tvg-name=\"Sky Arts\" tvg-country=\"UK\" group-title=\"Dokumentaal\",Sky Arts\n" +
  "https://wowza1.amazertv.com/live/skyarts.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"brazzers\" tvg-name=\"Brazzers\" group-title=\"Täiskasvanud\",Brazzers\n" +
  "https://wowza1.amazertv.com/live/brazzers.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"hustler\" tvg-name=\"Hustler\" group-title=\"Täiskasvanud\",Hustler\n" +
  "https://wowza1.amazertv.com/live/hustler.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"private\" tvg-name=\"Private\" group-title=\"Täiskasvanud\",Private\n" +
  "https://wowza1.amazertv.com/live/private.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"dorcel\" tvg-name=\"Dorcel\" group-title=\"Täiskasvanud\",Dorcel\n" +
  "https://wowza1.amazertv.com/live/dorcel.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"redlight\" tvg-name=\"Redlight\" group-title=\"Täiskasvanud\",Redlight\n" +
  "https://wowza1.amazertv.com/live/redlight.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"penthousegold\" tvg-name=\"Penthouse Gold\" group-title=\"Täiskasvanud\",Penthouse Gold\n" +
  "https://wowza1.amazertv.com/live/penthousegold.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"nubilesfhd\" tvg-name=\"Nubiles FHD\" group-title=\"Täiskasvanud\",Nubiles FHD\n" +
  "https://wowza1.amazertv.com/live/nubilesfhd.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"playboyeurope\" tvg-name=\"Playboy TV\" group-title=\"Täiskasvanud\",Playboy TV\n" +
  "https://wowza1.amazertv.com/live/playboyeurope.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"vividred\" tvg-name=\"Vivid Red\" group-title=\"Täiskasvanud\",Vivid Red\n" +
  "https://wowza1.amazertv.com/live/vividred.stream/playlist.m3u8?{AUTH}\n" +
  "#EXTINF:-1 tvg-id=\"babestv\" tvg-name=\"Babes TV\" group-title=\"Täiskasvanud\",Babes TV\n" +
  "https://wowza1.amazertv.com/live/babestv.stream/playlist.m3u8?{AUTH}\n" +
  "";
