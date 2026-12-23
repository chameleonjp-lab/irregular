"""Offline release workflow tests. Run with Python 3, PyYAML, Bash and jq."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from unittest import TestCase, main
import yaml

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = yaml.load((ROOT / '.github/workflows/publish.yml').read_text(), Loader=yaml.BaseLoader)
STEPS = WORKFLOW['jobs']['publish']['steps']
REV = 'a' * 40
OLD = 'b' * 40
MOCKS = r'''
sleep() { :; }
curl() { printf '%s' "$PUBLIC"; }
gh() {
  echo "$@" >> calls
  case "$*" in
    *git/ref/heads/main*) echo "$HEAD_SHA" ;;
    *commits/*/pulls*) echo "$PULLS" ;;
    *dispatches*) return "$DISPATCH" ;;
    *contents/release/irregular.json*) echo "$PIN" ;;
    *) echo 'Unexpected request' >&2; return 1 ;;
  esac
}
'''


class Publish(TestCase):
    def invoke(self, i, **changes):
        env = dict(GH_TOKEN='test', GITHUB_SHA=REV, GITHUB_REPOSITORY='chameleonjp-lab/irregular',
                   GITHUB_OUTPUT='output', GITHUB_STEP_SUMMARY='summary', HEAD_SHA=REV, DISPATCH='0',
                   PIN=json.dumps({'commit': REV, 'files': {'index.html': sha256(b'current').hexdigest()}}),
                   PUBLIC='current')
        env.update(changes)
        with TemporaryDirectory() as tmp:
            def read(name):
                path = Path(tmp) / name
                return path.read_text() if path.is_file() else ''
            p = subprocess.run(['bash', '-e', '-o', 'pipefail', '-c', MOCKS + STEPS[i]['run']],
                               cwd=tmp, env=env, capture_output=True, text=True, timeout=10)
            return p.returncode, read('output'), read('calls')

    def test_event_and_privileges(self):
        self.assertEqual(WORKFLOW['on']['push']['branches'], ['main'])
        self.assertEqual(WORKFLOW['permissions'], {'contents': 'read', 'pull-requests': 'read'})
        self.assertFalse(any('uses' in step for step in STEPS))
        self.assertEqual([i for i, step in enumerate(STEPS) if 'secrets.' in str(step)], [1])
        for i in (1, 2):
            self.assertEqual(STEPS[i]['if'], "steps.source.outputs.merged == 'true'")

    def test_only_current_merge(self):
        for sha, merged, repo, ref, expected in [(REV, 'today', 1507705828, 'main', 'merged=true\n'),
                                                 (OLD, 'today', 1507705828, 'main', ''),
                                                 (REV, None, 1507705828, 'main', ''),
                                                 (REV, 'today', 1, 'main', ''),
                                                 (REV, 'today', 1507705828, 'other', '')]:
            pulls = json.dumps([dict(merge_commit_sha=sha, merged_at=merged, base=dict(repo=dict(id=repo), ref=ref))])
            self.assertEqual(self.invoke(0, PULLS=pulls)[:2], (0, expected))
        self.assertEqual(self.invoke(0, HEAD_SHA=OLD)[:2], (0, ''))

    def test_dispatch_or_fallback(self):
        self.assertEqual(self.invoke(1, GH_TOKEN=''), (0, '', ''))
        self.assertEqual(self.invoke(1), (0, '', 'api --method POST repos/chameleonjp-lab/chameleonjp-home-pages/'
                                                'actions/workflows/irregular.yml/dispatches -f ref=main --silent\n'))
        self.assertNotEqual(self.invoke(1, DISPATCH='1')[0], 0)

    def test_both_manifest_and_live_page(self):
        self.assertEqual(self.invoke(2)[0], 0)
        self.assertNotEqual(self.invoke(2, PUBLIC='old')[0], 0)
        self.assertNotEqual(self.invoke(2, PIN=json.dumps({'commit': OLD}))[0], 0)


if __name__ == '__main__':
    main()
