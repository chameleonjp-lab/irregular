"""届いた「跳ね起きる」動画（横長と縦長）から、ゲーム用の映像を作る。音は sound.py の wake()。 python flow_wake.py <横長> <縦長> <video の場所>
時間の配り方（sound.py の wake() と src/story/opening.js の字幕も、同じ時刻に合わせる）
  始め: 目を閉じた暗い時間を 1.6秒 延ばす。荒い息だけが聞こえる
  手をかざした所: 元の 4.5秒 で 4.2秒 止める。固まって見えないよう、息に合わせて画面をわずかに揺らす"""
import sys, subprocess
WIDE, TALL, OUT = sys.argv[1:4]; LEN = 13.7   # 元の動画は 13.2秒 でまぶたが閉じ切る。その後の長い暗闇は切る
DARK, AT, HOLD = 1.6, 4.5, 4.2; A = AT + DARK; B = A + HOLD
E = f"if(between(t,{A},{B}),pow(sin(PI*(t-{A})/{HOLD}),2),0)"    # 揺れの強さ。止め始めと終わりは 0
for src, size, name in ((WIDE, (1280, 720), 'wake'), (TALL, (720, 1280), 'wake_tall')):
    w, h = size; W, H = [round(v * 2 * 1.03 / 2) * 2 for v in size]
    f = (f"fps=30,scale={w}:{h},loop=loop={round(DARK * 30)}:size=1:start=0,setpts=N/30/TB,loop=loop={round(HOLD * 30)}:size=1:start={round(A * 30)},setpts=N/30/TB,"
         f"scale={W}:{H}:flags=bicubic,crop={w * 2}:{h * 2}:x='(iw-ow)/2+{w * .016:.1f}*({E})*sin(2.1*(t-{A}))':y='(ih-oh)/2+{h * .014:.1f}*({E})*sin(3.3*(t-{A}))',scale={w}:{h}:flags=area,noise=alls=3:allf=t,format=yuv420p")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', f, '-t', str(LEN + DARK + HOLD), '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-movflags', '+faststart', f'{OUT}/{name}.mp4'], check=True)
