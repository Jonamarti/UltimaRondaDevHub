import json
import copy
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

URL="http://127.0.0.1:8080/"
FIXTURE={
    "schema":1,"status":"approved","as_of":"2000-01-02",
    "metrics":[{"id":"external_models","label":"Modelos externos documentados","value":2,
                "history":[{"date":"2000-01-01","value":1,"incomplete":False},
                           {"date":"2000-01-02","value":2,"incomplete":False}]}],
    "timeline":[{"id":"synthetic-entry","areas":["narrative"],"date":"2000-01-01","title":"Entrada sintética","description":"No es un dato de producción."}],
    "plans":[{"label":"Instalación sintética","first_documented":"2000-01-01","last_revision":"2000-01-02",
              "version_events":2,"room_rectangle_change_events":1}],
    "coverage":{"catalog_incomplete":False,"plan_history_incomplete":False},"notes":["Solo prueba sintética."]
}
# Synthetic visual metadata, never published; no real media files added.
SOURCE_LABELS={
    "unity_editor":"Capturas del editor de Unity",
    "unity_review_build":"Capturas de una versión independiente de revisión artística",
    "unity_campaign_build":"Capturas de una versión de campaña",
}
FIXTURE["art_studies"]=[
    {"id":source.replace("_","-"),"location":"Instalación sintética","date":"2000-01-02",
     "title":f"Estudio sintético {i}","description":"No es material de producción.",
     "source_type":source,
     "before":{"path":"media/synthetic-before.png","alt":"Antes sintético"},
     "after":{"path":"media/synthetic-after.png","alt":"Después sintético"}}
    for i,source in enumerate(SOURCE_LABELS)
]
FIXTURE["art_studies"][0]["areas"]=["models","environments"]
FIXTURE["art_studies"][1]["areas"]=["animations"]
# One pixel PNG served by Playwright; fixtures cannot leak into dist.
import base64
PIXEL=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
# Synthetic activity: one active day, one zero day, no private data.
AREA_KEYS=("models","environments","animations","narrative","audio","gameplay","interface","technical")
INTENT_KEYS=("feature_hint","fix_hint","performance_hint","test_hint","documentation_hint","refactor_hint","art_hint","maintenance_hint","unspecified")
def activity_day(day,count):
    return {"date":day,"commits":count,"areas":{k:count if k in ("models","animations") else 0 for k in AREA_KEYS},
            "unclassified_commits":0,"coordination_only_commits":0,"commits_with_unclassified_paths":0,
            "intents":{k:count if k=="unspecified" else 0 for k in INTENT_KEYS}}
FIXTURE["activity"]={"scope":"game_first_parent_commits","timezone":"Europe/Madrid","classification":"path_rules_v2",
                     "from":"2000-01-01","through":"2000-01-02","days":[activity_day("2000-01-01",2),activity_day("2000-01-02",0)]}
# Separate synthetic calendar, never written to dist or used as production data.
ANIM_KEYS=("motion","engine","rigs_data","interface","tools","quality","documentation")
def anim_day(day,count):
    return {"date":day,"commits":count,"areas":{k:count if k in ("motion","engine") else 0 for k in ANIM_KEYS},
            "unclassified_commits":0,"commits_with_unclassified_paths":0}
ANIM_FIXTURE=copy.deepcopy(FIXTURE)
ANIM_FIXTURE["animspec_activity"]={"scope":"animspec_first_parent_commits","timezone":"Europe/Madrid","classification":"animspec_paths_v1",
    "from":"2000-02-01","through":"2000-02-02","days":[anim_day("2000-02-01",3),anim_day("2000-02-02",0)]}
# A genuine, tiny synthetic WebM. It is not a game asset and never enters dist.
with tempfile.TemporaryDirectory() as temp:
    synthetic=Path(temp)/"synthetic.webm"
    subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","color=c=black:s=64x64:r=10","-t","1","-c:v","libvpx","-an","-y",str(synthetic)],check=True)
    VIDEO=synthetic.read_bytes()
VIDEO_FIXTURE=copy.deepcopy(FIXTURE)
def video_clip(role,name):
    return {"role":role,"path":f"media/video/synthetic-{name}.webm","poster":"media/synthetic-before.png",
            "description":"Descripción sintética.","audio":"silent"}
VIDEO_FIXTURE["video_studies"]=[
    {"id":"synthetic-review","date":"2000-01-02","title":"Revisión animada sintética",
     "description":"Grabación de prueba sin material de producción.","source_type":"animspec_review","areas":["animations"],
     "clips":[video_clip("review","review")]},
    {"id":"synthetic-pair","date":"2000-01-02","title":"Comparativa animada sintética",
     "description":"Dos clips de prueba.","source_type":"unity_review_build","areas":["environments"],"location":"Instalación sintética",
     "clips":[video_clip("before","before"),{**video_clip("after","after"),"captions":{"path":"media/video/synthetic-captions.vtt","language":"es"}}]}
]
def check_playback(video):
    # Exercise genuine browser decoding, not just DOM presence.
    assert video.evaluate("""async v => {
      v.muted=true;
      await Promise.race([v.play(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Video playback timeout')),10000))]);
      v.pause();
      return v.videoWidth>0 && v.videoHeight>0 && v.readyState>=2 && !v.error;
    }""")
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
        published_clips=[c for s in edition.get("video_studies",[]) for c in s["clips"]]
        assert page.locator("#video-studies video").count()==len(published_clips)
        for video in page.locator("#video-studies video").all():
            assert video.get_attribute("preload")=="none"
            assert video.get_attribute("autoplay") is None
            check_playback(video)
        if edition.get("activity"):
            page.locator("#activity-range").select_option("all")
            assert int(page.locator("#activity-detail .activity-summary strong").first.inner_text().replace(".",""))==sum(d["commits"] for d in edition["activity"]["days"])
            page.locator("#activity-compare").select_option("previous")
            assert page.locator(".activity-compare-table tbody tr").count()==8
            assert "Sin cobertura auditada" in page.locator(".activity-legend").inner_text()
            page.locator("#activity-compare").select_option("none")
            # All annotated, in-range public evidence links must resolve to original elements.
            evidence=[(e["date"],"milestone",e["id"],e["areas"]) for e in edition["timeline"] if e.get("areas")]
            evidence += [(e["date"],"study",e["id"],e["areas"]) for e in studies if e.get("areas")]
            evidence += [(e["date"],"plan",e["id"],e["areas"]) for p in edition["plans"] for e in p.get("illustrations",[]) if e.get("areas")]
            covered=[e for e in evidence if edition["activity"]["from"]<=e[0]<=edition["activity"]["through"]]
            assert page.locator("#activity-detail .evidence-link-row").count()==len(covered)
            for _,kind,ident,_ in covered:
                assert page.locator(f'#activity-detail a[href="#evidence-{kind}-{ident}"]').count()==1
                assert page.locator(f"#evidence-{kind}-{ident}").count()==1
            if covered:
                day,kind,ident,_=covered[0]
                page.locator("#activity-month").select_option(day[:7])
                button=page.locator(f'button[data-date="{day}"]')
                assert int(button.get_attribute("data-evidence"))==sum(e[0]==day for e in covered)
                button.click()
                assert page.locator("#activity-detail .evidence-link-row").count()==sum(e[0]==day for e in covered)
                page.locator(f'#activity-detail a[href="#evidence-{kind}-{ident}"]').click()
                assert page.evaluate("window.location.hash")==f"#evidence-{kind}-{ident}"
            page.locator("#activity-range").select_option("all")
        if edition.get("activity"):
            assert page.locator("#areas-view .area-link").count()==8
            for key in AREA_KEYS:
                link=page.locator(f'#areas-view a[href="#area-{key}"]')
                assert int(link.locator("strong").inner_text().replace(".",""))==sum(d["areas"][key] for d in edition["activity"]["days"])
            page.locator('#areas-view a[href="#area-animations"]').click()
            panel=page.locator("#area-animations")
            panel.wait_for(state="visible")
            assert "AnimSpec" in panel.inner_text()
            assert panel.locator(".area-stat strong").first.inner_text()==str(sum(d["areas"]["animations"] for d in edition["activity"]["days"]))
            latest_month=edition["activity"]["through"][:7]
            panel.locator("select").select_option(latest_month)
            assert int(panel.locator(".area-stat strong").first.inner_text().replace(".",""))==sum(d["areas"]["animations"] for d in edition["activity"]["days"] if d["date"].startswith(latest_month))
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.locator("#areas").screenshot(path=f"qa/{name}-areas.png")
            page.locator('#areas-view a[href="#area-models"]').click()
            page.locator("#area-models").wait_for(state="visible")
        page.screenshot(path=f"qa/{name}-edition.png",full_page=True)
        if studies:
            page.locator("#arte").screenshot(path=f"qa/{name}-art-studies.png")
        page.route("**/media/synthetic-*.png",lambda route:route.fulfill(body=PIXEL,content_type="image/png"))
        page.route("**/data/content.json",lambda route:route.fulfill(json=FIXTURE))
        page.reload()
        page.get_by_text("Instalación sintética",exact=True).wait_for()
        assert page.locator("#timeline").get_by_text("Entrada sintética",exact=True).count()==1
        assert page.locator(".metric-value").inner_text()=="2"
        assert page.locator("#art-studies .art-study").count()==3
        for i,label in enumerate(SOURCE_LABELS.values()):
            assert label in page.locator("#art-studies .art-study").nth(i).locator(".muted").inner_text()
        page.get_by_text("Consultar serie diaria",exact=True).click()
        assert page.locator("#metrics .history-table tbody tr").count()==2
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        assert page.locator("#activity-detail .activity-summary strong").first.inner_text()=="2"
        page.locator("#activity-source").select_option("animspec")
        assert "Sin actividad auditada aprobada" in page.locator("#activity-source-status").inner_text()
        assert page.locator("#activity-detail").count()==0
        assert page.locator("#activity-source-panel .activity-radar").count()==0
        page.locator("#activity-source").select_option("game")
        assert page.locator("#activity-detail .activity-summary strong").first.inner_text()=="2"
        page.locator('button[data-date="2000-01-02"]').click()
        assert page.locator("#activity-detail .activity-summary strong").first.inner_text()=="0"
        assert page.locator('button[data-date="2000-01-02"]').get_attribute("aria-pressed")=="true"
        page.get_by_role("button",name="Volver al periodo").click()
        assert page.locator("#activity-detail .activity-summary strong").first.inner_text()=="2"
        page.locator("#activity-area").select_option("audio")
        assert page.locator('button[data-date="2000-01-01"] strong').inner_text()=="0"
        page.locator("#activity-range").select_option("all")
        assert page.locator("#activity-detail .activity-area").count()==8
        assert "solo coordinación" in page.locator("#activity-detail").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        # Equal-scale comparison with audited and zero-activity days.
        page.locator("#activity-compare").select_option("2000-01")
        assert page.locator(".activity-radar polygon.profile").count()==2
        assert page.locator(".activity-compare-table tbody tr").count()==8
        assert "2 commits" in page.locator(".activity-legend").inner_text()
        assert page.locator(".activity-compare-table tbody tr").first.locator("td").last.inner_text()=="0"
        page.locator('button[data-date="2000-01-02"]').click()
        page.locator("#activity-compare").select_option("previous")
        assert page.locator(".activity-radar polygon.profile").count()==1
        assert page.locator(".comparison-profile").count()==1
        assert "no tienen porcentaje" in page.locator(".activity-legend").inner_text()
        assert page.locator(".activity-compare-table tbody tr").first.locator("td").last.inner_text()=="—"
        page.locator('button[data-date="2000-01-01"]').click()
        assert "Sin cobertura auditada" in page.locator(".activity-legend").inner_text()
        assert page.locator(".comparison-profile").count()==0
        assert "cobertura anterior es parcial" in page.locator(".activity-legend").inner_text()
        page.get_by_role("button",name="Volver al periodo").click()
        page.locator("#activity-compare").select_option("2000-01")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.locator("#actividad").screenshot(path=f"qa/{name}-activity-comparison.png")
        page.locator("#activity-compare").select_option("none")
        assert page.locator(".activity-compare-table").count()==0
        # Evidence dates remain independent of activity: January 2 has zero commits.
        page.locator("#activity-area").select_option("models")
        day=page.locator('button[data-date="2000-01-02"]')
        assert day.get_attribute("data-evidence")=="1"
        assert day.locator("strong").inner_text()=="0"
        day.click()
        assert page.locator("#activity-detail .evidence-link-row").count()==1
        assert page.locator('#activity-detail a[href="#evidence-study-unity-editor"]').count()==1
        page.locator("#activity-area").select_option("audio")
        assert day.get_attribute("data-evidence")=="0"
        assert page.locator("#activity-detail .evidence-link-row").count()==0
        page.get_by_role("button",name="Volver al periodo").click()
        # Thematic navigation, direct anchors, zero counts and monthly filter.
        assert page.locator("#areas-view .area-link").count()==8
        page.locator('#areas-view a[href="#area-audio"]').click()
        audio_panel=page.locator("#area-audio")
        audio_panel.wait_for(state="visible")
        assert audio_panel.locator(".area-stat strong").first.inner_text()=="0"
        assert page.locator('#areas-view a[href="#area-audio"]').get_attribute("aria-current")=="true"
        assert page.locator(".area-panel:visible").count()==1
        audio_panel.locator("select").select_option("2000-01")
        audio_panel.get_by_text("Consultar actividad diaria",exact=True).click()
        assert audio_panel.locator("tbody tr").count()==2
        assert audio_panel.locator('tr[data-date="2000-01-02"] td').nth(1).inner_text()=="0"
        page.reload()
        page.locator("#area-audio").wait_for(state="visible")
        page.locator('#areas-view a[href="#area-models"]').click()
        model_panel=page.locator("#area-models")
        model_panel.wait_for(state="visible")
        assert model_panel.locator(".area-stat strong").first.inner_text()=="2"
        assert model_panel.locator(".area-evidence-summary strong").inner_text()=="2"
        assert model_panel.locator(".evidence-link-row").count()==1
        model_panel.locator('a[href="#evidence-study-unity-editor"]').click()
        assert page.evaluate("window.location.hash")=="#evidence-study-unity-editor"
        assert page.locator("#evidence-study-unity-editor").count()==1
        page.locator('#evidence-study-unity-editor .evidence-tag[href="#area-models"]').click()
        model_panel.wait_for(state="visible")
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.locator("#actividad").screenshot(path=f"qa/{name}-activity.png")
        page.screenshot(path=f"qa/{name}-synthetic.png",full_page=True)
        # Video fixture is injected only after the existing navigation checks.
        assert page.locator("#video-studies video").count()==0
        page.unroute("**/data/content.json")
        page.route("**/media/video/synthetic-*.webm",lambda route:route.fulfill(body=VIDEO,content_type="video/webm"))
        page.route("**/media/video/synthetic-captions.vtt",lambda route:route.fulfill(body="WEBVTT\n\n00:00:00.000 --> 00:00:00.900\nPrueba\n",content_type="text/vtt"))
        page.route("**/data/content.json",lambda route:route.fulfill(json=VIDEO_FIXTURE))
        page.reload()
        page.locator("#evidence-video-synthetic-review").wait_for(state="visible")
        assert page.locator("#video-studies .video-study").count()==2
        assert page.locator("#video-studies video").count()==3
        assert page.locator("#evidence-video-synthetic-pair figcaption").all_text_contents()==["Antes","Después"]
        assert page.locator("#evidence-video-synthetic-review video").get_attribute("preload")=="none"
        assert page.locator("#video-studies video[autoplay]").count()==0
        assert page.locator("#evidence-video-synthetic-pair track").get_attribute("srclang")=="es"
        for video in page.locator("#video-studies video").all():
            check_playback(video)
        page.locator("#activity-area").select_option("animations")
        page.locator('button[data-date="2000-01-02"]').click()
        assert page.locator('#activity-detail a[href="#evidence-video-synthetic-review"]').count()==1
        assert page.locator('#activity-detail a[href="#evidence-video-synthetic-pair"]').count()==0
        page.locator('#activity-detail a[href="#evidence-video-synthetic-review"]').click()
        assert page.evaluate("window.location.hash")=="#evidence-video-synthetic-review"
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.locator("#videos").screenshot(path=f"qa/{name}-videos.png")
        page.unroute("**/data/content.json")
        page.route("**/data/content.json",lambda route:route.fulfill(json=ANIM_FIXTURE))
        page.reload()
        page.locator("#activity-source").wait_for(state="visible")
        assert page.locator("#activity-detail .activity-summary strong").first.inner_text()=="2"
        page.locator("#activity-source").select_option("animspec")
        assert "AnimSpec" in page.locator("#activity-source-status").inner_text()
        assert page.locator("#activity-month").input_value()=="2000-02"
        assert page.locator("#activity-detail .activity-summary strong").first.inner_text()=="3"
        assert page.locator("#activity-detail .activity-area").count()==7
        assert page.locator(".activity-radar text").count()==7
        assert page.locator("#activity-area option").count()==8
        assert page.locator("#activity-detail .evidence-link-row").count()==0
        assert page.locator("#areas-view .area-link").count()==8
        assert page.locator('button[data-date="2000-02-02"] strong').inner_text()=="0"
        page.locator('button[data-date="2000-02-02"]').click()
        assert page.locator("#activity-detail .activity-summary strong").first.inner_text()=="0"
        page.locator("#activity-compare").select_option("previous")
        assert page.locator(".activity-compare-table tbody tr").count()==7
        assert page.locator(".comparison-profile").count()==1
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        page.get_by_role("button",name="Volver al periodo").click()
        page.locator("#activity-compare").select_option("none")
        page.locator("#actividad").screenshot(path=f"qa/{name}-animspec-activity.png")
        page.locator("#activity-source").select_option("game")
        assert page.locator("#activity-month").input_value()=="2000-01"
        assert page.locator("#activity-detail .activity-summary strong").first.inner_text()=="2"
        assert page.locator("#activity-detail .activity-area").count()==8
        assert page.locator("#activity-detail .evidence-link-row").count()>0
        assert page.locator("#activity-range").count()==1
        page.unroute("**/data/content.json")
        page.route("**/data/content.json",lambda route:route.fulfill(json={"schema":1,"status":"draft_review_required","private":"should not render"}))
        page.reload()
        page.get_by_text("No se han podido cargar datos validados.",exact=True).wait_for()
        assert page.get_by_text("should not render",exact=True).count()==0
        assert not errors,errors
        page.close()
    browser.close()
print("Desktop/mobile, approved synthetic edition, invalid draft rejection: OK")
