"""Copy photos and songs from the band's Google Drive folders into the repo.

Run by .github/workflows/sync-drive.yml. Folder IDs come from content.json,
the API key from the DRIVE_API_KEY secret. Writes media.json, which the site reads.

- songs (any audio) -> assets/media/songs/<name>.mp3  (192 kbps)
- photos (any image) -> assets/media/photos/<name>.jpg (max 1600px, auto-rotated)
- unchanged files (same Drive modifiedTime) are skipped; files removed from Drive are removed here.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
API = "https://www.googleapis.com/drive/v3/files"


def drive_list(folder, kind, key):
    # shortcut: one page of 1000 files per folder; add nextPageToken paging if a folder ever holds more.
    q = f"'{folder}' in parents and trashed=false and mimeType contains '{kind}/'"
    url = API + "?" + urllib.parse.urlencode({
        "q": q, "key": key, "pageSize": 1000, "orderBy": "name",
        "fields": "files(id,name,modifiedTime)",
    })
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.load(r)["files"]


def drive_download(file_id, key, dest):
    url = f"{API}/{file_id}?alt=media&key={urllib.parse.quote(key)}"
    with urllib.request.urlopen(url, timeout=600) as r, open(dest, "wb") as f:
        shutil.copyfileobj(r, f, 1 << 20)


def to_mp3(src, dest):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-vn",
                    "-codec:a", "libmp3lame", "-b:a", "192k", dest], check=True)


def to_jpg(src, dest):
    subprocess.run(["convert", src + "[0]", "-auto-orient", "-resize", "1600x1600>",
                    "-background", "white", "-flatten", "-strip", "-quality", "82", dest], check=True)


def song_title(filename):
    name = re.sub(r"\.[^.]+$", "", filename)
    name = re.sub(r"^something blue\s*-\s*", "", name, flags=re.I)
    return re.sub(r"\s*\([^)]*\)", "", name).strip() or filename


def slug(text, file_id):
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:50] or "file"
    return f"{s}-{file_id[:6]}"   # id suffix: two Drive files may share a name


def sync(kind, files, old, outdir, ext, convert, download):
    """Return the new manifest entries for one folder. old: {id: entry} from the last run."""
    os.makedirs(os.path.join(ROOT, outdir), exist_ok=True)
    entries = []
    for f in files:
        prev = old.get(f["id"])
        if prev and prev["modified"] == f["modifiedTime"] and os.path.exists(os.path.join(ROOT, prev["src"])):
            entries.append(prev)
            continue
        src = f"{outdir}/{slug(os.path.splitext(f['name'])[0], f['id'])}.{ext}"
        with tempfile.TemporaryDirectory() as tmp:
            raw = os.path.join(tmp, "in" + os.path.splitext(f["name"])[1])
            try:
                download(f["id"], raw)
                convert(raw, os.path.join(ROOT, src))
            except Exception as e:   # one bad file must not stop the rest from syncing
                print(f"skipped {kind} {f['name']!r}: {e}", file=sys.stderr)
                if prev:
                    entries.append(prev)
                continue
        if prev and prev["src"] != src:
            _remove(prev["src"])
        entry = {"id": f["id"], "src": src, "modified": f["modifiedTime"]}
        if kind == "songs":
            entry["name"] = song_title(f["name"])
        entries.append(entry)
        print(f"added {kind}: {f['name']} -> {src}")
    keep = {e["id"] for e in entries}
    for fid, e in old.items():
        if fid not in keep:
            _remove(e["src"])
            print(f"removed {kind}: {e['src']}")
    return entries


def _remove(rel):
    path = os.path.join(ROOT, rel)
    if os.path.exists(path):
        os.remove(path)


def main():
    key = os.environ.get("DRIVE_API_KEY")
    if not key:
        sys.exit("DRIVE_API_KEY is not set")
    with open(os.path.join(ROOT, "content.json")) as f:
        google = json.load(f).get("google", {})
    manifest_path = os.path.join(ROOT, "media.json")
    old = {"photos": [], "songs": []}
    if os.path.exists(manifest_path):
        with open(manifest_path) as f:
            old.update(json.load(f))

    download = lambda fid, dest: drive_download(fid, key, dest)
    out = dict(old)
    for kind, folder, mime, outdir, ext, convert in [
        ("photos", google.get("photosFolderId"), "image", "assets/media/photos", "jpg", to_jpg),
        ("songs", google.get("songsFolderId"), "audio", "assets/media/songs", "mp3", to_mp3),
    ]:
        if not folder:
            continue
        files = drive_list(folder, mime, key)   # a listing failure aborts the run: never wipe media on an API error
        out[kind] = sync(kind, files, {e["id"]: e for e in old[kind]}, outdir, ext, convert, download)

    with open(manifest_path, "w") as f:
        json.dump(out, f, indent=2)
        f.write("\n")


if __name__ == "__main__":
    main()
