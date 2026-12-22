"""Background Interactions: polling survives Cloud Run idle CPU and restarts.

Tickets are signed, expire in 24 hours, and are bound to an HttpOnly owner cookie.
Audio files are a bounded disposable cache; a cache miss retrieves the same paid
interaction, never creates another generation. No credentials enter responses.
"""
import base64
import hashlib
import hmac
import io
import json
import os
from pathlib import Path
import secrets
import tempfile
import threading
import time
import wave
from urllib.parse import quote

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import FileResponse

from lyria4_contract import Lyria4Request

router = APIRouter(prefix='/api/lyria4')
ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions'
COOKIE = 'lyria4_owner'
TTL = 86400
MAX_AUDIO = 20 * 1024 * 1024
cache_dir = Path(tempfile.mkdtemp(prefix='lyria4-'))
cache_lock = threading.RLock()
cache = {}
create_lock = threading.Lock()
fetch_lock = threading.RLock()
MAX_CACHE_BYTES = 96 * 1024 * 1024

def key():
    value = os.getenv('GEMINI_API_KEY', '').strip()
    if not value:
        raise HTTPException(503, 'Lyria 4 需要服务端配置已启用付费层的 GEMINI_API_KEY；Cloud ADC 不能替代。')
    return value

def signing_key():
    return hmac.digest(key().encode(), b'lyria4-demo-ticket-v1', 'sha256')

def encode(value):
    return base64.urlsafe_b64encode(value).decode().rstrip('=')

def decode(value):
    return base64.urlsafe_b64decode(value + '=' * (-len(value) % 4))

def ticket_for(interaction_id, owner):
    payload = encode(json.dumps({'id': interaction_id, 'owner': owner, 'exp': int(time.time()) + TTL}).encode())
    return payload + '.' + encode(hmac.digest(signing_key(), payload.encode(), 'sha256'))

def verify_ticket(ticket, request):
    try:
        payload, sig = ticket.split('.')
        if not hmac.compare_digest(decode(sig), hmac.digest(signing_key(), payload.encode(), 'sha256')):
            raise ValueError()
        data = json.loads(decode(payload))
        if data['exp'] < time.time() or not hmac.compare_digest(data['owner'], request.cookies.get(COOKIE, '')):
            raise ValueError()
        return data['id']
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(403, '任务凭证无效、已过期或不属于此浏览器。请在原浏览器中继续。') from None

def api(method, suffix='', body=None):
    try:
        with httpx.Client(timeout=300) as client:
            r = client.request(method, ENDPOINT + suffix, headers={
                'x-goog-api-key': key(), 'Api-Revision': '2026-05-20',
            }, json=body)
        if r.status_code >= 400:
            hints = {400: '输入被拒绝；请检查器乐参考或提示词。', 401: '服务端密钥无效。',
                     403: '请检查密钥权限和付费层。', 404: '模型或上游任务已失效。',
                     429: '额度不足或请求过多，请检查付费层与配额。'}
            raise HTTPException(502, f'Lyria 4 返回 {r.status_code}。' + hints.get(r.status_code, '上游服务暂时不可用。'))
        return r.json()
    except httpx.HTTPError:
        raise HTTPException(504, '与 Lyria 4 通信中断。若创建任务时中断，任务可能仍计费，请勿连续重复提交。') from None

def build_payload(r, previous_id=None):
    if not r.prompt.strip():
        raise HTTPException(400, '请填写音乐或编辑描述。')
    if r.instrumental and r.lyrics.strip():
        raise HTTPException(400, '只要器乐时请清空歌词。')
    prompt = r.prompt.strip()
    if r.instrumental:
        prompt += '\nInstrumental. No vocals.'
    if r.lyrics.strip():
        prompt += '\nLyrics:\n' + r.lyrics.strip()
    body = {'model': 'lyria-4', 'input': prompt, 'background': True, 'store': True,
            'response_format': {'type': 'audio', 'mime_type': 'audio/wav' if r.format == 'wav' else 'audio/mp3'}}
    if r.mode == 'edit':
        if not previous_id or r.reference:
            raise HTTPException(400, '编辑需要选择本浏览器的已有版本，不能同时上传音频。')
        body['previous_interaction_id'] = previous_id
    elif r.previous_ticket:
        raise HTTPException(400, '请选择多轮编辑模式，或清空上个版本。')
    if r.mode in {'style', 'arrange'}:
        if not r.reference or not r.reference_instrumental:
            raise HTTPException(400, '请上传一段纯器乐参考，并确认不含语音、哼唱或人声。')
        try:
            raw = base64.b64decode(r.reference, validate=True)
        except Exception:
            raise HTTPException(400, '参考音频编码无效。') from None
        if not raw or len(raw) > MAX_AUDIO:
            raise HTTPException(400, '参考音频应为 3–307 秒 WAV/MP3，文件不超过 20 MB。')
        if r.reference_mime == 'audio/wav':
            try:
                with wave.open(io.BytesIO(raw)) as f:
                    duration = f.getnframes() / f.getframerate()
            except Exception:
                raise HTTPException(400, '请上传有效的 PCM WAV 或 MP3。') from None
            if not 3 <= duration <= 307:
                raise HTTPException(400, '器乐参考长度应为 3–307 秒。')
        elif not (raw[:3] == b'ID3' or (len(raw) > 1 and raw[0] == 255 and raw[1] & 224 == 224)):
            raise HTTPException(400, '请上传有效 MP3。')
        prefix = ('Create a new composition inspired by the style of this instrumental reference. ' if r.mode == 'style'
                  else 'Arrange this instrumental reference directly, preserving its timing and structure. ')
        body['input'] = [{'type': 'text', 'text': prefix + prompt},
                         {'type': 'audio', 'mime_type': 'audio/mp3' if r.reference_mime == 'audio/mpeg' else 'audio/wav', 'data': r.reference}]
    elif r.reference:
        raise HTTPException(400, '上传参考请使用风格参考或直接编曲模式。')
    return body

def result_data(data):
    audio, mime, texts = None, 'audio/mpeg', []
    blocks = list(data.get('outputs', []))
    for step in data.get('steps', []):
        if step.get('type') == 'model_output':
            blocks.extend(step.get('content', []))
    for block in blocks:
        if block.get('type') == 'audio' and block.get('data'):
            audio = base64.b64decode(block['data'], validate=True)
            mime = block.get('mime_type', mime)
        if block.get('text'):
            texts.append(block['text'])
    return audio, mime, '\n'.join(texts)

def get_result(interaction_id):
    # Avoid simultaneous large WAV downloads consuming the container memory.
    with fetch_lock:
        return fetch_result(interaction_id)

def fetch_result(interaction_id):
    with cache_lock:
        hit = cache.get(interaction_id)
        if hit and hit['expires'] > time.time() and hit['path'].is_file():
            return {'status': 'completed'}, hit
        if hit:
            cache.pop(interaction_id, None)
            hit['path'].unlink(missing_ok=True)
    data = api('GET', '/' + quote(interaction_id, safe=''))
    if data.get('status') != 'completed':
        return data, None
    audio, mime, text = result_data(data)
    if not audio:
        # The provider can mark a background task completed before the final
        # audio step is visible to GET. Keep polling the same interaction.
        return {'status': 'in_progress', 'phase': 'finalizing', 'message': '歌曲结构已生成，正在等待最终音频。'}, None
    if mime not in {'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav'}:
        raise HTTPException(502, '返回了不支持的音频格式。')
    with cache_lock:
        # Bound the RAM-backed Cloud Run filesystem as well as entry count.
        while cache and (len(cache) >= 4 or sum(x["bytes"] for x in cache.values()) + len(audio) > MAX_CACHE_BYTES):
            old = cache.pop(next(iter(cache)))
            old['path'].unlink(missing_ok=True)
        suffix = '.wav' if 'wav' in mime else '.mp3'
        path = cache_dir / (secrets.token_hex(16) + suffix)
        path.write_bytes(audio)
        hit = {'path': path, 'mime': mime, 'text': text, 'bytes': len(audio), 'expires': time.time() + 3600}
        cache[interaction_id] = hit
    return data, hit

@router.get('/config')
def config():
    return {'configured': bool(os.getenv('GEMINI_API_KEY', '').strip()), 'model': 'lyria-4', 'stage': 'GA',
            'retirement_date': None, 'max_reference_mb': 20, 'ticket_hours': 24}

@router.post('/preview')
def preview(r: Lyria4Request):
    body = build_payload(r, '<已选择的历史版本>' if r.previous_ticket else None)
    if isinstance(body['input'], list):
        body['input'][1]['data'] = '<器乐音频已省略>'
    return {'endpoint': ENDPOINT, 'api_revision': '2026-05-20', 'request': body}

@router.post('/jobs')
def create(r: Lyria4Request, request: Request, response: Response):
    previous = verify_ticket(r.previous_ticket, request) if r.mode == 'edit' and r.previous_ticket else None
    body = build_payload(r, previous)
    key()
    owner = request.cookies.get(COOKIE) or secrets.token_urlsafe(24)
    if not create_lock.acquire(blocking=False):
        raise HTTPException(409, '正在提交任务，请稍后再试。')
    try:
        data = api('POST', body=body)
    finally:
        create_lock.release()
    if not data.get('id'):
        raise HTTPException(502, '上游未返回任务编号，请勿连续重复提交。')
    response.set_cookie(COOKIE, owner, max_age=TTL, httponly=True, samesite='strict', secure=request.url.scheme == 'https')
    return {'ticket': ticket_for(data['id'], owner), 'status': data.get('status', 'in_progress')}

@router.get('/jobs/{ticket}')
def status(ticket: str, request: Request):
    interaction_id = verify_ticket(ticket, request)
    data, hit = get_result(interaction_id)
    if hit:
        return {'status': 'completed', 'phase': 'completed', 'text': hit['text'], 'bytes': hit['bytes'],
                'audio_url': f'/api/lyria4/audio/{ticket}', 'format': hit['path'].suffix[1:]}
    state = data.get('status', 'in_progress')
    return {'status': state, 'phase': data.get('phase', state if state in {'queued', 'failed', 'cancelled', 'incomplete'} else 'generating'),
            'message': '生成未完成。请调整提示词或纯器乐参考后再试。' if state in {'failed', 'cancelled', 'incomplete'} else data.get('message', '云端正在作曲，可停止等待后恢复查询。')}

@router.get('/audio/{ticket}')
def audio(ticket: str, request: Request, download: bool = False):
    interaction_id = verify_ticket(ticket, request)
    _, hit = get_result(interaction_id)
    if not hit:
        raise HTTPException(409, '音频尚未生成。')
    return FileResponse(hit['path'], media_type=hit['mime'], filename='lyria4' + hit['path'].suffix,
                        content_disposition_type='attachment' if download else 'inline')
