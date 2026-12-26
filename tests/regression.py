"""Run from the repository with Python 3.10+ and Playwright. No live site or X calls."""
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import unquote, urlsplit
import mimetypes
import os

from playwright.sync_api import sync_playwright
from aim import check_aim
from side import check_side

TESTS = Path(__file__).resolve().parent
ROOT = TESTS.parent


@contextmanager
def game(browser, *, mobile=False, ui_only=False, fail='', webgl=True, lab=False):
    host = 'chameleonjp.com' if lab else 'game.test'
    ctx = browser.new_context(locale='ja-JP', is_mobile=mobile, has_touch=mobile,
                              viewport={'width': 390, 'height': 700}, service_workers='block')

    def serve(route):
        url = urlsplit(route.request.url)
        if lab and url.hostname == host and url.path == '/chameleonjp_lab/play-start.js':
            assert url.query == 'v=b6915d96a876'
            return route.fulfill(content_type='text/javascript', body='''
                window.starts = [];
                export function recordPlayStart(slug, start) {
                    window.starts.push({slug, ...start});
                    return true;
                }''')
        if url.hostname != host or not url.path.startswith('/irregular/'):
            return route.fulfill(body='', content_type='text/css')
        name = unquote(url.path[len('/irregular/'):]) or 'index.html'
        if name == fail:
            return route.fulfill(status=503, body='Unavailable')
        if ui_only and name == 'src/boot.js':
            return route.fulfill(body='', content_type='text/javascript')
        path = (ROOT / name).resolve()
        if not path.is_relative_to(ROOT) or not path.is_file():
            return route.fulfill(status=404)
        mime = mimetypes.guess_type(name)[0] or 'application/octet-stream'
        route.fulfill(path=path, content_type=mime)

    ctx.route('**/*', serve)
    page = ctx.new_page()
    page.set_default_timeout(120_000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    if not webgl:
        page.add_init_script("""const get = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, ...args) {
              return type.startsWith('webgl') ? null : get.call(this, type, ...args);
            };""")
    try:
        page.goto(f'https://{host}/irregular/', wait_until='domcontentloaded')
        yield page
        assert not errors, errors
    finally:
        ctx.close()


def check(browser):
    for options in [dict(webgl=False), dict(fail='src/actors/mob.js'), dict(fail='src/boot.js')]:
        with game(browser, **options) as page:
            page.locator('#loadProblem a').wait_for(state='visible')
            assert not page.locator('#load').is_visible()
            assert page.locator('#noWebGL').is_visible() == ('webgl' in options)
    print('起動失敗時の案内 OK', flush=True)

    for mobile in [True, False]:
        with game(browser, mobile=mobile, ui_only=True) as page:
            print(page.evaluate((TESTS / 'share.js').read_text(), mobile), flush=True)

    with game(browser, mobile=True, ui_only=True) as page:
        # タイトル文字の装飾だけを止め、位置計測の時刻に依存しないようにする。
        page.add_style_tag(content='.gl::before, .gl::after { animation: none !important }')
        for width, height in [(320, 568), (360, 640), (390, 844), (568, 320), (640, 360),
                              (667, 331), (740, 360), (844, 390), (820, 1180), (1366, 768)]:
            page.set_viewport_size(dict(width=width, height=height))
            assert page.evaluate((TESTS / 'layout.js').read_text()) == 75
    print('画面配置 750条件 OK', flush=True)

    with game(browser, mobile=True, ui_only=True) as page:
        check_side(page)
    print('左右選択の誤操作、キーボード、一時停止、再読み込み OK', flush=True)

    for mode in ('normal', 'hard'):
        with game(browser, mobile=True, ui_only=True) as page:
            check_aim(page, mode)
        print(f'{mode} タッチ照準、2本指、マウス混在、取り消し、縦横切り替え OK', flush=True)

    with game(browser, mobile=True, ui_only=True) as page:
        page.add_style_tag(content='* { transition: none !important; animation: none !important }')
        sizes = [(320, 568), (390, 844), (360, 640), (568, 320), (667, 331), (640, 360),
                 (740, 360), (844, 390), (820, 1180), (1366, 768), (1920, 1080), (1024, 1024),
                 (351, 640), (320, 480), (375, 500), (568, 300), (480, 360)]
        for width, height in sizes:
            page.set_viewport_size(dict(width=width, height=height))
            assert page.evaluate((TESTS / 'lesson.js').read_text()) == 375
    print(f'チュートリアルの照準と案内、「撃つ」の左右 {len(sizes) * 375}条件 OK', flush=True)

    # 操作の案内は、マウスで使う端末にだけ出す
    with game(browser, ui_only=True) as page:
        page.add_style_tag(content='.gl::before, .gl::after { animation: none !important }')
        page.evaluate("import('./src/ui/pause.js').then(() => 0)")  # 一時停止の画面に案内を写す
        for width, height in [(800, 600), (1024, 768), (1120, 760), (1366, 650), (1920, 950)]:
            page.set_viewport_size(dict(width=width, height=height))
            assert page.evaluate((TESTS / 'layout.js').read_text()) == 75
        assert page.evaluate("[...document.querySelectorAll('.keys')].map(e => getComputedStyle(e).display !== 'none')") == [True, True]
        page.evaluate("""async () => {
          const {screen} = await import('./src/ui/screen.js');
          const {look} = await import('./src/core/input.js');
          screen('play');
          window.mouseLook = look;
        }""")
        page.mouse.move(200, 200)
        page.evaluate('mouseLook.set(0, 0)')
        page.mouse.move(260, 160)
        assert page.evaluate('mouseLook.x > 0 && mouseLook.y < 0'), 'PCでマウスを動かしても視点が動かない'
    with game(browser, mobile=True, ui_only=True) as page:
        page.evaluate("import('./src/ui/pause.js').then(() => 0)")
        assert page.evaluate("[...document.querySelectorAll('.keys')].map(e => getComputedStyle(e).display)") == ['none', 'none']
    print('PCの画面配置 375条件、操作の案内 OK', flush=True)

    with game(browser, ui_only=True) as page:
        print(page.evaluate((TESTS / 'starts.js').read_text()), flush=True)
        page.goto('https://game.test/irregular/?lang=fr')
        assert page.evaluate("async () => {const m = await import('./src/i18n/text.js'); "
                             "m.applyText(); return document.documentElement.lang}") == 'fr'
        assert page.evaluate("localStorage.getItem('irregular.lang')") is None

    with game(browser, lab=True) as page:
        page.wait_for_function('!!window.__irregular && Array.isArray(window.starts)')
        page.evaluate('__irregular.st.manual = true')
        page.wait_for_function("!document.querySelector('#start').disabled")
        print(page.evaluate((TESTS / 'attacks.js').read_text()), flush=True)
        print(page.evaluate((TESTS / 'play.js').read_text()), flush=True)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=os.getenv('CHROMIUM'),
            args=['--disable-accelerated-2d-canvas', '--use-angle=swiftshader',
                  '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required'])
        try:
            check(browser)
        finally:
            browser.close()
