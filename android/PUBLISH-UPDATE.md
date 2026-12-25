# Push an update directly to the installed app

Channel (stable, public):
- Manifest: https://studylab-board-assist1.rdsubham27.workers.dev/app-update/version.json
- APK (base64 text): https://studylab-board-assist1.rdsubham27.workers.dev/app-update/studylab-board.apk.b64

The app checks the manifest once a day (silent offline) and from
Main menu → Check for updates. If `version` is newer than the installed
`UpdateManager.CURRENT_VERSION`, it prompts, downloads, verifies SHA-256,
and opens the system installer (install-permission handled in-app).

## Future push (no other repo changes)
1. Bump versionCode/versionName + `UpdateManager.CURRENT_VERSION`, build APK, run tests.
2. `base64 -w 76 app-debug.apk > studylab-board.apk.b64`
3. `sha256sum app-debug.apk`
4. Push only `app-update/version.json` + `app-update/studylab-board.apk.b64`
   to `ANIMAVE-E/studylab-board-assist` main via GitHub connector push_files.
5. Verify manifest URL returns the new version.

version.json shape:
```json
{"version":"1.1.0","apkUrl":"https://studylab-board-assist1.rdsubham27.workers.dev/app-update/studylab-board.apk.b64","notes":"...","sha256":"<apk sha256>"}
```
Same signing key must sign every update or Android refuses the install.
