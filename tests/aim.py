"""タッチでの照準。指の位置は CSS px、角度はラジアン。実際の入力処理と turning を通す。"""
from math import isclose


def check_aim(page, mode):
    page.evaluate("""async mode => {
      const {st, $} = await import('./src/core/state.js');
      const {screen, on} = await import('./src/ui/screen.js');
      const input = await import('./src/core/input.js');
      const {turning} = await import('./src/battle/turning.js');
      await import('./src/ui/touch.js');
      $('#load').hidden = true;
      screen('play');
      on('#fire');
      on('#go');
      Object.assign(st, {canLook: true, ready: true, stage: 'ten', mode, sens: 1});
      window.angles = () => {
        turning(1 / 60);
        return [st.yaw, st.pitch, !!input.press];
      };
      window.center = () => { st.yaw = st.pitch = 0; };
    }""", mode)
    client = page.context.new_cdp_session(page)

    def touch(event, *points):
        client.send('Input.dispatchTouchEvent', dict(type='touch' + event,
                    touchPoints=[dict(id=i, x=x, y=y) for i, x, y in points]))

    def check(yaw, pitch, pressed, label):
        x, y, held = page.evaluate('angles()')
        assert isclose(x, yaw, abs_tol=1e-5) and isclose(y, pitch, abs_tol=1e-5) and held == pressed, (
            mode, label, (x, y, held), (yaw, pitch, pressed))

    for side, x in [('right', 326), ('left', 64)]:
        page.evaluate('side => { document.documentElement.dataset.fire = side; center(); }', side)
        look, fire = (1, 90, 200), (2, x, 643)
        touch('Start', look)
        touch('Start', look, fire)
        check(0, 0, True, '2本目で撃つ')
        touch('Move', look, (2, x - 30, 640))
        check(0, 0, True, '撃つ指のずれで照準が動いた')
        touch('Move', (1, 120, 210), (2, x - 60, 630))
        check(-0.12, -0.04, True, '逆方向の指で見回しが相殺された')
        page.mouse.move(50, 50)
        page.mouse.move(330, 300)
        check(-0.12, -0.04, True, 'タッチ中のマウス移動')
        touch('End')
        check(-0.12, -0.04, False, '離した後の入力')

        page.evaluate('center()')
        touch('Start', look)
        page.mouse.click(x, 643)
        page.mouse.move(220, 400)
        check(0, 0, False, '見回し中に撃つボタンのマウス入力が割り込んだ')
        touch('End')
        touch('Start', fire)
        touch('Move', (2, x + 30, 643))
        check(-0.12, 0, True, '撃つ指だけでも見回せる')
        touch('End')

    page.evaluate('center()')
    touch('Start', look)
    touch('Move', (1, 150, 250))
    touch('Cancel')
    check(0, 0, False, 'タッチ取り消し後の未反映の移動')
    touch('Start', look)
    page.set_viewport_size(dict(width=700, height=390))
    page.wait_for_function('innerWidth === 700 && innerHeight === 390')
    touch('Move', (1, 500, 90))
    check(0, 0, False, '縦横の変更前の座標が混ざった')
    touch('Move', (1, 520, 90))
    check(-0.104, 0, False, '縦横の変更後のドラッグ')
    touch('End')
    page.evaluate('center()')
    touch('Start', look)
    touch('Move', (1, 240, 200))
    touch('End')
    check(-0.78, 0, False, '意図した速いスワイプを止めた')
    client.detach()

    # 片方だけ離す。見回し中に「撃つ」の指が移動した分を後から加算しない。
    page.evaluate("""() => {
      center();
      const send = (id, type, pointerId, clientX) => document.getElementById(id).dispatchEvent(
        new PointerEvent(type, {pointerType: 'touch', pointerId, clientX, clientY: 200, bubbles: true}));
      send('fire', 'pointerdown', 31, 50);
      send('gl', 'pointerdown', 32, 200);
      send('fire', 'pointermove', 31, 130);
      send('gl', 'pointerup', 32, 200);
      send('fire', 'pointermove', 31, 140);
      send('fire', 'pointerup', 31, 140);
    }""")
    check(-0.04, 0, False, '2本から1本へ戻す時に照準が飛んだ')
