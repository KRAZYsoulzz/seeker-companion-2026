# Seeker Companion — App Store checklist

This list is what still has to be done in Apple’s portals, with signing credentials, or with a decision only the account owner can make. The repo changes in this pass cover the in-app privacy manifest, photo-add purpose string, local-data erasure, error handling, and the legal pages. They do not submit the app.

Bundle ID: `com.soulzz.seekercompanion2026`  
Version: `1.2.0` (build number comes from EAS, because `eas.json` uses remote app versioning)  
Privacy policy: `https://seekercompanion2026.netlify.app/privacy.html`  
Support URL: `https://seekercompanion2026.netlify.app/support.html`

The app has no sign-in. Guideline 5.1.1(v) account deletion does not apply. Erase All Local Data (information button on each tab) deletes the on-device records instead.

## Before you archive

- [ ] Deploy this commit to Netlify so `/privacy.html` and `/support.html` match the binary. Confirm both URLs load in a private browser and are not the app shell.
- [ ] Put a monitored support email on `public/support.html` and in App Store Connect. The page explains the app, but review can reject a support URL with no way to reach you (Guideline 1.5).
- [ ] Enroll in the Apple Developer Program with the Apple ID that will own the app, accept the latest Program License Agreement, and complete tax and banking if the app will be paid.
- [ ] In App Store Connect, create the app record for `com.soulzz.seekercompanion2026` (SKU is your choice). Set the name **Seeker Companion**.
- [ ] Create the iOS distribution certificate and App Store provisioning profile. EAS can hold these (`eas credentials`). Do not commit `.p12`, `.p8`, or `.mobileprovision` files.
- [ ] Build and submit with the **production** EAS profile (`eas build --platform ios --profile production`, then `eas submit`). Do not submit a development-client build. The dev menu is not for App Review.
- [ ] Let EAS auto-increment the build number. Do not reuse a build number Apple has already accepted.
- [ ] While the build is in review, do not publish an Expo update to the `production` channel. The app checks for updates on launch, so a reviewer can receive a different JavaScript bundle than the one you tested.

## App Store Connect metadata

- [ ] Subtitle, promotional text, description, keywords, and copyright. Suggested category: Business or Productivity. There are no in-app purchases.
- [ ] Age rating questionnaire. The app is a field-work log with no unrestricted web, no user-generated public content, and no restricted themes.
- [ ] Support URL: the live support page above. Marketing URL is optional.
- [ ] Privacy Policy URL: the live privacy page above. This is required even though the app does not collect data.
- [ ] App Privacy questionnaire: **Data Not Collected**. Tickets, notes, mileage, and scope text stay on device. Saving a diagram writes to the user’s photo library and is not collection. The Expo update check does not include those records. Do not add a tracking domain or the App Tracking Transparency prompt; the app does not track.
- [ ] Export compliance: the app only uses standard HTTPS. `ITSAppUsesNonExemptEncryption` is already `false` in `app.json`. In App Store Connect, answer that the app does not use non-exempt encryption. You can usually skip uploading documentation.
- [ ] Price: free or paid. There is no digital goods checkout, so no in-app purchase is required.
- [ ] Content rights: confirm you can publish the carrier billing rules shipped in the app. If any wording is copied from a carrier’s schedule, be ready to explain that to App Review.
- [ ] Screenshots for every size App Store Connect marks required. This binary is iPhone only (`supportsTablet` is false), so iPad screenshots are not required unless you later turn tablet support on. Capture 6.7-inch iPhone shots at minimum, plus 6.5-inch if the portal still asks. Use a production or release build, not Expo Go.
- [ ] App icon: `assets/icon.png` is already 1024×1024 RGB with no alpha channel. Upload that file if Connect asks for a separate marketing icon.
- [ ] Review contact name, phone, and email.
- [ ] Review notes (no demo account). Paste something like:

  ```
  Seeker Companion does not have an account or login.
  Open the Ticket tab and tap + to add a service, tarp, or expense.
  The Rules tab is a searchable carrier reference.
  The Scope tab records exterior damage and can save a diagram to Photos (add-only permission).
  Privacy Policy, Support, and Erase All Local Data are behind the information button on each tab.
  ```

## TestFlight

- [ ] Upload the production build and wait for processing.
- [ ] Answer the export-compliance prompt if TestFlight asks again (same “No” as above).
- [ ] Add internal testers first. External testing needs Beta App Review.
- [ ] On a real iPhone, walk through: add a service, export CSV, open P&L, expand a carrier, save a scope diagram (allow photo add, then deny and confirm Settings is offered), open Privacy Policy, and erase local data on a test device you can repopulate.

## Already handled in the project

- Privacy manifest entries in `app.json` (`ios.privacyManifests`) for UserDefaults, file timestamps, disk space, and system boot time. Prebuild writes `PrivacyInfo.xcprivacy`. Tracking is off and collected-data types are empty.
- `NSPhotoLibraryAddUsageDescription` only. The app does not request photo-library read access, microphone, camera, location, contacts, or tracking.
- In-app privacy policy, support link, update check, and erase-all-local-data.
- Corrupt saved data is sanitized on load so a bad record does not crash the ticket list.
- Share, export, and diagram save failures surface an alert instead of failing silently.
- Empty states on Ticket, P&L, Rules search, and Scope quadrants.
- VoiceOver labels on the tab bar and icon-only controls, Dynamic Type left on (tab labels capped so the bar can grow), and secondary text lifted to meet contrast on the dark background.
- Hidden five-tap update gesture removed. Check for Updates is visible under Privacy & data.
