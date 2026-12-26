"""Run with Python Playwright and Chrome. No external services are contacted."""
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

build = """
import { build } from 'vite';
const result = await build({logLevel:'silent', build:{write:false,
  lib:{entry:'src/progressSync.js',name:'progress',formats:['iife']}
}});
process.stdout.write(result[0].output[0].code);
"""
bundle = subprocess.check_output(
    ["node", "--input-type=module", "-e", build], cwd=Path(__file__).parent
).decode()

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome", headless=True)
    context = browser.new_context()
    context.route("**/*", lambda route: route.fulfill(body="<html></html>", content_type="text/html"))
    page = context.new_page()
    sender = context.new_page()
    for tab in (page, sender):
        tab.goto("https://app.example.org/")
        tab.add_script_tag(content=bundle)

    page.clock.install()
    page.evaluate("""() => {
      window.reads = 0;
      window.stopSync = progress.watchProgress(async signal => {
        window.signal = signal;
        if (++window.reads === 1) await new Promise(done => window.releaseRead = done);
      });
    }""")
    sender.evaluate("progress.notifyProgress()")
    page.wait_for_timeout(350)
    assert page.evaluate("reads") == 1
    page.evaluate("releaseRead()")
    page.wait_for_function("reads === 2", timeout=3000)

    page.evaluate("Object.defineProperty(document, 'hidden', {value:true, configurable:true})")
    page.clock.fast_forward(61000)
    page.clock.fast_forward(500)
    assert page.evaluate("reads") == 2
    page.evaluate("""() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
    }""")
    page.wait_for_function("reads === 3", timeout=3000)
    page.clock.fast_forward(61000)
    page.wait_for_function("reads === 4", timeout=3000)
    page.evaluate("stopSync()")
    sender.evaluate("progress.notifyProgress()")
    page.evaluate("window.dispatchEvent(new Event('online'))")
    page.clock.fast_forward(61000)
    page.wait_for_timeout(350)
    assert page.evaluate("signal.aborted && reads === 4")
    browser.close()
    print("Progress refresh, visibility, queued notifications and cleanup passed.")
