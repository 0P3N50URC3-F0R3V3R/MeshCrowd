---
title: Profiles, status and themes
desc: Your profile card, presence and custom status, notification sounds, themes, layout and language.
group: Using MeshCrowd
order: 5
---

## Your profile

Open **Settings** from the gear in the bottom left. You can set an avatar, a banner image or color, a bio and a display name. The bio editor has bold, italic, color and **emoji** buttons. A profile card pops up next to a name or member when someone clicks it. Clicking your own name shows your own card with an **Edit Profile** button. On someone else's card there is a **Message** button, and a quick-message field when they can be messaged (a friend, or their privacy settings allow it): type, press Enter, and the message is sent in your existing conversation with them, or a new one if you have none yet.

![A profile card](../assets/img/profile.jpg)

Privacy settings decide who can send you direct messages and who can see your profile card. You can also choose whether you appear in the discovery directory.

## Presence and custom status

Choose **Online**, **Idle**, **Do not disturb** or **Invisible**, and add a custom status with an emoji and text. Open the status menu from your avatar: **Custom Status** edits it and **Remove Custom Status** (shown while one is set) clears it in one click. The slash command `/afk` sets idle with a message. **Auto away**: under **Settings, Status** (on a phone: **You, Set status, Auto away**) set a number of seconds (minutes on a phone) of inactivity after which your status switches to Idle by itself; activity switches it back to Online. 0 turns it off. Only the automatic switch is undone; a status you chose yourself is never changed. What reaches you in each status is set in the notification grid, see [Notifications](messaging.html#notifications).

![Settings > Status, with Auto away](../assets/img/status-autoaway.jpg)

## Themes

Every member picks their own look under **Settings, Appearance**. Start with a preset and adjust the colors (every color label has a tooltip that says what it colors), or build your own:

- **Visual editor**: the **Open visual editor** button shows a dummy chat window (rail, sidebar, messages, popover, message box) that updates while you pick colors, gradients and the font. Click a part of the preview to jump to its color. Nothing is saved until you press **Apply theme**; the plain pickers below still work as before.

![The visual theme editor](../assets/img/theme-editor.jpg)

- **Presets**: MeshCrowd Dark, MeshCrowd Light, Midnight Purple, Forest, Sunset, High Contrast, Aurora, Ocean Deep, Ember, Rose Dusk, Dusk Horizon, Synthwave, Graphite, Nord Frost, Matrix, Mint Light, Sky Light and Parchment.
- **Colors** for the brand, the rail, the sidebar, the chat background and the text.
- **Fonts**: default, serif, monospace and a few more.
- **Chat font and text size** (accessibility): a separate font (system fonts such as Arial, Tahoma, Calibri, Times New Roman) and a size from 12 to 28 px that change only the message text and the message box, never the rest of the interface.
- An optional **background gradient** (start, end and angle) behind the sidebar, chat and member list.
- **Copy CSS** exports your theme as a snippet that someone else can import.

![Midnight Purple theme](../assets/img/theme-purple.jpg)

Themes are validated to be plain colors and a font choice. They never carry arbitrary CSS, so a shared theme cannot load external resources.

![Chat font and chat text size in Appearance](../assets/img/appearance-chatfont.jpg)

## Layout

Drag the edges of the channel list and the member list to resize them; the sizes are saved with your account. The server rail can be arranged with folders. On the phone layout of a wide screen, a hamburger button at the top left of the channel pane hides or shows the server list, and the choice is remembered. Animated avatars (GIF, APNG, WebP) stay on their first frame in chat, member lists and voice rooms and only move in the profile panel and the profile editor.

## When you open MeshCrowd

Under **Settings, Appearance** choose what the app shows at start, on desktop and phone:

- **Go to Home** (default): friends and direct messages.
- **Resume where I left off**: the last place you used.
- **Go to Servers**: your servers instead of direct messages. The desktop opens the server you used last, or the first one in the server rail; the phone opens its **Servers** tab.

The phone also has its own **Open on start** setting under the **You** tab. A pick made there wins on that phone until you change the choice above on the same phone.

## Unread messages

When you open a channel or DM that has messages which arrived while this device was offline, a red line with the date and a **New** badge marks the first unread message, and the view jumps there instead of to the bottom. On a phone, the time the app spends in the background counts as offline, and a chat you left open gets the line when you come back. The line stays until you scroll to the bottom yourself or leave the chat, and is gone the next time you open it. Five settings under **Settings, Appearance** tune it:

- **The "new messages" line**: show or hide it.
- **Always show the new-messages line**: only for messages that arrived while you were offline (the default), or for any unread messages.
- **When opening a chat with unread messages**: jump to the first unread message, or stay at the latest one.
- **Messages shown above the line** (0 to 50): how much context stays visible above the first unread message when you jump.
- **Messages loaded when opening a chat** (20 to 100): how many of the latest messages are fetched. If more messages than that are unread, the line sits at the top of the loaded page and you scroll up for the rest.

The settings are saved with your account, so they apply in the browser, the desktop app and the phone interface alike.

A banner at the top of the chat reads **N new messages since HH:MM** and offers **Jump** to the first unread message, **Mark as read**, or dismiss. It is there on the web client and the Android app.

## Language

The interface speaks English and Hungarian. Change it in your settings, or from the selector on the sign-in page. Administrators can add more languages from the admin panel.

## Names and nicknames

A server can give you a **nickname** that only shows there. Server admins can set a per-member name color that beats the role color.

### Your own name color and effect

In **Settings, My Account** (or **You, Profile** on the phone) pick a **name color** from the presets or with the free color picker, and optionally a **text effect**: rainbow, gradient, glow, neon, pulse, shimmer, fire or wave. A live preview shows the result. Under **Customize the effect** you can choose your own color stops (up to five: two colors give a two-color blend instead of the full rainbow) and the speed in seconds per cycle. People who prefer reduced motion see the colors without the animation.

Where it shows: your **profile card** and your names in **DMs** always use your own look. In a **server** it shows only if you are allowed to use it there: you own the server, or one of your roles (server role, @everyone or a staff rank) has **Own Name Style**. Then your color and effect win over role colors. Without it you appear with the color a moderator gave you, else with your top colored role's color and effect (see Roles in [Servers and channels](servers-channels.html)), else as a plain name.

![Name color, effect and the bio editor in My Account](../assets/img/account-effects.jpg)

## Syncing between devices

Settings follow your account automatically. Theme, layout, language, notification levels, DM preferences, folders, nicknames, friends and private channels change on all your signed-in devices within a moment, in place, without a reload. A device that was offline or in the background catches up when it reconnects or comes back to the foreground. **Refresh my other devices** in Settings is only a manual fallback.

## How settings save

Simple settings apply the moment you change them: a short "Saved" tick appears next to the field, and if the server refuses the change the field goes back to the old value and says why. This covers Privacy & Safety, Downloads and the admin Overview (registration, session lifetime, attachments, Notes). Text fields save when you leave the field or press Enter.

Settings that decide who can see or do what, or that belong together (your account and status, the server overview, welcome message, roles, call settings, security, AI and bot settings, automod, invites), keep a **Save** button. Once you change something, an **Unsaved changes** bar appears with **Save** and **Discard**, and the app asks before you close the dialog or switch tab with edits pending.
