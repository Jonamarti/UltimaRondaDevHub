import json
from pathlib import Path
from playwright.sync_api import sync_playwright

URL="http://127.0.0.1:8080/"
FIXTURE={
    "schema":1,"status":"approved","as_of":"2000-01-02",
    "metrics":[{"id":"external_models","label":"Modelos externos documentados","value":2,
                "history":[{"date":"2000-01-01","value":1,"incomplete":False},
                           {"date":"2000-01-02","value":2,"incomplete":False}]}],
    "timeline":[{"date":"2000-01-01","title":"Entrada sintética","description":"No es un dato de producción."}],
    "plans":[{"label":"Instalación sintética","first_documented":"2000-01-01","last_revision":"2000-01-02",
              "version_events":2,"room_rectangle_change_events":1}],
    "coverage":{"catalog_incomplete":False,"plan_history_incomplete":False},"notes":["Solo prueba sintética."]
}
Path("qa").mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for name,w,h in [("desktop",1366,900),("mobile",390,844)]:
        page=browser.new_page(viewport={"width":w,"height":h},device_scale_factor=1)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.goto(URL)
        page.wait_for_function("document.querySelector('#release-state').textContent !== 'Cargando el diario…'")
        # Live checked-in edition may be empty or approved, but never invalid.
        assert "No se han podido" not in page.locator("#release-state").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        # Verify every published illustration loads and links to the original local image.
        edition=json.loads(Path("dist/data/content.json").read_text(encoding="utf-8"))
        images=[i for p in edition.get("plans",[]) for i in p.get("illustrations",[])]
        studies=edition.get("art_studies",[])
        images.extend(i for s in studies for i in [s["before"],s["after"]])
        assert page.locator("#art-studies .art-study").count()==len(studies)
        assert page.locator("#art-studies .art-frame").count()==2*len(studies)
        for card in page.locator("#art-studies .art-study").all():
            assert card.locator(".art-stage").all_text_contents()==["Antes","Después"]
        assert page.locator(".gallery img").count()==len(images)
        for img in page.locator(".gallery img").all():
            img.scroll_into_view_if_needed()
            img.evaluate("img => img.decode()")
            assert img.evaluate("img => img.naturalWidth > 0 && img.naturalHeight > 0")
            assert img.locator("..").get_attribute("href")==img.get_attribute("src")
        page.screenshot(path=f"qa/{name}-edition.png",full_page=True)
        if studies:
            page.locator("#arte").screenshot(path=f"qa/{name}-art-studies.png")
        page.route("**/data/content.json",lambda route:route.fulfill(json=FIXTURE))
        page.reload()
        page.get_by_text("Instalación sintética",exact=True).wait_for()
        assert page.get_by_text("Entrada sintética",exact=True).count()==1
        assert page.locator(".metric-value").inner_text()=="2"
        page.get_by_text("Consultar serie diaria",exact=True).click()
        assert page.locator(".history-table tbody tr").count()==2
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.screenshot(path=f"qa/{name}-synthetic.png",full_page=True)
        page.unroute("**/data/content.json")
        page.route("**/data/content.json",lambda route:route.fulfill(json={"schema":1,"status":"draft_review_required","private":"should not render"}))
        page.reload()
        page.get_by_text("No se han podido cargar datos validados.",exact=True).wait_for()
        assert page.get_by_text("should not render",exact=True).count()==0
        assert not errors,errors
        page.close()
    browser.close()
print("Desktop/mobile, approved synthetic edition, invalid draft rejection: OK")
