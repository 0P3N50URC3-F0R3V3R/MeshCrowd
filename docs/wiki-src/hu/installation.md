---
title: Telepítés és frissítés
desc: Követelmények, a hordozható csomag, futtatás forrásból, portok, mentések és a frissítés menete.
group: Kezdd itt
order: 2
---

## Rendszerkövetelmények {#sizing}

### Minimum

| Rész | Szükséges |
|---|---|
| Operációs rendszer | 64 bites Windows (hordozható csomag), vagy Linux vagy macOS (forrásból). |
| Processzor | Egy 64 bites mag. Videokártya nem kell. |
| Memória | Linuxon az egész gépben 1 GB, Windowson 2 GB. Maga a MeshCrowd szerver kb. 70 MB-tal indul. |
| Programfájlok | A kicsomagolt windowsos csomag kb. 1 GB (a letöltés kb. 430 MB). Forrásból kb. 500 MB-tal számolj a Node.js-re és a telepített csomagokra, plusz a PHP-ra és az ffmpegre, ha hozzáadod őket. |

### Méretezés a processzormagok szerint

Maga a csevegés egy magot használ. Az online létszám mégis a gép méretével nő, mert kis gépen ezen a magon az operációs rendszer, a hívások és az oldalak is osztoznak, és a kis gépek magjai többnyire lassabbak. A számok szándékosan óvatosak.

| Gép | Memória (Linux / Windows) | Szabad lemezhely kezdéshez | Egyszerre online | Hang és videó |
|---|---|---|---|---|
| 1 mag (régi PC, 1 vCPU-s VPS, kis alaplap) | 1 GB / 2 GB | 5 GB | kb. 100 főig | Mesh mód (alapértelmezett). SFU csak egy kis hangszobához. |
| 2 mag | 2 GB / 4 GB | 10 GB | kb. 100-250 | Mesh, vagy SFU néhány kis szobával. |
| 4 mag | 4 GB / 8 GB | 50 GB | kb. 250-500 | SFU több egyidejű szobával, némelyik videóval. |
| 6-8 mag | 8 GB / 16 GB | 100 GB vagy több | kb. 500-1000 | Több egyidejű szobához állítsd a `voice.sfu.workers` értékét 6-8-ra. |
| 12 vagy több mag | 16 GB vagy több | 250 GB vagy több | kb. 1000 | Legfeljebb 16 SFU worker. A további magok a hang, a videó és az oldalak kapacitását növelik, a csevegését nem. |

::: note Hogyan értsd ezeket a számokat
A csevegés adatai egy terheléspróbából származnak, amelyben a szerverfolyamat egy Ryzen 5 PRO 4650G egyetlen magjára volt korlátozva, és mindenki ugyanazon a szerveren és csatornán volt, ami a legrosszabb eset. A hang, a videó, a lemez és a teljes gép memóriájának értékei tervezési becslések. Régebbi processzorok, kis alaplapok és megosztott VPS-magok feleolyan gyorsak vagy lassabbak is lehetnek. Egy példányon 1000-nél több online felhasználót nem teszteltünk.
:::

### Csevegés: amin a több mag nem változtat

A csevegés, az API és az adatbázis egyetlen folyamatban, **egyetlen magon** fut. A gyorsabb mag segít, a több mag nem. A költség azzal nő, ahány embernek meg kell kapnia egy üzenetet:

| Online egy csatornában | Idő, míg mindenki megkapja az üzenetet | Egy mag legfeljebb ennyi üzenetet bír másodpercenként | A szerver memóriája |
|---|---|---|---|
| 50 | kb. 20 ms | kb. 55 | kb. 75 MB |
| 250 | kb. 70 ms | kb. 14 | kb. 90 MB |
| 1000 | kb. 250 ms | kb. 4 | kb. 190 MB |

A sok szerver és csatorna között elosztott emberek ennél jóval kevesebbe kerülnek. Nagyobb közösséghez futtass több példányt, és kösd össze őket [föderációval](federation.html).

A bejelentkezés szándékosan lassú munka a processzornak (jelszó-hashelés, a tesztgépen kb. negyed másodperc darabonként), ezért ha egy lassú gépen sokan egyszerre lépnek be, sorban kell várniuk.

### Mire használja a többi magot

| Feladat | Hogyan terheli a gépet |
|---|---|
| SFU hangmotor (opcionális) | Magonként egy worker folyamat. Alapból annyi, ahány mag van, legfeljebb 4. A `voice.sfu.workers` legfeljebb 16 lehet. Minden workernek saját UDP és TCP port kell, 40000-től felfelé. Egy szoba egy workeren marad, ezért a több mag több szobát jelent, nem nagyobbat. |
| Oldalak (PHP) | Forgalmas oldalanként legfeljebb 4 PHP folyamat (`sites.maxWorkers`, 1-16). Egy tétlen PHP folyamat kb. 12 MB, a dolgozó a kódodtól függően több. |
| Videó-előnézet | Az ffmpeg rövid ideig fut, amikor videót küldenek. |
| Beépített STUN/TURN | Főleg hálózatot fogyaszt, és csak azoknál, akik nem tudnak közvetlenül csatlakozni. |

Az SFU mögötti motor, a mediasoup tervezési irányszáma szerint egy mag kb. 500 továbbított adatfolyamot bír. Ha egy szobában mindenki küld hangot, mindenki mindenkit fogad, így kb. 20 fő tölt meg egy magot. Bekapcsolt kamerákkal kb. 15.

### Lemezhely

| Mi | Méret |
|---|---|
| Üzenetek a keresési indexszel | 100 000 rövid szöveges üzenetenként kb. 22 MB |
| Feltöltések | Általában messze a legnagyobb rész. Egy fájl alapból legfeljebb 25 MB (`maxUploadMb`). Például ha 100 ember hetente fejenként 10 MB-ot tölt fel, az évente kb. 50 GB. A Jegyzetcsatornákat ezen felül személyenként 2 GB-os korlát is védi (`notesQuotaMb`). |
| Oldalak | Oldalanként legfeljebb 50 MB fájl, plusz amit a látogatók tárolnak benne |
| Naplók | Forgatva, alapból 30 nap után törölve (`logging.keepDays`) |
| Mentések | Hagyj helyet a `data/` mappa legalább még egy másolatának, másik lemezen |

Erősen ajánlott az SSD: az adatbázis minden üzenetnél ír.

### Hálózat

A szöveges csevegés nagyon keveset igényel. A fájlátvitel és a hívások döntik el, milyen kapcsolat kell, és általában a szerver **feltöltési** sebessége fogy el először.

| Helyzet | A szerver szükséges feltöltése |
|---|---|
| Mesh hívás (alapértelmezett), közvetlen kapcsolatokkal | semmi, a hang és a kép nem megy át a szerveren |
| SFU, 10 ember, mind beszél 48 kbit/s-on | kb. 5 Mbit/s |
| SFU, egy képernyőmegosztás a 3,5 Mbit/s-os korláton, 9 néző | kb. 32 Mbit/s |
| SFU, 10 kamera az 1,5 Mbit/s-os korláton, mindenki lát mindenkit | kb. 135 Mbit/s |
| TURN átjátszás | minden átjátszott adatfolyam bejön, majd újra kimegy |

A `voice.sfu.maxKbpsPerUser` korlátozza, mennyit küldhet egy ember. Mesh módban minden résztvevő külön másolatot tölt fel minden másik résztvevőnek, ezért tíz videózó ember a hívás résztvevőinek nehéz, még ha a szerver nem is csinál semmit.

### A felhasználók eszközei

| Eszköz | Szükséges |
|---|---|
| Böngésző | Aktuális Chromium-, Firefox- vagy Safari-alapú böngésző. |
| Asztali alkalmazás | 64 bites Windows. A normál kliens kicsomagolva kb. 340 MB, a .NET (WebView2) kliens kb. 250 MB. |
| Android alkalmazás | Android 8.0 vagy újabb. |

## Szoftverkövetelmények {#requirements}

| Rész | Szükséges |
|---|---|
| Szerver | **Node.js 22.5 vagy újabb** (a beépített `node:sqlite` modult használja). Windowson megfelelő `node.exe` mellékelve van. |
| Böngésző | Aktuális Chromium-, Firefox- vagy Safari-alapú böngésző. |
| Hang és videó | HTTPS (vagy `localhost`), plusz a beépített STUN/TURN szerver (vagy egy külső) a különböző hálózaton lévőknek. Lásd: [STUN és TURN](configuration.html#stun-s-turn). Az opcionális SFU hangmotorral helyette a 40000-40003 UDP és TCP port kell, lásd: [SFU hangmotor](configuration.html#sfu-hangmotor). |

## Windows: a hordozható csomag

A csomag tartalmazza a szervert, a webes klienst, egy Node.js futtatókörnyezetet és egy üres `data/` vázat. Másold át bármely, azonos operációs rendszerű gépre, még internet nélkülire is.

1. Csomagold ki bárhová.
2. Futtasd a `start-server.bat` fájlt.
3. Szükség esetén szerkeszd a `data/config.json` fájlt (ha a hosztot vagy a portokat módosítani kell), majd indítsd újra.

## Linux és macOS: forrásból

```
node --version     # 22.5 vagy újabb kell
npm install
npm start
```

A `./start-server.sh` ugyanezt teszi, és ha van mellékelt futtatókörnyezet, azt részesíti előnyben. Fejlesztéskor használd az `npm run dev` parancsot; az újraindítja a szervert, ha a fájlok változnak.

## Mit hoz létre az első indítás

| Elérési út | Mi ez |
|---|---|
| `data/dismesh.db` | Az SQLite adatbázis: felhasználók, szerverek, üzenetek |
| `data/config.json` | A konfiguráció, minden indításkor az alapértékekkel kiegészítve |
| `data/certs/` | A generált önaláírt tanúsítvány (hacsak nem állítasz be sajátot) |
| `data/attachments/`, `data/avatars/` és hasonlók | Feltöltött fájlok |

## Portok

Alapból a HTTPS a `8443`-on figyel. A sima `8080` port csak HTTPS-re irányít át. Módosításukhoz használd a `data/config.json` fájl `httpsPort` és `port` kulcsait. Lásd: [Konfiguráció](configuration.html).

A bekapcsolt SFU hangmotornak a `voice.sfu.port` – `port + workers - 1` portokra (alapból `40000`-`40003`) is szüksége van nyitva UDP-n és TCP-n, lásd: [SFU hangmotor](configuration.html#sfu-hangmotor).

## Futtatás szolgáltatásként

Futtasd az indítószkriptet a kedvenc szolgáltatáskezelőd alatt (systemd, Windows-szolgáltatás burkoló, ütemezett feladat). A folyamat a naplóját a szabványos kimenetre írja. Normál leállító jellel állítsd le; az adatbázis tisztán bezárul.

## Mentések

::: note A mentés egy mappa
Állítsd le a szervert és másold le az egész `data/` mappát. Tartalmazza az adatbázist, a konfigurációt, a tanúsítványt és minden feltöltött fájlt. Visszaállításkor tedd vissza a mappát.
:::

Ne másold egyedül a `data/dismesh.db` fájlt, miközben a szerver fut, mert a feltöltéseknek és az adatbázisnak egyeznie kell.

## Frissítés

1. Készíts mentést.
2. Állítsd le a szervert.
3. Cseréld le a programfájlokat az újra, a `data/` mappádat megtartva.
4. Indítsd el a szervert. Az adatbázis-módosítások indításkor automatikusan lefutnak.

**Frissítés SFU hangmotoros verzióra.** A szokásos programfájlokon (`server/`, `web/`, `lang/`, `scripts/`, `package.json`, `package-lock.json`) túl másold át a **teljes `node_modules/` mappát** is: már tartalmazza a `mediasoup`-ot (a natív workerével) és a függőségeit, amelyekre a szervernek indításkor szüksége van. A `runtime/` (PHP, ffmpeg) ebben a kiadásban nem változik. A szerver a korábbiak szerint indul, a `voice.mode` értéke `mesh`; az SFU használatához kövesd az [SFU hangmotor](configuration.html#sfu-hangmotor) leírását: nyisd meg a médiaportokat, add meg a nyilvános címet, és válts módot az Adminpanel, Hívások alatt. `node_modules/` másolása helyett csak akkor futtass `npm install`-t, ha a szerver más operációs rendszeren fut, mint amelyen a mappa készült (ilyenkor Linuxon vagy macOS-en az `npm run fetch:mediasoup` is kell).

**Frissítés a Launcherből.** A `Launcher.exe` el tudja végezni helyetted az 1-4. lépést: lásd [A Launcher](administration.html#a-launcher). Mellette kell lennie az `update-server.exe`-nek, amit a hordozható szervercsomag tartalmaz.

A webes klienst és a telefonos felületet a szerver szolgálja ki, így a szerver frissítése mindenhol frissíti őket. Az asztali és az Android-alkalmazásnak csak akkor kell új kiadás, ha a saját natív kódjuk változik.

## A hordozható csomag saját építése

```
npm run build:portable
```

Ez a `dist/dismesh-portable/` mappát hozza létre. Az Oldalakhoz (Sites) futtasd egyszer az `npm run fetch:php` parancsot az építő gépen, hogy Windowsra PHP futtatókörnyezet kerüljön a csomagba. Lásd: [Oldalak](sites.html). Futtasd egyszer az `npm run fetch:ffmpeg` parancsot is, hogy az ffmpeg is a csomagba kerüljön: ez adja a közzétett videók első képkockás előnézetét (nélküle telepítsd az ffmpeg-et a szerverre, különben a videó lejátszásig üres lejátszót mutat).
