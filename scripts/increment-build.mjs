import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const packageJson = JSON.parse(await readFile(path.join(root, '..', 'package.json'), 'utf8'));
const localCounterPath = path.join(root, '..', '.local-build-number');
const githubRunNumber = Number.parseInt(process.env.GITHUB_RUN_NUMBER ?? '', 10);
let buildNumber;

if (Number.isSafeInteger(githubRunNumber) && githubRunNumber > 0) {
  buildNumber = githubRunNumber;
} else {
  let previousBuild = 0;
  try {
    previousBuild = Number.parseInt(await readFile(localCounterPath, 'utf8'), 10) || 0;
  } catch {
    // Start the local build counter when this is the first build on this checkout.
  }
  buildNumber = previousBuild + 1;
  await writeFile(localCounterPath, String(buildNumber));
}

const source = [
  `export const APP_VERSION = ${JSON.stringify(packageJson.version)};`,
  `export const BUILD_NUMBER = ${JSON.stringify(buildNumber)};`,
  '',
].join('\n');

await writeFile(path.join(root, '..', 'src', 'build-info.ts'), source);
console.log(`Building Nordic Split v${packageJson.version} (build ${buildNumber})`);
