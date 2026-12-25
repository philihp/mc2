# Chrome Web Store listing

Text to paste into the Chrome Web Store developer console. Build the package
with `pnpm build:store`; it writes `dist-extension.zip`.

## Store listing

**Name:** Mission Control for RC2

**Summary (132 characters or fewer):**
Reads GSOL citadel fuel tasks from RC2 with your own login, so the Mission Control site can plan fuel missions.

**Description:**

Mission Control plans fuel missions for GSOL citadels. This extension connects
the Mission Control site (https://mc2.edencom.link) to RC2.

- It reads the open citadel fuel tasks from rc2.goonfleet.com with your own RC2
  login. You log in on RC2 itself; the extension never asks for your password.
- It claims tasks on RC2 only after you confirm them in a window of the
  extension, one task at a time.
- Optional: it reads the location, ship, clones and skills of your cyno
  characters, from an EVE login or from your Edencom Link account, so that the
  site can plan the cynos.

The extension accepts requests only from mc2.edencom.link, and only for these
named operations. It is not a general proxy. There is no server, no account
and no analytics. Your data stays in your browser.

**Category:** Tools

**Language:** English

**Graphics:**

- Icon: `extension/icons/icon-128.png`
- Screenshot (1280 × 800): take one of https://mc2.edencom.link/?demo (it uses
  invented data). Never use a screenshot with real RC2 data.

## Privacy practices

**Single purpose:**
Connect the Mission Control site to RC2 and, if the pilot wants, to the pilot's
EVE character data, so that the site can plan GSOL citadel fuel missions.

**Permission justification:**

- `storage`: keeps the pilot's EVE tokens and Edencom Link token in the
  extension, so that the site never gets a token.
- `identity`: opens the EVE login and the Edencom Link connect page with
  `chrome.identity.launchWebAuthFlow`, and gets the callback address.
- Host `https://rc2.goonfleet.com/*`: reads the citadel fuel tasks and claims
  the tasks that the pilot confirms, with the pilot's own RC2 login.
- Host `https://login.eveonline.com/*`: EVE login (OAuth with PKCE) and token
  refresh for the cyno characters.
- Host `https://esi.evetech.net/*`: reads the location, ship, clones and skills
  of the pilot's own characters.
- Host `https://edencom.link/*`: reads the pilot's own character data from
  Edencom Link, if the pilot selects that source.

**Remote code:** No, I am not using remote code. All code is in the package.

**Data usage** (tick these):

- Authentication information (the EVE and Edencom Link tokens, kept only in
  the extension).
- Location (the in-game location of the pilot's EVE characters).
- Website content (the RC2 fuel tasks).

And certify:

- I do not sell or transfer user data to third parties, outside of the
  approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my
  item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for
  lending purposes.

**Privacy policy URL:** https://mc2.edencom.link/privacy/

## Distribution

**Visibility:** Unlisted until the GSOL or RC2 administrators approve. Then
Public.

## After the first upload

The store gives the extension a new ID (the store package has no `key`). Put
it in:

1. `.env.example` and the hosting environment: `VITE_EXTENSION_ID`.
2. `src/ui/settings.js`: `DEFAULT_EXTENSION_ID`.
3. The EVE developer application: callback
   `https://<new id>.chromiumapp.org/eve`.

Then deploy the site again.
