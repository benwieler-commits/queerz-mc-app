# Rehearse a table locally

Use Node 20 or newer and the paired development branches. No packages or Firebase credentials are needed. With the two repository folders side by side, run these commands from the MC project.

```sh
node --test tests/cache.test.mjs
node tests/serve.mjs
```

Open the loopback URL printed by the server. It runs the real application modules in separate frames, including a fresh player sheet and two same-name players. The result and the checks appear above the frames and in the terminal. Stop the server with Ctrl+C. To use a different player folder, pass its path as the first argument to the server and set PLAYER_APP for the cache tests.

The server only listens on the local machine. It substitutes an in-memory database, disables service worker registration, blocks remote requests and counts audio play commands. One simulated rejection is intentional. The checks cover custom and legacy characters, failed imports, targeting, sending and receiving rolls, campaign saves, and both sets of Inner Space clocks.

This checks the client protocol. It does not test deployed Firebase rules, actual network timing, audible playback, or device installation. The normal app pages outside this test server still reference the configured database.
