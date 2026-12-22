"""届いた「跳ね起きる」動画（横長と縦長）から、ゲーム用の映像を作る。音は sound.py の wake()。 python flow_wake.py <横長> <縦長> <media の場所>"""
import sys, subprocess
WIDE, TALL, MEDIA = sys.argv[1:4]; LEN = '13.7'   # 13.2秒でまぶたが閉じ切る。その後の長い暗闇は切る
run = lambda src, *a: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-t', LEN, *a], check=True)
ENC = ['-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-movflags', '+faststart']
run(WIDE, '-vf', 'fps=30,scale=1280:-2,format=yuv420p', *ENC, f'{MEDIA}/wake.mp4')
run(TALL, '-vf', 'fps=30,scale=720:-2,format=yuv420p', *ENC, f'{MEDIA}/wake_tall.mp4')
