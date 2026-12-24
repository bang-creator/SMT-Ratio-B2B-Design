"""Local deterministic flow tests. No account, network or working tree writes."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import router_flow as flow


class FlowTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        (self.root/'docs').mkdir()
        (self.root/flow.MEMORY).write_text('Decisions')
        self.file = self.root/'app.css'
        self.file.write_text('old')
        self.enterContext(patch.object(flow.r, 'ROOT', self.root))
        self.enterContext(patch.object(flow, 'sources', return_value=['app.css']))
        self.enterContext(patch.object(flow, 'fingerprint', side_effect=lambda: {
            'app.css': self.file.read_text(), 'other': (self.root/'other').exists()}))
        self.check = self.enterContext(patch.object(flow, 'verify', return_value=''))
        self.worker = self.enterContext(patch.object(flow, 'call', side_effect=self.respond))

    def respond(self, folder, role, *args, **kwargs):
        if role in ('implement', 'complex'):
            self.file.write_text('new')
        return 'PASS'

    def execute(self):
        return flow.flow(self.root, 'approved', ['app.css'], None, None, 'implement',
                         explicit_review=True)

    def execute_routine(self):
        return flow.flow(self.root, 'approved', ['app.css'], None, None, 'implement')

    def test_failed_check_stops_before_review(self):
        self.check.return_value = 'failed'
        with self.assertRaisesRegex(ValueError, 'Stopped without automatic repair'):
            self.execute()
        self.worker.assert_called_once()
        self.check.assert_called_once()

    def test_explicit_review_cannot_trigger_repair(self):
        def reject(folder, role, *args, **kwargs):
            self.respond(folder, role)
            return 'FIX\nMissing behavior'
        self.worker.side_effect = reject
        with self.assertRaisesRegex(ValueError, 'Stopped without automatic repair'):
            self.execute()
        self.check.assert_called_once()
        self.assertEqual([c.args[1] for c in self.worker.call_args_list], ['implement', 'review'])

    def test_scope_and_stale_state(self):
        before = flow.fingerprint()
        (self.root/'other').touch()
        self.assertNotEqual(flow.signature(before), flow.signature(flow.fingerprint()))
        with self.assertRaisesRegex(ValueError, 'Outside scope'):
            flow.guard(before, ['app.css'])

    def test_unknown_review_stops(self):
        def ambiguous(folder, role, *args, **kwargs):
            self.respond(folder, role)
            return 'unclear'
        self.worker.side_effect = ambiguous
        with self.assertRaisesRegex(ValueError, 'requires Personal'):
            self.execute()
        self.assertEqual(self.check.call_count, 1)

    def test_routine_implement_skips_review_and_writes_summary(self):
        result = self.execute_routine()
        self.assertIn('review=skipped', result)
        self.assertEqual([c.args[1] for c in self.worker.call_args_list], ['implement'])
        summary = (self.root/'summary.md').read_text()
        self.assertIn('Changed paths: app.css', summary)
        self.assertIn('Review mode: skipped', summary)

    def test_complex_role_skips_automatic_review(self):
        result = flow.flow(self.root, 'approved', ['app.css'], None, None, 'complex')
        self.assertIn('review=skipped', result)
        self.assertEqual([c.args[1] for c in self.worker.call_args_list], ['complex'])

    def test_changed_src_skips_automatic_review(self):
        src = self.root/'src'
        src.mkdir()
        target = src/'app.css'
        target.write_text('old')
        self.file = target
        self.enterContext(patch.object(flow, 'sources', return_value=['src/app.css']))
        self.enterContext(patch.object(flow, 'fingerprint', side_effect=lambda: {
            'src/app.css': self.file.read_text(), 'other': (self.root/'other').exists()}))
        result = flow.flow(self.root, 'approved', ['src/app.css'], None, None, 'implement')
        self.assertIn('review=skipped', result)
        self.assertEqual([c.args[1] for c in self.worker.call_args_list], ['implement'])

    def test_after_recipe_captures_without_comparison(self):
        capture = self.enterContext(patch.object(flow, 'ui'))
        result = flow.flow(self.root, 'approved', ['app.css'], None, self.root/'recipe.json',
                           'implement')
        self.assertIn('review=skipped', result)
        self.assertEqual([c.args[1] for c in capture.call_args_list], ['capture'])
        self.assertIn('Screenshots:', (self.root/'summary.md').read_text())

    def test_after_recipe_allows_new_ui_file(self):
        target = self.root/'app'/'new.css'
        capture = self.enterContext(patch.object(flow, 'ui'))

        def create(folder, role, *args, **kwargs):
            if role == 'implement':
                target.parent.mkdir()
                target.write_text('new')
            return 'PASS'

        self.worker.side_effect = create
        self.enterContext(patch.object(flow, 'sources', return_value=[]))

        def snapshot():
            return {'app/new.css': target.read_text() if target.exists() else None}

        self.enterContext(patch.object(flow, 'fingerprint', side_effect=snapshot))
        result = flow.flow(self.root, 'approved', ['app/new.css'], None, self.root/'recipe.json',
                           'implement')
        self.assertIn('review=skipped', result)
        capture.assert_called_once()

    def test_large_required_review_gets_bounded_summary(self):
        def large(folder, role, prompt, **kwargs):
            if role == 'implement':
                self.file.write_text('new\n' + ('x' * 9000))
            return 'PASS'
        self.worker.side_effect = large
        result = self.execute()
        self.assertIn('checks + review', result)
        review_prompt = self.worker.call_args_list[-1].args[2]
        self.assertIn('full delta is saved locally', review_prompt)
        self.assertIn('app.css:', review_prompt)
        self.assertNotIn('x' * 9000, review_prompt)

    def test_new_files_cannot_escape_scope(self):
        for path in ('app/../scripts/job.js', 'app/data/seed-x.js', 'app/binary.png'):
            with self.assertRaises(ValueError):
                flow.flow(self.root, 'approved', [path], None, self.root/'after.json', 'implement')
        self.worker.assert_not_called()

    def test_ui_failure_does_not_retry(self):
        def capture(folder, mode, *args):
            (folder/'ui.log').write_text('TimeoutError: demo row missing')
            raise flow.subprocess.CalledProcessError(1, 'capture')
        with patch.object(flow, 'ui', side_effect=capture) as ui:
            with self.assertRaisesRegex(ValueError, 'Stopped without automatic repair'):
                flow.flow(self.root, 'approved', ['app.css'], None, self.root/'after.json', 'implement')
        ui.assert_called_once()
        self.worker.assert_called_once()

    def test_routine_recipe_compares_both_states(self):
        with patch.object(flow, 'ui') as ui:
            flow.flow(self.root, 'approved', ['app.css'], self.root/'before.json', None, 'implement')
        self.assertEqual([c.args[1] for c in ui.call_args_list], ['capture', 'capture', 'compare'])
