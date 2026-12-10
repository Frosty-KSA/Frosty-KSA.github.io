// Start the mock GitHub API on its own (for clicking through /admin in a browser without touching real GitHub).
// Usage: node tests/mock-github/run.mjs [port]   → token "good-token", owner "test-owner", repo "test-repo".
import { readFileSync } from 'node:fs';
import { createMockGitHub } from './server.mjs';

const port = Number(process.argv[2] || 8787);
const seed = readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8');
const gh = await createMockGitHub({ port, files: { CNAME: 'example.com\n', 'index.html': '<!doctype html>', 'data/content.json': seed, 'data/version.json': '{}' } });
console.log(`Mock GitHub API on ${gh.url}  (owner ${gh.owner}, repo ${gh.repo}, token ${gh.token})`);
process.on('SIGINT', () => gh.close().then(() => process.exit(0)));
