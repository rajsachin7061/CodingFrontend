"""Run with Playwright and Chrome. Build in a temporary directory and mock all API data."""
import mimetypes
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

user = dict(id="a" * 24, name="Aditi Sharma", email="aditi@example.org")
pid = "b" * 24
problem = dict(id=pid, title="Double a number", difficulty="Easy", programmingLanguage="python",
               starterCode=dict(python="print(42)"), hiddenTestCaseCount=2,
               tags=["Math"], hints=["Trace a small number.", "", "Consider zero."],
               sampleTestCases=[dict(input="21", output="42"), dict(input="2", output="4")])
draft = dict(revision=0, drafts={})
api = {
    "/api/ai/mentor-access": dict(premium=False,limit=5,premiumLimit=25,remaining=5),
    "/api/auth/session": dict(user=user), "/api/profile": dict(user=user),
    "/api/questions": [], "/api/contest-settings": dict(showLeaderboardToUsers=False),
    "/api/problems/" + pid: problem, "/api/practice-question-data/" + pid: problem,
    "/api/compile": dict(output="42", stdout="42", code=0),
}
mentor = []
calls = []
pending = []
judge = dict(type="complete", allPassed=True, passedCount=2, totalCount=2)
inputs = []
save_modes = []
held_saves = []
saves = []

with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    build = """import {build} from 'vite';
    await build({define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('')},
                 build:{outDir:process.argv[1],emptyOutDir:false},logLevel:'warn'})"""
    subprocess.run(["node", "--input-type=module", "-e", build, folder],
                   cwd=Path(__file__).parent, check=True)
    browser = pw.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(timezone_id="America/Los_Angeles")
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def intercept(route):
        url = urlparse(route.request.url)
        if url.hostname != "app.example.org":
            return route.abort()
        calls.append(url.path)
        if url.path.startswith("/api/learning/workspace/"):
            if route.request.method == "PUT":
                data = route.request.post_data_json
                saves.append(data)
                mode = save_modes.pop(0) if save_modes else ""
                if mode == "hold":
                    held_saves.append(route)
                    return
                if mode == "offline":
                    return route.fulfill(status=503, json={})
                if data["revision"] != draft["revision"]:
                    return route.fulfill(status=409, json={})
                draft["drafts"].update(data["changes"])
                draft.update(revision=draft["revision"] + 1, language=data["language"])
                if mode == "lost-reply":
                    return route.abort()
            return route.fulfill(json=draft)
        if url.path == "/api/ai/problem-help":
            mentor.append(route.request.post_data_json)
            if len(mentor) == 3:
                return route.fulfill(status=429, json=dict(message="Daily limit reached"))
            return route.fulfill(json=dict(message="Trace the loop " + str(len(mentor))))
        if url.path == "/api/compile":
            inputs.append(route.request.post_data_json["stdin"])
            if api["/api/compile"] == "double":
                value = str(2 * int(inputs[-1]))
                return route.fulfill(json=dict(code=0, stdout=value, output=value))
        if url.path.endswith("/verify-solution"):
            if pending == ["wait"]:
                pending.append(route)
                return
            return route.fulfill(json=judge)
        if url.path.endswith("/submit-solution"):
            return route.fulfill(json=dict(message="Accepted"))
        if url.path.startswith("/api/"):
            return route.fulfill(json=api.get(url.path, {"items": []}))
        file = Path(folder) / (url.path[1:] if url.path.startswith("/assets/") else "index.html")
        mime = "text/javascript" if file.suffix == ".js" else mimetypes.guess_type(file)[0]
        return route.fulfill(path=file, content_type=mime or "text/html")

    page.route("**/*", intercept)
    page.goto("https://app.example.org/problem/" + pid)
    editor = page.locator(".cm-content").first
    try:
        editor.wait_for()
    except Exception:
        print(errors,calls[-10:],page.locator("body").inner_text()[:450])
        raise
    def click(label):
        page.get_by_role("button", name=label, exact=True).click()
    for width in [360, 768, 1024, 1440]:
        page.set_viewport_size({"width":width, "height":800})
        assert page.locator(".ws-editor").evaluate("e=>e.scrollWidth<=e.clientWidth"), width
        assert page.locator(".ws-mirror").bounding_box()["height"] > 100
    split = page.get_by_role("separator", name="Problem width")
    split.press("ArrowRight")
    assert split.get_attribute("aria-valuenow") == "45"
    page.get_by_role("separator", name="Editor height").press("ArrowUp")
    click("Focus editor")
    assert not page.locator(".problem-statement-panel").is_visible()
    page.keyboard.press("Escape")
    click("Increase font size")
    click("Wrap")
    page.get_by_role("tab", name="Hints").click()
    assert not page.locator(".hint-card").count()
    click("Show hint 1")
    assert "Trace a small number." in page.locator(".hint-list").inner_text()
    assert "Consider zero." not in page.locator(".hint-list").inner_text()
    click("Show hint 2")
    assert "two small inputs" in page.locator(".hint-list").inner_text()
    click("Show hint 3")
    assert "Consider zero." in page.locator(".hint-list").inner_text()
    click("Hide hints")
    page.get_by_role("tab", name="Statement").click()
    click("Run samples")
    page.get_by_text("1/2 passed", exact=True).wait_for()
    click("Get a hint")
    assert "Sample 2 differs on line 1" in page.locator(".hint-feedback").inner_text()
    assert inputs == ["21", "2"]
    assert page.locator(".ws-comparison pre").all_text_contents() == ["2", "4", "42"]
    assert "First difference on line 1" in page.locator(".ws-results").inner_text()
    assert page.locator(".ws-submit").is_disabled()
    assert not any(url.endswith("/verify-solution") for url in calls)
    page.locator(".ws-case-list button").first.click()
    assert page.locator(".ws-comparison pre").first.inner_text() == "21"
    api["/api/compile"] = dict(errorType="compile-time", code=1, output="Syntax error", stdout="")
    click("Run samples")
    page.get_by_text("Syntax error", exact=True).wait_for()
    assert "Skipped" in page.locator(".ws-case-list").inner_text()
    page.locator(".hint-feedback").get_by_text("Read the first compiler error", exact=False).wait_for()
    assert len(inputs) == 3
    api["/api/compile"] = "double"
    click("Run samples")
    page.get_by_text("2/2 passed", exact=True).wait_for()
    assert page.locator(".ws-submit").is_disabled()
    assert not any(url.endswith("/verify-solution") for url in calls)
    judge.update(allPassed=False, passedCount=0)
    click("Run Code")
    page.get_by_text("Hidden test 1 of 2 failed.", exact=False).wait_for()
    assert "Passed" in page.locator(".ws-case-list").inner_text()
    assert "1 skipped" in page.locator(".ws-footer").inner_text()
    page.locator(".hint-feedback").get_by_text("Try a boundary case", exact=False).wait_for()
    assert "/api/ai/problem-help" not in calls
    assert not any(path.endswith("/unlock-solution") for path in calls)
    print("Progressive, topic and last-run hints passed.")
    page.get_by_role("tab", name="AI Mentor").click()
    page.get_by_text("Standard mentor",exact=True).wait_for()
    assert not page.get_by_label("Coaching mode").count()
    click("Debug my code")
    share = page.get_by_role("checkbox", name="Include my Python code", exact=False)
    assert not share.is_checked()
    share.check()
    click("Send")
    page.get_by_text("Trace the loop 1", exact=True).wait_for()
    assert mentor[0]["workspace"] == dict(language="python", code="print(42)", run=dict(kind="hidden-failure"))
    assert not share.is_checked()
    ask = page.get_by_label("Ask AI Mentor")
    ask.fill("Why?")
    click("Send")
    page.get_by_text("Trace the loop 2", exact=True).wait_for()
    assert mentor[1]["workspace"] == dict(language="python")
    assert "print(42)" not in str(mentor[1]) and "problemContext" not in mentor[1]
    assert len(mentor[1]["messages"]) == 3
    ask.fill("What next?")
    click("Send")
    page.get_by_text("Daily limit reached", exact=False).wait_for()
    assert ask.input_value() == "What next?"
    click("Clear chat")
    assert not page.locator(".ai-message").count()
    page.get_by_role("tab", name="Hints").click()
    print("Mentor sharing, follow-ups, failure recovery and reset passed.")
    assert page.locator(".ws-submit").is_disabled()
    judge.update(allPassed=True, passedCount=2)
    api["/api/compile"] = dict(code=0, output="4", stdout="4")
    click("Input")
    click("Sample 2")
    assert page.locator(".ws-input textarea").input_value() == "2"
    assert page.locator(".ws-input pre").inner_text() == "4"
    editor.click()
    page.keyboard.press("Control+Enter")
    submit = page.get_by_role("button", name="Submit Solution")
    page.wait_for_function("!document.querySelector('.ws-submit').disabled")
    click("Submit Solution")
    page.get_by_text("Accepted", exact=True).wait_for()
    assert not page.locator(".hint-feedback").count()
    assert "/api/problems/" + pid + "/submit-solution" in calls
    pending.append("wait")
    click("Run Code")
    page.wait_for_timeout(350)
    assert len(pending) == 2
    editor.click()
    page.keyboard.press("End")
    page.keyboard.insert_text(" # changed")
    pending.pop().fulfill(json=dict(type="complete", allPassed=True, passedCount=2, totalCount=2))
    pending.clear()
    page.wait_for_timeout(800)
    assert submit.is_disabled()
    assert "changed" in draft["drafts"]["python"]["code"]
    click("Reset")
    click("Cancel")
    assert "changed" in editor.inner_text()
    page.reload()
    editor.wait_for()
    assert "changed" in editor.inner_text()
    assert page.get_by_role("button", name="Wrap").get_attribute("aria-pressed") == "true"
    assert split.get_attribute("aria-valuenow") == "45"
    language = page.get_by_label("Programming language")
    language.select_option("java")
    assert "changed" not in editor.inner_text()
    language.select_option("python")
    assert "changed" in editor.inner_text()
    pending.append("wait")
    click("Run Code")
    page.wait_for_timeout(350)
    assert len(pending) == 2
    click("Stop")
    pending.pop().fulfill(json=dict(type="complete", allPassed=True, passedCount=2, totalCount=2))
    pending.clear()
    page.get_by_text("Run stopped.", exact=True).wait_for()
    assert submit.is_disabled()
    click("Reset")
    click("Reset code")
    assert "changed" not in editor.inner_text()
    click("Input")
    assert page.locator(".ws-input textarea").input_value() == "21"
    page.goto("https://app.example.org/practice-question/" + pid)
    editor.wait_for()
    click("Run Code")
    page.wait_for_function("!document.querySelector('.ws-submit').disabled")
    assert "/api/practice-question-data/" + pid + "/verify-solution" in calls
    page.on("dialog", lambda dialog: dialog.accept())
    def replace_code(code):
        editor.click()
        page.keyboard.press("Control+a")
        page.keyboard.insert_text(code)
        page.keyboard.press("Control+s")

    saved = page.locator(".ws-status").get_by_text("Saved", exact=True)
    save_modes.append("offline")
    replace_code("print(101)")
    page.get_by_text("Retry save", exact=True).wait_for()
    page.evaluate("window.dispatchEvent(new Event('online'))")
    saved.wait_for()
    assert draft["drafts"]["python"]["code"] == "print(101)"

    save_modes.append("lost-reply")
    replace_code("print(102)")
    page.get_by_text("Retry save", exact=True).wait_for()
    saved.wait_for()
    assert draft["drafts"]["python"]["code"] == "print(102)"

    draft.update(revision=draft["revision"] + 1)
    draft["drafts"]["python"] = dict(code="remote", stdin="5")
    draft["drafts"]["java"] = dict(code="other language", stdin="")
    replace_code("my unsaved work")
    page.get_by_text("Keep my edits", exact=True).wait_for()
    assert draft["drafts"]["python"]["code"] == "remote"
    page.reload()
    page.get_by_text("Keep my edits", exact=True).wait_for()
    assert "my unsaved work" in editor.inner_text()
    click("Keep my edits")
    saved.wait_for()
    assert draft["drafts"]["python"]["code"] == "my unsaved work"
    assert draft["drafts"]["java"]["code"] == "other language"
    draft.update(revision=draft["revision"] + 1)
    draft["drafts"]["python"] = dict(code="newer server draft", stdin="7")
    replace_code("discard me")
    click("Load saved draft")
    page.get_by_text("Draft restored", exact=True).wait_for()
    assert "newer server draft" in editor.inner_text()

    before = len(saves)
    editor.click()
    for _ in range(12):
        page.keyboard.insert_text("x")
        page.wait_for_timeout(460)
    assert len(saves) > before, "Continuous typing must trigger a save"
    saved.wait_for()
    assert draft["drafts"]["python"]["code"].count("x") == 12
    print("Continuous saving, reconnect, lost response and conflict recovery passed.")
    history = "/api/practice-question-data/" + pid + "/submissions"
    item = dict(id="d"*24, problemId=pid, source="practice", language="python",
                status="Accepted", passedCount=2, totalCount=2, createdAt="2026-12-25T00:00:00Z")
    api[history] = dict(account=user["id"], items=[item])
    api[history + "/" + item["id"]] = dict(account=user["id"], language="python", code="print(808)")
    page.get_by_role("tab", name="Submissions").click()
    click("View code")
    page.locator(".sh-code pre").wait_for()
    assert page.locator(".sh-code pre").inner_text() == "print(808)"
    with page.expect_download() as download:
        click("Download")
    assert download.value.path().read_text() == "print(808)"
    click("Load in editor")
    page.wait_for_function("document.querySelector('.cm-content')?.innerText === 'print(808)'")
    assert page.locator(".ws-submit").is_disabled()
    saved.wait_for()
    assert draft["drafts"]["python"]["code"] == "print(808)"
    assert draft["drafts"]["python"]["stdin"] == "7"
    print("Private code review, download and confirmed restore passed.")
    api["/api/ai/mentor-access"] = dict(premium=True,limit=25,premiumLimit=25,remaining=22)
    page.get_by_role("tab", name="AI Mentor").click()
    page.get_by_text("22 of 25 replies left",exact=False).wait_for()
    mode=page.get_by_label("Coaching mode")
    mode.select_option("review")
    click("Send")
    page.get_by_text("Check the sharing box",exact=False).wait_for()
    assert len(mentor)==3 and not share.is_checked()
    share.check()
    click("Send")
    page.get_by_text("Trace the loop 4", exact=True).wait_for()
    assert mentor[-1]["questionSource"] == "practice"
    assert mentor[-1]["mode"]=="review"
    assert mentor[-1]["workspace"] == dict(language="python", code="print(808)")
    assert len(mentor[-1]["messages"]) == 1
    for number,key in [(5,"optimize"),(6,"interview")]:
        mode.select_option(key)
        click("Send")
        page.get_by_text("Trace the loop "+str(number),exact=True).wait_for()
        assert mentor[-1]["mode"]==key and "code" not in mentor[-1]["workspace"]
    page.goto("https://app.example.org/compiler")
    editor.wait_for()
    save_modes.append("hold")
    replace_code("first edit")
    page.wait_for_timeout(250)
    assert len(held_saves) == 1
    replace_code("latest edit")
    draft.update(revision=draft["revision"] + 1)
    held_saves.pop().fulfill(json=dict(revision=draft["revision"]))
    saved_compiler = page.locator(".compiler-heading").get_by_text("Saved", exact=True)
    saved_compiler.wait_for()
    assert draft["drafts"]["python"]["code"] == "latest edit"
    assert saves[-1]["revision"] == saves[-2]["revision"] + 1
    assert "/api/learning/workspace/compiler/editor" in calls
    print("Standalone compiler and edits during an active save passed.")
    editor.click()
    page.keyboard.press("Control+a")
    page.keyboard.insert_text("last second edit")
    page.locator(".profile-avatar-button").first.click()
    page.get_by_role("menuitem", name="Logout").click()
    page.wait_for_url("https://app.example.org/")
    assert draft["drafts"]["python"]["code"] == "last second edit"
    assert calls.index("/api/auth/logout") > max(i for i, path in enumerate(calls)
                                               if path.endswith("/workspace/compiler/editor"))
    print("Logout flush passed.")
    assert not errors, errors
    browser.close()
    print("Editor layout, samples, verification, stale runs, draft recovery and practice passed.")
