---
title: Servers, channels and roles
desc: Channel types, categories, the permission system, channel overrides, role icons and private Notes.
group: Using MeshCrowd
order: 2
---

## Servers

A **server** is a community: members, channels, roles and settings. People join by invite code, by a direct invite from someone's profile card, or from the public server directory. A server can be **private** (invite only) or **public** (listed in discovery, optionally auto-join). Auto-join adds every newly registered account to the server, so only [site staff with the permission](administration.html#auto-join-servers) can turn it on.

Open **Server Settings** from the server name at the top of the channel list.

The server **icon** is set under **Overview**. An icon with transparent parts normally sits on a colored plate; untick **Show icon background** to show the icon alone, or pick the plate's color. A server without an icon always shows its initials on the plate, in the color you choose.

![Server Settings, Overview](../assets/img/settings-overview.jpg)

### Invite links

Every invite code also works as a link: `https://your-server:8443/i/<code>`. It opens a small page with the server's name and icon (and its member count when the server is public), a **Join in browser** button, an **Open in app** button and the download links the server owner has set. Opening the page never uses up an invite, and joining always asks for confirmation first.

- **Copy link** sits next to **Copy** in the invite window and in **Server Settings, Invites** (for every invite and for the vanity link).
- **Join in browser** signs you in or lets you register first, then asks "Join this server?".
- **Open in app** uses an `mcr://your-server:8443/<code>` address. The Windows desktop app and the Android app open it, ask before switching to a different server and ask again before joining. See [Desktop app](clients.html#desktop-app-windows) and [Android app](android.html).
- The old way still works: paste the code into **Add Server, Join with invite**. Channel invites and `code@domain` invites from federated servers work as links too.

## Channel types

| Type | What it is |
|---|---|
| Public text | Anyone with the right to view the server can read and write |
| Private text | Visible only to members a role or override lets in |
| Announcement | A channel people can read but only managers can post in |
| Read-only | Like announcement, for rules and information |
| Voice | A voice room with camera and screen sharing |
| Stage | A voice room split into speakers and audience |
| Forum | A channel made of threaded posts |
Create channels with the **+** next to **Channels** and organize them into **categories** by dragging. A channel can have an icon, a topic and **slowmode**. A text channel can also be marked **age-restricted**; see [Moderation and safety](moderation.html).

Text channels also have **Show who has seen messages**, off by default; see [Seen by](messaging.html#seen-by).

## Channel protection

The **server owner** can protect channels that hold sensitive information: edit the channel and use the **Protection** section. No role, not even Administrator, can change these switches, and the instance admin cannot either unless they own the server. They apply to every member, the owner included. They exist for text, announcement, read-only and forum channels, not for voice, stage or direct messages. A shield marks protected channels in the channel list.

![The Protection section of the channel settings](../assets/img/channel-protection.png)

| Switch | What it does |
|---|---|
| Block screenshots and screen recording | Android and PC apps. On Android the recent-apps preview is blank too. Your own screen share does not show the channel either. Older app versions cannot open it |
| Hide notification text | Notifications and reminders show the sender and channel, not the text or attachments |
| Block copying and forwarding | No text selection, copying, forwarding or saving to notes |
| Block attachment download | No download or save for images, video and audio. They can still be viewed |
| Also block files that can't be previewed | Needs the switch above. Documents, archives and other files can then not be opened at all |
| Hide content outside the channel | Left out of server-wide search, bookmarks and the activity list. Searching inside the channel still works |
| Username watermark | The viewer's username, date and time are drawn over the channel |
| Block browser access | The channel opens only in the Android and PC apps |

::: note A deterrent, not a guarantee
A second camera, a modified or rooted app, or the person running the server gets around these switches, and the browser ones can be bypassed. Block screenshots alone does not stop a browser: turn on Block browser access as well. Linux has no screenshot blocking and macOS does not stop every capture tool. Bots, webhooks and AI integrations in the channel can still read it, and an AI bot may send what it reads to an external provider.
:::

::: note Voice quality is fixed at creation
Voice and stage channels get a quality preset when they are created (Mobile, Low, Medium, High or HD Music). To change it, delete the channel and create a new one.
:::

## Roles and permissions

Roles are sets of permission flags. Everyone has the built-in **@everyone** role, and you can create as many more as you like. A member's permissions are the union of their roles.

![The Roles tab](../assets/img/settings-roles.jpg)

| Permission | Allows |
|---|---|
| View Channel, Send Messages, Attach Files | Basic reading, writing and uploading |
| Manage Messages | Delete and pin other people's messages |
| Edit Messages | Edit other people's messages; the message then shows "(edited by Name)". Not part of Manage Messages, grant it separately. Server administrators and the owner always have it |
| Manage Channels | Create, edit and delete channels, categories and channel webhooks |
| Manage Roles | Create roles and assign them |
| Manage Server | Rename the server, invites, onboarding, AutoMod, templates, insights |
| Kick Members, Ban Members | Remove people |
| Moderate Members | Time people out, set slowmode, mute in voice |
| Create Invite, Change Nickname, Manage Nicknames | Invites and display names |
| View Audit Log | Read the log of moderator actions |
| Prune Content | Delete old history in this server |
| Manage Bots | Create and edit this server's bots |
| Create Checklists | Post [checklists](messaging.html) in public channels |
| Own Name Style | Show your own name color and effect in this server, over role colors. Off by default and not included in Administrator |
| Administrator | Everything |

**Nobody can grant a permission they do not hold themselves.** The owner always has every permission, and the server enforces this rule rather than the interface.

### Role colors and icons

Each role has a color, an optional animated **name effect** (the same effects and color stops as personal name effects: members whose top colored role has one get it on their name in that server) and a **role icon**: an emoji or an uploaded image. The icon of a member's highest role that has one is shown next to their name in chat and in the member list. A per-member **name color** override beats the role color.

Members' personal name colors and effects stay hidden until you switch on **Own Name Style** for @everyone or for a role. The server owner always shows theirs.

### Channel overrides

Open a channel's settings to allow or deny permissions for a role or a single member in just that channel. A deny on a channel beats a grant from a role.

## Notes

Every user has one private **Notes** space, pinned at the top of each server's channel list and of the direct messages column (desktop, browser and phone). It holds text and up to five attachments per note, and it is the same notebook wherever you open it from. Everything is encrypted in the browser with a key derived from your Passport, so the database and the admins cannot read it. Notes cannot be searched or forwarded, and losing your Passport means losing your notes. A note can also hold a [checklist](messaging.html), stored inside the encrypted note. Note text can be selected and copied, and right-clicking any message offers **Save to Notes** (desktop). Attaching a large file shows an encrypting step and then an upload progress bar in the draft; Save waits until the upload has finished.

Site administrators can turn Notes off for the whole instance (**Admin, Overview**); stored notes are kept. They can also delete all notes of one user (**Admin, Users, Edit User**), without being able to read them. Older servers had Notes channels: their content is merged into your Notes at the first start of the new version and the channels are removed.

Notes are also tied to the server address. Read [Changing the server address](configuration.html#changing-the-server-address) before you move a server to another domain or port.

![Right-click a message and choose Save to Notes](../assets/img/msg-menu-notes.jpg)

### Notes storage limit

Each person has **one storage limit** for their Notes, 2 GB by default. Note text and attached files both count.

A bar at the top of Notes shows how much you use. It turns orange from 90% and red when the storage is full. A file that does not fit is refused before it is uploaded. When you are at the limit you cannot add notes or files or make a note larger, but you can still read, shorten and delete.

Click the bar to open **Notes storage**: it shows the space used and has **Delete all**.

Administrators can change the limit for a single person, see [Administration](administration.html#notes-storage).

## Server rail and folders

Your server rail is personal: drag servers into **folders** with their own icon and color. Mute a server or a channel, or limit notifications to mentions, from the right-click menu. On a phone the same menus open with a **long press** on a server, folder, channel or category, including channel settings and icon, permissions, ordering and delete, for people with the permission.

## Welcome screen and events

The welcome screen lists highlighted channels for new members. **Scheduled events** have a name, description, location, start and end, and RSVP tracking.

## Next

- Put the rules in front of newcomers with [Community tools](community-tools.html).
- Keep order with [Moderation and safety](moderation.html).

## Emoji, stickers and sounds

In **Server Settings** the Emoji, Stickers and Soundboard pages take one file at a time or many at once with **Bulk upload**: each file becomes an item named after its file (cleaned to letters, numbers and underscore, and made unique). Click a name to rename it in place. The **music note** button in the message box of every server channel lists the server's sounds: a click plays the sound for you, or for the whole room if you are in a voice call on that server. Outside a call, in a server channel or thread, a click posts the sound as a **sound message** with a play button that anyone can click.

On top of these, every server and direct message offers the instance's [shared items](administration.html), listed under **Shared** in the pickers. Direct messages have the sticker and music note buttons too.
