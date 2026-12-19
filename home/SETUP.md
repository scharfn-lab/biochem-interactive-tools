# Setting up the kitchen dashboard

The dashboard's code is public, at `https://scharfn-lab.github.io/biochem-interactive-tools/home/`. Your household data lives in a **private** repo that only your token can read.

> This guide grows with each build phase. Coming later: the calendar secrets, the Windows launch shortcut and touch-keyboard tips.

## 1. Create the private data repo (once)

1. On github.com, click **+ → New repository**.
2. Owner: `scharfn-lab`. Name: `home-dashboard-data`. Choose **Private**. Don't add a README, .gitignore or license (it must start empty).
3. Click **Create repository**. Claude Code then pushes the starting files to it.

## 2. Create the token (once per laptop)

1. Go to **github.com → your avatar → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. **Token name:** `kitchen dashboard`. **Expiration:** up to 1 year. Put a reminder in your calendar to renew it.
3. **Resource owner:** the account that owns the data repo.
4. **Repository access:** *Only select repositories* → `home-dashboard-data`. Don't select any other repo.
5. **Permissions → Repository permissions → Contents: Read and write.** Leave everything else at *No access* (Metadata: Read-only is added automatically).
6. Click **Generate token** and copy it. It starts with `github_pat_`.

## 3. Connect the laptop

1. Open the dashboard. It opens on **Settings → Welcome! Connect your data**.
2. Paste the token, check that the repo says `scharfn-lab/home-dashboard-data`, and give the device a name (`laptop`). That name appears in commit messages.
3. Tap **Connect**. The dashboard checks that it can reach the repo and that the repo is private, then starts syncing.

The token is stored in this laptop's browser storage only. It is never sent anywhere except GitHub's API, never shown again, and never written into the code or a commit. To remove it, use **Settings → Disconnect…**. If the token is ever exposed, delete it on GitHub (same page as step 2) and make a new one.

## 4. Calendar

The data repo refreshes `data/calendar.json` from your calendar every 15 minutes with a GitHub Action. The dashboard only reads it, so add and change events in Google Calendar (or Outlook) as usual.

**Google Calendar** (required)
1. On a computer, open Google Calendar → the gear → **Settings**. Under **Settings for my calendars** on the left, pick the calendar to show.
2. Scroll to **Integrate calendar** and copy **Secret address in iCal format** (ends in `basic.ics`). Treat it like a password: anyone with it can read that calendar. Don't paste it into chats, notes or commits. If it ever leaks, use **Reset** there and update the secret below.
3. On GitHub, open the private `home-dashboard-data` repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Name: `GCAL_ICS_URL`. Secret: paste the address. Save.

**Outlook** (optional)
1. In Outlook on the web: **Settings** → **Calendar** → **Shared calendars** → **Publish a calendar**. Choose the calendar and **Can view all details**, then **Publish**, and copy the **ICS** link.
2. Add it as a second secret named `OUTLOOK_ICS_URL`.

**First run:** in the data repo, open **Actions** → **Refresh calendar** → **Run workflow**. After about a minute the dashboard's Calendar tab and Home's Today card show your events. After that it runs by itself every 15 minutes (GitHub sometimes starts scheduled runs a few minutes late).

To show several Google calendars (a shared family one, say), the simplest route is to put the events you want on one calendar. Only one Google address is read.

## Editing from your phones

Open the `home-dashboard-data` repo in Claude Code and ask in plain English: "add oat milk to groceries", "put tacos on Thursday's dinner". The repo's `CLAUDE.md` teaches Claude the file formats. The laptop picks up changes within a minute, or right away when you tap the sync pill at the top.

## The on-screen (touch) keyboard

Windows only shows the touch keyboard automatically when no physical keyboard is attached. On a laptop with its keyboard attached, it never pops up by itself. To make it appear whenever you tap a text box:

1. Open **Settings → Time & language → Typing → Touch keyboard**.
2. Set **Show the touch keyboard** to **Always** (on some versions: *When no keyboard attached* → change to *Always*).
3. Optional: right-click the taskbar → **Taskbar settings → System tray icons → Touch keyboard → Always**. That adds a keyboard button next to the clock, so you can open it by hand at any time.

After that, tapping any text box on the dashboard opens the keyboard. The dashboard moves the box you're typing in above the keyboard, and edit windows shrink to fit the space above it.
