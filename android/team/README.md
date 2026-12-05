# Google push variant

Optional build of the Android app that is woken by Google push (Firebase Cloud Messaging) through your own
Firebase project. The published APK does not use this folder and contains no Google libraries.

1. Put your `google-services.json` here (never commit it).
2. Run `gradlew collectApk -Pteam` in `android/`. Optional: put your server address in
   `default-server.txt` here, and a fresh install connects to it without asking (never commit it).
3. Give your server its key: `data/fcm-service-account.json`.

Full guide: https://0p3n50urc3-f0r3v3r.github.io/MeshCrowd/wiki/google-push.html
(Hungarian: https://0p3n50urc3-f0r3v3r.github.io/MeshCrowd/hu/wiki/google-push.html)
