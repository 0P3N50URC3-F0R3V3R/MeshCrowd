---
title: Szerverek, csatornák és szerepkörök
desc: Csatornatípusok, kategóriák, a jogosultsági rendszer, csatorna-felülbírálások, szerepkör-ikonok és privát Jegyzetek.
group: A MeshCrowd használata
order: 2
---

## Szerverek

A **szerver** egy közösség: tagok, csatornák, szerepkörök és beállítások. Az emberek meghívókóddal, valaki profilkártyájáról küldött közvetlen meghívóval vagy a nyilvános szerverek könyvtárából csatlakozhatnak. A szerver lehet **privát** (csak meghívóval) vagy **nyilvános** (a felfedezésben listázva, opcionálisan automatikus csatlakozással). Az automatikus csatlakozás minden újonnan regisztrált fiókot felvesz a szerverre, ezért csak a [megfelelő jogosultságú oldalszemélyzet](administration.html#automatikus-csatlakoz-s-szerverek) kapcsolhatja be.

A **Szerverbeállításokat** a csatornalista tetején lévő szervernévből nyithatod meg.

A szerver **ikonját** az **Áttekintés** oldalon állíthatod be. Az átlátszó részeket tartalmazó ikon általában színes alapon áll; az **Ikon háttérének megjelenítése** jelölőnégyzet kikapcsolásával csak az ikon látszik, és az alap színét is kiválaszthatod. Az ikon nélküli szerver mindig a monogramját mutatja az alapon, az általad választott színnel.

![Szerverbeállítások, Áttekintés](../assets/img/settings-overview.jpg)

### Meghívólinkek

Minden meghívókód linkként is működik: `https://a-te-szervered:8443/i/<kód>`. Ez egy kis oldalt nyit meg a szerver nevével és ikonjával (nyilvános szervernél a tagok számával is), egy **Csatlakozás böngészőben** és egy **Megnyitás az alkalmazásban** gombbal, valamint a szerver tulajdonosa által megadott letöltési linkekkel. Az oldal megnyitása nem használ el meghívót, a csatlakozás pedig mindig megerősítést kér.

- A **Link másolása** a meghívóablakban a **Másolás** mellett, a **Szerverbeállítások, Meghívók** alatt pedig minden meghívónál és az egyedi linknél megtalálható.
- A **Csatlakozás böngészőben** előbb bejelentkeztet vagy regisztráltat, majd megkérdezi: „Csatlakozol ehhez a szerverhez?".
- A **Megnyitás az alkalmazásban** egy `mcr://a-te-szervered:8443/<kód>` címet használ. A Windowsos asztali alkalmazás és az Android-alkalmazás megnyitja, másik szerverre váltás előtt rákérdez, csatlakozás előtt pedig újra. Lásd: [Asztali alkalmazás](clients.html#asztali-alkalmaz-s-windows) és [Android-alkalmazás](android.html).
- A régi mód is működik: illeszd be a kódot a **Szerver hozzáadása, Csatlakozás meghívóval** ablakba. A csatornameghívók és a föderált szerverek `kód@domain` meghívói is működnek linkként.

## Csatornatípusok

| Típus | Mi ez |
|---|---|
| Nyilvános szöveges | Aki láthatja a szervert, olvashat és írhat |
| Privát szöveges | Csak azoknak a tagoknak látható, akiket egy szerepkör vagy felülbírálás beenged |
| Közlemény | Olvasható csatorna, amelybe csak a kezelők írhatnak |
| Csak olvasható | Mint a közlemény, szabályoknak és információknak |
| Hang | Hangszoba kamerával és képernyőmegosztással |
| Színpad | Előadókra és hallgatóságra osztott hangszoba |
| Fórum | Szálas bejegyzésekből álló csatorna |
Csatornát a **Csatornák** melletti **+** gombbal hozhatsz létre, és **kategóriákba** rendezheted húzással. A csatornának lehet ikonja, témája és **lassított módja**. A szöveges csatorna **korhatárosnak** is megjelölhető; lásd: [Moderáció és biztonság](moderation.html).

A szöveges csatornáknak **Mutassa, ki látta az üzeneteket** beállítása is van, alapból kikapcsolva; lásd: [Ki látta](messaging.html#ki-l-tta).

## Csatornavédelem

A **szerver tulajdonosa** védetté teheti az érzékeny adatokat tartalmazó csatornákat: szerkeszd a csatornát, és használd a **Védelem** részt. Ezeket a kapcsolókat semmilyen szerepkör nem módosíthatja, még az Adminisztrátor sem, és a példány adminisztrátora sem, hacsak nem ő a szerver tulajdonosa. Minden tagra vonatkoznak, a tulajdonosra is. Szöveges, bejelentés, csak olvasható, fórumcsatornákon érhetők el, hang- és színpadcsatornákon és privát üzenetekben nem. A védett csatornákat pajzs jelöli a csatornalistában.

![A csatornabeállítások Védelem része](../../assets/img/channel-protection.png)

| Kapcsoló | Mit csinál |
|---|---|
| Képernyőkép és képernyőfelvétel tiltása | Android és PC alkalmazások. Androidon a legutóbbi alkalmazások előnézete is üres. A saját képernyőmegosztásodban sem látszik a csatorna. Régebbi alkalmazásverziók nem tudják megnyitni |
| Értesítés szövegének elrejtése | Az értesítés és az emlékeztető a feladót és a csatornát mutatja, a szöveget és a csatolmányt nem |
| Másolás és továbbítás tiltása | Nincs szövegkijelölés, másolás, továbbítás és mentés a jegyzetekbe |
| Csatolmányok letöltésének tiltása | A képek, videók és hangfájlok nem tölthetők le és nem menthetők. Megtekinteni lehet őket |
| Az előnézet nélküli fájlok tiltása is | A fenti kapcsoló kell hozzá. A dokumentumok, tömörített és egyéb fájlok így egyáltalán nem nyithatók meg |
| Tartalom elrejtése a csatornán kívül | Kimarad a szerverszintű keresésből, a könyvjelzőkből és a tevékenységlistából. A csatornán belüli keresés működik |
| Felhasználónév vízjel | A néző felhasználóneve, a dátum és az idő jelenik meg a csatorna fölött |
| Böngészős hozzáférés tiltása | A csatorna csak az Android és PC alkalmazásokban nyílik meg |

::: note Elrettentés, nem garancia
Egy második kamera, egy módosított vagy rootolt alkalmazás, illetve a szerver üzemeltetője megkerüli ezeket a kapcsolókat, a böngészős korlátozások pedig kijátszhatók. A képernyőkép tiltása önmagában a böngészőt nem állítja meg: kapcsold be a böngészős hozzáférés tiltását is. Linuxon nincs képernyőkép-tiltás, macOS-en pedig nem minden rögzítő eszközt állít meg. A csatornában lévő botok, webhookok és MI-integrációk továbbra is olvashatják, és egy MI-bot külső szolgáltatónak is elküldheti, amit olvas.
:::

::: note A hangminőség a létrehozáskor rögzül
A hang- és színpadcsatornák létrehozáskor kapnak minőség-előbeállítást (Mobil, Alacsony, Közepes, Magas vagy HD Zene). Módosításához töröld a csatornát és hozz létre egy újat.
:::

## Szerepkörök és jogosultságok

A szerepkörök jogosultsági jelzők halmazai. Mindenki megkapja a beépített **@everyone** szerepkört, és tetszőleges számú továbbit hozhatsz létre. A tag jogosultságai a szerepköreinek egyesítései.

![A Szerepkörök fül](../assets/img/settings-roles.jpg)

| Jogosultság | Mit enged |
|---|---|
| Csatorna megtekintése, Üzenetküldés, Fájlcsatolás | Alapvető olvasás, írás és feltöltés |
| Üzenetek kezelése | Más üzeneteinek törlése és kitűzése |
| Üzenetek szerkesztése | Más üzeneteinek szerkesztése; az üzenet ezután "(szerkesztette: Név)" jelzést kap. Nem része az Üzenetek kezelése jognak, külön kell adni. A szerver adminisztrátorai és a tulajdonos mindig megkapják |
| Csatornák kezelése | Csatornák, kategóriák és csatornawebhookok létrehozása, szerkesztése és törlése |
| Szerepkörök kezelése | Szerepkörök létrehozása és kiosztása |
| Szerver kezelése | A szerver átnevezése, meghívók, fogadás, AutoMod, sablonok, statisztika |
| Tagok kirúgása, Tagok tiltása | Emberek eltávolítása |
| Tagok moderálása | Időkizárás, lassított mód, némítás hangban |
| Meghívó létrehozása, Becenév módosítása, Becenevek kezelése | Meghívók és megjelenített nevek |
| Napló megtekintése | A moderátori műveletek naplójának olvasása |
| Tartalom ritkítása | Régi előzmények törlése ezen a szerveren |
| Botok kezelése | A szerver botjainak létrehozása és szerkesztése |
| Ellenőrzőlisták létrehozása | [Ellenőrzőlisták](messaging.html) küldése nyilvános csatornákban |
| Saját névstílus | A saját névszín és effekt látszik ezen a szerveren, a szerepkörszínek helyett. Alapból ki van kapcsolva, és az Adminisztrátor jog nem tartalmazza |
| Adminisztrátor | Minden |

**Senki nem adhat olyan jogosultságot, amellyel ő maga nem rendelkezik.** A tulajdonos mindig minden jogosultsággal rendelkezik, és ezt a szabályt a szerver érvényesíti, nem a felület.

### Szerepkörszínek és ikonok

Minden szerepkörnek van színe, opcionális animált **néveffektje** (ugyanazok az effektek és színek, mint a személyes néveffekteknél: akiknek ez a legmagasabb színes szerepkörük, azok kapják ezen a szerveren a nevükön) és **szerepkör-ikonja**: emoji vagy feltöltött kép. A tag legmagasabb, ikonnal rendelkező szerepkörének ikonja jelenik meg a neve mellett a csevegésben és a taglistában. A tagonkénti **névszín** felülbírálása erősebb a szerepkörszínnél.

A tagok saját névszíne és effektje rejtve marad, amíg be nem kapcsolod a **Saját névstílus** jogot az @everyone-nak vagy egy szerepkörnek. A szerver tulajdonosáé mindig látszik.

### Csatorna-felülbírálások

Nyisd meg a csatorna beállításait, és engedélyezz vagy tiltsz jogosultságokat egy szerepkörnek vagy egyetlen tagnak, csak ebben a csatornában. A csatornán megadott tiltás erősebb a szerepkörből kapott engedélynél.

## Jegyzetek

Minden felhasználónak egy privát **Jegyzetek** területe van, minden szerver csatornalistájának és a privát üzenetek oszlopának tetejére rögzítve (asztali, böngésző és telefon). Szöveg és jegyzetenként legfeljebb öt melléklet fér bele, és bárhonnan nyitod meg, ugyanaz a füzet. Minden a böngészőben, az Útleveledből származtatott kulccsal titkosított, így az adatbázis és az adminok nem tudják elolvasni. A jegyzetek nem kereshetők és nem továbbíthatók, az Útlevél elvesztése pedig a jegyzetek elvesztését jelenti. A jegyzet [ellenőrzőlistát](messaging.html) is tartalmazhat, amely a titkosított jegyzeten belül tárolódik. A jegyzetek szövege kijelölhető és másolható, és bármely üzenetre jobb kattintva a **Mentés a Jegyzetekbe** is elérhető (asztali gépen). Nagy fájl csatolásakor titkosítási lépés, majd feltöltési folyamatjelző látszik a piszkozatban; a Mentés megvárja a feltöltés végét.

Az oldal adminisztrátorai az egész példányon kikapcsolhatják a Jegyzeteket (**Admin, Áttekintés**); a tárolt jegyzetek megmaradnak. Egy felhasználó összes jegyzetét törölhetik is (**Admin, Felhasználók, Felhasználó szerkesztése**), elolvasni viszont nem tudják. A régebbi szervereken Jegyzet csatornák voltak: a tartalmuk az új verzió első indításakor a Jegyzeteidbe kerül, a csatornák pedig megszűnnek.

A jegyzetek a szerver címéhez is kötődnek. Mielőtt a szervert másik domainre vagy portra költözteted, olvasd el: [A szerver címének megváltoztatása](configuration.html#a-szerver-c-m-nek-megv-ltoztat-sa).

![Kattints jobb gombbal egy üzenetre, és válaszd a Mentés a jegyzetekbe parancsot](../assets/img/msg-menu-notes.jpg)

### A jegyzetek tárhelykorlátja

Mindenkinek **egyetlen tárhelykorlátja** van a Jegyzeteire, alapból 2 GB. A jegyzetek szövege és a csatolt fájlok is beleszámítanak.

A Jegyzetek tetején egy sáv mutatja, mennyit használsz. 90%-tól narancssárga, megtelt tárhelynél piros. A be nem férő fájlt még a feltöltés előtt elutasítja. A korlát elérésekor nem adhatsz hozzá új jegyzetet vagy fájlt, és nem növelhetsz meg jegyzetet, de olvasni, rövidíteni és törölni továbbra is tudsz.

A sávra kattintva megnyílik a **Jegyzettárhely**: mutatja a foglalt helyet, és van rajta **Összes törlése** gomb.

Az adminisztrátorok egy-egy embernek módosíthatják a korlátot, lásd: [Adminisztráció](administration.html#a-jegyzetek-t-rhelye).

## Szerversáv és mappák

A szerversávod személyes: húzd a szervereket **mappákba**, saját ikonnal és színnel. Egy szervert vagy csatornát elnémíthatsz, vagy az értesítéseket csak a megemlítésekre korlátozhatod a jobb gombos menüből. Telefonon ugyanezek a menük **hosszú nyomásra** nyílnak meg szerveren, mappán, csatornán vagy kategórián, a jogosultsággal rendelkezőknek a csatorna beállításaival és ikonjával, jogosultságaival, sorrendjével és törlésével együtt.

## Üdvözlőképernyő és események

Az üdvözlőképernyő kiemelt csatornákat listáz az új tagoknak. Az **időzített események** neve, leírása, helye, kezdete és vége van, és jelentkezési (érdekel) követés.

## Tovább

- Tedd a szabályokat az újonnan érkezők elé a [Közösségi eszközökkel](community-tools.html).
- Tarts rendet a [Moderáció és biztonság](moderation.html) segítségével.

## Emoji, matricák és hangok

A **Szerverbeállításokban** az Emoji, Matricák és Hangtár oldalon egyenként vagy **Tömeges feltöltéssel** egyszerre többet is feltölthetsz: minden fájlból a fájl nevéről elnevezett elem lesz (betűkre, számokra és aláhúzásra tisztítva, egyedivé téve). A névre kattintva helyben átnevezheted. Az üzenetmező **hangjegy** gombja minden szerveres csatornában listázza a szerver hangjait: egy kattintás lejátssza neked, vagy az egész szobának, ha a szerveren hanghívásban vagy. Hívás nélkül, szerveres csatornában vagy szálban a kattintás **hangüzenetként** elküldi a hangot, lejátszás gombbal, amelyet bárki megnyomhat.

Ezeken felül minden szerveren és privát üzenetben elérhetők a példány [közös elemei](administration.html), a választókban **Közös** néven. A privát üzenetekben is van matrica és hangjegy gomb.
