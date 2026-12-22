import base64
import io
import wave
from types import SimpleNamespace
import pytest
from fastapi import HTTPException
import lyria4 as l4
from lyria4_contract import Lyria4Request as R

def test_payload_modes_and_api_boundaries():
    body = l4.build_payload(R(prompt='Warm jazz', instrumental=True))
    assert body['model'] == 'lyria-4' and body['background'] and body['store']
    assert body['response_format']['mime_type'] == 'audio/mp3'
    assert 'No vocals' in body['input']
    edit = l4.build_payload(R(mode='edit', prompt='Extend the ending'), 'previous-id')
    assert edit['previous_interaction_id'] == 'previous-id'
    assert l4.build_payload(R(prompt='Piano', format='wav'))['response_format']['mime_type'] == 'audio/wav'
    for r in [R(prompt=' '), R(prompt='Piano', lyrics='hi',instrumental=True), R(mode='edit', prompt='Extend'), R(mode='style',prompt='jazz'), R(prompt='jazz',reference='AAAA')]:
        with pytest.raises(HTTPException): l4.build_payload(r)

def test_instrumental_reference_validation():
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(8000);f.writeframes(b'\0'*8000*2*3)
    ref=base64.b64encode(buf.getvalue()).decode()
    for mode in ['style','arrange']:
        body=l4.build_payload(R(mode=mode,prompt='jazz',reference=ref,reference_mime='audio/wav',reference_instrumental=True))
        assert body['input'][1]['type']=='audio'
        assert body['input'][1]['data']==ref
    with pytest.raises(HTTPException): l4.build_payload(R(mode='style',prompt='jazz',reference=ref))
    with pytest.raises(HTTPException): l4.build_payload(R(mode='style',prompt='jazz',reference='AAAA',reference_instrumental=True))

def test_signed_tickets_are_owner_bound_expiring_and_tamper_proof(monkeypatch):
    monkeypatch.setenv('GEMINI_API_KEY','offline-test-value')
    ticket=l4.ticket_for('interaction','owner')
    request=SimpleNamespace(cookies={l4.COOKIE:'owner'})
    assert l4.verify_ticket(ticket,request)=='interaction'
    for value,req in [(ticket,SimpleNamespace(cookies={l4.COOKIE:'other'})),(ticket+'x',request)]:
        with pytest.raises(HTTPException) as e:l4.verify_ticket(value,req)
        assert e.value.status_code==403
    monkeypatch.setattr(l4.time,'time',lambda:10**12)
    with pytest.raises(HTTPException):l4.verify_ticket(ticket,request)

def test_background_job_poll_audio_range_edit_and_cross_user(client,monkeypatch):
    monkeypatch.setenv('GEMINI_API_KEY','offline-test-value')
    calls=[]
    def upstream(method,suffix='',body=None):
        calls.append((method,body))
        if method=='POST':return {'id':'offline-job','status':'in_progress'}
        return {'id':'offline-job','status':'completed','outputs':[{'type':'audio','mime_type':'audio/mpeg','data':base64.b64encode(b'ID3'+b'0'*100).decode()},{'type':'text','text':'Song plan'}]}
    monkeypatch.setattr(l4,'api',upstream)
    l4.cache.clear()
    created=client.post('/api/lyria4/jobs',json={'prompt':'jazz'})
    assert created.status_code==200
    assert 'httponly' in created.headers['set-cookie'].lower()
    ticket=created.json()['ticket']
    polled=client.get('/api/lyria4/jobs/'+ticket)
    assert polled.json()['status']=='completed'
    audio_url=polled.json()['audio_url']
    assert client.get(audio_url,headers={'Range':'bytes=0-2'}).content==b'ID3'
    assert 'attachment' in client.get(audio_url+'?download=true').headers['content-disposition']
    assert client.post('/api/lyria4/jobs',json={'mode':'edit','prompt':'extend','previous_ticket':ticket}).status_code==200
    assert calls[-1][1]['previous_interaction_id']=='offline-job'
    assert len([c for c in calls if c[0]=='GET'])==1  # Playback and download do not regenerate.
    client.cookies.clear()
    assert client.get(audio_url).status_code==403

def test_missing_key_free_preview_and_page(client,monkeypatch):
    monkeypatch.delenv('GEMINI_API_KEY',raising=False)
    assert client.get('/lyria4').status_code==200
    assert client.get('/api/lyria4/config').json()['configured'] is False
    assert client.post('/api/lyria4/preview',json={'prompt':'jazz'}).status_code==200
    assert client.post('/api/lyria4/jobs',json={'prompt':'jazz'}).status_code==503
    assert client.post('/api/lyria4/jobs',json={'prompt':'jazz','images':[]}).status_code==422


def test_actual_steps_response_and_delayed_audio(monkeypatch):
    raw=b"ID3audio"
    data={"steps":[{"type":"user_input","content":[{"type":"text","text":"not lyrics"}]},{"type":"model_output","content":[{"type":"text","text":"Song plan"}]},{"type":"model_output","content":[{"type":"audio","mime_type":"audio/mpeg","data":base64.b64encode(raw).decode()}]}]}
    audio,mime,text=l4.result_data(data)
    assert (audio,mime,text)==(raw,"audio/mpeg","Song plan")
    monkeypatch.setattr(l4,'api',lambda *args: {"status":"completed","steps":[{"type":"model_output","content":[{"type":"text","text":"Plan still rendering"}]}]})
    state,hit=l4.get_result('delayed-offline-id')
    assert state['status']=='in_progress' and state['phase']=='finalizing' and hit is None


def test_task_status_preserves_queue_finalizing_and_terminal_failure(client, monkeypatch):
    monkeypatch.setenv('GEMINI_API_KEY', 'offline-test-value')
    monkeypatch.setattr(l4, 'api', lambda *a, **kw: {'id': 'phase-fixture', 'status': 'queued'})
    ticket = client.post('/api/lyria4/jobs', json={'prompt': 'jazz'}).json()['ticket']
    assert client.get('/api/lyria4/jobs/' + ticket).json()['phase'] == 'queued'
    monkeypatch.setattr(l4, 'get_result', lambda _id: ({'status': 'in_progress', 'phase': 'finalizing', 'message': '等待最终音频'}, None))
    finalizing = client.get('/api/lyria4/jobs/' + ticket).json()
    assert finalizing['phase'] == 'finalizing' and finalizing['message'] == '等待最终音频'
    monkeypatch.setattr(l4, 'get_result', lambda _id: ({'status': 'incomplete'}, None))
    failed = client.get('/api/lyria4/jobs/' + ticket).json()
    assert failed['status'] == 'incomplete' and '生成未完成' in failed['message']
