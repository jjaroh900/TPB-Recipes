"""Browser regression check for adding camera pages, scan retries and ordered drafts.
Run the local preview server on port 8792 first; requires Python Playwright/Chromium.
"""
import os
from io import BytesIO
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw

def photo(text, color):
    im=Image.new('RGB',(850,1150),color)
    ImageDraw.Draw(im).text((100,100),text,fill='black')
    out=BytesIO(); im.save(out,format='JPEG')
    return {'name':text+'.jpg','mimeType':'image/jpeg','buffer':out.getvalue()}

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    errors=[]; received=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def scan(route):
        data=route.request.post_data_json
        received.append(data['images'])
        if len(received)==1:
            route.fulfill(status=502,json={'error':'Temporary scanner failure.'})
        else:
            route.fulfill(status=200,json={'recipe':{'title':'Test Pancakes','category':'Breakfast','description':'','servings':4,'prep':5,'cook':10,'ingredients':[{'amount':'1','unit':'cup','name':'flour'}],'steps':['Mix.','Cook.'],'tags':['Stovetop']},'warnings':[],'duplicates':[]})
    page.route('**/api/scan-recipe',scan)
    page.goto('http://localhost:8792/#key=local-preview-key-only-not-for-production')
    page.locator('a[href="#/new"]').first.click()
    page.locator('#scan-count').wait_for()
    assert page.locator('#scan-count').inner_text()=='0 of 3 pages added'
    for i in range(2):
        page.locator('#scan-camera').set_input_files(photo('Camera page '+str(i+1),['lightblue','lightyellow'][i]))
        page.get_by_text(str(i+1)+' of 3 pages added',exact=True).wait_for()
    page.locator('#scan-files').set_input_files(photo('Library page 3','pink'))
    page.get_by_text('3 of 3 pages added',exact=True).wait_for()
    assert page.locator('#scan-take').is_disabled()
    page.get_by_role('button',name='Remove page 3').click()
    page.get_by_text('2 of 3 pages added',exact=True).wait_for()
    page.get_by_role('button',name='Move page 2 up').click()
    images=page.locator('#scan-pages img').evaluate_all('(els)=>els.map(e=>e.getAttribute("src"))')
    assert len(images)==2 and images[0]!=images[1]
    assert page.locator('#scan-pages li').first.inner_text().find('Camera page 2')>=0
    page.get_by_role('button',name='Scan 2 pages').click()
    page.get_by_text('Temporary scanner failure.',exact=True).wait_for()
    assert page.locator('#scan-pages li').count()==2
    page.get_by_role('button',name='Scan 2 pages').click()
    page.locator('#editor input[name="title"]').wait_for()
    page.wait_for_function("document.querySelector('#editor input[name=title]').value==='Test Pancakes'")
    assert received==[images,images] and all(x.startswith('data:image/jpeg;base64,/9j/') for x in images)
    assert not errors, errors
    print('PASS: add two camera pages plus library page, remove/reorder, retry without losing pages, fill draft.')
    browser.close()
