#!/usr/bin/env python3
"""Converte os MP4 do Piu (fundo liso e claro) em vídeos com transparência, a 24 fps.

Uso:   python3 scripts/animar.py pasta-com-mp4/
Saída: public/anim/<nome>         corpo inteiro, 448x448, alinhado com public/states
       public/anim/avatar/<nome>  só a cabeça, 192x192, para o círculo do cabeçalho
Cada um sai em .mov (HEVC, para o Safari) e .webm (VP9, para os outros browsers).
Os nomes usados na app estão em src/components/piu.ts. Precisa de Pillow e de ffmpeg num Mac.
"""
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

SIZE, AVATAR_SIZE, WORK, FPS = 512, 192, 640, 24   # 24 é o ritmo dos originais
FULL_SIZE = 448
OUT = Path(__file__).resolve().parent.parent / 'public' / 'anim'

# Onde o Piu está nas imagens paradas: patas, topo da cabeça em pé e deitado.
FEET, TOP, TOP_LYING = 480, 58, 189
LYING = {'sleeping'}
# O que a app usa. O resto não se gera, para não pesar. (phone_call fica para as chamadas.)
FULL = {'all_done', 'greeting', 'listening', 'reading_letter', 'reminder'}
AVATARS = {'all_done', 'concerned', 'idle', 'listening', 'reading_letter', 'reminder', 'sleeping', 'speaking', 'thinking'}
CLOSE_UP = {'idle'}                                  # grande plano: só serve de avatar
PING_PONG = {'idle', 'reminder', 'reading_letter'}   # o fim não encaixa no início: vai e volta
PAUSE_S = {'all_done': 5, 'greeting': 5}              # gesto, pausa, gesto
SHADOW = (70, 52, 24)
EDGE = (232, 205, 120)   # cor por baixo do transparente: sem ela o contorno escurece no vídeo


def brightest(image: Image.Image) -> Image.Image:
    r, g, b = image.split()
    return ImageChops.lighter(ImageChops.lighter(r, g), b)


def saturation(image: Image.Image) -> Image.Image:
    r, g, b = image.split()
    return ImageChops.subtract(brightest(image), ImageChops.darker(ImageChops.darker(r, g), b))


def body_box(frame: Image.Image) -> tuple[int, int, int, int]:
    """Caixa do Piu pela cor: o fundo e a sombra são cinzentos, ele não."""
    mask = saturation(frame).point(lambda v: 255 if v > 50 else 0).filter(ImageFilter.MedianFilter(5))
    box = mask.getbbox()
    if not box:
        raise ValueError('não encontrei o Piu no primeiro frame')
    return box


def cut_out(frame: Image.Image, background: tuple[int, int, int], ground: int) -> Image.Image:
    """Apaga só o fundo ligado às margens, para não furar a barriga. Abaixo de `ground`
    o cinzento é sombra, e passa a sombra transparente."""
    w, h = frame.size
    distance = brightest(ImageChops.difference(frame, Image.new('RGB', frame.size, background)))
    is_background = distance.point(lambda v: 255 if v <= 11 else 0)
    grey = ImageChops.multiply(
        saturation(frame).point(lambda v: 255 if v < 22 else 0),
        distance.point(lambda v: 255 if v < 120 else 0),
    )
    below = Image.new('L', frame.size, 0)
    below.paste(255, (0, ground, w, h))
    is_background = ImageChops.lighter(is_background, ImageChops.multiply(grey, below))

    padded = Image.new('L', (w + 2, h + 2), 255)
    padded.paste(is_background, (1, 1))
    ImageDraw.floodfill(padded, (0, 0), 128)
    outside = padded.crop((1, 1, w + 1, h + 1)).point(lambda v: 255 if v == 128 else 0)

    piu = frame.convert('RGBA')
    piu.putalpha(ImageChops.invert(outside).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8)))
    shadow = Image.new('RGBA', frame.size, SHADOW + (0,))
    strength = distance.point(lambda v: min(150, max(0, v - 5)))
    reach = outside.filter(ImageFilter.MaxFilter(5))     # passa por baixo do contorno das patas
    shadow.putalpha(ImageChops.multiply(ImageChops.multiply(strength, reach), below).filter(ImageFilter.GaussianBlur(1.5)))
    return Image.alpha_composite(shadow, piu)


def fill_hidden(frame: Image.Image) -> Image.Image:
    """Pinta os píxeis invisíveis com a cor do Piu, sem mexer na transparência."""
    alpha = frame.getchannel('A')
    filled = Image.composite(frame.convert('RGB'), Image.new('RGB', frame.size, EDGE), alpha.point(lambda v: 255 if v else 0))
    filled.putalpha(alpha)
    return filled


def save(frames: list[Image.Image], target: Path, name: str) -> str:
    target.parent.mkdir(parents=True, exist_ok=True)
    if name in PING_PONG:
        frames = frames + frames[-2:0:-1]
    frames = frames + frames[-1:] * (PAUSE_S.get(name, 0) * FPS)
    pixels = b''.join(fill_hidden(f).tobytes() for f in frames)
    source = ['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba',
              '-s', f'{frames[0].width}x{frames[0].height}', '-r', str(FPS), '-i', '-']
    webm, mov = target.with_suffix('.webm'), target.with_suffix('.mov')
    subprocess.run([*source, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-colorspace', 'smpte170m',
                    '-crf', '28', '-b:v', '0', '-row-mt', '1', str(webm)], input=pixels, check=True)
    subprocess.run([*source, '-c:v', 'hevc_videotoolbox', '-pix_fmt', 'bgra',
                    '-alpha_quality', '0.9', '-q:v', '65', '-tag:v', 'hvc1', str(mov)], input=pixels, check=True)
    sizes = ' + '.join(f'{f.stat().st_size / 1e6:.2f}' for f in (webm, mov))
    return f'{target.relative_to(OUT)}: {len(frames)} frames, {sizes} MB'


def convert(video: Path) -> list[str]:
    name = video.stem
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(
            ['ffmpeg', '-v', 'error', '-i', str(video), '-an',
             '-vf', f'fps={FPS},scale={WORK}:{WORK}:force_original_aspect_ratio=decrease:flags=lanczos', f'{tmp}/%04d.png'],
            check=True,
        )
        raw = [Image.open(p).convert('RGB') for p in sorted(Path(tmp).glob('*.png'))]
    first = raw[0]
    background = first.getpixel((3, 3))
    if min(background) < 200:
        raise ValueError(f'{name}: o fundo não é claro {background}')

    if name in CLOSE_UP:
        frames = [cut_out(f, background, f.height).resize((AVATAR_SIZE, AVATAR_SIZE), Image.LANCZOS) for f in raw]
        return [save(frames, OUT / 'avatar' / name, name)]

    left, top, right, bottom = body_box(first)
    ground = round(bottom - (bottom - top) * (0.30 if name in LYING else 0.17))
    target_top = TOP_LYING if name in LYING else TOP
    scale = (FEET - target_top) / (bottom - top)
    size = (round(first.width * scale), round(first.height * scale))
    # Centra o corpo, mas desvia-o o que for preciso para uma asa aberta caber no quadro.
    boxes = [body_box(f) for f in raw[::2]]
    x = SIZE / 2 - (left + right) / 2 * scale
    x = min(x, SIZE - 6 - max(b[2] for b in boxes) * scale)
    x = max(x, 6 - min(b[0] for b in boxes) * scale)
    offset = (round(x), round(FEET - bottom * scale))
    frames = []
    for frame in raw:
        canvas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        canvas.paste(cut_out(frame, background, ground).resize(size, Image.LANCZOS), offset)
        frames.append(canvas)

    # Cabeça: centrada no topo do corpo, sempre com a mesma escala.
    head_rows = first.crop((0, top, first.width, top + round((bottom - top) * 0.30)))
    head = body_box(head_rows)
    head_x = round((head[0] + head[2]) / 2 * scale + offset[0])
    crop = (head_x - 155, target_top - 28, head_x + 155, target_top + 282)
    heads = [f.crop(crop).resize((AVATAR_SIZE, AVATAR_SIZE), Image.LANCZOS) for f in frames]
    lines = []
    if name in FULL:
        full = [f.resize((FULL_SIZE, FULL_SIZE), Image.LANCZOS) for f in frames]
        lines.append(save(full, OUT / name, name))
    if name in AVATARS:
        lines.append(save(heads, OUT / 'avatar' / name, name))
    return lines


if __name__ == '__main__':
    videos = sorted(v for v in Path(sys.argv[1]).glob('*.mp4') if v.stem in FULL | AVATARS) if len(sys.argv) == 2 else []
    if not videos:
        sys.exit(__doc__)
    with ProcessPoolExecutor(max_workers=4) as pool:
        for lines in pool.map(convert, videos):
            print(*lines, sep='\n')
