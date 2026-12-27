"""Run production UI, API and an isolated MongoDB with a mocked managed compiler."""
import os
from pathlib import Path
import socket
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parent
db_binary = os.environ.get("MONGOD_BINARY", "mongod")
def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]

fixture = """
import http from 'node:http';
import {createHash} from 'node:crypto';
import mongoose from 'mongoose';
import {connectDb, AuthSession, User, Question, Problem, Language, Submission} from './server/db.js';
import {handleApiRequest} from './server/apiHandler.js';
import {handlePageRequest} from './server/pageHandler.js';
import {startAssessmentScheduler} from './server/assessments.js';
const [dbPort,port,dist]=process.argv.slice(1);
Object.assign(process.env, {MONGODB_URI:'mongodb://127.0.0.1:'+dbPort, MONGODB_DB_NAME:'isolated',
  CORS_ORIGIN:'http://127.0.0.1:'+port, COMPILER_PROVIDER:'onlinecompiler',
  ONLINECOMPILER_API_URL:'https://api.onlinecompiler.io/api/v2/piston',
  ONLINECOMPILER_API_KEY:'mock-assessment.key',NODE_ENV:'test',RENDER:'',TRUSTED_PROXY_HOPS:'1'});
globalThis.fetch=async (url, options)=>{
  if (!url.startsWith(process.env.ONLINECOMPILER_API_URL+'/') ||
      options.headers.Authorization !== process.env.ONLINECOMPILER_API_KEY) throw new Error('Unexpected provider request');
  return Response.json(url.endsWith('runtimes')?[{language:'python',version:'3.12'},{language:'java',version:'21'}]:{run:{code:0,stdout:'42',stderr:''}});
};
await connectDb();
const user=await User.create({name:'Test Student',email:'test@example.org',passwordHash:'$argon2id$test'});
for(const role of ['user','admin']) await AuthSession.create({role,userId:user._id,cookieVersion:1,
  tokenHash:createHash('sha256').update(role.padEnd(43,'t')).digest('hex'),expiresAt:new Date(Date.now()+600000)});
await Language.create({name:'Python',slug:'python'});
await Question.create({category:'Python',question:'What is 2 + 2?',options:['4','5'],answer:'4'});
await Problem.create({title:'Output 42',slug:'output-42',difficulty:'Easy',programmingLanguage:'python',
  starterCode:{python:'print(1)'},sampleTestCases:[{input:'1',output:'42'}],hiddenTestCases:[{input:'secret',output:'42'}]});
await Submission.insertMany(Array.from({length:99},()=>({userId:user._id,problemId:new mongoose.Types.ObjectId(),
  language:'java',status:'Accepted',verdict:'Accepted',passedCount:1,totalCount:1})));
startAssessmentScheduler();
http.createServer(async(req,res)=>{
  // Simulate separate student and admin networks in this loopback fixture.
  req.headers['x-forwarded-for'] = req.headers['x-profile-fixture'] ? '192.0.2.3' :
    req.headers.cookie?.includes('dev-leaders-admin=') ? '192.0.2.1' : '192.0.2.2';
  if(!await handleApiRequest(req,res))handlePageRequest(req,res,dist);
})
.listen(Number(port),'127.0.0.1',()=>console.log('ready'));
"""
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    build = """import {build} from 'vite';
    await build({define:{'import.meta.env.VITE_API_BASE_URL':JSON.stringify('')},
                 build:{outDir:process.argv[1],emptyOutDir:false},logLevel:'error'})"""
    dist = str(Path(folder) / "dist")
    subprocess.run(["node","--input-type=module","-e",build,dist],cwd=root,check=True)
    mongo, port = str(free_port()), str(free_port())
    base = "http://127.0.0.1:" + port
    db = subprocess.Popen([db_binary,"--dbpath",folder,"--port",mongo,"--bind_ip","127.0.0.1"],stdout=subprocess.DEVNULL)
    server = subprocess.Popen(["node","--input-type=module","-e",fixture,mongo,port,dist],cwd=root.parent / "CodingBackend",stdout=subprocess.PIPE)
    try:
        assert server.stdout.readline().strip() == b"ready"
        browser = pw.chromium.launch(channel="chrome",headless=True)
        page = browser.new_page(viewport=dict(width=1440,height=960))
        page.route("**/*",lambda route: route.continue_() if route.request.url.startswith(base+"/") else route.abort())
        page.set_default_timeout(6000)
        errors = []
        page.on("pageerror",lambda error: errors.append(str(error)))
        page.on("dialog",lambda dialog: dialog.accept())
        page.on("response",lambda r: print(r.status,r.url) if r.status>=400 else None)
        def login(role):
            page.context.clear_cookies()
            if role:
                page.context.add_cookies([dict(name="dev-leaders-"+role,value=role.ljust(43,"t"),url=base)])
        def click(name):
            page.get_by_role("button",name=name,exact=True).first.click()
        login("admin")
        page.goto(base + "/admin")
        click("Problem Management")
        page.get_by_text("Practice", exact=True).first.click()
        click("Modules")
        click("Create Module")
        page.get_by_label("Module type").select_option("final_assessment")
        page.get_by_label("Module Title").fill("Python final")
        page.get_by_label("Publication").select_option("published")
        page.get_by_label("MCQ · What", exact=False).check()
        page.get_by_label("Problem · Output", exact=False).check()
        page.get_by_text("2 selected · 2 marks").wait_for()
        page.get_by_label("Record tab hides",exact=False).check()
        click("Save Module")
        page.get_by_text("1. Python final").first.wait_for()
        print("Published through the existing module form")
        login("user")
        page.goto(base+"/profile?view=paths")
        click("Start Assessment")
        page.get_by_text("What is 2 + 2?",exact=True).wait_for()
        attempt = page.url
        page.goto(base+"/profile?view=paths")
        page.get_by_role("link",name="Resume Assessment").click()
        page.wait_for_url(attempt)
        page.set_viewport_size(dict(width=360,height=800))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        click("Submit Assessment")
        click("Confirm submission")
        page.get_by_text("Failed", exact=False).first.wait_for()
        page.goto(base+"/profile?view=paths")
        click("Retry Assessment")
        page.get_by_text("What is 2 + 2?",exact=True).wait_for()
        page.wait_for_timeout(700)
        def lose_reply(route):
            route.fetch()
            route.abort()
        page.route("**/api/assessments/*/save",lose_reply,times=1)
        click("4")
        page.get_by_text("Save failed.",exact=False).wait_for()
        page.evaluate("window.dispatchEvent(new Event('online'))")
        expect(page.locator(".exam-bar small")).to_have_text("Saved")
        click("Mark for Review")
        click("Save & Next")
        editor = page.locator(".cm-content").first
        page.route("**/api/assessments/*/save",lambda route: route.abort(),times=1)
        editor.click()
        page.keyboard.press("Control+a")
        page.keyboard.insert_text("print(42)")
        page.get_by_text("Save failed.",exact=False).wait_for()
        page.reload()
        expect(page.locator(".exam-bar small")).to_have_text("Saved")
        page.reload()
        expect(page.locator(".exam-palette button").first).to_have_attribute("data-state","review")
        expect(page.locator(".exam-question .answer-option").first).to_have_attribute("aria-pressed","true")
        click("Save & Next")
        expect(editor).to_have_text("print(42)")
        for width in [360,768,1440]:
            page.set_viewport_size(dict(width=width,height=880))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        click("Run Code")
        expect(page.locator(".ws-submit")).to_be_enabled()
        assert not page.locator(".ws-get-hint").count()
        click("Submit Solution")
        page.get_by_text("Accepted solution recorded",exact=False).wait_for()
        click("Submit Assessment")
        page.get_by_text("1 of 1 coding solutions submitted",exact=False).wait_for()
        click("Confirm submission")
        page.get_by_text("Passed · 100%",exact=True).wait_for()
        print("Resume, code, MCQ and result passed")
        page.goto(base+"/profile")
        xp = page.locator(".profile-xp")
        expect(xp).to_contain_text("1,040 XP total")
        expect(xp).to_contain_text("Level 5")
        expect(xp).to_contain_text("210 XP to level 6")
        print("Profile XP includes 99 solves and one passed final")
        showcase = page.locator(".certificate-showcase")
        expect(showcase).to_contain_text("Certificates (1)")
        assert "Java 100" not in showcase.inner_text()
        page.context.grant_permissions(["clipboard-read", "clipboard-write"], origin=base)
        showcase.get_by_role("button", name="Copy public verification link", exact=False).click()
        expect(showcase).to_contain_text("Verification link copied.")
        copied = page.evaluate("navigator.clipboard.readText()")
        assert copied == base + showcase.locator(".showcase-actions a").get_attribute("href")
        with page.expect_download() as award_file:
            showcase.get_by_role("button", name="Download", exact=False).click()
        assert award_file.value.path().read_bytes().startswith(bytes.fromhex("89504e47"))
        showcase.locator(".showcase-actions a").click()
        page.wait_for_url(copied)
        page.get_by_text("Verified certificate",exact=True).wait_for()
        print("Certificate showcase, public clipboard link and PNG download passed")
        page.goto(base+"/profile?view=paths")
        card = page.locator(".language-card").first
        expect(card.get_by_role("progressbar")).to_have_attribute("aria-valuenow", "100")
        expect(card).to_contain_text("1 / 1 finals passed")
        card.get_by_role("button",name="Review Course").click()
        page.wait_for_url(base+"/practice/python")
        page.goto(base+"/profile?view=paths")
        card.get_by_role("link",name="View Certificate").click()
        page.get_by_text("Verified certificate",exact=True).wait_for()
        print("Profile start, resume, retry, review and certificate navigation passed")
        page.goto(base+"/profile/certificate")
        page.get_by_role("link",name="View Certificate",exact=True).click()
        page.get_by_text("Verified certificate",exact=True).wait_for()
        with page.expect_download() as download:
            click("Download Certificate")
        assert download.value.path().read_bytes().startswith(bytes.fromhex("89504e47"))
        assessment_url = page.url
        page.goto(base+"/profile/certificate")
        java = page.locator(".java-certificate-card")
        expect(java).to_contain_text("99/100")
        assert not java.locator("button").count()
        status = page.evaluate("""async () => (await fetch('/api/problems/output-42/submit-solution', {
            method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Protection':'1'},
            body:JSON.stringify({language:'java',code:'class Main { public static void main(String[] args) { System.out.println(42); } }'})
        })).status""")
        assert status == 201, status
        page.reload()
        java.get_by_role("link",name="View Certificate").click()
        page.get_by_text("Verified certificate",exact=True).wait_for()
        assert "Test Student" in java.inner_text()
        for width in [360,768,1440]:
            page.set_viewport_size(dict(width=width,height=960))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        with page.expect_download() as java_download:
            click("Download Certificate")
        assert java_download.value.path().read_bytes().startswith(bytes.fromhex("89504e47"))
        print("Java 99-to-100 milestone, verification and PNG download passed")
        login(None)
        page.reload()
        page.get_by_text("Verified certificate",exact=True).wait_for()
        page.goto(assessment_url)
        page.get_by_text("Verified certificate",exact=True).wait_for()
        login("admin")
        page.goto(base+"/admin")
        click("Problem Management")
        page.get_by_text("Practice",exact=True).first.click()
        click("Modules")
        page.get_by_text("2 of 2 completed",exact=False).wait_for()
        click("Revoke")
        click("Restore")
        page.get_by_text("View certificate",exact=True).first.wait_for()
        assert not errors,errors
        print("Certificate list, PNG download and public verification passed")
        page.set_extra_http_headers({"X-Profile-Fixture": "1"})
        login("user")
        page.goto(base+"/profile")
        page.get_by_role("link", name="Public profile", exact=True).click()
        publish = page.get_by_role("button", name="Publish profile", exact=True)
        def check_primary(label):
            button = page.get_by_role("button", name=label, exact=True)
            expect(button).to_be_enabled()
            expect(button).to_have_css("background-color", "rgb(41, 75, 185)")
            expect(button).to_have_css("color", "rgb(255, 255, 255)")
        for width in [320, 390, 768, 1440]:
            page.set_viewport_size(dict(width=width, height=720))
            expect(publish).to_be_in_viewport(ratio=1)
            expect(publish).to_be_disabled()
            expect(page.get_by_role("button", name="Save draft")).to_be_visible()
        page.get_by_label("Public handle").fill("Test_Dev")
        page.get_by_text("Handle available").wait_for()
        page.get_by_label("Public display name").fill("Ada Example")
        page.get_by_label("Professional headline").fill("Developer & teacher")
        page.get_by_label("GitHub", exact=True).fill("https://github.com/example")
        click("Add project")
        page.get_by_label("Project title").fill("Learning journal")
        page.get_by_label("Daily learning activity", exact=False).check()
        page.locator(".dp-editor summary").click()
        page.get_by_label("Java 100 Problems Certificate", exact=False).check()
        click("Preview")
        page.get_by_role("heading", name="Ada Example").wait_for()
        expect(page.locator(".dp-content")).to_contain_text("Learning journal")
        click("Back to editor")
        expect(publish).to_be_visible()
        expect(publish).to_be_disabled()
        check_primary("Save draft")
        click("Save draft")
        page.get_by_text("Private draft saved.").wait_for()
        check_primary("Publish profile")
        url = base + "/u/test_dev"
        # APIRequestContext does not inherit the page's profile fixture header.
        preview_response = page.request.get(base+"/api/public/profiles/test_dev",
                                            headers={"X-Profile-Fixture": "1"})
        assert preview_response.status == 404, preview_response.status
        click("Publish profile")
        page.get_by_text("Profile published.").wait_for()
        page.get_by_label("Professional headline").fill("Developer and teacher")
        check_primary("Update live profile")
        click("Update live profile")
        page.get_by_text("Profile published.").wait_for()
        click("Copy profile link")
        assert page.evaluate("navigator.clipboard.readText()") == url
        login(None)
        page.goto(url)
        page.get_by_role("heading", name="Ada Example").wait_for()
        expect(page.locator(".dp-content")).to_contain_text("Java 100 Problems Certificate")
        assert "test@example.org" not in page.locator("body").inner_text()
        assert page.locator(".activity-calendar").is_visible()
        for width in [320, 768, 1440]:
            page.set_viewport_size(dict(width=width,height=960))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        login("user")
        page.goto(base+"/profile/public")
        click("Unpublish")
        page.get_by_text("Profile unpublished.").wait_for()
        page.goto(url)
        page.get_by_text("Profile unavailable.").wait_for()
        assert not errors,errors
        print("Developer profile preview, publishing, signed-out access and unpublishing passed")
    except Exception:
        if "page" in locals():
            print(errors, page.locator("body").inner_text()[-1100:])
        raise
    finally:
        server.terminate()
        server.wait()
        db.terminate()
        db.wait()
