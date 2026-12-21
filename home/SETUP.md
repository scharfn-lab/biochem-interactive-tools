# Setting up the kitchen dashboard

The dashboard's code is public, at `https://scharfn-lab.github.io/biochem-interactive-tools/home/`. Your household data lives in a **private** repo that only your token can read.

Steps 1–4 are done once. Step 5 sets up the kitchen laptop itself. The rest is reference.

**Contents:** 1. Private data repo · 2. Token · 3. Connect the laptop · 4. Calendar · 5. Set up the kitchen laptop · Editing from your phones · The touch keyboard · Everyday use · Troubleshooting · Yearly upkeep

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

## 4b. Photos (v2 page)

The v2 page's **Photos** tab shows a shared Google Photos album as a slideshow. The data repo reads the album every 6 hours with a GitHub Action and saves the photo list in `data/photos.json`. Add photos to the album from any phone and they show up at the next refresh.

1. In the Google Photos app (or photos.google.com), make an album for the kitchen, or open one you already have, and add some photos.
2. Tap **Share** (or ⋮ → **Share**) and choose **Create link** (in some versions: **Options** → turn on **Link sharing**). Copy the link. It looks like `https://photos.app.goo.gl/…`.
   Anyone who has this link can see the album, so treat it like a password. Don't paste it into chats, notes or commits.
3. On GitHub, open the private `home-dashboard-data` repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Name: `PHOTO_ALBUM_URL`. Secret: paste the link. Save.
4. **First run:** open **Actions** → **Refresh photos** → **Run workflow**. After about a minute the Photos tab fills in. After that it runs by itself every 6 hours. Run it by hand any time you want new photos sooner.

This reads the album's public share page, because Google no longer lets apps read albums through its Photos API. It's unofficial: if Google changes that page, the Photos tab keeps showing the last photos it got and notes that it couldn't refresh. Videos in the album are skipped. To stop sharing, turn off link sharing in Google Photos and delete the `PHOTO_ALBUM_URL` secret.

## 5. Set up the kitchen laptop

**Shortcut that opens full screen.** Download `home/windows/install-shortcut.ps1` from the code repo (on GitHub: open the file → **Download raw file**). Then in the Downloads folder, right-click it → **Run with PowerShell**, or run:

```
powershell -ExecutionPolicy Bypass -File $HOME\Downloads\install-shortcut.ps1
```

It creates a **Kitchen Dashboard** shortcut on the desktop, plus one in the Startup folder so the dashboard opens by itself when you sign in. Add `-NoStartup` for the desktop one only, or `-Remove` to take both away. The shortcut runs Edge with `--app=<dashboard> --start-fullscreen`: the dashboard gets its own window with no tabs or address bar, filling the screen. It deliberately doesn't use kiosk mode, so you can always get out: the dashboard's **Window** button or **F11** switches to a normal window, and **Alt+F4** closes it.

To make the shortcut by hand instead: right-click the desktop → **New → Shortcut**, and enter
`"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=https://scharfn-lab.github.io/biochem-interactive-tools/home/ --start-fullscreen`

**Keep the laptop awake.** The dashboard asks the browser to keep the screen on (Settings → Display → Keep the screen on), but Windows can still sleep the whole laptop. In **Settings → System → Power & battery → Screen, sleep & hibernate timeouts**, set **When plugged in, put my device to sleep after** to **Never**. Leave the screen timeout as it is, because the dashboard keeps the screen on itself. Keep the laptop plugged in.

**Night mode** (optional): Settings → Display → Night mode dims the screen overnight, and a tap brightens it for 5 minutes.

**Updates install themselves.** The dashboard checks for new code each time it loads. To force it, close and reopen the window, or press **Ctrl+F5**.

## Editing from your phones

Open the `home-dashboard-data` repo in Claude Code and ask in plain English: "add oat milk to groceries", "put tacos on Thursday's dinner". The repo's `CLAUDE.md` teaches Claude the file formats. The laptop picks up changes within a minute, or right away when you tap the sync pill at the top.

## The on-screen (touch) keyboard

Windows only shows the touch keyboard automatically when no physical keyboard is attached. On a laptop with its keyboard attached, it never pops up by itself. To make it appear whenever you tap a text box:

1. Open **Settings → Time & language → Typing → Touch keyboard**.
2. Set **Show the touch keyboard** to **Always** (on some versions: *When no keyboard attached* → change to *Always*).
3. Optional: right-click the taskbar → **Taskbar settings → System tray icons → Touch keyboard → Always**. That adds a keyboard button next to the clock, so you can open it by hand at any time.

After that, tapping any text box on the dashboard opens the keyboard. The dashboard moves the box you're typing in above the keyboard, and edit windows shrink to fit the space above it.

Tips:
- The keyboard's top-left button switches layouts. The **thumb** layout splits it to the sides, which is handy when standing at a counter.
- Turn on **Show text suggestions** (same Settings page) for word suggestions above the keys.
- Most screens rarely need typing: staples, quick-add chips and steppers cover common entries. On the shopping list, the 7 quick items add with one tap.

## Everyday use

- **The sync pill** (top bar) shows "Saved", "Saving…", "Offline" or a problem. Tap it to sync now. Changes save about 3 seconds after your last tap, as one commit.
- **Undo**: deleting, clearing or completing something shows an Undo button for a few seconds.
- **Offline**: the dashboard keeps working without internet. Changes wait on the laptop and save when the connection returns. The weather shows its last forecast with an "as of" time.
- **Seasonal themes** change by date. Settings → Seasonal theme can pin one, preview them all, or turn off the animations.
- **Phone edits** reach the laptop within a minute.

## Troubleshooting

| What you see | What to do |
|---|---|
| Sync pill says **"GitHub rejected the token (it may have expired)"** or **"The token cannot access this repo"** | Make a new token (step 2), then Settings → Disconnect… and connect again with it. |
| A red X on a commit in the data repo | Open it → **Details**. The message names the file and item that's malformed. Ask Claude on your phone to fix it, or fix it in the GitHub editor. |
| Calendar stopped updating | Data repo → **Actions → Refresh calendar**: open the newest run. If **Fetch feeds** says "HTTP 404", the calendar address changed (e.g. you clicked Reset in Google): update the secret. GitHub also pauses scheduled runs in repos with no activity for 60 days, which a used dashboard never hits. To restart it, click **Enable workflow** there. |
| The touch keyboard doesn't appear | See "The on-screen keyboard" above (set it to **Always**). |
| The screen goes dark anyway | Check the power setting in step 5, and that Settings → Display → Keep the screen on is on. Battery saver can block it, so keep the laptop plugged in. |
| Something looks stuck or old | Close and reopen the dashboard, or press **Ctrl+F5**. |
| Want to try things without touching real data | Settings → **Try with sample data** (changes stay on that device). |

## Yearly upkeep

- **Renew the token** before it expires (step 2). When it lapses, the sync pill says "GitHub rejected the token", and changes wait on the laptop until you reconnect.
- Nothing else expires. Theme dates, Memorial Day and floating holidays are worked out each year automatically.
