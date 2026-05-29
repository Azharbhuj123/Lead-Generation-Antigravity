import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { PYTHON_BIN } from '../config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE_SCRIPT = path.resolve(__dirname, '../../../backend/src/cli/node_bridge.py');
const BACKEND_CWD = path.resolve(__dirname, '../../../backend');

export function callPythonBridge(payload, { timeoutMs = 600000 } = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(PYTHON_BIN, ['-m', 'src.cli.node_bridge'], {
      cwd: BACKEND_CWD,
      env: { ...process.env, PYTHONPATH: BACKEND_CWD },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      reject(new Error('Python bridge timed out'));
    }, timeoutMs);

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to start Python (${PYTHON_BIN}): ${err.message}`));
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (!stdout.trim()) {
        reject(
          new Error(
            stderr.trim() ||
              `Python bridge exited with code ${code}. Ensure backend venv exists and dependencies are installed.`
          )
        );
        return;
      }
      try {
        const data = JSON.parse(stdout);
        if (!data.ok) {
          reject(new Error(data.error || 'Python bridge failed'));
          return;
        }
        resolve(data);
      } catch {
        reject(new Error(`Invalid JSON from Python bridge: ${stdout.slice(0, 200)}`));
      }
    });

    proc.stdin.write(JSON.stringify(payload));
    proc.stdin.end();
  });
}
