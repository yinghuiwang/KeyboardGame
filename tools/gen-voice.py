#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tools/gen-voice.py —— 生成《字母果冻星》的朗读片段,写入 js/voice-data.js

做什么
    把游戏里会朗读的全部文本(有限集合)用 edge-tts 的神经语音合成成小段 mp3,
    裁掉首尾静音、统一音量、压成 24 kHz 单声道 32 kbps,再以 base64 写进
    js/voice-data.js(KG.VOICE)。js/audio.js 的 KG.audio.speak 优先播这些片段,
    查不到的文本才退回浏览器的 speechSynthesis。

文本来源
    1. js/data.js 的 KG.KEYS / KG.KEYS_WIN:zh、en、shiftZh、shiftEn
    2. js/data.js 的 KG.WORDS:英文单词与中文释义;KG.SPELL_WORDS:拼一拼的英文单词(只生成英文)
    3. 本文件里的 ZH_PHRASES / EN_PHRASES:固定语句(要加新句子就加在这里)
    中文模式下的单个拉丁字母由英文语音读,所以字母只生成英文片段。

依赖
    python3 ≥ 3.8、edge-tts(pip install edge-tts)、node(读 data.js)、
    ffmpeg(带 libmp3lame)。需要联网:文本会发给微软 Edge 的在线朗读服务,
    只发送要朗读的文本本身。

用法
    python3 -m venv /tmp/kgvoice-venv && /tmp/kgvoice-venv/bin/pip install edge-tts
    /tmp/kgvoice-venv/bin/python tools/gen-voice.py            # 生成 js/voice-data.js
    /tmp/kgvoice-venv/bin/python tools/gen-voice.py --list     # 只列出要生成的文本
    可选参数:--cache 目录(默认 /tmp/kgvoice/cache,已合成过的不会重复请求)
              --out 文件(默认 <项目>/js/voice-data.js)

改了声音参数(VOICES)或文本后重跑即可;缓存按"语音 + 参数 + 文本"区分。
文本键的归一化规则(norm_key)必须和 js/audio.js 里的 clipKey 保持一致。
"""
import argparse
import array
import asyncio
import base64
import hashlib
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 语音与参数:中文是活泼的年轻女声,英文是小女孩声。rate 略慢、pitch 略高,不到失真的程度。
VOICES = {
    'zh': {'voice': 'zh-CN-XiaoyiNeural', 'rate': '-8%', 'pitch': '+8Hz'},
    'en': {'voice': 'en-US-AnaNeural', 'rate': '-10%', 'pitch': '+0Hz'},
}

# 固定语句:(实际合成的文本——带感情的标点, [游戏里可能传入的写法, …])
# 第二项里的每种写法归一化后都指向同一个片段。
ZH_PHRASES = [
    ('请按,', ['请按']),
    ('这是,', ['这是']),
    ('再按一次!', ['再按一次']),
    ('按一个键试试吧!', ['按一个键试试', '按一个键试试吧']),
    ('眼睛休息一下,看看远处。', ['眼睛休息一下,看看远处']),
    ('太棒啦!', ['太棒啦', '太棒了']),
    ('加速啦!', ['加速啦']),
    ('最后冲刺!', ['最后冲刺']),
    ('真厉害!', ['真厉害']),
    ('找到啦!', ['找到啦', '找到了']),
    ('加油!', ['加油']),
    ('完成啦!', ['完成啦']),
    ('这一局结束啦!', ['这一局结束啦']),
    ('新纪录!', ['新纪录']),
    ('新发现!', ['新发现']),
    ('暴击!', ['暴击']),
    ('再来一局!', ['再来一局']),
    ('准备!', ['准备']),
    ('按键盘上任意一个键!', ['按键盘上任意一个键']),
    ('听一听,找到它!', ['听一听,找到它']),
    ('休息一下。', ['休息一下']),
    ('按住不放哦!', ['按住不放哦']),
    ('把窗口拉大一点再玩。', ['把窗口拉大一点再玩']),
    # 道具名(戳破礼物泡泡时读)
    ('慢慢来!', ['慢慢来']),
    ('变大大!', ['变大大']),
    ('双倍星!', ['双倍星']),
    ('保护罩!', ['保护罩']),
    ('加一颗心!', ['加一颗心']),
    ('果冻雨!', ['果冻雨']),
    ('烟花!', ['烟花']),
    # 局内事件名
    ('彩虹时刻!', ['彩虹时刻']),
    ('数到五!', ['数到五']),
]
EN_PHRASES = [
    ('Press', ['Press']),
    ('This is', ['This is']),
    ('Press it again!', ['Press it again', 'Press again']),
    ('Try pressing a key!', ['Try pressing a key']),
    ('Rest your eyes. Look far away.', ['Rest your eyes. Look far away.', 'Rest your eyes and look far away']),
    ('Great job!', ['Great job']),
    ('Speed up!', ['Speed up']),
    ('Final sprint!', ['Final sprint']),
    ('Awesome!', ['Awesome']),
    ('You found it!', ['You found it']),
    ('You can do it!', ['You can do it']),
    ('All done!', ['All done']),
    ('Round over!', ['Round over']),
    ('New record!', ['New record']),
    ('New discovery!', ['New discovery']),
    ('Critical hit!', ['Critical hit']),
    ('One more round!', ['One more round']),
    ('Ready?', ['Ready']),
    ('Press any key on the keyboard!', ['Press any key on the keyboard']),
    ('Listen, and find it!', ['Listen and find it']),
    ('Take a break.', ['Take a break']),
    # Power-up names (read when a gift bubble is popped)
    ('Slow motion!', ['Slow motion']),
    ('Big jellies!', ['Big jellies']),
    ('Double stars!', ['Double stars']),
    ('Shield!', ['Shield']),
    ('Extra heart!', ['Extra heart']),
    ('Jelly rain!', ['Jelly rain']),
    ('Fireworks!', ['Fireworks']),
    # Event names
    ('Rainbow time!', ['Rainbow time']),
    ('Count to five!', ['Count to five']),
]

_PUNCT = re.compile(
    r'[\s!-/:-@\[-`{-~‐-‧　-〿＀-／：-＠［-｀｛-･]+')


def norm_key(text, lang):
    """与 audio.js 的 clipKey 相同:小写;标点和空白——中文整个去掉,英文压成一个空格。"""
    s = _PUNCT.sub('' if lang == 'zh' else ' ', str(text).lower())
    return s.strip()


def load_game_data():
    js = ("global.window={};require(process.argv[1]);const K=window.KG;"
          "process.stdout.write(JSON.stringify({keys:K.KEYS,win:K.KEYS_WIN,words:K.WORDS,spell:K.SPELL_WORDS||[]}))")
    out = subprocess.run(['node', '-e', js, os.path.join(ROOT, 'js', 'data.js')],
                         check=True, capture_output=True)
    return json.loads(out.stdout.decode('utf-8'))


def collect():
    """返回 {lang: {key: say}} 和 {lang: {aliasKey: key}}"""
    data = load_game_data()
    clips = {'zh': {}, 'en': {}}
    alias = {'zh': {}, 'en': {}}

    def put(lang, text, say=None):
        if not text:
            return
        if lang == 'zh' and re.fullmatch(r'[A-Za-z]', text):
            return                      # 单个字母归英文语音
        k = norm_key(text, lang)
        if k and k not in clips[lang]:
            clips[lang][k] = say or text

    for table in (data['keys'], data['win']):
        for key in table.values():
            put('zh', key.get('zh'))
            put('zh', key.get('shiftZh'))
            put('en', key.get('en'))
            put('en', key.get('shiftEn'))
    for w in data['words'].values():
        put('en', w['en'])
        put('zh', w['zh'])
    for w in data.get('spell', []):
        put('en', w['w'].lower(), w['w'].capitalize() + '!')      # 拼一拼:拼完读单词(中文界面也读英文)
    for lang, phrases in (('zh', ZH_PHRASES), ('en', EN_PHRASES)):
        for say, variants in phrases:
            main = norm_key(variants[0], lang)
            clips[lang][main] = say
            for v in variants[1:]:
                k = norm_key(v, lang)
                if k != main:
                    alias[lang][k] = main
    return clips, alias


async def synth_all(jobs, cache_dir):
    import edge_tts
    sem = asyncio.Semaphore(6)

    async def one(lang, key, say, path):
        if os.path.exists(path) and os.path.getsize(path) > 500:
            return
        v = VOICES[lang]
        async with sem:
            for attempt in range(4):
                try:
                    tmp = path + '.part'
                    await edge_tts.Communicate(say, v['voice'], rate=v['rate'], pitch=v['pitch']).save(tmp)
                    if os.path.getsize(tmp) <= 500:
                        raise RuntimeError('empty audio')
                    os.replace(tmp, path)
                    return
                except Exception as e:      # noqa: BLE001
                    if attempt == 3:
                        raise RuntimeError('合成失败 [%s] %r: %s' % (lang, say, e))
                    await asyncio.sleep(1.5 * (attempt + 1))

    await asyncio.gather(*[one(*j) for j in jobs])


RATE = 24000


def process(path):
    """mp3 → 裁静音、统一峰值、加淡入淡出 → 32 kbps mp3 字节;返回 (bytes, 秒数)"""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'],
                         check=True, capture_output=True).stdout
    pcm = array.array('h')
    pcm.frombytes(raw[:len(raw) // 2 * 2])
    if sys.byteorder == 'big':
        pcm.byteswap()
    peak = max(1, max(abs(x) for x in pcm)) if len(pcm) else 1
    thr = max(60, int(peak * 0.012))
    first = next((i for i, x in enumerate(pcm) if abs(x) > thr), 0)
    last = next((i for i in range(len(pcm) - 1, -1, -1) if abs(pcm[i]) > thr), len(pcm) - 1)
    a = max(0, first - int(RATE * 0.025))
    b = min(len(pcm), last + int(RATE * 0.07))
    seg = pcm[a:b]
    if len(seg) < RATE * 0.08:
        raise RuntimeError('片段太短(%d 采样): %s' % (len(seg), path))
    gain = min(8.0, 0.72 * 32767 / peak)             # 峰值统一到约 -3 dB,最多放大 8 倍
    fade = int(RATE * 0.006)
    n = len(seg)
    for i in range(n):
        g = gain
        if i < fade:
            g *= i / fade
        elif i >= n - fade:
            g *= (n - 1 - i) / fade
        v = int(seg[i] * g)
        seg[i] = 32767 if v > 32767 else -32768 if v < -32768 else v
    if sys.byteorder == 'big':
        seg.byteswap()
    out = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                          '-c:a', 'libmp3lame', '-b:a', '32k', '-ar', str(RATE), '-ac', '1',
                          '-id3v2_version', '0', '-f', 'mp3', '-'],
                         input=seg.tobytes(), check=True, capture_output=True).stdout
    return out, n / RATE


def main():
    ap = argparse.ArgumentParser(description='生成 js/voice-data.js')
    ap.add_argument('--cache', default='/tmp/kgvoice/cache')
    ap.add_argument('--out', default=os.path.join(ROOT, 'js', 'voice-data.js'))
    ap.add_argument('--list', action='store_true', help='只列出文本,不合成')
    args = ap.parse_args()

    clips, alias = collect()
    if args.list:
        for lang in ('zh', 'en'):
            print('== %s: %d 条, 别名 %d 条' % (lang, len(clips[lang]), len(alias[lang])))
            for k, say in clips[lang].items():
                print('  %-34s <- %s' % (k, say))
        return

    os.makedirs(args.cache, exist_ok=True)
    jobs = []
    for lang in ('zh', 'en'):
        v = VOICES[lang]
        for key, say in clips[lang].items():
            h = hashlib.sha1('|'.join([v['voice'], v['rate'], v['pitch'], say]).encode('utf-8')).hexdigest()[:16]
            jobs.append((lang, key, say, os.path.join(args.cache, '%s-%s.mp3' % (lang, h))))
    asyncio.run(synth_all(jobs, args.cache))

    data = {'zh': {}, 'en': {}}
    total_sec = 0.0
    for lang, key, say, path in jobs:
        mp3, sec = process(path)
        total_sec += sec
        data[lang][key] = base64.b64encode(mp3).decode('ascii')

    lines = [
        '/*',
        ' * js/voice-data.js —— 朗读片段(由 tools/gen-voice.py 生成,不要手改)',
        ' * KG.VOICE = { format, voices, zh: { 归一化文本: base64 mp3 }, en: { … }, alias: { zh: {…}, en: {…} } }',
        ' * 语音:中文 %s(rate %s, pitch %s),英文 %s(rate %s, pitch %s)' % (
            VOICES['zh']['voice'], VOICES['zh']['rate'], VOICES['zh']['pitch'],
            VOICES['en']['voice'], VOICES['en']['rate'], VOICES['en']['pitch']),
        ' * 片段:中文 %d 条,英文 %d 条,合计 %.0f 秒;mp3 24 kHz 单声道 32 kbps' % (
            len(data['zh']), len(data['en']), total_sec),
        ' */',
        '(function () {',
        "  'use strict';",
        '  var KG = window.KG = window.KG || {};',
        '  KG.VOICE = {',
        "    format: 'audio/mpeg',",
        '    voices: %s,' % json.dumps({k: v['voice'] for k, v in VOICES.items()}),
        '    alias: %s,' % json.dumps(alias, ensure_ascii=False),
    ]
    for lang in ('zh', 'en'):
        lines.append('    %s: {' % lang)
        items = list(data[lang].items())
        for i, (k, b64) in enumerate(items):
            lines.append('      %s: "%s"%s' % (json.dumps(k, ensure_ascii=False), b64, ',' if i < len(items) - 1 else ''))
        lines.append('    }%s' % (',' if lang == 'zh' else ''))
    lines += ['  };', '})();', '']
    with open(args.out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    print('写入 %s:中文 %d 条,英文 %d 条,别名 %d 条,音频合计 %.1f 秒,文件 %.2f MB' % (
        args.out, len(data['zh']), len(data['en']), len(alias['zh']) + len(alias['en']),
        total_sec, os.path.getsize(args.out) / 1e6))


if __name__ == '__main__':
    main()
