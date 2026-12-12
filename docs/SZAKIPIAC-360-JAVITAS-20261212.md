# SzakiPiac 360 – célzott kezelhetőségi javítások, 2026. december 12.
A meglévő 2026-12-05 árak, termékek, számítási motorok, PWA-k, PayPal- és Supabase-rendszer megtartásával.

## Változások
- Egységes bejelentkezési menü és böngészőfül-ikon; a főoldali hirdetések felesleges menüpontja kikerül. A PWA-k külön ikonja és közvetlen indítása megmarad.
- Fiók: áttekintés, alkalmazások, projektek, értesítések, csomagok, beállítások, hírek külön füleken. Értesítés teljes szövege párbeszédablakban; egyedi vagy tömeges törlés a saját fiókból. Az eredeti esemény- és pénzügyi adatok megmaradnak.
- Üzenetek: beszélgetésre ugrás, korlátozott magasságú üzenetlista, saját példány vagy beszélgetés elrejtése (a másik fél példányát nem érinti).
- Admin: egy belépési ponton belül az eredeti adminmodulok újrafelhasználása; az admin menükből a párhuzamos régi felületre váltás megszűnik. A módosítás indokát automatikusan rögzíti a rendszer; a megerősítés megmarad.
- Magyar állapotok, közérthető módosítási összefoglalók, lapozható értesítési sor és napló; a technikai adatok lenyithatók. A lezárt tételek archiválása ezen a böngészőn tárolt nézetbeállítás, nem adatbázisból történő törlés.
- Ár-adatbázis: kereshető, csoportosított, reszponzív beviteli mezők, csak módosított sorok mentése.
- Aktív terméknél megnyitás, nem új vásárlás; aktív azonos vagy magasabb csomagot a szerver is ellenőrzi. A meglévő fizetésaktiválási útvonal és az eredeti árak maradnak.
- Új piactéri hirdetéshez push-esemény az értesítést engedélyező fiókoknak; a napi e-mail összefoglaló választása nem tiltja le az azonnali munka-push-t. Az eszközengedély továbbra is szükséges. A tényleges kézbesítés a már meglévő szerveroldali szolgáltatótól és ütemezéstől függ.

## Ellenőrzés
- `node --test tests/*.test.cjs` – automatizált, élő adatokat nem módosító tesztek.
- `node tests/usability-postgres.cjs` – elkülönített PGlite adatbázisban személyes törlés, jogosultság, push-sor és indoklás; a futtatáshoz a meglévő PGlite tesztfüggőség szükséges.
- `node tests/usability-browser.cjs` – helyi Playwright/Chromium, külső szolgáltatások helyi helyettesítőkkel; a futtatáshoz működő Chromium és Playwright szükséges.
- A jelen környezetben a Chromium tényleges binárisa és a PGlite csomag hiányzik. A két utóbbi ellenőrzés ezért még nem igazolt. Valódi e-mail, push, fizetés és éles DB-módosítás nem történt.

## Kiadás (csak jóváhagyás után)
1. Mentés és ellenőrzés a meglévő Supabase-projektben; előző migrációk meglétének igazolása.
2. Új, additív migráció: `supabase/migrations/202612120001_360_usability.sql`. A migráció adatbázis-tesztje előfeltétel a kiadás előtt.
3. Frissítsd a meglévő `paypal-order` és `munkafigyelo-push` Edge Functionöket. A titkos beállításokat ne változtasd meg.
4. Próba a meglévő adminfiókkal, valamint külön normál felhasználóval; desktop és mobil; engedélyezett push-eszközre célzott ellenőrzés. Élő vásárlás csak külön jóváhagyással.
5. Csak ezután egyesítés a fő ágba és a szokásos webes kiadás.
