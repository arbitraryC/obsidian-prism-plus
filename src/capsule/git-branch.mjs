import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Only read Git's tiny control files (.git / HEAD / commondir) without spawning git.
function readControlFile(filePath) {
  const st = statSync(filePath);
  if (!st.isFile() || st.size > 8192) return '';
  return readFileSync(filePath, 'utf8').trimEnd();
}

export function readGitBranch(uriOrPath) {
  try {
    const raw = String(uriOrPath || '').trim();
    if (!raw) return { ok: true, found: false };
    let targetPath = '';
    if (/^file:/i.test(raw)) {
      const url = new URL(raw);
      if (url.protocol !== 'file:' || url.hostname) return { ok: true, found: false };
      targetPath = resolve(fileURLToPath(url));
    } else {
      targetPath = resolve(raw);
    }
    if (!targetPath || targetPath.startsWith('\\\\') || !statSync(targetPath).isDirectory()) {
      return { ok: true, found: false };
    }
    for (let dir = targetPath; ; dir = dirname(dir)) {
      let gitDir = join(dir, '.git');
      const marker = statSync(gitDir, { throwIfNoEntry: false });
      if (!marker) {
        if (dirname(dir) === dir) return { ok: true, found: false };
        continue;
      }
      if (marker.isFile()) {
        const pointer = /^gitdir: (.+)$/.exec(readControlFile(gitDir));
        if (!pointer) return { ok: true, found: false };
        gitDir = resolve(dir, pointer[1]);
        if (gitDir.startsWith('\\\\')) return { ok: true, found: false };
      }
      const head = readControlFile(join(gitDir, 'HEAD'));
      const branch = /^ref: refs\/heads\/([^\s]+)$/.exec(head)?.[1];
      if (!branch && !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(head)) {
        return { ok: true, found: false };
      }
      const worktree = Boolean(statSync(join(gitDir, 'commondir'), { throwIfNoEntry: false })?.isFile());
      return {
        ok: true,
        found: true,
        path: targetPath,
        ref: branch || head.slice(0, 8),
        fullRef: branch || head,
        detached: !branch,
        worktree,
      };
    }
  } catch {
    return { ok: true, found: false };
  }
}
