# Változásnapló

A MeshCrowd minden jelentős változása. A legújabb elöl. Formátum: [Keep a Changelog](https://keepachangelog.com/).

### 2027-01-02

#### Javítás: a szerver lefagyott mentés és értesítés-ellenőrzés közben
- A biztonsági mentések (ütemezett, kézi és a visszaállítás előtti) külön szálon futnak, így az írásuk már nem tartja fel a kéréseket, ami merevlemezen sok másodperces fagyást okozhatott (a lemez a mentés alatt továbbra is terhelt). Frissített szerver kell hozzá.
- Egy csevegés elolvasása vagy egy üzenet törlése már nem olvassa be a lemezről a tárolt értesítéseket, hogy kiderüljön, ki kapott értesítést; ez egy-két másodpercre lefagyaszthatta a szervert. Az adatbázis az első indításkor egy új indexet kap.
- Az adatbázis lemezre mentése már nem üríti ki a szerver adatbázis-gyorsítótárát, és 30 másodperc helyett 5 percenként fut.

### 2027-01-01

#### Javítás: az adatbázis mentésekor a szerver 30 másodpercenként egy pillanatra lefagyott
- Az adatbázis lemezre mentése (30 másodpercenként) már nem a kéréseket kiszolgáló szálon fut, így az üzenetküldés, az olvasás és a socketek nem várnak rá; merevlemezen ez a leginkább érezhető. Frissített szerver kell hozzá.
- A tétlen kapcsolatok 5 helyett 65 másodpercig élnek, így küldéskor nem kell először új titkosított kapcsolatot nyitni.
- A szervernapló jelzi, ha egy szöveges üzenet küldése egy másodpercnél tovább tartott, ha a szerver fél másodpercnél hosszabb időre lefagyott, és ha az adatbázis-mentés egy másodpercnél tovább tartott.

### 2026-12-28

#### Javítás: Android app
- Egyszerre több fájl is kiválasztható (képek, videók, dokumentumok), és a „Fénykép vagy videó” már videót is kínál. Az új APK kell hozzá.
- Ha megosztottál valamit a MeshCrowdba, utána egy értesítésre koppintva már nem nyílik meg egy második példány az alkalmazásváltóban. Az új APK kell hozzá.
- A frissítés nem vész el, ha az Android előbb a telepítés engedélyezését kéri, vagy ha megszakítod a telepítőt; az app azt a letöltést is elutasítja, amely mellé települne frissítés helyett. Az új APK kell hozzá.

#### Javítás: telefonos felület
- A hosszú fájlnevek már nem tolják ki a képméret-választót a képernyőről.
- Legfeljebb 5 fájl csatolható, ahogy a szerver engedi; sikertelen küldés helyett üzenet jelenik meg (akkor is, ha a hosszú üzenetből fájl lesz).

#### Javítás: az új emojik üres téglalapként jelentek meg
- A telefon billentyűzetén beírt emoji a PC-n üres téglalapként jelenhetett meg. A túl régi emoji-betűkészletű PC-k most egy mellékelt Noto Color Emoji betűkészletet töltenek be (2 MB, csak ha szükséges) a saját betűkészletükből hiányzó jelekhez. Frissített szerver kell hozzá.

### 2026-12-25

#### Új: gyorsműveletek az asztali tálcamenüben
- Jobb kattintás a tálcaikonon (Windows kliensek): Állapot (Elérhető, Távol, Ne zavarjanak, Láthatatlan; az aktuális be van pipálva), hívás közben némítás és süketítés, valamint a felhasználói beállítások. Frissített kliens és szerver kell hozzá.

### 2026-12-23

#### Javítás: a vizuális témaszerkesztő gombja megjelent telefonon
- A telefonos felület már nem kínálja a vizuális témaszerkesztőt, mert nem fér el a telefon képernyőjén. Az előre beállított témák és a színválasztók megmaradtak.

### 2026-12-22

#### Javítás: az asztali tálcaikon „Nem elérhető” színe sosem jelent meg
- A „Nem elérhető” állapothoz választott szín mostantól érvényesül az olvasatlant jelző tálcaikonon, ha láthatatlan vagy. A beállítás leírása azt is elmondja, mikor látszanak a státuszszínek.

#### Változás: megújult a projekt weboldala és wikije
- Új képernyőképek és bemutatóvideók (asztali és telefonos, angolul és magyarul) feliratokkal és háttérzenével, kitalált demóközösséggel; az arcok mesterséges intelligenciával készültek, a források a `docs/assets/CREDITS.md` fájlban vannak.
- A funkciók, a kezdőlap és a galéria bemutatja a zenelejátszót, a térbeli hangot, a vizuális témaszerkesztőt és a barátjelölés-számlálót; a wiki zenelejátszó-szakaszt kapott. A magyar oldalak a magyar felületet mutatják.

#### Új: vizuális téma szerkesztő
- Beállítások > Megjelenés > „Vizuális szerkesztő megnyitása”: egy mintacsevegő-ablak frissül közben, ahogy színeket, átmenetet és betűtípust választasz. Az előnézet egy részére kattintva annak a színéhez ugrasz. Semmi sem mentődik, amíg az Alkalmaz gombot meg nem nyomod; a régi választók változatlanok.

#### Új: piros számláló a megválaszolatlan barátkéréseknél
- A bejövő barátkérések piros számot mutatnak a Barátok felirat mellett, a „Függőben” lapon és a kezdőlap ikonján, amíg el nem fogadod vagy el nem utasítod (a telefonon már volt).

#### Javítva: értesítések törölt üzenetekről
- A telefon már nem jelez olyan üzenetet, amit olvasatlanul töröltek, és a már kiírt értesítést a következő lekérdezéskor leveszi (a régieket is). A webes és az asztali kliens eltávolítja a törölt üzenet tevékenységbejegyzését, és frissíti a törölt szálüzenet olvasatlan pontját.

#### Változás: nincs „kliens letöltése” gomb az alkalmazásokban
- A szerversáv letöltés gombja el van rejtve az asztali kliensben, az Electron kliensben és az Android alkalmazásban.

#### Új: `account unread <felhasználó>` konzolparancs
- Felsorol mindent, ami egy fiók olvasatlan-jelzésébe számít: privát üzeneteket, csatornákat, szálakat, függő barátkéréseket és új kitűzéseket, az üzenetazonosítókkal és olvasási pozíciókkal.

#### Javítva: a frissítés-ellenőrzés megmondja, mikor nyílik újra a GitHub korlátja
- Ha a GitHub korlátozza a hálózatodról érkező frissítés-ellenőrzéseket (óránként 60), a Launcher mostantól azt mondja, „próbáld újra ekkor: HH:mm”, az általános hibaüzenet helyett. Minden frissítő addig nem kérdez újra. Csak a Launcher mutatja az üzenetet; a kliensek a rövid, általános üzenetet adják.

### 2026-12-17

#### Változás: a húzásnál megjelenő szín elengedéskor eltűnik
- A színfolt nem marad kint a frissítés alatt, csak a forgó kör.

#### Javítva: a telefon a más eszközön már elolvasott üzeneteket is jelezte
- Ha a gépen olvastál el valamit, a telefonos alkalmazás megnyitásakor megjelenhetett az „új üzenet” sáv, sokszor látható piros vonal nélkül. A szerver mostantól megmondja a telefonnak, meddig olvastál.

#### Javítva: a telefon a már elolvasott üzeneteket újra újnak mutatta
- Ha az alkalmazást értesítésből nyitottad meg és olvasottnak jelölted az üzeneteket, a következő indításkor visszajött a piros vonal és a sáv. A telefonon tárolt indulási másolat mostantól megjegyzi, mit olvastál el.

#### Változás: a telefonos felület nem nagyítható csippentéssel
- A listák, csevegések és menük nem nagyíthatók csippentéssel. A képnéző saját nagyítása megmarad.

### 2026-12-16

#### Javítva: a szálba érkező válasz is olvasatlanná teszi a csatornát és a szervert, az olvasatlan csatornák pöttyöt kapnak
- Szálba érkező válasznál szólt a hang, de a csatornán és a szerveren nem látszott semmi. Mostantól jelölve vannak, és a szerver "Megjelölés olvasottként" menüpontja a szálválaszokat is elintézi. Az olvasatlan csatornák a vastag szöveg mellett pöttyöt is kapnak a bal szélen.

#### Javítva: nem volt olvasatlan jelzés a még meg nem nyitott szervereken (gépi kliens és böngésző)
- Egy másik szerveren érkező új üzenetnél szólt a hang, de a szerveren nem jelent meg pötty, amíg az indítás óta egyszer meg nem nyitottad. A többi szervered csatornalistája mostantól indítás után a háttérben betöltődik, így a pötty azonnal látszik.

### 2026-12-15
#### Javítva: ha egy csatornát elolvasol az egyik eszközödön, a többin eltűnik az értesítés
- A telefonon elolvasott csatorna vagy szál értesítése a gépen megmaradt (csak a DM-ek szinkronizáltak). A szerver mostantól szól a többi bejelentkezett eszközödnek az olvasásról, így a gép is eltünteti. A fordított irány (gépen olvasol, a telefon értesítése eltűnik) eddig is működött.

#### Kiadás: 3.34 (előzetes kiadás)
- A 2026-12-15-i változások 3.34-ként jelennek meg, Android versionCode 37. A 3.33 marad a stabil kiadás.

#### Módosítva: húzásos frissítés a chatekben
- A chat aljánál felfelé húzva mostantól színes elmosódás követi az ujjat a "Frissítés" felugró helyett, betöltés közben pedig kis áttetsző körforgó jelenik meg.

#### Javítva: a telefon régi adatot mutatott push értesítésből megnyitás után
- Ha az értesítés még a hálózat előtt indította az appot, az újraindításig offline módban maradt, ezért a húzásos frissítés a chat régi példányát mutatta. Mostantól a hálózat használhatóvá válásakor és az app előtérbe kerülésekor kilép ebből. (Új APK kell hozzá.)

#### Javítva: a chat lehúzásos frissítése a telefonon régi példányra cserélhette a chatet
- Értesítésből megnyitott chatben a lehúzásos frissítés az értesítésig tartó üzenetekre cserélhette a chatet az app újraindításáig. Az üzenetlistákat mostantól mindig frissen kéri le a szerverről, nem a telefon HTTP-gyorsítótárából.

#### Új: térbeli hang a hanghívásokban (alapból kikapcsolva)
- Új beállítás a Beállítások, Hang és videó alatt: a többieket magad körül egy térképen helyezheted el, és mindenkit abból az irányból hallasz. Fejhallgatót érdemes használni.
- Hívás közben egy térkép gomb kerek térképet nyit, középen te vagy. Az embereket bárhová húzhatod, vagy használhatod a Kör, Rács, Véletlen és Alaphelyzet gombokat. PC-n, böngészőben és telefonon (érintéssel) is működik, közvetlen és szerveren át menő hívásban is.
- A helyek nincsenek elmentve: minden hívás egyenletes körrel indul, és akit nem mozgattál, azt újra elosztja a program, ha valaki csatlakozik vagy kilép.

#### Javítva: a munkamenet élettartama értelmetlen értékeket is elfogadott
- Az admin munkamenet-élettartam mostantól csak egész napokat fogad el 0 (soha nem jár le) és 3650 között. Negatív vagy óriási számot korábban eltárolt, az óriási pedig elronthatta a bejelentkezést.

#### Változás: egységes mentés a beállításoknál
- Az egyszerű beállítások azonnal érvénybe lépnek, ahogy átállítod őket, a mező mellett rövid "Mentve" jelzéssel: Adatvédelem és biztonság, Letöltések, és az admin Áttekintés (regisztráció, munkamenet élettartama, mellékletek, jegyzetek). A szövegmezők a mezőből kilépve vagy Enterre mentenek, és ha a szerver elutasítja, visszaáll a régi érték egy üzenettel.
- Azok az űrlapok, amelyek azt érintik, ki mit láthat vagy tehet, vagy összetartoznak (fiók, állapot, szerver áttekintés, üdvözlő üzenet, szerepkörök, hívásbeállítások, biztonság, AI, példány, botok, automod, meghívók), megtartják a Mentés gombot. Mostantól "Mentetlen módosítások" sávot mutatnak Mentés és Elvetés gombbal, és rákérdeznek, mielőtt bezárod az ablakot vagy fület váltasz függőben lévő szerkesztéssel.

#### Javítva: gyorsabb indulás Androidon, értesítésből is
- Az alkalmazás azonnal kéri a szerver oldalát, a betöltőképernyő fölötte látszik, ahelyett hogy előbb egy betöltő oldalt mutatna és csak utána indítaná a kérést. Lassú kapcsolaton nagyjából egy másodperccel gyorsabb.
- Új APK kell hozzá.

#### Új: hardveres gyorsítás kikapcsolása (PC kliensek)
- Új beállítás a Beállítások, Asztali alkalmazás oldalon lassabb gépekhez vagy integrált videókártyához.
- Az Electron és a .NET kliensben is működik. Újraindítás után lép érvénybe; az opció mellett "Újraindítás most" gomb van.
- Új PC kliens build kell hozzá.

### 2026-12-12
#### Javítva: rövidebb betöltőképernyő a telefonon
- Az alkalmazás indulása már nem vár a nyelvek listájára.
- Szerverfrissítés után csak a megváltozott fájlok másolódnak, így az első indulás nem vár az összesre.
- A csatorna üzeneteit hamarabb kéri le.
- Csak webes telepítés kell, új APK nem.

#### Javítva: új beszélgetőpartner közvetlen üzenetének értesítése nem nyitotta meg a beszélgetést
- Az alkalmazás hibát és az üzenetlistát mutatta helyette.

#### Javítva: értesítésre koppintva a telefon sok másodpercig szürke maradt
- A beszélgetés most azonnal megnyílik a legutóbbi látogatás üzeneteivel, az újakat a szerver válasza után teszi hozzá. Korábban három kör kérést várt meg üres képernyővel.
- Csak webes telepítés kell, új APK nem.

#### Kiadás: 3.33
- A 3.33 mostantól a stabil kiadás, a 3.32 helyébe lép (Android versionCode 36). Mindent tartalmaz, ami a 3.33 nightly buildek indulása óta szerepel a listában.

#### Javítva: az emoji kereső nem találta a beépített emojikat
- Az emoji felugró ablak keresője név (angolul), rövidkód, ország vagy kategória alapján találja meg a beépített emojikat, a szerver emojikat név alapján. Telefonon is.

#### Új: képes ikon a privát jegyzetekhez
- A Jegyzetek elem ikonja feltöltött kép is lehet, nem csak emoji.
- A bal oszlopban az elem melletti fogaskerék nyitja meg a beállításait (telefonon a jegyzetek fölött van).
- Web telepítés és szerverfrissítés szükséges.

#### Új: ellenőrzőlista sorrend, listánként
- Az ellenőrzőlista űrlapján új „Sorrend” beállítás van: a be nem jelöltek legfelül (alapértelmezett), a be nem jelöltek legalul, vagy Ki. Minden lista maga tárolja (a Jegyzetekben a titkosított jegyzeten belül).
- Kikapcsolt rendezésnél a lista egy kis gombot kap a szerkesztés gomb mellett. Ez be- és kikapcsolja a húzást (bekapcsolva sárga keret), így telefonon görgetés közben nem mozdul el véletlenül semmi.
#### Új: privát jegyzetek linkjei és saját neve
- A jegyzetekben az http/https linkek kattinthatók.
- A Jegyzetek elem melletti fogaskerék átnevezi a Jegyzetek elemet, és emoji ikont ad neki (csak te látod; az Alaphelyzet visszaállítja).
#### Új: névszín forrása
- Beállítások > Megjelenés: válaszd a saját névszínedet és effektedet vagy a szerver szerepkörszíneit azokon a szervereken, ahol használhatod a sajátodat. Mások a következő frissítésükkor látják a változást.
#### Javítva: a telefonos csevegés a legújabb üzenetre ugrott
- Megnyitáskor először az előző látogatás üzenetei látszanak; ha a friss lista megérkezése előtt feljebb görgettél, a nézet egyszer az aljára ugrott. Mostantól megtartja a helyed.
- Webes frissítés és szerverfrissítés kell (az adatbázis új ellenőrzőlista-oszlopot kap).

### 2026-12-11
#### Javítva: a telefonos alkalmazás induláskor fél percekre beragadt
- A telefonos oldal minden induláskor mind a 200-nál több gyorsítótárazott fájlját újra ellenőrizte a szerveren. Ezek a kérések elfoglalták a kapcsolatokat, így az üzenetek és listák mögöttük várakoztak, mobilhálózaton különösen. Mostantól egyetlen kérdést tesz fel („változtak a szerver fájljai?”), és csak akkor tölt le újat, kettesével.
- A stíluslapok betöltése alatt a töltőképernyő helyett nem jelenik meg üres szürke képernyő.
- Csak szerverfrissítés kell, új alkalmazás nem. A javítás a frissítés utáni második indítástól érvényes.

#### Változás: a saját névszínhez és effekthez jogosultság kell
- Új „Saját névstílus” jog a szerver szerepkörein (Szerverbeállítások > Szerepkörök) és a stábszerepkörökön (Adminpanel > Stáb szerepkörök). Akinek megvan, annak a saját színe és effektje látszik a szerepkörszín helyett; mindenki más a szerepkör színét vagy sima nevet kap. A privát üzeneteket nem érinti.
- A meglévő szerver szerepkörökön, az @everyone-on is, ki van kapcsolva: frissítés után a szervereken eltűnnek az egyedi nevek, amíg be nem kapcsolod. A szervertulajdonosok és a meglévő stábszerepkörök megtartják. Az Adminisztrátor jog nem adja meg.
- Ez váltja fel azt, hogy a példány stábja mindig a saját névstílusát viselte.
- A taglistában eltűnt a korona a szervertulajdonos neve elől.
#### Javítva
- Másik névffekt választásakor a saját színek megmaradtak, ezért az új effekt ugyanúgy nézett ki, amíg ki nem törölted őket. A szerkesztőben mostantól minden effektnek saját színlistája van.

#### Új: közös hangulatjelek, matricák és hangok az egész példányra
- Az Adminpanel > Emodzsi / Matricák / Hangtár mostantól a „Minden szerver (közös)” választással indul. Amit egy oldaladminisztrátor ide tölt fel, minden szerveren és a privát üzenetekben is használható. Egy konkrét szerver kiválasztásával továbbra is annak a saját elemei kezelhetők. Az Emodzsi fül új.
- Ha egy szervernek van azonos nevű saját eleme, ott az érvényes.
- A privát üzenetekben hangtár gomb van (asztali, böngésző, telefon): a hang üzenetként megy el.
- A korábban ezeken a füleken feltöltött elemek azon a szerveren maradnak, ahová feltöltötték őket.
- Szerverfrissítés, újraindítás (az adatbázis átalakul) és webtelepítés kell hozzá. Előtte mentsd el a `data/` mappát.
#### Javítva
- A telefonos hangtárlistában a küldés előtti meghallgatás nem csinált semmit.

#### Hozzáadva: profiloszlop a közvetlen üzenetekben (asztali gép és böngésző)
- Kétszemélyes beszélgetésnél jobb oldalon a másik fél profilja látszik: fejléckép, avatar, név, közös szerverek, bemutatkozás, tagság kezdete és gomb a teljes profilhoz. Csoportos beszélgetésnél minden tag saját kártyát kap, egyszerre kettő fér el, a többi görgetéssel érhető el.
- A fejlécben lévő gombbal elrejthető vagy megjeleníthető. A rögzített üzenetek és a keresés ugyanebben az oszlopban nyílnak meg. A telefonos felület nem változott.
#### Javítva: a tag saját névszíne felülírta a rangszínét
- A szervercsatornákban és a taglistában a felhasználó saját névszíne szerverenkénti felülírásként érkezett, ezért megelőzte a rang színét, és eltűnt a névhatás is. A moderátor által beállított tagszín is elveszett. Szerverfrissítés és újraindítás szükséges.

#### Módosítva: a példány stábja megtartja a saját névmegjelenését
- Aki az Admin panel > Stáb szerepkörök közül bármelyiket viseli, minden szerveren a saját névszíne és névhatása jelenik meg, a szerver rangszíne és tagszíne helyett. Mindenki más a szerver rangszínét kapja. A szerverenkénti névkorlátozások továbbra is érvényesek.

#### Módosítva: magasabb fejléckép a profilkártyán
- A profilkártyák, a teljes profil és a beállítások előnézetének felső képe kétszer olyan magas.
#### Módosítva: a Jegyzetek felhasználónként egyetlen privát terület
- A „Jegyzetek” már nem csatornatípus. Minden felhasználónak egyetlen végpontok között titkosított Jegyzetek területe van, minden szerver csatornalistájának és a közvetlen üzenetek oszlopának a tetejére rögzítve (asztali gépen, böngészőben és telefonon).
- A korábbi Jegyzetek csatornák meglévő jegyzetei és fájljai ide olvadnak össze, a csatornák pedig a szerver első indításakor törlődnek. Frissítés előtt mentsd le a `data/` mappát.
- Admin panel > Áttekintés: az oldal adminisztrátorai kikapcsolhatják a Jegyzeteket. A funkció elrejtődik, a tárolt adat megmarad. A felhasználónkénti tárhelykorlát marad.
- Admin panel > Felhasználók > Szerkesztés: az oldal adminisztrátorai törölhetik egy felhasználó összes jegyzetét. A fiók törlése (`account delete`) a jegyzeteit és fájljait is törli.
- A szerverenkénti „jegyzetek törlése” és a jegyzetek csatornavédelme megszűnt.
- Szerverfrissítés, szerver-újraindítás és webes telepítés szükséges.
#### Módosítva
- Ha éppen üzenetet írsz, a megnyitott beszélgetésbe érkező új üzenet a legfrissebbre ugratja a nézetet, akkor is, ha feljebb görgettél. Telefonon ez szerkesztés közben is így van; asztali gépen és böngészőben a helyben szerkesztésnél a nézet a helyén marad. Föderált csatornákban is. Webes telepítés szükséges.

### 2026-12-10
#### Hozzáadva
- A Beállítások > Megjelenés > „A MeshCrowd megnyitásakor” listában van egy harmadik választás, az „Ugrás a Szerverekre”: asztali gépen és telefonon is a szervereiddel indul a közvetlen üzenetek helyett. Szerverfrissítés és webes telepítés szükséges.
#### Javítva
- Szerverindító (Launcher): bekapcsolt „Indítás a tálcára rejtve” mellett a szerver nem indult el automatikusan (szürke tálcaikon-pötty), amíg meg nem nyitottad az ablakot, frissítés után sem.
- Asztali és böngészős felület: az üzenetlista már nem villan fel minden elküldött, fogadott vagy elolvasott üzenetnél. Webes telepítés szükséges.
#### Verzió
- Innen indulnak a 3.33 nightly buildek (Android versionCode 36). A stabil kiadás továbbra is a 3.32; a 3.33 előzetes kiadásként érhető el a GitHubon.
#### Új: „Látta” a csatornákban
- Alapból kikapcsolva. A csatorna létrehozója (vagy a szerver tulajdonosa) szöveges csatorna létrehozásakor vagy szerkesztésekor választ: Kikapcsolva / legfeljebb 5, 10, 15, 20 vagy 25 tagig. Magától kikapcsol, amíg ennél többen látják a csatornát, és visszakapcsol, ha csökken a létszám, de csak onnantól számol.
- A legújabb üzenet alatt jelzés mutatja, ki látta (kattintásra lista); minden újabb üzenet menüjében ott a „Ki látta…”. A láthatatlan felhasználó csak akkor kerül fel, ha látható állapotban újra olvas. Szerverfrissítés és webes telepítés szükséges.
#### Új: a telefon felzárkózik az asztali változathoz (webes telepítés szükséges)
- Csatorna hosszan nyomása: beállítások és ikon, jogosultságok, tag meghívása, időzített némítás, mozgatás fel/le vagy kategóriába, törlés. Kategória hosszan nyomása: csatorna létrehozása, átnevezés, mozgatás, törlés.
- Szerver hosszan nyomása: meghívókód és link, események, beállítások, időzített némítás, némított csatornák elrejtése, összes csatorna mutatása, adatvédelem, szerverprofil, mappák és sorrend, valamint az Oldal menüje. A mappák már a telefonon is látszanak.
- Beszélgetés, ismerős vagy tag hosszan nyomása: a teljes asztali menü (kedvenc, időzített némítás, profil, hívás, jegyzet, becenév, bezárás, meghívás szerverre, eltávolítás, mellőzés, blokkolás, jelentés). A profillap ugyanezt kínálja.
- Csoportelőzmény törlése, „lezárta ezt a beszélgetést” sáv, szálikonok, ismerősök hangcsatorna-aktivitása, egyéni állapot, értesítési beállítások és Névjegy.
#### Hozzáadva
- Az ellenőrzőlisták (csevegésben és jegyzetben) asztalon jobb kattintással, telefonon hosszan nyomással is szerkeszthetők.
#### Új: frissítési folyamatjelző ablakok (Windows)
- Az asztali kliens, a .NET kliens és a szerver Launcher folyamatjelzőt mutat, amíg a frissítés letöltődik. A program bezárása után a frissítő saját ablakot mutat: várakozás, telepítés százalékkal, újraindítás; hiba esetén nyitva marad, és megírja, visszaállt-e az előző verzió.
- A frissítést a már lemezen lévő program és frissítő végzi, ezért mindkét ablak először az ezt a buildet hozó frissítés utáni frissítésnél jelenik meg.
#### Javítva
- Asztal: a nyitott csatorna vagy fórum görgetés közben a végére ugorhatott, ha bármi változott a szerveren (csatlakozás, becenév, csatorna- vagy kategóriaszerkesztés). A görgetési pozíció, a piszkozat és a nyitott szerkesztés megmarad. Webes telepítés szükséges.
- Telefon: a mentett üzenetekből vagy profilból való ugrás nem csinált semmit, és a szerver a beállításokból való kilépés után is a képernyőn maradt. Webes telepítés szükséges.
#### Dokumentáció
- Weboldal és wiki (EN/HU): „Ki látta”, a telefon hosszú nyomásos menüi, ellenőrzőlista szerkesztése a menüből, frissítés-ellenőrzés, két új képernyőkép, aktuális verziószámok a letöltési oldalon.
#### Javítva: elnyelt kattintás és üres Webhely-oldal
- A szerverre, Webhelyre, csatornára vagy beszélgetésre kattintás hatástalan maradhatott (a gomb csak felvillant), ha egy új üzenet vagy az ablakba visszatérés utáni szinkron a lenyomott egérgomb alatt építette újra a listát. Webes telepítés szükséges.
- A Webhely üres szürke oldalon maradhatott, ha az első kérésére sosem jött válasz. Most töltésjelzőt mutat, egyszer újrapróbálja, és szól, ha így sem sikerül. Webes telepítés szükséges.

### 2026-12-09
#### Új: frissítő
- Minden programban opcionális frissítésellenőrzés a GitHub kiadások ellen (előzetes kiadásokkal együtt), 2-3 óránként, csendben kihagyva, ha a GitHub nem érhető el. Egy kérdés: Frissítés / Most nem / Ezt a verziót kihagyom; kérdezés nélkül semmi sem települ. Minden kliens beállításaiban van Frissítések keresése gomb és be/ki kapcsoló (asztal: alkalmazásbeállítások; telefon: Te, Android beállítások; szerver: Launcher beállítások).
- Asztali kliensek: a Frissítés letölti a csomagot, ellenőrzi az SHA-256-ot, bezárja a klienst, az új `updater.exe`-vel cseréli a fájlokat (az adatok érintetlenek, hiba esetén automatikus visszaállítás) és újraindít. A szerver ugyanezt a Launcherből végzi az `update-server.exe`-vel. A kérdés nem fagyasztja le a klienst, a Launchert és a futó szervert, hívás közben pedig vár.
- Android: letölti és ellenőrzi az APK-t, majd megnyitja az Android telepítőjét. Linux/macOS: még nincs támogatva.
- Azonos verziószámú, de újraépített csomag (nightly) az SHA-256-ról ismerhető fel, és csak akkor ajánlja fel, ha a GitHub csomag-időbélyege újabb a telepítettnél (nincs visszalépés egy azonos verzió alatt visszaállított régebbi csomagra). A verzió egyetlen forrása az új `VERSION` fájl.
- Az új kliens, Launcher és APK kell hozzá (és `updater.exe` / `update-server.exe` a kiadási zipekben).
#### Javítva
- Telefon: a háttérben érkezett üzenet hiányozhatott, amíg az alkalmazást be nem zártad és újra nem nyitottad. A háttérben elakadt kérés már nem blokkolja a csevegést, a 30 másodpercnél tovább akadó lekérések pedig feladásra kerülnek. Webes telepítés szükséges.
- Telefon: a nyitott csevegés magától, csendben újra lekérdezi a szervert, ha egy lépés 20 másodpercig elakad, illetve percenként, amíg az alkalmazás látható, a görgetési pozíció mozgatása nélkül. Webes telepítés szükséges.
#### Hozzáadva
- Telefon: a legújabb üzeneten túl felfelé húzva (csevegések, szálak, fórumbejegyzések, szállisták) a szervertől lekéri az újdonságokat. A fórum és a szállista az alkalmazás visszatérésekor magától is frissül. Webes telepítés szükséges.

### 2026-12-08
#### Javítva
- Videókat és képeket tartalmazó csatornában üzenetküldéskor a nézet a tetejére vagy a legújabb üzenet fölé ugorhatott. A képek és videók már nem töltődnek újra minden frissítéskor, és a nézet alul marad, amíg nem görgetsz. Webes telepítés szükséges.
- Telefon: az üzenetformázás (spoiler, idézet, címsor, lista, kódblokk) már úgy jelenik meg, mint asztali gépen. A spoiler eddig olvasható volt.
- Telefon: az üzenetmenü új elemei: mentés a jegyzetekbe, emlékeztető, link másolása, felolvasás (csak böngészőben), a jelentéshez pedig részletek is írhatók.
- Telefon: „Látta” a privát üzenetekben, a figyelmen kívül hagyott felhasználók üzenetei összecsukva, a továbbított üzenet mutatja és megnyitja a forrását, a kitűzött üzenetre koppintva odaugrik, bot jelvény, `/wipe` a webhely adminjainak, szervernapló-bejegyzés törlése, kép átméretezése küldés előtt, fájl beillesztése, valamint az időzített üzenetek listája szerkesztéssel és törléssel. Webes telepítés szükséges.
- Az Android alkalmazás már nem nyeli el annak a fióknak a legelső értesítését, amely még sosem kapott egyet sem. Új APK és szerverfrissítés szükséges.
- A személyes jegyzet csatornák már nem kínálnak értesítési vagy némítási beállítást.
- Asztali gép: másik csatornára váltás majd visszatérés után a nézet már nem néhány üzenettel a vége fölött áll meg.
- A tálcára kicsinyített vagy elrejtett asztali/webes ablak már nem jelöli olvasottnak a nyitott beszélgetést, ami miatt a telefon nem értesített róla. Az ablak visszahozásakor lesz olvasott. Webes telepítés szükséges.
- A ponttal lezárt említés (`@nev.`) is értesíti a címzettet. Szervertelepítés szükséges.
- Hangbeállítások: a bemeneti mód (hangaktiválás, nyomd-és-beszélj, érzékenység, billentyű, késleltetés) a fiókodhoz is elmentődik, így egy új vagy törölt kliens nem a „mindig bekapcsolva” móddal indul. Amelyik gépen van saját beállítás, ott az marad. Szerver- és webes telepítés szükséges.

#### Hozzáadva
- Telefon: a csatornánkénti értesítés (minden üzenet, csak említések, semmi) beállítható a csatorna hosszan nyomásával vagy az infó képernyőjén.
- Telefon: `@` vagy `#` beírásakor személyeket, rangokat és csatornákat ajánl fel.
- Az `@nevre` kattintva megnyílik az illető profilja (PC és telefon); az említések telefonon is ki vannak emelve.
- Ellenőrzőlistán vagy szavazáson a „Szöveg másolása” a címet és minden sort másol.

### 2026-12-06
#### Javítva
- Android: a háttérben megjelent piros „megszakadt a kapcsolat” sáv még látszott, amikor visszatértél az alkalmazásba. Mostantól visszatéréskor eltűnik, és csak akkor jelenik meg újra, ha 12 másodperc múlva is megszakadt a kapcsolat; az oldal azonnal újracsatlakozik, amint a telefon jelzi a hálózat visszatértét. Webes telepítés szükséges, új APK nem kell.
- Android (és a telefonos weboldal): a háttérből visszatérve már nem villan fel a piros „megszakadt a kapcsolat” sáv. Visszatéréskor a látszólag nyitott kapcsolatot ellenőrzi az app, és másodpercek alatt újat nyit, ha a telefon alvás közben elvesztette; a beragadt kapcsolódási kísérletet 5 másodperc után újrapróbálja, a sáv pedig visszatérés után tovább vár. Webes telepítés szükséges, új APK nem kell.
- Bejelentkező képernyő: az oldal már nem rajzolja újra magát pár másodperccel a betöltés után (nyelvlista, szerverinfó, nyilvános szerverlista), ami törölte a begépelt felhasználónevet és jelszót. Webes telepítés szükséges.

### 2026-12-05
#### Hozzáadva
- Az asztali kliensek és az Android alkalmazás bejelentkező képernyőjén megjelent a „Szerver váltása” link, amely a szerverválasztót nyitja meg (mentett szerverek és nyilvános lista). Webes telepítés szükséges; az asztali kliensekhez az új build is kell.
- A bejelentkező oldal jelzi, ha még nincs más nyilvános szerver, ahelyett hogy elrejtené a részt.

#### Javítva
- Windows .NET kliens: a szerver oldala már nem tudja átállítani vagy törölni a beállított szervert.

#### Hozzáadva
- A saját Android build (`-Pteam`) előre beállított szervercímet kaphat az `android/team/default-server.txt` fájlban; friss telepítés után nem kell beírni a címet.

### 2026-12-04
#### Javítva
- A moderátor már nem némíthatja el a szerver tulajdonosát hang- és színpadcsatornákban. Szerver-újraindítás és webes telepítés szükséges.
- Tulajdonjog átadása: a hangcsatornában elnémított új tulajdonos némítása feloldódik; a mobil weben a megnyitott csevegés üzenetmezője frissül, ha változnak a jogaid; a menü csak olyan fióknál kínálja az átadást, amely fogadhatja; a változás egyszerre lép érvénybe. Szerver-újraindítás és webes telepítés szükséges.

#### Hozzáadva
- Szerver tulajdonjogának átadása: a tulajdonos átadhatja a szervert egy másik tagnak (Szerverbeállítások, Tagok, megerősítésként be kell írni a szerver nevét), és utána kiléphet. Az oldal adminisztrátorai nem írhatják ezt felül a nem saját szervereiken. Szerver-újraindítás és webes telepítés szükséges.

#### Változott
- A fejlesztés a 3.32 nightly verzióra lépett; az Android verziószám mostantól 3.32 (versionCode 35).

#### Javítva
- Szerepkör ikon: emodzsi kiválasztásakor az előnézet csak az oldal újratöltése után frissült. Szerver/web telepítés szükséges.
- Szerepkör ikon, üdvözlőképernyő és hang emodzsija: a választó mostantól egy választás után bezárul.

### 2026-12-03
#### Javítva
- A szerverfelfedezés Site-okat is listázott. Minden Site már minden felhasználónál megvan, ezért csak a csevegőszerverek jelennek meg. Szerver-újraindítás szükséges.
- Az a fiók, amely egy Site létrehozásakor le volt tiltva, sosem kapta meg azt a Site-ot. Az új Site-ok már tartalmazzák, a meglévőknél a következő szerverindításkor egyszer pótlódik.

### 2026-12-02
#### Változott
- Az animált szerverikonok állnak, és csak a megnyitott szervernél, illetve amíg az egér fölöttük van, játszódnak le. A szerver- és Site-beállítások ikonelőnézete továbbra is animál. Szerver/web telepítés szükséges.
- A videók előnézeti képei mostantól egyenként készülnek, így egy sok videót tartalmazó csatorna megnyitása már nem lassítja le a szervert. Szerver-újraindítás szükséges.

#### Javítva
- Szerver- és Site-ikonok: az .apng kiterjesztésű fájlt a feltöltés elutasította. Szerver-újraindítás szükséges.
- Az animált GIF szerverikonok állóképnek számítottak, mert a feltöltések .png néven tárolódnak. Szerver/web telepítés szükséges.
- A témák nem érték el a bal alsó felhasználói sávot (és a fölötte lévő hívássávot sem); most mindkettő követi az oldalsáv színét és színátmenetét, a név pedig világos témán is olvasható marad. Szerver/web telepítés szükséges.

#### Új
- Tizenkét új téma a Beállítások > Megjelenés alatt, többségük színátmenettel: Aurora, Ocean Deep, Ember, Rose Dusk, Dusk Horizon, Synthwave, Graphite, Nord Frost, Matrix (fix szélességű betű), Mint Light, Sky Light és Parchment (talpas betű). A szöveg kontrasztját minden előbeállításnál teszt ellenőrzi.
- A téma külön színátmenetet adhat a szerversávnak és az oldalsávnak (kezdő- és végszín, szög), a háttér-színátmenettől függetlenül. Része az exportált téma CSS-nek. Szerver/web telepítés kell hozzá.

#### Javítva
- Android: hálózat nélkül (vagy ha a szerver nem válaszol) az alkalmazás a korábban betöltött tartalomból nyílik meg a „Nem érhető el a szerver” oldal helyett, és a hálózat visszatértekor magától újratölt. Android 3.31 kell hozzá (újraépített APK).

### 2026-12-01
#### Biztonság
- Android: a szerver gépének másik portjára, vagy a szervercímmel kezdődő hasonló gépnévre mutató hivatkozás az alkalmazáson belül nyílt meg. Mostantól a böngészőben nyílik meg. Android 3.31 szükséges.

#### Dokumentáció
- Wiki: új „A szerver címének megváltoztatása” szakasz. A régi címen mentett személyes jegyzetek az új domainen, sémán vagy porton nem nyílnak meg, újbóli bejelentkezés után sem.

#### Javítva
- Személyes jegyzetek: fájlokat nem lehetett jegyzetcsatornára húzni. A ráejtett fájlok most a jegyzethez csatolódnak, a csatolás gombbal azonos korlátokkal. Szerver/web telepítés szükséges.
- Android: egy Site új lapon nyíló hivatkozása az egész alkalmazást egy navigáció nélküli oldalra cserélte. A saját szerver Site-oldalaira mutató hivatkozások most a Site nézetben, az eszköztár alatt nyílnak meg. Szerver/web telepítés szükséges.
- Android: ha más oldal váltja fel az alkalmazást, a Vissza gomb visszahozza a MeshCrowdot. Android 3.31 szükséges.
- Android és mobil web: az alkalmazás figyelmen kívül hagyta a profil „Folytatás onnan, ahol abbahagytam” beállítását, ezért mindig az Üzenetek lapon indult. A beállítás most érvényes, amíg a Te lapon nem választasz „Kezdőképernyőt”; a kettő közül a később módosított számít. A folytatás visszaállítja az aktív lapot és a nyitva hagyott csevegést, fórumot, jegyzetcsatornát vagy Site-ot, a bezárt csevegést pedig már nem nyitja újra. Hívásba nem lép vissza. Szerver/web telepítés szükséges.

### 2026-11-30
#### Javítva
- Android és mobilweb: nem jelent meg a piros „új üzenetek” vonal azoknál az üzeneteknél, amelyek akkor érkeztek, amikor az alkalmazás a háttérben volt. Az alkalmazás ilyenkor is kapcsolatban marad, ezért online-nak számított; a rejtett alkalmazás mostantól offline-nak számít, a nyitva hagyott beszélgetésben is.
- Minden kliens: a piros „új üzenetek” vonal a beszélgetés megnyitásakor azonnal eltűnhetett, mert az alkalmazás saját görgetése olvasásnak számított. Mostantól megmarad, amíg te magad le nem görgetsz az aljára, vagy el nem hagyod a beszélgetést.
- Az üzenetmezőre húzott fájl kétszer vagy többször is csatolódhatott, leginkább a privát üzeneteknél. Az asztali és webes csevegést érintette, a párosított szerverekről megosztott csatornákat is.
- Android és mobilweb: a Szerverek fül mostantól az utoljára megnyitott szerveren nyílik meg, az alkalmazás bezárása után is. Az Oldalakat nem jegyzi meg; egy Oldal megtekintése után az utolsó csevegőszerver jön vissza.
- Az Oldalak már nem számítanak közös szervernek a profilokon, és a „Meghívás szerverre” menü sem kínálja fel őket.

#### Módosítva
- A jelölőnégyzetek és választógombok új stílust kaptak a webes, a mobil- és a PC-s kliensben, a PC-s csatlakozási képernyőn is.

A szerver/web telepítése és a szerver újraindítása szükséges. Új APK nem kell. A PC-s csatlakozási képernyő új jelölőnégyzetéhez új PC alkalmazások kellenek.

### 2026-11-29
#### Biztonság
- Csak a „Bármely szerver kezelése” jogosultsággal rendelkező oldaladminisztrátorok (a tulajdonos, és akinek a tulajdonos megadja) állíthatják be, hogy egy szerver automatikusan felvegyen minden új fiókot. Eddig ezt bármely felhasználó megtehette nyilvános szerver létrehozásakor vagy a beállításaiban. A többiek elől az opció mostantól rejtve van. Ahol már be van kapcsolva, ott megmarad; a szerver kezelői kikapcsolhatják. A szerver/web telepítése és a szerver újraindítása szükséges; új APK vagy asztali kliens nem.

#### Módosítva
- A „Bármely szerver kezelése” oldaljogosultság leírása mostantól megemlíti az Oldalakat és az automatikus csatlakozást. A weboldal wikije (angolul és magyarul) leírja, ki kapcsolhatja be az automatikus csatlakozást, és hogyan adható meg a jogosultság.

### 2026-11-29
#### Hozzáadva
- Csatornavédelem, 3.30-as verzió: a szerver tulajdonosa külön kapcsolókkal védheti a szöveges, bejelentés, csak olvasható, fórum és jegyzet csatornákat. Alapból mind ki van kapcsolva. Csak az adott szerver tulajdonosa módosíthatja őket (sem szerepkör, sem Adminisztrátor, sem a példány adminisztrátora), és mindenkire vonatkoznak, a tulajdonosra is. Privát üzenetekre, csoportos privát üzenetekre, hang- és színpadcsatornákra nem terjed ki.
  - Képernyőkép és képernyőfelvétel tiltása (Android, a legutóbbi alkalmazások előnézetével együtt, és mindkét PC alkalmazás). Android 3.30 és az új PC alkalmazások kellenek hozzá; a régebbi alkalmazások a „Frissítsd az alkalmazást a csatorna megnyitásához” üzenetet mutatják.
  - Értesítés szövegének elrejtése. Másolás, továbbítás és jegyzetekbe mentés tiltása. Csatolmányok letöltésének tiltása, egy további kapcsolóval, amely az előnézet nélküli fájlokat is tiltja. Tartalom elrejtése a csatornán kívül (szerverszintű keresés, könyvjelzők, tevékenységlista). Felhasználónév vízjel. Böngészős hozzáférés tiltása.
- A védett csatornákat pajzs jelöli a csatornalistában.

#### Korlátok
- Ezek a kapcsolók az alkalmi kiszivárogtatást nehezítik meg; nem garantálnak titkosságot. Egy második kamera, egy módosított vagy rootolt kliens, a közvetlen API-hívások és a szerver üzemeltetője megkerüli őket. A böngészőoldali tiltás kijátszható. A csatornában lévő botok, webhookok és MI-integrációk továbbra is olvashatják. A kapcsoló bekapcsolása előtt továbbított másolatok változatlanok maradnak.
- A PC-s rögzítéstiltást Windows 10-en teszteltük. Linuxon nincs tiltás, a macOS-es tiltás nem állít meg minden rögzítő eszközt, és egyik sem volt tesztelve. A Windows 10 2004-nél régebbi Windows gyengébb módot használ (nem tesztelt).
- A védett csatorna nem jelenik meg olyan párosított példánynak, amely régebbi verziót futtat.

### 2026-11-29
#### Javítva
- Weboldal: a széles wikitáblázatok, például a rendszerkövetelmények, asztali nézetben már nem lógnak ki az oldal hasábjából; a táblázatfejlécek és a nagyon hosszú, perjelekkel tagolt szavak most sortörnek. A görgetősávok sötétek, mint az oldal többi része.

### 2026-11-29
#### Hozzáadva
- Személyes jegyzetek tárhelykvótája: felhasználónként egyetlen korlát az összes szerver Jegyzetek csatornáira együtt, a jegyzetek szövegét és a csatolt fájlokat is számolva. Az alapérték 2 GB (`notesQuotaMb` a `config.json` fájlban). A szerver és a web telepítése, valamint a szerver újraindítása szükséges; új APK vagy asztali kliens nem kell.
- A Jegyzetek csatornák tárhelysávot mutatnak asztali, webes, telefonos és Android felületen. Rákattintva szerverenként és csatornánként látszik a foglalt hely, mindegyiknél „Összes törlése” gombbal, azoknál a szervereknél is, ahonnan kiléptél vagy eltávolítottak.
- Adminpanel > Felhasználók > Felhasználó szerkesztése: felhasználónkénti „Jegyzettárhely korlátja (MB)” az aktuális foglaltsággal. Üresen az alapérték érvényes; a 0 letiltja az új jegyzeteket. A korlát csökkentése semmit sem töröl.

#### Módosítva
- A korábbi, felhasználónként és csatornánként 1 GB-os jegyzetfájl-korlát helyére a fenti kvóta lép.
- Az 1 GB-os vagy nagyobb fájlméretek GB-ban jelennek meg.
- A service worker gyorsítótár most v16.

### 2026-11-29
#### Hozzáadva
- Wiki, Telepítés: rendszerkövetelmények és méretezés 1-től 12 vagy több processzormagig, memória-, lemez-, hálózati és klienseszköz-igényekkel (angolul és magyarul).
- Oldalak: az oldal eszköztárán egy gomb megjeleníti vagy elrejti az oldalsó oszlopot (új szöveg: `sites.toolbarPanel`).

#### Módosítva
- Oldalak: az oldalsó oszlop alapból zárva van, adminoknak és felhasználóknak is, így az oldal a teljes szélességet kapja.
- A service worker gyorsítótár most v15.

#### Javítva
- Oldalak: az engedélyezett külső (cross-origin) címek vagy a megbízható mód módosítása azonnal újratölti a megnyitott oldalt, másoknál is, akik éppen nézik, az oldalbeállítások pedig frissítés nélkül a mentett értékeket mutatják.
- Telefonos felület és Android alkalmazás: az oldalak apró téglalapban jelentek meg, mert az oldalak stíluslapja nem töltődött be. Most kitöltik a képernyőt. Ehhez csak a szerver/web telepítése kell.
- Android alkalmazás 3.29: az állandó értesítés "csatlakoztatva" maradt, amikor a szerver nem volt elérhető. Az alkalmazás most magát a szervert kérdezi (kb. 20 másodpercenként), és "nincs kapcsolatban" állapotot mutat az okkal együtt: a szerver nem érhető el, vagy nincs internetkapcsolat.

### 2026-11-26
#### Módosítva
- Android alkalmazás 3.28: "A MeshCrowd csatlakoztatva van" értesítés mostantól nyitott alkalmazásnál is megmarad, nem csak a háttérben.
- Android alkalmazás 3.28: az új üzenetek az alkalmazás használata közben is értesítenek. Csak a képernyőn lévő beszélgetés marad csendben; a többi csatorna, szál és privát üzenet ugyanúgy értesít, mint a háttérben, a némítás, a "csak említések" és az értesítési rács beállításai szerint. Egy beszélgetés megnyitása eltünteti az értesítéseit. Az új APK és a szerver/web telepítése kell hozzá; régebbi szerverrel az alkalmazás a korábbi módon működik. A service worker gyorsítótár most v14.

#### Javítva
- A képelőnézetek minden kliensen megtartják a saját arányukat. A telefonos felület oldalra nyújtotta őket, majd levágta a magasságukat; az asztali, webes, Electron és C# kliens körbevágta őket. A kis képek már nem nagyítódnak fel.
- Az egyéni emojik a privát üzenetekben csak `:név:` formában jelentek meg, és a választóban nem voltak szerver emojik. A privát üzenetekben mostantól elérhetők a szervereid emojijai, és minden üzenet a szerzője szervereinek képét mutatja (új `GET /api/dms/:dmId/emoji`, ezért a szervert frissíteni és újraindítani kell).
- Telefonos emoji választó: a Legutóbbiak sor `:név:` szövegként írta ki az egyéni emojikat.
- Az egyéni emoji külön sorba került a szövegen belüli helye helyett.
- Telefonos felület: új vagy szerkesztett üzenet elküldése után a csevegés az adott üzenethez ugrik, nyitott billentyűzettel és még töltődő képek mellett is.

### 2026-11-25
#### Hozzáadva
- Android alkalmazás 3.26: "Küldés a MeshCrowdnak". Az alkalmazás megjelenik más appok (böngésző, galéria, fájlkezelő) rendszer Megosztás menüjében: linkek, szöveg, képek, videók, hang és bármilyen fájl, akár egyszerre többet is. Megnyílik a "Küldés ide..." lap előnézettel, kereséssel, a bejelentkezett szerver privát üzeneteivel és írható szöveges csatornáival (legutóbbiak elöl, mindegyik avatárral vagy szerverikonnal), és egy opcionális megjegyzéssel. A fájlok a szokásos feltöltésen mennek át (a szerver feltöltési korlátja érvényes, és érthetően jelezzük), semmi nem megy el a Küldés gomb előtt, a Mégse nem küld semmit, és utána visszakerülsz abba az appba, ahonnan megosztottál. A négy legutóbbi úti cél Direct Share célként is megjelenik a rendszer megosztási lapján. Csak content:// fájlok fogadhatók, és az oldal csak a függőben lévő megosztás fájljait olvashatja. A telefonos weboldal megkapja a lapot (a szerver/web telepítése kell hozzá; a service worker gyorsítótár most v13).

#### Módosítva
- A README és a letöltés oldal (EN/HU) a MeshSwarm tracker tárolóra mutat (nincs kiadás, töltsd le és indítsd el, a futtatókörnyezetek benne vannak).
- MeshSwarm: már nincs előre beállított tracker (szerver, Electron, C# és Android 3.27 kliens, dokumentáció). Mindenki a saját trackerét adja meg, a kliens felhasználója pedig a megbízhatóakat. A már elmentett tracker-listák megmaradnak.
- Dokumentáció: a weboldal és a wiki (angolul és magyarul) és a dokumentumok (funkciók, architektúra, API, kiadási jegyzet) leírják a példányprofilt, a MeshSwarmot és a szerverlistákat, az Oldalak tárolását és mobil kapcsolóját, a Gyorsítótár törlését, az Android megosztási célt (3.26), a bejelentkezve maradást és a jelszómódosítás új helyét; a letöltőoldalak az Android 3.26-ot mutatják. A MeshSwarmnak saját CHANGELOG-ja lett.
- Az asztali kliensek (Electron és C#) már nem kérdezik, hogy maradj-e bejelentkezve: a bejelentkezés kijelentkezésig megmarad, újraindítás után is (mint Androidon). A korábbi "csak ez a munkamenet" válaszok "megmarad"-ként működnek.
- Oldalak (sandbox mód, az alapértelmezett): a tárolt adatok korlátai jóval magasabbak, böngészős játékokhoz és eszközökhöz méretezve: 64 MB localStorage és cookie nézőnként és oldalanként (egy érték legfeljebb 16 MB, 100 000 bejegyzés, 180 cookie), 256 MB IndexedDB, és ötszörös írási keret. A megbízható oldalak módja nem változott, és alapból kikapcsolva marad.
- Példányikon: a szerver maga méretezi át a feltöltött PNG-t legfeljebb 128x128 pixelre és 16 KB-ra (az oldalarány és az átlátszóság megmarad, a metaadatok, például szövegblokkok, törlődnek), így bármilyen nem átlapolt, legfeljebb 1 MB és 4096x4096-os PNG megfelel, nem csak az eleve ilyen kicsik. A JPEG, WebP és GIF képeket továbbra is az Admin panel alakítja PNG-vé. Az átlapolt PNG-ket érthető üzenettel elutasítja.#### Javítva
- Adminpanel, Példány: a logó előnézete el volt nyújtva; most megtartja a kép arányait.
- Oldalak: az oldalon futó tárolási rétegek még a régi korlátokat (1 MB localStorage, 20 MB IndexedDB) érvényesítették, ezért a megemelt szerverkorlátok a valódi oldalakon nem számítottak; most a korlátokat a szervertől kapják. Egy oldal 5 MB localStorage-t és 3 MB IndexedDB-t tud tárolni (valódi oldalon tesztelve).
- Bejelentkezési oldal: ha a nyilvános lista üresen érkezik, néhány másodperc múlva még egyszer lekéri, és a szerver újraindítása utáni első kérés megvárja az első tracker-lekérdezést, így az első látogató nem lát üres listát.
- Asztali kliensek (Electron és C#): a "Szerverváltás" megerősítés magyar rendszeren magyarul jelenik meg.
- Android: a nyilvános szerverlista a beállítási képernyőn újra az oldal görgetésének része (az oldalon belüli külön görgethető doboz nem reagált az érintésre).



#### Hozzáadva
- Oldalak: a tag törölheti, amit egy oldal neki eltárolt (localStorage, cookie, IndexedDB) az "Oldaladatok törlése" gombbal, az oldal beállításaiban és a jobb gombos menüben (nem szerkesztőknek is). Megbízható módban az oldal IndexedDB adatbázisai az alkalmazásban is törlődnek.
- A nyilvános szerverlista görgethető a bejelentkezési oldalon, az asztali csatlakozási képernyőn (a megjegyzett szerverek listája is) és (az oldal részeként) az Android beállítási képernyőn, így a hosszú lista nem tolja el az oldal többi részét.

### 2026-11-24
#### Hozzáadva
- Asztali kliensek (Electron és C#): a Beállítások, Asztali alkalmazás oldalon új "Gyorsítótár törlése" gomb, amely törli a HTTP gyorsítótárat, az IndexedDB-t, a CacheStorage-t, a service workereket, a fájlrendszer és WebSQL adatokat, hogy helyet szabadítson fel. A sütik és a localStorage megmaradnak, így bejelentkezve maradsz és a beállításaid is megmaradnak (az egyéni értesítési hang az IndexedDB-ben van, azt újra be kell állítani). Az Electron kiírja, hány MB szabadult fel. Új `dismesh:clear-cache` híd-üzenet.
- Oldalak: új "Elérhető mobilon" kapcsoló az oldal létrehozásakor és az oldalbeállításokban (alapból bekapcsolva). Kikapcsolva a telefonos felület és az Android alkalmazás nem listázza és nem nyitja meg az oldalt; PC-n továbbra is elérhető. Szerver-újraindítás kell hozzá (új `site_mobile` oszlop, automatikusan létrejön) és webes telepítés; APK-újraépítés nem.
- Példány profil: az Admin panelen új Példány fül a példány nevével, leírásával, logójával és kis ikonjával (automatikusan 128x128 pixelre és 16 KB alá méretezve). A bejelentkezési oldal megjeleníti a logót, a nevet, a leírást és a regisztráció állapotát (nyitott, csak meghívóval, zárt). A `data/config.json` (`instance`) és a `data/instance/` tárolja.
- MeshSwarm hirdetés (alapból kikapcsolva): ugyanezen a fülön Hirdetés kapcsoló és szerkeszthető tracker-lista (alapból egy sincs, a sajátodat add hozzá). Bekapcsolva a szerver aláírt hirdetést (név, leírás, ikon, cím, regisztráció állapota) küld minden trackernek, a bejelentkezési oldal pedig listázza a trackerek által visszaadott nyilvános szervereket az utolsó online és utolsó frissítés idejével. A névre kattintva megnyílik az adott szerver. Kikapcsolva semmi nem megy ki, a lista rejtett. Az elérhetetlen tracker sosem érinti a szervert. Maguk a trackerek külön alkalmazások (MeshSwarm).
- Asztali kliensek (Electron és C#): megjegyzik a használt szervereket (a szerver neve és ikonja alapján), és listázzák őket a csatlakozási képernyőn egykattintásos csatlakozással és eltávolítással. A csatlakozási képernyő megjelenítheti a nyilvános MeshSwarm szerverlistát is; alapból kikapcsolva (a trackerek lekérdezése megmutatja nekik az IP-címedet), a trackerlista szerkeszthető, és minden sor mutatja a regisztráció állapotát, az utolsó online és az utolsó frissítés idejét. A bejelentkezési oldal nyilvános listáján egy szerverre kattintva a kliens natív megerősítés után átvált rá. Bejelentkezés után a kliens szerverenként megkérdezi, maradj-e bejelentkezve ezen az eszközön, vagy csak erre a munkamenetre (a csak munkamenetes bejelentkezés az alkalmazás bezárásakor megszűnik). Jelszót a kliens sosem tárol. Új híd-csatornák: `get-known-servers`, `forget-known-server`, `set-swarm-settings`, `switch-server`. Az új kliens exék és a bejelentkezési oldal linkjéhez webes telepítés kell.
- Android (3.25): az alkalmazás megjegyzi a használt szervereket (név, ikon, elfogadott tanúsítvány), és listázza őket a beállítási képernyőn (koppintásra újracsatlakozik, hosszú nyomásra eltávolítható). A beállítási képernyő megjelenítheti a nyilvános MeshSwarm szerverlistát is, alapból kikapcsolva (a trackerek lekérdezése megmutatja nekik az IP-címedet), szerkeszthető trackerlistával; a hirdetéseket az alkalmazás ellenőrzi (az Ed25519 Kotlinban megvalósítva, minden támogatott Android-verzión működik). A bejelentkezési oldal nyilvános listáján egy szerverre kattintva az alkalmazás natív megerősítés és a szokásos beállítási ellenőrzés után átvált rá. Bejelentkezés után az alkalmazás szerverenként megkérdezi, maradj-e bejelentkezve, vagy csak erre a munkamenetre (a csak munkamenetes bejelentkezés a szerver elhagyásakor vagy az alkalmazás újraindulása után megszűnik). Jelszót az alkalmazás sosem tárol. Az értesítések és a push továbbra is az egy aktív szervert követik. A webes részhez szerver- és webes telepítés kell; az APK elkészült (`AndroidReleases/MeshCrowd-3.25.apk`), feltöltve nincs.

#### Javítva
- Android: a szerverváltás (a bejelentkezési oldal listájáról vagy a "szerver módosítása" menüből) mostantól az újonnan választott szervert tölti be, nem marad a régi szerver oldala a képernyőn.
- C# kliens: a megjegyzett szerver bejegyzése most megkapja a szerver valódi nevét és ikonját (a WebView2 `ExecuteScriptAsync` nem várja meg a promise-okat, ezért az oldal eredményét a `window`-ból olvassuk vissza).
- Bejelentkezési oldal: ha van példányikon, de nincs logó, az ikon jelenik meg az alapértelmezett jel helyett.
- MeshSwarm hirdetés (szerver): a hirdetés `updated` ideje újraindításkor is megmarad, ha a tartalom nem változott; a listából eltávolított tracker, illetve a kikapcsolt hirdetés (kézzel is, újraindítás után) aláírt törlést kap; a trackerek által elutasított cím (nincs https, üres `publicHost`) az Admin panelen jelenik meg hirdetés helyett; a nem https tracker-bejegyzések figyelmen kívül maradnak; a bejelentkezési oldal csak bekapcsolt hirdetésnél kéri a nyilvános listát; a távoli hirdetések megtisztítva (csak ismert mezők, vezérlő és kétirányú karakterek tiltva, az `url` csak szöveg lehet); a `config.json` példányikon és logó útvonalát csak akkor fogadja el, ha pontosan az Admin panel által írt fájlra mutat.
- Android: az alkalmazás már nem kérdezi, hogy maradj-e bejelentkezve. A bejelentkezés kijelentkezésig (vagy a szerver munkamenetének lejártáig) megmarad, az alkalmazás újraindítása után is; a "csak ez a munkamenet" Androidon megszűnt.

### 2026-11-23
#### Hozzáadva
- Ellenőrzőlisták: a "Ki segíthet még?" rész kapott felhasználókereső mezőt, többszörösen kijelölhető találati listát szintválasztóval (Pipálhat / Szerkeszthet) és "Kijelöltek hozzáadása" gombot, alatta pedig a kiválasztott segítők listáját felhasználónkénti szinttel és eltávolítás gombbal. 100+ tagú szervereken is használható (50 találat látszik, szűkíthető).
- Telefonos felület: a csatornapanel bal felső sarkában lévő hamburger gomb elrejti vagy megjeleníti a szerverlistát; a választás megmarad.

#### Javítva
- Chat (asztali): a "(szerkesztette: X)" jelölés már nem növeli meg a sorát, ami miatt egy csoport utolsó üzenetének más általi szerkesztésekor nagyobb lett a hézag a következő szerző üzenete előtt.

### 2026-11-22
#### Hozzáadva
- Asztali kliensek (Electron és C#): a Beállítások, Asztali alkalmazás, Tálcaikon oldalon új "Olvasatlan szám színe" választó (a tálcaikonon lévő számjegyek, alapból fehér) és "Tálcaikon pulzáltatása" jelölőnégyzet (alapból bekapcsolva; kikapcsolva a számmal ellátott ikon állóképként látszik). Konfigurációs kulcsok: `trayNumberColor`, `trayPulse`.
- Asztali kliensek: ha megszakad a kapcsolat a szerverrel, a tálcaikon és az ablak/tálcagomb ikonja piros tiltó jelet villogtat, amíg a kapcsolat vissza nem áll, utána minden visszatér a normál állapotba (új `dismesh:set-connection-lost` híd-üzenet).
- Témaszerkesztő: minden színfelirathoz lefordított súgószöveg tartozik, amely elmondja, mit színez, az Exportálás és Importálás mezők mellett pedig rövid magyarázat áll arról, mi a CSS-blokk és hogyan oszthatsz meg vagy állíthatsz vissza témát.

#### Módosítva
- Admin panel, Felhasználó szerkesztése: új jelszó megadása előtt két megerősítést kér, jelezve, hogy a felhasználó titkosított Passport-mentése olvashatatlanná válik, és a munkamenetei megszűnnek. A konzolos `account passwd` kimenete ugyanezt jelzi.
- A jelszó módosítása átkerült a Beállítások / Passport fülről a Beállítások / Adatvédelem és biztonság fülre (új jelszó megismétlése mezővel, a kulcsfájl nélküli eset is itt van). Módosítás előtt kétszer is megerősítést kér, és figyelmeztet: újratitkosítja a Passport-mentést, kijelentkezteti a többi eszközt, kulcsfájl nélkül pedig törli a szerveren lévő mentést.
- Az animált profilképek (GIF/APNG/WebP) a chatben, a tagok listájában és a hangszobákban az első képkockán állnak; csak a profilpanelen (teljes profil, profil-felugró és a telefonos profillap) és a profilszerkesztőben mozognak.
- A matrica- és hangpult-gombok el vannak rejtve az üzenetíróban (web és telefonos felület) és a hangszobában, ha a szerveren nincs matrica vagy hang (privát üzeneteknél: ha nincs elérhető matrica).

#### Javítva
- A témaszerkesztő színfeliratai (Kiemelő szín, Szerversáv, Oldalsáv, Chat háttere, Felugró ablak / Modal, Elsődleges szöveg, Másodlagos szöveg) nem voltak lefordítva; mostantól a felület nyelvét követik. Az előre beállított témák nevei angolul maradnak.

### 2026-11-21
#### Hozzáadva
- Barátok fül megjegyzése: a Barátok oldal azon a fülön nyílik újra, amelyet utoljára használtál (Elérhető, Összes, Függőben, Letiltva). A Beállítások, Megjelenés oldalon új "Alapértelmezett Barátok fül" legördülő van (Ahol abbahagytam, Elérhető, Összes, Függőben, Letiltva). Szerveroldalon, az `ui-prefs`-ben tárolódik (`friendsTabDefault`, `friendsLastTab`), így eszközök között is követ. Az értesítési linkek továbbra is a saját fülüket nyitják.
- Mások üzeneteinek szerkesztése csatornákban, szálakban és fórumbejegyzéseknél (web, asztali és telefonos felület). Új szerverjog: "Üzenetek szerkesztése" (`EDIT_MESSAGES`, a szerver adminisztrátorai és a tulajdonos mindig megkapják), új oldaljog: "Bármely üzenet szerkesztése" (`EDIT_ANY_MESSAGE`, a Site Administrator magában foglalja). A nem a szerző által szerkesztett üzenet "(szerkesztette: Név)" jelzést kap a "(szerkesztve)" helyett; ha a szerző újra szerkeszti, a jelzés eltűnik. Az `editedBy` az üzenetobjektum része (új `messages.edited_by` oszlop). A privát üzenetek csak a szerzőé maradnak, a rendszerüzenetek nem szerkeszthetők, és az Üzenetek kezelése jog önmagában nem ad szerkesztést.
- Csoportos privát üzenetek moderálása (3 vagy több ember): a létrehozó bármely üzenetet szerkeszthet és törölhet a csoportban (a szerkesztés "szerkesztette: Név" jelzést kap), és tagokat távolíthat el (Csoport tagjai gomb a web/asztali fejlécben, fogaskerék gomb a telefonos felületen; `DELETE /api/dms/:id/members/:userId`, az eltávolított `dm_kicked` eseményt kap). Ha már csak ketten maradnak, a csoport normál kettesbeszélgetéssé alakul vissza (nincs létrehozó, nincs moderáció, a szokásos kilépés/bezárás); ugyanez történik, ha egy tag kilépésével ketten maradnak. Ha a létrehozó kilép, a csoport mindenkinél megszűnik a már meglévő megerősítés után (a szöveg most ezt kimondja). A kettesbeszélgetésben továbbra is csak a szerző szerkeszthet.

#### Módosítva
- Weboldal és wiki (EN és HU): a föderáció leírása mostantól tetszőleges számú szerverrel való párosításról szól (minden párosítást külön kell elfogadni és vissza lehet vonni), nem csak kettőről.

### 2026-11-20
#### Módosítva
- Weboldal és wiki (EN és HU): a "Good to know" hívásmegjegyzések, valamint a hibaelhárítás, telepítés, TLS, hang és letöltés szövegei mostantól mindkét hangmotort (peer-to-peer és SFU) leírják, a szükséges portokkal és az SFU adatvédelmi kompromisszumával, nem csak a peer-to-peer hálót.
- Letöltőoldalak (EN és HU): a könnyű C# WebView2 asztali kliens felkerült az Electron mellé.
- Wiki (EN és HU): dokumentálva a hangos tábla (Hang, videó és színpadok), a C# asztali kliens (Kliensek) és a Launcher (Adminisztráció). A letöltőoldalak az Android 3.23-at mutatják.
- Weboldal (EN és HU): a Funkciók oldal hang szakasza mostantól mindkét hangmotort (peer-to-peer és az opcionális SFU), a közvetlen LAN/VPN hívásokat és a táblát írja le, a Kezdőlap és az Rólunk oldal említi az SFU-t és a C# klienst. A Funkciók oldal felsorolja még a captchát, a regisztrációs módokat és IP-tiltólistákat, a tagi korlátozásokat, az Eszközöket, az értesítési rácsot és az automatikus távollétet, a titkosított DM-mellékleteket, az admin konzolt, a mentéseket, a Launchert és az offline telefonos használatot.

#### Javítva
- Biztonság: a sikertelen bejelentkezési próbák mostantól fiókonként és kliens-címenként számolódnak (5 hiba 15 percre zárolja azt a címet), így egyetlen címről történő találgatás nem zárhatja ki a tulajdonost; 15 percen belül az összes címről összesen 20 hiba után már csak azok a címek próbálkozhatnak, amelyeknek van munkamenete a fiókhoz. Az ismeretlen nevek ugyanígy viselkednek.
- Jelentések: a jelentő csak olyan üzenetet csatolhat, amelyet jelenleg láthat; minden más üzenetazonosítót 400 "cannot attach that message" válasszal utasít el a szerver.
- Barátok hangaktivitása (szerveroldal): a `GET /api/friends/activity/voice` és a `friend_voice` esemény csatorna- és szervernevét csak azok a barátok kapják meg, akik látják az adott hangcsatornát; a többiek `hidden: true`, `id`/`serverId` null és üres nevek bejegyzést kapnak.
- Üzenet továbbítása: az AutoMod mostantól a továbbított szövegen is lefut, nem csak a megjegyzésen.
- Egy csatorna értesítési beállításai, amelyet a tag nem láthat, 404 "channel not found" választ adnak, pontosan úgy, mint egy nem létező csatornára.
- Föderáció: a peertől érkező mellékletek médiatípusát és fájlnevét ellenőrzi a szerver (érvénytelen médiatípusból application/octet-stream lesz, a túl hosszú vagy nem szöveges nevű és adatú mellékletet eldobja).
- A tagszín-, szerepkörszín- és profilszín-mezők nem szöveges értéknél 500 helyett 400-zal utasítják el a kérést.
- A hosszúsági korlát feletti üzeneteket mostantól visszautasítja a szerver (413, `code: "message_too_long"`, `maxChars`) levágás helyett, a nem szöveges `content`-et pedig szintén (400, `code: "invalid_content"`), csatornákban, szálakban, fórumbejegyzésekben, DM-ekben, szerkesztéseknél és távoli szerver csatornáiban.
- AutoMod: a két szó között `*`-ot tartalmazó kulcsszavak lineáris időben illeszkednek (egyetlen 15000 karakteres szó kb. 0,4 másodpercet vett igénybe); az illeszkedés nem változott.
- Tesztek: ffmpeg poszter-keményítés (az .mp4-ként feltöltött lejátszólista, concat vagy SDP fájlt nem követi, és semmit nem kér le; a valódi mp4 továbbra is kap posztert).
- Telefonos felület: az utolsó üzenet szerkesztése után a csevegőlista lent marad, így a "(szerkesztve)" jelölést nem takarja el a szövegmező.
- Markdown: a visszaperjel előtti visszajel (backtick) literális visszajelet mutat, a dupla visszajeles kódrészlet tartalmazhat egyszeres visszajelet, a `[szöveg](url)` hivatkozást készít (csak http, https és mailto), és a közvetlenül kódrészlet követte hivatkozás már nem törik el. Az @szó csak akkor lesz kiemelt említés, ha valódi tagra, szerepkörre, @everyone-ra vagy @here-re illeszkedik.
- A nyelvválasztók nyelvnevei mostantól escape-eltek.
- Túl hosszú üzenetek: ha a szerver túl hosszúként visszautasít egy üzenetet, a piszkozat a szövegmezőben marad, és felajánlja a szövegfájlként küldést (csevegés, szálak, DM-ek és a telefonos felület). Az új, túl hosszú fórumbejegyzések ugyanezt ajánlják.
- Barátok hangaktivitása: a számodra láthatatlan hangcsatornában lévő barát mostantól "Hanghívásban" felirattal jelenik meg csatorna- és szervernév nélkül.
- Asztali kliens (Electron): a kamera, mikrofon, képernyőmegosztás, értesítések, vágólapra írás és teljes képernyő csak a beállított szerver oldalainak engedélyezett (minden más, például helyadat, MIDI, USB tiltott); a szervert csak a beépített csatlakozó oldalak módosíthatják vagy felejthetik el (a szerverről betöltött oldal már nem), és a kézzel szerkesztett, nem URL szervercím már nem dob kivételt navigáláskor. Új asztali buildet igényel.
- Android 3.24: a hívás indításakor egyszer kéri a Bluetooth-engedélyt (Android 12+), hogy a fejhallgatós hangirányítás működjön; ha elutasítod, a hívások továbbra is működnek.
- Biztonság: a Site oldalak már nem az alkalmazás origójában futnak. A Site tartalma sandboxolt `allow-same-origin` nélkül (iframe attribútum és `Content-Security-Policy: sandbox` fejléc minden `/site` válaszon), így a site szerzőjének scriptje nem olvashatja a néző sütijeit, localStorage-át (Passport mag), és nem hívhatja az API-t a néző nevében, akkor sem, ha a site URL-jét önálló oldalként nyitják meg. A site-hoz való hozzáférés mostantól site-onkénti és nézőnkénti token az URL-ben (`/site/<id>/~<token>/...`, a `POST /api/sites/<id>/view-token` állítja ki, kijelentkezéskor vagy a site elhagyásakor megszűnik, szerverújraindításkor elvész); az alkalmazás sütije a `/site` alatt figyelmen kívül marad. Site szerzőknek: a relatív linkek, űrlapok, PHP oldalak és a site saját fetch/XHR hívásai tovább működnek (a site a saját útvonalaira CORS `*`-gal válaszol); az abszolút `/path` linkek továbbra is átíródnak; az oldal URL-je most tokent tartalmaz. Szerver deployt és web deployt igényel (a web körben service worker cache emelés).
- A Site-ok az izolált origón belül is működő tárolást kapnak: a `localStorage`, `sessionStorage`, `document.cookie` és IndexedDB a site scriptjeinek beinjektált shimeken keresztül érhető el, amelyek minden néző adatait site-onként a szerveren tárolják (1 MB a local storage-nak és a sütiknek, 20 MB az IndexedDB-nek, sebességkorlátozva, más felhasználók vagy site-ok soha nem látják). A PHP megkapja a néző sütijeit, a `Set-Cookie` fejlécei nézőnként tárolódnak, így a PHP munkamenetek működnek (a munkamenet-fájlok a site rejtett `.sessions` mappájában vannak). Új, site-onkénti "Megbízható site mód" (site beállítások, tulajdonos vagy site admin, alapból ki, EN/HU figyelmeztetéssel) visszaállítja a régi viselkedést: a site az alkalmazás origójában fut valódi tárolással és a néző teljes hozzáférésével. Korlátok: nincs több lapos `storage` esemény, az IndexedDB írások kb. egy másodperccel a tranzakció után mentődnek (a kvótatúllépés csak az írás után derül ki), a PHP fetch/XHR által végzett sütiváltozások a következő oldalbetöltés után látszanak a `document.cookie`-ban, a Web Workerek és Service Workerek nincsenek shimelve. Szerver deployt és web deployt igényel.
- Meghívók: a korlátozott meghívó (egyszeri vagy N használatú, szerver- vagy csatornameghívó) mostantól akkor fogy el, amikor egy új fiók regisztrál vele, ugyanabban a lépésben, amelyben a fiók csatlakozik a szerverhez. Korábban a használat csak a csatlakozáskor számolódott, így egyetlen egyszer használatos link korlátlan számú fiókot regisztrálhatott. A sikertelen regisztráció (foglalt felhasználónév) nem éget el használatot.
- Biztonság: a kétlépcsős azonosítás bekapcsolása mostantól ugyanabban a lépésben kéri a fiók jelszavát, így egy ellopott munkamenet már nem köthet a fiókhoz egy idegen hitelesítőt.
- Biztonság: a 2FA találgatási korlát mostantól fiókonként és kliens-címenként érvényes, a helyreállítási kódok pedig a korlát elérésekor is működnek, így aki csak a jelszót ismeri, nem zárhatja ki a valódi tulajdonost. A korlát a jelszófrissítési lépésre is vonatkozik.
- Új szerverjogosultság: @everyone, @here és szerepkörök említése (alapból ki; az adminisztrátorok mindig rendelkeznek vele). Nélküle ezek a pingek sima szövegek. A meglévő szerverek szerepkörönként megadhatják.
- Biztonság: a csatornákban és szálakban lévő mellékletfájlokat már csak bejelentkezett felhasználóknak szolgálja ki a szerver (munkamenet nélkül nincs fájl). Aki be van jelentkezve és ismeri a fájl URL-jét, az továbbra is megnyithatja, mint eddig.
- Biztonság: a Passport helyreállítás mostantól osztozik a fiókonkénti 2FA próbálkozási korlátban; az üzenetütemezés már nem váltja ki a csatorna lassított módját (az üzenet tényleges elküldésekor továbbra is érvényes).
- Biztonság: a függőségi advisoryk (body-parser, multer, qs DoS) a függőségek frissítésével javítva; az `npm audit` 0 sebezhetőséget jelent.
- Jogosultsági kör (szerver): egy rosszul típusos azonosítójú websocket keret (például `{"type":"typing","scopeType":"dm","scopeId":{}}`) bármely bejelentkezett felhasználó számára összeomlasztotta az egész szervert; az ilyen kereteket mostantól eldobja a szerver. Szerver deployt igényel.
- A szerveren belüli keresés (az aktivitás panel keresősávja) hiányzó import miatt mindig 500-zal hibázott; újra működik, és kihagyja a privát és korhatáros csatornákat, amelyeket nem nyithatsz meg.
- Szavazások, ellenőrzőlisták, továbbítások és ütemezett üzenetek mostantól ugyanazokat a kapukat tartják be, mint egy normál üzenet: 1:1 DM-tiltás, a szerver ellenőrzési szintje, a korhatár-kapu, a csatorna lassított módja és az AutoMod. Korábban ezeken keresztül ki lehetett kerülni őket.
- Moderáció: a moderátor már nem oldhatja fel a saját időkorlátját vagy egy magasabb rangú tagét, a tulajdonos és a magasabb rangú tagok beceneveit alacsonyabb rangú tag már nem módosíthatja, a "személy meghívása" pedig nem ad hozzá olyat, aki letiltott téged. Egy üzenet legfeljebb 20 különböző reakciót hordozhat, egy ellenőrzőlista pedig legfeljebb 50 segítőt.
- Bejelentkezés: a 2FA lépésnek (`/login/2fa`, Passport bejelentkezés után is) és a 2FA kikapcsolásának nem volt fiókonkénti korlátja, így egy 6 jegyű kódot sok új bejelentkezési kísérleten át lehetett találgatni; öt hibás kód után az adott fiók 2FA-ellenőrzései 15 percre zárolódnak. Egy elfogadott hitelesítő kód érvényességi ablakán belül már nem használható újra. Szerver deployt igényel.
- A kijelentkezés most a kijelentkezett munkamenet élő kapcsolatát is lezárja; korábban egy nyitott lap az újracsatlakozásig tovább kapta az eseményeket. A csatornameghívók az abszurd `expiresInHours` értéket (10 év felett) 500 helyett 400-zal utasítják el. Szerver deployt igényel.
- Injekciós kör (szerver): egy ellenséges oldalról lekért linkelőnézet (lezáratlan `<meta>` vagy `<title>` címke, legfeljebb 512 KB) regex-backtracking miatt több tíz másodpercre blokkolhatta a szervert; a címkék mostantól korlátozott mintákkal vágódnak ki. A több `*` joker karaktert tartalmazó AutoMod kulcsszavak hosszú üzenetnél másodpercekre vagy órákra megállíthatták a szervert; a hézagok már nem backtrackelnek, és pontosan úgy illeszkednek, mint korábban. Szerver deployt igényel.
- Injekciós kör (szerver): egy DM-mellékletet a tagságellenőrzés nélkül is le lehetett kérni, ha az URL `/uploads/attachments/dm-1%2Ffile.bin` alakban vagy `./`-rel volt megírva (a fájl lemezen lepecsételt, így csak a titkosított szöveg volt elérhető); az ilyen útvonalak mostantól 404-et adnak. Szerver deployt igényel.
- Injekciós kör (keményítés): az oldal CSP-je mostantól `form-action 'self'`-et tartalmaz; a `.mjs`, `.cjs`, `.mht`, `.mhtml` és `.xht` feltöltések ugyanúgy tiltottak, mint a `.js` és `.html`; a videóposzter-kinyerés a demuxert a kiterjesztésből kényszeríti, és csak helyi fájlokat enged, így egy álcázott lejátszólista nem tudja az ffmpeg-et fájlok olvasására vagy hosztok hívására késztetni; a PHP site-ok már nem használhatják a `curl_*` és `socket_*` függvényeket (belső SSRF olyan hosztokon, ahol a PHP-ban ezek be vannak töltve). Szerver deployt igényel.
- Injekciós kör (kliens): az asztali kliens csak `http`, `https` és `mailto` linkeket ad át az operációs rendszernek felugró ablakokból és navigációkból (korábban egy oldal `file:` vagy `smb:` URL-eket is megnyithatott), a nyers HTML üzenetek (szerverenkénti opt-in) pedig már nem hordozhatnak `class`, `id`, `name` vagy `data-*` attribútumokat, amelyek az alkalmazás saját stílusait és kattintáskezelőit kölcsönözték. Web deployt és új asztali klienst igényel.
- Webkliens kör (szerver): az a tag, aki nem láthatott egy csatornát (privát csatorna, vagy a Megtekintés felülbírálás tiltva), mégis írhatott és válaszolhatott bele, és a válasz idézte a rejtett üzenetet; az írás és a szálműveletek mostantól a Csatorna megtekintése jogot is megkövetelik.
- Webkliens kör (szerver): időtartam nélküli tag-időkorlátozás csendben 1 perces időkorlátot alkalmazott; most 400-at ad (a percek megadása kötelező).
- Webkliens kör: a központozás vagy záró zárójel követte link ("(lásd https://x.com/a).") a `).`-ot is a linkbe nyelte; az emojival kezdődő nevek vagy szervernevek törött karaktert mutattak az avatarban/szerverikonban. A továbbított üzenet DM-lista előnézete üres volt; mostantól a továbbított szöveget mutatja.
- Asztali kliens (Electron): a `trustedFingerprints` nélküli `dismesh-client-config.json` (kézzel szerkesztett vagy régebbi buildből) miatt az önaláírt tanúsítvány kérdése kivételt dobott a kérdezés helyett; a konfig betöltéskor mostantól az alapértékekre kerül rá. Új asztali buildet igényel.

### 2026-11-19
#### Hozzáadva
- Hangbeállítások: nyomd és beszélj elengedési késleltetés (0–2000 ms), opció, amellyel a mikrofon nyomd és beszélj mellett hangaktivitásra is megnyílik, és visszhangcsökkentés, amely beszéd közben a választott 1–30 dB-lel (alapból 10) halkítja mindenki lejátszását. A visszhangszűrés és az automatikus erősítésszabályozás eddig is mindig be volt kapcsolva. Webes telepítés kell hozzá.
- Fejlesztői: a `scripts/tour/sfu-hunt/voice-input.mjs --target web|electron|csharp|android` minden kliensen teszteli ezeket a beállításokat.

#### Javítva
- Hang: a mikrofon szintmérője mostantól a mikrofon saját másolatát olvassa, így a zárt kapu (hangaktivitás, nyomd és beszélj hangaktivitással) meghallja, ha újra beszélni kezdesz; korábban a mérő a lezárt mikrofonnal együtt elnémult.

### 2026-11-18
#### Hozzáadva
- Fejlesztői: a `scripts/tour/sfu-hunt/*.mjs` forgatókönyv-szkriptek a hangot tesztelik SFU és mesh módban valódi böngészőkkel és az asztali klienssel (DM és csoportos hívások, színpad, videó, vezérlők, újracsatlakozás, szerver-újraindítás és IP-váltás, visszaélés nyers socketen, admin panel angolul és magyarul, navigáció, tartósteszt, a mobil webes felület, az Android-alkalmazás emulátoron és a C# kliens). Mindegyik saját eldobható szervert indít a 8070-8079 portokon.

#### Javítva
- Hang: a kamera gomb koppintása a kamera-váltás befejezése közben többé nem hagyja égve a kamera lámpáját kikapcsoltnak mutatott kameránál; a szöveges csatornává alakított hangcsatorna hívásának résztvevői kikerülnek a hívásból; a beépített Sites PHP-szerver a PHP munkamenet-feltöltési folyamat funkcióját is kikapcsolja (mélységi védelem a 2026 novemberében bejelentett PHP munkamenet-feltöltés RCE hiba ellen; a feltöltés itt eleve tiltott volt).
- A hangmotor SFU-ra váltása elutasításra kerül, ha a mentett SFU-porttartomány már átfed egy másik szerverporttal; az át nem írható config.json (megtelt vagy csak olvasható lemez) is úgy használatos, ahogy van, nem esik vissza az alapértékekre; induláskor csak a szerver saját `config.json.<pid>.<idő>.tmp` maradványai törlődnek; egy új automatikus SFU-újraindítás újra teljes újrapróbálkozás-készletet kap.
- Színpad csatornák: amikor egy színpad hívása kiürül, a felszólalók listája és a jelentkezések törlődnek. Korábban egy felszóló, akinek megszakadt a kapcsolata, a listán maradt, és egy későbbi, független alkalommal meghívás nélkül felszólalóként lépett be. Szervertelepítés kell hozzá.
- Hanghívások: ha a kamera (vagy a képernyőmegosztás) gombjára még az indulás közben újra kattintasz, többé nem nyílik meg egy második kamera, amely a kamera kikapcsolása után is tovább futna égő kamerajelzővel; a hívásból való kilépés után megnyíló kamera is bezárul. Webtelepítés kell hozzá.
- Hanghívások telefonon: a kameraváltó gomb többszöri gyors megnyomása többé nem hagy futni további kamerákat (a kamerajelző a kamera kikapcsolása után is égve maradt); a hívásból való kilépés után befejeződő váltás bezárja a kamerát, és váltás közben a kamera gomb nem reagál. Webtelepítés kell hozzá.
- Hanghívások: ha a szerver fejezi be a hívást (másik lapra költözött, megszűnt a hozzáférés, kikerültél a csoportból), miközben egy másik csatornán vagy, a rejtett hívásnézet most felszabadul, ahelyett hogy a figyelői és egy időzítője az oldal újratöltéséig futnának.
- Admin panel > Hívások: az SFU porttartomány és a meghirdetett cím hibaüzenetei most magyarul jelennek meg angol helyett.
- Hanghívások: ha egy tagot kirúgnak, kitiltanak, kilép a szerverről, szerep- vagy csatornajogosultság-változás miatt elveszíti a hozzáférését a hangcsatornához, vagy törlik a hangcsatornát vagy a szervert, azonnal kikerül a hívásból, és üzenetet kap róla. Korábban bent maradt és tovább hallotta a hívást (SFU módban a szerver továbbra is továbbította neki), a törölt csatorna hívása pedig tovább futott. Szerver- és webtelepítés kell hozzá.
- Hang, SFU: szerver-újraindítás után az azonnal visszacsatlakozó hívások (mielőtt a hívásmotor elindult volna) most SFU szobaként jönnek vissza, ahelyett hogy csendben peer-to-peer mesh módra váltanának, amíg a szoba ki nem ürül. Szervertelepítés kell hozzá.
- Hanghívások: ha egy második lapról vagy eszközről csatlakozol egy hívásba, amelyben már bent vagy, a hívás oda költözik, az első lap pedig üzenettel befejezi a hívást. Korábban az első lap elvesztette a kapcsolatát, tűzfal-figyelmeztetést mutatott, visszacsatlakozott és visszavette a hívást, végül kilépett, és ezzel az új lapon is véget ért a hívás. Szerver- és webtelepítés kell hozzá.
- Hanghívások: ha hívás közben kilépsz egy csoportos beszélgetésből (vagy a csoportot törlik), a hívásból is kikerülsz. Korábban tovább hallottad a többieket, és újratöltésig nem tudtál kilépni a hívásból, SFU módban pedig a szerver nyitva tartotta a kapcsolatodat. Szervertelepítés kell hozzá.

### 2026-11-17
#### Hozzáadva
- Hang: opcionális SFU motor (mediasoup). Új fő admin beállítás, a `voice.mode` (`mesh` vagy `sfu`, alapértelmezés `mesh`), az Admin panel > Hívások részben, a `config set voice.mode` konzolparanccsal vagy a Launcherben kapcsolható. SFU módban minden felhasználónak egyetlen kapcsolata van a szerverrel az N-1 peer kapcsolat helyett, és a szerver továbbítja a hangot és a képet (mikrofon, kamera, képernyő). Minden szoba követi a módot, a DM hívások is; a szoba megtartja azt a módot, amellyel létrejött, így a váltás csak az új szobákra hat. Az Opus DTX-szel, sávon belüli FEC-kel és 20 ms-os csomagokkal megy a szoba minőségi beállításán, a felhasználónkénti korlátig. Weben, asztali gépen, a C# kliensben és telefonon működik; a mesh szobák ugyanúgy működnek, mint eddig.
- Hang, adatvédelmi megjegyzés: SFU módban a szerver lezárja a hívás titkosítását, és technikailag hallhatja a hívás hangját. A mesh továbbra is végponttól végpontig titkosított a peerek között. Az Admin panel ezt a figyelmeztetést a kapcsoló mellett mutatja.
- Hang, tűzfal megjegyzés: nyisd meg az UDP és TCP `voice.sfu.port` portot a `port + workers - 1` portig (alapértelmezés 40000; a workerek száma automatikus, legfeljebb 4, azaz 40000-40003). A nyilvános cím a TURN automatikus IP beállításaiból vagy a `voice.sfu.announcedHost` értékből jön. Az Admin panel Hangmotor része mutatja az állapotot (szobák, transportok), és figyelmeztet, ha a meghirdetett cím LAN-cím, az SFU nem érhető el, vagy a kliensek nem tudnak kapcsolódni. Ha a kliens nem éri el a hívásszervert, a tűzfalat nevezi meg okként, egyszer újrapróbálja, majd kilép a hívásból.
- Hang: a moderátori némítást és a színpad közönségének némítását SFU szobákban a szerver kényszeríti ki. Egy felhasználó egyszerre egy hangszobában lehet, a többi csatorna hívás közben szabadon használható. Ha a szerver újraindítja a hívásmotorját, a kliensek maguktól visszacsatlakoznak.
- Hang: az SFU motor nélküli klienseket a szerver frissítést kérő üzenettel utasítja el az SFU szobákból. Weboldal-frissítés vagy a kliens újraindítása kell hozzá; a mobilalkalmazást a telepítés után másodszor is el kell indítani a service worker gyorsítótár miatt.
- Szerver: Linuxon és más platformokon egyszer futtasd az `npm run fetch:mediasoup` parancsot a build gépen (csak a Windows x64 mediasoup worker van a tárban).
- Fejlesztőknek: az `npm install` után futtasd az `npm run build:vendor` parancsot a becsomagolt kliens könyvtárak újraépítéséhez. A `node scripts/sfu-e2e.mjs` végponttól végpontig teszteli az SFU hanghívást három fej nélküli Chrome böngészővel egy eldobható szerveren (hangstatisztika, navigálás hívás közben, moderátori némítás, worker összeomlás utáni helyreállás, felhasználónként egy szoba, kilépés, régi kliensek, mesh mód, blokkolt média port).

#### Módosítva
- APK 3.23: SFU hanghívás támogatás. Az asztali kliens, a C# kliens és az Android alkalmazás ellenőrizve SFU és mesh hangszobában (hang mindkét irányban); egyikhez sem kellett kódot módosítani, mert a hívásmotor a webes telepítéssel érkezik.
- A beállított hangmód és az SFU felhasználónkénti korlátja gyorsítótárba kerül, nem olvassa újra a konfigurációt minden szobához és peerhez. A szerverkonzol `config set voice.mode` és `config set voice.sfu.maxKbpsPerUser` parancsa mostantól azonnal érvényes, mint az Admin panelen (`sfu`-ra váltáskor elindul az SFU); a port, a workerek, a hirdetett hoszt és a TCP módosításához továbbra is újraindítás kell.
- Hang, SFU: ha megváltozik a szerver nyilvános IP-címe (a TURN automatikus IP-ellenőrzése vagy egy elmentett TURN-cím miatt), az SFU magától újraindul az új címen, ahogy a TURN is. A folyamatban lévő hívások újraindulnak és automatikusan visszacsatlakoznak, a moderátori némítások megmaradnak. A kézzel megadott `voice.sfu.announcedHost` értéket soha nem írja felül. 30 másodpercenként legfeljebb egy újraindítás fut; az ezen belüli újabb változást az időablak végén alkalmazza, a sikertelen újraindítást pedig néhányszor újrapróbálja. Az indítás utáni első IP-ellenőrzés a helyi hálózati címen indult SFU-t is átteszi a nyilvános címre. Az Admin panel Hangmotor része mutatja a legutóbbi automatikus újraindítást, a LAN-cím figyelmeztetés és az újraindítási jelzés pedig a futó SFU által hirdetett címet követi.
- Admin panel > Hívások: az „SFU nem érhető el” figyelmeztetés csak `sfu` módban jelenik meg, az SFU kapcsolódási hibákról szóló pedig csak akkor, ha a legutóbbi hiba az elmúlt 30 percben történt.
- Hanghívások: a pont-pont (mesh) hívás kódja saját motor modulba került; a mesh hívások ugyanúgy működnek, mint eddig. Ha hívás közben másik hangszobába lépsz, a jelenlegi hívás véget ér és az új szobába csatlakozol, ahelyett hogy „már hívásban vagy” hibát kapnál (web, asztali gép és telefon). Webes telepítés kell hozzá.

#### Javítva
- Hanghívások: másik hangszobába lépéskor előbb a mikrofon indul el, és csak utána ér véget a jelenlegi hívás, így egy mikrofonhiba már nem dob ki mindkettőből. Mesh hívásból való kilépés után sem jöhet már létre közvetlenül egy újabb peer kapcsolat.
- Hang, SFU: ha egy kliens ugyanabba a hívásba csatlakozik vissza (például Wi-Fi-ről mobilnetre váltáskor), friss szerveroldali kapcsolatot kap, ahelyett hogy elutasítás után teljes kilépéssel és újracsatlakozással próbálkozna; a többiek eldobják a régi adásait. Egy résztvevő már nem kaphatja meg ugyanazt az adást többször. Ha az SFU nem tud új szobát nyitni, vagy egyik workere sem él, az új szobák mesh módban indulnak a hívás elutasítása helyett. Szerver telepítés kell hozzá.
- Hang, SFU: a felhasználónkénti korlát leírása szerint a 0 korlátlan; valójában a 0 az alapértékeket jelenti (hang 64, kamera 1500, képernyő 3500 kbit/s). A Launcher súgója a hirdetett hoszthoz mostantól a valódi sorrendet írja (TURN hirdetett hoszt, külső IP, nyilvános hoszt, végül helyi hálózati cím).
- Szerverbeállítások: a `data/config.json` fájlt a szerver már nem írja újra minden olvasáskor. Ha a fájl nem értelmezhető (például mert a Launcher vagy egy szerkesztő éppen menti), a szerver az alapértékeket használja, de nem írja felül, így a TURN titok, a portok és a többi beállítás nem vész el; egy későbbi mentés a hibás fájlt `config.json.corrupt-<idő>` néven félreteszi. Az írás ideiglenes fájlon és átnevezésen keresztül történik, így félig írt fájl soha nem látszik, és a fájl jogosultságai megmaradnak. Az éppen nem olvasható (más program által zárolt) fájlt ugyanúgy kezeli, mint az értelmezhetetlent.
- Hang, SFU: kapcsolódási hiba után az egyetlen automatikus újrapróbálás helyben csatlakozik újra a híváshoz, nem lép ki és be, így a meghívott színpadi előadó előadó marad, és a DM hívás nem csörget újra a másik félnél. Webes telepítés kell hozzá.
- Hang: ha egy hívás egy másik lapon vagy eszközön véget ér, miközben ez a lap még csatlakozott, a lap csendben befejezi a hívást, ahelyett hogy hang nélkül „csatlakozva” maradna.
- Admin panel > Hívások: az SFU beállítások mentését érthető üzenettel elutasítja, ha az SFU porttartomány (`port`-tól `port + workers - 1`-ig, automatikus workerszámnál 4 port) 65535 fölé nyúlna, vagy ütközne a TURN porttal, a TURN relay tartománnyal, a HTTP porttal, a HTTPS porttal (ha a HTTPS be van kapcsolva) vagy az SSH konzol portjával (ha az SSH be van kapcsolva). Csak a megváltozott tartományt ellenőrzi, így egy már meglévő ütközés soha nem akadályoz más mentést, például a visszaváltást mesh módra; a TURN portok SFU-tartományba helyezését is elutasítja, amíg az SFU használatban van.
- Hang, SFU: ha a szerver elutasítja a kamerád vagy a képernyőmegosztásod, üzenetet kapsz, és a gomb kikapcsol, ahelyett hogy azt hinnéd, megosztasz, miközben senki sem látja. Webes telepítés kell hozzá.
- Mobiloldal és Android alkalmazás: a service worker gyorsítótár új nevet kapott (`mc-static-v5`), így e telepítés után a régi, gyorsítótárazott szkriptek egyben törlődnek, nem fájlonként frissülnek. Az új kód futtatásához továbbra is másodszor kell elindítani az alkalmazást.
- Szerver: a WebSocket üzenetek legfeljebb 2 MiB-osak lehetnek (a könyvtár alapértéke 100 MiB volt); a nagyobb keret bontja az adott kapcsolatot. A normál forgalom ennél jóval kisebb.
- Hang, SFU: ha a hívásmotor újraindul, és egy szobába 20 másodpercen belül senki nem tér vissza, a szoba táblája törlődik, és a barátok már nem látják aktívnak a hívást.
- Hanghívások: ha ugyanannak a fióknak egy másik lapját vagy eszközét (vagy bármely második kapcsolatát) bezárod, az már nem bontja a hívást azon a lapon, amelyik csatlakozott, és a csatlakozás közben bezáródó kapcsolat sem hagy szellem résztvevőt, sem nem dobja el a hívást, amelyet egy másik kapcsolat tart. Szerver telepítés kell hozzá.

### 2026-11-15
#### Hozzáadva
- A `/poll <kérdés> | <opció> | <opció> ... [--multi]` és a `/checklist <cím> | <tétel> | <tétel> ...` perjeles parancs közvetlenül az üzenetmezőből küld szavazást vagy ellenőrzőlistát weben, asztali gépen és telefonon (a szavazás 2-10 opciót, az ellenőrzőlista 1-50 tételt vesz fel). Hibás parancsnál a begépelt szöveg megmarad, és a használat látszik.
- A Jegyzetek ellenőrzőlistái opcionális fejlécet kaphatnak, amely a titkosított jegyzeten belül tárolódik, és később szerkeszthető.

#### Módosítva
- Az ellenőrzőlista címe mostantól a kártyán belüli fejléc, nem külön szöveges sor fölötte (web, asztali gép és telefon).
- Wiki: dokumentálva az ellenőrzőlisták (Üzenetküldés, Szerverek és csatornák jogai, Jegyzetek) és az emberek hozzáadása privát üzenetekhez és csoportokhoz (Fiókok), angolul és magyarul.
- Weboldal: a Funkciók és a Főoldal mostantól említi az ellenőrzőlistákat és a csoportos privát üzeneteket (angolul és magyarul), a wiki oldalak mellett.

#### Javítva
- Fórumbejegyzések: az asztali gépen a fórumszál üzenetmezőjéből hiányzott az ellenőrzőlista gomb. Webes telepítés kell hozzá.
- Android: az állandó „A MeshCrowd csatlakoztatva van” értesítés mostantól követi a hálózatot: működő internet nélkül „A MeshCrowd nincs kapcsolatban” szöveget mutat, és visszaváltozik, ha visszajön a net. Az új APK (3.22) kell hozzá.

### 2026-11-14
#### Hozzáadva
- Csoportos DM asztali gépen és telefonon: a Közvetlen üzenetek melletti „+” mostantól több ismerőst is felkínál (egy ember sima DM-et, kettő vagy több csoportot indít, opcionális névvel), és minden beszélgetésen van „Emberek hozzáadása” gomb. 1:1 DM-hez hozzáadva új csoport jön létre veled, a másik féllel és a hozzáadottakkal (az eredeti 1:1 és előzménye változatlan marad); csoporthoz hozzáadva a helyén bővül, legfeljebb 10 tagig, botok nélkül, a szokásos DM-adatvédelmi szabályok szerint. Végpontok közt titkosított DM-ben nem elérhető. A csoportok mindenki normál beszélgetéslistájában megjelennek és élőben frissülnek. Szerver-telepítés kell hozzá.
- Ellenőrzőlisták: tételek listája, amelyeket a tagok pipálnak (bevásárlólista, teendők), weben, asztali kliensen, telefonos weben és Androidon. A pipálatlan tételek pirosak, a pipáltak zöldek, és ha minden kész, az egész kártya zöld lesz. A szövegmező pipa gombjával hozható létre nyilvános és privát csatornában, szálban, DM-ben/csoportos DM-ben és Jegyzetekben. Nyilvános csatornában az új „Ellenőrzőlisták létrehozása” szerepköri jog kell (az adminok és a Üzenetek kezelése joggal rendelkező moderátorok mindig létrehozhatnak); privát csatornában és DM-ben bármely tag létrehozhat. A létrehozó később szerkesztheti a listát (tételek hozzáadása, átnevezése, törlése, átrendezése, cím), és másoknak „pipálhat” vagy „szerkeszthet” hozzáférést adhat; alapból csak a létrehozó pipálhat. A Jegyzetekben a lista a titkosított jegyzeten belül tárolódik, a szerver nem látja. Végpontok közt titkosított DM-ben nem elérhető. Szerver-telepítés kell hozzá.
- Launcher (`Launcher/`, opcionális, egyetlen önálló exe: `Launcher.exe` a bat fájlok mellett; építés: `Launcher/build.bat`). Sötét, Discord-stílusú vezérlőpult a szerverhez: létrehozza a hiányzó adatmappákat és az alap config.json-t; a config.json minden beállítását szerkeszti leírással, tartománnyal, alapértékkel és újraindítás-jelzéssel, mentés előtt változáslistával és config-mentésekkel; indítja, leállítja, újraindítja a szervert; élő konzol szűrőkkel és parancssorral; minden konzolparancs dokumentálva argumentum-űrlappal; naplóböngésző; összeomlás utáni újraindítás késleltetéssel, watchdog, napi újraindítás, memóriahatár, összeomlás-jelentések, eseményidővonal, tálcaértesítés és opcionális webhook; online felhasználók, fiókok, mentések, Doctor állapotellenőrzés és diagnosztikai csomag.

#### Módosítva
- Szerver: a `MESHCROWD_FORCE_CONSOLE=1` bekapcsolja a helyi konzolt csövezett bemeneten is (ezt használja a Launcher); a `status`, `stats` és `list` többé nem kerül a naplóba (`quiet` konzolparancsok). A Launcher konzolos működéséhez szerver-telepítés kell.

### 2026-11-12
#### Javítva
- Chat (minden csatorna, DM és fórumszál): az új üzenetek, szerkesztések, törlések és az újracsatlakozás utáni pótlás mostantól élőben megjelenik üzenetszerkesztés közben is, nem kell megvárni a mentést vagy a megszakítást. A nyitott szerkesztőmező megtartja a szövegét, a kurzort és a fókuszt, a lista pedig nem ugrik az utolsó üzenetre. Csak webes változás.
- Chat szövegmező: a gombok a szöveg alá kerülnek, amint a szöveg második sorba tör (korábban kb. öt sorig várt), így keskeny ablakban nem marad vékony szövegoszlop. A mező kiürítésekor visszaáll egy sorba. Csak web változás.
- Chat (minden csatorna, DM és fórumszál): ha törölsz egy üzenetet, miközben egy másik szerkesztés alatt áll, a szerkesztés teljes oldalfrissítésig nem működött (a felfelé nyíl és a szerkesztés gomb nem csinált semmit, az élő frissítések megálltak). A szerkesztési állapot mostantól magától törlődik, ha a szerkesztőmező eltűnt, a törlés nem törli le a nyitott szerkesztést, és a szerkesztett üzenet törlése megszakítja a szerkesztést. Csak webes változás.
- Telefon: a privát jegyzet-csatorna író mezője külön, teljes szélességű sorba kerül, a csatolás, emoji, mentés és törlés gombok pedig alatta, a következő sorban.
- Az új fórumbejegyzés (szülő üzenet nélkül indított szál) mostantól úgy értesít, mint egy csatornaüzenet: aki a csatornát „minden üzenet" módra állította, vagy akit megemlítettek benne, asztali, tálca- és Android-értesítést kap. Eddig senkit nem értesített. Szerver-telepítés szükséges.
- Android: a privát (titkosított) jegyzethez csatolt fájlok koppintásra nem csináltak semmit. Az app blob-letöltő kapcsolata újra lekérte a visszafejtett blobot, amit a CSP tilt; a jegyzetek mostantól közvetlenül az app mentő hídjának adják át a bájtokat, a fájlnév megtartásával. Csak webes változás, APK-újraépítés nem kell.

### 2026-11-11
#### Hozzáadva
- Android: az értesítési sávban lévő értesítések eltűnnek, ha a beszélgetést egy másik eszközön elolvasod. A PC-n olvasás felébreszti a telefont (UnifiedPush) vagy a következő háttérellenőrzést, ami leszedi az olvasási pozíciódig mindent; a lekérdezés mostantól az olvasási pozíciókat is visszaadja (`read`). Szerver-telepítés és új APK szükséges.

#### Javítva
- Értesítés-lekérdezés: a szálválaszt a szál saját olvasási pozíciójához méri, nem a csatornáéhoz, így az olvasatlan válasz nem marad ki.
- Android: a PC-n (vagy bármely más eszközön) már elolvasott üzenetekről a telefon utólag, felzárkózáskor sem értesít többé. A szerver értesítés-lekérdezése kihagyja a csatorna- és DM-üzeneteket az olvasási pozíciódig; a kitűzés- és szál-események nem érintettek. Csak szerveroldali változás, APK-újraépítés nem kell.

### 2026-11-09
#### Hozzáadva
- C# asztali kliens (`ClientC#/`, WebView2 keret, egyetlen önálló exe, mellette létrejövő `data` mappával). Ugyanaz a webes felület és ugyanaz a `dismesh-client-config.json`, mint az Electron kliensnél; tálcaikon olvasatlan-villogással és legutóbbi listával, értesítések, letöltések tálcaállapottal, `mcr://` meghívó linkek, egy példány, tanúsítvány-rögzítés, bezárás a tálcára, és a lap felső sávja a címsor (minimalizálás/maximalizálás/bezárás ugyanabban a sorban). Az Electron marad a fő kliens.
- C# kliens: a WebView2 futtatókörnyezet beágyazható az exe-be (`ClientC#/bundle-webview2.ps1`, majd `dotnet publish`; az exe ~250 MB lesz). WebView2 nélküli gépeken egyszer kicsomagolja a `data/webview2-runtime` mappába; ahol van telepítve, azt használja.

### 2026-11-08
#### Javítva
- Asztali alkalmazás: a megnyitva hagyott csatorna, miközben az ablak a tálcára van rejtve vagy kis méretű, már nem számít "nézettnek", így az új üzenetei Windows-értesítést kapnak és megjelennek a tálca legutóbbi listájában. A tálca egy elemére kattintva az kikerül a listából, és pontosan arra az üzenetre ugrik. Az új asztali kliens-buildet igényli.
- Beépített ffmpeg futtatókörnyezet (`npm run fetch:ffmpeg`, a `runtime/ffmpeg/` mappába; a PATH-on lévő ffmpeg előtt ezt használja), így a videók indexképei ffmpeg telepítése nélkül is működnek a gazdagépen.
- A csatornákban közzétett videók csatornaváltáskor már nem töltődnek újra: a csatolmányok egy napig a böngésző gyorsítótárában maradnak, a videó pedig lejátszásig semmit sem tölt le. A szerver a videó első képkockáját indexképként állítja elő (ffmpeg kell a gazdagépen; nélküle a lejátszó üres marad, de semmi nem romlik el). A DM-videók titkosítva tárolódnak, ezekhez nincs indexkép.

#### Hozzáadva
- Asztali alkalmazás (Beállítások > Asztali alkalmazás): kapcsolók a megnyitott csatorna értesítéséhez, ha az app rejtett/kis méretű (be) vagy csak nincs fókuszban (ki), valamint beállítás arra, hány legutóbbi értesítést listázzon a tálcamenü (0-15, alapértelmezett 5). Csak a kliensben.
- Asztali alkalmazás: letöltésjelző a csatolmányokhoz (fájlonkénti folyamatjelző, megszakítás, Megnyitás és Megjelenítés mappában, tálcaikon-folyamat) és új Beállítások > Letöltések fül, ahol vagy minden fájlnál rákérdez a mentés helyére, vagy mindig egy választott mappába ment (Tallózás vagy beírt útvonal). Az új asztali kliens-buildet igényli.
- Automatikus távol státusz: Beállítások > Státusz (asztali) vagy Te > Állapot beállítása > Automatikus távol (Android) – a megadott tétlenségi idő után a státuszod Távol lesz, tevékenységre visszaáll Elérhetőre. A 0 kikapcsolja. Csak az automatikus váltást vonja vissza, a saját magad beállított státuszt soha.
- Csevegés betűtípusa és szövegmérete a témaszerkesztőben. Csak az üzenetek szövege és az üzenetmező változik, a felület nem. Csak rendszerbetűk.
- Android: az értesítések és az alkalmazás szövegei magyar fordítást kaptak (a telefon nyelvét követi).

#### Módosítva
- Weboldal és wiki (EN és HU): az összes képernyőkép újra készült a demóközösséggel, illusztrált, jogdíjmentes (CC0) avatarokkal és kameracsempékkel; új képek a hangeffekt-panelhez, az utolsó emojikhoz, a Mentés a jegyzetekbe funkcióhoz, a Küldés később ablakhoz, a névhatásokhoz és bioszerkesztőhöz, az automatikus távolléthez, az értesítési rácshoz, a csevegőbetűtípushoz, a tagonkénti korlátozásokhoz és a telefonos alkalmazáshoz. Mindkét bemutatóvideó újra felvételre került az új funkciókkal.
- A naplócsatornák automatikus eseményei (belépések, átnevezések stb.) csak olvasatlannak jelölik a csatornát. Csak azokat értesítik, akik a csatornát „minden üzenet" értesítésre állították, és az értesítés szövege most már lokalizált.

#### Módosítva
- Gyorsabb üzenetküldés, főleg forgólemezes lemezen: a szerver azonnal válaszol, amint az üzenet el van mentve és szét van küldve, az értesítési, Android-sor és bot munkát utána végzi (csatornákban, szálakban és privát üzenetekben); az SQLite `synchronous=NORMAL` módban fut (a commit nem vár lemezszinkronra; áramszünet esetén az utolsó pillanatok adatai elveszhetnek, de az adatbázis sosem sérül), a WAL ellenőrzőpontja időzítőről fut az üzenetküldés helyett; egy üzenet értesítési írásai egyetlen commitban vannak; a tagonkénti jogosultság-, némítás- és figyelmen kívül hagyás-lekérdezések üzenetenként egyszer futnak le tagonként kb. 15 helyett (300 tagú szerveren egy átlagos üzenetnél 73 ms helyett kb. 1 ms). A `scripts/bench-send.mjs` méri.

#### Javítva
- A hivatkozás-előnézetek sosem mutatták a képüket (pl. GitHub-linkeknél): az oldal CSP-je csak a saját eredetű képeket engedi, ezért a böngésző blokkolta a külső `og:image`-et. A képet most a szerver tölti le és szolgálja ki (`GET /api/link-preview/image`, csak bejelentkezett felhasználóknak, ugyanaz a privát címek elleni védelem, nincs átirányítás, PNG/JPEG/GIF/WebP legfeljebb 5 MB, SVG soha), asztali, webes és Android felületen.
- Asztali csevegés: az ablak átméretezése már nem tolja el a beszélgetést; az alja rögzített marad, vagy a látható üzenet a helyén marad.
- Asztali: az ugrás az utolsó üzenetre gomb minden csevegőnézetben (hangcsevegő, szálak) a csevegéshez és az üzenetmezőhöz igazodik.

### 2026-11-07
#### Hozzáadva
- Asztali, Electron és web: az emoji-választó a kategóriafülek alatt, mindig látható sorban mutatja az utolsó 10 választott emojit (közös előzmény az Android-alkalmazás legutóbbi listájával).
- Android: hangtár gomb az üzenetmezőben (szerverek csatornáiban és szálaiban): egy hangra koppintva hangüzenetként elküldődik (vagy lejátszódik a hívásban, ha azon a szerveren hangcsatornában vagy), a ▶ előhallgatja. A hangüzenetek mostantól lejátszó gombbal jelennek meg a mobilos csevegésben.
- Android: az Értesítések fülön a kuka gomb törli a teljes listát.

#### Javítva
- Android: a letöltött DM-mellékletek `<azonosító>.bin` néven mentődtek (egy APK nem telepíthető így), mert a szerver `filename*=UTF-8''…` fejlécéből a fájlnév elveszett; mostantól a valódi név kerül mentésre.
- Android: a letöltések némák voltak. Mostantól „Letöltés…” üzenet, folyamatjelző értesítés és „Letöltés kész” értesítés (új, alapértelmezett fontosságú csatornán) jelenik meg, hibánál pedig az okot mutató üzenet.
- Android: az offline gyorsítótár megújul (a gyorsítótár neve emelve), így a régi CSS-t és JS-t tartó telefonok az alkalmazásadatok törlése nélkül megkapják az új fájlokat.
- Az „Új üzenetek" vonal és az első olvasatlanra ugrás sosem jelent meg (asztali és mobil): a jogosultság-ellenőrzés a csevegés megnyitásakor 0-ra rögzült. Mostantól a megnyitáskor betöltött legújabb üzenetet használja, így a vonal azoknál az üzeneteknél jelenik meg, amelyek az eszköz offline ideje alatt érkeztek.
- Asztali: a beszélgetés a legújabb üzenetnél marad, amíg a képek és beágyazások betöltődnek (korábban az aljától elmaradva állt meg, nem ott, ahol abbahagytad), és kerek „Ugrás a legújabbhoz" gomb jelenik meg, ha el vagy görgetve az aljától.
- Jegyzetek: nagy fájl csatolásakor „Titkosítás…", majd feltöltési folyamatjelző látszik a piszkozatban ahelyett, hogy semmi sem történne; a mentés megvárja a feltöltés végét.
- Jegyzetek: a jegyzetek szövege újra kijelölhető és másolható asztali gépen.
- Android: a barátok gomb már nem mutat piros „0" jelvényt, ha nincs kérés.
- Android: a háttér-értesítések már nem jelentik be azokat az üzeneteket, amelyek az alkalmazás nyitva tartása alatt érkeztek (a lekérdezési kurzor a háttérbe váltáskor továbblép); az alkalmazáson belüli értesítési lista is kihagyja az éppen nézett beszélgetés üzeneteit.
- Android: az „Ugrás a legújabbhoz" mostantól kis kerek nyíl gomb a sarokban, a széles pirula helyett.
- Android: az animált néveffektek újra animálnak (a mobil és a közös csevegő stíluslapból is eltávolítottuk a csökkentett mozgás szabályát; a telefon mindkettőt betölti).
- A kitűzött üzenetek listája (asztali panel, fórumszál-panel és mobil Infó > Kitűzöttek) élőben frissül, amikor egy üzenetet kitűznek vagy levesznek.

### 2026-11-06
#### Eltávolítva
- A végpontok közötti titkosított DM-ek megszűntek: a beszélgetésenkénti „titkosítás bekapcsolása", a ratchet, a biztonsági számok / ellenőrző lapok, a titkosított DM-fájlok és az „Az üzenet nem fejthető vissza" állapot. Ezzel megszűnnek azok a hibák is, hogy a saját titkosított üzeneteid nem voltak visszafejthetők, és hogy a DM-értesítés beragadt, ha egy beszélgetést titkosításra váltottál. A meglévő végpontok közötti titkosított DM-előzmények csak a kliensek által olvasható titkosított szöveg volt, ezért a szerver a következő indításkor törli őket (egyszeri migráció). Az útleveled és a titkosított Jegyzet csatornák változatlanok. A DM-ek újra hagyományos üzenetek, így a szerkesztés, továbbítás, szavazás, időzítés, keresés, botok és csatolmányok minden beszélgetésben működnek.
- Az üzenetek „Megjelölés olvasatlanként" funkciója megszűnt (asztali menü és mobil lap): a megnyitott beszélgetés olvasottnak számít, így az olvasatlan vonal megjelenése után azonnal eltűnt. Használj könyvjelzőt vagy emlékeztetőt.

#### Javítva
- Fórumbejegyzések: a megnyitott bejegyzésben a kitűző gomb mostantól mutatja a piros „új kitűzés" pontot, ha valaki kitűz egy üzenetet, és a pont eltűnik, ha megnyitod a kitűzöttek listáját.
- Hangtár normál csatornákban és szálakban: egy hang kiválasztása most lejátszható hangüzenetként kerül a csatornába (kattintásra mindenkinek szól), ahelyett hogy semmit sem csinálna. Ugyanazon a szerveren hívásban továbbra is a szobának szól.
- Szövegkijelölés és kurzorok: csak az üzenetszöveg, a beviteli mezők, a kód és a profilszövegek jelölhetők ki (nem lehet többé avatárt, képeket, menüket és gombokat kijelölni), a menük és gombok pedig már nem mutatják a szövegkurzort.

#### Hozzáadva
- Jegyzetcsatornák: emoji-választó gomb az üzenetmező mellett.
- Jobb kattintás egy üzenetre > „Mentés a Jegyzetekbe" a szövegét átmásolja az egyik Jegyzetcsatornádba (több csatorna esetén almenü jelenik meg), a feladóval és az idővel. A jegyzetben erre a sorra kattintva az eredetire ugrasz; ha törölték, felugró ablak jelzi, a mentett másolatod megmarad. Egyelőre csak asztali gépen.
- Szerverenkénti tagkorlátozások: a moderátorok (Tagok moderálása) letilthatják egy tag saját névszínét, néveffektjeit, matricáit vagy bio-formázását, csak az adott szerveren (szerverbeállítások > Tagok > tagmenü > Korlátozások). A korlátozott nevek mindenkinek egyszerűen látszanak azon a szerveren, a bio sima szövegként jelenik meg a kártyán, a matricaküldést pedig elutasítja. A módosítások bekerülnek a naplóba. Más szervereket és privát üzeneteket nem érint.
- Beállítások > Hang és videó: mások hangtár-hangjainak némítása vagy hangerejük csökkentése (hívások és hangüzenetek, csak ezen az eszközön). A hangtár felugró ablakában gyors némítógomb is van ugyanehhez a beállításhoz.
- Bemutatkozás-szerkesztő: emoji-választó gomb a formázósávban.
- `/wipe <szám>` (csak adminoknak: oldal- és szerveradminisztrátorok): törli az aktuális csatorna utolsó N üzenetét (legfeljebb 1000), a fájlokkal együtt.
- Helyi szerverkonzol: a `purge` gyári állapotba állítja a szervert (fiókok, szerverek, üzenetek, privát üzenetek, feltöltések). Kell hozzá a `purgePassword` a `data/config.json`-ban és a `PURGE` beírása; előtte biztonsági mentést készít, megtartja a config.json-t, a tanúsítványokat és a mentéseket, majd újraindul. A `ban`, `unban`, `ipban`, `ipunban` és `ipbans` már korábban is léteztek.
- Asztali alkalmazás: a Beállítások > Asztali alkalmazás alatt kapcsolóval ki-be kapcsolható az F11 teljes képernyős gyorsbillentyű.
- Admin panel jelentések: a jelentett felhasználó szerint csoportosítva, Függőben / Megoldott / Elutasított / Mind fülekkel. A függőben lévő jelentés szerkeszthető marad (ok, csak adminoknak látható jegyzetek); a megoldás vagy elutasítás rögzíti, ki és mikor tette, a lezárt jelentés újranyitható, és jelentést csak megoldott vagy elutasított állapotban lehet törölni (a „Lezártak törlése" ezt tömegesen végzi, felhasználónként vagy mindenkire; a függőben lévőkhöz sosem nyúl).
- Admin panel felhasználók: a felhasználói menü „Normál felhasználó (nincs stábszerep)" pontja egyszerre elvesz minden stábszerepet, a stábszerep nélküliek pedig „Normál felhasználó"-ként látszanak.
- Névszín: mindenki beállíthatja a saját névszínét (előre megadott színek és szabad színválasztó) a Beállítások > Fiókom oldalon és a telefonos profilszerkesztőben. A szerver szerepkörének színe szerveren mindig erősebb, a moderátor által adott tagonkénti szín továbbra is mindkettőt felülírja, privát üzenetekben pedig a személyes szín látszik.
- Néveffektek: a névszín mellett mindenki animált szövegeffektet adhat a saját nevének (szivárvány, színátmenet, ragyogás, neon, pulzálás, csillogás, tűz, hullám; a csökkentett mozgást kérőknél kikapcsolva), élő előnézettel. A profilkártya mindig a saját színedet és effektedet mutatja. Szerveren a szerepkör színe (vagy a moderátortól kapott szín) elrejti az effektet és a személyes színt; színes szerepkör nélkül a saját megjelenésed látszik. Privát üzenetekben mindig látszik.
- Néveffekt-szerkesztő: az „Az effekt testreszabása" alatt saját színeket (legfeljebb ötöt; két szín a teljes szivárvány helyett kétszínű átmenetet ad) és ciklusonkénti sebességet választhatsz élő előnézettel, a Beállítások > Fiókom oldalon és a telefonos profilszerkesztőben.
- Szerepkör-effektek: a szerver szerepköre animált néveffektet kaphat (ugyanazok az effektek, színek és sebesség) a Szerverbeállítások > Szerepkörök alatt; akiknek ez a legmagasabb színes szerepkörük, azok kapják ezen a szerveren a nevükön, és a szerepkör mindig erősebb a személyes effektnél.
- Hangtár: az üzenetmező hangjegy gombja minden szerveres csatornában listázza a szerver hangjait; egyre kattintva te hallod, vagy az egész szoba, ha a szerveren hanghívásban vagy.
- Emoji, matricák és hangok: tömeges feltöltés (több fájl kijelölése, a nevek a fájlnevekből készülnek és egyediek lesznek) és kattintásos átnevezés a Szerverbeállításokban.
- Időzített üzenetek: a szerkesztő mutatja az időzónádat, élő „küldés ... múlva" sort, több gyorsválasztót (3 óra, ma este), karakterszámlálót és ellenőrzést, a függőben lévő időzített üzenet pedig szerkeszthető (szöveg és idő) a listából.
- Az Electron jobb gombos menüje (Kivágás, Másolás, Beillesztés, ...) az alkalmazás nyelvét használja.
- A privát üzenetek mellékletei is titkosítva tárolódnak: a fájlok feltöltés közben lezárásra kerülnek (64 KiB-os AES-256-GCM darabok, így a hang és a videó továbbra is tekerhető), véletlen néven tárolódnak, és csak a beszélgetés tagjainak (vagy azoknak szolgálnak ki, akik látnak egy továbbító üzenetet) jönnek le; a nevük, a szavazási opciók és a föderációs sorban álló privát események is lezárva tárolódnak. A meglévő privát fájlok és nevek a következő indításkor egyszer lezárásra kerülnek (nagy könyvtárnál néhány perc; előtte mentsd a `data/` mappát).
- Profil bio szerkesztő: félkövér, dőlt és szövegszín-paletta (meg egyéni szín) élő előnézettel, asztali gépen és mobilon. A bio továbbra is egyszerű szöveg egy apró jelöléssel (`**félkövér**`, `*dőlt*`, `[#rrggbb]szöveg[/]`), legfeljebb 200 karakter; a profilkártyák biztonságosan jelenítik meg.
- A DM-szöveg mostantól titkosítva van tárolva a szerveren: az üzenetszöveg, a hivatkozás-előnézetek, az időzített DM-ek és a DM-ekről sorban álló Android-értesítések AES-256-GCM-mel lezárva kerülnek az adatbázisba, a DM-szöveg pedig kikerül a keresési indexből (a DM-keresés visszafejti és átnézi a beszélgetés legutóbbi 5000 üzenetét). Ez az adatbázisfájlt, a mentéseit és az írási naplót védi; a futó szerver továbbra is olvassa a DM-eket (keresés, botok, moderációs jelentések). Nem kell hozzá beállítás, és minden beszélgetésben működik. A kulcs a `DISMESH_DM_KEY` (base64, 32 bájt), vagy ha nincs megadva, egy véletlen kulcs a `data/dm-at-rest.key` fájlban - **mentsd az adatbázissal együtt; nélküle a lezárt DM-ek nem olvashatók**. A frissítés utáni első indításkor a meglévő DM-ek egyszer lezárásra kerülnek, a keresési index megtisztul és az adatbázis tömörítve lesz (nagy adatbázisnál ez eltarthat egy ideig). Még nem fedett: a csatolmányok nevei és fájljai, a szavazások opciói és a föderált szerverekre továbbított üzenetek.

#### Javítva
- Egyetlen feltöltési korlát az egész szerverre: a `data/config.json` `maxUploadMb` értékét az Admin panel (Áttekintés > Melléklet-beállítások) és az SSH-konzol is ugyanazt szerkeszti, újraindítás nélkül azonnal érvénybe lép, és a felhasználók méretfigyelmeztetése ezt mutatja (a kliensek újracsatlakozáskor frissítik). Korábban az Admin panelnek volt egy második, csak csökkenteni képes korlátja, így a kettő eltérhetett. A régi Admin panel-korlát az első indításkor beolvad a konfigurációs értékbe. A Webhelyek PHP folyamataiban a feltöltés le van tiltva, ezért nincs külön korlátjuk.
- A megjelenített nevek minden írásrendszert, emojit és szimbólumot megtartanak, de kiszűrik a kinézetet vagy a logikát megzavaró karaktereket: vezérlő- és sortörő karaktereket, nulla szélességű és írásirányt váltó karaktereket, címke- és privát használatú karaktereket, árva helyettesítőket és néhány üresnek látszó kitöltőt; az egymásra halmozott kombináló jelek korlátozva vannak, és a 32 karakteres korlát egész karaktereket számol. A meglévő nevek a következő indításkor egyszer megtisztulnak.
- A szerversávból megnyitott szerver oda tér vissza, ahol abbahagytad (felhasználónként és szerverenként), nem az első csatornára.
- Az admin áttekintés statisztikái frissülnek, amíg a panel nyitva van, az üzenetszám pedig nem számolja a rendszeresemény-sorokat, így az üzenetek törlése csökkenti.
- Asztali alkalmazás: a jobb gombos menü (Kivágás / Másolás / Beillesztés / Összes kijelölése, helyesírási javaslatok, Másolás hivatkozásoknál) minden beviteli mezőben és bárhol kijelölt szövegen működik.
- A barátkérés elfogadása után a személy azonnal a barátlistára kerül asztali gépen és mobilon; mobilon az Üzenetek fülön a Barátok gombon jelvény látszik, amíg kérés vár.
- Mobil / Android: a képnézegető Mentés gombja most már működik az Android-alkalmazásban (az alkalmazás saját mentési útvonalára adja a képet, és „Mentve a Letöltések mappába" üzenettel jelez; az első változat egy hivatkozás-letöltésre támaszkodott, amit a WebView figyelmen kívül hagy).
- Mobil / Android: a képnézegető csípéssel és dupla koppintással nagyítható, húzható, van bezárás és Mentés gombja.
- A „Megjelölés olvasatlanként" azonnal megrajzolja az új üzenetek vonalát a megnyitott beszélgetésben (asztali és mobil); mobilon eddig eggyel későbbi üzenettől jelölt.
- A megjelenített nevek legfeljebb 32 karakteresek (regisztráció, profil, admin szerkesztés, föderált felhasználók), a beviteli mezők is ezt érvényesítik.
- Csatolmányok: a futtatható fájlok és szkriptek (exe, com, bat, cmd, ...) és a feltöltési korlát feletti fájlok feltöltés előtt érthető üzenettel elutasítva; a szerver a tiltott típust hibával utasítja el ahelyett, hogy csendben eldobná a fájlt és a csatolmány nélküli üzenetet közzétenné. Az /api/config már az érvényes korlátot adja.
- A feltöltés csatorna- vagy ablakváltáskor is folytatódik; visszatéréskor újra látszik az állapotával, és értesítést kapsz, ha kész vagy sikertelen. A feltöltésnek folyamatjelzője van, és megszakítható.

### 2026-11-05
#### Hozzáadva
- Értesítési rács: minden felhasználó állapotonként (Elérhető, Távol, Elfoglalt, Láthatatlan) és eseménytípusonként (privát üzenetek, privát említések, csatornaüzenetek, csatorna-említések, szálválaszok, hívások, barátkérések, kitűzések és emlékeztetők) maga dönti el, hogy szól-e hang, megjelenik-e felugró ablak, megjelenik-e a PC tálcáján, és riaszt-e Androidon. Beállítások > Értesítések asztali gépen és weben, a Te fül mobilon és az Android-alkalmazásban. Minden állapot szerkeszthető, az Elérhető is (figyelmeztetéssel „nem ajánlott", ha az Elérhető eltér az alapértékétől), a „Másolás innen…" egy másik állapotot másol át, és van visszaállítás gomb állapotonként és az összesre. A szerveren tárolódik, így minden eszközödre követ. A némított szerverek és csatornák továbbra is némák maradnak. Az alapértékek a régi viselkedést adják (Elfoglalt és Láthatatlan néma, a többi bekapcsolva).
- Biztonság: a regisztrációhoz mostantól alapból mindig captcha kell. Admin panel > Biztonság > Captcha külön módot ad a bejelentkezésre (alapérték: sikertelen próbálkozások után) és a regisztrációra (alapérték: mindig), mindkettő Soha / Sikertelen próbálkozások után / Mindig, a régi közös mód és a „Hol" jelölőnégyzetek helyett; a mentett beállítások automatikusan átállnak. A bejelentkezési és a regisztrációs hibákat a captcha külön számolja, így a sikertelen bejelentkezések már nem váltanak ki captchát regisztrációkor, és fordítva; a sikertelen bejelentkezés miatti IP-tiltás továbbra is mindkettőt számolja.
- Android-alkalmazás: háttérben „csatlakoztatva" előtér-szolgáltatás fut (CPU- és Wi-Fi-zárral), így a websocket kapcsolat néhány perc után nem szakad meg, és az alkalmazás már naprakész, amikor visszatérsz.
- Mobil oldal: a profilkártya mostantól megegyezik az asztali kártyával (borító, állapotpont, bot jelvény, szerverrang és névszín, közös szerverek, bio helyőrző).

#### Módosítva
- Az egyetlen értesítési hang legördülő (Beállítások és az egyéni állapot párbeszédablak) helyét a rács veszi át. Akik „mindig" vagy „soha" értéket választottak, automatikusan a nekik megfelelő rácsot kapják, így a hangok viselkedése nem változik. Az androidos riasztások is követik a rácsot: ha az aktuális állapot Android cellája ki van kapcsolva, a szerver már nem küldi el a riasztást.
- Mobil oldal: a piros offline sáv csak 6 másodperc kapcsolat nélküli idő után jelenik meg, és az alkalmazásba való visszatéréskor a listák és a megnyitott csevegés azonnal újratöltődnek HTTP-n, nem várva a websocketre.
- A mobil emoji-választó minden választás után nyitva marad (több emoji is hozzáadható), és csak bezáráskor csukódik be.

#### Javítva
- Biztonság: a feliratkozott IP-tiltólisták (FireHOL level 1, Spamhaus, Tor) már nem tiltják a privát, loopback, link-local és carrier-grade NAT címeket (10/8, 172.16/12, 192.168/16, 127/8, 169.254/16, 100.64/10). A FireHOL level 1 tartalmazza ezeket a tartományokat, ezért bekapcsolása kizárt mindenkit, aki LAN-on, VPN-en vagy reverse proxy mögött volt, az admint is. A kézi tiltások rájuk továbbra is érvényesek.
- A bejelentkező és regisztrációs oldalak görgethetők, ha magasabbak az ablaknál (a mobil oldal és az Android-alkalmazás kis képernyőn levágta az aljukat, pl. a captchát és a gombot), a kártya felett és alatt némi ráhagyással minden platformon.
- Szerverbeállítások: új szerverikon kiválasztásakor az azonnal megjelenik előnézetként, ahelyett hogy a feltöltés végéig nem látszana semmi.

### 2026-11-04
#### Hozzáadva
- A hanghívások beállítás nélkül, közvetlenül csatlakoznak LAN-on és privát VPN-eken (Radmin, ZeroTier, SoftEther, Hamachi): a közvetlen utat a STUN/TURN mellett párhuzamosan próbálja, és a legjobban működőt használja, a STUN/TURN automatikus tartalékkal weben, asztali gépen és Androidon. Opcionális `lanNetworks` beállítás (CIDR-ek JSON listája, pl. `["26.0.0.0/8","192.168.3.0/24"]`; a konzolban `config set lanNetworks ...`) kihagyja a kósza adaptereket (Docker, WSL), így a VPN-hívás gyorsabban létrejön; alapból üres.
- Admin panel > Hívások: új „LAN / VPN hálózatok" mező a `lanNetworks`-höz (soronként egy CIDR, példákkal Radminhoz, Hamachihoz, ZeroTierhez) és egy „Hogyan csatlakozik a hang" súgódoboz, amely elmagyarázza a közvetlen, STUN és TURN útvonalakat és a külső szerverek címének megadását.
- `scripts/tour/voice-ice.mjs` végpontok közötti ellenőrzések (böngészős peerek közvetlenül, erőltetett TURN relé, lanNetworks tartalék, böngésző–Electron, az Electron megjegyzi a maximalizált ablakot) és `scripts/tour/voice-ice-android.mjs` (Android emulátor és asztali peer).
- A hangminőség-pont tippje mostantól megmondja, hogyan jut el a hang (közvetlen LAN/VPN, NAT/STUN-on át, vagy továbbítva/TURN); az asztali kliens itt a gép hálózati adaptereit is felsorolja.

#### Módosítva
- A README.md a lényegre rövidült: a weboldalra és a wikire mutat, és egyértelműen kimondja, hogy a futtatókörnyezetek (Node, PHP, Electron, node_modules, APK-k) csak a Releases-ben vannak, a forrásból futtatás lépéseivel. A szerver „PHP nem érhető el" naplósora most megmondja, honnan szerezhető PHP.
- Android-alkalmazás 3.16 és újraépített asztali kliens (hang ICE és ablakállapot változások). A wiki (EN és HU) dokumentálja a csatlakozási útvonalakat, a `lanNetworks` beállítást és az asztali ablak megjegyzését.

#### Javítva
- Asztali kliens: „indítás kicsinyítve" beállítással és megjegyzett maximalizált ablakkal az ablak maximalizáltan jelent meg induláskor, ahelyett hogy a tálcára / tálcasávra ment volna. A maximalizálás mostantól csak akkor érvényesül, amikor az ablak először kerül vissza (tálcakattintás, dupla kattintás).
- Hang: az ajánlat/válasz előtt érkező ICE-jelöltek csendben elvesztek, ami hang nélküli hívást eredményezhetett; mostantól visszatartja és alkalmazza őket. A megszakadt kapcsolatot ICE-újraindítással próbálja újra (legfeljebb 3-szor), mielőtt a peert lezárná, ahelyett hogy azonnal bezárná.
- Az asztali kliens megjegyzi a maximalizált ablakot: ha maximalizálva zártad be, legközelebb is maximalizálva indul, nem a kisebb alapméretben. A normál (nem maximalizált) méret megmarad a visszaállításhoz.

### 2026-11-03
#### Hozzáadva
- A mobil oldal és az Android-alkalmazás az első látogatás után kapcsolat nélkül is működik: az utoljára megnyitott 8 szerver részletei (csatornák, rangok, tagok) is megmaradnak, így a csevegéseik offline is megnyílnak a gyorsítótárazott üzenetekkel. Az alkalmazás indulása már nem vár a nyelvlistára, ha a hálózat halott (2 másodperces korlát).
- Mobil oldal és Android-alkalmazás: az utoljára megnyitott 8 csevegés legújabb üzenetei az eszközön maradnak, és a csevegés újranyitásakor azonnal megjelennek, majd lecserélődnek a friss oldalra (a gyorsítótárazott másolat törlődik, ha elvesztetted a hozzáférést). A titkosított beszélgetések soha nem tárolódnak. A kijelentkezés vagy a lejárt munkamenet törli.
- A titkosító könyvtár (libsodium) mostantól csak a titkosítás első használatakor töltődik be, nem minden oldalindításkor, így a web és a mobil oldal gyorsabban indul.
- Gyorsabb indulás a mobil oldalon és az Android-alkalmazásban, főleg mobilhálózaton: (1) egy service worker (`web/sw.js`) a statikus fájlokat (szkriptek, stílusok, betűtípusok, nyelvfájlok, ikonok, emoji) gyorsítótárból szolgálja ki, és a háttérben frissíti; az API-hívásokat, a websocketet és a privát mellékleteket soha nem gyorsítótárazza; https-t (vagy localhostot) igényel, így a sima http szerverek kihagyják. (2) A munkamenet-ellenőrzést, az összes listát és a nyelvfájlokat most egyszerre kéri le, nem egymás után. (3) Az utolsó ismert szerverek, beszélgetések, barátok és beállítások az eszközön maradnak, és a következő indításkor azonnal kirajzolódnak, majd friss adatra cserélődnek; offline módban a gyorsítótárazott nézet marad, a kijelentkezés vagy a lejárt munkamenet törli. Az üzenetek még nincsenek gyorsítótárazva.
- Némítás és némítás feloldása a jobb gombos menüből: kattints jobb gombbal egy csatornára az oldalsávban a Csatorna némítása (15 perctől örökre) / Csatorna némításának feloldása menüponthoz, harang ikonnal és a hátralévő idővel; a némított csatornákon kis némított harang látszik. A szervermenü Szerver némítása / feloldása pontjai ugyanilyen ikonokat kaptak.
- A szerver hibaüzenetei (rossz jelszó, érvénytelen meghívó, jogosultságok, korlátok és más, kb. 330 darab) mostantól le vannak fordítva: az alkalmazás minden szerverüzenetet a választott nyelvre képez le a `lang/*.json` új `apiErrors` szekcióján keresztül (angol és magyar); az ismeretlen üzenetek úgy jelennek meg, ahogy érkeztek. Web, asztali gép és Android esetén is.
- Android: az alkalmazásikon, az adaptív/témázott ikon és az értesítési ikon mostantól a szellem.
- Android: betöltőképernyő. Egy helyi indítóképernyő (szellem, „MeshCrowd - <szervernév> betöltése" és a 3D gyűrűs betöltő az asztali kliensből) azonnal megjelenik, amíg a szerver válaszol, szürke képernyő helyett; ugyanez a betöltő látszik az oldal indulása közben. Egy szellemes rendszer-indítóképernyő fedi a hidegindítást.
- Oldalbeállítások (Site): képet tölthetsz fel a Site ikonjának (vagy eltávolíthatod), kikapcsolhatod az ikon hátterét és kiválaszthatod a színét. A kép nélküli Site földgömböt mutat, a kiválasztott színen, ha van.
- Szerverikon háttere: a Szerverbeállítások > Áttekintés alatt kikapcsolhatod a szerverikon mögötti korongot (az átlátszó ikonok ekkor egyedül látszanak, rámutatáskor és kijelöléskor is), és kiválaszthatod a színét. Az ikon nélküli szerver mindig a kezdőbetűit mutatja a korongon, a kiválasztott színnel. A meglévő szerverek megtartják jelenlegi kinézetüket (háttér bekapcsolva). Web, asztali gép és Android esetén is.
- Hívások (STUN/TURN) dinamikus nyilvános IP-vel: az Admin panel > Hívások ütemezetten (alapból 5 percenként) újraolvashatja a WAN-címet a routertől UPnP-n, egy általad megadott STUN-szervertől, vagy egy általad megadott URL-ről, így nincs szükség harmadik félre. Változáskor az új cím az `externalIp`-be kerül, a régi `previousIp`-ként megmarad, és a beépített szerver újraindul; a privát/CGNAT eredményeket elutasítja. Új `turn.autoIp*` beállítások, „Mentés és ellenőrzés most" gomb és állapotsor.
- Eszközök (Beállítások > Eszközök, Android Te fül): felsorol minden böngészőt és alkalmazást, amely be van jelentkezve a fiókodba (eszköz, IP, utolsó aktivitás, bejelentkezés ideje), és bármelyiket kijelentkeztetheted, vagy az összes többit; a visszavont eszköz azonnal kijelentkezik és élő kapcsolata megszakad.
- Admin panel > Szerverek: minden szerver tulajdonossal, tagokkal és létrehozási dátummal; azonnali törlés (megerősítéshez be kell írni a nevet) vagy időzített törlés órákban vagy napokban, futásig visszavonható. Egy háttérfolyamat hajtja végre az esedékes törléseket.
- „Egyéni állapot eltávolítása" elem az avatar állapotmenüjében (web, asztali gép és Android), amíg egyéni állapot be van állítva.
- Az eszközök kapcsolatmegszakadás után mindent újraszinkronizálnak, így az offline közben történt változások a frissítés gomb megnyomása nélkül megjelennek.
- Wiki (EN/HU): dokumentálva az eszközök, az admin Szerverek fül, az egyéni állapot eltávolítása és az automatikus eszközszinkronizálás.
- Meghívó párbeszédablak és az Android „Meghívókód másolása": ha a szervernek van egyéni (vanity) linkje, kiválaszthatod, melyiket oszd meg (az egyéni előre kijelölve) vagy a véletlen kódot.
- Avatarháttér-színválasztó az „Avatar háttérszínének megjelenítése" jelölőnégyzet mellett (web, asztali gép és Android); a szín felhasználónként tárolódik, és mindenki látja.
- „Megtekintés idegenként" gomb a profilszerkesztőben és a profil-felugró „..." menüjében (web, asztali gép és Android): pontosan úgy mutatja a profilodat, ahogy egy nem barát látja, a privát mezők nélkül.
- Admin panel: bio szerkesztése a Felhasználó szerkesztése alatt (moderáció), és egy Jelenlét oszlop, amely megmutatja, hogy az egyes felhasználók éppen online vannak-e (a láthatatlanokat is, csak itt látható).
- Egyéni állapot emoji jelvény az avatarokon a tagok listájában, a privát üzenetek listájában, a barátlistában és a felhasználósávban; a teljes egyéni állapotszöveg is megjelenik a barátlistában és a felhasználósávban (Androidon a barátlistában és a profilban is).
- Kitűzés gomb pontja: valaki más új kitűzése pontot tesz a kitűzés gombra (és az Android beszélgetésinfó-gombjára), amíg meg nem nyitod a kitűzött listát; felhasználónként a szerveren megjegyezve.
- A teljes profil-felugróban a közös szerverek mostantól a szerverikonjaikat is mutatják.
- Élő szinkron eszközök és felhasználók között oldalfrissítés nélkül (web, asztali gép, Android): a visszavont, elutasított vagy eltávolított barátkérések, egy másik eszközön történt elfogadás vagy blokkolás, és a saját beállításaid egy másik eszközön történt módosítása (téma, oldalsáv szélessége, szervermappák, értesítési szintek, privát üzenet kitűzések, becenevek/jegyzetek, könyvjelzők) most helyben frissülnek; egy másik eszközön végzett nyelvváltás „újratöltés az alkalmazáshoz" értesítést mutat. Csak az érintett részek rajzolódnak újra, így a görgetés, a piszkozatok és a megnyitott panelek megmaradnak. A blokkolás és feloldása láthatatlan marad a másik fél számára.
- „Többi eszközöm frissítése" gomb (Beállítások > Fiókom, Android Te fül) megkéri a többi bejelentkezett eszközödet, hogy olvassák újra a listáikat és beállításaikat; az eszközök egy perc után, az ablak előtérbe kerülésekor is csendben újraszinkronizálnak.
- A bio 200 karakterre korlátozva (volt 500; Androidon 190): élő számláló a Bio felirat mellett a profilszerkesztőkben (web, asztali gép, Android) és az admin Felhasználó szerkesztése párbeszédablakban; a meglévő hosszabb biók a szerver indulásakor egyszer megrövidülnek, és a szerver minden mentéskor vág.
- Olvasatlan szálak: pont a csatorna Szálak gombján, amíg egy szálban van olyan üzenet másoktól, amelyet nem olvastál el, és minden olvasatlan szálon a szálak listájában (web, asztali gép és Android); a szál megnyitása törli, és felhasználónként a szerveren megjegyzi. A szálak mostantól olvasási pozíciót is tartanak, így az éppen nézett szál soha nem világít.
- Profilkártya: a közös szerverek sora mostantól kis szerverikonokkal végződik (kezdőbetűk, ha a szervernek nincs ikonja, legfeljebb 8 plusz egy „+N" számláló); rámutatáskor megjelenik a szerver neve, kattintásra megnyílik a szerver.
- Asztali kliens tálca: olvasatlan elemeknél az egész tálcaikon halványodik (oda-vissza 350 ms) a normál szellem és egy teljes méretű, színes, a darabszámot mutató korong között (9+ kilenc felett), sötét körvonallal a kontraszt miatt; ha minden elolvasott, visszatér a normál ikonra. A `Client/` mappában lévő hordozható kliens ezzel újraépítve.
- Egy csatorna privátra állítása vagy a jogosultság-felülbírálásainak módosítása azonnal elrejti vagy megmutatja azt az érintett tagoknak; az egyéni emoji, matricák, kirúgások és tiltások ellenőrizve lettek, és már eddig is élőben frissültek.

#### Javítva (konzol QA-találatok 2026-11-01-ről)
- SSH-n a `ban`, `account disable`, `account delete` és a saját konzol-jogosultságod eltávolítása a saját fiókodra el van utasítva, és a helyi konzolon kívül senki sem távolíthatja el az utolsó engedélyezett, konzolhozzáféréssel rendelkező fiókot.
- Az SSH-n elutasított csak-helyi parancsok (`account roleperm`, `backup restore`, `ssh ...`) mostantól azt mondják: „csak a helyi szerverkonzolon érhető el"; az ismeretlen parancsok továbbra is „úgy értetted" tippet kapnak, soha rejtett parancsot.
- A konzolparancsok auditsorai (tiltások, tiltásfeloldások, IP-tiltások, közlemények, konfigurációváltozások, biztonsági mentések) warn szinten íródnak, így túlélik a `logging.level warn` beállítást; az írásvédett parancsokat nem auditálja, a `config set` a kulcsot és az értékeket naplózza, és csak a titkos kulcsokat maszkolja.
- Az SSH-kliensek, amelyek jelszót és keyboard-interactive módot is kínálnak, már nem számítják egy rossz jelszót kétszer a kizárás felé.
- Az `ipban` már nem tárolja a `--yes`-t indoklásként; a `backup delete` a kérdezés előtt ellenőrzi a nevet; a `q` megnyomása a `stats watch` és a `log tail` alatt már nem visszhangzik a promptra.
- Android (`/m/`): a csatorna olvasatlan jelzője és a Szerverek fül jelvénye mostantól élőben frissül.
- Az olvasatlan vonal és az „N új üzenet" szalag magától eltűnik, ha a teljes hátralék már a képernyőn van.

#### Módosítva
- A privát üzenetek mostantól törölhetők: a „Beszélgetés törlése" (web, asztali gép, Android) egy 1:1 beszélgetést töröl neked. A másik személy értesül, hogy a beszélgetés le lett zárva, és megkérdezi, törölje-e ő is (a Mégse csak olvasható archívumként megtartja az előzményeket; a kérdés sávként is újra megjelenik), és a lezárt beszélgetésbe küldés elutasításra kerül. Ha mindkét fél törölte, az előzmények törlődnek, így az újbóli üzenetküldés friss beszélgetést indít (ez lehet újra titkosítatlan). A „Beszélgetés bezárása" továbbra is csak elrejti.
- Láthatatlan mód: nincs gépelésjelző, az olvasási visszaigazolások („Látta") láthatatlanság alatt nem lépnek tovább és utána is rejtve maradnak, nem látszik egyéni állapot, nem lehet privát hívással csengetni, és nem lehet csatlakozni hang- vagy színpadcsatornához, sem privát hívásba (a láthatatlanra váltás elhagyja az aktuális hívást). Az üzenetek továbbra is normálisan megérkeznek. Az Admin panel továbbra is a valódi online állapotot mutatja.
- A felső sávban lévő globális értesítési harang és az Android Értesítések fül mostantól beérkezett üzenetek ikont használ, így már nem néz ki úgy, mint a csatornánkénti értesítési beállítások harangja.
- A MeshCrowd logóra kattintás a szerversáv tetején (web és asztali gép) a Barátok fület választja ki; az üres „nincs kiválasztott beszélgetés" oldal mindenhol megszűnt (induláskor és szerver vagy csoport elhagyása után is).
- A profilszerkesztések (név, avatar, avatarháttér, borító, kártya, állapot) mostantól élőben eljutnak a többi felhasználóhoz és a saját többi eszközödre; a már kirajzolt üzenetek újrarenderelés nélkül, helyben frissülnek, így a görgetési pozíció és a piszkozatok a helyükön maradnak. A privát üzenet partnerek is megkapják a profilfrissítéseket.

### 2026-11-01
#### Hozzáadva
- Admin konzol: szöveges felület a szerverablakban (bejelentkezés nélkül, helyi), és opcionálisan SSH-n (`ssh.enabled`, alapból localhost:2222, saját gazdakulcs, jelszó plusz TOTP, kizárás és sebességkorlátok). A `help` listázza a parancsokat.
- Konzolparancsok: `account` (list, info, create, passwd, delete, disable, enable, roles, grant, revoke), `ban`/`unban`/`kick`, `ipban`/`ipunban`, `config` (list, get, set, reset, path, ellenőrzéssel), `backup` (create, list, delete, verify, keep, auto, restore), `server stop|restart|cancel` visszaszámlálással, `status`, `list`, `stats` (és `stats watch`), `announce`, `log` (tail, show, level, files), `ssh status|kick`.
- **Konzol kezelése** oldaljogosultság (SSH-konzol hozzáférés; a Tulajdonosnak megvan, az Oldaladminisztrátornak önmagában nincs).
- Biztonsági mentések: zip archívumok a `data/backups/` mappában adatbázis-pillanatképpel, konfigurációval és kis médiával, manifest hash-ekkel, `backup.keep` megőrzéssel, napi ütemezéssel és visszaállítás előtti másolatokkal. A visszaállítás csak helyi, és újraindítja a szervert.
- Szintezett naplózás (`debug`/`info`/`warn`/`error`) a `data/logs/` mappába napi fájlokkal, méret szerinti rotációval és kor szerinti törléssel (`logging.level`, `logging.keepDays`, `logging.maxFileMb`); naplózott események: bejelentkezések, sikertelen bejelentkezések és 2FA-hibák IP-vel, regisztráció, jelszóváltoztatások, admin fiók- és rangműveletek, tiltások és automatikus tiltások, konzolparancsok, indítási szalagcím, föderációs munkafolyamat-hibák. A jelszavak, tokenek, kulcsok és üzenettartalom soha nem kerülnek naplózásra.
- Wiki és dokumentáció: konzol, SSH (PuTTY-lépések), biztonsági mentések és naplózás az Adminisztrációban (EN/HU), `ssh`, `backup` és `logging` kulcsok a Konfigurációban.

#### Módosítva
- A MANAGE_CONSOLE nélküli Oldaladminisztrátorok már nem szerkeszthetik, tilthatják le vagy állíthatják vissza a Tulajdonos rangú felhasználókat, és nem szerkeszthetik magát a Tulajdonos rangot (az Admin panel a 403-as üzenetet mutatja).
- Frissített telepítések: az egyszeri migráció mostantól az első fiók Tulajdonos rangját a létrehozás módja alapján találja meg, és minden oldaljogosultságot megad neki, a MANAGE_CONSOLE-t is (a régebbi Tulajdonos rangokból hiányoztak a későbbi jelzők). Az `account roleperm <rang> +console|-console` a szerverablakban minden más esetet megjavít.
- Az `account create`, `account passwd` és `config set <titkos kulcs>` után beírt beágyazott titkok már nem kerülnek a konzol parancselőzményébe.
- A `start-server.bat` szándékos leállítás (0-s kilépési kód) után bezárja az ablakot, hibáknál megtartja a szünetet.
- A `start-server.bat` és a `start-server.sh` felügyelő hurkot futtat, így a `server restart` visszahozza a szervert (42-es kilépési kód); az `npm start` ugyanezt teszi.
- A leállítás sorrendezett, komponensenkénti időkorlátokkal és őrkutyával; a visszaszámlálás alatti jelzések azonnal hatnak.
- A föderációs szívverés és a kimenő sor munkafolyamatának hibái a naplófájlokba kerülnek, nem csak a konzolra.

#### Ismert problémák
- Kézzel még nem ellenőrizve: nyilvános kulcsos bejelentkezés SSH-n, a helyi terminálkonzol és a `start-server.bat` újraindítási hurok Windowson (a felügyelői újraindítás SSH-n ellenőrizve lett). A TOTP SSH-n tesztekkel le van fedve.
- Nyitott döntés: az SSH-bejelentkezés a megerősített (osztott) bejelentkezésű fiókoknál a nyílt jelszót a titkosított SSH-csatornán belül küldi; a külön, csak konzolhoz használt jelszó az alternatíva.

### 2026-10-31
#### Build
- Android APK 3.14 (versionCode 17) elkészült (AndroidReleases/MeshCrowd-3.14.apk); a hordozható asztali kliens újraépítve az electron/ könyvtárból (csomagverzió 0.9.0, a szállított fájlok nem változtak).

#### Hozzáadva
- Az átlátszó részeket tartalmazó profilképek mögött már nem látszik az avatar háttérszíne (web, asztali gép és Android, mindenhol, ahol avatar megjelenik); a profilszerkesztőben az avatar melletti új „Avatar háttérszínének megjelenítése" jelölőnégyzet visszakapcsolja a színes kört (alapból ki, élő előnézet, szinkronizálva a többi felhasználóval); a feltöltött kép nélküli avatarok megtartják a színes kezdőbetűs kört.
- Közös táblarajz színpadcsatornákhoz és szerver hangcsatornákhoz (web, asztali gép és Android): panel tollal (fekete, fehér, piros, narancs, sárga, zöld, kék, lila), három vonalvastagsággal, radírral és mindent törlővel, egérrel, érintéssel vagy tollal rajzolható és bármilyen képernyőméretre skálázva. Színpad: a felszólalók (és a Csatornák kezelése jogosultsággal rendelkezők) rajzolnak, a közönség nézi, és a tábla alapból nyitva van; hangcsatorna: minden résztvevő rajzolhat, és a tábla magától megnyílik, ha valaki rajzol. A híváson belül mindenki élőben látja a vonásokat, a később csatlakozók megkapják az aktuális táblát, és a hívásvezérlők egyik gombja csak neked rejti el vagy mutatja. A mindent törlés a Csatornák kezelése jogosultsággal rendelkezőknek (és a színpad felszólalóinak) való. A vonások kis, szabályozott websocket kötegekben utaznak, amelyeket a szerver validál (paletta- és vastagság-fehérlista, koordináták 0..1, méret-, sebesség- és jogosultsági korlátok), és csak memóriában tart (legfeljebb 400 vonás), az utolsó résztvevő távozásakor eldobja. Új tiszta modulok: server/lib/whiteboard.js és web/js/whiteboardMath.mjs egységtesztekkel.
- Vágószerkesztő a profilképhez, a profil fejléchez és a profilháttérhez (web, asztali gép és az Android profilkép): egy kép kiválasztása vágóablakot nyit húzható kerettel, átméretező fogópontokkal, nagyítás-csúszkával, „Képarány megtartása" kapcsolóval (alapból be, megfelel az avatar körének, a 340x110-es fejlécnek és a kártya törzsének; kikapcsolva szabad vágás), nyílbillentyűs finomhangolással (a Shift+nyíl átméretez, az Enter alkalmaz, az Esc megszakít), és élő előnézettel arról, amit a kártya pontosan mutatni fog. A kivágott kép le van kicsinyítve (avatar 512 px, fejléc és kártya legfeljebb 680 px széles), megtartja a PNG átlátszóságát, és a szokásos végpontokon töltődik fel, így a szerver korlátai továbbra is érvényesek; GIF esetén van „Eredeti megtartása (animált)" gomb, mert a vágás ellapítja az animációt. Új, függőségmentes tiszta modul: web/js/cropMath.mjs egységtesztekkel; az automatikus fókuszvisszaadó segéd mostantól csak a legfelső párbeszédablakot veszi figyelembe, így nem veheti el a fókuszt a szerkesztőtől.
- Értesítés, ha valaki kitűz egy üzenetet: mindenki, aki látja (csatorna, szál vagy privát üzenet), a kitűzőt kivéve, megkapja a „<felhasználó> kitűzött egy üzenetet itt: #csatorna" értesítést a harangpanelben, az asztali tálca listájában, a rendszerértesítésekben és az Android háttérellenőrzésében; csak azok a tagok kapnak értesítést, akik az adott csatornából/privát üzenetből minden üzenetet megkapnak (a csak-említések és némított tagok, valamint a figyelmen kívül hagyott felhasználók kimaradnak). Kattintásra a kitűzött üzenethez ugrik. Az újrakitűzés vagy a kitűzés megszüntetése néma.
- Értesítés, ha egy üzenetből szál indul: annak az üzenetnek a szerzője (nem az indító, és nem akkor, ha a saját üzenetén indítasz szálat) megkapja a „<felhasználó> szálat indított az üzenetedhez" értesítést, linkkel, amely megnyitja a szálat, ugyanazon a harangon, tálcán, rendszeren és Android-kézbesítésen át; a némított csatornákat és a figyelmen kívül hagyott felhasználókat tiszteletben tartja.
- „Az új üzenetek vonalának mindig megjelenítése" beállítás (Beállítások > Megjelenés weben/asztali gépen/Androidon, plusz egy sor az Android Te fülön; felhasználónként tárolva a többi olvasatlan beállítással). Alapból ki: a piros vonal, az „N új üzenet óta" szalag és az ugrás gombja csak azokra az üzenetekre jelenik meg, amelyek akkor érkeztek, amikor az eszköznek nem volt kapcsolata. Bekapcsolva visszaáll a régi viselkedés (bármely olvasatlan üzenet).
- Fórumok: a bejegyzések mostantól szerkeszthetők (cím és nyitó üzenet, csak a szerző) és törölhetők (a szerző, az Üzenetek kezelése jogosultságúak, vagy az oldalszemélyzet a Bármely üzenet törlése jogosultsággal). Asztali/web: szerkesztés és törlés gombok a bejegyzés panelen és a bejegyzés fejlécében; Android/mobil: „..." menü a bejegyzés fejlécében. Az auditnapló rögzíti a törléseket; a többi néző élőben látja a változást.
- A szerversáv tetején lévő szellem logó (Kezdőlap) mostantól olvasatlan jelvényt és az olvasatlan privát üzenetekkel rendelkező beszélgetések számát mutatja, amely olvasáskor csökken (web és asztali gép; Androidon az Üzenetek fül már mutatja a számot).

- Matricák privát üzenetekben és csoportos csevegésekben (web, asztali gép és Android): a matricagomb mostantól minden szerkesztőben az emoji gomb mellett van, Androidon a szálakban és fórumbejegyzésekben is. Privát üzenetben mindazon szerverek matricáit használhatod, amelyeknek tagja vagy (a választó szerverenként csoportosítja őket); szerveroldalon ugyanez a szabály érvényes, így egy elhagyott szerver matricája el lesz utasítva. A végpontok közötti titkosított privát üzenetekben a matricahivatkozás a titkosított üzenetben utazik (a szerver soha nem látja, melyik matricát küldték, csak a szokásos képlekérés történik); a föderált privát üzenet a matricát képmellékletként kézbesíti. A matricák megjelennek az üzenetlistákban, a válaszidézetekben, továbbításokban, keresési eredményekben, kitűzésekben, könyvjelzőkben, privát üzenet előnézetekben („Matricát küldött"), az alkalmazáson belüli/asztali/rendszerértesítésekben és az Android háttérértesítéseiben. A matricás üzenet a szövegének szerkesztésekor is megtartja a matricát (a szöveg kiüríthető). Nem érhető el a föderált (távoli szerveres) csatornákon, amelyek nem tudják szállítani őket.

#### Javítva
- Asztali gép: az értesítések már nem maradnak a tálcán, miután elolvastad az üzeneteket. A tálca „Legutóbbi" listája és a csatornák/privát üzenetek/barátkérések rendszerfelugróit eltünteti, amint már nem olvasatlanok (az alkalmazásban vagy másik eszközön olvasva), amikor fókuszált ablakkal megnyitod, és az egész lista törlődik, amikor az ablak fókuszt kap és nincs olvasatlan; nem kell megnyitni a tálcamenüt a törléshez. Android: az alkalmazás megnyitása törli az üzenetértesítéseket az értesítési sávból.
- Asztali gép: az olvasatlan tálcaikon mostantól sokkal jobban látható, az ikon magasságának több mint felét kitöltő jelvénnyel (volt kb. harmad), nagyobb számjegyekkel és fehér körvonallal; a normál ikon változatlan.
- A `#csatorna` az üzenetekben mostantól a csatornára hivatkozik weben, asztali gépen és Androidon: a nevek kis- és nagybetű-függetlenül illeszkednek az adott szerveren látható csatornákhoz, az ékezetes vagy szóközös nevekkel együtt (korábban csak ASCII szavak), az ismeretlen nevek egyszerű szövegként maradnak, a linknek van rámutatási/képernyőolvasós felirata és billentyűzettel is használható, Androidon pedig a megérintése megnyitja a csatornát (a hang-, fórum- és jegyzetcsatornák a saját képernyőjüket nyitják).
- A privát üzenetek olvasatlan jelvénye már nem ragad be: egy privát üzenet másik eszközön való elolvasása itt is törli, a lezárt (rejtett) beszélgetés már nem tartja bekapcsolva a tálca/favicon/lap jelvényt, az újracsatlakozás frissíti az olvasási jelzőket, Androidon pedig a saját elküldött üzeneteid és egy törölt legújabb üzenet már nem hagyja olvasatlannak látszani a privát üzenetet.
- Az üzenetbeviteli mező mostantól megtartja a fókuszt küldés után (Enter vagy küldés gomb), emoji, matrica vagy reakció kiválasztása után, a választók bezárása után, a szerkesztés befejezése és a jegyzet mentése után, csatornákban, privát üzenetekben, szálakban, fórumbejegyzésekben és jegyzetekben weben, asztali gépen és Androidon. A fókuszt nem veszi el másik szövegmezőtől vagy nyitott párbeszédablaktól.
- Alkalmazásszinten: egy közös kezelő (web/js/autoRefocus.js, Androidon is) visszaadja a fókuszt abba a szövegmezőbe, amelybe írtál, az Enter vagy a mellette lévő küldés/mentés/közzététel jellegű gomb után, még akkor is, ha a képernyő újrarajzolta a mezőt (keresőmezők, gyorsválaszok, soron belüli átnevező/szerkesztő beviteli mezők, nyitva maradó űrlap-párbeszédablakok).
- A piros „új üzenetek" vonal és szalag már nem jelenik meg olyan üzenetekre, amelyek akkor érkeznek, amikor a csatornát, szálat vagy privát üzenetet éppen nézed (korábban akkor bukkant fel, ha az olvasási jelző régebbi volt az új üzenetnél).
- A piros vonal és a szalag mostantól eltűnik, amint az új üzenetek aljára görgetsz, weben, asztali gépen és Androidon, ahelyett hogy a távozásig megmaradna.
- Fórumok: egy bejegyzés válaszszáma mostantól mindenkinél élőben frissül, ha egy választ törölnek, és az újonnan létrehozott bejegyzés már nem mutat 2-es számot a többi nézőnek.
- A „<felhasználó> ír..." mostantól megjelenik a szálakban és fórumbejegyzésekben weben, asztali gépen és Androidon (a szerver korábban eldobta a szálak gépelési eseményeit, Android pedig sosem küldte őket).

#### Módosítva
- Az automatikus tiltás már nem aktiválódik néhány gyors oldalfrissítés után. Az árasztás elleni védelem mostantól csak a nem bejelentkezett látogatók dinamikus kéréseit számolja (a szkript-, stílus-, kép-, feltöltés-, vendor- és nyelvfájlok, a bejelentkezett felhasználók, a privát/loopback és engedélyezőlistás címek sosem számítanak), a szkennerszerű próbálkozásokat (/wp-login.php, /.env, *.php ...) külön számolja, és az automatikus tiltási idők rövidről indulnak, és ugyanazon cím minden korábbi automatikus tiltásával megduplázódnak 24 órán belül (felső korlát 7 nap). Alapértékek: árasztás 900 -> 1500 kérés 10 másodpercenként, első tiltás 15 -> 5 perc, sebességkorlát-megsértések 20 -> 50 5 percenként, sikertelen bejelentkezés miatti tiltás 60 -> 15 perc (továbbra is 30 sikertelen 10 percenként), új szkenner-korlát 10 5 percenként. A még a régi alapértéket tartalmazó beállítások követik az újakat; az egyéni értékek megmaradnak. A Biztonsági központ az új szkenner-korlátot mutatja.
- Zajszűrés: az RNNoise modul (~4,8 MB) mostantól az alkalmazás megnyitásakor előtöltődik (ha a beállítás be van kapcsolva) és a beállítás bekapcsolásakor, nem az első híváshoz csatlakozáskor.

### 2026-10-30
#### Javítva
- Android/mobil web: egy szerver csatornájának megnyitása az „utolsó csevegés" kezdőnézeten, mélylinken vagy meghíváson át mostantól a mögöttes fület a Szerverekre váltja, így a Vissza a szerver csatornalistájára visz, nem az Üzenetekhez.

#### Módosítva
- Profil-felugró: az Üzenet, Barát hozzáadása és (saját profilnál) a Profil szerkesztése a „..." menübe került; a műveletgombok megszűntek. A gyors üzenet beviteli mező megmarad, ha a felhasználó engedélyezi a privát üzeneteket. A menü a kártya mellett nyílik, nem fölötte, és a kártya alján már nincs szürke sáv. A mobil profillap ugyanezt a kezelést kapta: a műveletek „..." menübe kerültek, gyors üzenet beviteli mezővel, ha a privát üzenetek engedélyezettek. A saját lapodnak „..." menüje van a Profil szerkesztése ponttal (a Te fülön is megvan).

#### Hozzáadva
- „Jelentés" menüpont a felhasználókhoz a tagok listájának jobb gombos menüjében, a barátsorokban, a privát üzenet sorokban (asztali gép) és a mobil profillapon; korábban csak az üzenetmenükben és a profilkártya „..." menüjében volt.
- Regisztrációs mód a `data/config.json`-ban (`registrationMode`): `open` (alapértelmezett), `invite` (az új fiókokhoz érvényes szerver- vagy csatornameghívó link/kód kell) vagy `closed`. Az üres példány első fiókja mindig engedélyezett.
- Admin panel > Áttekintés: „Regisztráció" beállítás (oldaladminoknak), újraindítás nélkül azonnal érvénybe lép.
- Bejelentkező képernyő weben, Electronon és Androidon: meghívó mező meghívós módban (az `#invite=` linkekből előre kitöltve, beillesztett linkeket is elfogad), zárt módban értesítés a Regisztráció link helyett.
- Angol és magyar szövegek a fentiekhez.
- Az asztali/webes profilkártya mostantól Discord-stílusú felugró, amely a kattintott név/tag mellé van lehorgonyozva, nem középre helyezett modális ablak.
- A saját nevedre kattintva a saját kártyád nyílik meg „Profil szerkesztése" gombbal (megnyitja a fiókbeállításokat), ahelyett hogy egyből a beállításokba ugrana.
- Profilkártya: gyors üzenet beviteli mező (az Enter megnyitja a privát üzenetet és elküldi az üzenetet), csak akkor látszik, ha a felhasználónak lehet üzenni (barátok, vagy a privát üzenet-adatvédelmi és szerverenkénti beállításai engedik). A `GET /api/users/:id` mostantól `canMessage`-et ad vissza.

#### Javítva
- Csevegés: keskeny csevegőoszlopban az üzenet rámutatáskor megjelenő eszköztára eltakarta a szerző nevét, így a profil nem volt megnyitható; most ott a sor fölött jelenik meg.
- Android/mobil hívás csempék: az avatar túllógott az 80 px-es burkolón, így a beszédgyűrű fel-balra tolódott, és az avatar eltakarta az állapotpontot és a hangerősávot.

### 2026-10-29
#### Hozzáadva
- Csevegés: olvasatlan üzenetek sávja ugrással és olvasottnak jelöléssel, web és mobil (Android 3.13).

#### Javítva
- A perjeles parancsok felugrója a szavazási lehetőségek fölött jelenik meg.

### 2026-10-28
#### Hozzáadva
- Beállítható üzenethossz-korlát (`maxMessageChars`, alapértelmezett 15000); a korlátot meghaladó szöveget `.txt`/`.md` mellékletként ajánlja fel (legfeljebb 300 KB), web és mobil.
- A matrica-választók leírás szerint is keresnek, nem csak névre; az animált matricák csak rámutatáskor játszódnak le, az egyidejű animációk számának korlátjával.
- Üzenetlapozás korlátozott ablakkal és görgethető ugrónézetekkel, web és mobil.

#### Javítva
- A 4000 karakternél hosszabb üzenetek kétszeres elküldése; a korlát feletti küldések kliensoldalon blokkolva.
- Beragadt olvasatlan jelvény a legújabb üzenet törlése után; a saját üzenetek sosem számítanak olvasatlannak.
- A szerkesztő gombjai magas piszkozatnál a szöveg alá sorakoznak.
- Egyetlen emoji-választó gomb a rangszerkesztőben.
- Magyar megfogalmazások (üdvözlés és mások).
