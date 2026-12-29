# something-blue-website

## Editing the site (no coding needed)

Everything the site says lives in **`content.json`**: listen lines, shows, on-tape lines, contact.
Open it on GitHub, click the pencil, change the words between quotes, and commit.
Shows use `YEAR-MONTH-DAY` dates and hide themselves once the date has passed.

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
