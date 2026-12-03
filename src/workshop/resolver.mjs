import fs from 'node:fs';
import path from 'node:path';
import { buildRegistry, registrySummary, TIERS } from './registry.mjs';

// Tool resolver.
//
// Given a task and (optionally) a repository, decide which tools are worth
// reaching for. The law this encodes:
//
//   "Would an experienced developer calculate this mentally, or would they
//    use a tool?"
//
// If the answer is "use a tool", the tool belongs in the plan. The resolver
// does not execute anything; it selects, and it says WHY.
//
// It is driven by the live registry, so a tool that is MISSING is never
// recommended as if it were available.

const TASK_SIGNALS = [
  { id: 'version_control', re: /\b(git|branch|commit|merge|rebase|diff|pull request|checkpoint|rollback|history|blame|worktree)\b/i, tools: ['git'], why: 'Source-control operations must go through git, not through text edits.' },
  { id: 'code_edit', re: /\b(edit|change|modify|refactor|rename|fix|implement|write code|patch)\b/i, tools: ['git', 'node', 'py'], why: 'Code changes are project mutations and need a checkpoint plus the project\'s own toolchain.' },
  { id: 'build', re: /\b(build|compile|link|package|bundle|make)\b/i, tools: ['msbuild', 'cmake', 'ninja', 'cargo', 'npm', 'javac', 'dotnet'], why: 'A build claim needs a real build, not a guess.' },
  { id: 'test', re: /\b(test|tests|spec|coverage|regression|assert|verify that)\b/i, tools: ['ctest', 'pytest', 'npm', 'node', 'cargo'], why: 'Pass/fail must come from the test runner, never from the model.' },
  { id: 'debug', re: /\b(debug|crash|exception|stack trace|hang|segfault|breakpoint|why does .* fail)\b/i, tools: ['gdb', 'lldb', 'process_inspect'], why: 'Runtime-state questions need a debugger or real process evidence.' },
  { id: 'browser', re: /\b(browser|render|rendering|page|screenshot|layout|css|responsive|a11y|accessibility|dom|console error)\b/i, tools: ['playwright'], why: 'A visual claim needs a real browser rendering it.' },
  { id: 'web_request', re: /\b(http|url|api|endpoint|download|fetch|curl|status code|response header)\b/i, tools: ['curl', 'powershell'], why: 'HTTP truth comes from making the request.' },
  { id: 'android', re: /\b(android|apk|adb|logcat|emulator|gradle|dex)\b/i, tools: ['adb', 'sdkmanager', 'javac', 'java'], why: 'Android acceptance needs a real device bridge and logcat.' },
  { id: 'media', re: /\b(video|audio|image|transcode|ffmpeg|thumbnail|render a clip|record)\b/i, tools: ['ffmpeg', 'ffprobe'], why: 'Media operations belong to a media tool, not to hand-rolled byte juggling.' },
  { id: 'data', re: /\b(database|sqlite|query|sql|schema|csv|jsonl|table)\b/i, tools: ['sqlite3', 'powershell'], why: 'Query results are measured, never estimated.' },
  { id: 'telemetry', re: /\b(cpu|gpu|ram|memory|disk|temperature|fan|power|battery|thermal|load)\b/i, tools: ['typeperf', 'nvidia-smi', 'powershell'], why: 'Hardware state is read from counters, not inferred.' },
  { id: 'system', re: /\b(service|registry|event log|process|kill|windows service|crash)\b/i, tools: ['powershell', 'wevtutil', 'taskkill'], why: 'System state and incident evidence come from the OS tools.' },
  { id: 'packaging', re: /\b(release|publish|package|archive|manifest|sbom|sign)\b/i, tools: ['npm', 'cargo', 'dotnet', 'git'], why: 'Release artifacts must be reproducible and attributable.' },
  { id: 'research', re: /\b(research|documentation|docs|manual|how does .* work|reference)\b/i, tools: ['curl', 'powershell'], why: 'Exact modern APIs are retrieved, not remembered.' },
];

// Repository markers -> the toolchain that repository actually uses.
// "Repository truth decides." These are checked against the filesystem, not
// guessed from the task text.
const REPO_SIGNALS = [
  { file: 'package.json', tools: ['npm', 'node'], lang: 'javascript' },
  { file: 'tsconfig.json', tools: ['typescript', 'node'], lang: 'typescript' },
  { file: 'Cargo.toml', tools: ['cargo', 'rustc'], lang: 'rust' },
  { file: 'pyproject.toml', tools: ['pytest', 'uv', 'py'], lang: 'python' },
  { file: 'requirements.txt', tools: ['pip', 'py'], lang: 'python' },
  { file: 'CMakeLists.txt', tools: ['cmake', 'ninja', 'ctest'], lang: 'cpp' },
  { file: 'build.gradle', tools: ['javac', 'java', 'gradle'], lang: 'java' },
  { file: 'build.gradle.kts', tools: ['javac', 'java', 'gradle'], lang: 'java' },
  { file: 'pom.xml', tools: ['java', 'javac', 'mvn'], lang: 'java' },
  { file: '*.sln', tools: ['msbuild', 'dotnet'], lang: 'csharp' },
  { file: '*.csproj', tools: ['dotnet', 'msbuild'], lang: 'csharp' },
  { file: 'go.mod', tools: ['go'], lang: 'go' },
  { file: 'Makefile', tools: ['make', 'ninja'], lang: 'c' },
];

function globMatch(name, pattern) {
  if (!pattern.includes('*')) return name.toLowerCase() === pattern.toLowerCase();
  const re = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i');
  return re.test(name);
}

export function detectRepo(root) {
  if (!root) return null;
  let entries = [];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return null;
  }
  const names = entries.map((e) => e.name);
  const found = REPO_SIGNALS.filter((s) => names.some((n) => globMatch(n, s.file)));
  if (!found.length) return null;
  const langs = [...new Set(found.map((f) => f.lang))];
  const tools = [...new Set(found.flatMap((f) => f.tools))];
  return { root, markers: found.map((f) => f.file), languages: langs, tools };
}

/**
 * Resolve the tools a task should reach for.
 * Returns a ranked, explained plan. Nothing is executed.
 */
export function resolveTools(task, { registry, repo = null } = {}) {
  const text = String(task || '');
  const repoInfo = repo ? detectRepo(repo) : null;

  const wanted = new Map(); // tool id -> { reasons:Set, priority }
  const bump = (id, reason, priority) => {
    if (!wanted.has(id)) wanted.set(id, { reasons: new Set(), priority: 0 });
    const e = wanted.get(id);
    e.reasons.add(reason);
    e.priority = Math.max(e.priority, priority);
  };

  for (const sig of TASK_SIGNALS) {
    if (sig.re.test(text)) {
      for (const t of sig.tools) bump(t, sig.why, 2);
    }
  }
  if (repoInfo) {
    for (const t of repoInfo.tools) bump(t, `Repository uses ${repoInfo.markers.join(', ')}.`, 3);
  }

  const statusOf = (id) => registry?.entries?.find((e) => e.id === id)?.status || 'UNKNOWN';

  const plan = [...wanted.entries()].map(([id, info]) => ({
    id,
    status: statusOf(id),
    priority: info.priority,
    why: [...info.reasons],
  }));

  // Sort: available first (by priority), then unavailable — never hide a gap.
  plan.sort((a, b) => {
    const aOk = a.status === 'READY' ? 0 : 1;
    const bOk = b.status === 'READY' ? 0 : 1;
    if (aOk !== bOk) return aOk - bOk;
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.id.localeCompare(b.id);
  });

  return {
    schema: 'cipher-workshop-tool-plan/1',
    task: text.slice(0, 400),
    repo: repoInfo,
    plan,
    available: plan.filter((p) => p.status === 'READY').map((p) => p.id),
    unavailable: plan.filter((p) => p.status !== 'READY').map((p) => ({ id: p.id, status: p.status })),
    note:
      plan.length === 0
        ? 'No specific tool signal detected. Start from the repository\'s own toolchain, not from a guess.'
        : 'Selection only. A tool is never run without the task authorising it.',
  };
}

// ---------------------------------------------------------------------------
// Skill / manual resolver: which operating knowledge applies right now.
const MANUAL_DIR = path.resolve(process.cwd(), 'skills', 'cipher-workshop');

export function listManuals(root = MANUAL_DIR) {
  try {
    // The existence check has to run on the DIRENT, before the map. After the
    // map there is no `d` in scope, and referencing it threw a ReferenceError
    // that the catch below turned into "no manuals" for every caller.
    return fs
      .readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(root, d.name, 'SKILL.md')))
      .map((d) => `skills/cipher-workshop/${d.name}/SKILL.md`);
  } catch {
    return [];
  }
}

export function resolveManuals(task, { registry, repo = null } = {}) {
  const plan = resolveTools(task, { registry, repo });
  const manuals = [];
  for (const p of plan.plan) {
    const entry = registry?.entries?.find((e) => e.id === p.id);
    if (entry?.manual) manuals.push({ tool: p.id, manual: entry.manual, status: p.status, why: p.why });
  }
  return { schema: 'cipher-workshop-manual-plan/1', manuals, available_manuals: listManuals() };
}

export { buildRegistry, registrySummary, TIERS };
