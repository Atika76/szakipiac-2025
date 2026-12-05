# SzakiPiac 360 – bevezető árak és egységes vásárlás

## Jóváhagyott végösszegek

Egyszeri hozzáférések, automatikus megújulás és ismétlődő terhelés nélkül.

| Termék | Végösszeg | Időtartam |
|---|---:|---:|
| Ingyenes alapfunkciók | 0 Ft | Korlátlan |
| SzakiPiac 360 Alap | 1 490 Ft | 30 nap |
| SzakiPiac 360 PRO | 3 990 Ft | 30 nap |
| Szaki Digitális Csomag | 5 990 Ft | 30 nap |
| Gipszkarton PRO | 1 490 Ft | 30 nap |
| Burkolattervező PRO | 1 490 Ft | 30 nap |
| Árajánlat-készítő | 990 Ft | 30 nap |
| KivitelezésPRO | 1 490 Ft | 30 nap |
| Energia Advisor 3D PRO | 990 Ft | 30 nap |
| Ingyenes hirdetés | 0 Ft | 7 nap |
| Prémium hirdetés | 990 Ft | 14 nap |
| Extra hirdetés | 1 990 Ft | 30 nap |

A napi asszisztens, a munka- és közbeszerzésfigyelő és a kőműves könyvsorozat ingyenes marad. A könyvhöz továbbra sem kell regisztráció. A Lakás- és háztervező 3D fejlesztés alatt áll, nem értékesíthető. Az Építési Napló saját fiókja, adatbázisa, díjai és kreditrendszere változatlan.

## Jogosultságok és tényleges funkciók

- Az Alap csomag tartalmazza az árajánlatkészítést, a mentést, a PDF-et és az eredeti Alap szolgáltatásokat, AI-kerettel együtt.
- A PRO és a Digitális csomag tartalmazza mind az öt önálló fizetős alkalmazást, valamint a profit- és dokumentumeszközöket és a felhőmentést. Ezeknél nem kell külön alkalmazásvásárlás.
- A Digitális csomag Építési Naplóhoz kapcsolódó szolgáltatásai és saját logós ajánlatai a Napló meglévő feltételeihez tartoznak; a Napló saját fiókja megmarad.
- A gipszkarton alap számítás és az egyszerű, egyfelületes projekt helyben használható. Az új összetett/többfelületes projektek, nyílások és részletes költségek számítását a `premium-planner` a teljes eredeti motorral végzi, szerveroldali jogosultság-ellenőrzéssel.
- A burkolási alap számítás helyben marad. Az új PRO szabásjavaslat és a többfelületes összesítőbe hozzáadás szerveroldali ellenőrzést és az eredeti számítási függvényeket használja.
- Az Energia Advisor helyi számításai változatlanok; az önálló PRO jogosultság az alkalmazás felhőmentését is megadja. Nem hirdetünk hozzá nem létező új számítási funkciókat.
- A korábbi helyi fájlok és felhőprojektek lejárat után is megnyithatók és exportálhatók. A fizetős új szerkesztéshez/számításhoz és felhőmentéshez aktív jogosultság és internet kell.
- Az önálló és a csomagból származó jogok összeadódnak. Egy jog lejárata nem szünteti meg a másik aktív jogot. Az önálló alkalmazás hosszabbítása a hátralévő idő végéhez adja az új időszakot.
- A csomag alkalmazáslistája a vásárlási/ajándék jogosultságban rögzül. Egy későbbi katalógusmódosítás nem veszi el a korábbi szerződés tartalmát.

Az eredeti számítási motorok megmaradtak. A helyi, korábbi tervek olvasásához és exportálásához szükséges számítási kód nem kerül törlésre; a szerver külön ellenőrzi a fizetős számítási kéréseket és az adatbázisba írást. A kliens saját fájljaihoz és a korábban letöltött kódhoz való hozzáférés nem vonható vissza távolról.

## Központi árkezelés

Az árak forrása a `sp360_products`; a nyilvános, csak olvasható `sp360_catalog()` az aktuális akciós végösszeget is visszaadja. A `360/pricing.js` ezt használja a főoldalon, az angol oldalon, az alkalmazáskártyákon és a külön alkalmazásokban. A vásárlófelület a központi csomagok mellett az önálló alkalmazásokat is felsorolja.

Az adminisztráció **Csomagok és árak** lapján módosítható az ár, időtartam, csomagszint, alkalmazáslista, akciós ár és időszak, jóváhagyás és értékesítés. A meglévő **Jogosultságok** lap kezeli az ajándékot és a hosszabbítást. Előnézet, indoklás és naplózás szükséges; nem adminisztrátor nem módosíthatja ezeket. A következő oldalbetöltés közvetlenül az adatbázis új adatait olvassa, új telepítés nélkül.

A régi `plan_360_30d` termék új vásárlásból kivezetett, az előzményekből nem törölt. Korábban létrehozott rendelését továbbra is a saját rögzített feltételei alapján lehet ellenőrizni.

## Fizetés és értesítések

A meglévő **SzakiPiac Fizetes** PayPal-alkalmazás Client ID-ja egyezik az eredeti weboldaléval. Ugyanennek a változatlan éles alkalmazásnak a meglévő titkos kulcsa került a Supabase szerveroldali titkai közé. Új PayPal-fiók, alkalmazás vagy Sandbox nem készült; a Google-, Groq-, Resend- és más meglévő titkok változatlanok.

A rendelés összege és alkalmazáslistája a szerveren rögzül. A PayPal által igazolt összeg, pénznem, rendelés és rögzített termék alapján, egy tranzakcióban keletkezik a jogosultság és a vásárlási értesítés. Újrafeldolgozás nem ad újabb időszakot. A sikertelen, meg nem erősített vagy más tulajdonoshoz tartozó fizetés nem ad hozzáférést. Az adminisztrátori teljes hozzáféréshez nem jelenik meg vásárlási kötelezettség.

A meglévő Resend-küldés, értesítési sor, lejárati ütemezés és felhasználói leiratkozások megmaradtak. A vásárlási, ajándékozási, hosszabbítási és lejárati események az eredeti értesítési rendszerbe kerülnek. A bevezető árazás tesztjei nem küldtek ügyféllevelet.

## Adatbázis és kiadási sorrend

1. Ellenőrzött, titkosított helyi állapotmentés, az eredeti függvények és felhasználói adatok mentésével.
2. `202612050004_360_introductory_pricing.sql`: árak, akciók, nyilvános katalógus, rögzített csomagtartalom, összeadódó jogok és időmegőrző hosszabbítás. Az értékesítés kiadás közben kikapcsolt.
3. `202612050005_preserve_quote_workflow.sql`: a fizetős tartalomszerkesztés védelme mellett a meglévő ügyféloldali ajánlatmegtekintés és döntési folyamat működik tovább.
4. `202612050006_workspace_paid_access.sql`: profit- és dokumentummentés csomagszintű szerveroldali védelme; az anyagszámítás és a korábbi mentések olvasása megmarad.
5. `premium-planner` és a frissített `paypal-order` telepítése, JWT-ellenőrzéssel; éles, saját adminfiókos számítási és hozzáférési próba.
6. Weboldal kiadása, majd a jóváhagyott nyolc termék értékesítésének bekapcsolása a meglévő éles PayPal-hitelesítés ellenőrzése után. A végleges állapot külön helyi kiadási jelentésben szerepel.

A módosítások nem törölnek felhasználót, hirdetést, projektet, vásárlást vagy jogosultságot. Az adatbázis első módosítása előtt az éles rendszeren visszagörgetett próba is lefutott. A teljes natív PostgreSQL-mentés korábban jelzett korlátozását ez a kiadás nem változtatja meg.

## Ellenőrzések és határok

- 265 programteszt; a gipszkarton motorok megőrzési ellenőrzése és 18 eredeti burkolási számítási/ellenőrző függvény külön változatlanságvizsgálata.
- 17 új, valódi PostgreSQL-alapú árazási/jogosultsági próba, köztük rögzített ár, akció, csomagtartalom, ismételt fizetés, hosszabbítás, lejárat és nyilvános ajánlatfolyamat.
- A korábbi 22 platform-adatbázispróba és 12 adminisztrációs/értesítési adatbázispróba.
- Valódi Edge böngészővel 1440, 768 és 390 képpontos új működési próbák: árak, mentés, szerveres számítás, lejárat utáni olvasás/export, admin ármódosítás megjelenése telepítés nélkül.
- A korábbi 16 böngészős ellenőrzés: közös navigáció, mobilméretek, ingyenes könyv, nyelvek, önálló telepíthetőség, offline projekt és alkalmazásonként elkülönített frissítés.
- Két független felhasználói fiókot és admint utánzó helyi próbák valódi Supabase-klienssel és PostgreSQL-lel: fiókbeállítások, ajándék, jogosultság, felhőmentés, hírek, értesítési beállítások és mobil fiókmenü.
- Éles PayPal OAuth: HTTP 200, a meglévő kulccsal. Éles katalógus és két eredeti számítási motor: HTTP 200. Névtelen PRO-kérés: HTTP 401. Ezek nem hoztak létre rendelést, pénzmozgást vagy ügyféllevelet.

Valódi pénzzel járó új vásárlás/capture nem történt. A fizetés feldolgozását helyben szimulált PayPal-válasszal, valódi PostgreSQL-ben teszteltük; a meglévő éles fiók hitelesítését ténylegesen ellenőriztük. A mostani mobilvizsgálatok valódi böngésző mobilméretű nézetei; új fizikai telefonos próbát ez a kiadás nem állít.
