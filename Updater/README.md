# Updater

`updater.exe` (clients) and `update-server.exe` (server) are the same program published under two names. A MeshCrowd program that wants to update itself copies the exe to a temp folder, starts that copy and exits:

    updater.exe --pid <n> --zip <path> --target <dir> --restart <exe> [--keep data] [--restart-args <s>]
                [--set-config <json> --set-key <k> --set-value <v>]

The updater waits for `--pid` to exit (60 s), swaps the files of the zip over `--target` (one top folder is stripped, `data/` and anything in `--keep` is never touched, unsafe paths refuse the whole zip), restarts `--restart`, and rolls back on failure. Exit codes: 0 ok, 2 zip refused, 3 rolled back / program did not exit, 4 restore failed. Log: `%TEMP%\meshcrowd-update.log` and `data\update.log`.

While it runs it shows a native progress window (`Shared/ProgressWindow.cs`, also used by the .NET client and the Launcher for the download).

`updater.exe selftest <scripts/updater-vectors.json>` runs the built-in checks. It is a GUI program, so redirect or pipe the output (`updater.exe selftest scripts/updater-vectors.json | more`) to see it.

Build: `Updater\build.bat` (copies both exes to the repo root).

Manual tests can point the programs at a fake releases server with the env var `MESHCROWD_UPDATE_API` (e.g. `http://localhost:9099`), which replaces `https://api.github.com`.
