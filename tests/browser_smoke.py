"""Run after npm run build, with pip install playwright and playwright install chromium."""

import json
import os
import re
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


class BuildHandler(SimpleHTTPRequestHandler):
    version = 1

    def log_message(self, *_args):
        pass

    def do_GET(self):
        if not self.path.startswith("/gym-60/"):
            self.send_error(404)
            return
        self.path = self.path.removeprefix("/gym-60")
        if self.version == 2 and self.path in ("/sw.js", "/", "/index.html"):
            if self.path == "/sw.js":
                source = (Path(self.directory) / "sw.js").read_bytes().replace(
                    b'const cacheName = prefix + ', b'const cacheName = prefix + "update:" + '
                )
                content_type = "application/javascript"
            else:
                source = (Path(self.directory) / "index.html").read_bytes().replace(
                    b"<title>GYM 60</title>", b"<title>GYM 60 updated</title>"
                )
                content_type = "text/html"
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(source)))
            self.end_headers()
            self.wfile.write(source)
            return
        super().do_GET()


def import_backup(page, backup):
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator('input[type="file"]').set_input_files(backup)
    expect(page.get_by_text("Imported 1 workouts.")).to_be_visible()


def run(browser, base_url, device, directory):
    context = browser.new_context(**device)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base_url)
    expect(page.get_by_role("heading", name="GYM 60", exact=True)).to_be_visible()

    fixture = Path(directory) / "synthetic-legacy.json"
    fixture.write_text(json.dumps({
        "version": 1, "profile": {"weightKg": 76, "heightCm": 181},
        "restDefault": 120, "active": None,
        "body": [{"date": "2026-01-01", "waist": 82}],
        "sessions": [{"id": "fixture", "day": "mon", "date": "2026-01-01T12:00:00Z",
                      "durationSec": 20000, "exercises": []}],
    }))
    page.get_by_role("button", name="Data", exact=True).click()
    import_backup(page, fixture)
    page.get_by_role("button", name="Train", exact=True).click()
    page.get_by_role("button", name="Use revised programme").click()
    page.get_by_role("button", name="New workout").click()
    page.get_by_label("Workout name").fill("Test plan")
    page.get_by_text("Add from exercise library", exact=True).click()
    page.get_by_label("Search exercises").fill("low row")
    page.get_by_role("button", name=re.compile("^Low Row")).click()
    page.get_by_role("button", name="Create custom exercise").click()
    page.get_by_label("Exercise name").last.fill("Harness custom")
    page.get_by_role("button", name="Save workout").click()
    page.get_by_role("button", name="Duplicate", exact=True).click()
    page.get_by_label("Workout name").fill("Copy plan")
    page.get_by_role("button", name="Save workout").click()
    page.get_by_role("button", name="Delete plan").click()
    page.get_by_role("button", name="Confirm", exact=True).click()
    expect(page.get_by_role("button", name="Copy plan", exact=True)).to_have_count(0)

    page.get_by_role("button", name="Data", exact=True).click()
    with page.expect_download() as download:
        page.get_by_role("button", name="Export JSON").click()
    backup = Path(directory) / "synthetic-roundtrip.json"
    download.value.save_as(backup)
    exported = json.loads(backup.read_text())
    assert exported["profile"]["weightKg"] == 76 and exported["sessions"][0]["durationSec"] == 20000
    assert exported["customExercises"][0]["name"] == "Harness custom"
    import_backup(page, backup)
    page.get_by_role("button", name="Train", exact=True).click()
    page.get_by_role("button", name="Test plan", exact=True).click()
    page.get_by_role("button", name="Start Test plan").click()
    exercise = page.locator("section").filter(has=page.get_by_role("heading", name="Low Row", exact=True))
    exercise.get_by_label("Set 1 weight").fill("42.5")
    exercise.get_by_label("Set 2 weight").fill("37.5")
    exercise.get_by_label("Set 1 weight").fill("45")
    expect(exercise.get_by_label("Set 2 weight")).to_have_value("37.5")
    expect(exercise.get_by_label("Set 3 weight")).to_have_value("45")
    expect(exercise.get_by_role("button", name="Mark set 1 done")).to_be_disabled()
    exercise.get_by_label("Set 1 reps").fill("10")
    exercise.get_by_role("button", name="Mark set 1 done").click()
    exercise.get_by_text("Set 1 · reps left (optional)").locator("select").select_option("2")
    page.get_by_role("button", name="+15", exact=True).click()
    page.get_by_role("button", name="Progress", exact=True).click()
    page.get_by_role("button", name="Train", exact=True).click()
    page.reload()
    expect(page.get_by_role("button", name="+15", exact=True)).to_be_visible()
    page.clock.install()
    page.clock.fast_forward(136_000)
    expect(page.get_by_text("Rest complete", exact=True)).to_be_visible()
    expect(exercise.get_by_label("Set 2 weight")).to_have_value("37.5")
    page.get_by_text("Low Row options", exact=True).click()
    page.get_by_role("button", name="Add set", exact=True).click()
    expect(exercise.get_by_label("Set 4 weight")).to_have_value("45")
    page.get_by_role("button", name="Remove last uncompleted set", exact=True).click()
    expect(exercise.get_by_label("Set 4 weight")).to_have_count(0)
    page.get_by_role("button", name="Substitute", exact=True).click()
    page.get_by_text("Choose replacement", exact=True).click()
    page.get_by_role("button", name=re.compile("^T-Bar Row")).click()
    expect(page.get_by_text("Skipped · 1 sets logged")).to_be_visible()
    page.get_by_label("Switch remaining workout").select_option(label="Workout C")
    expect(page.get_by_text("Skipped · 1 sets logged")).to_be_visible()
    page.get_by_role("button", name="Pause", exact=True).click()
    page.reload()
    expect(page.get_by_role("button", name="Resume", exact=True)).to_be_visible()
    before = page.evaluate("JSON.parse(localStorage.getItem('gym60:v1')).active.elapsedSec")
    page.clock.fast_forward(8 * 60 * 60 * 1000)
    page.reload()
    expect(page.get_by_text("Session recovered after inactivity.", exact=False)).to_be_visible()
    assert page.evaluate("JSON.parse(localStorage.getItem('gym60:v1')).active.elapsedSec") == before

    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    context.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    expect(page.get_by_role("button", name="Resume", exact=True)).to_be_visible()
    page.get_by_role("button", name="Finish", exact=True).click()
    page.get_by_role("button", name="Save session", exact=True).click()
    page.get_by_role("button", name="Progress", exact=True).click()
    expect(page.get_by_role("heading", name="History (2)")).to_be_visible()
    expect(page.get_by_text("unusually long", exact=False)).to_be_visible()
    local = json.loads(page.evaluate("localStorage.getItem('gym60:v1')"))
    assert local["sessions"][1]["exercises"][0]["sets"][0]["rir"] == 2

    context.set_offline(False)
    BuildHandler.version = 2
    page.evaluate("navigator.serviceWorker.ready.then(registration => registration.update())")
    page.wait_for_function("navigator.serviceWorker.getRegistration().then(registration => !!registration.waiting)")
    page.close()
    updated = context.new_page()
    updated.goto(base_url)
    updated.wait_for_function("caches.keys().then(keys => keys.some(key => key.includes('update:')) && keys.length === 1)")
    context.set_offline(True)
    updated.reload(wait_until="domcontentloaded")
    expect(updated.get_by_role("heading", name="GYM 60", exact=True)).to_be_visible()
    expect(updated).to_have_title("GYM 60 updated")
    assert json.loads(updated.evaluate("localStorage.getItem('gym60:v1')"))["sessions"] == local["sessions"]
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    handler = partial(BuildHandler, directory=str(Path("dist").resolve()))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, TemporaryDirectory() as directory, sync_playwright() as playwright:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = playwright.chromium.launch(executable_path=os.environ.get("GYM60_CHROMIUM"))
        run(browser, f"http://127.0.0.1:{server.server_port}/gym-60/", playwright.devices["iPhone 13"], directory)
        browser.close()
        server.shutdown()
    print("Passed: mobile workout flows, legacy and round-trip import, timer reload, offline save and worker update.")
