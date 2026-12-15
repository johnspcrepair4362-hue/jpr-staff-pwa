# JPR Staff

Installable phone app for John's PC Repair staff. It is the staff page (quick book, More details, customer lookup, PIN login) outside Google's Apps Script iframe, so an Android home-screen icon opens full screen and taps land on the buttons.

The sheet and the existing staff functions stay the backend. The app calls them through `doPost` in [`apps-script/Api.gs`](apps-script/Api.gs).

The published app is the `web/` folder. `apps-script/` is the file to paste into the Apps Script editor. It is not served as part of the phone app.

## Backend URL

One constant, in `web/config.js`:

`https://script.google.com/macros/s/AKfycbz70tnqqbDsX3MI9JB7LqYIfUtBuPPt96AwrOJ0cTlAO3HuMiBa1qgU5D75oQ5vudTzdQ/exec`

Publish a **new version of that same deployment** after adding `Api.gs`. Do not create a new deployment. Steps are in [`apps-script/README.md`](apps-script/README.md).

Until that version is deployed, login cannot succeed: the current deployment has no `doPost`.

## What the phone stores

The session token from `staffLogin` is kept in `localStorage` (`jprStaffToken`). The PIN is not stored. There is no other sign-in. John and Ethan still use the PIN that was set from the sheet (JPR > Reset staff PIN).

## Paths

Styles, scripts, the manifest, and the service worker use relative URLs. `start_url` and `scope` are `./`, resolved from the manifest. The same files work at a site root and under a subpath.
