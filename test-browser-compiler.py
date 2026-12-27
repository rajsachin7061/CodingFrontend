"""Run with Python Playwright and Chrome. All browser requests are intercepted."""
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

build = """
import { build } from 'vite';
const entry = 'browser-check.js';
const result = await build({logLevel:'silent',
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build:{write:false,lib:{
  entry,name:'compiler',formats:['iife']
}}});
process.stdout.write(result[0].output[0].code);
"""
bundle = subprocess.check_output(
    ["node", "--input-type=module", "-e", build], cwd=Path(__file__).parent
).decode()
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page()
    requests = []
    submissions = []
    page.on("pageerror", lambda error: print(str(error)[:180]))

    def intercept(route):
        if route.request.url == "https://app.example.org/":
            route.fulfill(content_type="text/html", body="<!doctype html><body></body>",
                          headers={"Content-Security-Policy":
                                   "frame-ancestors 'none'; base-uri 'none'; object-src 'none'"})
        elif route.request.url == "https://app.example.org/api/compile":
            body = route.request.post_data_json
            submissions.append(body)
            if body["stdin"] == "invalid":
                route.fulfill(content_type="text/html", body="<html></html>")
            else:
                route.fulfill(json=dict(output="Sample result", stdout="Sample result", code=0))
        else:
            requests.append(route.request.url)
            route.abort()

    page.route("**/*", intercept)
    page.goto("https://app.example.org/")
    page.add_script_tag(content=bundle)

    def run(code):
        result = page.evaluate("code => compiler.runJavaScript(code, new AbortController().signal)", code)
        assert page.locator("iframe").count() == 0
        return result

    assert run("console.log('Hello, Coder!'); return 4") == "Hello, Coder!\n4"
    assert run("console.log('</script>')") == "</script>"
    assert run("throw Error('example')") == "Error: example"
    assert run("console.log(typeof document, typeof window, typeof localStorage, self.origin)") == (
        "undefined undefined undefined null")
    assert run("return fetch('/private').then(()=>'sent', ()=>'blocked')") == "blocked"
    assert run("return fetch('https://other.example.org/test').then(()=>'sent', ()=>'blocked')") == "blocked"
    assert run("return 'a'.repeat(90000)").endswith("[Output truncated]")
    assert run(" " * 140000).startswith("Program exceeds")
    page.evaluate("window.ticks = 0; setInterval(() => window.ticks++, 50)")
    assert "too long" in run("while(true) {}")
    assert page.evaluate("ticks") > 10
    assert page.evaluate("""async () => {
        const controller = new AbortController();
        const result = compiler.runJavaScript('while(true) {}', controller.signal);
        setTimeout(() => controller.abort(), 100);
        return result;
    }""") is None
    assert run("return 7") == "7"
    page.evaluate("""() => {
        const frame = document.createElement('iframe');
        frame.sandbox = '';
        frame.srcdoc = compiler.previewDocument(
            '<style>p{color:red}</style><p>Preview</p><script>document.body.remove()</script>' +
            '<img src="https://other.example.org/image"><iframe src="https://other.example.org/frame"></iframe>');
        document.body.appendChild(frame);
    }""")
    preview = page.frame_locator("iframe").locator("p")
    preview.wait_for(timeout=3000)
    assert preview.evaluate("el => getComputedStyle(el).color") == "rgb(255, 0, 0)"
    assert requests == [], requests
    page.evaluate("document.querySelector('iframe').remove()")
    for main in (True, False):
        page.evaluate("main => compiler.show(main)", main)
        page.get_by_role("button", name="Run Code", exact=True).click(timeout=4000)
        page.wait_for_function("document.querySelector('.compiler-output')?.textContent.includes('Hello, Coder!')", timeout=5000)
        page.locator(".compiler-select select").select_option("html")
        page.get_by_role("button", name="Run Code", exact=True).click()
        frame = page.locator("iframe.compiler-preview")
        assert frame.get_attribute("sandbox") == ""
        page.frame_locator("iframe.compiler-preview").locator("summary").click(timeout=3000)
        page.locator(".compiler-actions .secondary-action").click()
        frame.wait_for(state="detached", timeout=3000)
        for language in ("python", "java", "cpp"):
            page.locator(".compiler-select select").select_option(language)
            page.get_by_role("button", name="Run Code", exact=True).click()
            page.locator(".compiler-output", has_text="Sample result").wait_for(timeout=4000)
            assert submissions[-1]["language"] == language
            assert submissions[-1]["stdin"] == "Coder"
            assert "Hello, " in submissions[-1]["code"]
        page.locator(".compiler-input textarea").fill("invalid")
        page.get_by_role("button", name="Run Code", exact=True).click()
        page.locator(".compiler-output", has_text="invalid response").wait_for(timeout=4000)
    assert requests == [], requests
    browser.close()
    print("Browser compiler checks passed")
