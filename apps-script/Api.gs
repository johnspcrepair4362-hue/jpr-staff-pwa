/**
 * JSON API for the JPR Staff phone app.
 *
 * ADD this file in the Apps Script editor. Do not change StaffAuth.gs, Web.gs,
 * Code.gs, or appsscript.json. doGet stays in Web.gs and is not defined here.
 *
 * The project did not have doPost (a POST returned "Script function not found: doPost").
 * After this file is saved, deploy a NEW VERSION of the EXISTING web app deployment.
 * The deployment ID must stay:
 *   AKfycbz70tnqqbDsX3MI9JB7LqYIfUtBuPPt96AwrOJ0cTlAO3HuMiBa1qgU5D75oQ5vudTzdQ
 * Execute as: Me. Who has access: Anyone. Creating a new deployment would change the URL.
 *
 * CONTRACT
 * --------
 * POST the web app /exec URL.
 * Content-Type: text/plain;charset=utf-8
 *   (a "simple" CORS type, so the browser does not send a preflight OPTIONS.
 *    Apps Script cannot answer a preflight. Do not use application/json.)
 * Body: {"action":"<name>","args":[ ...same arguments as the staff function... ]}
 *
 * Apps Script does not return that JSON from script.google.com. It runs doPost,
 * then redirects to a one-time script.googleusercontent.com URL. The client
 * must follow that redirect (fetch does this by default). The googleusercontent
 * response is what the browser is allowed to read from another origin.
 *
 * Success, including a business failure such as a wrong PIN (the function returned):
 *   {"ok":true,"result": <exactly what the staff function returned>}
 * The function threw (bad token, validation, lock):
 *   {"ok":false,"error":"<Error.message>"}
 * HTTP status is 200 in both cases. Nothing is logged (no PIN, no token).
 *
 * Examples:
 *   staffLogin success:
 *     {"ok":true,"result":{"ok":true,"token":"s...","user":"John","mustChange":false}}
 *   staffLogin wrong PIN (not a transport error):
 *     {"ok":true,"result":{"ok":false,"message":"Wrong PIN. 4 tries left."}}
 *   staffGetFormData with a dead token:
 *     {"ok":false,"error":"Session expired. Please log in again."}
 *   staffSaveAppointment needs a second tap:
 *     {"ok":true,"result":{"needsConfirm":"conflict","conflicts":["..."]}}
 *     {"ok":true,"result":{"needsConfirm":"duplicate","duplicates":[...]}}
 *   staffSaveCustomer possible duplicate:
 *     {"ok":true,"result":{"needsConfirm":true,"duplicates":[...]}}
 *
 * Allowed actions. Anything else, including other global functions, is rejected.
 *   staffLogin(user, pin)
 *   staffLogout(token)
 *   staffChangePin(token, currentPin, newPin)
 *   staffGetFormData(token)
 *   staffCheckCustomer(token, data)
 *   staffSaveCustomer(token, data, force)
 *   staffSaveAppointment(token, data)
 *
 * Safe check that does not try a PIN (staffLogout of an unknown token still returns ok):
 *   curl -sS -L -H 'Content-Type: text/plain;charset=utf-8' \
 *     --data '{"action":"staffLogout","args":["not-a-session"]}' \
 *     'https://script.google.com/macros/s/AKfycbz70tnqqbDsX3MI9JB7LqYIfUtBuPPt96AwrOJ0cTlAO3HuMiBa1qgU5D75oQ5vudTzdQ/exec'
 *   Expected body: {"ok":true,"result":{"ok":true}}
 */

var STAFF_API_MAX_BODY_ = 65536;

function staffApiJson_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function staffApiError_(message) {
  return staffApiJson_({ ok: false, error: String(message || 'Request failed.') });
}

function staffApiDispatch_(action, args) {
  if (action === 'staffLogin') return staffLogin.apply(null, args);
  if (action === 'staffLogout') return staffLogout.apply(null, args);
  if (action === 'staffChangePin') return staffChangePin.apply(null, args);
  if (action === 'staffGetFormData') return staffGetFormData.apply(null, args);
  if (action === 'staffCheckCustomer') return staffCheckCustomer.apply(null, args);
  if (action === 'staffSaveCustomer') return staffSaveCustomer.apply(null, args);
  if (action === 'staffSaveAppointment') return staffSaveAppointment.apply(null, args);
  throw new Error('Unknown action.');
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '';
    if (!raw) return staffApiError_('Request body must be JSON.');
    if (raw.length > STAFF_API_MAX_BODY_) return staffApiError_('Request is too large.');
    var body;
    try { body = JSON.parse(raw); }
    catch (parseErr) { return staffApiError_('Request body must be JSON.'); }
    if (!body || typeof body !== 'object') return staffApiError_('Request body must be JSON.');
    if (!Array.isArray(body.args)) return staffApiError_('Request body must include args as an array.');
    if (body.args.length > 8) return staffApiError_('Too many arguments.');
    var result = staffApiDispatch_(String(body.action || ''), body.args);
    return staffApiJson_({ ok: true, result: result });
  } catch (err) {
    return staffApiError_(err && err.message ? err.message : 'Request failed.');
  }
}
