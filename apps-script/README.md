# Apps Script changes for JPR Staff

The phone app does not replace the sheet. It calls the same staff functions (`staffLogin`, `staffLogout`, `staffChangePin`, `staffGetFormData`, `staffCheckCustomer`, `staffSaveCustomer`, `staffSaveAppointment`) through `doPost`. The customer booking page calls `publicGetConfig`, `publicGetSlots`, and `publicBook` through that same `doPost`. Those three functions stay in `Web.gs` and are unchanged.

## Files

| File | What to do |
| --- | --- |
| `Api.gs` | **Replace** the existing `Api.gs` with this file. Paste the whole file into the Apps Script editor. |
| `Web.gs` | **Do not edit.** `doGet` stays here and keeps serving `Public.html` as a fallback, and `?page=staff`. |
| `StaffAuth.gs` | **Do not edit.** |
| `Code.gs` | **Do not edit.** |
| `appsscript.json` | **Do not edit.** It already says execute as the deploying user and access `ANYONE_ANONYMOUS`. |
| `Staff.html` | **Leave it.** The old staff link keeps working. The new app is separate. |

No existing file has to change. `doPost` did not exist: a POST to the current deployment returns the HTML error `Script function not found: doPost`.

## Deploy a new version of the same deployment

The phone app has this URL baked in (`web/config.js`). A new deployment would change it. Do not create a new deployment.

1. Open the script that is bound to the John's PC Repair sheet.
2. Add `Api.gs` as above and save.
3. Deploy > **Manage deployments**.
4. On the web app whose URL contains `AKfycbz70tnqqbDsX3MI9JB7LqYIfUtBuPPt96AwrOJ0cTlAO3HuMiBa1qgU5D75oQ5vudTzdQ`, click the pencil.
5. Version: **New version**. Description: `Staff JSON API for the JPR Staff app`.
6. Execute as: **Me**. Who has access: **Anyone** (not "Anyone with a Google account").
7. Click Deploy. The URL must be exactly:

`https://script.google.com/macros/s/AKfycbz70tnqqbDsX3MI9JB7LqYIfUtBuPPt96AwrOJ0cTlAO3HuMiBa1qgU5D75oQ5vudTzdQ/exec`

## Check it without trying a PIN

This calls `staffLogout` with a token that is not a session. It does not read or change a PIN.

```bash
curl -sS -L -H 'Content-Type: text/plain;charset=utf-8' \
  --data '{"action":"staffLogout","args":["not-a-session"]}' \
  'https://script.google.com/macros/s/AKfycbz70tnqqbDsX3MI9JB7LqYIfUtBuPPt96AwrOJ0cTlAO3HuMiBa1qgU5D75oQ5vudTzdQ/exec'
```

Expected body:

```json
{"ok":true,"result":{"ok":true}}
```

Then open the phone app and log in with the real staff PIN.

## Contract

`POST` the `/exec` URL with `Content-Type: text/plain;charset=utf-8` and a JSON body:

```json
{"action":"staffGetFormData","args":["<token from staffLogin>"]}
```

`text/plain` matters. `application/json` makes the browser send a preflight `OPTIONS`, and Apps Script cannot answer that, so the phone would never see a response.

Apps Script runs `doPost`, then redirects to a one-time `script.googleusercontent.com` URL. The client follows that redirect. That second response is the one a browser on another site is allowed to read. The phone app does this with `fetch` (`redirect: "follow"`).

Two kinds of result, both HTTP 200:

- The staff function returned a value, including "wrong PIN" and "please confirm":

```json
{"ok":true,"result":{"ok":false,"message":"Wrong PIN. 4 tries left."}}
```

```json
{"ok":true,"result":{"needsConfirm":"conflict","conflicts":["JPR: In-home – Pat (Tue Dec 15, 9:00 AM)"]}}
```

- The staff function threw (expired session, missing name, and the same errors the old page showed):

```json
{"ok":false,"error":"Session expired. Please log in again."}
```

`result` is exactly the value the existing function already returns. `Api.gs` does not change those functions.

Allowed `action` names are the seven `staff*` functions and the three public booking functions (`publicGetConfig`, `publicGetSlots`, `publicBook`). Anything else, including other global functions, comes back as `{"ok":false,"error":"Unknown action."}`. `publicBook` still applies the honeypot, the timing check, and the rate limits in `Web.gs`.

The session token from `staffLogin` is what the phone stores. The PIN is not stored. Sessions still last up to 6 hours, same as before, and a PIN change or reset still logs the old token out.
