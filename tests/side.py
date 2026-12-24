"""左右を選ぶ画面で実際に押して離す。ゲーム内の時間は入力と別に進める。"""


def check_side(page):
    setup = """async () => {
      const {Stop, tickWaits} = await import('./src/core/flow.js');
      const {st, KEY, $} = await import('./src/core/state.js');
      const {screen} = await import('./src/ui/screen.js');
      const {teach} = await import('./src/story/teach.js');
      const {setSide} = await import('./src/ui/pause.js');
      $('#load').hidden = true;
      window.framesForTest = async n => {
        for (let i = 0; i < n; i++) {
          st.t += 0.05;
          tickWaits();
          await Promise.resolve();
        }
      };
      window.promptForTest = async () => {
        st.run++;
        await framesForTest(8);
        st.touch = true;
        st.mode = 'easy';
        st.said = {};
        screen('play');
        setSide('');
        localStorage.removeItem(KEY + '.set');
        teach({target: () => true}).catch(e => { if (!(e instanceof Stop)) throw e; });
        for (let i = 0; i < 60 && !$('#side').classList.contains('on'); i++) await framesForTest(1);
        if (!$('#side').classList.contains('on')) throw Error('左右の選択が出なかった');
      };
      window.choiceForTest = () => [st.side, JSON.parse(localStorage.getItem(KEY + '.set'))?.side,
        $('#side').classList.contains('on'), !!st.said.tut];
    }"""
    page.evaluate(setup)

    right = page.locator('[data-side=right]')
    left = page.locator('[data-side=left]')

    def check(expected, label):
        page.evaluate('framesForTest(8)')
        actual = page.evaluate('choiceForTest()')
        assert actual == [expected, expected or None, not expected, False], (label, actual)

    page.evaluate('promptForTest()')
    box = right.bounding_box()
    client = page.context.new_cdp_session(page)
    client.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[
        dict(x=box['x'] + box['width'] / 2, y=box['y'] + box['height'] / 2)]))
    page.evaluate('framesForTest(14)')
    client.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
    client.detach()
    check('', '出た瞬間に触れた指を離して決定')
    for button in ['right', 'middle']:
        right.click(button=button)
        check('', '副ボタンで決定 ' + button)
    left.tap()
    right.tap()
    check('left', '同時に押した後の選び直し')

    for key in ['Enter', 'Space']:
        page.evaluate('promptForTest().then(() => framesForTest(16))')
        right.press(key)
        check('right', '左右を選ぶキーで練習を飛ばした ' + key)

    page.evaluate('promptForTest().then(() => framesForTest(16))')
    right.tap()
    page.locator('#menu').tap()
    page.locator('#left').check()
    page.locator('#back').tap()
    check('left', '一時停止中の選択が再開時に戻った')
    page.reload(wait_until='domcontentloaded')
    page.evaluate(setup)
    assert page.locator('#left').is_checked() and page.locator('html').get_attribute('data-fire') == 'left'

    page.evaluate('promptForTest()')
    page.locator('#skip').tap()
    page.evaluate('framesForTest(10)')
    assert page.evaluate('choiceForTest()') == ['', None, False, True], 'スキップ時に勝手に決定'

    # 書き込みが許されない端末でも、その場で選んで先へ進める。
    page.evaluate("""async () => {
      Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
      await promptForTest();
      await framesForTest(16);
    }""")
    right.tap()
    page.evaluate('framesForTest(8)')
    assert page.evaluate('choiceForTest()') == ['right', None, False, False], '保存できない時の決定'
