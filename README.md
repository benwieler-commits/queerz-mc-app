# QUEERZ! MC Companion — Deployment Package

## 2.2.0 · Host separate tables

1. Choose **Create table**. Each new table starts with a clean roster, campaign progress and dice log. Choose the campaign and scene for this group.
2. Use **Copy code** and share it privately with your players. Each player opens the matching Player app, enters the code and selects **Join table**. Anyone signed in with that code can join while the table is open.
3. Use **Broadcast All** to share the scene. Players who join late receive the latest broadcast. An MC’s rolls panel and player overview belong to the selected table.
4. **Leave table** returns to your standalone workspace. The open group can keep playing. **Pause for everyone** stops play for that group until you resume. Players then rejoin with the same code.
5. Enter or select an existing code and choose **Resume table**. Only the original Firebase login can resume hosting. This app uses anonymous sign-in, so use the same browser profile and keep its site data. Export progress regularly.

Named saves, checkpoints and clocks are stored on the MC’s device by login and table. The live scene and roll events remain in Firebase. Closing a tab can leave its last summary in the roster. The roster records shared sheets. It does not track connection status. A player’s explicit **Leave table** removes their seat. Pause retains the table data.

### Pass the spotlight

Choose the hero who has the floor. When you scroll down or open **Campaign Script**, a small bar appears at the bottom. Use the name picker to pass the spotlight and **Clear** to give the floor back to the group. This also selects whose tags you manage. Choosing a name never rolls dice.

### Request a move

Ask what the hero does first. If a guard is willing to answer, tell the player what they learn. If the guard is hiding something and the hero tries to read them, you can ask for **Get a Clue**. Players can roll directly from their sheets, so skip the request if they already rolled.

1. Open **Request a move** from either spotlight bar or use the form in **Player Tags**. Check **Who rolls?**. The **Spotlight** option follows the current hero. A specific name or **All linked players** stays selected even when you pass the spotlight.
2. Select the move, optionally add a prompt such as “Why is the guard stalling?” and choose **Request Get a Clue**.
3. In **MC Broadcast**, the player chooses **Select this move**, picks the relevant tags and rolls. You can choose **Back to table** while you wait. Reopen **Requests (1)**, read the result, describe what changed and choose **Done**. Each character can have one ordinary request and one reaction pending at the same time.

### Respond to an incoming status

For an incoming consequence from a Pawn, another character, the environment or any other source, choose **Resist**, name the condition and set its tier. Harmful encounter shortcuts fill this in for the spotlighted hero. Enter any relevant net Power and explain it under **Resist Power**. The default is zero. Use individual requests when different modifiers apply. The defense uses this value alone. Account for any single-use defensive effects at the table.

Select **Trigger automatic Resist**. Each connected target rolls immediately, without changing their action. Review the result in the queue. On 10+ they avoid it, on 7–9 lower it one tier (tier one clears), and on a miss apply only the original effect. **Confirm result** sends the status and receipt together. Resolve special abilities, Overdrive choices and stacking with an existing condition at the table. If a player is away or the wrong target was chosen, use **Cancel**. Use **Apply directly · No Resist** only for an unavoidable effect, correction or consequence already resolved.

**Share what changed** sends two player-facing observations to the whole table. A hero may get the crowd to safety while the opposition still refuses to listen. The second line is optional. Keep secrets in your notes. A new location broadcast clears the last shared outcome. Sharing text does not move any trackers.

A **Clue** pays for an honest answer. If something from that answer can be used in another move, add an ongoing **story tag** to the appropriate character. A state such as shaken-2 is a **status**. The notebook remains on the character sheet. Players ask their questions aloud or through your table chat.

### Test before deployment

Use the matching Player Companion branch for the [local multiplayer rehearsal](tests/README.md). The test server uses either Firebase emulators or an in-memory substitute and blocks external media. Opening the application directly still connects to its configured project.

- The roster uses Firebase identity and the selected character ID. A short suffix distinguishes identical names. Player-supplied tags are shown separately from the tags the MC controls.
- The MC applies partial updates to the existing scene. The two roll views share the same ten most recent results per view. The underlying event list is retained in Firebase.
- The script and Inner Space panel use the chapter's clock limits. Select the final outcome in Aftermath. Danny's partial outcome records the Chapter 2 Variation B handoff. Only the bundled chapters are playable here.
- Named saves and JSON exports include campaign, selected script tab, choices, clocks, encounter, downtime and player history. Loading one restores the MC's local state. Use Broadcast All to send the restored roster and downtime with the currently selected scene.

### Release checklist

- Coordinate this build with [Player 2.2](https://github.com/benwieler-commits/queerz-player-app/tree/dev/2.2.0-table-sessions). An app merge does not update Firebase rules.
- Before switching, export sheets and campaign progress and back up current rules and data. Review [database.rules.json](database.rules.json) against any other apps using that project. It is a complete, default-deny ruleset for these apps. A permissive parent rule would grant access regardless of child restrictions.
- The rules use anonymous Firebase Authentication. Under `tables/{code}`, the MC owns the broadcast and cloud campaigns. Members write their own summary and append their own rolls. Full backups stay at `users/{uid}`. A code is an invitation. Create a fresh table if a code is shared beyond your group.
- Test both builds together on a separate Firebase project or the local emulators first. Verify joins, roll delivery, pause and rejoin from two player devices. For the live cutover, stop play and coordinate the rules and both app releases. Refresh both installed apps before creating a new table.
- These rules disable the old shared paths. 2.1 clients will lose live synchronization after the cutover. Existing records remain in place. There is no automatic assignment of legacy data to a group. To continue an older local campaign, export it in standalone mode and use **Import Campaign** in the intended table. Check the roster before broadcasting.
- For rollback, restore the backed-up rules and matching app versions together. Keep new table data separate.

This package is prepared for static hosting (GitHub Pages / Netlify / Cloudflare Pages).  
It replaces Google Drive links with local relative paths (placeholders). You should add your real media files into the `images/` and `music/` folders before deploying.

## Included structure
```
queerz_deploy_package/
├─ index.html
├─ scripts/
│  └─ app.js
├─ styles.css (if present)
├─ images/
│  ├─ characters/
│  │  └─ <character>.png   (place your character images here)
│  └─ locations/
│     └─ <location>.jpg
└─ music/
   ├─ locations/
   ├─ boss-battles/
   └─ emotional-themes/
```

## What I changed
- Replaced Google Drive image/audio links inside `app.js` and `index.html` with **relative paths**:
  - Character images → `images/characters/<key>.png`
  - Location images → `images/locations/<key>.jpg`
  - Music tracks → `music/<folder>/<sanitized-option-text>.mp3`
- The JS file was moved to `scripts/app.js` in this package. `index.html` references should already match the relative paths; verify script src if needed.

## Before deployment: add your real media files
1. Put all character portraits into `images/characters/` (filenames must match the keys used, e.g. `mama-jay.png`).
2. Put location images into `images/locations/` (e.g. `cafe-greenwich.jpg`).
3. Place your `.mp3` files into the corresponding `music/` subfolders. Use the option text as a filename (sanitized) or update `index.html` accordingly.

## Step-by-step: Deploy to GitHub Pages (beginner-friendly)
1. Create a free GitHub account (https://github.com) if you don't have one.
2. Create a new repository (e.g., `queerz-mc-app`).
3. Upload the contents of this package to the repository root:
   - You can either:
     - Use Git + command line (recommended long-term), or
     - Click "Add file" → "Upload files" in the GitHub web UI and upload the package files and folders.
4. In repo **Settings → Pages**:
   - Under "Build and deployment", choose "Deploy from a branch".
   - Select the branch `main` and the folder `/ (root)`.
   - Save. GitHub will build and publish your site under:
     `https://yourusername.github.io/queerz-mc-app/`
5. Test the site URL and verify images/audio stream. Update asset filenames as needed.

## Alternative: Netlify (fast drag-and-drop)
1. Go to https://app.netlify.com/drop
2. Drag the entire deploy package folder onto the page.
3. Netlify will publish a temporary domain like `https://random-name.netlify.app`.
4. Use this URL to test in Discord and share.

## Alternative: Cloudflare Pages (production-grade)
1. Push this folder into a GitHub repo.
2. Connect the repo to Cloudflare Pages.
3. Cloudflare will build and publish with auto-deploy on each push.

## Using jsDelivr CDN for audio hosting (optional)
If you want to serve large audio files via CDN:
1. Host audio files in a GitHub repo (in `music/`).
2. Use jsDelivr URLs:
   `https://cdn.jsdelivr.net/gh/<username>/<repo>@main/music/locations/<file>.mp3`
3. Replace the option `value` in `index.html` with the jsDelivr URL for improved global caching.

## Local testing via simple HTTP server
Instead of opening `index.html` via `file://`, run a local server:
- Python 3:
  ```
  python -m http.server 5500
  ```
  Visit `http://localhost:5500/index.html`
- Or from VS Code, install the Live Server extension and press "Go Live".

## Notes on Discord embedding
- Discord’s browser view will fetch the page over HTTPS. Ensure the hosting URL is HTTPS (GitHub Pages, Netlify, Cloudflare Pages are HTTPS by default).
- CORS: because assets are served from the same origin, CORS will not block images/audio.

If you'd like, I can add small placeholder PNG/MP3 files so the app displays media out-of-the-box. Tell me which you prefer.
