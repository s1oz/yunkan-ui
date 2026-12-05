"""Build version regressions using Python stdlib and CI Node runtime."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class VersionTests(unittest.TestCase):
    def generate(self, **metadata):
        env = {k: v for k, v in os.environ.items() if not k.startswith('BUILD_')}
        env.update(metadata)
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / 'version.json'
            subprocess.run([sys.executable, str(ROOT / 'scripts/write-version.py'), str(output)],
                           env=env, check=True, capture_output=True)
            return json.loads(output.read_text(encoding='utf-8'))

    def test_local_defaults_match_checkout(self):
        expected = dict(version='dev', revision='', built_at='')
        self.assertEqual(self.generate(), expected)
        self.assertEqual(json.loads((ROOT / 'public/version.json').read_text()), expected)

    def test_exact_metadata_and_quoted_values(self):
        version = 'v1.2.3-"quoted"-$(echo unexpected)-<tag>'
        expected = dict(version=version, revision='a' * 40, built_at='2026-01-01T00:00:00Z')
        self.assertEqual(self.generate(BUILD_VERSION=version, BUILD_REVISION=expected['revision'],
                                       BUILD_BUILT_AT=expected['built_at']), expected)

    def test_empty_version_falls_back_to_dev(self):
        self.assertEqual(self.generate(BUILD_VERSION='')['version'], 'dev')

    def test_docker_and_both_registries_share_metadata(self):
        docker = (ROOT / 'Dockerfile').read_text()
        self.assertIn('COPY scripts/write-version.py /app/scripts/write-version.py', docker)
        self.assertIn('ARG BUILD_VERSION=dev', docker)
        self.assertIn('ARG BUILD_REVISION=""', docker)
        self.assertIn('ARG BUILD_BUILT_AT=""', docker)
        self.assertIn('BUILD_VERSION="$BUILD_VERSION" BUILD_REVISION="$BUILD_REVISION" BUILD_BUILT_AT="$BUILD_BUILT_AT"', docker)
        self.assertIn('python3 /app/scripts/write-version.py', docker)
        workflow = (ROOT / '.github/workflows/docker.yml').read_text()
        blocks = re.findall(r'          build-args: \|\n((?:            .*\n)+)', workflow)
        self.assertEqual(len(blocks), 2)
        self.assertEqual(blocks[0], blocks[1])
        for line in ('BUILD_VERSION=${{ steps.build-version.outputs.version }}',
                     'BUILD_REVISION=${{ github.sha }}',
                     'BUILD_BUILT_AT=${{ steps.build-version.outputs.built_at }}'):
            self.assertIn(line, blocks[0])

    def test_workflow_version_step(self):
        workflow = (ROOT / '.github/workflows/docker.yml').read_text()
        body = workflow.split("          python3 - <<'PYTHON'\n", 1)[1].split('          PYTHON', 1)[0]
        source = '\n'.join(line[10:] for line in body.splitlines())
        for ref_type, ref_name, expected in [('tag', 'v1.2.3', 'v1.2.3'),
                                             ('branch', 'main', 'build.42.2'),
                                             ('tag', 'test', 'build.42.2')]:
            with self.subTest(ref_name=ref_name), tempfile.TemporaryDirectory() as directory:
                output = Path(directory) / 'output'
                env = dict(os.environ, GITHUB_REF_TYPE=ref_type, GITHUB_REF_NAME=ref_name,
                           GITHUB_RUN_NUMBER='42', GITHUB_RUN_ATTEMPT='2', GITHUB_OUTPUT=str(output))
                subprocess.run([sys.executable, '-c', source], env=env, check=True, capture_output=True)
                values = dict(line.split('=', 1) for line in output.read_text().splitlines())
                self.assertEqual(values['version'], expected)
                self.assertRegex(values['built_at'], r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$')

    def test_independent_footer_outside_root(self):
        html = (ROOT / 'public/index.html').read_text()
        self.assertIn('</div>\n  <footer id="build-version"', html)
        self.assertIn('<script src="/js/version.js" defer></script>', html)

    def test_frontend_rendering_and_failure_states(self):
        script = r"""
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('public/js/version.js', 'utf8');
async function render(metadata, options = {}) {
  const badge = {textContent: '', title: ''};
  Object.defineProperty(badge, 'innerHTML', {set() {throw new Error('HTML injection');}});
  const calls = [];
  let ready;
  const context = {
    document: {
      readyState: options.loading ? 'loading' : 'complete',
      getElementById: id => {assert.equal(id, 'build-version'); return badge;},
      addEventListener: (name, fn, config) => {
        assert.equal(name, 'DOMContentLoaded'); assert.equal(config.once, true); ready = fn;
      }
    },
    fetch: async (url, config) => {
      calls.push([url, config.cache]);
      if (options.reject) throw new Error('network');
      return {ok: !options.httpError, json: async () => {
        if (options.invalidJson) throw new Error('JSON');
        return metadata;
      }};
    }
  };
  vm.runInNewContext(source, context);
  if (options.loading) {assert.equal(calls.length, 0); await ready();}
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], ['/version.json', 'no-store']);
  return badge;
}
(async () => {
  const metadata = {version: 'build.42.2', revision: 'abcdef0123456789', built_at: '2026-01-01T00:00:00Z'};
  for (const loading of [true, false]) {
    const badge = await render(metadata, {loading});
    assert.equal(badge.textContent, '版本 build.42.2 · abcdef0');
    assert.ok(badge.title.includes(metadata.revision));
    assert.ok(badge.title.includes(metadata.built_at));
  }
  assert.equal((await render({version: 'dev', revision: '', built_at: ''})).textContent, '版本 dev');
  assert.equal((await render({...metadata, version: '<img src=x>'})).textContent, '版本 <img src=x> · abcdef0');
  for (const options of [{reject: true}, {httpError: true}, {invalidJson: true}]) {
    assert.equal((await render(metadata, options)).textContent, '版本信息暂不可用');
  }
  for (const invalid of [null, {}, {version: '', revision: '', built_at: ''}, {...metadata, revision: 42}]) {
    assert.equal((await render(invalid)).textContent, '版本信息暂不可用');
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
"""
        result = subprocess.run(['node', '-e', script], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)


if __name__ == '__main__':
    unittest.main()
