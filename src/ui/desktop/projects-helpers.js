// PURE HELPERS for the Settings -> PROJECTS terminal tree. No DOM, no fetch:
// the browser module (projects.js) and the Node tests import the same code.

export const BRANCH = { tee: '\u251C\u2500\u2500 ', last: '\u2514\u2500\u2500 ', pipe: '\u2502   ', gap: '    ' };

// ancestors: one boolean per level above (true = that ancestor still has a
// sibling below it, so its line continues with |); isLast: this entry is the
// last sibling (the branch closes with └── instead of ├──).
export function branchPrefix(ancestors, isLast) {
  let out = '';
  for (const more of ancestors || []) out += more ? BRANCH.pipe : BRANCH.gap;
  return out + (isLast ? BRANCH.last : BRANCH.tee);
}

export function treeKey(project, rel) {
  return String(project) + '::' + String(rel || '');
}

export function shortSha(value) {
  const s = String(value || '').trim();
  return s ? s.slice(0, 7) : '\u2014';
}

export function topLanguage(project) {
  const by = project && project.languages && project.languages.by_language;
  if (!by || typeof by !== 'object') return null;
  const rows = Object.entries(by).filter(([, n]) => Number.isFinite(n)).sort((a, b) => b[1] - a[1]);
  return rows.length ? rows[0][0] : null;
}

export function day(value) {
  if (!value) return '\u2014';
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return '\u2014';
  return new Date(t).toISOString().slice(0, 10);
}

export function gitCell(project) {
  const g = project && project.git;
  if (!g || g.repo === false || g.availability === 'NOT_A_REPO') return { branch: '\u2014', dirty: false };
  const dirty = g.dirty === true;
  if (g.branch) return { branch: String(g.branch), dirty };
  if (g.head) return { branch: shortSha(g.head), dirty };
  return { branch: '\u2014', dirty };
}

export function projectCardRows(project) {
  const g = project && project.git ? project.git : {};
  const gitText = (g.repo === false || g.availability === 'NOT_A_REPO')
    ? 'not a repository'
    : [g.branch || null, g.head ? shortSha(g.head) : null, g.dirty === true ? 'DIRTY' : (g.dirty === false ? 'CLEAN' : null)].filter(Boolean).join(' \u00B7 ') || '\u2014';
  const langs = project && project.languages && project.languages.by_language
    ? Object.entries(project.languages.by_language).filter(([, n]) => Number.isFinite(n)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, n]) => name + ' ' + n).join(' \u00B7 ')
    : '\u2014';
  const files = [];
  if (project && project.readme) files.push('README');
  if (project && project.agents) files.push('AGENTS');
  if (Array.isArray(project && project.docs) && project.docs.length) files.push('docs ' + project.docs.length);
  if (Array.isArray(project && project.tests) && project.tests.length) files.push('tests ' + project.tests.length);
  if (Array.isArray(project && project.ci) && project.ci.length) files.push('ci ' + project.ci.length);
  return [
    ['PATH', String(project && project.path ? project.path : '\u2014')],
    ['STATUS', String(project && project.status ? project.status : '\u2014')],
    ['TYPE', String(project && project.type ? project.type : '\u2014')],
    ['TECHS', Array.isArray(project && project.techs) && project.techs.length ? project.techs.join(', ') : '\u2014'],
    ['BUILD', Array.isArray(project && project.build_systems) && project.build_systems.length ? project.build_systems.join(', ') : '\u2014'],
    ['GIT', gitText],
    ['LAST COMMIT', project && project.last_commit_at ? day(project.last_commit_at) + (project.last_commit_subject ? ' \u00B7 ' + String(project.last_commit_subject) : '') : '\u2014'],
    ['MODIFIED', day(project && (project.last_modified || project.last_commit_at))],
    ['LANGUAGES', langs],
    ['FILES', files.length ? files.join(' \u00B7 ') : '\u2014'],
  ];
}
