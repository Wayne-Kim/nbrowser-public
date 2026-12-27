"""Check the published content without fetching any pages or loading third-party code."""
import hashlib
import json
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parent.parent


def table(page, name):
    script = re.findall(rf'<script id="{name}" type="application/json">(.*?)</script>', page, re.S)
    if len(script) != 1:
        raise AssertionError(f"Expected one {name} table, found {len(script)}")
    return json.loads(script[0])


class LocalizedSupportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = {
            name: (ROOT / (name + '.html')).read_text(encoding='utf-8')
            for name in ('index', 'support', 'privacy')
        }

    def test_shared_language_menu_and_page_labels(self):
        menu = table(self.pages['index'], 'labels')
        # Four languages offer a second writing system or regional choice.
        ranked = (
            'en zh-Hans zh-Hant hi es es-MX ar fr fr-CA bn pt-BR pt-PT '
            'id ur ru de ja pcm arz mr vi te sw ha tr pa-Arab fil ta yue wuu fa ko'
        ).split()
        self.assertEqual(list(menu), ranked)
        self.assertEqual(len({tag.split('-')[0] for tag in menu}), 28)
        for name, page in self.pages.items():
            labels = table(page, 'labels')
            self.assertEqual(list(labels), ranked, name)
            keys = set(re.findall(r'data-text="(\w+)"', page))
            for tag, words in labels.items():
                with self.subTest(page=name, tag=tag):
                    self.assertEqual(words['name'], menu[tag]['name'])
                    self.assertLessEqual(keys, set(words))
                    for key in keys:
                        self.assertTrue(words[key].strip(), key)
                        self.assertNotRegex(words[key], r'\{\d+\}|�')

    def test_support_answers_and_static_fallbacks(self):
        page = self.pages['support']
        self.assertEqual(page.count('<details>'), 12)
        fallbacks = set(re.findall(r'<article id="([^"]+)" lang="\1"', page))
        self.assertEqual(fallbacks, {'en', 'ko'})
        labels = table(page, 'labels')
        answers = table(page, 'answers')
        self.assertEqual(set(answers), set(labels) - fallbacks)
        for tag, words in answers.items():
            with self.subTest(tag=tag):
                self.assertEqual(set(words), {
                    'language', 'practice', 'test', 'purchases', 'contact',
                    'adsScope', 'faceWarning', 'deleteEveryone',
                })
                for key, value in words.items():
                    self.assertTrue(value.strip(), key)
                    self.assertNotRegex(value, r'[{}<>�]|mailto:|https?://')
                for key in ('more', 'testFeatures', 'adToggle', 'products', 'restore',
                            'testAccess', 'restoreHint', 'peopleDevice', 'faceRegistration'):
                    self.assertTrue(labels[tag][key].strip(), key)

    def test_legal_articles_keep_their_own_language_labels(self):
        page = self.pages['privacy']
        self.assertNotIn('id="answers"', page)
        self.assertEqual(set(re.findall(r'<article id="([^"]+)" lang="\1"', page)), {'en', 'ko'})

    def test_html_references_current_shared_assets(self):
        for ext in ['js', 'css']:
            name = 'discover/nb.' + ext
            revision = hashlib.sha256((ROOT / name).read_bytes()).hexdigest()[:10]
            for page in self.pages.values():
                self.assertIn(f'"{name}?v={revision}"', page)
