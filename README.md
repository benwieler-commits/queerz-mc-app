# QUEERZ! MC Companion — Deployment Package

## Chapter 1 · playtest edition

The [editable chapter](campaigns/Jesters-Last-Laugh-Playtest.md) and bundled JSON run the same adventure. Export progress and save any local Markdown before testing. **Restore bundled chapter** removes a local override. Use a fresh session for the revised checklist. Older saves retain their confirmed outcomes. The two changed Inner Space counters start fresh, with previous readings shown for reference. The street microphone now has its own counter.

The Creator Guide (pp. 121–125) sets out the Limits, countdown and Ignorance profile rules. The 2021 demo (pp. 23–25) covers stacking and story tags. Use the supplied Player Guide for Slay. The sign, recording, numeric choices and two possible rescues are adventure design. Track the spent sign, one-use awards and lower-tier pips on the main goals in your notes. Apply a temporary story tag only when relevant and remove it after use. The desk does not adjudicate the fiction.

In Scene 5 set the resulting tier for **Accept Himself** (6, A) or **Let Them Go** (5, B). Use **Apply shutting-you-out-1** for a hard move by the memory. Four such moves reach Rejection 3 (C), including the pip after tier 2. **Undo step** backs up one move. Confirm the first Limit reached in Aftermath. Crushing Reality threatens one hero separately.

## V18 · Chapter library

The Fallen Icons now opens with the full **Jester’s Last Laugh** narrative. The scouts and Danny’s early appearance are optional in Scene 2. Scene 3 covers Elevated, Sarah and the journal. The showdown is Scene 4. Scene 5 opens Inner Space in Queens in 1978. Use **Aftermath** to choose the ending and **Scaling** for group size. Chapter 2 offers the selected ending’s story tags for the MC to award. Tags with a tier in the manuscript retain their names. They do not silently modify a roll or apply a status.

### Import a manuscript

1. Open **Import chapter** by the Campaign menu. **Import progress** restores a saved session JSON separately. Export your progress before changing a live script. An existing save keeps its own checklist and per-tab notes. Start a fresh session to use the revised checklist.
2. Choose **Independent campaign** for a new story or the specific Fallen Icons chapter for a revision. Download the Markdown template or the chapter’s editable outline. Keep the chapter title, scene numbers and opening letters intact. The linked outline carries the main narrative. The app keeps the registered artwork, audio, conditional material, follow-ups, checkpoints and mechanics unless you change supported controls.
3. Choose a UTF-8 Markdown file with the .md extension. Expand the preview to review scenes, encounters, tags, notes, clocks and endings. Fix any errors in the manuscript and choose it again. Unmarked prose stays readable. The app cannot infer arbitrary mechanics from dialogue.
4. Choose **Register in this browser**. Find independent stories under **Local** in Campaign. For a linked chapter, use The Fallen Icons and the normal chapter menu. Chapters unlock through previous outcomes. Chapter 2 requires openings 1A–1C and Chapter 3 requires 1A–1I. A local revision applies to all MC sessions in that browser and takes precedence over the deployed copy.
5. Keep the source Markdown. The local list offers **Save Markdown** and **Restore bundled chapter** or **Remove**. Registration uses browser storage. Clearing site data removes those copies. Session exports contain progress, so bring the Markdown too when moving to another computer.

### Add interactive controls

The template shows where to put each line. Separate values with a vertical bar. For a new story, use consecutive scene numbers starting with 1. Use a final numbered Inner Space or a separate Inner Space heading. Under Resolution Paths use Success, Partial Success and Failure headings. Add Scaling and MC Notes sections as needed.

| Example line | Effect |
| --- | --- |
| `@tags: Backstage pass \| Inside knowledge` | Set the scene or ending’s clickable tags. A bold Markdown bullet with an ongoing, temporary or environmental marker also creates a tag. |
| `@guide: Offer a clue if the group stalls.` | Add guidance for the MC. |
| `@location: The lobby` | Add a text location to broadcast. |
| `@npcs: The host \| The manager` | Add named roles to broadcast. |
| `@enemy: The guard \| 4` | Begin an enemy with a limit of 4. List every enemy when replacing a scene encounter. |
| `@move: Slam the door \| shaken-2 \| The exit closes.` | Give the preceding enemy a Resist shortcut. |
| `@clocks: Trust \| 6 \| Withdrawal \| 5` | Set two Inner Space tracks. Independent stories use the first for success and the second for partial. Confirm the actual outcome in Aftermath. |

### Publish after a playtest

**Download campaign JSON** creates the runtime file for review. For The Fallen Icons, replace the matching file in [campaigns](campaigns/) with that exact filename on a branch. For a new independent story, add the downloaded file there and append its filename to the array in [catalog.json](campaigns/catalog.json). For example, the template produces `["chapter-1-thelasttrain.json"]`. Only list reviewed exports. The catalog is for independent stories. A new linked arc or additional outcome logic requires a routing change.

Review the diff and merge when ready. These files, including MC notes, are public when published with the site. Refresh the app and remove any local override to see the deployed chapter. No database rule changes are needed.

## V17 · Investigations and Q-Factor

Use both V17 apps with the existing table rules. Keep the MC desk connected so it can receive questions and relay announcements.

1. Open **Investigations** above the spotlight or **Clues** on the floating bar. The number counts unanswered questions. The last four characters of each login distinguish identical hero names.
2. Write a reply. **Send privately** delivers it to the asking player. Tick **Share the answer with everyone at this table** to publish only the answer in **Table announcements**. Leave out anything you want kept private.
3. Give a story tag if the discovery creates a usable advantage. You can enter it alongside your reply or use **Award discovery** later. The tag goes to the asking hero even if the answer is public. For example, “The guard leaves at midnight” is information. A **Backstage pass** the hero secured is a tag they could invoke to enter the venue. Remove the active tag when it no longer applies. The discovery stays in their notebook.

Answer before players leave or change characters. The inbox belongs to the current live seats. The player’s saved sheet holds their notebook. **Table announcements** keeps up to 12 recent public answers and form changes. A Q-Factor entrance sets up **Strike a Pose** on the player's sheet. Wait for their actual roll before resolving any effects.

## V16.2 · An Online hero also appears as Away

If a player changes browser logins and reopens the same character ID, the desk hides the Away copy when it sees the live sheet. Both seats remain visible if both logins are online. A shared name alone never hides a seat.

For older imports with different IDs, verify the live seat with the player. Click **×** on the **Away** copy and confirm. **Show hidden** brings it back for review. Hidden seats are saved with the MC session and reappear when that login reconnects. A hidden copy keeps its MC tags and history under its original login. Check any pending requests before reissuing them and reapply needed MC tags to the new seat. For a planned browser change, export the sheet and use **Save & leave** before switching.

## V16 · Who is at the table?

Before merging either V16 app, back up the current rules, compare them with [database.rules.json](database.rules.json) and publish the complete reviewed rules in Realtime Database. The new presence path sits under each table. Deploy both apps, reopen them and run the [three-player rehearsal](tests/README.md).

- **Online** means the current sheet has a live connection. **Away** keeps the sheet, spotlight and history intact. A lost connection can take a little time to register.
- **Checking** means the MC is waiting for connection data. **Unverified** means a sheet came from an older client. Ask that player to reopen the updated app and choose **Send to MC**.
- **Request a move** and automatic **Resist** skip Away and Checking seats for new requests. The group count includes Unverified seats for compatibility. Existing requests stay in the queue for review. Check the name and suffix before sending.
- **Pause** clears connection markers. After you resume, ask each player to rejoin. Loading an MC save cannot mark a player Online.

## V15 · Recover a live table

- **Syncing…** means the app is waiting for the first updates. **Live sync** means the table is connected and the active subscriptions have returned data. It cannot verify database security or tell you whether a particular write arrived.
- **Offline** means you should keep the tab open and wait. Firebase reconnects automatically. Check the last roll together before rolling again.
- **Retry sync** restarts only the interrupted subscriptions. It leaves the table, character and open choices in place. If errors continue, save or export progress and ask the MC to check table access and Firebase rules. Reloading can lose unfinished choices.

Before inviting players, check the published Realtime Database rules against [database.rules.json](database.rules.json). A root grant overrides child restrictions. Save a private backup of existing rules and data, stop play, and check for older clients that use the legacy shared paths. Replace the complete rules in Firebase only after reviewing other uses of this database. After publishing, start a fresh table and share its code privately. Never reuse a code from a public database.

## V14 · Firebase integration for both companions

Use [the matching Player branch](https://github.com/benwieler-commits/queerz-player-app/tree/main) and the [Firebase emulator rehearsal](tests/README.md). This branch includes the earlier table-session and V6 changes. It does not depend on the hosted preview. A merge alone does not publish the database rules.

- **Campaign Script** opens The Fallen Icons through The Jester’s Last Laugh. Confirm the outcome in Aftermath, then continue. The first two outcomes select opening 1A through 1I in Chapter 3. Changing an earlier ending clears the affected later chapter progress. Export first if you want to keep both paths.
- **Request a move** invites a regular roll. Use **Resist** to trigger a separate automatic reaction. Review weaknesses and soft-move tag burns with the affected player.
- **Undo** asks the same connected sheet to reverse its latest eligible change. Confirm the character and change first. This keeps the dice history and checks for stale requests. Reloading a sheet clears its in-memory undo history.
- **Downtime** allows one choice per hero. Keep the MC connected to resolve requests and Care. A completed individual activity can be undone while the break is open. Pausing clears current prompts and downtime.
- **Copy player link** defaults to the Player repository’s GitHub Pages path. Before release, check the published address and change `data-player-url` in index.html for any other host. The table code is shared separately.

### Firebase data and release

Use a fresh code for V14. Existing preview codes do not transfer. Only the owner can edit `desk`. Each member reads just their own delivery at `desk/to/{uid}`. Player downtime requests go through `requests/{uid}`. The MC app validates them and publishes results in a transaction. Public broadcasts carry the scene, audio and spotlight. An eligible roll accepts one follow-up resolution without changing its dice.

Both clients must use matching Firebase settings. Back up existing data and rules and compare [the proposed rules](database.rules.json) with deployed rules before any cutover. The automatic rehearsal uses loopback emulators. Production authentication, device testing and publishing are separate steps.

## 2.2.0 · Host separate tables

1. Choose **Create table**. Each new table starts with a clean roster, campaign progress and dice log. Choose the campaign and scene for this group.
2. Use **Copy code** and share it privately with your players. Each player opens the matching Player app, enters the code and selects **Join table**. Anyone signed in with that code can join while the table is open.
3. Use **Broadcast All** to share the scene. Players who join late receive the latest broadcast. An MC’s rolls panel and player overview belong to the selected table.
4. **Leave table** returns to your standalone workspace. The open group can keep playing. **Pause for everyone** stops play for that group until you resume. Players then rejoin with the same code.
5. Enter or select an existing code and choose **Resume table**. Only the original Firebase login can resume hosting. This app uses anonymous sign-in, so use the same browser profile and keep its site data. Export progress regularly.

Named saves, checkpoints and clocks are stored on the MC’s device by login and table. The live scene and roll events remain in Firebase. Closing a tab can leave its last summary in the roster. The connection label updates separately from the saved sheet. A player’s explicit **Leave table** removes their seat. Pause retains the table data.

### Pass the spotlight

Choose the hero who has the floor. When you scroll down or open **Campaign Script**, a small bar appears at the bottom. Use the name picker to pass the spotlight and **Clear** to give the floor back to the group. This also selects whose tags you manage. Choosing a name never rolls dice.

### Request a move

Ask what the hero does first. If a guard is willing to answer, tell the player what they learn. If the guard is hiding something and the hero tries to read them, you can ask for **Get a Clue**. Players can roll directly from their sheets, so skip the request if they already rolled.

1. Open **Request a move** from either spotlight bar or use the form in **Player Tags**. Check **Who rolls?**. The **Spotlight** option follows the current hero. A specific name or **All available players** stays selected even when you pass the spotlight.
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
- The script and Inner Space panel use the chapter's clock limits. Select the final outcome in Aftermath. Danny's partial outcome records the Chapter 2 Variation B handoff. You can also register local Markdown chapters from the chapter library.
- Named saves and JSON exports include campaign, selected script tab, choices, clocks, encounter, downtime and player history. Loading one restores the MC's local state. Use Broadcast All to send the restored roster and selected scene. Manage live downtime separately.

### Release checklist

- Coordinate this build with [Player 2.2](https://github.com/benwieler-commits/queerz-player-app/tree/main). An app merge does not update Firebase rules.
- Before switching, export sheets and campaign progress and back up current rules and data. Review [database.rules.json](database.rules.json) against any other apps using that project. It is a complete, default-deny ruleset for these apps. A permissive parent rule would grant access regardless of child restrictions.
- The rules use anonymous Firebase Authentication. Under `tables/{code}`, the MC owns the broadcast and cloud campaigns. Members write their own summary and append their own rolls. Full backups stay at `users/{uid}`. A code is an invitation. Create a fresh table if a code is shared beyond your group.
- Test both builds together on a separate Firebase project or the local emulators first. Verify joins, roll delivery, pause and rejoin from two player devices. For the live cutover, stop play and coordinate the rules and both app releases. Refresh both installed apps before creating a new table.
- These rules disable the old shared paths. 2.1 clients will lose live synchronization after the cutover. Existing records remain in place. There is no automatic assignment of legacy data to a group. To continue an older local campaign, export it in standalone mode and use **Import progress** in the intended table. Check the roster before broadcasting.
- For rollback, restore the backed-up rules and matching app versions together. Keep new table data separate.

## Static hosting

Keep `index.html`, `app.js`, the other modules and styles, the manifest and service worker together at the root. Include `shared/`, `campaigns/`, `images/`, `music/` and `icons/`. Campaign JSON is public when deployed. The bundled campaigns reference media in the MC repository. Test the image and audio URLs separately on the target host.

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

