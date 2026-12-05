# Kőművesmester V12 – ellenőrzési jelentés

Dátum: 2026. december 4.

## Mit tartalmaz ez a kiadás?

A V12 a V11 változatot érintetlenül hagyó, külön mappában készített bővítés. A közös `book.json` tananyag 54 számozott fejezetet és 502 alfejezetet tartalmaz. A V12 13 új fejezettel és 66 új alfejezettel egészíti ki az első 41 fejezetet. A bővítés a házépítési folyamatot az előkészítéstől a műszaki átadásig vezeti végig, külön fejezetekkel többek között a tetőről, nyílászárókról, gépészeti és villamos koordinációról, belső befejező munkákról, közművekről, lépcsőről, hibafeltárásról, tűzvédelemről és energetikáról.

A webes könyv, a DOCX és az abból Worddel exportált PDF ugyanabból a `book.json` forrásból készült. A tananyagban 30 hivatkozott ábra van, közte kilenc új, kifejezetten V12-höz rajzolt szemléltető ábra. Az ábrákon szerepel, amikor sematikusak, nem méretarányosak, vagy nem helyettesítik a kiviteli tervet.

## Elvégzett ellenőrzések

- A könyvadatbázis JSON-formátumát betöltöttem; ellenőriztem a fejezetek és alfejezetek számát, a képfájl-hivatkozásokat és azok meglétét.
- A webolvasó fejezetszámát dinamikusan a betöltött tananyaghoz igazítottam, hogy a 41 fejezetes korlát ne maradjon a felületben.
- A DOCX generátort lefuttattam. A Word-fájl 28 táblázatot és 40 beágyazott képet tartalmaz.
- A DOCX-ből telepített Microsoft Worddel 209 oldalas PDF-et exportáltam.
- A PDF mind a 209 oldalát képpé alakítottam és 11 kontaktlapon áttekintettem. Nem észleltem levágást vagy átfedést; a táblázatok és a képek megjelennek. Néhány oldal szándékosan rövid, mert új fejezet vagy tanulási rész kezdődik.
- A helyi böngészőben a témakeresővel ellenőriztem az „Ytong falazás”, „kerítés alapozás” és „koszorú készítése” kereséseket; releváns fejezeteket adott.
- Az éles Netlify-oldal betöltött, és az „Ytong falazás” keresés ott is 1 releváns találatot adott.
- Az éles címen a kezdőoldal, a tananyag JSON, a webolvasó JavaScript/CSS, a PDF, a DOCX, a jelentés és mind a 30 hivatkozott ábra HTTP 200 választ adott.
- A letöltési linkek HTTP elérhetőségét ellenőriztem. A teljes mobilos eszköztesztet és a böngésző fejlesztői konzoljának vizsgálatát ebben az ellenőrzésben nem végeztem el.

## Megnézett elsődleges források

A könyv releváns részeibe közvetlen hivatkozás került az alábbi hivatalos vagy gyártói anyagokra. A jogszabály-linkek az ellenőrzés napján a Jogtár hatályos jogszabály-gyűjteményére mutattak; egy konkrét projektnél mindig a hatályos szöveget és az alkalmazási/átmeneti rendelkezéseket kell ellenőrizni.

- MKIK: Kőműves mesterképzési program (2026): https://mkik.hu/download/326/komuves-mesterkepzesi-program-202603
- MKIK: Kőműves mester KKK: https://mkik.hu/download/256/komuves-mester-kkk-2022
- 191/2009. (IX. 15.) Korm. rendelet, építőipari kivitelezés: https://net.jogtar.hu/jogszabaly?docid=A0900191.KOR
- 281/2024. (IX. 30.) Korm. rendelet, építésügyi hatósági eljárások: https://net.jogtar.hu/jogszabaly?docid=A2400281.KOR
- 280/2024. (IX. 30.) Korm. rendelet, TÉKA: https://net.jogtar.hu/jogszabaly?docid=A2400280.KOR
- 54/2014. (XII. 5.) BM rendelet, OTSZ: https://net.jogtar.hu/jogszabaly?docid=A1400054.BM
- 9/2023. (V. 25.) ÉKM rendelet, energetikai jellemzők: https://net.jogtar.hu/jogszabaly?docid=A2300009.EKO
- 40/2017. (XII. 4.) NGM rendelet, villamos berendezések: https://net.jogtar.hu/jogszabaly?docid=A1700040.NGM
- BMI Bramac: legkisebb hajlásszög és alátéthéjazat – kizárólag az adott Bramac fedési rendszerre vonatkozó gyártói információ: https://www.bmigroup.com/hu/szakembereknek/bramac-tudastar/legkisebb-hajlasszog-hullamos-hornyolt-tetocserepek/
- BMI Bramac aktuális beépítési útmutatók: https://www.bmigroup.com/hu/szakembereknek/bramac-tudastar/beepitesi-utmutatok/

A Bramac példát a könyv gyártóspecifikus adatként jelöli, nem általánosítja valamennyi tetőfedésre. A szerkezetméretek, felfekvések, vasalások, betonfedések, talajadatok, közműmélységek és rendszer-rétegvastagságok terv-, helyszín- vagy termékfüggők; ezeknél a könyv a meghatározás felelősségét és ellenőrzési sorrendjét ismerteti, és nem ad univerzális „biztonságos” méretet.

## Korlátok és további szakmai lektorálás

Ez oktatási tankönyv, nem egy konkrét ház kivitelezési dokumentációja. A könyv nem pótolja az adott telekre, épületre és rendeltetésre készített építészeti, statikai, geotechnikai, gépészeti, villamos, tűzvédelmi és energetikai terveket. Kivitelezési döntéshez az elfogadott terv, az aktuális jogszabály, a kiválasztott termék aktuális teljesítménynyilatkozata és alkalmazástechnikai dokumentációja, valamint az arra jogosult szakember jóváhagyása szükséges.

A 41 korábbi fejezetet megtartottam; ez a kiadás nem jelenti azt, hogy minden korábbi műszaki állítást minden rendszerre és aktuális előírásra kiterjedő, független mérnöki szakértő újraszámolt vagy tanúsított. A teljes 54 fejezetes anyag, a mestervizsga-megfeleltetés, a jogi változások és a munkavédelmi részek külső, jogosultsággal rendelkező kőművesmester-oktatói, statikus, építész, gépész, villamos és tűzvédelmi szakember általi lektorálása a további minőségbiztosítás része.

A 209 oldal vizuális áttekintése a tördelési hibák keresésére szolgált; nem helyettesíti a nyomdai korrektúrát, és önmagában nem igazolja az összes műszaki adat helyességét.


## Javítás utáni kiegészítő ellenőrzés

A bevezetőben egységesítettem a tanulási részek számát: a könyv hat tanulási részből áll, az I–VI. részek megnevezésével; az 54 fejezet és a VI. rész tartalomjegyzéke ezzel összhangban van. A webes változatban a két bevezető szövegváltozatot (HTML és kereshető szöveg) ellenőriztem.

A 375 px-es mobilnézet tesztjén a „Ytong falazás” keresés egy releváns fejezetet adott. A teszt közben találtam, hogy a DOCX-linket a CSS 980 px alatti nézetekben elrejtette. Ezt javítottam: telefonon a PDF és a DOCX is megjelenik; a CSS gyorsítótár-verzióját is frissítettem. A helyi és az éles 375 px-es böngészőnézetben mindkét linket ellenőriztem.

A böngésző fejlesztői konzoljában egy hiba látszott, amelynek forrása a felhasználói Edge-bővítmény `chrome-extension://imgpenhngnbnmhdkpdfnfhdpmfgmihdn/...` címe volt, nem a könyv saját JavaScript-fájlja. A könyv saját hibamentességét ez önmagában nem bizonyítja. A böngészőautomatizálás a bővítményt nem kapcsolta ki, ezért tiszta profilú konzoltesztet nem állítok.

A hatrészes szerkesztési ellentmondást és a mobilos DOCX-linket javítottam. A helyi 375 px-es böngészőtesztben a PDF és a DOCX is látható.

A frissített kiegészítő ellenőrzésben a tananyag adatbázisa 56 bejegyzést tartalmaz, ebből 54 számozott fejezet és 502 alfejezet. Az 56 bejegyzésbe a számozatlan bevezető/kezdő tartalmak is beleszámítanak. A hat tanulási rész az I–VI. részeket jelenti.

A keresőtesztben a 375 px széles nézetben a „Ytong falazás” kifejezés egy releváns találatot adott, és a találati előnézetben látszott a 10. fejezet. A találat megnyitását az automatizált felületkezelésből nem sikerült megbízhatóan igazolni. A böngésző konzoljában észlelt egyetlen hiba a telepített Edge-bővítmény saját `chrome-extension://` kódjából érkezett; ez nem a könyv JavaScript-hibája. A teljes hibamentesség, az összes fejezet minden műszaki adatának szakmai újraszámolása és független mérnöki tanúsítása nem történt meg.

A csomag összeállításának végső ellenőrzésekor négy, korábban kimaradt `images_v9` ábrahivatkozást találtam. A mappát hozzáadtam a Netlify-csomaghoz. A könyv mind a 30 egyedi ábrahivatkozásának helyi fájlja megvan, és az éles Netlify-címen végzett párhuzamos HTTP HEAD ellenőrzés mind a 30 esetben sikeres (200-as válasz) volt.

