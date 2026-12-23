# Cuts the raw tour recordings into the website videos. Usage: python assemble.py <workDir> <outDir> [en|hu ...]
# <workDir> holds raw/<en|hu>/ (desktop.mjs), raw/a-<en|hu>/ (android.mjs) and music/003_Vaporware_2.mp3 (CC0, see docs/assets/CREDITS.md).
import json, subprocess, sys, os
from PIL import Image, ImageDraw, ImageFont
SP, OUT = sys.argv[1], sys.argv[2]
MUSIC = f'{SP}/music/003_Vaporware_2.mp3'
LOGO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../docs/assets/img/logo.png')
TXT = {'en': ('MeshCrowd', 'Self-hosted chat, voice and video', 'Free software. Your server, your rules.', 'On your phone'),
       'hu': ('MeshCrowd', 'Saját üzemeltetésű chat, hang és videó', 'Szabad szoftver. A te szervered, a te szabályaid.', 'A telefonodon')}
TARGET = {'login':7,'friends-dm':9,'server-general':12,'emoji-slash':8,'threads':6,'search':6,'forum-poll':5,'player':9,'age-gate':4,'voice-settings':6,
          'voice':34,'stage':5,'notes':6,'profile':5,'themes':20,'server-settings':15}

def ff(*a): subprocess.run(['ffmpeg','-v','error','-y',*a], check=True)
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))

def card(path, w, h, big, small):
    im = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / h
        d.line([(0, y), (w, y)], fill=(int(11+9*t), int(18+40*t), int(32+46*t)))
    u = min(w, h)
    bold = ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', u // 10)
    reg = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', u // 24)
    logo = Image.open(LOGO).convert('RGBA'); logo.thumbnail((u // 4, u // 4))
    y = h // 2 - u // 4
    im.paste(logo, ((w - logo.width) // 2, y - logo.height // 2), logo)
    y += logo.height // 2 + u // 30
    d.text((w // 2, y), big, font=bold, fill='white', anchor='ma')
    y += u // 7
    words, line, lines = small.split(), '', []
    for word in words:
        if d.textlength(f'{line} {word}', font=reg) > w * 0.86: lines.append(line); line = word
        else: line = f'{line} {word}'.strip()
    for l in lines + [line]:
        d.text((w // 2, y), l, font=reg, fill=(150, 230, 220), anchor='ma'); y += u // 17
    im.save(path)

def encode(out, src_args, w, h, length, speed=1.0):
    vf = f'setpts=PTS/{speed},fps=25,scale={w}:{h}:flags=lanczos,format=yuv420p,fade=t=in:st=0:d=0.25,fade=t=out:st={max(length-0.25,0):.3f}:d=0.25'
    ff(*src_args, '-vf', vf, '-t', f'{length:.3f}', '-an', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', out)

def finish(clips, out, crf):
    lst = f'{SP}/vid/list.txt'
    open(lst, 'w', encoding='utf8').write(''.join(f"file '{c}'\n" for c in clips))
    total = sum(dur(c) for c in clips)
    ff('-f','concat','-safe','0','-i',lst,'-stream_loop','-1','-i',MUSIC,
       '-af', f'loudnorm=I=-22:TP=-3,aresample=48000,afade=t=in:d=1.5,afade=t=out:st={total-3:.2f}:d=3',
       '-t', f'{total:.3f}', '-c:v','libvpx-vp9','-b:v','0','-crf',str(crf),'-row-mt','1','-deadline','good','-cpu-used','2','-g','250',
       '-c:a','libopus','-b:a','80k', out)
    print(os.path.basename(out), round(total,1), 's', round(os.path.getsize(out)/1e6,1), 'MB')

for lang in sys.argv[3:] or ('en', 'hu'):
    t = TXT[lang]
    # desktop
    W, H = 1280, 720
    card(f'{SP}/vid/intro.png', W, H, t[0], t[1]); card(f'{SP}/vid/outro.png', W, H, t[0], t[2])
    clips = [f'{SP}/vid/d-{lang}-intro.mp4']
    encode(clips[0], ['-loop','1','-i',f'{SP}/vid/intro.png'], W, H, 3.2)
    src = f'{SP}/raw/{lang}/tour-desktop-{lang}.webm'
    for m in json.load(open(f'{SP}/raw/{lang}/tour-desktop-{lang}.json')):
        d = m['end'] - m['start'] - 0.2
        speed = max(1.0, min(2.4, d / TARGET[m['name']]))
        c = f"{SP}/vid/d-{lang}-{m['name']}.mp4"
        encode(c, ['-ss', f"{m['start']+0.2:.3f}", '-t', f'{d:.3f}', '-i', src], W, H, d / speed, speed)
        clips.append(c)
    clips.append(f'{SP}/vid/d-{lang}-outro.mp4')
    encode(clips[-1], ['-loop','1','-i',f'{SP}/vid/outro.png'], W, H, 3.5)
    finish(clips, f'{OUT}/tour-desktop-{lang}.webm', 36)
    # phone
    W, H = 540, 1200
    card(f'{SP}/vid/intro.png', W, H, t[0], t[3]); card(f'{SP}/vid/outro.png', W, H, t[0], t[2])
    clips = [f'{SP}/vid/m-{lang}-intro.mp4']
    encode(clips[0], ['-loop','1','-i',f'{SP}/vid/intro.png'], W, H, 2.5)
    for name in ['servers','chat','slash','menu','player','threads','dm','voice','notes','notifications','you']:
        src = f'{SP}/raw/a-{lang}/{name}.mp4'
        d = dur(src) - 1.3
        speed = 2.0 if name == 'voice' else 1.35
        c = f'{SP}/vid/m-{lang}-{name}.mp4'
        encode(c, ['-ss','0.9','-i',src], W, H, d / speed, speed)
        clips.append(c)
    clips.append(f'{SP}/vid/m-{lang}-outro.mp4')
    encode(clips[-1], ['-loop','1','-i',f'{SP}/vid/outro.png'], W, H, 3)
    finish(clips, f'{OUT}/tour-mobile-{lang}.webm', 38)
