# iOS App Store submission

Status of the iOS developer's checklist (2026-11-24), plus the listing text
and reviewer notes. Backend changes: round 1
[`BACKEND_PROMPT_APP_STORE.md`](BACKEND_PROMPT_APP_STORE.md) (done, live),
round 2 [`BACKEND_PROMPT_APP_STORE_2.md`](BACKEND_PROMPT_APP_STORE_2.md) (required items done; optional 3–5 open).

## Checklist at a glance

| Item from the iOS developer | Status |
|---|---|
| Hide Google / Facebook on iOS | ✅ app |
| Block user | ✅ app + API (`user_block/*`, server-side filtering) |
| Report → endpoint | ✅ app + API (`content_report`, mail to info@climbing.ge, admin page) |
| No guest comments | ✅ app, both platforms (summit ascents too) |
| `supportsTablet: false`, `ka` localization | ✅ app.json |
| Remove `react-native-fbsdk-next` | ✅ (and the unused Google Sign-In SDK) |
| Firebase iOS app `ge.climbing.app` | ✅ `GoogleService-Info.plist` is the iOS app (`…:ios:…`) of the same project as Android, bundle ID matches |
| Expo collaborator | ⏳ you: expo.dev → Members → invite (Admin) |
| Test account with sample data | ⏳ you: create and send privately |
| Test QR code | ✅ `docs/app_store/test_summit_qr_agmashenebeli.png` + review note below |
| App name | ⏳ you decide ("Climbing in Georgia" recommended) |
| Subtitle, descriptions EN/KA, keywords, category | ✅ drafts below |
| Privacy policy content | ✅ live, EN + KA (all data types, deletion, block / report) |
| Terms of Use: no tolerance for objectionable content | ✅ live, EN + KA (`guide_terms_of_use`, what climbing.ge/terms_of_use shows; also summit / user subdomains) |
| Contact form works from the app | ✅ `MessageController` uses `verifySmart` (backend `9183ee02`) |
| Support URL / contact | ✅ climbing.ge, info@climbing.ge |
| App icon 1024×1024, opaque | ⚠️ upscaled placeholder: replace with an export of the original artwork |
| Screenshots | iOS developer (simulator) |
| Extra, found in the audit: donations (IAP rule), Firebase iOS build setting | ✅ app (see table below) |

## 1. Code changes — done in the app

| Item | Where | Notes |
|------|-------|-------|
| Google / Facebook buttons hidden on iOS | `utils/storeRules.js` (`SOCIAL_LOGIN_ENABLED`), used by `SocialLoginButtons.jsx` | Guideline 4.8: third-party login needs Sign in with Apple next to it. iOS keeps e-mail / password. Android unchanged. Turn it back on once Sign in with Apple exists (app + backend). |
| Block user | `utils/blockedUsers.js`, `components/moderation/ModerationActions.jsx`, `components/user/BlockedUsersManager.jsx` | "Block" on comments, route / multi-pitch reviews, route / multi-pitch ascents, summit ascents, partner posts and climber profiles. A blocked climber's content is hidden everywhere (comments + replies, reviews, ascents, summit ascents + photos, partner posts, climbers directory, profile). Unblock: on their profile, or Options → "Blocked climbers". Stored on the device per account and synced with `/api/user_block/*` once the backend has it (works device-only until then). |
| Report | `components/moderation/ReportSheet.jsx`, `components/ReportButton.jsx` | In-app sheet (reason + details) → `POST /api/content_report`. Falls back to a pre-filled e-mail to info@climbing.ge while that endpoint doesn't exist. Article comments keep their existing `add_comment_complaint` endpoint. The sheet tells users reports are handled within 24 h. |
| Login required for every form (both platforms) | `ArticleComments.jsx`, `screens/summit/SubmitAscentScreen.jsx`, `ReportSheet.jsx` | Comments and summit ascents need an account (guests see a Log in card). Guests can still report, but by pre-filled e-mail instead of the API. Only About → contact message (and donations) stay open to guests. Reviews, route ascents, area conditions and partner posts already required login. |
| `supportsTablet: false` | `app.json` | iPhone only → no iPad screenshots / testing. |
| `CFBundleLocalizations: ["en", "ka"]` | `app.json` | |
| `react-native-fbsdk-next` removed | `package.json` | Also removed `@react-native-google-signin/google-signin` — unused too (CLAUDE.md: don't reintroduce either). |
| 1024×1024 opaque iOS icon | `assets/icon-ios-1024.png`, `app.json` → `ios.icon` | **Upscaled** from the 512×512 `assets/icon.png` (flattened on white). Replace it with an export from the original artwork for a sharp icon — same path, no other change needed. |

| Donations hidden on iOS | `utils/storeRules.js` (`DONATIONS_ENABLED`): floating button in `App.js`, "My donations" in `UserProfileScreen.jsx` | Guidelines 3.1.1 / 3.2.2: money paid to the developer inside an app must use In-App Purchase; only Apple-approved nonprofits may take donations outside it. The card checkout would be rejected. Android unchanged. |
| Firebase iOS build | `app.json` → `expo-build-properties` `ios.useFrameworks: "static"` | Required by `@react-native-firebase` on iOS; without it the iOS build fails. Android unaffected. |
| No ad-network / advertising ID | `firebase.json` | Added `google_analytics_registration_with_ad_network_enabled: false` (AD_ID collection was already off). The app never shows the App Tracking Transparency prompt, so answer "No" to tracking in App Privacy. |
| Photo permission text | `app.json` | One specific purpose string (ascent photo / profile picture) in both places; removed the unused "save photos" permission (the app never saves to the library). |
| Delete-account password hint | `locales/*.json` | Said social sign-ups could leave the password empty; the backend always requires it. |

Checked and fine: account deletion in-app (Options → Delete account), Terms +
Privacy checkboxes at sign-up, permissions asked only when a feature needs
them (no prompt at launch), no mention of Android / Google Play in the UI,
no plain-`http` requests, `ITSAppUsesNonExemptEncryption: false` (RSA is only
used to protect the login password — exempt), libraries ship their own iOS
privacy manifests, guests can browse the guidebook without an account.

Test before submitting: `eas build -p ios --profile preview` (or a simulator
build) — log in, block someone from a comment, check their content
disappears, unblock in Options, send a report.

## 2. Firebase and Expo — manual steps (you)

- **Firebase:** `GoogleService-Info.plist` in the repo already has
  `BUNDLE_ID = ge.climbing.app`. In the Firebase console → Project settings,
  check that this iOS app is registered there and that the plist was
  downloaded from *that* app (same `GOOGLE_APP_ID`). If not, register
  `ge.climbing.app`, download a fresh plist, replace the file.
- **Expo:** the project `climbing-in-georgia-mobile` belongs to the
  organization **`climbing-ge`** (`expo.owner` in `app.json`) → expo.dev →
  organization Settings → Members → invite the iOS developer (role
  *Developer* or *Admin* — Admin is needed to manage iOS credentials).

## 3. For App Review

**Test account** — create it yourself on the live site/app (verified e-mail,
adult birthday), log a few ascents, add favourites, and send the
credentials to the iOS developer privately. Don't put them in this repo.

**QR scanner** — test QR: [`app_store/test_summit_qr_agmashenebeli.png`](app_store/test_summit_qr_agmashenebeli.png)
(encodes `http://summit.climbing.ge/summit/agmashenebeli?make_ascent=12`,
the same format as the plates on real summits). Review note text:

> Summit QR codes are physical plates on mountain summits in Georgia. To test:
> log in with the test account → Summits → QR scanner → scan the attached QR
> image from another screen. The app opens "Record ascent" for Agmashenebeli
> peak. GPS verification will show "not verified" because you are not on the
> summit — the ascent is still recorded. You can also open any summit from the
> Summits list and tap "Record ascent" without scanning.

Ascents the reviewer records will be real rows — delete them afterwards.

**User-generated content note** (paste into Review Notes):

> Users can report any comment, review, ascent, partner post or profile
> (flag icon → reason), and block any user (their content is then hidden;
> manage in Options → Blocked climbers). Only signed-in users can post.
> Moderators review reports within 24 hours at info@climbing.ge.

## 4. Listing

**App name** — decision needed: app.json says "Climb Georgia", Google Play says
"Climbing In Georgia". Recommendation: **"Climbing in Georgia"** on both stores
(same brand as the website and Play; "climbing" + "Georgia" are what people
search). Changing `expo.name` changes the home-screen label too.

**Subtitle** (≤ 30)
- EN: `Climbing guide for Georgia` (26)
- KA: `საქართველოს ცოცვის გზამკვლევი` (29)

**Keywords** — App Store only (Google Play has no keyword field; it indexes
the title, short and full description). ≤ 100 characters, comma-separated, no
spaces. Words already in the app name / subtitle ("climbing", "Georgia",
"guide") are indexed anyway — don't repeat them.
- EN (en-US): `bouldering,crag,topo,rock,ice,alpinism,mountaineering,caucasus,kazbegi,svaneti,routes,summit,gym` (96)
- KA: `ცოცვა,ბოლდერინგი,ალპინიზმი,კლდე,მარშრუტი,ტოპო,ყინული,მწვერვალი,კავკასიონი,ყაზბეგი,სვანეთი,მცოცავი` (97)
  — only if App Store Connect offers a Georgian localization (check under
  App Information → Localizable Information); if not, the Georgian
  description/keywords go to Google Play only.

**Category:** primary **Sports**, secondary **Travel**.

**Support URL:** https://climbing.ge · **Contact:** info@climbing.ge ·
**Privacy policy:** https://climbing.ge/privacy_policy

**Description** — same text on the App Store and Google Play (en-US + ka).
Plain text, no markdown; both stores allow 4000 characters.

**EN (en-US)**

```
Rock climbing and alpinism in Georgia are among the most exciting and rapidly developing activities. The country stands out for its diversity of rock formations, stunning mountain landscapes, valleys, and still unexplored climbing areas.

Our goal is to provide detailed descriptions, systematization, and regular updates of climbing locations across Georgia. We offer route descriptions, access information, logistical support, equipment, transportation, and, if needed, professional guiding services.

Our mission is to make rock climbing in Georgia more accessible, safe, and appealing. We always welcome the involvement of the climbing community.

There are already climbing routes of various difficulty levels in Georgia, but there is still great potential for further development, making the country especially attractive for adventure-seeking climbers.

IN THE APP
• Outdoor climbing areas with sector topos and route tables (grade, height, bolts), multi-pitch routes and boulders
• Ice climbing spots, mountaineering routes and summits of the Caucasus
• Indoor climbing gyms with opening hours
• Logbook: log your ascents, rate and review routes, and record summit ascents by scanning the QR plate on top
• Offline mode: download the guidebook and use it with no signal
• Find a climbing partner, follow other climbers, see events and save your favourite areas

Available in English and Georgian.

For additional information, feel free to contact us: info@climbing.ge
```

**KA**

```
საქართველოში კლდეზე ცოცვა და ალპინიზმი ერთ-ერთი ყველაზე საინტერესო და სწრაფად განვითარებადი აქტივობაა. ქვეყანა გამოირჩევა კლდოვანი წარმონაქმნების მრავალფეროვნებით, თვალწარმტაცი მთის ლანდშაფტებით, ხეობებითა და ჯერ კიდევ აუთვისებელი საცოცი რეგიონებით.

ჩვენი მიზანია საქართველოს საცოცი ადგილების დეტალური აღწერა, სისტემატიზაცია და რეგულარული განახლება. გთავაზობთ მარშრუტების აღწერას, მისასვლელი გზის ინფორმაციას, ლოგისტიკურ მხარდაჭერას, აღჭურვილობას, ტრანსპორტირებას და, საჭიროების შემთხვევაში, პროფესიონალი გიდის მომსახურებას.

ჩვენი მისიაა, კლდეზე ცოცვა საქართველოში გავხადოთ უფრო ხელმისაწვდომი, უსაფრთხო და მიმზიდველი. ყოველთვის მივესალმებით ცოცვის საზოგადოების ჩართულობას.

საქართველოში უკვე არსებობს სხვადასხვა სირთულის მარშრუტები, თუმცა განვითარების დიდი პოტენციალი ჯერ კიდევ რჩება, რაც ქვეყანას განსაკუთრებით მიმზიდველს ხდის თავგადასავლების მოყვარული მცოცავებისთვის.

აპლიკაციაში
• საცოცი რეგიონები სექტორების ტოპოებითა და მარშრუტების ცხრილებით (სირთულე, სიმაღლე, ბოლტები), მულტიპიჩები და ბოლდერები
• ყინულზე ცოცვის ადგილები, კავკასიონის სამთო მარშრუტები და მწვერვალები
• საცოცი დარბაზები სამუშაო საათებით
• ლოგბუქი: აღნიშნეთ ასვლები, შეაფასეთ მარშრუტები და დააფიქსირეთ მწვერვალზე ასვლა QR დაფის დასკანერებით
• ოფლაინ რეჟიმი: ჩამოტვირთეთ გზამკვლევი და გამოიყენეთ ინტერნეტის გარეშე
• იპოვეთ პარტნიორი, გამოიწერეთ სხვა მცოცავები, ნახეთ ღონისძიებები და შეინახეთ რჩეული რეგიონები

ხელმისაწვდომია ქართულ და ინგლისურ ენებზე.

დამატებითი ინფორმაციისთვის დაგვიკავშირდით: info@climbing.ge
```

**Privacy policy must mention** (check climbing.ge/privacy_policy — the
backend prompt asks for this too): e-mail, name / surname, phone, date of
birth, country / city, profile photo and ascent photos, location (sent only
while recording a summit ascent, for GPS verification; the map's "My location"
button uses it on the phone only and never sends it), Firebase Analytics usage
data (no advertising ID — `firebase.json` disables AD_ID collection),
comments / reviews / partner posts, how to delete the account (in the app:
Options → Delete account), and the contact e-mail.

**App Privacy ("nutrition label") in App Store Connect:** Contact info (name,
e-mail, phone), Identifiers (user ID), User content (photos, comments /
reviews), Location (precise, app functionality only), Usage data / Diagnostics
(Firebase Analytics, analytics). Linked to the user, **not** used for
tracking.

**Age rating questionnaire:** user-generated content with reporting /
blocking → expect **12+**. "Unrestricted web access": No (the app opens only
climbing.ge pages and links climbers post on their profiles).

**Screenshots:** the iOS developer captures them from the simulator
(6.9", 1320×2868).
