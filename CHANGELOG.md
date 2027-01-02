# Changelog

All notable changes to MeshCrowd. Newest first. Format: [Keep a Changelog](https://keepachangelog.com/).

### 2027-01-02

#### Fix: the server froze during backups and notification checks
- Backups (scheduled, manual and the one made before a restore) now run on a separate thread, so writing them no longer blocks requests, which on a hard disk could freeze the server for many seconds (the disk is still busy while a backup is written). Needs the updated server.
- Reading a chat or deleting a message no longer reads stored notifications from disk to find who was notified, which could freeze the server for a second or two. The database gets one new index at the first start.
- The database checkpoint no longer empties the server's cache of the database, and runs every 5 minutes instead of every 30 seconds.

### 2027-01-01

#### Fix: the server froze briefly every 30 seconds while saving the database
- Saving the database to disk (every 30 seconds) no longer runs on the thread that serves requests, so sends, reads and sockets do not wait for it, most noticeably on a hard disk. Needs the updated server.
- Idle connections are kept for 65 seconds instead of 5, so a send does not have to open a new encrypted connection first.
- The server log now says when a text send took over a second, when the server was frozen for over half a second, and when a database checkpoint took over a second.

### 2026-12-29

#### Fixed: slow custom emoji and stickers
- With many custom emoji or stickers, pickers and messages showed names or blank spaces for a long time. Browsers now keep these files for good instead of asking the server about each one every time, the current server's (in a DM, all usable) emoji and stickers are fetched in the background shortly after the chat opens, and a sticker's animation is examined only when it is about to be seen. Needs the updated server.

### 2026-12-28

#### Fixed: desktop apps missed unread marks
- A message in the open channel or DM no longer counts as read while the window has never been shown (start minimised to tray) or is unfocused with "notify when unfocused" on: the channel keeps its dot and the tray its number until you return. Needs the updated server.

#### Fixed: Android app
- Several files can be picked at once (photos, videos, documents), and "Photo or video" offers videos too. Needs the new APK.
- Tapping a notification after sharing something into MeshCrowd no longer opens a second copy in the app switcher. Needs the new APK.
- An update is no longer lost when Android first asks to allow installs, or when you cancel the installer; the app also refuses a download that would install beside it instead of updating it. Needs the new APK.

#### Fixed: phone interface
- Long file names no longer push the image size selector off the screen.
- At most 5 files can be attached, as the server allows, with a message instead of a failed send (also when a long message is turned into a file).

#### Fixed: new emoji shown as empty boxes
- Emoji typed on a phone keyboard could show as empty rectangles on a PC. PCs whose emoji font is too old now load a bundled Noto Color Emoji (2 MB, only when needed) for the glyphs their own font lacks. Needs the updated server.

### 2026-12-25

#### Added: quick actions in the desktop tray menu
- Right-click the tray icon (Windows clients): Status (Online, Idle, Do Not Disturb, Invisible; the current one is ticked), Mute and Deafen while in a call, and User Settings. Needs the updated client and server.

### 2026-12-23

#### Fixed: visual theme editor button shown on phones
- The phone interface no longer offers the visual theme editor, which does not fit a phone screen. Presets and colour pickers stay.

### 2026-12-22

#### Fixed: desktop tray "Offline" colour was never used
- The colour picked for the Offline state now applies to the unread tray icon while you are invisible. The settings hint also says when the status colours show.

#### Changed: project website and wiki refreshed
- New screenshots and tour videos (desktop and phone, English and Hungarian) with captions and background music, recorded with a made-up demo community; faces are AI-generated, media credits in `docs/assets/CREDITS.md`.
- Features, home and gallery pages now cover the music player, spatial audio, the visual theme editor and the friend request counter; the wiki got a music player section. Hungarian pages show the Hungarian interface.

#### Fixed: update check says when GitHub's limit reopens
- When GitHub limits update checks from your network (60 per hour), the Launcher now says "try again after HH:mm" instead of "Could not check for updates". Every updater also stops asking until then. Only the Launcher shows the message; the clients keep their short generic one.

#### Added: `account unread <user>` console command
- Lists everything that counts towards an account's unread badge: DMs, channels, threads, pending friend requests and new pins, with the message ids and read positions.

#### Added: red counter for unanswered friend requests
- Incoming friend requests now show a red number on the Friends entry, on the "Pending" tab and on the home icon until you accept or decline them (the phone already had one).

#### Added: visual theme editor
- Settings > Appearance > "Open visual editor" shows a dummy chat window that updates while you pick colours, gradients and the font. Click a part of the preview to jump to its colour. Nothing is saved until you press Apply; the old pickers stay as they were.

#### Fixed: notifications for deleted messages
- The phone no longer announces a message that was deleted before it was read, and a notification already shown for it is taken down on the next poll (this also clears old ones). The web and desktop client drop the activity entry and refresh the unread dot of a deleted thread reply.

#### Changed: no "download client" button in the apps
- The download button on the server rail is hidden in the desktop client, Electron client and Android app.

### 2026-12-17

#### Changed: pull-to-refresh colour goes away when you let go
- The glow no longer stays while the refresh runs; only the spinner does.

#### Fixed: phone announced messages already read on another device
- After reading on the computer, opening the phone app could show the "new messages" banner, often with the red line out of sight. The server now tells the phone how far you have read.

#### Fixed: phone showed already read messages as new again
- After opening the app from a notification and marking the messages as read, the red line and banner came back on the next start. The start-up copy kept on the phone now remembers what you have read.

#### Changed: no pinch zoom on the phone interface
- Pinching no longer zooms the lists, chats and menus. The image viewer keeps its own zoom.

### 2026-12-16

#### Added: Launcher remembers its window
- Position, size and maximized state come back on the next start (stored in `data\launcher\window.json`).

#### Changed: Launcher window always opens on screen
- Its size is limited to the screen, so it does not open partly below the taskbar. The minimum width is now 1180, which stops the Console, Config and Logs toolbars from being clipped, and the Supervisor cards wrap to fit.

#### Added: music player for shared songs
- MP3, OGG, WAV and FLAC files now show a small player with cover art, title and artist, seek bar and volume. Works in channels, threads, forum posts and DMs, on desktop and phone.
- The song keeps playing when you switch channels, in a mini player. Turn this off under Voice & video settings.
- Older uploads get their covers and titles too, filled in by the server in the background.

#### Fixed: phone pull-to-refresh glow could stay stuck on screen
- The colour glow could stay at the bottom edge after pulling up. Leftover glow is now cleared, also when the chat redraws during the pull.

#### Fixed: thread replies now mark the channel and server unread, and unread channels have a dot
- A reply in a thread played the sound but the channel and server showed nothing. They are now marked, and "Mark as read" on a server clears thread replies too. Unread channels also get a dot at the left edge, not only bold text.

#### Fixed: no unread dot for a server you had not opened yet (PC and browser)
- A new message in another server played the sound but left no dot on that server until you had opened it once after starting the client. The channel lists of your other servers are now loaded in the background after start, so the dot appears right away.

### 2026-12-15
#### Fixed: reading a channel on one device now clears the notification on your other devices
- Reading a channel or thread on the phone left its popup and tray entry on the PC (only DMs synced). The server now tells your other signed-in devices about the read, so the PC dismisses it. The reverse (PC read clears the phone) already worked through the push wake-up.

#### Release: 3.34 (pre-release)
- Everything below from 2026-12-15 ships as 3.34, Android versionCode 37. 3.33 stays the stable release.

#### Changed: pull-to-refresh in chats
- Pulling up at the end of a chat now shows a soft colour smudge under your finger instead of a "Refreshing" popup, and a small translucent spinner while it loads.

#### Fixed: phone kept serving old data after opening from a push notification
- If the app was started by a notification before the network was ready, it stayed in offline mode until restarted, so pull-to-refresh showed an old copy of the chat. It now leaves that mode as soon as the network is usable and when the app comes back to the front. (Needs the new APK.)

#### Fixed: chat pull-to-refresh on the phone could replace the chat with an old copy
- After opening a chat from a notification, pulling down to refresh could swap the chat for the messages up to the notification, until the app was restarted. Message lists are now always fetched fresh from the server instead of the phone's HTTP cache.

#### Added: spatial audio in voice calls (off by default)
- New option in Settings, Voice and Video: place the other people around you on a map and hear each of them from that direction. Use headphones.
- In a call a map button opens a round map with you in the middle. Drag people anywhere, or use Circle, Grid, Randomize or Reset. Works on PC, in the browser and on the phone (touch), in direct and server-relayed calls.
- Positions are not saved: everyone starts on an even circle each call, and people you did not move are re-spread when someone joins or leaves.

#### Fixed: session lifetime accepted nonsense values
- The admin session lifetime now only accepts whole days from 0 (never expires) to 3650. A negative or huge number used to be stored, and a huge one could break sign-in.

#### Changed: one way to save settings
- Simple settings now apply the moment you change them, with a short "Saved" tick next to the field: Privacy and Safety, Downloads, and the admin Overview (registration, session lifetime, attachments, notes). Text fields save when you leave them or press Enter, and go back to the old value with a message if the server refuses.
- Forms that change who can see or do what, or that belong together (account, status, server overview, welcome message, roles, call settings, security, AI, instance, bots, automod, invites), keep their Save button. They now show an "Unsaved changes" bar with Save and Discard, and ask before you close the dialog or switch tab with edits pending.

#### Fixed: faster start on Android, also from a notification
- The app now asks the server for the page right away, with the loading screen drawn on top, instead of showing a loading page first and only then starting the request. About one second faster at a slow connection.
- Needs a new APK.

#### Added: switch off hardware acceleration (PC clients)
- New option in Settings, Desktop app, for slower computers or integrated graphics.
- Works in the Electron and the .NET client. Takes effect after a restart; the option has a "Restart now" button.
- Needs a new PC client build.

### 2026-12-12
#### Fixed: shorter loading screen on the phone
- Starting the app no longer waits for the list of languages.
- After a server update only the changed files are copied, so the first start no longer waits for all of them.
- The messages of a channel are requested earlier.
- Needs the web deploy only, no new APK.

#### Fixed: a notification of a direct message from someone new did not open the conversation
- The app showed an error and the message list instead.

#### Fixed: phone stayed gray for many seconds after tapping a notification
- The conversation now opens with the messages from the last visit and adds the new ones when the server answers. Before, it waited for three rounds of requests with an empty screen.
- Needs the web deploy only, no new APK.

#### Released: 3.33
- 3.33 is now the stable release and replaces 3.32 (Android versionCode 36). It contains everything listed since the 3.33 nightly builds started.

#### Fixed: emoji search found no built-in emoji
- The search in the emoji popup finds built-in emoji by name (English), shortcode, country or category, and server emoji by name. Phone too.

#### Added: picture icon for private Notes
- The Notes entry can use an uploaded picture, not only an emoji.
- A cogwheel next to the entry in the left column opens its settings (on the phone it is above the notes).
- Needs the web deploy and the server update.

#### Added: checklist order, per checklist
- The checklist form has an Order setting: unchecked items on top (default), unchecked at the bottom, or Off. It is stored with each checklist (in Notes, inside the encrypted note).
- With Off, the list gets a small button next to the edit button. It turns drag and drop on (yellow frame) and off again, so scrolling on a phone never moves items by accident.
#### Added: private Notes links and own name
- http/https links in a note are clickable.
- The cogwheel next to the Notes entry renames the Notes entry and gives it an emoji icon (only you see it; Reset restores the default).
#### Added: name colour source
- Settings > Appearance: choose your own name colour and effect or the server's role colours, for servers where you may use your own. Other people see the change after their next refresh.
#### Fixed: phone chat jumped to the newest message
- Opening a chat shows last visit's messages first; if you scrolled up before the fresh list arrived, the view jumped to the bottom once. It now keeps your place.
- Needs the web deploy and the server update (the database gets a new checklist column).

### 2026-12-11
#### Fixed: phone app stuck for tens of seconds on start
- On every start the phone page re-checked all of its 200+ cached files with the server. Those requests filled the connections, so messages and lists waited behind them, badly on mobile networks. It now asks one question ("did the server's files change?") and only then fetches new files, two at a time.
- The loading screen is no longer replaced by a plain gray screen while the style sheets load.
- Server update only; no new app needed. The change takes effect from the second start after the update.

#### Changed: own name colour and effect need a permission
- New permission "Own Name Style" on server roles (Server Settings > Roles) and on staff roles (Admin Panel > Staff Roles). Holders show their own colour and effect, over role colours; everyone else shows the server's role colour or a plain name. Direct messages are unaffected.
- It is off for existing server roles, @everyone included: after the update custom names disappear in servers until you turn it on. Server owners and existing staff roles keep theirs. Administrator does not grant it.
- This replaces "instance staff keep their own name look".
- The crown before the server owner's name is gone from the member list.
#### Fixed
- Choosing another name effect kept your custom colours, so the new effect looked the same until you removed them. Each effect now has its own colour list in the editor.

#### Added: shared emoji, stickers and sounds for the whole instance
- Admin Panel > Emoji / Stickers / Soundboard now start on "All servers (shared)". What a site administrator uploads there works on every server and in direct messages. Picking a single server still manages that server's own items. The Emoji tab is new.
- Where a server has its own item with the same name, that one wins there.
- Direct messages have a soundboard button (desktop, browser, phone): a sound is sent as a message.
- Earlier uploads through those admin tabs stay on the server they were uploaded to.
- Needs the server update, a restart (the database is migrated) and the web deploy. Back up `data/` first.
#### Fixed
- Playing a sound from the phone's soundboard list before sending it did nothing.

#### Added: profile column in direct messages (desktop and browser)
- A 1:1 conversation shows the other person's profile on the right: banner, avatar, name, mutual servers, bio, member since and a button for the full profile. In group conversations each member has a card, two to a screen, the rest by scrolling.
- A header button hides or shows it. Pins and search open in the same column. The phone UI is unchanged.
#### Fixed: a member's own name colour overrode their role colour
- In server channels and member lists a person's own name colour was sent as the per-server override, so it beat the role colour and removed the name effect. A moderator-set member colour was also lost. Needs the server update and a restart.

#### Changed: instance staff keep their own name look
- Anyone holding a role from Admin Panel > Staff Roles keeps their own name colour and effect in every server, over server role colours and per-member colours. Everyone else gets the server's role colour. Per-server name restrictions still apply.

#### Changed: taller profile card banner
- The top image of profile cards, the full profile and the settings preview is twice as tall.
#### Changed: Notes are one private space per user
- "Notes" is no longer a channel type. Every user has one end-to-end encrypted Notes space, pinned at the top of each server's channel list and of the direct messages column (desktop, browser and phone).
- Existing notes and files from all former Notes channels are merged into it, and those channels are removed at the first server start. Back up `data/` before updating.
- Admin Panel > Overview: site administrators can turn Notes off. The feature is hidden, stored data is kept. The per-user storage limit stays.
- Admin Panel > Users > Edit: site administrators can delete all notes of a user. Deleting an account (`account delete`) removes its notes and files.
- Per-server "trim notes" and channel protection for notes are gone.
- Needs the server update, a server restart and the web deploy.
#### Changed
- While you are writing a message, a new message in the open chat jumps the view to the latest one, even if you had scrolled up. On the phone this also applies while editing; on desktop and browser an inline edit stays where it is. Federated channels too. Needs the web deploy.

### 2026-12-10
#### Added
- Settings > Appearance > "When you open MeshCrowd" has a third choice, "Go to Servers": desktop and phone start on your servers instead of direct messages. Needs the server update and the web deploy.
#### Fixed
- Server Launcher: with "Start hidden in tray" on, the server did not auto-start (grey tray dot) until the window was opened, including after an update.
- Desktop and browser: the message list no longer blinks every time a message is sent, received or read. Needs the web deploy.
#### Version
- 3.33 nightly builds start here (Android versionCode 36). 3.32 stays the stable release; 3.33 is on GitHub as a pre-release.
#### Added: "Seen by" in channels
- Off by default. The channel's creator (or the server owner) picks Off / up to 5, 10, 15, 20 or 25 members when creating or editing a text channel. It switches itself off while more people than that can see the channel and back on when the count drops, counting only from that moment.
- A marker under the newest message shows who has seen it (click for the list); any newer message has "Seen by…" in its menu. Invisible users are never added until they read again while visible. Needs the server update and the web deploy.
#### Added: phone parity with desktop (needs the web deploy)
- Long press a channel: settings and icon, permissions, invite member, mute for a time, move up/down or to a category, delete. Long press a category: create channel, rename, move, delete.
- Long press a server: invite code and link, events, settings, timed mute, hide muted channels, show all channels, privacy, server profile, folders and ordering, and the Site menu. Folders now show on the phone.
- Long press a conversation, friend or member: the full desktop menu (favourite, mute for a time, profile, call, note, nickname, close, invite to server, remove, ignore, block, report). The profile sheet offers the same.
- Group history cleanup, the "closed this conversation" banner, thread icons, friends' voice activity, custom status, notification settings and About.
#### Added
- Checklists (in chats and notes) can be edited from the right-click menu on desktop and by long press on the phone.
#### Added: update progress windows (Windows)
- Desktop client, .NET client and server Launcher show a progress bar while the update downloads. After the program closes, the updater shows its own window: waiting, installing with a percentage, starting again; if something fails it stays open and says whether the old version was restored.
- The program and updater already on disk perform an update, so both windows first appear on the update after the one that delivers this build.
#### Fixed
- Desktop: the open channel or forum could jump to the end while you were scrolling, whenever anything about the server changed (someone joining, a nickname, a channel or category edit). Scroll position, draft and open edit are now kept. Needs the web deploy.
- Phone: jumping from saved messages or from a profile did nothing, and leaving a server from its settings left it on screen. Needs the web deploy.
#### Documentation
- Website and wiki (EN/HU): "Seen by", the phone's long press menus, checklist editing from the menu, the update check, two new screenshots, current version numbers on the download page.
#### Fixed: lost clicks and empty Site page
- A click on a server, Site, channel or conversation could do nothing (the button only flashed) when a new message or the re-sync after returning to the window rebuilt the list while the mouse button was down. Needs the web deploy.
- A Site could stay on an empty grey page when its first request never got an answer. It now shows a spinner, retries once and says so if it still fails. Needs the web deploy.

### 2026-12-09
#### Added: updater
- Opt-in update check for every program, against GitHub releases (pre-releases included), every 2-3 hours, silent when GitHub is unreachable. A prompt asks Update / Not now / Ignore this version; nothing is ever installed without asking. A Check for updates button and an on/off switch are in every client's settings (desktop: app settings; phone: You, Android settings; server: Launcher settings).
- Desktop clients: Update downloads the package, verifies its SHA-256, closes the client, swaps the files with the new `updater.exe` (data is never touched, automatic rollback on failure) and restarts. The server does the same from the Launcher with `update-server.exe`. The prompt never freezes the client, the Launcher or the running server, and waits while you are in a call.
- Android: downloads and verifies the APK, then opens Android's installer. Linux/macOS: not supported yet.
- Same version number but a rebuilt asset (nightly) is detected by its SHA-256, and is only offered when GitHub's asset timestamp is newer than the installed one (no downgrade to an older asset that is restored under the same version). Single source of truth for the version is the new `VERSION` file.
- Needs the new client, Launcher and APK (and `updater.exe` / `update-server.exe` in the release zips).
#### Fixed
- Phone: a message that arrived while the app was in the background could stay missing until the app was closed and reopened. A request stalled in the background no longer blocks the chat from receiving anything after it, and reads that stall are given up after 30 seconds. Needs the web deploy.
- Phone: an open chat quietly asks the server again by itself when a step stalls for 20 seconds, and once a minute while the app is visible, without moving your scroll position. Needs the web deploy.
#### Added
- Phone: pull up past the newest message (chats, threads, forum posts, thread lists) to fetch anything new from the server. Forum and thread lists also refresh themselves when the app comes back. Needs the web deploy.

### 2026-12-08
#### Fixed
- Sending a message in a channel with videos and pictures could throw the view to the top or far above the newest message. Pictures and videos are no longer reloaded on every update, and the view stays at the bottom until you scroll. Needs the web deploy.
- Phone: message formatting (spoilers, quotes, headings, lists, code blocks) is now drawn as on desktop. Spoilers used to show in clear.
- Phone: the message menu gained save to notes, remind me, copy link and read aloud (browser only), and reports now take details.
- Phone: "Seen" in direct messages, ignored users' messages are collapsed, forwarded messages show and open their source, pinned messages jump to the message, bot badge, `/wipe` for site admins, deleting server log entries, image resize before sending, pasting files, and a list of scheduled messages with editing and cancelling. Needs the web deploy.
- The Android app no longer swallows the very first notification of an account that had never received one. Needs the new APK and the server update.
- Personal notes channels no longer offer notification or mute settings.
- Desktop: switching to another channel and back no longer lands a few messages above the end.
- A desktop or web window that is minimised or hidden in the tray no longer marks the open conversation as read, which had stopped the phone from notifying about it. It is marked read when the window comes back. Needs the web deploy.
- A mention followed by a full stop (`@name.`) now notifies the person. Needs the server deploy.
- Voice settings: the input mode (voice activity, push to talk, sensitivity, key, delay) is also saved with your account, so a new or cleared client no longer starts on "always on". A computer that already has its own setting keeps it. Needs the server and web deploy.

#### Added
- Phone: choose each channel's notifications (all messages, mentions only, nothing) from the channel's long-press menu or its info screen.
- Phone: typing `@` or `#` suggests people, roles and channels.
- Clicking an `@name` opens that person's profile (PC and phone); mentions are highlighted on the phone.
- "Copy text" on a checklist or poll copies the title and every line.

### 2026-12-06
#### Fixed
- Android: the red "disconnected" banner that had appeared while the app was in the background was still on screen when you came back. It is now hidden on return and only shows again if the connection is still down 12 seconds later; the page also reconnects as soon as the phone reports the network is back. Needs the web deploy, no new APK.
- Android (and the phone web page): coming back from the background no longer flashes the red "disconnected" banner. On resume an apparently open connection is checked and replaced within seconds if the phone slept through its death, a connection attempt that hangs is retried after 5 seconds, and the banner waits longer after a resume. Needs the web deploy, no new APK.
- Login screen: the page no longer repaints itself a few seconds after loading (language list, server info, public server list), which erased the username and password being typed. Needs the web deploy.

### 2026-12-05
#### Added
- The login screen in the desktop clients and the Android app has a "Change server" link, which opens the server picker (saved servers and the public list). Needs the web deploy; the desktop clients also need the new build.
- The login page says when there are no other public servers yet instead of hiding the section.

#### Fixed
- Windows .NET client: a server page can no longer change or forget the configured server.

#### Added
- Own Android builds (`-Pteam`) can preset a server address in `android/team/default-server.txt`; a fresh install then connects without typing it.

### 2026-12-04
#### Fixed
- A moderator can no longer force-mute the server owner in voice or stage channels. Needs a server restart and the web deploy.
- Ownership transfer: a new owner who was force-muted in voice is unmuted; on the mobile web an open chat updates its message box when your rights change; the menu offers transfer only for accounts that can receive it; the change is applied all at once. Needs a server restart and the web deploy.

#### Added
- Server ownership transfer: the owner can hand a server to another member (Server settings, Members, type the server name to confirm) and can then leave it. Site administrators get no override on servers they do not own. Needs a server restart and the web deploy.

#### Changed
- Work moves to the 3.32 nightly; the Android version is now 3.32 (versionCode 35).

#### Fixed
- Role icon: picking an emoji did not update the preview until the page was reloaded. Needs the server/web deploy.
- Role icon, welcome screen and sound emoji: the picker now closes after one pick.

### 2026-12-03
#### Fixed
- Server discovery listed Sites. Every user already has every Site, so only chat servers are listed now. Needs a server restart.
- An account that was disabled while a Site was created never got that Site. New Sites include it, and existing ones are filled in once at the next server start.

### 2026-12-02
#### Changed
- Animated server icons stay still and play only for the server you have opened, or while the mouse is over them. Icon previews in server and Site settings still animate. Needs the server/web deploy.
- Video preview images are now generated one video at a time, so opening a channel with many videos no longer slows the server down. Needs a server restart.

#### Fixed
- Server and Site icons: a file with the .apng extension was rejected on upload. Needs a server restart.
- Animated GIF server icons counted as still images, because uploads are stored with a .png name. Needs the server/web deploy.
- Themes did not reach the user bar at the bottom left (nor the call bar above it); both now follow the sidebar colour and gradient, and the name stays readable on light themes. Needs the server/web deploy.

#### Added
- Twelve new themes under Settings > Appearance, most with gradients: Aurora, Ocean Deep, Ember, Rose Dusk, Dusk Horizon, Synthwave, Graphite, Nord Frost, Matrix (monospace), Mint Light, Sky Light and Parchment (serif). Text contrast is checked by a test for every preset.
- Themes can now give the server rail and sidebar their own gradient (start, end, angle), separate from the background gradient. It is part of the exported theme CSS. Needs the server/web deploy.

#### Fixed
- Android: with no network (or a server that does not answer), the app opens from what it loaded before instead of "Can't reach the server", and it reloads by itself when the network returns. Needs Android 3.31 (rebuilt APK).

### 2026-12-01
#### Security
- Android: a link to another port on your server's host, or to a look-alike host name that starts with your server address, opened inside the app. It now opens in the browser. Needs Android 3.31.

#### Documentation
- Wiki: new "Changing the server address" section. Personal Notes saved under the old address do not open at a new domain, scheme or port, also not after signing in again.

#### Fixed
- Android: a Site link that opens a new tab replaced the whole app with a page that had no navigation. Links to Site pages on your server now open inside the Site view, below its toolbar. Needs the server/web deploy.
- Personal Notes: files could not be dragged and dropped onto a notes channel. Dropped files are now attached to the note, with the same limits as the attach button. Needs the server/web deploy.
- Android: Back on any other page that replaced the app now returns to MeshCrowd. Needs Android 3.31.
- Android and phone web: the profile setting "Resume where I left off" was ignored, so the app opened on Messages. It now applies until you pick a "Start screen" on the You tab; whichever of the two you changed last wins. Resuming restores the tab you were on and the open chat, forum, notes channel or Site, and no longer reopens a chat you had closed. Calls are not rejoined. Needs the server/web deploy.

### 2026-11-30
#### Fixed
- Android and phone web: no red "new messages" line for messages that arrived while the app was in the background. The app stays connected there, so it counted as online; a hidden app now counts as offline, including a conversation that was left open.
- All clients: the red "new messages" line could disappear the moment the conversation opened, because the app's own scrolling counted as reading to the end. It now stays until you scroll to the bottom yourself or leave the conversation.
- Dropping a file on the message box could attach it two or more times, most visibly in DMs. This affected the desktop and web chat, including channels shared from paired servers.
- Android and phone web: the Servers tab now reopens on the last server you had open, also after closing the app. Sites are not remembered; after viewing one, the last chat server comes back.
- Sites no longer count as mutual servers on profiles, and are no longer offered in "Invite to server".

#### Changed
- Checkboxes and radio buttons have a new style in the web, phone and PC clients, including the PC connect screen.

Needs the server/web deploy and a server restart. No new APK. The styled checkbox on the PC connect screen needs new PC apps.

### 2026-11-29
#### Security
- Only site staff with the "Manage any server" permission (the owner, and anyone the owner grants it to) can make a server add every new account automatically. Before, any user could do this when creating a public server or in its settings. The option is now hidden from everyone else. Servers that already have it on keep it; their managers can turn it off. Needs the server/web deploy and a server restart; no new APK or desktop client.

#### Changed
- The "Manage Any Server" site permission description now mentions Sites and auto-join. The website wiki (English and Hungarian) explains who can turn auto-join on and how to grant the permission.

### 2026-11-29
#### Added
- Channel protection, version 3.30: the server owner can protect text, announcement, read-only, forum and notes channels with separate switches, all off by default. Only that server's owner can change them (no role, Administrator or instance admin can), and they apply to everyone, the owner included. DMs, group DMs, voice and stage channels are not covered.
  - Block screenshots and screen recording (Android, including the recent-apps preview, and both PC apps). Needs Android 3.30 and the new PC apps; older apps show "Update your app to open this channel".
  - Hide notification text. Block copying, forwarding and saving to notes. Block attachment download, with an extra switch that also blocks files the app cannot preview. Hide content outside the channel (server-wide search, bookmarks, activity list). Username watermark. Block browser access.
- A shield marks protected channels in the channel list.

#### Limits
- These switches discourage casual leaks; they do not guarantee secrecy. A second camera, a modified or rooted client, direct API calls and the person running the server get around them. Browser-side blocking can be bypassed. Bots, webhooks and AI integrations in the channel can still read it. Copies forwarded before a switch was turned on stay as they are.
- PC capture blocking was tested on Windows 10. Linux has none, macOS blocking does not stop every capture tool, and neither was tested. Windows older than 10 version 2004 uses a weaker mode (untested).
- A protected channel is not shown to a paired instance that runs an older version.

### 2026-11-29
#### Fixed
- Website: wide wiki tables, such as the system requirements, no longer run past the page column on desktop; table headers and very long slash-separated words now wrap. Scrollbars are dark like the rest of the site.

### 2026-11-29
#### Added
- Personal Notes storage quota: one limit per user across the Notes channels of all servers, counting note text and attached files. The default is 2 GB (`notesQuotaMb` in `config.json`). Needs the server/web deploy and a server restart; no new APK or desktop client.
- Notes channels show a storage bar on desktop, web, phone UI and Android. Clicking it lists the usage per server and channel, with "Delete all" for each, also for servers you have left or were removed from.
- Admin Panel > Users > Edit User: "Notes storage limit (MB)" per user, with the current usage. Empty means the default; 0 blocks new notes. Lowering it deletes nothing.

#### Changed
- The old limit of 1 GB of note files per user and channel is replaced by the quota above.
- File sizes of 1 GB and more are shown in GB.
- The service worker cache is now v16.

### 2026-11-29
#### Added
- Wiki, Installation: system requirements and sizing from 1 to 12 or more processor cores, with memory, disk, network and client device needs (English and Hungarian).
- Sites: a button in the Site toolbar shows or hides the side column (new string `sites.toolbarPanel`).

#### Changed
- Sites: the side column is now closed by default, for admins and users alike, so the page gets the full width.
- The service worker cache is now v15.

#### Fixed
- Sites: a change to the allowed cross-origin addresses or to Trusted mode now reloads the open page at once, also for other people viewing it, and Site settings shows the saved values without a refresh.
- Phone UI and Android app: Sites showed in a tiny rectangle because the Site stylesheet was not loaded. They now fill the screen. Needs the server/web deploy only.
- Android app 3.29: the permanent notification stayed on "connected" while the server was down. The app now asks the server itself (about every 20 seconds) and shows "offline" with the reason: the server cannot be reached, or there is no internet connection.

### 2026-11-26
#### Changed
- Android app 3.28: the "MeshCrowd is connected" notification now stays up while the app is open, not only in the background.
- Android app 3.28: new messages are announced while you use the app. Only the conversation on screen stays silent; other channels, threads and DMs notify as in the background, following your mute, "mentions only" and notification grid settings. Opening a conversation removes its notifications. Needs the new APK and the server/web deploy; with an older server the app behaves as before. The service worker cache is now v14.

#### Fixed
- Image previews keep their own proportions on every client. The phone UI stretched them sideways and then cut the height; desktop, web, Electron and C# cropped them. Small images are no longer enlarged.
- Custom emoji in direct messages showed only as `:name:` and the picker had no server emoji there. DMs now offer your servers' emoji, and each message shows the image from its author's servers (new `GET /api/dms/:dmId/emoji`, so the server must be updated and restarted).
- Phone emoji picker: the Recent row printed custom emoji as `:name:` text.
- A custom emoji sat on its own line instead of inside the text.
- Phone UI: after sending a new or an edited message the chat now jumps to that message, also with the keyboard open and images still loading.

### 2026-11-25
#### Added
- Android app 3.26: "Send to MeshCrowd". The app appears in the system Share menu of other apps (browser, gallery, files): links, text, images, videos, audio and any file, also several at once. A "Send to..." sheet opens with a preview, a search box and the direct messages and writable text channels of the server you are logged in to (recent destinations first, each with its avatar or server icon) plus an optional note. Files go through the normal upload (the server's upload limit applies and is explained), nothing is sent until you tap Send, Cancel sends nothing, and afterwards you land back in the app you shared from. Your four most recent destinations also appear as Direct Share targets in the system share sheet. Only content:// files are accepted and only the pending share's files are readable by the page. The phone web UI gets the sheet (deploy the server/web for it; the service worker cache is now v13).

#### Changed
- README and download page (EN/HU) link to the MeshSwarm tracker repository (no releases, check out and run, runtimes included).
- MeshSwarm: no tracker is preconfigured any more (server, Electron, C# and Android 3.27 clients, docs). Each operator adds their own tracker and a client user adds the trackers they trust. Existing saved tracker lists are kept.
- Documentation: the website and wiki (English and Hungarian) and the docs (features, architecture, API, release notes) describe the instance profile, MeshSwarm and the server lists, the Sites storage and mobile switch, Clear cache, the Android share target (3.26), keep-login behaviour and the new change-password location; the download pages show Android 3.26. MeshSwarm got its own CHANGELOG.
- Desktop clients (Electron and C#) no longer ask whether to stay signed in: a login is kept until you log off, also across restarts (same as Android). Earlier "this session only" answers are treated as "keep".
- Sites (sandbox mode, the default): the stored-data caps are much higher, sized for browser games and tools: 64 MB local storage and cookies per viewer and site (single value 16 MB, 100,000 entries, 180 cookies), 256 MB IndexedDB, and 5 times the write allowance. Trusted sites mode is unchanged and stays off by default.
- Instance icon: the server now resizes the uploaded PNG itself to at most 128x128 pixels and 16 KB (aspect ratio kept, transparency kept, metadata such as text chunks dropped), so any non-interlaced PNG up to 1 MB and 4096x4096 works, not only ones already that small. JPEG, WebP and GIF are still converted to PNG by the Admin Panel first. Interlaced PNGs are refused with a clear message.

#### Fixed
- Admin Panel, Instance: the logo preview was stretched; it now keeps the image's proportions.
- Sites: the page-side storage shims still enforced the old caps (1 MB local storage, 20 MB IndexedDB), so the raised server limits did nothing for real pages; the shims now take their quotas from the server. A page can store 5 MB of local storage and 3 MB of IndexedDB (tested in a real site).
- Login page: the public list is asked once more a few seconds later when it comes back empty, and the first request after a server restart waits briefly for the first tracker pass, so the first visitor does not see an empty list.
- Desktop clients (Electron and C#): the "Switch server" confirmation is now in Hungarian on a Hungarian system.
- Android: the public server list on the setup screen is part of the page scroll again (a separate scroll box inside the page did not respond to touch).

#### Added
- Sites: a member can clear what a site stored for them (local storage, cookies, IndexedDB) with "Clear site data", in the site settings and in the site's right-click menu (also for non-editors). In trusted mode the site's IndexedDB databases in the app are removed too.
- The public server list is scrollable on the login page, the desktop connect screen (also the remembered-servers list) and (as part of the page) the Android setup screen, so a long list does not push the rest of the page away.

### 2026-11-24
#### Added
- Desktop clients (Electron and C#): Settings, Desktop App has a new "Clear cache" button that deletes the HTTP cache, IndexedDB, CacheStorage, service workers, filesystem and WebSQL data to free disk space. Cookies and localStorage are kept, so you stay logged in and keep your settings (the custom notification sound lives in IndexedDB and must be set again). Electron shows how many MB were freed. New `dismesh:clear-cache` bridge message.
- Sites: new "Available on mobile" switch in the create-site form and in the site settings (default on). When off, the phone UI and the Android app do not list or open that site; it stays available on PC. Needs a server restart (new `site_mobile` column, added automatically) and a web deploy; no APK rebuild.
- Instance profile: Admin Panel has a new Instance tab with the instance name, description, logo and a small icon (auto-shrunk to 128x128 and 16 KB). The login page shows the logo, name, description and a registration badge (open, invite only, closed). Stored in `data/config.json` (`instance`) and `data/instance/`.
- MeshSwarm advertising (off by default): the same tab has an Advertise switch and an editable tracker list (none by default, you add your own). When on, the server announces a signed advert (name, description, icon, address, registration state) to every tracker, and the login page lists the public servers the trackers return, with last online and last updated times. Clicking a name opens that server. When off, nothing is sent and the list is hidden. An unreachable tracker never affects the server. The trackers themselves are a separate app (MeshSwarm).
- Desktop clients (Electron and C#): they remember the servers you have used (name and icon from the server) and list them on the connect screen with one-click connect and remove. The connect screen can also show the public MeshSwarm server list; it is off by default (asking trackers shows them your IP), the tracker list is editable, and each row shows registration state, last online and last updated. Clicking a server on a login page's public list switches the client to it after a native confirmation. After you sign in, the client asks per server whether to stay signed in on this device or for this session only (a session-only login is dropped when the app closes). Passwords are never stored. New bridge channels `get-known-servers`, `forget-known-server`, `set-swarm-settings`, `switch-server`. Needs the new client exes and a web deploy for the login page link.
- Android (3.25): the app remembers the servers you have used (name, icon, trusted certificate) and lists them on the setup screen (tap to reconnect, long-press to remove). The setup screen can also show the public MeshSwarm server list, off by default (asking trackers shows them your IP), with an editable tracker list; adverts are verified in the app (Ed25519 implemented in Kotlin, works on every supported Android version). Clicking a server on a login page's public list switches the app to it after a native confirmation and the usual setup check. After you sign in, the app asks per server whether to stay signed in or keep the login for this session only (a session-only login is removed when you leave that server or after the app process restarts). Passwords are never stored. Notifications and push still follow the one active server. Web part needs a server+web deploy; APK built (`AndroidReleases/MeshCrowd-3.25.apk`), not uploaded.

#### Fixed
- Android: switching server (from the login page list or "change server") now loads the newly chosen server instead of leaving the old server's page on screen.
- C# client: the remembered-server entry now gets the server's real name and icon (WebView2 `ExecuteScriptAsync` does not wait for promises, so the page result is read back from `window`).
- Login page: with an instance icon but no logo, the icon is shown instead of the default mark.
- MeshSwarm advertising (server): an advert keeps its `updated` time across restarts when its content is unchanged; a tracker removed from the list, or advertising switched off (also by hand, then restart), now gets a signed delete; an address trackers would reject (no https, empty `publicHost`) is reported in the Admin Panel instead of announced; tracker entries that are not https addresses are ignored; the login page only asks for the public list when advertising is on; remote adverts are cleaned (only known fields, control and bidi characters refused, `url` must be a string); the instance icon and logo paths in `config.json` are only trusted when they are exactly the files the Admin Panel writes.
- Android: the app no longer asks whether to stay signed in. A login is kept until you log off (or the server's session expires), also across app restarts; "this session only" is removed on Android.

### 2026-11-23
#### Added
- Checklists: the "Who else can help?" section now has a user search box, a multi-select result list with a level picker (Can check / Can edit) and an "Add selected" button, and a list of the chosen helpers below with per-user level and remove buttons. Works with 100+ member servers (50 results shown, refine to narrow).
- Phone UI: a hamburger button at the top left of the channel pane hides or shows the server list; the choice is remembered.

#### Fixed
- Chat (desktop): the "(edited by X)" tag no longer enlarges its line, which made the gap before the next author's message bigger when the last message of a group was edited by someone else.

### 2026-11-22
#### Added
- Desktop clients (Electron and C#): Settings, Desktop App, Tray Icon has a new "Unread number color" picker (the digits in the tray icon, default white) and a "Pulse the tray icon" checkbox (on by default; off shows the count icon statically). Config keys `trayNumberColor`, `trayPulse`.
- Desktop clients: when the connection to the server is interrupted, the tray icon and the window/taskbar icon flash a red forbidden sign until the connection returns, then go back to normal (new `dismesh:set-connection-lost` bridge message).
- Theme editor: every color label has a translated tooltip explaining what it colors, and the Export and Import boxes now carry a short explanation of what the CSS block is and how to share or restore a theme.

#### Changed
- Admin panel, Edit user: setting a new password for a user now asks for two confirmations, explaining that their encrypted Passport backup becomes unreadable and their sessions end. The console `account passwd` output carries the same warning.
- Change password moved from Settings, Passport to Settings, Privacy & Safety (with repeat-password field; also covers the no-key-file case). It now asks for two confirmations first, explaining that it re-encrypts the Passport key backup, signs out other devices, and (without the key file) discards the server backup. Warns if no Passport file was ever exported.
- Animated avatars (GIF/APNG/WebP) stay frozen on their first frame in chat, member lists and voice rooms; they only animate in the profile panel (full profile, profile popout and the phone profile sheet) and in the profile editor.
- The sticker and soundboard buttons are hidden in the message composer (web and phone UI) and the voice room when the server has no stickers or sounds (DMs: when no stickers are available).

#### Fixed
- Theme editor color labels (Accent Color, Server Rail, Sidebar, Chat Background, Popover / Modal, Primary Text, Secondary Text) were not translated; they now follow the interface language. Preset theme names stay English.

### 2026-11-21
#### Added
- Friends tab memory: the Friends page reopens on the tab you last used (Online, All, Pending, Blocked). Settings, Appearance has a "Default Friends tab" dropdown (Where I left off, Online, All, Pending, Blocked). Stored server side in `ui-prefs` (`friendsTabDefault`, `friendsLastTab`), so it follows you across devices. Notification links still open their own tab.

- Editing other members' messages in channels, threads and forum posts (web, desktop and phone UI). New server permission "Edit Messages" (`EDIT_MESSAGES`, server administrators and the owner always have it) and new site permission "Edit Any Message" (`EDIT_ANY_MESSAGE`, implied by Site Administrator). Messages edited by someone other than the author show "(edited by Name)" instead of "(edited)"; the author editing again clears it. `editedBy` is part of the message object (new `messages.edited_by` column). DMs stay author-only, system messages stay uneditable, and Manage Messages alone does not allow editing.

- Group DM moderation (3 or more people): the creator can edit and delete any message in the group (edits are tagged "edited by Name") and remove members (Group members button on the web/desktop header, gear button on the phone UI; `DELETE /api/dms/:id/members/:userId`, removed members get a `dm_kicked` event). When only two people are left the group reverts to a normal 1:1 (no creator, no moderation, usual leave/close flow); a member leaving down to two does the same. The creator leaving a group ends it for everyone, after the existing confirmation (now spelled out). 1:1 DMs stay author-only.

#### Changed
- Website and wiki (EN and HU): federation is described as pairing with any number of servers (each pairing accepted and revocable separately), not just two.

### 2026-11-20
#### Changed
- Website and wiki (EN and HU): the "Good to know" call notes and the troubleshooting, installation, TLS, voice and download texts now describe both voice engines (peer-to-peer and SFU), with the ports each needs and the SFU privacy trade-off, instead of only the peer-to-peer mesh.
- Download pages (EN and HU): added the light C# WebView2 desktop client next to the Electron one.
- Wiki (EN and HU): documented the voice whiteboard (Voice, video and stages), the C# desktop client (Clients) and the Launcher (Administration). Download pages show Android 3.23.
- Website (EN and HU): the Features page voice section now describes both voice engines (peer-to-peer and the optional SFU), direct LAN/VPN calls, the whiteboard, and the Home and About pages mention the SFU and the C# client. Features also lists captcha, registration modes and IP blocklists, member restrictions, Devices, the notification grid and auto away, encrypted DM attachments, the admin console, backups, the Launcher and offline phone use.

#### Fixed
- Security: failed sign-in guesses are now counted per account and client address (5 failures lock that address for 15 minutes), so guessing from one address can no longer lock the owner out; after 20 failures across all addresses in 15 minutes only addresses that already hold a session of the account may still try. Unknown names behave the same.
- Reports: a reporter can only attach messages they can currently view; any other message id is refused with 400 "cannot attach that message".
- Friends' voice activity (server side): the channel and server name in `GET /api/friends/activity/voice` and the `friend_voice` event are only sent to friends who can view that voice channel; others get an entry with `hidden: true`, `id`/`serverId` null and empty names.
- Forwarding a message now runs AutoMod on the forwarded text as well as the comment.
- Notification settings for a channel the member cannot view now answer 404 "channel not found", exactly like a channel that does not exist.
- Federation: the media type and file name of attachments from a peer are validated (invalid media type becomes application/octet-stream, over-long or non-text names and data drop the attachment).
- Member colour, role colour and profile colour fields reject non-string values with 400 instead of failing with 500.
- Messages over the length limit are now refused (413, `code: "message_too_long"`, `maxChars`) instead of being cut off, and non-text `content` is refused (400, `code: "invalid_content"`), in channels, threads, forum posts, DMs, edits and remote-server channels.
- AutoMod: keywords with a `*` between two words are matched in linear time (one 15000-character word took about 0.4 s); matches are unchanged.
- Tests: ffmpeg poster hardening (a playlist, concat or SDP file uploaded as .mp4 is not followed and fetches nothing, a real mp4 still gets its poster).
- Phone UI: after editing the last message the chat list now stays scrolled to the bottom, so the "(edited)" tag is no longer hidden under the composer.
- Markdown: a backslash before a backtick now shows a literal backtick, double-backtick code spans may contain single backticks, `[text](url)` makes a link (http, https and mailto only), and a link directly followed by a code span no longer breaks. An @word is highlighted as a mention only when it matches a real member, role, @everyone or @here.
- Language names in the language selectors are now escaped.
- Over-long messages: when the server refuses a message as too long, the draft stays in the composer and you are offered to send it as a text file instead (chat, threads, DMs and the phone UI). New forum posts that are too long offer the same.
- Friends' voice activity: a friend in a voice channel you cannot see now shows as "In a voice call" without channel or server name.
- Desktop client (Electron): camera, microphone, screen share, notifications, clipboard write and fullscreen are now granted only to pages of the configured server (everything else, such as location, MIDI, USB, is refused), only the bundled connect pages can change or forget the server (a page loaded from the server no longer can), and a hand-edited non-URL server address no longer throws on navigation. Needs a new desktop build.
- Android 3.24: asks for the Bluetooth permission (Android 12+) once when a call starts so headset audio routing works; calls still work if it is denied.
- Security: Site pages no longer run in the app's origin. Site content is now sandboxed without `allow-same-origin` (iframe attribute and a `Content-Security-Policy: sandbox` header on every `/site` response), so a site author's script cannot read the viewer's cookies, localStorage (Passport seed) or call the API as the viewer, even when the site URL is opened as its own page. Access to a site is now a per-site, per-viewer token in the URL (`/site/<id>/~<token>/...`, minted by `POST /api/sites/<id>/view-token`, dies on sign-out or leaving the site, lost on server restart); the app cookie is ignored on `/site`. For site authors: relative links, forms, PHP pages and the site's own fetch/XHR keep working (the site answers with CORS `*` for its own paths); absolute `/path` links are still rewritten; the page URL now contains the token. Needs a server deploy and the web deploy (service-worker cache bump by the web pass).
- Sites keep working storage inside the isolated origin: `localStorage`, `sessionStorage`, `document.cookie` and IndexedDB are provided to site scripts by injected shims that keep each viewer's data per site on the server (1 MB for local storage and cookies, 20 MB for IndexedDB, rate limited, never visible to other users or sites). PHP now gets the viewer's cookies and its `Set-Cookie` headers are stored per viewer, so PHP sessions work (session files live in a hidden `.sessions` folder of the site). New per-site "Trusted sites mode" (site settings, owner or site admin, off by default, EN/HU warning) restores the old behaviour: the site runs in the app origin with real storage and the viewer's full access. Limits: no cross-tab `storage` events, IndexedDB writes are saved about a second after the transaction (a quota overrun is only detected after the write), cookie changes made by a PHP fetch/XHR show in `document.cookie` after the next page load, Web Workers and Service Workers are not shimmed. Needs a server deploy and the web deploy.
- Invites: a limited invite (single use or N uses, server or channel invite) is now consumed when a new account registers with it, in the same step that joins the account to the server. Before, the use was only counted at join, so one single-use link could register unlimited accounts. A registration that fails (username taken) burns no use.
- Security: turning on two-factor authentication now asks for the account password in the same step, so a stolen session can no longer bind the account to someone else's authenticator.
- Security: the 2FA guess limit is now per account and per client address, and recovery codes still work while the limit is hit, so someone who only knows the password can no longer lock the real owner out. The limit also covers the password-upgrade step.
- New server permission Mention @everyone, @here and roles (off by default; administrators always have it). Without it those pings are plain text. Existing servers can grant it per role.
- Security: attachment files in channels and threads are now only served to signed-in users (no session, no file). Anyone who is signed in and knows a file URL can still open it, as before.
- Security: Passport recovery now shares the per-account 2FA attempt limit; scheduling a message no longer trips channel slowmode (it still applies when the message is sent).
- Security: dependency advisories (body-parser, multer, qs DoS) fixed by updating dependencies; `npm audit` reports 0 vulnerabilities.
- Authorization pass (server): a websocket frame with a wrongly typed id (for example `{"type":"typing","scopeType":"dm","scopeId":{}}`) crashed the whole server for any logged-in user; such frames are now dropped. Needs a server deploy.
- Search across a server (the activity panel search bar) always failed with a 500 because of a missing import; it works again and skips private and age-restricted channels you cannot open.
- Polls, checklists, forwards and scheduled messages now obey the same gates as a normal message: a 1:1 DM block, the server verification level, the age gate, channel slowmode and AutoMod. Before, they could be used to post past them.
- Moderation: a moderator can no longer lift their own timeout or one on a higher-ranked member, nicknames of the owner and higher-ranked members can no longer be changed by a lower-ranked member, and "invite this person" no longer adds someone who blocked you. A message can carry at most 20 different reactions, and a checklist at most 50 helpers.
- Sign-in: the 2FA step (`/login/2fa`, also reached after a Passport login) and turning 2FA off had no per-account limit, so a 6-digit code could be guessed across many fresh login attempts; five wrong codes now lock that account's 2FA checks for 15 minutes. An accepted authenticator code can no longer be reused within its validity window. Needs a server deploy.
- Sign-out now also closes the live connection of the signed-out session; before, an open tab kept receiving events until it reconnected. Channel invites reject an absurd `expiresInHours` (over 10 years) with 400 instead of a 500. Needs a server deploy.
- Injection pass (server): a link preview fetched from a hostile page (an unterminated `<meta>` or `<title>` tag, up to 512 KB) could block the server for tens of seconds through regex backtracking; tags are now cut out with bounded patterns. AutoMod keywords with several `*` wildcards could stall the server for seconds to hours on a long message; the gaps no longer backtrack and match exactly as before. Needs a server deploy.
- Injection pass (server): a DM attachment could be fetched without the membership check by writing the URL as `/uploads/attachments/dm-1%2Ffile.bin` or with `./` in it (the file is sealed on disk, so only ciphertext was reachable); such paths now answer 404. Needs a server deploy.
- Injection pass (hardening): the page CSP now has `form-action 'self'`; `.mjs`, `.cjs`, `.mht`, `.mhtml` and `.xht` uploads are blocked like `.js` and `.html`; video poster extraction forces the demuxer from the extension and allows only local files, so a disguised playlist cannot make ffmpeg read files or call hosts; PHP sites can no longer use `curl_*` and `socket_*` functions (internal SSRF on hosts whose PHP has them loaded). Needs a server deploy.
- Injection pass (client): the desktop client only hands `http`, `https` and `mailto` links to the operating system from popups and navigations (before, a page could open `file:` or `smb:` URLs), and raw-HTML messages (per-server opt-in) can no longer carry `class`, `id`, `name` or `data-*` attributes, which borrowed the app's own styles and click handlers. Needs the web deploy and a new desktop client.
- Web client pass (server): a member who could not view a channel (a private channel, or a channel with the View override denied) could still post and reply into it, and the reply quoted the hidden message; posting and thread actions now also require View Channel.
- Web client pass (server): timing out a member without a duration silently applied a 1-minute timeout; it now answers 400 (minutes required).
- Web client pass: a link followed by punctuation or a closing parenthesis ("(see https://x.com/a).") swallowed the `).` into the link; and names or server names that start with an emoji showed a broken character in the avatar/server icon. The DM list preview of a forwarded message was blank; it shows the forwarded text.
- Desktop client (Electron): a `dismesh-client-config.json` without `trustedFingerprints` (hand-edited or from an older build) made the self-signed certificate prompt throw instead of asking; the config is now laid over the defaults on load. Needs a new desktop build.

### 2026-11-19
#### Added
- Voice settings: push-to-talk release delay (0-2000 ms), an option to also open the mic by voice activity while push-to-talk is on, and echo reduction that lowers everyone's playback by a chosen 1-30 dB (default 10) while you are speaking. Echo cancellation and automatic gain control were already always on. Needs the web deploy.
- Developer: `scripts/tour/sfu-hunt/voice-input.mjs --target web|electron|csharp|android` tests these settings on every client.

#### Fixed
- Voice: the microphone level meter now reads its own copy of the mic, so a closed gate (voice activation, push-to-talk with voice activation) can hear you start speaking again; before, the meter went silent together with the closed mic.

### 2026-11-18
#### Added
- Developer: `scripts/tour/sfu-hunt/*.mjs` are scenario scripts for voice in SFU and mesh mode with real browsers and the desktop client (DM and group calls, stage, video, controls, reconnects, server restarts and IP changes, abuse over raw sockets, admin panel EN/HU, navigation, soak, the mobile web layout, the Android app on the emulator, and the C# client). Each starts its own throwaway server on ports 8070-8079.

#### Fixed
- Voice: tapping the camera button while the flip-camera swap finishes can no longer leave the camera light on with the camera shown as off; a voice channel changed to a text channel now drops its call participants; the built-in Sites PHP server also disables PHP's session upload progress (defense in depth against the PHP session upload-progress RCE flaw announced in November 2026; uploads were already disabled there).
- Switching the voice engine to SFU is refused when the stored SFU port range already overlaps another server port; a config.json that cannot be rewritten (disk full, read-only) is still used as it is instead of falling back to defaults; only the server's own `config.json.<pid>.<time>.tmp` leftovers are swept at start; a fresh automatic SFU restart gets a full set of retries again.
- Stage channels: when a stage call empties, its speaker list and raised hands are cleared. Before, a speaker whose connection dropped stayed on the list and joined the stage as a speaker in a later, unrelated session without being invited. Needs a server deploy.
- Voice calls: clicking the camera (or screen share) button again while it is still starting no longer opens a second camera that keeps running, with the camera light on, after you turn the camera off; a camera that finishes opening after you left the call is closed too. Needs the web deploy.
- Voice calls on the phone: tapping the flip-camera button several times quickly no longer leaves extra cameras running (camera light stays on after the camera is turned off); a flip that finishes after you left the call closes its camera, and the camera button is ignored while a flip is in progress. Needs the web deploy.
- Voice calls: when a call is ended by the server (moved to another tab, access lost, removed from a group) while you are on another channel, the hidden call view is now cleaned up instead of leaving its listeners and a timer running until the page is reloaded.
- Admin Panel > Calls (Hungarian): the SFU port-range and announced-address errors are now shown in Hungarian instead of English.
- Voice calls: a member who is kicked, banned, leaves the server, loses access to the voice channel through a role or channel permission change, or whose voice channel or server is deleted is now taken out of the call right away, with a message. Before, they stayed in the call and kept hearing it (in SFU mode the server kept forwarding to them), and a deleted channel's call kept running. Needs the server and web deploy.
- Voice, SFU: after a server restart, calls that rejoin right away (before the call engine finished starting) now come back as SFU rooms instead of quietly falling back to peer-to-peer mesh until the room emptied. Needs a server deploy.
- Voice calls: joining a call you are already in from a second tab or device now moves the call there, and the first tab ends its call with a message. Before, the first tab lost its connection, showed the firewall warning, rejoined and took the call back, and finally left, ending the call for the new tab too. Needs the server and web deploy.
- Voice calls: leaving a group conversation (or the group being deleted) while in its call now ends your part in the call. Before, you kept hearing the others and could not leave the call any more until you reloaded, and in SFU mode the server kept your connection open. Needs a server deploy.

### 2026-11-17
#### Added
- Voice: optional SFU engine (mediasoup). A new master admin setting `voice.mode` (`mesh` or `sfu`, default `mesh`) is switched in Admin Panel > Calls, with the console command `config set voice.mode`, or in the Launcher. In SFU mode every user keeps one connection to the server instead of N-1 peer connections, and the server forwards audio and video (microphone, camera, screen). All rooms follow the mode, DM calls included; a room keeps the mode it was created with, so switching affects new rooms only. Opus uses DTX, in-band FEC and 20 ms packets at the room's quality preset, capped by the per-user limit. Works on web, desktop, the C# client and the phone; mesh rooms work as before.
- Voice, privacy note: in SFU mode the server terminates the call encryption and can technically hear call audio. Mesh stays end-to-end between peers. The Admin Panel shows this notice next to the selector.
- Voice, firewall note: open UDP and TCP `voice.sfu.port` through `port + workers - 1` (default 40000; workers are automatic, up to 4, so 40000-40003). The public address comes from the TURN auto-IP settings or `voice.sfu.announcedHost`. The Admin Panel Voice engine section shows the status (rooms, transports) and warns when the announced address is a LAN address, the SFU is unavailable, or clients cannot connect. A client that cannot reach the call server names the firewall as the cause, retries once and then leaves the call.
- Voice: moderator mute and stage audience mute are enforced by the server in SFU rooms. A user can be in one voice room at a time, and other channels stay freely usable during a call. If the server restarts its call engine, clients rejoin by themselves.
- Voice: clients without the SFU engine are refused from SFU rooms with an update message. Needs a web refresh or a client restart; the mobile app needs a second launch after the deploy because of the service worker cache.
- Server: on Linux and other platforms run `npm run fetch:mediasoup` once on the build machine (only the Windows x64 mediasoup worker is vendored).
- Developer: run `npm run build:vendor` after `npm install` to rebuild the vendored client libraries. `node scripts/sfu-e2e.mjs` runs an end-to-end SFU voice test with three headless Chrome browsers on a throwaway server (audio stats, navigation mid-call, moderator mute, worker crash recovery, one room per user, leaving, old clients, mesh mode, blocked media port).

#### Changed
- APK 3.23: SFU voice support. The desktop client, the C# client and the Android app were checked in SFU and mesh voice rooms (audio both ways); none of them needed code changes, since the call engine comes with the web deploy.
- The configured voice mode and the per-user SFU limit are cached instead of re-reading the config for every room and peer. `config set voice.mode` and `config set voice.sfu.maxKbpsPerUser` in the server console now apply live like the Admin Panel (switching to `sfu` starts the SFU); port, workers, announced host and TCP still need a restart.
- Voice, SFU: when the server's public IP changes (TURN auto-IP check, or a saved TURN address), the SFU restarts by itself on the new address, like TURN does. Calls in progress are reset and rejoin automatically, and moderator mutes are kept. A manually set `voice.sfu.announcedHost` is never changed. At most one restart runs per 30 seconds; a further change inside that window is applied when it ends, and a restart that fails is retried a few times. The first IP check after boot also moves an SFU that started on a LAN address onto the public one. The Admin Panel Voice engine section shows the last automatic restart, and the LAN-address warning and restart hint follow the address the running SFU announces.
- Admin Panel > Calls: the "SFU unavailable" warning shows only in `sfu` mode, and the SFU connection-failure warning only when the last failure was within 30 minutes.
- Voice calls: the peer-to-peer (mesh) call code now sits behind its own engine module; mesh calls behave as before. Joining another voice room while in a call now leaves the current call and joins the new one, instead of refusing with "already in a call" (web, desktop and phone). Needs the web deploy.

#### Fixed
- Voice calls: joining another voice room now gets the microphone first and only then leaves the current call, so a microphone error no longer drops you out of both. A peer connection could also be created just after leaving a mesh call; that can no longer happen.
- Voice, SFU: a client that reconnects into the same call (for example after a Wi-Fi to mobile data switch) now gets a fresh server-side connection instead of being refused and retrying with a full leave and rejoin; the other participants drop its old streams. A participant can no longer receive the same stream several times. If the SFU cannot open a new room or none of its workers is alive, new rooms use mesh instead of refusing the call. Needs a server deploy.
- Voice, SFU: the per-user limit text said 0 means unlimited; 0 means the defaults (audio 64, camera 1500, screen 3500 kbit/s). The Launcher help for the announced host now lists the real fallback order (TURN advertised host, external IP, public host, else a LAN address).
- Server settings: `data/config.json` is no longer rewritten on every read. If the file cannot be parsed (for example while the Launcher or an editor is saving it), the server now uses defaults without overwriting it, so the TURN secret, ports and other settings are not lost; a later save moves the broken file aside as `config.json.corrupt-<time>`. Writes go through a temporary file and a rename, so a half-written file is never seen, and they keep the file's permissions. A file that cannot be read at the moment (locked by another program) is treated the same way as an unparseable one.
- Voice, SFU: the one automatic retry after a connection failure now rejoins the call in place instead of leaving and joining again, so an invited stage speaker stays a speaker and a DM call does not ring the other side again. Needs the web deploy.
- Voice: when a call ends on another tab or device while this tab was still joining, the tab now ends its call quietly instead of staying "joined" with no audio.
- Admin Panel > Calls: saving SFU settings is refused with a clear message when the SFU port range (`port` to `port + workers - 1`, 4 ports with automatic workers) would end above 65535 or overlap the TURN port, the TURN relay range, the HTTP port, the HTTPS port (when HTTPS is on) or the SSH console port (when SSH is on). Only a changed range is checked, so an existing conflict never blocks other saves such as switching back to mesh; moving the TURN ports into the SFU range is refused too while the SFU is in use.
- Voice, SFU: if the server refuses your camera or screen share, you now get a message and the button turns off, instead of thinking you share while nobody sees it. Needs the web deploy.
- Mobile page and Android app: the service worker cache is renamed (`mc-static-v5`), so after this deploy the old cached scripts are dropped as a whole instead of being refreshed file by file. The app still needs a second launch to run the new code.
- Server: WebSocket messages are limited to 2 MiB (the library default was 100 MiB); a larger frame closes that connection. Normal traffic is far below this.
- Voice, SFU: when the call engine restarts and nobody comes back to a room within 20 seconds, its whiteboard is dropped and friends no longer see the call as active.
- Voice calls: closing another tab or device of the same account (or any second connection) no longer ends your call on the tab that joined it, and a socket closing mid-join no longer leaves a ghost participant or drops a call another socket holds. Needs a server deploy.

### 2026-11-15
#### Added
- Slash commands `/poll <question> | <option> | <option> ... [--multi]` and `/checklist <title> | <item> | <item> ...` post a poll or a checklist straight from the message box on web, desktop and phone (a poll takes 2-10 options, a checklist 1-50 items). A malformed command keeps what you typed and shows the usage.
- Notes checklists can have an optional header, stored inside the encrypted note and editable later.

#### Changed
- Checklist titles are now the header inside the checklist card instead of a separate line of text above it (web, desktop and phone).
- Wiki: documented checklists (Messaging, Server and channels permissions, Notes) and adding people to DMs and group DMs (Accounts), in English and Hungarian.
- Website: the Features and Home pages now list checklists and group DMs (English and Hungarian), alongside the wiki pages.

#### Fixed
- Forum posts: the checklist button was missing from the message box of a forum thread on desktop. Needs the web deploy.
- Android: the permanent "MeshCrowd is connected" notification now follows the network: it says "MeshCrowd is offline" while there is no working internet and switches back when it returns. Needs the new APK (3.22).

### 2026-11-14
#### Added
- Group DMs on desktop and phone: the "+" next to Direct Messages now lets you pick several friends (one starts a normal DM, two or more start a group, with an optional name), and every conversation has an "Add people" button. Adding to a 1:1 DM starts a new group with you, the other person and the added people (the 1:1 and its history stay as they are); adding to a group adds them in place, up to 10 members, no bots, and the usual DM privacy rules apply. Not available in end-to-end encrypted DMs. Groups appear in everyone's normal conversation list and update live. Needs a server deploy.
- Checklists: a list of items members tick off (shopping list, to-do), on web, desktop client, phone web and Android. Unchecked items are red, checked green, and the whole card turns green when everything is done. Create one from the composer check button in public channels, private channels, threads, DMs/group DMs and Notes. Public channels need the new "Create Checklists" role permission (admins and moderators with Manage Messages always can); private channels and DMs let any member create. The creator can edit the list later (add, rename, remove, reorder items, title) and give other members "can check" or "can edit" access; by default only the creator ticks items. Checklists in Notes are stored inside the encrypted note, so the server never sees them. Not available in end-to-end encrypted DMs. Needs a server deploy.
- Launcher (`Launcher/`, optional, one self-contained exe `Launcher.exe` next to the bat files; build with `Launcher/build.bat`). Dark Discord-style control panel for the server: creates the data folders and a default config.json if missing; edits every config.json setting with description, range, default and restart-needed hints, a diff before saving and config backups; starts, stops and restarts the server; live console with filters and a command line; all console commands documented with argument forms; log browser; crash recovery with backoff, watchdog, daily restart, memory limit, crash reports, event timeline, tray alerts and optional webhook; online users, accounts, backups, a Doctor health check and a diagnostics bundle.

#### Changed
- Server: `MESHCROWD_FORCE_CONSOLE=1` enables the local console on piped stdin (used by the Launcher); `status`, `stats` and `list` are no longer written to the log (`quiet` console commands). Needs a server deploy for the Launcher to work with the console.

### 2026-11-12
#### Fixed
- Chat (all channels, DMs and forum threads): new messages, edits, deletes and reconnect catch-up now appear live while you are editing a message, instead of waiting until you save or cancel. The open edit box keeps its text, cursor and focus, and the list does not jump to the latest message. Web-only change.
- Chat composer: the input now moves its buttons below the text as soon as the text wraps to a second line (it used to wait for about five lines), so narrow windows no longer get a thin column of text. It returns to one row when the box is emptied. Web-only change.
- Chat (all channels, DMs and forum threads): after deleting a message while another was open for editing, editing stopped working until a full page reload (Up-arrow and the edit button did nothing, live updates froze). The edit state now clears itself when its box is gone, a delete no longer wipes an open edit, and deleting the message being edited cancels the edit. Web-only change.
- Phone: the private notes composer now puts the text field on its own full-width line with the attach, emoji, save and trim buttons on the next line.
- A new forum post (a thread started without a parent message) now notifies like a channel message: members with the channel on "all messages" or @-mentioned in it get the desktop, tray and Android notification. Before, it notified nobody. Needs a server deploy.
- Android: files attached to a private (encrypted) note did nothing when tapped. The app's blob download hook re-fetched the decrypted blob, which the CSP blocks; notes now hand the bytes to the app's save bridge directly, keeping the file name. Web-only change, no APK rebuild.

### 2026-11-11
#### Added
- Android: notifications already in the shade disappear when you read that conversation on another device. Reading on PC wakes the phone (UnifiedPush) or the next background check, which takes down everything at or below your read position; the poll now also returns your read positions (`read`). Needs a server deploy and a new APK.

#### Fixed
- Notification poll: a thread reply is judged against the thread's own read position instead of the channel's, so an unread reply is no longer skipped.
- Android: messages you already read on the PC (or any other device) are no longer announced on the phone when it catches up later. The server's notification poll now skips channel and DM messages at or below your read position; pin and thread events are unaffected. Server-only change, no APK rebuild.

### 2026-11-09
#### Added
- C# desktop client (`ClientC#/`, WebView2 shell, one self-contained exe, data folder beside it). Same web UI and the same `dismesh-client-config.json` as the Electron client; tray with unread blink and recent list, notifications, downloads with taskbar progress, mcr:// invite links, single instance, certificate pinning, close to tray. Electron stays the main client.
- C# client: the WebView2 runtime can be embedded in the exe (`ClientC#/bundle-webview2.ps1`, then `dotnet publish`; exe grows to ~250 MB). Machines without WebView2 unpack it once into `data/webview2-runtime`; machines that have it keep using it.

### 2026-11-08
#### Changed
- Website and wiki (EN and HU): all screenshots retaken with the demo community using illustrated, royalty-free (CC0) avatars and camera tiles; new pictures for the soundboard, emoji recents, Save to Notes, Send later, name effects and bio editor, Auto away, the notification grid, chat font, member restrictions and the phone app. Both tour videos were re-recorded with the new features.

#### Fixed
- Desktop app: a channel left open while the window is hidden to the tray or minimized no longer counts as "being viewed", so its new messages now raise Windows notifications and appear in the tray's recent list. Clicking a tray entry removes it from the list and opens that exact message. Needs the new desktop client build.
- Bundled ffmpeg runtime (`npm run fetch:ffmpeg` into `runtime/ffmpeg/`, used before ffmpeg on PATH) so video posters work without installing ffmpeg on the host.
- Posted videos no longer re-download when switching channels: channel attachments are now browser-cached for a day, and videos load nothing until played (preload none). The server extracts the first frame as a poster image (needs ffmpeg on the host; without it the player stays blank, nothing breaks). DM videos are encrypted at rest and get no poster.

#### Added
- Desktop app (Settings > Desktop App): switches for notifying about the open channel while the app is hidden/minimized (on) or merely unfocused (off), and a setting for how many recent notifications the tray menu lists (0-15, default 5). Client-only.
- Desktop app: download progress indicator for attachments (per-file progress bar, cancel, Open and Show in folder, taskbar progress) and a new Settings > Downloads tab to either be asked where to save each file or always save to a chosen folder (Browse or type a path). Needs the new desktop client build.
- Auto away: Settings > Status (desktop) or You > Set status > Auto away (Android) sets the idle time after which your status switches to Away; activity restores Online. 0 turns it off. Only an automatic switch is undone; a status you set yourself is never touched.
- Chat font and chat text size in the theme editor. Only message text and the composer change, not the interface. System fonts only.
- Android: notification and app strings now have a Hungarian translation (follows the phone language).

#### Changed
- Auto-posted log events (joins, renames, ...) in log channels only mark the channel unread. They notify only members who set that channel to "all messages", and the notification text is now localized.

#### Changed
- Faster sending, especially on a spinning disk: the server answers a message as soon as it is stored and broadcast and does the notification, Android-queue and bot work afterwards (channels, threads and DMs); SQLite runs with `synchronous=NORMAL` (commits no longer wait for a disk sync; a power cut can lose the last moments of data but never corrupts the database) and the WAL is checkpointed on a timer instead of inside a message send; the notification writes for one message share a single commit; and the per-member permission, mute and ignore lookups are read once per message instead of about 15 queries per member (a 300-member server: 73 ms to about 1 ms for an ordinary message). `scripts/bench-send.mjs` measures it.

#### Fixed
- Link previews never showed their image (e.g. GitHub links): the page's CSP only allows images from its own origin, so the browser blocked the remote `og:image`. The image is now fetched and re-served by the server (`GET /api/link-preview/image`, signed-in users only, same private-address guard as the preview itself, no redirects, PNG/JPEG/GIF/WebP up to 5 MB, never SVG), on desktop, web and the Android app.
- Desktop chat: resizing the window no longer shifts the conversation; the bottom stays pinned or the visible message keeps its place.
- Desktop: the jump-to-latest button is positioned relative to the chat and composer in all chat views (voice chat, threads).

### 2026-11-07
#### Added
- Desktop, Electron and web: the emoji picker now shows your last 10 picked emoji in a row right below the category tabs, always visible (shared history with the Android app's recent list).
- Android: soundboard button in the composer (server channels and threads): tap a sound to send it as a sound message (or play it to the call if you are in voice on that server), ▶ previews it. Sound messages now show a play button in mobile chat.
- Android: trash button in the Notifications tab clears the whole list.

#### Fixed
- Android: downloaded DM attachments were saved as `<id>.bin` (an APK could not be installed) because the filename from the server's `filename*=UTF-8''…` header was ignored; the real name is now used.
- Android: downloads were silent. They now show a "Downloading…" toast, a progress notification, and a "Download complete" notification (new default-importance channel, so it is no longer hidden as a low-priority one), plus a failure toast with the reason (HTTP code or error).
- Android: the app's offline cache is renewed (cache name bumped), so phones that had stale CSS and JS pick up the new files without clearing app data.
- The "new messages" line and jump-to-first-unread never appeared (desktop and mobile): the eligibility check was fixed at 0 when the chat opened. It now uses the newest message loaded at open, so the line shows for messages that arrived while this device was offline.
- Desktop: a conversation now stays pinned to the newest message while images and embeds finish loading (it could end up short of the bottom, away from where you left off), and a round "jump to latest" button appears whenever you are scrolled away from the bottom.
- Notes: attaching a big file now shows an "Encrypting…" and then an upload progress bar in the draft instead of nothing happening; saving waits until the upload finishes.
- Notes: note text can be selected and copied again on desktop.
- Android: the friends button no longer shows a red "0" badge when there are no requests.
- Android: background notifications no longer announce messages that arrived while the app was open (the poll cursor now moves past them when the app goes to the background); the in-app notification list also skips messages from the conversation you are viewing.
- Android: "Jump to latest" is now a small round arrow button in the corner instead of a wide pill.
- Android: animated name effects animate again (the reduced-motion rule is removed from the mobile and shared chat stylesheets; the phone loads both).
- Pinned messages list (desktop panel, forum thread panel and mobile Info > Pins) refreshes live when a message is pinned or unpinned.

### 2026-11-06
#### Removed
- End-to-end encrypted DMs are gone: the per-conversation "enable encryption" flow, the ratchet, safety numbers / verify sheets, encrypted DM files and the "message cannot be decrypted" state. This also removes the bugs where your own encrypted messages could not be decrypted and where DM notifications stuck after switching a conversation to encrypted. Existing end-to-end encrypted DM history was ciphertext only the clients could read, so it is deleted from the server at the next start (a one-time migration). Your passport and encrypted Notes channels are unchanged. DMs are ordinary messages again, so editing, forwarding, polls, scheduling, search, bots and attachments work in every conversation.

- "Mark as unread" on messages (desktop menu and mobile sheet): an open conversation counts as read, so the unread line vanished the moment it appeared. Use bookmark or remind me instead.

#### Added
- Notes channels: emoji picker button next to the composer.
- Right-click a message > "Save to Notes" copies its text into one of your Notes channels (a submenu appears if you have several), with who posted it and when. Click that line in the note to jump to the original; if it was deleted, a popup says so and your saved copy stays. Desktop only for now.

- Per-server member restrictions: moderators (Moderate Members) can block one member's personal name color, name effects, stickers or bio formatting, in that server only (server settings > Members > member menu > Restrictions). Restricted names show plain to everyone in that server, bios show as plain text on their card there, and sticker sends are refused. Changes are written to the audit log. Other servers and DMs are unaffected.

#### Fixed
- Forum posts: the pin button inside an open post now shows the red "new pin" dot when someone pins a message, and the dot clears once you open the pin list.
- Soundboard in normal channels and threads: picking a sound now posts it as a playable sound message (click to play for everyone) instead of doing nothing. In a call on the same server it still plays for the room.
- Text selection and cursors: only message text, inputs, code and profile text can be highlighted now (no more selecting avatars, images, menus and buttons), and menus/buttons no longer show the text I-beam cursor.

#### Added
- Settings > Voice & Video: mute soundboard sounds from others or lower their volume (calls and sound messages, this device only). The soundboard popup has a quick mute button for the same setting.
- Bio editor: emoji picker button in the formatting toolbar.
- `/wipe <count>` (admins only: site administrators and server administrators): deletes the last N messages of the current channel (max 1000), including their files.
- Local server console: `purge` resets the server to a factory state (accounts, servers, messages, DMs, uploads). Needs `purgePassword` in `data/config.json` and typing `PURGE`; makes a safety backup first, keeps config.json, certificates and backups, then restarts. `ban`, `unban`, `ipban`, `ipunban` and `ipbans` already existed.
- Desktop app: Settings > Desktop app has a switch to turn the F11 fullscreen shortcut on or off.
- Admin Panel reports: grouped by reported user, with Pending / Resolved / Rejected / All tabs. A pending report stays editable (reason, admin-only notes); resolving or rejecting records who and when, a closed report can be reopened, and a report can only be deleted once it is resolved or rejected ("Clear closed" does this in bulk, per user or for everyone; pending reports are never touched).
- Admin Panel users: a "Normal user (no staff role)" entry in the user menu removes every staff role at once, and users without a staff role show as "Normal user".
- Name color: everyone can pick their own name color (presets plus a free color picker) in Settings > My Account and in the phone profile editor. A server role color always wins in a server, the moderator-assigned per-member color still wins over both, and in DMs the personal color is used.
- Name effects: next to the name color, everyone can give their own name an animated text effect (rainbow, gradient, glow, neon, pulse, shimmer, fire, wave; switched off for people who prefer reduced motion), with a live preview. The profile card always shows your own color and effect. In a server, a role color (or a color a moderator gave you) hides the effect and the personal color; with no colored role your own look shows. In DMs it always shows.
- Name effect editor: under "Customize the effect" you can pick your own color stops (up to five; two colors make a two-color blend instead of the full rainbow) and the speed per cycle, with a live preview, in Settings > My Account and the phone profile editor.
- Role effects: a server role can carry an animated name effect (same effects, color stops and speed) in Server Settings > Roles; members whose top colored role has one get it on their name in that server, and a role always outranks the personal effect there.
- Soundboard: a music-note button in the message box of every server channel lists the server's sounds; clicking one plays it for you, or for the whole room if you are in a voice call on that server.
- Emoji, stickers and sounds: bulk upload (pick many files, names come from the file names and are made unique) and click-to-rename in Server Settings; rename routes `PATCH /api/servers/:id/{emoji,stickers,sounds}/:id`.
- Scheduled messages: the editor shows your time zone, a live "sends in ..." line, more presets (3 hours, tonight), a character counter and validation, and a pending scheduled message can now be edited (text and time) from the list.
- The Electron right-click menu (Cut, Copy, Paste, ...) uses the app language.
- DM attachments are now encrypted at rest too: files are sealed while they upload (64 KiB AES-256-GCM chunks, so audio and video still seek), stored under a random name, served only to members of the conversation (or to people who can see a message that forwarded them), and their names, poll options and queued federation events for DMs are stored sealed. Existing DM files and names are sealed once at the next start (a few minutes on a large library; back up `data/` first).
- Profile bio editor: bold, italic and a text color palette (plus a custom color) with a live preview, on desktop and mobile. The bio is still plain text with a tiny markup (`**bold**`, `*italic*`, `[#rrggbb]text[/]`) and still capped at 200 characters; profile cards render it safely.
- DM text is now encrypted at rest on the server: message text, link-preview embeds, scheduled DMs and queued Android notifications for DMs are stored sealed with AES-256-GCM, and DM text is no longer in the search index (DM search decrypts and scans the newest 5000 messages of the conversation). This protects the database file, its backups and the write-ahead log; the running server still reads DMs (search, bots, moderation reports). It needs no setting and works in every conversation. The key is `DISMESH_DM_KEY` (base64, 32 bytes) or, if unset, a random key created at `data/dm-at-rest.key` - **back it up together with the database; without it sealed DMs cannot be read**. On the first start after updating, existing DMs are sealed once, the search index is cleaned and the database is compacted (this can take a while on a large database). Not covered yet: attachment file names and files, poll options and messages relayed to federated servers.

#### Fixed
- One upload limit for the whole server: `maxUploadMb` in `data/config.json`, the Admin Panel (Overview > Attachment settings) and the SSH console now edit the same value, it applies immediately without a restart, and the size warning users see shows it (clients refresh it on reconnect). Before, the Admin Panel had a second cap that could only lower the config value, so the two could disagree. An old Admin Panel cap is folded into the config value on first start. The Sites PHP processes have uploads disabled, so they have no separate limit.
- Display names keep every script, emoji and symbol but drop characters that break layouts or logic: control and line characters, zero-width and direction-changing characters, tag and private-use characters, lone surrogates and a few blank-looking fillers; stacked combining marks are capped and the 32-character limit counts whole characters. Existing names are cleaned once at the next start.
- Opening a server from the server rail goes back to the channel you left off in (per user, per server) instead of the first channel.
- Admin overview statistics refresh while the panel is open and the message total no longer counts system event rows, so deleting messages lowers it.
- Desktop app: right-click menus (Cut / Copy / Paste / Select All, spelling suggestions, Copy for links) now work in every input field and on selected text anywhere.
- Accepting a friend request moves the person to the friend list immediately on desktop and mobile; the Messages tab on mobile shows a badge on the Friends button while requests are waiting.
- Mobile / Android: the image viewer's Save button now works in the Android app (it hands the image to the app's own save path and confirms with "Saved to Downloads"; the first version relied on a link download the WebView ignores).
- Mobile / Android: the image viewer has pinch and double-tap zoom, panning, a close button and a Save button.
- "Mark as unread" now draws the new-messages line inside the open conversation straight away (desktop and mobile); on mobile it also marked one message too late.
- Display names are limited to 32 characters (sign-up, profile, admin edit, federated users) and the inputs enforce it.
- Attachments: executables and scripts (exe, com, bat, cmd, ...) and files over the upload limit are refused with a clear message before upload; the server rejects blocked file types with an error instead of silently dropping the file and posting the message without it. /api/config now reports the limit currently in force.
- Uploads keep running when you switch channel or window; the upload is shown again, with its progress, when you return, and you get a notice when it finishes or fails. Uploads show a progress bar and can be cancelled.

### 2026-11-05
#### Fixed
- Forum and chats no longer close, reload or lose a half-typed message when the window regains focus, the socket reconnects, or a role/member/channel event arrives: the open view is only rebuilt when something it shows actually changed, and a reconnect now catches up on missed messages in place.
- Forum: the pin button on a post is clickable again (it was positioned outside the card); messages inside a post can be pinned and listed from a pin button in the post header (works for polls too).
- Forum: posts no longer count as text-channel threads (no thread-list button in a forum, no thread dot on it). New activity in a forum shows as an unread forum channel, an unread category when collapsed, and an unread dot on the post card; the unread mark clears once the post or forum is opened (channel-level notices in a forum no longer stay unread forever, which kept the server marked until "mark as read").
- Forwarded messages now jump to the original message in its channel, post or conversation when clicked.
- Notification grid editor: ticking a cell no longer resets the scroll position or focus.
- Notifications for a forum post open that post.
- Right-clicking highlighted text in a message offers "Copy Selection" for just that text (Copy Text still copies the whole message).
- Voice: the microphone goes straight to the call when input volume is 100% and noise suppression is off, instead of through the Web Audio graph, which can crackle when the mic and the graph run on different clocks. The mic request also asks for mono with echo cancellation, noise suppression and auto gain.
- Voice over the built-in TURN relay: with a public address configured, every client (LAN or remote) is given that address for its relay, and two relays on the same server now pass data to each other directly instead of sending to the server's own public address. Callers on the LAN and callers elsewhere can now meet through the relay without the router having to support NAT loopback; before, that case failed and voice only worked between LAN users.
- Admin TURN self-test shows the relay address clients actually get instead of the loopback address.
- Notification grid on phones and the Android app: bigger touch targets, tabs in one row, the table fits the screen without sideways scrolling and the buttons stack full width.

#### Added
- Notification grid: every user decides, per status (Online, Away, Busy, Invisible) and per kind of event (DM messages, DM mentions, channel messages, channel mentions, thread replies, calls, friend requests, pins and reminders), whether it plays a sound, shows a pop-up, shows in the PC tray and alerts on Android. Settings > Notifications on desktop and web, and the You tab on mobile and the Android app. Every status is editable, Online included (with a "not recommended" warning while Online differs from its defaults), "Copy from…" copies another status, and there are reset buttons per status and for everything. Saved on the server, so it follows you to every device. Muted servers and channels stay muted. The defaults match the old behavior (Busy and Invisible silent, the rest on).
- Security: sign-up now always requires a captcha by default. Admin Panel > Security > Captcha has a separate mode for sign-in (default: after failed attempts) and sign-up (default: always), each Never / After failed attempts / Always, replacing the old shared mode and "Where" checkboxes; saved settings migrate automatically. Sign-in and sign-up failures are counted separately for the captcha, so failed logins no longer trigger a captcha at sign-up or the other way round; the failed-sign-in IP ban still counts both.
- Android app: a foreground "connected" service (with CPU and Wi-Fi locks) runs while the app is in the background, so the websocket stays connected instead of dying after a few minutes and the app is already current when you return.
- Mobile page: the profile card now matches the desktop one (banner, status dot, bot badge, server rank and name colour, mutual servers, bio placeholder).

#### Changed
- The single notification-sound dropdown (Settings and the custom status dialog) is replaced by the grid. Users who had picked "always" or "never" get the equivalent grid automatically, so their sound behavior does not change. Android alerts now follow the grid too: when the Android cell for the current status is off, the server no longer sends the alert.
- Mobile page: the red offline banner only appears after 6 seconds without a connection, and returning to the app refetches the lists and the open chat over HTTP at once instead of waiting for the websocket.
- Mobile emoji picker stays open after each pick (several emoji can be added) and closes only when dismissed.

#### Fixed
- Security: subscribed IP blocklists (FireHOL level 1, Spamhaus, Tor) no longer block private, loopback, link-local or carrier-grade NAT addresses (10/8, 172.16/12, 192.168/16, 127/8, 169.254/16, 100.64/10). FireHOL level 1 contains those ranges, so enabling it locked out everyone on the LAN, VPN or behind a reverse proxy, the admin included. Manual bans still apply to them.
- Sign-in and sign-up pages scroll when taller than the window (the mobile page and Android app cut off the bottom, e.g. the captcha and the button, on small screens), with some margin above and below the card on all platforms.
- Server settings: picking a new server icon shows it immediately as a preview instead of nothing until the upload finishes.

### 2026-11-04
#### Added
- Voice calls connect directly over LAN and private VPNs (Radmin, ZeroTier, SoftEther, Hamachi) with no setup: the direct path is tried alongside STUN/TURN and the best working one is used, with STUN/TURN as the automatic fallback on web, desktop and Android. Optional `lanNetworks` setting (JSON list of CIDRs, e.g. `["26.0.0.0/8","192.168.3.0/24"]`; `config set lanNetworks ...` in the console) skips stray adapters (Docker, WSL) so a VPN call settles faster; empty by default.
- Admin Panel > Calls: new "LAN / VPN networks" field for `lanNetworks` (one CIDR per line, with examples for Radmin, Hamachi, ZeroTier) and a "How voice connects" help box explaining direct, STUN and TURN paths and how to write external server addresses.
- End-to-end checks `scripts/tour/voice-ice.mjs` (browser peers direct, forced TURN relay, lanNetworks fallback, browser to Electron, Electron remembers a maximized window) and `scripts/tour/voice-ice-android.mjs` (Android emulator to desktop peer).
- The voice quality dot's tooltip now says how the audio travels (direct LAN/VPN, via NAT/STUN, or relayed/TURN); the desktop client also lists this machine's network adapters there.

#### Changed
- README.md shortened to the essentials: it points to the website and wiki, and states clearly that the runtimes (Node, PHP, Electron, node_modules, APKs) are only in the Releases, with the steps to run from source. The server's PHP-unavailable log line now says how to get PHP.
- Android app 3.16 and a rebuilt desktop client (voice ICE and window-state changes). The wiki (EN and HU) documents the connection paths, the `lanNetworks` setting and the desktop window memory.

#### Fixed
- Desktop client: with "start minimized" set and a remembered maximized window, the window showed up maximized at launch instead of going to the tray / taskbar. The maximize is now applied only when the window is first brought back (tray click, double-click).
- Voice: ICE candidates that arrived before the offer/answer were silently dropped, which could leave a call without audio; they are now held and applied. A dropped connection is retried with an ICE restart (up to 3 times) before the peer is closed, instead of closing at once.
- Desktop client remembers a maximized window: closing it maximized now starts it maximized again instead of in the smaller default size. The normal (un-maximized) size is kept for when you restore it.

### 2026-11-03
#### Added
- Mobile page and Android app work without a connection after a first visit: the server detail (channels, roles, members) of the last 8 servers you opened is kept too, so their chats open offline with the cached messages. Starting the app no longer waits on the language list when the network is dead (2 second limit).
- Mobile page and Android app: the newest messages of the last 8 chats you opened are kept on the device and shown at once when you open the chat again, then replaced by the fresh page (the cached copy is removed if you lost access). Encrypted conversations are never stored. Signing out or an expired session clears it.
- Encryption library (libsodium) is now loaded only when encryption is first used instead of at every page start, so the web and mobile pages start faster.
- Faster start on the mobile page and the Android app, especially on mobile networks: (1) a service worker (`web/sw.js`) answers static files (scripts, styles, fonts, language files, icons, emoji) from a cache and refreshes them in the background; API calls, the websocket and private attachments are never cached; it needs https (or localhost), so plain-http servers skip it. (2) The session check, all lists and the language files are now requested together instead of one after another. (3) The last known servers, conversations, friends and settings are kept on the device and drawn at once on the next launch, then replaced with fresh data; going offline keeps the cached view, and signing out or an expired session deletes it. Messages are not cached yet.
- Mute and unmute from the right-click menu: right-click a channel in the sidebar for Mute Channel (15 min to forever) / Unmute Channel, with a bell icon and the time left; muted channels show a small muted bell. The server menu's Mute / Unmute Server items got the same icons.
- Server error messages (wrong password, invalid invite, permissions, limits and more, about 330 of them) are now translated: the app maps each server message to the chosen language through a new `apiErrors` section in `lang/*.json` (English and Hungarian); unknown messages still show as sent. Covers web, desktop and Android.
- Android: the app icon, adaptive/themed icon and notification icon are now the ghost.
- Android: loading screen. A local splash (ghost, "MeshCrowd - Loading <server name>" and the 3D ring loader from the desktop client) shows at once while the server answers, instead of a gray screen; the same loader is shown while the page starts. A system splash with the ghost covers cold start.
- Site settings: upload a picture as the Site's icon (or remove it), switch the icon background off and pick its color. A Site without a picture shows the globe, on the chosen color if one is set.
- Server icon background: in Server Settings > Overview you can switch the plate behind the server icon off (transparent icons then show alone, also on hover and when selected) and pick its color. A server without an icon always shows its initials on the plate, in the chosen color. Existing servers keep their current look (background on). Works on web, desktop and Android.
- Calls (STUN/TURN) with a dynamic public IP: Admin Panel > Calls can re-read the WAN address on a schedule (default every 5 minutes) from the router via UPnP, from a STUN server you name, or from a URL you name, so no third party is needed. When it changes, the new address is stored in `externalIp`, the old one kept as `previousIp`, and the built-in server restarts; private/CGNAT results are rejected. New `turn.autoIp*` settings, a "Save and check now" button and a status line.
- Devices (settings > Devices, Android You tab): lists every browser and app signed in to your account (device, IP, last active, signed in) and lets you sign any of them out, or all others; the revoked device is logged out and its live connection closed at once.
- Admin Panel > Servers: every server with owner, members and creation date; delete now (type the name to confirm) or schedule a timed deletion in hours or days, cancellable until it runs. A background worker executes due deletions.
- "Remove Custom Status" item in the avatar status menu (web, desktop and Android), shown while a custom status is set.
- Devices re-sync everything after a connection drop, so changes made while offline show up without pressing the refresh button.
- Wiki (EN/HU): documented devices, the admin Servers tab, removing a custom status and automatic device sync.
- Invite dialog and Android "Copy invite code": when a server has a vanity link, you can pick which one to share (vanity preselected) or the random code.
- Avatar background color picker beside the "Show avatar background color" checkbox (web, desktop and Android); the color is per user and shown to everyone.
- "View as a stranger" button in the profile editor and in the profile popup "..." menu (web, desktop and Android): shows your profile exactly as a non-friend sees it, without private fields.
- Admin Panel: bio editing in Edit user (moderation), and a Presence column showing whether each user is online right now (also for invisible users, visible only there).
- Custom status emoji badge on avatars in the members list, DM list, friends list and the user bar; the full custom status text now appears in the friends list and the user bar (Android friends list and profile too).
- Pin button dot: a new pin by someone else puts a dot on the pin button (and the Android conversation info button) until you open the pinned list; remembered per user on the server.
- Mutual servers in the full profile popup now show their server icons.
- Live sync between devices and users, without reloading the page (web, desktop, Android): friend requests cancelled, declined or removed, accepting or blocking on another device, and your own settings changed on another device (theme, sidebar width, server folders, notification levels, DM pins, nicknames/notes, bookmarks) now update in place; a language change on another device shows a "reload to apply" notice. Only the affected parts redraw, so scroll, drafts and open panels are kept. Blocking and unblocking stay invisible to the other person.
- "Refresh my other devices" button (settings > My Account, Android You tab) asks your other signed-in devices to re-read their lists and settings; devices also quietly re-sync when the window returns to the foreground after a minute.
- Bios are limited to 200 characters (was 500; Android was 190): live counter beside the Bio label in the profile editors (web, desktop, Android) and in the admin Edit user dialog; existing longer bios are shortened once when the server starts, and the server clips on every save.
- Unread threads: a dot on the Threads button of a channel while a thread has messages from others you have not read, and on each unread thread in the threads list (web, desktop and Android); opening a thread clears it, and it is remembered per user on the server (on Android the chat header button follows new threads and pins live). Threads now also keep a read position, so a thread you are viewing never lights up.
- Profile card: the mutual servers line now ends with small server icons (initials when a server has no icon, up to 8 plus a "+N" counter); hover shows the server name and a click opens that server.
- Desktop client tray: with unread items the whole tray icon fades (350 ms each way) between the normal ghost and a full-size colored disc showing the count (9+ above nine), with a dark outline for contrast; it returns to the normal icon once everything is read. Portable client in `Client/` rebuilt with this.
- Making a channel private or changing its permission overrides now hides or shows it for affected members immediately; custom emoji, stickers, kicks and bans were checked and already update live.

#### Fixed (console QA findings from 2026-11-01)
- Over SSH, `ban`, `account disable`, `account delete` and removing your own console permission are refused for your own account, and nobody but the local console can remove the last enabled account that has console access.
- Local-only commands (`account roleperm`, `backup restore`, `ssh ...`) refused over SSH now say "only available in the local server console"; unknown commands still get a "did you mean" hint, never a hidden command.
- Console command audit lines (bans, unbans, IP bans, announcements, config changes, backups) are written at warn so they survive `logging.level warn`; read-only commands are not audited, `config set` logs the key and values and masks only secret keys.
- SSH clients that offer both password and keyboard-interactive no longer count one wrong password twice towards the lockout.
- `ipban` no longer stores `--yes` as the reason; `backup delete` validates the name before asking; pressing `q` in `stats watch` and `log tail` no longer echoes onto the prompt.
- Android (`/m/`): the channel unread marker and the Servers-tab badge now update live.
- The unread line and "N new messages" ribbon now clear by themselves when the whole backlog is already on screen.

#### Changed
- Direct messages can now be deleted: "Delete Conversation" (web, desktop, Android) removes a 1:1 for you. The other person is told the conversation was closed and asked whether to delete it too (Cancel keeps the history as a read-only archive; the prompt also reappears as a banner), and sending into a closed conversation is refused. Once both sides delete, the history is wiped, so messaging again starts a fresh conversation (it can be unencrypted again). "Close Conversation" still only hides it.
- Invisible mode: no typing indicator, read receipts ("Seen") stop advancing while invisible and stay hidden afterwards, no custom status shown, cannot be rung by DM calls, and cannot join any voice or stage channel or DM call (switching to invisible leaves the current call). Messages still arrive normally. Admin Panel still shows real online state.
- The global notification bell in the top bar and the Android Notifications tab now use an inbox icon, so it no longer looks like the per-channel notification settings bell.
- Clicking the MeshCrowd logo at the top of the server rail (web and desktop) selects the Friends tab; the empty "no conversation selected" page is gone everywhere (also on startup and after leaving a server or group).
- Profile edits (name, avatar, avatar background, banner, card, status) now reach other users and your own other devices live; already rendered messages update in place without a re-render, so scroll position and drafts stay put. DM partners also receive profile updates.

### 2026-11-01
#### Added
- Admin console: a text interface in the server window (no login, local) and optionally over SSH (`ssh.enabled`, localhost:2222 by default, own host key, password plus TOTP, lockout and rate limits). `help` lists the commands.
- Console commands: `account` (list, info, create, passwd, delete, disable, enable, roles, grant, revoke), `ban`/`unban`/`kick`, `ipban`/`ipunban`, `config` (list, get, set, reset, path, with validation), `backup` (create, list, delete, verify, keep, auto, restore), `server stop|restart|cancel` with countdown, `status`, `list`, `stats` (and `stats watch`), `announce`, `log` (tail, show, level, files), `ssh status|kick`.
- Site permission **Manage Console** (SSH console access; the Owner has it, Site Administrator alone does not).
- Backups: zip archives in `data/backups/` with database snapshot, config and small media, manifest hashes, `backup.keep` retention, daily schedule and pre-restore copies. Restore is local-only and restarts the server.
- Leveled logging (`debug`/`info`/`warn`/`error`) to `data/logs/` with daily files, size rotation and age pruning (`logging.level`, `logging.keepDays`, `logging.maxFileMb`); events logged: logins, failed logins and 2FA failures with IP, registration, password changes, admin account and role actions, bans and autobans, console commands, startup banner, federation worker errors. Passwords, tokens, keys and message content are never logged.
- Wiki and docs: console, SSH (PuTTY steps), backups and logging in Administration (EN/HU), `ssh`, `backup` and `logging` keys in Configuration.

#### Changed
- Site Administrators without MANAGE_CONSOLE can no longer edit, disable or reset users who hold the Owner role, or edit the Owner role itself (the Admin Panel shows the 403 message).
- Upgraded installs: the one-time migration now finds the first account's Owner role by how it was created and gives it every site permission, including MANAGE_CONSOLE (older Owner roles lacked later flags). `account roleperm <role> +console|-console` in the server window repairs any other case.
- Inline secrets typed after `account create`, `account passwd` and `config set <secret key>` are no longer kept in the console's command history.
- `start-server.bat` closes the window after a deliberate stop (exit code 0) and keeps the pause for failures.
- `start-server.bat` and `start-server.sh` run a supervisor loop so `server restart` brings the server back (exit code 42); `npm start` does the same.
- Shutdown is ordered with per-component timeouts and a watchdog; signals during a countdown take effect immediately.
- Federation heartbeat and outbox worker errors go to the log files instead of only the console.

#### Known issues
- Not yet verified by hand: public-key login over SSH, the local terminal console, and the `start-server.bat` restart loop on Windows (supervisor restart was verified over SSH). TOTP over SSH is covered by tests.
- Open decision: SSH login for accounts with strengthened (split) sign-in sends the plaintext password inside the encrypted SSH channel; a separate console-only password is the alternative.

### 2026-10-31
#### Build
- Android APK 3.14 (versionCode 17) built (AndroidReleases/MeshCrowd-3.14.apk); portable desktop client rebuilt from electron/ (package version 0.9.0, no change to the shipped files).

#### Added
- Profile pictures with transparent parts no longer show the avatar background color behind them (web, desktop and Android, everywhere avatars appear); a new "Show avatar background color" checkbox beside the avatar in the profile editor turns the colored circle back on (default off, live preview, synced to other users); avatars without an uploaded picture keep the colored initial circle.
- Shared whiteboard for stage channels and server voice channels (web, desktop and Android): a panel with a pen (black, white, red, orange, yellow, green, blue, purple), three line widths, an eraser and clear-all, drawn with mouse, touch or stylus and scaled to any screen size. Stage: speakers (and Manage Channels holders) draw, the audience watches and the board is open by default; voice channel: every participant can draw and a board opens by itself when someone draws. Everyone in the call sees strokes live, late joiners get the current board, and a button in the call controls hides or shows it just for you. Clear-all is for Manage Channels holders (and stage speakers). Strokes travel as small throttled websocket batches that the server validates (palette and width whitelist, coordinates 0..1, size, rate and permission limits) and keeps in memory only (at most 400 strokes), dropped when the last participant leaves. New pure modules server/lib/whiteboard.js and web/js/whiteboardMath.mjs with unit tests.
- Crop editor for profile picture, profile header and profile background (web, desktop and Android profile picture): picking an image opens a crop window with a draggable frame, resize handles, a zoom slider, a "Keep aspect ratio" toggle (on by default, matching the avatar circle, the 340x110 header and the card body; off for a free crop), arrow-key nudging (Shift+arrows resize, Enter applies, Esc cancels) and a live preview of exactly what the card will show. The cropped picture is scaled down (avatar 512px, header and card 680px wide at most), keeps PNG transparency and is uploaded through the usual endpoints so the server limits still apply; for a GIF there is a "Keep original (animated)" button because cropping flattens the animation. New dependency-free pure module web/js/cropMath.mjs with unit tests; the auto-refocus helper now only considers the topmost dialog so it cannot steal focus from the editor.
- Notification when someone pins a message: everyone who can see it (channel, thread or DM) except the pinner gets "<user> pinned a message in #channel" in the bell panel, the desktop tray list, system notifications and the Android background check; only members who get all messages from that channel/DM are notified (mentions-only and muted ones, and ignored users, are skipped). Clicking it jumps to the pinned message. Re-pinning or unpinning is silent.
- Notification when a thread is started from a message: the author of that message (not the starter, and not when starting a thread on your own message) gets "<user> started a thread on your message" with a link that opens the thread, through the same bell, tray, system and Android delivery; muted channels and ignored users are respected.
- Setting "Always show the new-messages line" (Settings > Appearance on web/desktop/Android, plus a row in the Android You tab; stored per user with the other unread prefs). Off by default: the red line, the "N new messages since" ribbon and its jump button now appear only for messages that arrived while this device had no connection. On restores the old behavior (any unread message).
- Forums: posts can now be edited (title and opening message, author only) and deleted (author, members with Manage Messages, or site staff with Delete Any Message). Desktop/web: edit and delete buttons in the post pane and the post header; Android/mobile: a "..." menu in the post header. Audit log records deletions; other viewers see the change live.
- The ghost logo (Home) at the top of the server rail now shows an unread pill and a count of conversations with unread DMs, clearing as they are read (web and desktop; Android already shows the count on the Messages tab).

- Stickers in direct messages and group chats (web, desktop and Android): the sticker button now sits next to the emoji button in every composer, including threads and forum posts on Android. In a DM you can use the stickers of every server you are a member of (the picker groups them by server); server-side the same rule applies, so a sticker from a server you have left is refused. In end-to-end encrypted DMs the sticker reference travels inside the encrypted message (the server never sees which sticker was sent, only the ordinary image fetch happens); a federated DM delivers the sticker as an image attachment. Stickers show in message lists, reply quotes, forwards, search results, pins, bookmarks, DM previews ("Sent a sticker"), in-app/desktop/system notifications and the Android background notifications. A sticker message keeps its sticker when its text is edited (the text may be emptied). Not available in federated (remote-server) channels, which cannot carry them.

#### Fixed
- Desktop: notifications no longer linger in the tray after you have read the messages. The tray "Recent" list and the system pop-ups for a channel/DM/friend request are dismissed as soon as it is no longer unread (read in the app or on another device), when you open it with the window focused, and the whole list is cleared when the window gains focus with nothing unread; no need to open the tray menu to clear them. Android: opening the app clears the message notifications from the notification shade.
- Desktop: the unread tray icon is now much easier to see, with a badge over half the icon's height (was about a third), larger digits and a white outline; the normal icon is unchanged.
- `#channel` in messages now links to the channel on web, desktop and Android: names are matched case-insensitively against the channels you can see in that server, including names with accents or spaces (previously only ASCII words), unknown names stay plain text, the link has a hover/screen-reader label and works with the keyboard, and on Android tapping it opens the channel (voice, forum and notes channels open their own screens).
- The private-message unread badge no longer sticks: reading a DM on another device now clears it here too, a closed (hidden) conversation no longer keeps the tray/favicon/tab badge on, reconnecting refreshes the read markers, and on Android your own sent messages and a deleted newest message no longer leave a DM looking unread.
- The message input now keeps focus after sending (Enter or the send button), after picking an emoji, sticker or reaction, after closing the pickers, after finishing an edit and after saving a note, in channels, DMs, threads, forum posts and notes on web, desktop and Android. Focus is not taken from another text field or an open dialog.
- App-wide: a shared handler (web/js/autoRefocus.js, also on Android) hands focus back to whatever text field you were typing in after Enter or a send/save/post-style button next to it, even when the screen re-rendered the field (search boxes, quick replies, inline rename/edit inputs, modal forms that stay open).
- The red "new messages" line and ribbon no longer appear for messages that arrive while you are viewing the channel, thread or DM (they used to pop up whenever the read marker was older than the new message).
- The red line and ribbon now disappear as soon as you scroll to the bottom of the new messages, on web, desktop and Android, instead of lingering until you leave.
- Forums: a post's reply count now updates live for everyone when a reply is deleted, and a newly created post no longer shows a count of 2 to other viewers.
- "<user> is typing..." now shows in threads and forum posts on web, desktop and Android (the server previously dropped typing events for threads, and Android never sent them).

#### Changed
- Auto-ban no longer fires after a few quick page refreshes. Flood protection now counts only dynamic requests from visitors who are not signed in (script, style, image, upload, vendor and language files, signed-in users, private/loopback and allowlisted addresses never count), scanner-style probes (/wp-login.php, /.env, *.php ...) are counted separately, and automatic ban lengths start short and double for each earlier auto-ban of the same address within 24 h (cap 7 days). Defaults: flood 900 -> 1500 requests per 10 s, first ban 15 -> 5 min, rate-limit violations 20 -> 50 per 5 min, failed-sign-in ban 60 -> 15 min (still 30 failures per 10 min), new scanner limit 10 per 5 min. Settings still holding the old defaults follow the new ones; custom values are kept. Security Center shows the new scanner limit.
- Noise suppression: the RNNoise module (~4.8 MB) is now preloaded when the app opens (if the setting is on) and when the setting is switched on, instead of at the first call join.

### 2026-10-30
#### Fixed
- Android/mobile web: opening a server channel via "last chat" start view, a deep link or an invite now switches the underlying tab to Servers, so Back returns to the server's channel list instead of Messages.

#### Changed
- Profile popover: Message, Add friend and (own profile) Edit profile moved into the "..." menu; the action buttons are gone. The quick-message input stays when the user allows DMs. The menu opens beside the card instead of over it, and the card no longer has a gray strip at the bottom. The mobile profile sheet got the same treatment: actions moved into a "..." menu, with a quick-message input when DMs are allowed. Your own sheet has a "..." menu with Edit profile (shared with the You tab).

#### Added
- "Report" entry for users in the member list right-click menu, friend rows, DM rows (desktop) and the mobile profile sheet; previously only message menus and the profile card's "..." menu had it.
- Registration mode in `data/config.json` (`registrationMode`): `open` (default), `invite` (new accounts need a valid server or channel invite link/code) or `closed`. The first account on an empty instance is always allowed.
- Admin Panel > Overview: "Registration" setting (site admins), applied immediately without a restart.
- Sign-in screen on web, Electron and Android: invite field in invite mode (prefilled from `#invite=` links, accepts pasted links), notice instead of the Register link in closed mode.
- English and Hungarian strings for the above.
- Desktop/web profile card is now a Discord-style popover anchored next to the clicked name/member instead of a centered modal.
- Clicking your own name opens your own card with an "Edit Profile" button (opens account settings) instead of jumping straight into settings.
- Profile card: quick-message input (Enter opens the DM and sends the message), shown only when the user can be messaged (friends, or their DM privacy and per-server settings allow it). `GET /api/users/:id` now returns `canMessage`.

#### Fixed
- Chat: in a narrow chat column the message hover toolbar covered the author name, making the profile unopenable; it now sits above the row there.
- Android/mobile voice call tiles: avatar overflowed its 80px wrapper, so the speaking ring was shifted up-left and the avatar covered the status dot and volume strip.

### 2026-10-29
#### Added
- Chat: unread banner with jump and mark-as-read, web and mobile (Android 3.13).

#### Fixed
- Slash command popup renders above poll options.

### 2026-10-28
#### Added
- Configurable message length cap (`maxMessageChars`, default 15000); over-limit text is offered as a `.txt`/`.md` attachment (up to 300 KB), web and mobile.
- Sticker pickers search by description as well as name; animated stickers play on hover only, with a cap on concurrent animations.
- Message paging with a bounded window and scrollable jump views, web and mobile.

#### Fixed
- Double-post of messages over 4000 characters; over-limit sends blocked client-side.
- Stuck unread badge after deleting the newest message; own messages never count as unread.
- Composer buttons stack under the text for tall drafts.
- Single emoji picker button in the role editor.
- Hungarian wording (onboarding and others).
