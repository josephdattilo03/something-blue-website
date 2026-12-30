# something-blue-website

## Editing the site (no coding needed)

**Shows and panel links** are edited in the [Website Dynamic Content sheet](https://docs.google.com/spreadsheets/d/1MUg3aKbXV0AMKebLb_ifcZ87GHNtQJT8m0Msh-kQnow) (its *Read me* tab has the rules).
The site reads it every time someone opens the page (`sheet.js` checks it). It is strict: if any row breaks a rule, or Google can't be reached,
the site ignores the sheet and shows the backup copy in `content.json`, and the browser console lists each mistake by tab and row.
Rule check: `node tests/sheet.test.js`.
The sheet must stay viewable by anyone with the link. Shows stay on the site after their date, crossed out.

**Photos** and **drum-kit songs** come from two Google Drive folders (IDs in `content.json` under `google`).
Drop files in the folders; every 6 hours a GitHub Action copies anything new into the repo (`assets/media/`),
turns songs into MP3s and shrinks photos, and updates `media.json`. Files deleted from Drive are deleted here too.
To sync right away: GitHub → **Actions** → **Sync photos and songs from Google Drive** → **Run workflow**.
Don't edit `media.json` or `assets/media/` by hand; the next sync overwrites them.

One-time setup (whoever runs the site):
1. Share both Drive folders as *Anyone with the link → Viewer*.
2. In Google Cloud Console, create an API key restricted to the **Google Drive API** only, with application restriction **None** (it runs on GitHub's servers, not a website).
3. In the GitHub repo: **Settings → Secrets and variables → Actions → New repository secret**, name `DRIVE_API_KEY`, paste the key.

Until the first sync, photos fall back to `fallbackPhotos` and the drum kit stays silent.

Preview locally with `python3 -m http.server` and open http://localhost:8000 (opening the file directly won't load `content.json`).
