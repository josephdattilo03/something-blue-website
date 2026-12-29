"""Offline check of the sync logic: python3 .github/scripts/test_sync_drive.py"""
import os
import shutil
import tempfile
import unittest

import sync_drive as sd


def fake_convert(src, dest):
    shutil.copy(src, dest)


class SyncTest(unittest.TestCase):
    def setUp(self):
        self.root = tempfile.mkdtemp()
        sd.ROOT = self.root
        self.downloads = []

    def tearDown(self):
        shutil.rmtree(self.root)

    def download(self, fid, dest):
        if fid == "BADFILE":
            raise IOError("403")
        self.downloads.append(fid)
        open(dest, "w").write(fid)

    def run_sync(self, files, old):
        return sd.sync("songs", files, {e["id"]: e for e in old}, "m", "mp3", fake_convert, self.download)

    def test_add_skip_change_remove(self):
        a = {"id": "AAAAAA1", "name": "Something Blue- Stubborn Fool (Oliver Instrumental).wav", "modifiedTime": "1"}
        b = {"id": "BBBBBB2", "name": "Living Room.wav", "modifiedTime": "1"}
        first = self.run_sync([a, b], [])
        self.assertEqual([e["name"] for e in first], ["Stubborn Fool", "Living Room"])
        self.assertTrue(all(os.path.exists(os.path.join(self.root, e["src"])) for e in first))

        self.downloads.clear()
        again = self.run_sync([a, b], first)
        self.assertEqual(self.downloads, [])           # unchanged: nothing re-downloaded
        self.assertEqual(again, first)

        a2 = dict(a, modifiedTime="2")
        changed = self.run_sync([a2], again)           # a edited, b deleted in Drive
        self.assertEqual(self.downloads, ["AAAAAA1"])
        self.assertEqual(len(changed), 1)
        self.assertFalse(os.path.exists(os.path.join(self.root, first[1]["src"])))

    def test_bad_download_keeps_previous_copy(self):
        good = self.run_sync([{"id": "BADFILE", "name": "x.wav", "modifiedTime": "1"}], [])
        self.assertEqual(good, [])                     # new bad file: just skipped
        prev = [{"id": "BADFILE", "src": "m/old.mp3", "modified": "0", "name": "x"}]
        self.assertEqual(self.run_sync([{"id": "BADFILE", "name": "x.wav", "modifiedTime": "1"}], prev), prev)


if __name__ == "__main__":
    unittest.main()
