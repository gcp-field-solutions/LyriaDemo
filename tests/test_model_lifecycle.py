import importlib
import json
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlparse

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]


class LifecycleTests(unittest.TestCase):
    def test_snapshot_covers_every_integrated_model_and_keeps_api_boundaries(self):
        data = json.loads((ROOT / 'static/model-lifecycle.json').read_text())
        self.assertEqual(data['schema_version'], 1)
        date.fromisoformat(data['checked_at'])
        keys = [(m['api'], m['id']) for m in data['models']]
        self.assertEqual(len(keys), len(set(keys)), 'API + model must be unique')
        integrated = {m['id'] for m in data['models'] if m['integrated']}
        if ROOT.name == 'VideoGenerationDemo':
            from app.model_catalog import CATALOG, resolve_model
            self.assertTrue(set(CATALOG) <= integrated)
            self.assertEqual(resolve_model('custom-model')[1].stage, 'Unknown')
        else:
            from catalog import MODELS
            ids = set(MODELS) if ROOT.name == 'LyriaDemo' else {m for models in MODELS.values() for m in models}
            self.assertTrue(ids <= integrated, ids - integrated)
        for model in data['models']:
            self.assertIn(model['stage'], {'GA','Preview','Experimental','Unknown'})
            self.assertIn(model['retirement_kind'], {'fixed','not_before','unannounced'})
            self.assertEqual(model['retirement_date'] is None, model['retirement_kind'] == 'unannounced')
            if model['retirement_date']:
                date.fromisoformat(model['retirement_date'])
            self.assertTrue(model['sources'])
            for url in model['sources']:
                self.assertEqual(urlparse(url).scheme, 'https')
                self.assertIn(urlparse(url).hostname, {'docs.cloud.google.com','cloud.google.com','ai.google.dev','aistudio.google.com'})

    def test_page_and_snapshot_are_reachable_without_a_generation_request(self):
        module = importlib.import_module('app.main' if ROOT.name == 'VideoGenerationDemo' else 'app')
        # The lifecycle page must remain independent of credentials and paid API availability.
        with patch.object(module, 'adc_available', return_value=False, create=True):
            client = TestClient(module.app)
            page = client.get('/models')
            self.assertEqual(page.status_code, 200)
            self.assertIn('/static/model-lifecycle.js', page.text)
            snapshot = client.get('/static/model-lifecycle.json')
            self.assertEqual(snapshot.status_code, 200)
            self.assertEqual(snapshot.json()['project'], ROOT.name)
            self.assertEqual(client.get('/static/model-lifecycle.js').status_code, 200)
            self.assertEqual(client.get('/static/model-lifecycle.css').status_code, 200)


if __name__ == '__main__':
    unittest.main()
