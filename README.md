# RedirectGuard Pro 1.0.0

En selvstendig Chrome-utvidelse for utviklermodus, Manifest V3, Chrome 120+. Utformet for klikkutløste uønskede pop-ups og omdirigeringer. Ikke en offisiell utgave av uBlock Origin eller AdGuard.

## Installer

1. Pakk ut ZIP-filen på PC-en, for eksempel i Dokumenter.
2. Åpne `chrome://extensions/` i Chrome.
3. Slå på **Utviklermodus**.
4. Velg **Last inn upakket** (Load unpacked), og velg mappen `RedirectGuard-Pro` som inneholder `manifest.json`.
5. Fest utvidelsen med puslespillikonet. Last nettsiden på nytt etter installasjon.
6. For et nettsted som fortsetter å sende deg videre, åpne utvidelsen, aktiver **Streng omdirigeringslås** og last siden på nytt. Deaktiver låsen før du bruker legitim ekstern innlogging, betaling eller andre eksterne lenker.

Test først uten andre annonseblokkere, slik at det er mulig å vite hvilken utvidelse som står for blokkeringen. Ingen bygging eller npm-installasjon er nødvendig for å installere utvidelsen.

## Funksjoner

- Nettverksblokkering i Chrome med `declarativeNetRequest` (DNR), inkludert hoveddokumenter, iframes, bilder, scripts, tracking-forespørsler og flere ressurstyper. 88 håndvalgte reklame-/sporingsdomener, inkludert underdomener. Ikke komplett EasyList/EasyPrivacy.
- Popup-filter ved document_start, som stopper mange `window.open`-kall før native browser API kalles, samt kjente reklamelinker og syntetiske eksterne ny-fane-lenker.
- Streng omdirigeringslås per nettsted: fanger eksterne lenker og avbrytbare Navigation API-hendelser, med ekstra DNR-regel for tredjeparts hovednavigasjoner. Noen navigasjoner kan ikke stoppes tidlig og kan ende med Chromes blokkeringsside. Cross-origin og DNR third-party er ikke identiske begreper; låsen er med hensikt streng.
- Kosmetisk filter for et lite utvalg gjenkjennelige reklameelementer. Ingen generell skjuling av dialoger eller modaler.
- Lokal administrasjon av egne domener, unntak, streng modus og av/på-brytere. Endringer i injiserte skript/CSS krever omlasting.
- Teller for DNR-regeltreff per fane i inneværende service-worker-levetid (ikke en total for alle annonser eller pop-ups). Telleren kan nullstilles når Chrome stanser bakgrunnsarbeideren.
- Ingen telemetri, konto, nettbasert konfigurasjon eller innsamling av nettleserhistorikk. Egne domener og innstillinger lagres lokalt i Chrome.

## Begrensninger / anti-adblock

Ingen Chrome-utvidelse kan garantere at alle annonser eller omdirigeringer blir blokkert eller at den aldri oppdages. Nettsteder kan oppdage manglende nettverksressurser eller endret JavaScript-oppførsel. Denne utvidelsen forsøker ikke å skjule sin identitet, forfalske native funksjoner eller omgå verifiseringssystemer. Same-origin mellomledd, reklamer fra nettstedets eget domene, eksterne lenker som faktisk klikkes på, enkelte iframes og ikke-avbrytbare navigasjoner kan slippe gjennom. En legitim app kan også bruke popup-vindu for innlogging og betaling; bruk pausefunksjonen hvis noe ikke fungerer.

Filterlisten er statisk og liten sammenlignet med uBlock Origin Lite og AdGuard. Eksterne filterlister kunne ikke lastes ned i byggemiljøet; derfor er ingen full tredjepartsfilterliste inkludert. Listen kan redigeres i `domains.txt` og regenereres med `python build.py`, eller du kan legge til egne domener gjennom Innstillinger. Ved endring av `domains.txt`, oppdater antallet i UI og testforventningen i enhetstesten og last utvidelsen på nytt.

## Teststatus

- Node.js: 19/19 automatiserte enhetstester bestått. De bruker simulert DOM/Chrome API og tester den faktiske JavaScript-logikken, regelgenereringen, av/på, unntak og filkonsistens.
- Alle fem aktive JS-filer består `node --check`. Manifest og statisk regelsett er gyldig JSON.
- Full nettleserintegrasjon er **ikke verifisert**: Chromium 144 i byggemiljøet tillot ikke lasting av testutvidelsen (service-worker timeout; `chrome://extensions` ga `ERR_BLOCKED_BY_ADMINISTRATOR`). Nettlesertest er inkludert, men ingen bestått nettlesertest påstås.
- Ikke testet mot en bestemt offentlig reklameside eller brukerens Windows/Chrome-installasjon.

### Kjør enhetstestene

Med Node.js 20 eller nyere: Åpne PowerShell i mappen og kjør:

```powershell
node --test tests/unit.test.js
```

Den lagrede testloggen ligger i `tests/unit-results.txt`.

### Kjør integrasjonstesten lokalt (valgfritt)

Testen oppretter en lokal HTTP-server og mapper testdomener til lokal maskin. Den bruker en midlertidig Chromium-profil og krever Playwright. Ingen eksisterende Chrome-profil endres.

```powershell
py -m pip install playwright
py -m playwright install chromium
$env:CHROMIUM = (py -c "from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()")
py tests/browser_test.py
```

Ved problemer med utvidelser i headless-modus, kan du teste manuelt i vanlig Chrome. Resultatfilen `tests/results.json` opprettes kun etter at nettlesertesten gjennomføres. Testen må kjøres i et miljø som tillater upakkede utvidelser.

## Kilder og inspirasjon

- Chrome DNR API: https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest
- Chrome Scripting API: https://developer.chrome.com/docs/extensions/reference/api/scripting
- Navigation API: https://developer.chrome.com/docs/web-platform/navigation-api
- uBlock Origin Lite: https://github.com/uBlockOrigin/uBOL-home
- uBlock filter assets: https://github.com/uBlockOrigin/uAssets
- AdGuard MV3: https://kb.adguard.com/kb/adguard-browser-extension/mv3-version/
- EasyList: https://easylist.to/

Implementasjonen er egen kode. De eksterne prosjektene er inspirasjon, ikke inkluderte komponenter.
