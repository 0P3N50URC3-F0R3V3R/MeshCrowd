---
title: Saját Google push build
desc: Építsd meg az Android alkalmazást Google push-sal a saját Firebase-projekteden, és add meg a szerverednek a kulcsot.
group: A MeshCrowd használata
order: 8
---

A közzétett APK semmilyen Google-szolgáltatást nem használ. Ha olyan értesítéseket szeretnél, amelyek külön alkalmazás telepítése és beállítás nélkül működnek, az agresszív akkumulátorkímélővel rendelkező telefonokon is, építhetsz saját változatot, amelyet a Google push ébreszt. Ehhez a **saját** Firebase-projektedet és kulcsaidat használod, a telefonjaidnak más nem tud küldeni.

A Google-on csak egy rögzített ébresztés megy át. Az értesítést ezután az alkalmazás maga kéri le a szerveredről, így üzenetszöveg nem halad át a Google-on. A Google látja viszont az egyes telefonok push tokenjét, minden ébresztés idejét és a szervered IP-címét.

## Mire van szükség

- Google-fiók (a Firebase Cloud Messaging ingyenes).
- JDK 17 és az Android SDK (35-ös platform és 35-ös build-tools).
- A forráskód a [GitHubról](https://github.com/0P3N50URC3-F0R3V3R/MeshCrowd).
- Google Play Szolgáltatásokkal rendelkező telefonok.
- Olyan szerver, amely HTTPS-en eléri az `oauth2.googleapis.com` és az `fcm.googleapis.com` címet.

::: warn Két fájl, amelyet tarts meg magadnak
A `google-services.json` a te buildedhez tartozik, az `fcm-service-account.json` pedig **titkos kulcs**. Soha ne commitold, ne tedd közzé, és ne küldd el csevegésben.
:::

## 1. Firebase-projekt létrehozása

1. Nyisd meg a [console.firebase.google.com](https://console.firebase.google.com) oldalt, és válaszd a **Create a project** lehetőséget. Google Analytics nem kell.
2. A projekt áttekintő oldalán válaszd az **Add app**, majd az **Android** lehetőséget.
3. Adj meg saját csomagnevet, például `com.cegneved.meshcrowd`. Ne használd a `com.meshcrowd.app` nevet, az a közzétett alkalmazásé. A becenév tetszőleges, az SHA-1 maradjon üres.
4. **Register app**, töltsd le a `google-services.json` fájlt, és mentsd `android/team/google-services.json` néven. A varázsló többi lépését hagyd ki.
5. A **Project settings, Cloud Messaging** alatt ellenőrizd, hogy a **Firebase Cloud Messaging API (V1)** engedélyezve van.

## 2. Szerverkulcs létrehozása

1. Nyisd meg a **Project settings, Service accounts** részt.
2. A **Firebase Admin SDK** kiválasztása mellett válaszd a **Generate new private key** lehetőséget.
3. Nevezd át a letöltött fájlt `fcm-service-account.json` névre, és tedd a szerver `data` mappájába.
4. Töröld a Letöltések mappában maradt példányt.

Ha a kulcs valaha kiszivárog, töröld a Google Cloud Console-ban az **IAM & Admin, Service Accounts, Keys** alatt, és hozz létre újat.

## 3. Aláírókulcs létrehozása

Az Android csak aláírt alkalmazást telepít. Az `android` mappában futtasd:

```
keytool -genkeypair -v -keystore meshcrowd.jks -alias meshcrowd -keyalg RSA -keysize 2048 -validity 10000
```

Ezután hozd létre az `android/keystore.properties` fájlt a saját értékeiddel:

```
storeFile=meshcrowd.jks
storePassword=a-jelszavad
keyAlias=meshcrowd
keyPassword=a-jelszavad
```

**Mindkét fájlról készíts biztonsági mentést.** A frissítést ugyanazzal a kulccsal kell aláírni.

## 4. Az APK megépítése

Add meg az SDK útvonalát az `android/local.properties` fájlban (`sdk.dir=C:/utvonal/android-sdk`), majd:

```
cd android
./gradlew collectApk -Pteam
```

Windowson a `gradlew.bat` fájlt használd. Az eredmény: `AndroidReleases/MeshCrowd-<verzió>-private.apk`. `-Pteam` nélkül a szokásos build készül, Google-könyvtárak nélkül.

A csomagnevet a build a `google-services.json` fájlodból olvassa ki. Ha a fájlban több alkalmazás szerepel, válassz a `-PteamPackage=a.te.csomagneved` kapcsolóval. Az alkalmazás neve **MeshCrowd Team**; ha szeretnéd, írd át az `app_name` értéket az `android/team/res/values/strings.xml` és a `values-hu/strings.xml` fájlban.

## 5. A szerver előkészítése

A szervernek szüksége van a `server/lib/team/fcm.js` fájlra (a forráskód része) és a 2. lépésben kapott kulcsra a `data` mappában. Ha a te szerverpéldányodban nincs meg ez a fájl, frissítsd a szervert a repóból, majd indítsd újra. Egy szerver egyszerre kiszolgálhatja a közzétett alkalmazást és a saját buildedet.

## 6. Telepítés és ellenőrzés

1. Telepítsd az APK-t, csatlakozz a szerveredhez, és jelentkezz be. A Google push magától regisztrál.
2. Nyisd meg a **Te, Android-alkalmazás** részt. A **Push értesítések** alatt a **Google** legyen kiválasztva, és ezt kell látnod: *Bekapcsolva. A telefonod regisztrálva van a szerveren.*
3. Zárd be az alkalmazást, és küldj magadnak üzenetet egy másik fiókból.

Ha a közzétett alkalmazás is fent volt a telefonon, távolítsd el, különben minden értesítést kétszer kapsz meg.

### Opcionális: frissítés a saját Giteádról

Alapból a saját builded a nyilvános GitHub-kiadásokat nézi frissítésért, ami sosem egyezne a saját APK-ddal. Hogy a saját Giteádat nézze, tegyél három egysoros fájlt a `google-services.json` mellé az `android/team/` mappába (mind git-ignorált): `update-api.txt` (pl. `https://git.example.com/api/v1`), `update-repo.txt` (`tulajdonos/repo`) és `update-token.txt`. Ha a Giteád belépést kér a megtekintéshez, hozz létre egy külön, csak olvasási joggal rendelkező felhasználót, és az alkalmazásnak adj egy csak `read:repository` hatókörű tokent. Minden buildet tegyél közzé kiadásként, amely tartalmazza a `MeshCrowd-<verzió>-private.apk` fájlt és egy `MeshCrowd-<verzió>-private.apk.sha256` fájlt (az `sha256sum` kimenete). A token az APK-ba van építve, ezért ne add az APK-t olyannak, akiben nem bízol.

## Hogyan viselkedik

| Beállítás | Ébresztés | Állandó értesítés |
|---|---|---|
| Google (alapértelmezett) | Google push | Nincs |
| UnifiedPush | Az elosztó alkalmazásod, például az ntfy | Mint a közzétett alkalmazásban |
| Kikapcsolva | Időszakos ellenőrzés vagy gyors mód | Mint a közzétett alkalmazásban |

Az időszakos ellenőrzés tartalékként tovább fut. Ha Google mellett bekapcsolod a **Gyors módot**, visszatérnek az állandó értesítések. Ha a Google push egy telefonon nem működik, vagy a szerver elutasítja, az alkalmazás visszaáll a szokásos háttérműködésre.

::: note Xiaomi és hasonló telefonok
Engedélyezd az alkalmazásnak az **Automatikus indítást**, és vedd ki az akkumulátor-optimalizálás alól. A kényszerítve leállított alkalmazást egyik push szolgáltatás sem ébreszti fel.
:::

## Hibaelhárítás

| Mit látsz | Valószínű ok |
|---|---|
| *A szerver nem fogadta el a Google push-t* | A kulcsfájl hiányzik, rossz a neve, vagy nem a szerver `data` mappájában van, esetleg a szerverről hiányzik a `server/lib/team/fcm.js` |
| *A Google push nem elérhető ezen a telefonon* | Nincs Google Play Szolgáltatások |
| Szervernapló: `Google push failed: fetch failed` | A szerver nem éri el a Google-t: ellenőrizd a DNS-t, a reklámblokkolókat, a `hosts` fájlt és a tűzfalat |
| Szervernapló: `Google refused the service account` | A kulcsot törölték, vagy rossz a szerver órája |
| Szervernapló: `Google push refused: 403` | A Cloud Messaging API le van tiltva, vagy a kulcs és a `google-services.json` más projektből származik |
