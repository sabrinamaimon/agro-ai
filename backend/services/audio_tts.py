import re
import uuid
import asyncio
import hashlib
import logging
from collections import OrderedDict
from backend.config import AUDIO_DIR

logger = logging.getLogger(__name__)

# Microsoft neural voices through edge-tts: a natural Bangla voice that does not
# depend on which voices the farmer's phone or browser happens to have.
BN_VOICE = "bn-BD-PradeepNeural"
EN_VOICE = "en-US-GuyNeural"
MAX_CHARS = 4000          # about a long chat answer; protects the free service
ATTEMPTS = 4              # the service sometimes stalls or drops a connection

_cache: "OrderedDict[str, bytes]" = OrderedDict()
_CACHE_SIZE = 40

_UNITS = r"(?:লিটার|লি\.|কেজি|গ্রাম|শতক|শতাংশ|বিঘা|হেক্টর|একর|মিটার|L|l|kg|ha|acre|litre|liter)"
_EMOJI = re.compile("[\U0001F000-\U0001FAFF☀-➿️‍]")


def speech_text(text: str, language: str = "bn") -> str:
    """Text written for reading turned into text for listening: no Markdown signs,
    emojis or table bars, and pauses where the eye would see a new line."""
    bn = language == "bn"
    lines = []
    for raw in str(text or "").replace("<br>", "\n").splitlines():
        line = raw.strip()
        if not line or re.fullmatch(r"[\s|:\-–—*_#=]+", line):
            continue  # empty, table divider or horizontal rule
        line = re.sub(r"^#{1,6}\s*", "", line)
        line = re.sub(r"^[*\-•]\s+", "", line)
        if line.startswith("|"):
            line = ", ".join(c.strip() for c in line.strip("|").split("|") if c.strip())
        line = re.sub(r"\*\*|__|`|\*", "", line)
        line = _EMOJI.sub("", line)
        # ২–৩ → ২ থেকে ৩ ; ২.৫ গ্রাম/লিটার → ২.৫ গ্রাম প্রতি লিটার ; ৳৯৩০ → ৯৩০ টাকা
        line = re.sub(r"(?<=[\d০-৯])\s*[–—-]\s*(?=[\d০-৯])", " থেকে " if bn else " to ", line)
        line = re.sub(r"\s*/\s*(?=" + _UNITS + ")", " প্রতি " if bn else " per ", line)
        line = line.replace("/", " বা " if bn else " or ")
        line = re.sub(r"৳\s*([\d০-৯,.]+)", r"\1 টাকা" if bn else r"\1 taka", line)
        line = re.sub(r"([\d০-৯,.]+)\s*৳", r"\1 টাকা" if bn else r"\1 taka", line)
        line = re.sub(r"[≈~]", "প্রায় " if bn else "about ", line)
        if bn:  # ৫০০g → ৫০০ গ্রাম, ২ml → ২ মিলি
            for unit, word in (("kg", "কেজি"), ("gm", "গ্রাম"), ("g", "গ্রাম"), ("ml", "মিলি"), ("mL", "মিলি"), ("L", "লিটার")):
                line = re.sub(r"([\d০-৯.]+)\s*" + unit + r"\b", r"\1 " + word, line)
            line = re.sub(r"প্রতি\s+(?:L|l|litre|liter)\b", "প্রতি লিটার", line)
            line = re.sub(r"প্রতি\s+kg\b", "প্রতি কেজি", line)
        if bn:
            # The Bangladeshi voice says a lone স like ছ ("সার" sounds "ছার"); in speech
            # স is শ, except in a conjunct before a hasanta (স্প্রে, স্থান), so respell it.
            line = re.sub(r"স(?!্)", "শ", line)
        line = re.sub(r"\s{2,}", " ", line).strip(" ,;")
        if not line:
            continue
        if line[-1] not in "।.!?:;,":
            line += "।" if bn else "."
        lines.append(line)
    return "\n".join(lines)[:MAX_CHARS]


async def speech_mp3(text: str, language: str = "bn", voice: str = None) -> bytes:
    """MP3 bytes of the text in a neural voice. Raises RuntimeError if the voice service fails."""
    spoken = speech_text(text, language)
    if not spoken:
        raise RuntimeError("nothing to speak")
    voice = voice or (BN_VOICE if language == "bn" else EN_VOICE)
    key = hashlib.sha1(f"{voice}|{spoken}".encode()).hexdigest()
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]

    audio = await _hedged(spoken, voice)
    _cache[key] = audio
    if len(_cache) > _CACHE_SIZE:
        _cache.popitem(last=False)
    return audio


async def _one(spoken: str, voice: str) -> bytes:
    import edge_tts
    audio = bytearray()
    async for chunk in edge_tts.Communicate(text=spoken, voice=voice, rate="+0%").stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
    if not audio:
        raise RuntimeError("no audio")
    return bytes(audio)


async def _hedged(spoken: str, voice: str) -> bytes:
    """The voice service usually answers in about a second but sometimes stalls or
    drops the connection. If a request is slow, a second one is started alongside it
    and whichever finishes first wins; a failed one is replaced, up to ATTEMPTS."""
    hedge_after = 1.2 + len(spoken) / 200      # seconds before sending a backup request
    deadline = asyncio.get_running_loop().time() + 20 + len(spoken) / 20
    started, running, last_error = 0, set(), None
    try:
        while True:
            if not running or (started < ATTEMPTS and not any(t.done() for t in running)):
                if started < ATTEMPTS:
                    running.add(asyncio.create_task(_one(spoken, voice)))
                    started += 1
            remaining = deadline - asyncio.get_running_loop().time()
            if remaining <= 0 or not running:
                break
            done, _ = await asyncio.wait(running, timeout=min(hedge_after, remaining),
                                         return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                running.discard(task)
                if task.exception() is None:
                    return task.result()
                last_error = task.exception()
            if not done and started >= ATTEMPTS:
                hedge_after = remaining  # nothing more to start: wait for the ones running
    finally:
        for task in running:
            task.cancel()
    logger.warning(f"Edge-TTS failed after {started} tries: {last_error}")
    raise RuntimeError("voice service unavailable")


async def generate_bengali_speech(text: str, voice: str = BN_VOICE, language: str = "bn") -> str:
    """Save the speech as an MP3 under /static/audio and return its path (older /api/tts)."""
    audio = await speech_mp3(text, language=language, voice=voice)
    filename = f"briefing_{uuid.uuid4().hex[:10]}.mp3"
    (AUDIO_DIR / filename).write_bytes(audio)
    return f"/static/audio/{filename}"
