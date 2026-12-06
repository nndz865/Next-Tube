import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

register(
  'data:text/javascript,' +
    encodeURIComponent(`
      import path from 'node:path';
      import fs from 'node:fs';
      import { pathToFileURL, fileURLToPath } from 'node:url';

      const root = process.cwd();

      function resolveCandidate(absBase) {
        const candidates = [
          absBase,
          absBase + '.ts',
          absBase + '.tsx',
          path.join(absBase, 'index.ts'),
          path.join(absBase, 'index.tsx'),
        ];
        for (const c of candidates) {
          if (fs.existsSync(c) && fs.statSync(c).isFile()) {
            return pathToFileURL(c).href;
          }
        }
        return null;
      }

      export async function resolve(specifier, context, nextResolve) {
        if (specifier.startsWith('@/')) {
          const resolved = resolveCandidate(path.join(root, specifier.slice(2)));
          if (resolved) return { url: resolved, shortCircuit: true };
        }
        if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
          const parentDir = path.dirname(fileURLToPath(context.parentURL));
          const resolved = resolveCandidate(path.resolve(parentDir, specifier));
          if (resolved) return { url: resolved, shortCircuit: true };
        }
        return nextResolve(specifier, context);
      }
    `),
  pathToFileURL(process.cwd() + '/').href
);
