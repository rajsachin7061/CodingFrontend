"""Exercise premium expiry and checkout recovery against a local replica set and fake Razorpay."""
import hmac
import os
import re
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
import {connectDb, AuthSession, User, Language, Problem, PracticeQuestionData, Submission, Payment} from './server/db.js';
import {processPaymentEmail} from './server/paymentConfirmation.js';
import {PremiumTrial} from './server/db.js';
import {handleApiRequest} from './server/apiHandler.js';
import {handlePageRequest} from './server/pageHandler.js';
const [dbPort,port,dist]=process.argv.slice(1);
Object.assign(process.env, {MONGODB_DB_NAME:'isolated', CORS_ORIGIN:'http://127.0.0.1:'+port,
  NODE_ENV:'test',RENDER:'',TRUSTED_PROXY_HOPS:'1'});

const addr='127.0.0.1:'+dbPort;
const client=new mongoose.mongo.MongoClient('mongodb://'+addr+'/?directConnection=true');
await client.connect();
await client.db('admin').command({replSetInitiate:{_id:'rs0',members:[{_id:0,host:addr}]}});
while(!(await client.db('admin').command({hello:1})).isWritablePrimary) await new Promise(r=>setTimeout(r,150));
await client.close();
Object.assign(process.env,{MONGODB_URI:'mongodb://'+addr+'/?replicaSet=rs0',
  PAYMENT_EMAIL_TEST_MODE:'true',RESEND_API_KEY:'re_mock',EMAIL_FROM:'billing@example.org',
  GEMINI_API_KEY:'mock',GEMINI_API_URL:'https://mentor.example.org/answer',
  AI_PREMIUM_DAILY_REQUEST_LIMIT:'25',AI_DAILY_REQUEST_LIMIT:'5',
  RAZORPAY_KEY_ID:'rzp_test_mock',RAZORPAY_KEY_SECRET:'checkout',RAZORPAY_WEBHOOK_SECRET:'webhook'});
const orders=new Map();
const mail=[];
globalThis.fetch=async (url,options)=>{
  if(String(url)==='https://mentor.example.org/answer'){
    const prompt=JSON.parse(options.body).systemInstruction.parts[0].text;
    if(!prompt.includes('Coach optimization')||options.body.includes('private-')) throw Error('Unexpected tutor context');
    return Response.json({candidates:[{content:{parts:[{text:'Check the loop cost.'}]}}]});
  }
  if(url.endsWith('/emails')){
    const message=JSON.parse(options.body);
    const attachment=message.attachments[0];
    mail.push({to:message.to,subject:message.subject,text:message.text,
      key:options.headers.get('Idempotency-Key'),file:attachment.filename,
      pdf:Buffer.from(attachment.content,'base64').subarray(0,5).toString(),
      digest:createHash('sha256').update(options.body).digest('hex')});
    return mail.length===1 ? Response.json({message:'temporary outage'},{status:503})
      : Response.json({id:'email_'+mail.length});
  }
  if(url.endsWith('/orders')) {
    const order={...JSON.parse(options.body),id:'order_'+(orders.size+1),amount_paid:0,attempts:0,status:'created'};
    orders.set(order.id,order);
    return Response.json(order);
  }
  const capture=order=>({id:order.id.replace('order_', 'pay_'),order_id:order.id,
    amount:order.amount,currency:order.currency,status:order.refunded?'refunded':'captured',
    captured:true,amount_refunded:order.refunded?order.amount:0});
  for(const order of orders.values()){
    if(url.endsWith('/payments/'+capture(order).id+'/refund')){
      if(order.id!=='order_3'||order.refunded) throw Error('Unexpected refund');
      order.refunded=true;
      return Response.json({id:'rfnd_3',payment_id:'pay_3',status:'processed'});
    }
    if(url.endsWith('/orders/'+order.id+'/payments')) {
      const items=order.id==='order_3'?[capture(order)]:[];
      if(order.id==='order_4'){
        items.push({...capture(order),status:'failed',captured:false});
        Object.assign(order,{status:'attempted', attempts:1});
      }
      return Response.json({count:items.length,items});
    }
    if(url.endsWith('/orders/'+order.id)) return Response.json(order);
    if(url.endsWith('/payments/'+capture(order).id)) return Response.json(capture(order));
  }
  throw Error('Unexpected request '+url);
};
await connectDb();
await Language.create({name:'Python',slug:'python'});
const user=await User.create({name:'Test Student',email:'test@example.org',passwordHash:'$argon2id$test'});
const sample = {difficulty:'Medium',tags:['Arrays'],programmingLanguage:'python',
  premiumModule:'DSA',solution:'private-answer',hiddenTestCases:[{input:'private-case',output:'42'}]};
const dsa=await Problem.create({...sample,title:'Window sum',slug:'window-sum'});
await Problem.create({...sample,title:'Draft',slug:'draft',status:'draft'});
await Problem.create({...sample,title:'Public',slug:'public',premiumModule:''});
await PracticeQuestionData.create({...sample,title:'Tree exercise',slug:'tree',difficulty:'Hard'});
await PracticeQuestionData.create({...sample,title:'Python loops',slug:'loops',premiumModule:'PRACTICE'});
await Submission.create({userId:user._id,problemId:dsa._id,language:'python',status:'Accepted'});
for(const role of ['user','admin']) await AuthSession.create({role,userId:user._id,cookieVersion:1,
  tokenHash:createHash('sha256').update(role.padEnd(43,'t')).digest('hex'),expiresAt:new Date(Date.now()+600000)});
http.createServer(async(req,res)=>{
  if(req.url==='/fixture/expire-trial'){
    await PremiumTrial.updateOne({_id:user._id},{$set:{expiresAt:new Date(0)}});
    res.end(JSON.stringify({payments:await Payment.countDocuments(),orders:orders.size}));
    return;
  }
  if(req.url==='/fixture/mail'){
    if(mail.length===1) await Payment.updateOne({orderId:'order_1','confirmation.attempts':1},
      {$set:{'confirmation.nextAttemptAt':new Date(0)}});
    await Promise.all([processPaymentEmail(),processPaymentEmail()]);
    const accepted=await Payment.countDocuments({'confirmation.acceptedAt':{$exists:true}});
    res.end(JSON.stringify({mail,accepted}));
    return;
  }
  // Model separate profile and checkout clients sharing a student account.
  req.headers['x-forwarded-for'] = req.headers['x-trial-fixture'] ? '192.0.2.7' :
    req.headers['x-refund-fixture'] ? '192.0.2.6' :
    req.headers['x-library-fixture'] ? '192.0.2.5' :
    req.headers['x-signin-fixture'] ? '192.0.2.4' :
    req.headers['x-profile-fixture'] ? '192.0.2.3' :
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
    db = subprocess.Popen([db_binary,"--dbpath",folder,"--replSet","rs0","--port",mongo,"--bind_ip","127.0.0.1"],stdout=subprocess.DEVNULL)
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
        def check_badge(label):
            page.set_extra_http_headers({"X-Profile-Fixture":"1"})
            with page.expect_response("**/api/premium/profile-badge") as response:
                page.goto(base + "/profile")
            assert response.value.ok
            assert set(response.value.json()) == {"account","modules","recheckAfterMs"}
            badge = page.locator(".profile-name-line .profile-premium-badge")
            if label:
                expect(badge).to_have_text(label)
                expect(badge).to_have_attribute("href","/premium/dashboard")
            else:
                assert not response.value.json()["modules"]
                expect(badge).to_have_count(0)
            with page.expect_response("**/api/premium/profile-badge") as menu_response:
                page.locator(".profile-avatar-button").click()
            assert menu_response.value.ok
            expect(page.get_by_role("menuitem",name="Premium Plans")).to_be_visible()
            expect(page.get_by_role("menuitem",name="Premium Dashboard")).to_have_count(1 if label else 0)
            expect(page.get_by_role("menuitem",name="Premium Library")).to_have_count(1 if label else 0)
            page.keyboard.press("Escape")
            page.set_extra_http_headers({})
        login(None)
        page.goto(base + "/premium/dashboard")
        expect(page).to_have_url(base + "/login")
        expect(page.locator(".membership-home")).to_have_count(0)
        page.set_viewport_size(dict(width=360,height=760))
        requests = []
        page.on("request",lambda r:requests.append(r.url) if r.method=="POST" else None)
        page.goto(base + "/premium")
        click("Preview both modules")
        sample = page.get_by_role("dialog",name="Free content preview")
        expect(sample).to_be_visible()
        expect(sample.get_by_role("button",name="Previous")).to_be_disabled()
        for _ in range(3):
            click("Next window")
        expect(sample).to_contain_text("Answer: 14")
        click("Start over")
        expect(sample).to_contain_text("Window 1 of 4")
        click("Practice")
        expect(sample.get_by_role("button",name="Check answer")).to_be_disabled()
        click(">")
        click("Check answer")
        expect(sample).to_contain_text("2 of 3 passed")
        click(">=")
        click("Check answer")
        expect(sample).to_contain_text("3 of 3 passed")
        assert sample.evaluate("d => d.scrollWidth <= d.clientWidth")
        page.keyboard.press("Escape")
        expect(sample).to_have_count(0)
        expect(page.get_by_role("button",name="Preview both modules")).to_be_focused()
        click("Preview DSA")
        expect(sample).to_contain_text("Sliding window")
        click("Close preview")
        page.route("**/api/problem-sheet",lambda r:r.fulfill(json={"items":[
            {"id":"locked","title":"Locked example","premiumModule":"DSA","locked":True}]}))
        page.evaluate("""() => {
          history.pushState({}, '', '/dsa-problem-sheet');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }""")
        click("Unlock DSA Premium")
        click("Preview DSA")
        expect(sample).to_contain_text("Sliding window")
        click("Close preview")
        expect(page.get_by_text("DSA Premium is locked")).to_be_visible()
        page.get_by_role("link",name="See premium plans").click()
        expect(page.locator(".premium-card-grid")).to_be_visible()
        assert not requests, requests
        # Exercise the actual signup and login endpoints without creating a payment.
        page.set_extra_http_headers({"X-Signin-Fixture":"1"})
        def credentials():
            page.locator("input[name=email]").fill("signup@example.org")
            page.locator("input[name=password]").fill("Local-test-Example-42!")
        click("Log in to choose DSA")
        expect(page).to_have_url(base + "/login")
        expect(page.locator(".auth-copy")).to_contain_text("DSA Premium")
        click("New user? Create an account")
        page.reload()
        expect(page.locator(".auth-copy")).to_contain_text("DSA Premium")
        page.locator("input[name=name]").fill("Sample Member")
        credentials()
        click("Register")
        expect(page).to_have_url(base + "/premium")
        expect(page.locator("#plan-DSA")).to_be_focused()
        expect(page.locator(".premium-selection")).to_be_visible()
        login(None)
        page.goto(base + "/premium")
        click("Log in to choose Complete")
        click("Forgot password?")
        click("Back to login")
        expect(page.locator(".auth-copy")).to_contain_text("Complete Premium")
        credentials()
        click("Login")
        expect(page).to_have_url(base + "/premium")
        expect(page.locator("#plan-COMPLETE")).to_be_focused()
        assert not any("/api/premium/create-order" in url for url in requests)
        login(None)
        page.goto(base + "/login")
        credentials()
        with page.expect_response("**/api/learning/dashboard") as dashboard:
            click("Login")
        assert dashboard.value.ok
        expect(page).to_have_url(base + "/quiz")
        page.set_extra_http_headers({})
        page.set_viewport_size(dict(width=1440,height=960))
        login("admin")
        page.goto(base + "/admin")
        click("Premium Management")
        plan = page.locator(".premium-admin-form").filter(has=page.get_by_role("heading",name="DSA Premium",exact=True))
        plan.locator("select").select_option("days")
        plan.locator("[name=validityDays]").fill("30")
        click("Save plan")
        expect(page.get_by_text("was updated.")).to_be_visible()
        coupon_form = page.locator(".coupon-create")
        for code,kind,value,scope in [("learn10","percent","10","DSA"),("UP50","fixed","50","COMPLETE")]:
            coupon_form.locator("[name=code]").fill(code)
            coupon_form.get_by_label("Discount type").select_option(kind)
            coupon_form.locator("[name=value]").fill(value)
            coupon_form.locator("[name=plan]").select_option(scope)
            coupon_form.locator("[name=expiry]").fill("2099-12-31T23:59")
            coupon_form.locator("[name=limit]").fill("1")
            click("Create coupon")
            expect(page.get_by_text(code.upper()+" created.")).to_be_visible()
        promo=page.locator("tr").filter(has_text="LEARN10")
        promo.get_by_text("Pause",exact=True).click()
        expect(promo).to_contain_text("Paused")
        promo.get_by_text("Enable",exact=True).click()
        expect(promo).to_contain_text("Active")
        page.get_by_label("Enable free trials").check()
        page.get_by_label("Trial days").fill("3")
        click("Save trial settings")
        expect(page.get_by_text("Trial settings saved.")).to_be_visible()
        sdk_url = "https://checkout.razorpay.com/v1/checkout.js"
        sdk = """window.Razorpay=class {
          constructor(o){this.o=o}
          on(event,callback){if(event==='payment.failed') this.fail=callback}
          close(){window.closedCount=(window.closedCount||0)+1}
          open(){
            if(window.throwOnOpen) throw Error("Checkout failed to open")
            window.checkout=this.o
            window.failCheckout=this.fail
          }
        }"""
        page.route(sdk_url, lambda r:r.fulfill(content_type="application/javascript",body=sdk))
        page.route(sdk_url, lambda r:r.abort(), times=1)
        login("user")
        page.set_viewport_size(dict(width=390,height=844))
        check_badge(None)
        page.set_extra_http_headers({"X-Library-Fixture":"1"})
        with page.expect_response("**/api/premium/library") as denied:
            page.goto(base + "/premium/library")
        # The page redirects immediately on 403 and cancels its response body.
        assert denied.value.status == 403
        expect(page).to_have_url(base + "/premium")
        expect(page.locator(".premium-card-grid")).to_be_visible()
        page.set_extra_http_headers({})
        page.goto(base + "/premium/dashboard")
        expect(page).to_have_url(base + "/premium")
        expect(page.locator(".premium-card-grid")).to_be_visible()
        expect(page.locator(".membership-home, .premium-dashboard, a[href='/premium/dashboard']")).to_have_count(0)
        page.set_extra_http_headers({"X-Trial-Fixture":"1"})
        expect(page.locator(".premium-trial")).to_contain_text("3 days")
        mentor_headers={"Origin":base,"X-CSRF-Protection":"1","X-Session-Role":"user","X-Trial-Fixture":"1"}
        def mentor_status():
            return page.request.get(base+"/api/ai/mentor-access",headers=mentor_headers).json()
        def mentor_question():
            return page.request.post(base+"/api/ai/problem-help",headers=mentor_headers,data={
                "mode":"optimize","problemId":"window-sum","messages":[{"role":"user","content":"Compare my approach"}]})
        assert mentor_status()["limit"] == 5 and mentor_question().status == 403
        prep_url = base+"/api/premium/interview"
        roadmaps = base+"/api/premium/roadmaps"
        assert page.request.get(roadmaps,headers=mentor_headers).status == 403
        assert page.request.get(prep_url,headers=mentor_headers).status == 403
        assert page.request.put(prep_url,headers=mentor_headers,data={"id":"lookup","reviewed":True}).status == 403
        click("Start free trial")
        expect(page.locator(".premium-trial")).to_contain_text("Free trial active")
        assert mentor_status()["remaining"] == 25
        assert mentor_question().json()["message"] == "Check the loop cost."
        assert mentor_status()["remaining"] == 24
        expect(page.locator(".premium-card .premium-checkout")).to_have_count(3)
        expect(page.locator("a[href='/premium/dashboard']")).to_have_count(0)
        def repeat_trial():
            return page.request.post(base+"/api/premium/trial",data={"days":3},headers={
                "Origin":base,"X-CSRF-Protection":"1","X-Session-Role":"user","X-Trial-Fixture":"1"}).status
        assert repeat_trial()==409
        page.get_by_role("link",name="Explore Premium Library").click()
        expect(page.locator(".library-list li")).to_have_count(3)
        expect(page.locator(".premium-hero")).to_contain_text("Free trial ends")
        expect(page.locator("a[href='/premium/dashboard']")).to_have_count(0)
        page.get_by_role("link",name="Learning roadmaps").click()
        expect(page).to_have_url(base+"/premium/roadmaps")
        progress = page.locator(".premium-path .library-progress")
        expect(progress).to_contain_text("1 of 2 exercises solved")
        expect(page.locator("#lesson-title")).to_contain_text("Arrays")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.get_by_role("radio",name="7",exact=True).check()
        click("Check answer")
        expect(page.locator(".path-lesson")).to_contain_text("Try again")
        expect(progress).to_contain_text("0 of 5 checks passed")
        page.get_by_role("radio",name="12",exact=True).check()
        click("Check answer")
        expect(progress).to_contain_text("1 of 5 checks passed")
        expect(page.locator(".path-exercise").first).to_have_attribute("href", re.compile("^/problem/"))
        expect(page.locator(".path-exercise").last).to_have_attribute("href", re.compile("^/practice-question/"))
        page.reload()
        expect(progress).to_contain_text("1 of 5 checks passed")
        click("Practice roadmap")
        expect(progress).to_contain_text("0 of 1 exercises solved")
        expect(progress).to_contain_text("0 of 5 checks passed")
        page.get_by_role("link",name="Premium Library").click()
        page.get_by_role("link",name="Interview preparation").click()
        expect(page).to_have_url(base+"/premium/interview")
        expect(page.locator(".prep-progress")).to_contain_text("1 of 3 exercises solved")
        click("Fundamentals")
        page.get_by_text("Show answer guide").click()
        expect(page.locator(".prep-guide")).to_contain_text("sorted array")
        click("Mark reviewed")
        expect(page.locator(".prep-progress")).to_contain_text("1 of 12 questions self-reviewed")
        page.reload()
        expect(page.locator(".prep-progress")).to_contain_text("1 of 12 questions self-reviewed")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.get_by_label("Round length").select_option("15")
        page.get_by_role("combobox",name="Difficulty").select_option("Hard")
        click("Start 15-minute round →")
        expect(page).to_have_url(re.compile("/practice-question/[a-f0-9]{24}$"))
        expect(page.get_by_role("timer")).to_be_visible()
        page.get_by_role("tab",name="AI Mentor").click()
        expect(page.get_by_label("Coaching mode")).to_have_value("interview")
        assert mentor_status()["remaining"] == 24
        click("End round")
        expect(page).to_have_url(base+"/premium/interview")
        expect(page.locator(".prep-round")).to_be_visible()
        assert page.request.get(base+"/fixture/expire-trial").json()=={"orders":0,"payments":0}
        page.reload()
        expect(page).to_have_url(base+"/premium")
        expect(page.locator(".premium-trial")).to_contain_text("trial has ended")
        assert page.request.post(roadmaps,headers=mentor_headers,data={"id":"values","choice":2}).status == 403
        assert page.request.get(prep_url,headers=mentor_headers).status == 403
        assert mentor_status()["remaining"] == 4 and mentor_question().status == 403
        assert repeat_trial()==409
        page.set_extra_http_headers({})
        access_url = "**/api/premium/my-access"
        delayed = []
        page.route(access_url, lambda route:delayed.append(route), times=1)
        with page.expect_response("**/api/premium/plans"):
            page.goto(base + "/premium")
        expect(page.locator(".premium-loading")).to_contain_text("Checking your membership")
        expect(page.locator(".premium-card .premium-checkout")).to_have_count(0)
        # An incomplete response cannot identify which modules the student owns.
        delayed.pop().fulfill(json={"modules":[],"payments":[],"pending":[]})
        expect(page.locator(".premium-notice")).to_contain_text("Could not refresh membership")
        expect(page.locator(".premium-card .premium-checkout")).to_have_count(0)
        click("Refresh access")
        expect(page.locator(".premium-term").first).to_contain_text("30 days")
        expect(page.locator(".premium-best-value")).to_have_text("Both modules")
        click("Use light theme")
        expect(page.locator(".premium-page-dark")).to_have_count(0)
        click("Use dark theme")
        page.get_by_text("Will I be charged again?").click()
        expect(page.locator(".premium-help details[open]")).to_contain_text("one-time payment")
        def apply_coupon(plan,code):
            entry=page.locator("#plan-"+plan+" .coupon-entry")
            if not entry.locator("details[open]").count():
                entry.locator("summary").click()
            entry.locator("input").fill(code)
            entry.get_by_text("Apply",exact=True).click()
            return entry
        expect(apply_coupon("DSA","UP50")).to_contain_text("unavailable")
        expect(apply_coupon("DSA","learn10")).to_contain_text("LEARN10 applied")
        expect(page.locator("#plan-DSA .premium-checkout")).to_contain_text("₹539.1")
        click("Remove")
        expect(page.locator("#plan-DSA .premium-checkout")).to_contain_text("₹599")
        expect(apply_coupon("DSA","LEARN10")).to_contain_text("LEARN10 applied")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.locator(".premium-card .premium-checkout").first.click()
        expect(page.locator(".premium-notice")).to_contain_text("could not load")
        expect(page.locator("script[src*='checkout.razorpay.com']")).to_have_count(0)
        page.evaluate("window.throwOnOpen=true")
        click("Resume checkout")
        page.wait_for_function("window.closedCount===1")
        expect(page.locator(".premium-notice")).to_contain_text("Checkout unavailable")
        page.evaluate("window.throwOnOpen=false")
        click("Resume checkout")
        page.wait_for_function("window.checkout?.order_id==='order_1'")
        assert page.evaluate("window.checkout.amount===53910")
        # No dismissal follows this failure. A later callback must leave the retry alone.
        page.evaluate("window.oldCheckout=window.checkout; window.failCheckout()")
        expect(page.locator(".premium-notice")).to_contain_text("Checking payment")
        expect(page.locator(".premium-notice-error")).to_have_count(0)
        click("Resume checkout")
        page.wait_for_function("window.checkout!==window.oldCheckout")
        page.evaluate("window.oldCheckout.modal.ondismiss()")
        expect(page.get_by_role("button",name="Return to order")).to_be_enabled()
        click("Return to order")
        expect(page.locator(".premium-notice")).to_contain_text("Checkout closed")
        assert page.evaluate("window.closedCount") == 3
        page.evaluate("window.checkout=null")
        click("Resume checkout")
        page.wait_for_function("window.checkout?.order_id==='order_1'")
        page.evaluate("window.checkout.modal.ondismiss()")
        page.locator(".premium-card .premium-checkout").nth(1).click()
        page.wait_for_function("window.checkout?.order_id==='order_2'")
        page.evaluate("window.checkout.modal.ondismiss()")
        page.goto(base + "/premium/dashboard")
        expect(page).to_have_url(base + "/premium")
        expect(page.locator(".membership-home, a[href='/premium/dashboard']")).to_have_count(0)
        first = page.locator(".premium-recovery").filter(has_text="order_1")
        second = page.locator(".premium-recovery").filter(has_text="order_2")
        expect(page.get_by_role("button",name="Resume checkout")).to_have_count(2,timeout=9000)
        expect(second.locator("a")).to_have_attribute("href", re.compile("mailto:.*order_2"))
        page.route("**/api/premium/check-order",lambda r:r.fulfill(status=503,json={"message":"Internal provider diagnostic"}),times=1)
        second.get_by_text("Check payment status").click()
        expect(second).to_contain_text("Order check incomplete")
        expect(second).not_to_contain_text("Internal provider diagnostic")
        expect(first.get_by_role("button",name="Resume checkout")).to_be_enabled()
        second.get_by_text("Check payment status").click()
        second.get_by_text("Cancel unpaid order").click()
        expect(second).to_have_count(0)
        expect(page.locator(".premium-card .premium-checkout").nth(1)).to_be_enabled()
        click("Resume checkout")
        page.wait_for_function("window.checkout?.order_id==='order_1'")
        page.route("**/api/premium/my-access",lambda r:r.fulfill(status=503,json={"message":"Unavailable"}),times=1)
        page.evaluate("result=>window.checkout.handler(result)",dict(
            razorpay_order_id="order_1",razorpay_payment_id="pay_1",
            razorpay_signature=hmac.digest(b"checkout",b"order_1|pay_1","sha256").hex()))
        expect(page.locator(".premium-notice")).to_have_count(1)
        expect(page.locator(".premium-notice-success")).to_contain_text("Do not pay again")
        expect(page.locator(".premium-notice-success a")).to_have_count(0)
        expect(page.locator("a[href='/premium/dashboard']")).to_have_count(0)
        expect(page.locator(".premium-recovery")).to_have_count(0)
        expect(page.locator(".premium-card .premium-checkout")).to_have_count(0)
        page.route(access_url, lambda route:delayed.append(route), times=1)
        click("Refresh access")
        expect(page.locator(".premium-loading")).to_be_visible()
        expect(page.locator(".premium-card .premium-checkout")).to_have_count(0)
        delayed.pop().continue_()
        expect(page.locator(".premium-access-grid")).to_contain_text("Expires")
        assert mentor_status()["remaining"] == 24 and mentor_question().status == 200
        prep=page.request.get(prep_url,headers=mentor_headers).json()
        assert len(prep["items"])==2 and all(row["module"]=="DSA" for row in prep["items"])
        assert prep["questions"][0]["reviewed"] and "private-" not in str(prep)
        paths=page.request.get(roadmaps,headers=mentor_headers).json()
        assert paths["modules"]==["DSA"] and paths["lessons"][0]["passed"]
        assert len(paths["lessons"])==5 and all("answer" not in row and "hint" not in row for row in paths["lessons"])
        assert "private-" not in str(paths)
        assert page.request.post(roadmaps,headers=mentor_headers,data={"id":"values","choice":2}).status == 400
        success = page.get_by_role("navigation",name="After payment")
        def download_receipt(container):
            with page.expect_download() as download:
                container.get_by_role("button",name="Download receipt").click()
            assert download.value.suggested_filename == "CodeSnipers-order_1.pdf"
            assert download.value.path().read_bytes().startswith(b"%PDF-")
        download_receipt(page.locator(".premium-notice-success"))
        expect(page.locator(".premium-notice-success")).to_contain_text("Receipt email queued")
        def check_mail():
            return page.request.get(base+"/fixture/mail").json()
        attempt = check_mail()
        assert len(attempt["mail"]) == 1 and attempt["accepted"] == 0, attempt
        retry = check_mail()
        assert retry["accepted"] == 1 and retry["mail"] == attempt["mail"] * 2, retry
        assert check_mail() == retry
        message = retry["mail"][0]
        assert message["to"] == ["test@example.org"] and "[TEST]" in message["subject"]
        assert message["key"] == "payment-confirmation/pay_1"
        assert message["file"] == "CodeSnipers-order_1.pdf" and message["pdf"] == "%PDF-"
        assert "DSA Premium" in message["text"] and "Until " in message["text"]
        assert "LEARN10" in message["text"] and "INR 539.10" in message["text"]
        expect(success.get_by_role("link",name="Start DSA")).to_have_attribute("href","/dsa-problem-sheet")
        expect(success.get_by_role("link",name="Start Practice")).to_have_count(0)
        success.get_by_role("link",name="Open Premium Dashboard").click()
        expect(page).to_have_url(base + "/premium/dashboard")
        expect(page.locator(".membership-home")).to_contain_text("One module active")
        page.set_extra_http_headers({"X-Library-Fixture":"1"})
        with page.expect_response("**/api/premium/library") as library:
            page.get_by_role("link",name="Open Premium Library").click()
        assert [item["title"] for item in library.value.json()["items"]] == ["Window sum","Tree exercise"]
        assert "private-" not in library.value.text()
        expect(page.locator(".library-progress")).to_contain_text("1 of 2 solved")
        expect(page.locator(".library-list a").first).to_have_attribute("href",re.compile("^/problem/"))
        page.get_by_label("Difficulty",exact=True).select_option("Hard")
        expect(page.locator(".library-list a")).to_have_attribute("href",re.compile("^/practice-question/"))
        page.get_by_label("Progress",exact=True).select_option("solved")
        expect(page.get_by_text("No exercises match",exact=False)).to_be_visible()
        click("Reset filters")
        page.get_by_role("searchbox",name="Search library").fill("window")
        expect(page.locator(".library-list li")).to_have_count(1)
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        check_badge("DSA Premium")
        page.locator(".profile-premium-badge").click()
        expect(page).to_have_url(base + "/premium/dashboard")
        expect(page.locator(".premium-card-grid")).to_have_count(0)
        page.reload()
        expect(page.locator(".membership-home")).to_be_visible()
        click("Refresh membership")
        expect(page.get_by_role("link",name="Open DSA")).to_have_attribute("href","/dsa-problem-sheet")
        search = page.get_by_role("searchbox",name="Search payments")
        search.fill("pay_1")
        download_receipt(page.locator(".premium-payment-history"))
        expect(page.locator(".premium-payment-history")).to_contain_text("Receipt email sent")
        expect(page.locator(".premium-payment-history tbody tr")).to_have_count(1)
        page.locator(".membership-order summary").click()
        expect(page.locator(".membership-order")).to_contain_text("Original term · 30 days")
        page.get_by_label("Payment status",exact=True).select_option("cancelled")
        expect(page.locator(".premium-payment-history")).to_contain_text("No matching orders")
        search.fill("")
        expect(page.locator(".membership-order")).to_contain_text("order_2")
        expect(page.locator(".premium-payment-history .receipt-download")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.get_by_role("link",name="Explore Practice plans").click()
        expect(page.locator("#plan-COMPLETE")).to_be_focused()
        expect(page.locator(".premium-card").first.locator(".premium-checkout")).to_have_count(0)
        expect(page.locator(".premium-card").first).to_contain_text("Purchased")
        expect(page.locator(".premium-card .premium-checkout")).to_have_count(1)
        expect(page.locator(".premium-breakdown dd")).to_have_text(["₹999","−₹599","₹400"])
        expect(page.locator(".premium-savings")).to_contain_text("Save ₹99")
        click("Preview Practice")
        expect(sample).to_contain_text("Fix the pass mark")
        expect(sample.get_by_role("button",name="Check answer")).to_be_disabled()
        click("Close preview")
        expect(page.locator(".premium-card .premium-checkout")).to_contain_text("Add Practice")
        assert page.locator(".premium-access-grid").bounding_box()["y"] < page.locator(".premium-card-grid").bounding_box()["y"]
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        # The third order was captured remotely, but the page closed before the callback.
        expect(apply_coupon("COMPLETE","UP50")).to_contain_text("UP50 applied")
        expect(page.locator(".premium-breakdown dd")).to_have_text(["₹999","−₹599","−₹50","₹350"])
        page.locator(".premium-card .premium-checkout").first.click()
        page.wait_for_function("window.checkout?.order_id==='order_3'")
        assert page.evaluate("window.checkout.amount===35000 && window.checkout.description.includes('Practice upgrade')")
        page.reload()
        expect(page.locator(".premium-notice-success")).to_contain_text("Payment confirmed")
        expect(page.locator(".premium-recovery")).to_have_count(0)
        expect(page.get_by_text("Premium active",exact=True)).to_have_count(2)
        expect(page.get_by_role("link",name="Open Practice")).to_have_attribute("href","/practice")
        expect(page.locator(".premium-payment-history tr").filter(has_text="order_3")).to_contain_text("Practice upgrade")
        recovered = check_mail()
        assert recovered["accepted"] == 2 and len(recovered["mail"]) == 3
        assert "Practice upgrade" in recovered["mail"][-1]["text"]
        assert "INR 350.00" in recovered["mail"][-1]["text"] and "Lifetime" in recovered["mail"][-1]["text"]
        expect(page.locator(".premium-card .premium-checkout")).to_have_count(0)
        expect(success.get_by_role("link",name="Start DSA")).to_have_count(0)
        success.get_by_role("link",name="Start Practice").click()
        expect(page).to_have_url(base + "/practice")
        with page.expect_response("**/api/practice/languages/python/modules") as python_modules:
            page.locator('a[href="/practice/python"]').get_by_text("Open",exact=True).click()
        assert python_modules.value.ok
        expect(page).to_have_url(base + "/practice/python")
        page.goto(base + "/premium/dashboard")
        expect(page.locator(".membership-home")).to_contain_text("Both modules active")
        expect(page.locator(".membership-home")).to_contain_text("Lifetime access")
        page.set_extra_http_headers({"X-Library-Fixture":"1"})
        page.get_by_role("link",name="Open Premium Library").click()
        expect(page.locator(".library-list li")).to_have_count(3)
        click("Practice")
        expect(page.locator(".library-list li")).to_contain_text("Python loops")
        page.locator(".library-list a").click()
        expect(page).to_have_url(re.compile("/practice-question/[a-f0-9]{24}$"))
        check_badge("Complete Premium")
        login("admin")
        page.set_viewport_size(dict(width=1440,height=960))
        page.goto(base + "/admin")
        click("Premium Management")
        expiry = page.locator(".premium-expiry summary").filter(has_text="IST")
        expiry.click()
        page.locator(".premium-expiry input[name=expiry]").fill("2025-01-01T09:00")
        click("Save expiry")
        expect(expiry).to_contain_text("expired")
        login("user")
        check_badge("Practice Premium")
        page.set_extra_http_headers({"X-Library-Fixture":"1"})
        page.goto(base + "/premium/library")
        expect(page.locator(".library-list li")).to_have_count(1)
        expect(page.locator(".library-list li")).to_contain_text("Python loops")
        page.set_extra_http_headers({})
        page.goto(base + "/premium/dashboard")
        expect(page.locator(".premium-access-grid")).to_contain_text("Choose a plan to renew")
        page.get_by_role("link",name="Choose a plan to renew").click()
        expect(page.locator("#plan-DSA")).to_be_focused()
        # The 30-day DSA offer and lifetime DSA upgrade have different terms.
        expect(page.locator(".premium-card .premium-checkout")).to_have_count(2)
        expect(page.locator(".premium-breakdown dd")).to_have_text(["₹999","−₹499","₹500"])
        expect(page.locator(".premium-card-highlighted .premium-term")).to_contain_text("Lifetime")
        expect(apply_coupon("DSA","LEARN10")).to_contain_text("exhausted")
        expect(page.locator(".premium-savings")).to_have_count(0)
        # A verification outage alone cannot establish failure. Reconcile all attempts first.
        page.locator(".premium-card .premium-checkout").first.click()
        page.wait_for_function("window.checkout?.order_id==='order_4'")
        page.route("**/api/premium/verify-payment",lambda r:r.fulfill(status=502,
            json={"code":"PAYMENT_FAILED","message":"Unverified diagnostic"}),times=1)
        page.evaluate("window.checkout.handler({razorpay_order_id:'order_4'})")
        expect(page.locator(".premium-notice")).to_contain_text("Payment not yet verified")
        expect(page.locator(".premium-notice-error")).to_have_count(0)
        # Allow automatic reconciliation to finish before checking the final state.
        failed = page.locator(".premium-notice-error")
        expect(failed).to_contain_text("Payment failed",timeout=9000)
        expect(success).to_have_count(0)
        expect(failed).to_contain_text("If money was deducted")
        expect(failed.locator("a")).to_have_attribute("href",re.compile("mailto:.*order_4"))
        expect(page.locator(".premium-notice")).to_have_count(1)
        expect(page.locator(".premium-payment-history tr").filter(has_text="order_4")).to_contain_text("Payment failed")
        assert check_mail() == recovered
        expect(page.locator(".premium-card .premium-checkout").first).to_be_enabled()
        page.set_extra_http_headers({"X-Refund-Fixture":"1"})
        page.goto(base+"/premium/dashboard")
        history = page.locator(".premium-payment-history")
        def order_row(number):
            return history.locator("tbody tr").filter(has_text="order_"+str(number))
        expect(order_row(4).get_by_text("Request refund")).to_have_count(0)
        page.set_viewport_size(dict(width=390,height=850))
        for number in [1,3]:
            order_row(number).get_by_role("button",name="Request refund").click()
            dialog=page.get_by_role("dialog",name="Request refund")
            dialog.get_by_label("Reason for refund").fill("Purchased by mistake "+str(number))
            dialog.get_by_text("Submit request").click()
            expect(order_row(number)).to_contain_text("Refund under review")
        page.reload()
        page.get_by_label("Payment status",exact=True).select_option("refunds")
        expect(history.locator("tbody tr")).to_have_count(2)
        expect(page.get_by_role("link",name="Open Practice")).to_be_visible()
        def request_action(path,body):
            response = page.request.post(base+"/api/premium/"+path,data=body,headers={
                "Origin":base,"X-CSRF-Protection":"1","X-Session-Role":"user","X-Refund-Fixture":"1"})
            assert response.status != 429, response.text()
            return response.status
        assert request_action("refund-requests/order_1",{"reason":"duplicate"})==409
        assert request_action("refund-requests/order_4",{"reason":"failed order"})==409
        assert request_action("admin/refund-requests/pay_3/approve",{})==403
        login("admin")
        page.set_viewport_size(dict(width=1440,height=960))
        page.goto(base+"/admin")
        click("Premium Management")
        review=page.locator(".refund-review")
        expect(review).to_have_count(2)
        expect(review.filter(has_text="Purchased by mistake 3")).to_contain_text("₹350")
        decline=review.filter(has_text="Purchased by mistake 1")
        decline.locator("summary").click()
        decline.locator("textarea").fill("Please contact support with more details.")
        click("Confirm decline")
        expect(review).to_have_count(1)
        click("Approve refund")
        expect(page.get_by_text("No requests awaiting review.")).to_be_visible()
        login("user")
        page.goto(base+"/premium")
        expect(order_row(3)).to_contain_text("Refund completed")
        order_row(1).get_by_text("Refund declined").click()
        expect(order_row(1)).to_contain_text("Please contact support with more details.")
        expect(page.get_by_role("link",name="Open Premium Dashboard")).to_have_count(0)
        assert not errors, errors
        print("Premium browser test passed")
        browser.close()
    except Exception:
        if "page" in locals():
            print(errors, page.locator("body").inner_text()[:1100])
        raise
    finally:
        server.terminate()
        server.wait()
        db.terminate()
        db.wait()
