# MeshCrowd Launcher

Optional WinForms control panel for the server (config editor, supervised start/stop/restart, console, logs, crash reports, doctor). Not needed to run the server.

Build: `build.bat` -> publishes a self-contained single file and copies it to `..\Launcher.exe` (next to start-server.bat).

Server hooks used: `MESHCROWD_FORCE_CONSOLE=1` (local console on piped stdin) and `quiet` console commands (stats/status/list are not logged).

`Resources\commands.json` is generated: `DISMESH_DATA_DIR=<tmp> node tools/dump-commands.js`, rerun when console commands change.

Test options: `--root <server folder>`, `--page <Dashboard|Console|...>`, env `DISMESH_DATA_DIR`.

## Updates

The launcher checks GitHub Releases (pre-releases included) every 2-3 hours for a newer server package and asks before doing anything: Update, Not now, or Ignore this version. The package is downloaded while the server keeps running; `update-server.exe` (next to `Launcher.exe`) then waits for the launcher to exit, swaps the files (never `data/`) and starts the launcher again, which starts the server. Switch the check off under Settings, App; the **Check for updates** button on the Settings page always works. A launcher started with `--root` pointing elsewhere never updates itself.
