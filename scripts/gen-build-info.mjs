#!/usr/bin/env node

/**
 * Primo IT Tech LLC — Universal Build & Version Stamp (Schema v1.1.0)
 *
 * Enforces 4-axis separation and strict unknown-version preservation:
 *   1. schemaVersion:      Manifest contract SemVer ("1.1.0")
 *   2. productVersion:     Declared SemVer in package.json, or `null` ("unknown") — never invented
 *   3. sourceBuild:        CI/git build counter, git SHA, entrypoint SHA-256 digest, dirty-tree state
 *   4. providerDeployment: Verified provider deployment metadata when present in env, or `null` locally
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const args = process.argv.slice(2);
const cwdIndex = args.indexOf('--cwd');
const repoRoot = cwdIndex !== -1 && args[cwdIndex + 1] ? path.resolve(args[cwdIndex + 1]) : process.cwd();
const printOnly = args.includes('--print');
const emitTeamCityMessage = args.includes('--teamcity') || Boolean(process.env.TEAMCITY_VERSION);
const outIndex = args.indexOf('--out');
const customOutPath = outIndex !== -1 && args[outIndex + 1] ? args[outIndex + 1] : null;

function git(gitArgs) {
  const result = spawnSync('git', gitArgs, {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 10_000,
    windowsHide: true,
  });
  if (result.status !== 0) return '';
  return String(result.stdout || '').trim();
}

function readPackageMetadata(rootDir) {
  const pkgPath = path.join(rootDir, 'package.json');
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const name = typeof pkg.name === 'string' && pkg.name.trim() ? pkg.name.trim() : path.basename(rootDir);
    const productVersion = typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : null;
    return {
      name,
      productVersion,
      versionStatus: productVersion ? 'declared' : 'unknown',
    };
  } catch {
    return {
      name: path.basename(rootDir),
      productVersion: null,
      versionStatus: 'unknown',
    };
  }
}

function resolveBuildNumber(commitCount) {
  const ciEnvKeys = ['TEAMCITY_BUILD_NUMBER', 'BUILD_NUMBER', 'GITHUB_RUN_NUMBER', 'CI_PIPELINE_IID'];
  for (const key of ciEnvKeys) {
    const raw = process.env[key];
    if (raw && /^\d+$/.test(String(raw).trim())) {
      return {
        buildNumber: Number.parseInt(String(raw).trim(), 10),
        source: key.toLowerCase(),
      };
    }
  }
  if (commitCount > 0) {
    return {
      buildNumber: commitCount,
      source: 'git-rev-list-count',
    };
  }
  return {
    buildNumber: null,
    source: 'unknown',
  };
}

function computeEntrypointDigest(rootDir) {
  const candidates = ['package.json', 'server.mjs', 'public/index.html', 'public/app.js', 'src/engine/raw-link-parser.mjs'];
  const hash = crypto.createHash('sha256');
  let matched = 0;
  for (const rel of candidates) {
    const full = path.join(rootDir, rel);
    try {
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        hash.update(`${rel}\0`);
        hash.update(fs.readFileSync(full));
        hash.update('\0');
        matched += 1;
      }
    } catch {}
  }
  if (matched === 0) return { digest: null, shortDigest: null };
  const hex = hash.digest('hex');
  return { digest: `sha256:${hex}`, shortDigest: hex.slice(0, 7) };
}

function resolveProviderDeployment() {
  const candidates = [
    { provider: 'cloudflare-pages', key: 'CF_PAGES_URL', idKey: 'CF_PAGES_COMMIT_SHA' },
    { provider: 'cloudflare', key: 'CLOUDFLARE_DEPLOYMENT_ID', idKey: 'CLOUDFLARE_DEPLOYMENT_ID' },
    { provider: 'netlify', key: 'NETLIFY_DEPLOY_ID', idKey: 'NETLIFY_DEPLOY_ID' },
    { provider: 'vercel', key: 'VERCEL_DEPLOYMENT_ID', idKey: 'VERCEL_DEPLOYMENT_ID' },
    { provider: 'azure-container-apps', key: 'CONTAINER_APP_REVISION', idKey: 'CONTAINER_APP_REVISION' },
  ];
  for (const c of candidates) {
    const val = process.env[c.idKey] || process.env[c.key];
    if (val && String(val).trim()) {
      return {
        provider: c.provider,
        deploymentVersionId: String(val).trim(),
      };
    }
  }
  return null;
}

const pkg = readPackageMetadata(repoRoot);
const isGitRepo = git(['rev-parse', '--is-inside-work-tree']) === 'true';
const rawCount = isGitRepo ? Number.parseInt(git(['rev-list', '--count', 'HEAD']), 10) : NaN;
const commitCount = Number.isFinite(rawCount) && rawCount > 0 ? rawCount : 0;
const { buildNumber, source: buildNumberSource } = resolveBuildNumber(commitCount);

const gitSha = isGitRepo ? git(['rev-parse', '--short=7', 'HEAD']) || null : null;
const gitCommit = isGitRepo ? git(['rev-parse', 'HEAD']) || null : null;
const branch = isGitRepo
  ? process.env.GITHUB_REF_NAME || git(['branch', '--show-current']) || (gitCommit ? 'detached' : null)
  : null;
const dirtyOutput = isGitRepo ? git(['status', '--porcelain']) : '';
const dirtyCount = isGitRepo ? (dirtyOutput ? dirtyOutput.split(/\r?\n/).filter(Boolean).length : 0) : null;
const dirty = isGitRepo ? dirtyCount > 0 : null;
const { digest, shortDigest } = computeEntrypointDigest(repoRoot);
const providerDeployment = resolveProviderDeployment();
const verificationState = providerDeployment ? 'deployed' : 'local';
const builtAt = new Date().toISOString();

const dirtySuffix = dirty === true ? '.dirty' : '';
const refToken = gitSha || (shortDigest ? `sha256.${shortDigest}` : null);
const teamCityVersion = pkg.productVersion && buildNumber !== null ? `${pkg.productVersion}.${buildNumber}` : null;
const semverFull = pkg.productVersion
  ? buildNumber !== null
    ? `${pkg.productVersion}+${buildNumber}${refToken ? `.${refToken}` : ''}${dirtySuffix}`
    : `${pkg.productVersion}${refToken ? `+${refToken}` : ''}${dirtySuffix}`
  : null;
const headerStamp = semverFull || `unknown${refToken ? `+${refToken}` : ''}${dirtySuffix}`;
const displayStamp = teamCityVersion
  ? `v${teamCityVersion} (#${buildNumber}${gitSha ? ` • ${gitSha}` : ''})${dirty === true ? ' [dirty]' : ''}`
  : pkg.productVersion
    ? `v${pkg.productVersion}${refToken ? ` (${refToken})` : ''}${dirty === true ? ' [dirty]' : ''}`
    : `version:unknown${refToken ? ` (${refToken}${dirtySuffix})` : ''}`;

const buildInfo = {
  schemaVersion: '1.1.0',
  org: 'Primo IT Tech LLC',
  app: pkg.name,
  productVersion: pkg.productVersion,
  versionStatus: pkg.versionStatus,
  version: pkg.productVersion,
  buildNumber,
  buildNumberSource,
  teamCityVersion,
  semverFull,
  headerStamp,
  displayStamp,
  sourceBuild: {
    buildNumber,
    buildNumberSource,
    commit: gitCommit,
    shortSha: gitSha,
    digest,
    shortDigest,
    branch,
    commitCount,
    dirty,
    dirtyCount,
  },
  providerDeployment,
  verificationState,
  git: {
    sha: gitSha,
    commit: gitCommit,
    branch,
    commitCount,
    dirty,
    dirtyCount,
  },
  builtAt,
};

if (!printOnly) {
  const opsDir = path.join(repoRoot, 'artifacts', 'ops');
  fs.mkdirSync(opsDir, { recursive: true });

  const defaultOut = path.join(opsDir, 'build-info.json');
  fs.writeFileSync(defaultOut, `${JSON.stringify(buildInfo, null, 2)}\n`, 'utf8');

  const ledgerPath = path.join(opsDir, 'build-ledger.jsonl');
  fs.appendFileSync(ledgerPath, `${JSON.stringify(buildInfo)}\n`, 'utf8');

  if (customOutPath) {
    const resolvedOut = path.resolve(repoRoot, customOutPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, `${JSON.stringify(buildInfo, null, 2)}\n`, 'utf8');
  }
}

if (emitTeamCityMessage && teamCityVersion) {
  process.stdout.write(`##teamcity[buildNumber '${teamCityVersion}']\n`);
}
process.stdout.write(`${JSON.stringify(buildInfo, null, 2)}\n`);
