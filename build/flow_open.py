"""届いた寝室の動画（縦長）から、オープニングの映像と音を作る。 python flow_open.py <元の動画> <media の場所> <assets/snd の場所>"""
import sys, subprocess
SRC, MEDIA, SND = sys.argv[1:4]
run = lambda *a: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', SRC, *a], check=True)
ENC = ['-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-movflags', '+faststart']
# 横長は、手と視線の動きに合わせて切り取る高さを動かす（時刻, 画面の中心の高さ 0〜1）
KEYS = [(0, .50), (1.55, .52), (1.60, .47), (3.45, .44), (3.60, .34), (4.4, .36), (5.2, .54), (5.6, .56), (6.2, .64), (7.1, .64), (8.0, .34), (8.7, .43), (13, .46)]
e = f'{KEYS[-1][1]}'
for (a, p), (b, q) in reversed(list(zip(KEYS, KEYS[1:]))): u = f'((t-{a})/{b - a:.3f})'; e = f'if(lt(t,{b}),{p}+{q - p:.3f}*{u}*{u}*(3-2*{u}),{e})'
run('-vf', 'scale=720:-2,fps=30,format=yuv420p', *ENC, f'{MEDIA}/opening_tall.mp4')
run('-vf', f"fps=30,crop=1080:608:0:'1920*({e})-304',scale=960:540,format=yuv420p", *ENC, f'{MEDIA}/opening.mp4')
run('-vn', '-af', 'loudnorm=I=-22:TP=-2:LRA=11,afade=t=out:st=11.9:d=0.7', '-ar', '44100', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '80k', f'{SND}/open.mp3')
