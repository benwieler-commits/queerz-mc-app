# Playtest with Firebase on your computer

## Three-player rehearsal after deployment

1. Open the updated MC in your usual browser profile and make a fresh test table. Give the code privately to three players using separate devices or separate browser profiles. Ordinary tabs in one profile can share a login. Keep one sheet per profile.
2. Have everyone join with a named test hero. Give two heroes the same name. Check for three **Online** labels and distinct suffixes. Spotlight one namesake, request a move from the other and verify who gets each prompt.
3. Have one player briefly disconnect their device. Wait for **Away**, then ask **All available players (2 of 3)** to roll. Reconnect the third player. Check that no stale request appears and the log still has one entry per roll.
4. Try the retaliation below while a player has a Juice choice open. Finish pending choices. Have one player use **Save & leave**, reopen the saved character and rejoin. Check for one seat and no extra rolls.
5. Save the MC session and export the campaign. Change a clock, reload the saved session and check the scene, clocks and chosen outcome. Pause, resume and have players rejoin. Check the roster against the people actually connected.

## Local automated rehearsal

Check out the matching MC and Player releases in sibling folders named `queerz-mc-app` and `queerz-player-app`. Run these commands from the MC folder with Node 22 or 24 and JDK 25. This setup uses Firebase’s demo project mode. You do not need a production login or a project key. The first installation downloads the test tools and database emulator.

```sh
npm --prefix tests install --ignore-scripts
npm --prefix tests run rules
npm --prefix tests run rehearse
```

**Rules** runs allow and deny checks against [the proposed Realtime Database rules](../database.rules.json). The terminal shows permission warnings for the requests that should fail. Look for zero failed tests at the end. The test clears only its local demo database. Run it separately from the browser rehearsal.

**Rehearse** starts local Authentication and Realtime Database emulators and prints a loopback URL. Open that URL in your browser. The automatic rehearsal uses two MC windows and three players. It exercises separate anonymous identities, same-name original characters, targeting, rapid rolls, leaving, switching groups, pausing and resuming.

For a hands-on session, use **Open MC** and **Open Player** at the top of that page. Create a table and paste the code into the player tab. Try a second pair with a different code. Each tab gets a fresh temporary login, so keep an MC tab open to resume its table. Stop the server and emulators with Ctrl+C.

### Check recovery

The emulator disconnects one player with a Strike a Pose choice open, changes the scene, then reconnects that player. It also reconnects the MC and checks that one roll remains. The in-memory run cancels the private Player and MC request subscriptions while the scene continues to update. Retry must restore just those feeds.

For a manual rehearsal, keep the sheet open during a brief connection loss. Wait for Live sync, confirm the latest scene and check the MC log before repeating an action. A lasting access error needs a rules review. Do not temporarily allow public reads or writes.

### Check the floating spotlight

Connect two named characters. Open **Campaign Script**, scroll into a scene and use the bottom picker to pass the spotlight. Check the script stays at the same line and only that character sees “(you)”. Choose **Request a move**, pick the other character and send **Get a Clue**. Choose **Back to table**. Roll on that player's sheet and open **Requests (1)** to finish with **Done**. Verify **Clear** removes the spotlight on both sheets. Repeat on a narrow screen.

### Check a retaliation

With a named player connected, roll Strike a Pose. Leave the Juice window open on a hit. In the MC's **Player Tags** panel, choose that character under **Request a move**. Enter Cornered at tier 2 and trigger automatic Resist. No player input is required. Confirm the outcome once, then finish the original Juice choices. Try the same procedure with a different player in the spotlight. Test an ordinary request and use **Share what changed** to describe what happened.

The emulator run also checks two concurrent training choices and a correction that reopens just one choice. It exercises automatic and invited moves, separate and group targets, pending and cancelled effects, tier-one reduction, a miss without escalation, and keeping a Juice draft open. The in-memory run also checks notebook export, privacy of shared summaries and the minimum Clue award.

## What stays local

The server substitutes a demo configuration in memory, uses the same Firebase web SDK version as the apps and restricts connections to loopback. The emulators listen on 127.0.0.1, ports 9099 and 9000. It disables service workers and remote media for these tests. Use the printed URL. Serving either app directly uses its normal Firebase configuration.

## Additional checks without Firebase

Run with Node 24 in the MC folder, with the complete media directories present. The permission suite runs separately via the rules command above. Open the printed URL for the second command.

```sh
node --test tests/*.test.mjs
node --test ../queerz-player-app/tests/*.test.mjs
node tests/serve.mjs
```

The in-memory rehearsal exercises the full character editor, imports, moves, campaign saves, multiple groups, delayed events, connection changes and rejected writes. It counts playback requests without fetching media. Use the PLAYER_APP environment variable with an absolute path if the Player checkout is elsewhere.

These checks do not deploy rules, migrate legacy data, test production connectivity or verify installation on physical devices.
