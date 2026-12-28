import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setup } from './setup.js';
import { doctor } from './doctor.js';
import { serve } from '../server/serve.js';
import { probeLoopbackOllama, startOllamaBridge } from '../server/ollama-bridge.js';
import { ollamaEmbedder } from '../adapters/embedders/ollama.js';
import { gitleaksScanner } from '../adapters/scanners/gitleaks.js';
import { collect } from '../collector/collect.js';
import { loadConfig } from '../collector/02-load-config.js';
import { request } from '../collector/12-send.js';
import { validateQuery } from '../search/search.js';
import { socketUrl } from '../lib/connection.js';

export function mcpSnippets() {
  return {
    'claude-code': 'claude mcp add shared-agent-memory -e SAM_READ_KEY="$SAM_READ_KEY" -- shared-agent-memory mcp --ai claude-code',
    'codex-cli': 'codex mcp add shared-agent-memory --env SAM_READ_KEY="$SAM_READ_KEY" -- shared-agent-memory mcp --ai codex-cli',
    cursor: 'Add stdio MCP server: command="shared-agent-memory", args=["mcp","--ai","cursor"], env={"SAM_READ_KEY":"..."}',
    'gemini-cli': 'Add stdio MCP server: command="shared-agent-memory", args=["mcp","--ai","gemini-cli"], env={"SAM_READ_KEY":"..."}',
    opencode: 'Add stdio MCP server: command=["shared-agent-memory","mcp","--ai","opencode"], env={"SAM_READ_KEY":"..."}',
  };
}

/**
 * Single-terminal guided onboarding: initializes sources (if missing), starts
 * a local server (bridging loopback Ollama automatically without socat when
 * available), collects detected memories, verifies with doctor, and runs a
 * sample cross-agent search. Ephemeral keys are kept strictly in memory.
 */
export async function quickstart(config, {
  yes = true,
  noActivate = true,
  embedder: requestedEmbedder = '',
  scanner: requestedScanner = '',
  query = 'project',
  env = process.env,
  output = () => {},
} = {}) {
  const ephemeralKeys = !(config.writeKey && config.readKey);
  const writeKey = config.writeKey || crypto.randomBytes(32).toString('hex');
  const readKey = config.readKey || crypto.randomBytes(32).toString('hex');

  const gitleaksReady = gitleaksScanner(config.stateDir).available();
  const scannerName = requestedScanner || (gitleaksReady ? 'gitleaks' : 'builtin');

  let embedderName = requestedEmbedder || 'ollama';
  let bridge = null;
  let ollamaAddress = config.ollamaAddress;
  if (embedderName === 'ollama') {
    if (ollamaAddress) {
      if (!await ollamaEmbedder(ollamaAddress).available()) {
        if (!requestedEmbedder) embedderName = 'hash';
      }
    } else if (await probeLoopbackOllama()) {
      bridge = await startOllamaBridge(config.stateDir);
      if (await ollamaEmbedder(bridge.url).available()) {
        ollamaAddress = bridge.url;
      } else {
        await bridge.close();
        bridge = null;
        if (!requestedEmbedder) embedderName = 'hash';
      }
    } else if (!requestedEmbedder) {
      embedderName = 'hash';
    }
  }

  let tempSockDir = null;
  let localSocket = config.localSocket;
  let serverUrl = config.server;
  if (Buffer.byteLength(localSocket) > 103) {
    tempSockDir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'sam-qs-'));
    fs.chmodSync(tempSockDir, 0o700);
    localSocket = path.join(tempSockDir, 's.sock');
    serverUrl = socketUrl(localSocket);
  }

  const baseEnv = {
    ...env,
    SAM_WRITE_KEY: writeKey,
    SAM_READ_KEY: readKey,
    ...(ollamaAddress ? { SAM_OLLAMA_URL: ollamaAddress } : {}),
    ...(tempSockDir ? { SAM_SOCKET_PATH: localSocket } : {}),
  };

  const sourcesFile = path.join(config.configDir, 'sources.yaml');
  let setupRan = false;
  if (!fs.existsSync(sourcesFile)) {
    const setupConfig = loadConfig(baseEnv, config.home);
    await setup(setupConfig, {
      yes,
      noActivate,
      env: baseEnv,
      output,
      embedder: embedderName,
      scanner: scannerName,
    });
    setupRan = true;
  }

  const runConfig = {
    ...loadConfig(baseEnv, config.home),
    writeKey,
    readKey,
    ollamaAddress,
    localSocket,
    server: serverUrl,
  };

  let server = null;
  try {
    server = await serve(runConfig, { embedder: embedderName, scanner: scannerName });
    let collected = { sent: 0, batches: 0, skipped: true };
    const enabledCount = (runConfig.sources?.sources || []).filter((s) => s.enabled).length;
    if (enabledCount > 0) {
      collected = JSON.parse(await collect(runConfig));
    }
    const doctorResult = await doctor(runConfig, { embedder: embedderName, scanner: scannerName });
    let sampleHits = [];
    if (enabledCount > 0) {
      const q = validateQuery({ query, ai: 'codex-cli', scope: 'all', k: 5 });
      const res = await request(runConfig.server, '/search', runConfig.readKey, q);
      sampleHits = res.hits || [];
    }

    const nextSteps = [];
    if (scannerName === 'builtin') {
      nextSteps.push('Install gitleaks for full secret scanning: brew install gitleaks (https://github.com/gitleaks/gitleaks)');
    }
    if (embedderName === 'hash') {
      nextSteps.push('Install Ollama and pull nomic-embed-text for semantic search, then start with: shared-agent-memory serve --bridge-ollama');
    } else if (bridge) {
      nextSteps.push('Run the persistent local server without socat: shared-agent-memory serve --bridge-ollama');
    }
    if (ephemeralKeys) {
      nextSteps.push('Export distinct SAM_WRITE_KEY and SAM_READ_KEY in your shell or secret manager for persistent runs.');
    }

    return {
      ok: Boolean(enabledCount === 0 || doctorResult.summary.ok),
      setupRan,
      enabledSources: enabledCount,
      scanner: scannerName,
      embedder: embedderName,
      bridgedOllama: Boolean(bridge),
      ephemeralKeys,
      collected,
      doctor: doctorResult.summary,
      sampleHitCount: sampleHits.length,
      mcpSnippets: mcpSnippets(),
      nextSteps,
    };
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (bridge) await bridge.close();
    if (tempSockDir) { try { fs.rmSync(tempSockDir, { recursive: true, force: true }); } catch {} }
  }
}
