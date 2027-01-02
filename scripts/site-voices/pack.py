# Puts new recordings into the website: site/home/voices/<voice>.ogg and .json. The last of three
# steps, after record.mjs and align.ps1; docs/website.md has them all.
#   python scripts/site-voices/pack.py <work folder> [folder to write to]
# Needs numpy, soundfile and ffmpeg. Sentences that weren't recorded this time are kept as they are,
# and ones no longer in lines.json are dropped.
import concurrent.futures, json, pathlib, subprocess, sys
import numpy as np, soundfile

here = pathlib.Path(__file__).parent
work = pathlib.Path(sys.argv[1])
site = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else here / '../../site/home/voices'
lines = json.loads((here / 'lines.json').read_text('utf-8'))
heard = json.loads((work / 'heard.json').read_text('utf-8'))
times = json.loads((work / 'times.json').read_text('utf-8-sig'))
if set(heard) - set(times): sys.exit(f'No times for {", ".join(sorted(set(heard) - set(times)))}. Record them again with another --seed.')

LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
PER_SECOND, BANDS = 12, [(90, 260), (260, 600), (600, 1300), (1300, 2800), (2800, 7000)]  # as in sound.js
(work / 'cut').mkdir(exist_ok=True)

def tidy(name):
    sound, rate = soundfile.read(work / f'wav/{name}.wav')
    # Trim the silence, make every voice about as loud, and fade the ends.
    hundredth = int(rate * .01)
    loudness = np.sqrt(np.mean(sound[:len(sound) // hundredth * hundredth].reshape(-1, hundredth) ** 2, axis=1) + 1e-12)
    loud = loudness > max(loudness) * .03
    start = max(0, np.argmax(loud) * .01 - .03)
    end = min(len(sound) / rate, (len(loud) - np.argmax(loud[::-1])) * .01 + .12)
    sound = sound[int(start * rate):int(end * rate)].copy()
    sound *= min(.115 / np.sqrt(np.mean(sound[np.abs(sound) > .01] ** 2)), .97 / np.max(np.abs(sound)))
    fade = int(.012 * rate); sound[:fade] *= np.linspace(0, 1, fade)
    fade = int(.09 * rate); sound[-fade:] *= np.linspace(1, 0, fade)
    soundfile.write(work / f'cut/{name}.wav', sound, rate, subtype='PCM_16')

    # When each word on the page starts and ends, in hundredths of a second. The recogniser may hear one
    # word on the page as several ("forty_two" is shown as 42).
    words, said = [], 0
    for word in heard[name].split():
        parts = len(''.join(letter if letter.isalnum() or letter in "'’" else ' ' for letter in word).split())
        if not parts: continue
        first, last = times[name][said][0] - start, times[name][said + parts - 1][1] - start
        words += [max(0, round(first * 100)), min(round(last * 100), round(len(sound) / rate * 100))]
        said += parts
    assert said == len(times[name]), f'{name}: {said} words, but {len(times[name])} were timed'

    # How loud five bands of the voice are, twelve times a second, for the drawings that move with it.
    step, levels = rate // PER_SECOND, []
    for moment in range(len(sound) // step + 1):
        part = sound[moment * step:(moment + 1) * step]
        part = np.pad(part, (0, step - len(part))) * np.hanning(step)
        strength, pitch = np.abs(np.fft.rfft(part)), np.fft.rfftfreq(step, 1 / rate)
        levels.append([np.sqrt(np.sum(strength[(pitch >= low) & (pitch < high)] ** 2)) for low, high in BANDS])
    levels = np.array(levels)
    levels = np.clip(levels / (np.percentile(levels, 96, axis=0) + 1e-9), 0, 1) ** .6

    # The first voice people hear gets a little more quality than the others.
    quality = '20k' if name.startswith(('reuben.', 'cast.')) else '14k'
    ogg = subprocess.run(['ffmpeg', '-v', 'error', '-i', work / f'cut/{name}.wav', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libopus', '-b:a', quality,
                          '-ac', '1', '-application', 'voip', '-frame_duration', '60', '-f', 'ogg', '-'], check=True, capture_output=True).stdout
    seconds = round(len(sound) / rate, 3)
    return ogg, {'seconds': int(seconds) if seconds == int(seconds) else seconds, 'words': words, 'levels': ''.join(LETTERS[round(level * 63)] for level in levels.ravel())}

with concurrent.futures.ThreadPoolExecutor(8) as pool: new = dict(zip(heard, pool.map(tidy, heard)))

site.mkdir(parents=True, exist_ok=True)
for voice in [*lines['voices'], 'cast']:
    sounds, about, was = site / f'{voice}.ogg', site / f'{voice}.json', {}
    if about.exists():
        kept = sounds.read_bytes()
        was = {line: (kept[own['from']:own['from'] + own['size']], own) for line, own in json.loads(about.read_text('utf-8')).items()}
    ogg, entries = b'', {}
    for line, words in lines['lines'].items():
        if ('by' in words) != (voice == 'cast'): continue
        if f'{voice}.{line}' in new: sound, own = new[f'{voice}.{line}']
        elif line in was: sound, own = was[line]
        else: sys.exit(f'{voice} has never said {line}. Record it first.')
        entries[line] = {'from': len(ogg), 'size': len(sound), **{part: own[part] for part in ('seconds', 'words', 'levels')}}
        ogg += sound
    sounds.write_bytes(ogg)
    rows = ',\n'.join(f'  {json.dumps(line)}: {json.dumps(own, separators=(",", ":"))}' for line, own in entries.items())
    about.write_bytes(f'{{\n{rows}\n}}\n'.encode())
    print(f'{voice:8} {len(entries):3} sentences, {len(ogg) / 1024:4.0f} KB')
