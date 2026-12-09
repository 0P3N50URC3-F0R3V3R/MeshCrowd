---
title: Your own Google push build
desc: Build the Android app with Google push through your own Firebase project, and give your server its key.
group: Using MeshCrowd
order: 8
---

The published APK uses no Google services. If your people want notifications that work without installing or configuring anything else, also on phones with aggressive battery savers, you can build your own variant that Google push wakes up. You use **your own** Firebase project and keys; nobody else can send to your phones.

Only a fixed wake-up goes through Google. The app then fetches the notification from your server itself, so no message text passes through Google. Google does see each phone's push token, the time of every wake-up and your server's IP address.

## What you need

- A Google account (Firebase Cloud Messaging is free).
- JDK 17 and the Android SDK (platform 35 and build-tools 35).
- The source from [GitHub](https://github.com/0P3N50URC3-F0R3V3R/MeshCrowd).
- Phones with Google Play Services.
- A server that can reach `oauth2.googleapis.com` and `fcm.googleapis.com` over HTTPS.

::: warn Two files you must keep to yourself
`google-services.json` belongs to your build and `fcm-service-account.json` is a **secret key**. Never commit them, publish them or send them in chat.
:::

## 1. Create the Firebase project

1. Open [console.firebase.google.com](https://console.firebase.google.com) and choose **Create a project**. Google Analytics is not needed.
2. On the project overview choose **Add app**, then **Android**.
3. Enter a package name of your own, for example `com.yourcompany.meshcrowd`. Do not use `com.meshcrowd.app`, which is the published app. The nickname is free, SHA-1 stays empty.
4. **Register app**, download `google-services.json` and save it as `android/team/google-services.json`. Skip the remaining wizard steps.
5. Under **Project settings, Cloud Messaging** check that **Firebase Cloud Messaging API (V1)** is enabled.

## 2. Create the server key

1. Open **Project settings, Service accounts**.
2. With **Firebase Admin SDK** selected choose **Generate new private key**.
3. Rename the downloaded file to `fcm-service-account.json` and put it in your server's `data` folder.
4. Delete the copy in your Downloads folder.

If the key ever leaks, delete it in the Google Cloud Console under **IAM & Admin, Service Accounts, Keys** and generate a new one.

## 3. Create a signing key

Android installs only signed apps. In the `android` folder run:

```
keytool -genkeypair -v -keystore meshcrowd.jks -alias meshcrowd -keyalg RSA -keysize 2048 -validity 10000
```

Then create `android/keystore.properties` with your values:

```
storeFile=meshcrowd.jks
storePassword=your-password
keyAlias=meshcrowd
keyPassword=your-password
```

**Back up both files.** An update must be signed with the same key.

## 4. Build the APK

Set the SDK path in `android/local.properties` (`sdk.dir=C:/path/to/android-sdk`), then:

```
cd android
./gradlew collectApk -Pteam
```

On Windows use `gradlew.bat`. The result is `AndroidReleases/MeshCrowd-<version>-private.apk`. Without `-Pteam` you get the normal build with no Google libraries.

The package name is read from your `google-services.json`. If the file lists several apps, pick one with `-PteamPackage=your.package.name`. The app is called **MeshCrowd Team**; change `app_name` in `android/team/res/values/strings.xml` and `values-hu/strings.xml` if you like.

## 5. Prepare the server

The server needs the file `server/lib/team/fcm.js` (part of the source) and the key from step 2 in `data`. If your server copy does not have that file, update the server from the repository, then restart it. One server can serve the published app and your build at the same time.

## 6. Install and check

1. Install the APK, connect to your server and sign in. Google push registers by itself.
2. Open **You, Android app**. Under **Push notifications** you should see **Google** selected and *On. Your phone is registered with the server.*
3. Close the app and send yourself a message from another account.

If you had the published app installed, uninstall it, or you get every notification twice.

### Optional: updates from your own Gitea

By default your build checks the public GitHub releases for updates, which would never match your own APK. To have it check your own Gitea instead, add three one-line files next to `google-services.json` in `android/team/` (all git-ignored): `update-api.txt` (for example `https://git.example.com/api/v1`), `update-repo.txt` (`owner/repo`) and `update-token.txt`. If your Gitea requires sign-in to view, create a dedicated user with read access only and give the app a token with only the `read:repository` scope. Publish each build as a release containing `MeshCrowd-<version>-private.apk` and a `MeshCrowd-<version>-private.apk.sha256` file (the output of `sha256sum`). The token is built into the APK, so do not hand that APK to anyone you do not trust.

## How it behaves

| Setting | Wake-up | Permanent notification |
|---|---|---|
| Google (default) | Google push | None |
| UnifiedPush | Your distributor app, for example ntfy | As in the published app |
| Off | Periodic check or fast mode | As in the published app |

The periodic check keeps running as a safety net. Turning on **Fast mode** with Google selected brings the permanent notifications back. If Google push does not work on a phone or the server refuses it, the app returns to its usual background behaviour.

::: note Xiaomi and similar phones
Allow **Autostart** for the app and exempt it from battery optimisation. A force-stopped app is not woken by any push service.
:::

## Troubleshooting

| What you see | Likely cause |
|---|---|
| *The server did not accept Google push* | The key file is missing, misnamed or not in the server's `data` folder, or the server lacks `server/lib/team/fcm.js` |
| *Google push is not available on this phone* | No Google Play Services |
| Server log: `Google push failed: fetch failed` | The server cannot reach Google: check DNS, ad blockers, the `hosts` file and the firewall |
| Server log: `Google refused the service account` | The key was deleted, or the server clock is wrong |
| Server log: `Google push refused: 403` | The Cloud Messaging API is disabled, or the key and `google-services.json` come from different projects |
