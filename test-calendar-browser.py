"""Run with Playwright and Chrome. Build in a temporary directory and mock all API data."""
import mimetypes
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

user = dict(id="a" * 24, name="Aditi Sharma", email="aditi@example.org",
            username="aditi", createdAt="2025-04-10T00:00:00Z")
calendar = dict(today="2026-12-24", days=[
    dict(date="2026-12-23", coding=2, practice=3, quizzes=1, contests=1),
    dict(date="2026-12-24", coding=1, practice=0, quizzes=0, contests=0),
])
activity = dict(account=user["id"], calendar=calendar,
                streak=dict(current=2, longest=8, activeDays=18, todayActive=True),
                week=[dict(date=f"2026-12-{18+i}", count=n)
                      for i, n in enumerate([0, 0, 0, 0, 0, 2, 1])])
api = {
    "/api/auth/session": dict(user=user),
    "/api/profile": dict(user=user, streak=activity["streak"], stats=dict(totalSolved=15,
        totalAnswered=20, totalCorrect=15, accuracy=75, completedQuizzes=2,
        earnedSolutionCredits=5, usedSolutionCredits=3, availableSolutionCredits=2,
        difficultyCounts=dict(easy=9, medium=3, hard=2, unrated=1),
        categories=dict(Java=dict(completed=10, solved=100)))),
    "/api/learning/paths": dict(account=user["id"], items=[
        dict(id="java", slug="java", name="Java", moduleCount=9, completedModules=2, progress=32,
             solvedExercises=8, exerciseCount=24, assessmentCount=1, passedAssessments=0, nextModule="Loops",
             steps=[dict(id="basics",title="Basics",questionCount=2,completed=True),
                    dict(id="loops",title="Loops",questionCount=4,canPractice=True,solvedCount=1)]),
        dict(id="rust", slug="rust", name="Rust", moduleCount=0, progress=0),
    ]),
    "/api/questions": [],
    "/api/contest-settings": dict(showLeaderboardToUsers=False),
    "/api/learning/dashboard": dict(**activity, solved=3, accuracy=None, answered=0,
                                    correct=0, goal=3, recent=[], rank=None),
    "/api/learning/activity": activity,
    "/api/learning/experience": dict(account=user["id"], total=280, level=2, levelSize=250, progress=30,
        sources=[dict(key="coding", rate=10, count=15, xp=150), dict(key="practice", rate=10, count=5, xp=50),
                 dict(key="quizzes", rate=2, count=15, xp=30), dict(key="finals", rate=50, count=1, xp=50)]),
    "/api/learning/analytics": dict(account=user["id"],
        skills=[dict(language="cpp", solved=2, attempted=3), dict(language="java", solved=1, attempted=1)],
        focus=dict(category="Java", correct=1, total=4),
        topics=dict(quiz=[dict(category="Java", correct=1, total=4), dict(category="CSS", correct=3, total=3)],
                    coding=[dict(name="Arrays", solved=1, total=2, nextId="c"*24)])),
    "/api/learning/resume": dict(account=user["id"], items=[]),
}

with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    build = """import {build} from 'vite';
    await build({build:{outDir:process.argv[1],emptyOutDir:false},logLevel:'warn'})"""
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
        if url.path == "/api/learning/submissions":
            older = "before=" in url.query
            failed = older or "status=Failed" in url.query
            item = dict(id="c"*24, problemId="b"*24, source="problem", problemSlug="double-a-number",
                        language="python", status="Failed" if failed else "Accepted",
                        verdict="Wrong answer" if failed else "Accepted", passedCount=int(not failed),
                        totalCount=1, createdAt="2026-12-25T00:00:00Z")
            return route.fulfill(json=dict(account=user["id"], items=[item], next=None if older else "cursor"))
        if url.path.startswith("/api/"):
            return route.fulfill(json=api.get(url.path, {"items": []}))
        file = Path(folder) / (url.path[1:] if url.path.startswith("/assets/") else "index.html")
        mime = "text/javascript" if file.suffix == ".js" else mimetypes.guess_type(file)[0]
        return route.fulfill(path=file, content_type=mime or "text/html")

    page.route("**/*", intercept)
    page.goto("https://app.example.org/quiz")
    page.locator(".sd-metrics").wait_for()
    assert page.locator(".activity-calendar").count() == 0
    print("Dashboard loaded without Learning Activity.")
    page.get_by_role("button", name="View all submissions").click()
    history = page.locator(".sh-history")
    history.get_by_text("Accepted", exact=True).first.wait_for(state="attached")
    history.get_by_role("button", name="Older").click()
    history.locator(".sh-entry").get_by_text("Wrong answer").wait_for()
    history.get_by_role("button", name="Newer").click()
    history.locator(".sh-entry").get_by_text("Accepted").wait_for()
    history.get_by_label("Submission status").select_option("Failed")
    history.locator(".sh-entry").get_by_text("Wrong answer").wait_for()
    print("Dashboard history filters and paging passed.")

    path = "/profile"
    page.goto("https://app.example.org" + path)
    card = page.locator(".activity-calendar")
    overview = page.locator(".profile-overview-grid")
    overview.wait_for()
    nav = page.get_by_role("navigation", name="Profile sections")
    assert nav.locator("[aria-current]").inner_text() == "Overview"
    assert not page.get_by_role("button", name="Back to Quiz").count()
    assert not card.count() and not page.locator(".language-card").count()
    assert page.locator(".profile-achievements li").count() == 4
    xp = page.locator(".profile-xp")
    xp.get_by_text("Level 2", exact=True).wait_for()
    assert "220 XP to level 3" in xp.inner_text()
    assert xp.locator("progress").evaluate("e=>e.value===30 && e.max===250")
    xp.locator("summary").click()
    assert xp.locator("li b").all_text_contents() == ["150 XP", "50 XP", "30 XP", "50 XP"]
    showcase = page.locator(".certificate-showcase")
    showcase.get_by_text("Earn your first certificate", exact=False).wait_for()
    awards = [dict(id=str(i)*36, title="Course "+str(i), path="Python", percentage=90,
                   completedAt=f"2026-11-0{i}T00:00:00Z") for i in range(1,5)]
    awards[-1].update(kind="java-100", title="Java 100 Problems Certificate")
    api["/api/certificates"] = dict(items=awards)
    page.reload()
    showcase.get_by_text("Certificates (4)").wait_for()
    assert showcase.locator("h3").all_text_contents() == ["Java 100 Problems Certificate", "Course 3", "Course 2"]
    assert showcase.get_by_role("link", name="View all").get_attribute("href") == "/profile/certificate"
    java_url = "/api/certificates/" + awards[-1]["id"]
    api[java_url] = awards[-1]
    page.evaluate("Object.defineProperty(navigator, 'clipboard', {value: undefined, configurable: true})")
    showcase.get_by_role("button", name="Copy public verification link for Java", exact=False).click()
    manual = showcase.get_by_label("Public verification link", exact=True)
    manual.wait_for()
    assert manual.input_value() == "https://app.example.org/certificate/" + awards[-1]["id"]
    with page.expect_download() as milestone:
        showcase.get_by_role("button", name="Download Java", exact=False).click()
    assert milestone.value.suggested_filename == "CodeSnipers-Java-" + awards[-1]["id"] + ".png"
    xp.locator("summary").click()
    metrics = page.locator(".profile-metrics")
    values = metrics.locator("dd")
    assert values.evaluate_all("items=>items.map(e=>e.firstChild.textContent)") == ["15", "75%", "2", "2"]
    assert metrics.locator("small").all_text_contents() == [
        "Out of 20 questions", "5 incorrect", "Excludes contests", "5 earned · 3 used"]
    assert overview.locator("progress").evaluate("e=>e.value===15 && e.max===50")
    ring = overview.locator(".profile-solved-ring")
    assert ring.evaluate("e=>getComputedStyle(e).backgroundImage.includes('60%')")
    for width in [320, 360, 768, 1350]:
        page.set_viewport_size({"width": width, "height": 900})
        assert nav.evaluate("e=>e.scrollWidth <= e.clientWidth"), width
        assert overview.evaluate("e=>e.scrollWidth <= e.clientWidth"), width
        assert metrics.evaluate("e=>[e,...e.children].every(c=>c.scrollWidth<=c.clientWidth)"), width
        assert xp.evaluate("e=>e.scrollWidth <= e.clientWidth"), width
        assert showcase.evaluate("e=>e.scrollWidth <= e.clientWidth"), width
    page.route("**/api/certificates/"+awards[1]["id"], lambda route: route.fulfill(status=404,json=dict(message="Revoked")))
    api["/api/certificates"] = dict(items=awards[2:])
    showcase.get_by_role("button", name="Download Course 2").click()
    showcase.get_by_text("Certificates (2)").wait_for()
    assert not showcase.get_by_text("Course 2").count()
    print("Empty showcase, newest awards, mobile layout and revoked award refresh passed.")
    header = page.locator(".profile-identity-card")
    assert header.locator(".profile-portrait").inner_text() == "AS"
    for text in ["Aditi Sharma", "@aditi", user["email"], "Joined Apr 2025", "2-day streak"]:
        assert text in header.inner_text(), text
    assert not header.locator(".profile-name-line span").count()
    assert page.locator(".profile-solved-ring-center strong").inner_text() == "15"
    rows = page.locator(".profile-difficulty-row")
    assert rows.locator("span").all_text_contents() == ["Easy", "Medium", "Hard", "Unrated"]
    assert rows.locator("strong").all_text_contents() == ["9", "3", "2", "1"]
    print("All-time difficulty breakdown matches the profile total.")
    nav.get_by_text("Analytics").click()
    analytics = page.locator(".profile-analytics")
    analytics.get_by_text("Review Java").wait_for()
    assert not overview.count() and not card.count()
    assert analytics.get_by_role("progressbar", name="C++ problems solved").evaluate("e=>e.value===2 && e.max===3")
    assert analytics.get_by_role("link", name="Take a quiz").get_attribute("href") == "/quiz/java"
    analytics.get_by_text("25%", exact=True).wait_for()
    analytics.get_by_label("Sort topics").select_option("high")
    assert "CSS" in analytics.locator(".sd-topics li").first.inner_text()
    analytics.get_by_role("button", name="Coding progress").click()
    analytics.get_by_text("50%", exact=True).wait_for()
    assert analytics.get_by_role("link", name="Practise Arrays").get_attribute("href") == "/problem/"+"c"*24
    for width in [320, 360, 768, 1350]:
        page.set_viewport_size({"width": width, "height": 900})
        assert analytics.evaluate("e=>e.scrollWidth <= e.clientWidth"), width
    api["/api/learning/analytics"].update(skills=[], focus=None, topics=dict(quiz=[], coding=[]))
    page.reload()
    analytics.get_by_text("Submit a solution", exact=False).wait_for()
    analytics.get_by_text("Finish a quiz", exact=False).wait_for()
    print("Language skills, topic analytics, practice links and empty states passed.")
    nav.get_by_text("Learning paths").click()
    assert not overview.count()
    languages = page.locator(".language-card")
    languages.first.wait_for()
    assert languages.count() == 2
    java = languages.first
    assert "2 / 9 modules completed" in java.inner_text()
    assert "8 / 24 exercises solved" in java.inner_text()
    assert "0 / 1 finals passed" in java.inner_text()
    assert "Loops" in java.inner_text()
    assert java.get_by_role("progressbar").get_attribute("aria-valuenow") == "32"
    assert "Rust" in languages.last.inner_text() and "Coming soon" in languages.last.inner_text()
    assert not languages.last.locator("button").count()
    for width in [360, 390, 768, 1350]:
        page.set_viewport_size({"width": width, "height": 900})
        assert java.evaluate("e=>e.scrollWidth<=e.clientWidth"), width
    nav.get_by_text("Activity").click()
    page.reload()
    card.wait_for()
    assert nav.locator("[aria-current]").inner_text() == "Activity"
    assert not page.locator(".leaderboard-panel").count()
    assert not languages.count()
    assert "24 Dec 2026" in card.locator(".ac-detail").inner_text()
    selected = card.locator("[aria-pressed=true]")
    selected.focus()
    page.keyboard.press("ArrowUp")
    assert "23 Dec 2026" in card.locator(".ac-detail").inner_text()
    assert card.locator(".ac-detail b").all_text_contents() == ["2", "3", "1", "1"]
    assert selected.get_attribute("data-level") == "4"
    assert card.locator(".ac-summary dd").first.inner_text() == "8"
    card.get_by_label("Activity type").select_option("practice")
    assert selected.get_attribute("data-level") == "2"
    assert card.locator(".ac-summary dd").first.inner_text() == "3"
    assert card.get_by_role("button", name="Next active day").is_disabled()
    card.get_by_role("button", name="Today", exact=True).click()
    card.get_by_role("button", name="Previous active day").click()
    assert "23 Dec" in card.locator(".ac-detail").inner_text()
    card.get_by_label("Activity type").select_option("all")
    card.get_by_role("button", name="Next active day").click()
    assert "24 Dec" in card.locator(".ac-detail").inner_text()
    card.locator(".ac-summary button").click()
    assert "23 Dec" in card.locator(".ac-detail").inner_text()
    for months, count in [(3, 85), (6, 177), (12, 358)]:
        card.get_by_label("Calendar range").select_option(str(months))
        assert card.locator(".ac-grid button").count() == count
    for width in [360, 390, 768, 1350]:
        page.set_viewport_size({"width": width, "height": 900})
        assert header.evaluate("e=>e.scrollWidth<=e.clientWidth && e.getBoundingClientRect().right<=innerWidth"), width
        assert card.evaluate("e=>e.getBoundingClientRect().right <= innerWidth"), (path, width)
        assert card.evaluate("e=>e.scrollWidth<=e.clientWidth"), (path, width)
        assert page.locator(".week-dot.active").count() == 2
        assert page.locator(".week-activity").evaluate("e=>e.scrollWidth<=e.clientWidth"), width
    page.go_back()
    java.wait_for()
    print(path, "calendar and section navigation passed")
    api["/api/practice/languages/java/modules"] = dict(account=user["id"],
        language=dict(name="Java",slug="java"), progress=dict(progress=32,questionCount=25),
        items=api["/api/learning/paths"]["items"][0]["steps"])
    api["/api/practice/languages/java/modules/loops/questions"] = dict(account=user["id"],items=[])
    java.get_by_role("button", name="Continue Learning").click()
    page.wait_for_url("https://app.example.org/practice/java/modules/loops")
    page.get_by_role("heading",name="Loops",exact=True).wait_for()
    print("Dynamic profile paths, quiz independence and language navigation passed.")
    user.update(name="Aditi " + "Sharma"*8, email="student"*8+"@example.org",
                createdAt=None, photo="https://invalid.example.org/missing.png")
    api["/api/profile"]["stats"] = dict(totalSolved=50, difficultyCounts=dict(easy=50, medium=0, hard=0, unrated=0))
    page.goto("https://app.example.org/profile")
    header.get_by_text("Bronze", exact=True).wait_for()
    assert "No score yet" in values.nth(1).inner_text()
    assert overview.locator("progress").get_attribute("max") == "150"
    header.get_by_text("AS", exact=True).wait_for()
    assert "Joined" not in header.inner_text()
    page.locator(".user-actions > button").first.click()
    api["/api/profile"]["stats"].update(totalSolved=1000, totalAnswered=5, totalCorrect=0,
        accuracy=0, completedQuizzes=1, difficultyCounts=dict(easy=1000, medium=0, hard=0, unrated=0))
    page.reload()
    overview.get_by_text("All badges earned").wait_for()
    assert not overview.locator("progress").count()
    assert "0%" in values.nth(1).inner_text()
    print("Profile metrics, badge progress and zero-score states passed.")
    for width in [320, 768, 1350]:
        page.set_viewport_size({"width": width, "height": 900})
        assert header.evaluate("e=>e.scrollWidth<=e.clientWidth && e.getBoundingClientRect().right<=innerWidth"), width
    header.get_by_role("link", name="Edit Profile").click()
    page.wait_for_url("https://app.example.org/profile/edit")
    expect_public = page.get_by_role("link", name="Public profile", exact=True)
    expect_public.wait_for()
    assert expect_public.get_attribute("href") == "/profile/public"
    page.go_back()
    header.get_by_role("link", name="Back to dashboard").click()
    page.wait_for_url("https://app.example.org/quiz")
    print("Responsive profile header, badge, photo fallback and navigation passed.")
    assert not errors, errors
    browser.close()
