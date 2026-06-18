import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { P2PManager } from '../src/p2pManager';

const WORKER_STARTUP_TIMEOUT_MS = 60_000;

function spawnWorkerProcess() {
  // Use npx ts-node to run the worker script
  const workerScript = join(process.cwd(), 'test', 'p2pWorker.ts');
  const child = spawn('npx', ['ts-node', workerScript], {
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: true // Required for executing npx on Windows powershell
  });

  child.stderr?.on('data', (chunk) => {
    process.stderr.write(`[Worker Error] ${chunk}`);
  });

  return child;
}

function waitForWorkerPublicKey(worker: any): Promise<string> {
  return new Promise((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(() => {
      reject(new Error('Worker did not emit its public key in time'));
    }, WORKER_STARTUP_TIMEOUT_MS);

    worker.stdout.on('data', (chunk: Buffer) => {
      const str = chunk.toString();
      output += str;
      process.stdout.write(`[Worker Output] ${str}`);
      
      const match = output.match(/Provider Public Key: ([a-f0-9]+)/i);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    });

    worker.on('error', (err: any) => {
      clearTimeout(timeout);
      reject(err);
    });

    worker.on('close', (code: number) => {
      clearTimeout(timeout);
      reject(new Error(`Worker exited unexpectedly (code ${code})`));
    });
  });
}

async function runP2PTest() {
  console.log('🔧 Starting Worker process in background...');
  const worker = spawnWorkerProcess();
  
  const manager = new P2PManager();

  try {
    const workerPubKey = await waitForWorkerPublicKey(worker);
    console.log(`\n📡 P2P Worker is ready. Key: ${workerPubKey}\n`);
    
    // 2. Connect Client to Worker
    await manager.connectToWorker(workerPubKey);
    
    // 3. Run delegated queries
    console.log('\n--- Running Delegated RAG Queries ---\n');
    
    const context = `
      Solace Mesh uses QVAC SDK for P2P connection and Tether WDK for micropayments.
      The worker node is executing this task remotely over the Hyperswarm DHT.
    `;
    
    const query = 'What SDK does Solace Mesh use for P2P connection?';
    console.log(`Client Query: "${query}"`);
    const answer = await manager.queryDelegated(query, context);
    console.log(`Answer from Worker:\n${answer}\n`);

    const queryNegative = 'What is the color of the sky?';
    console.log(`Client Query: "${queryNegative}"`);
    const answerNegative = await manager.queryDelegated(queryNegative, context);
    console.log(`Answer from Worker:\n${answerNegative}\n`);

  } catch (error) {
    console.error('P2P Test failed:', error);
  } finally {
    // 4. Clean up
    await manager.disconnect();
    console.log('Terminating Worker process...');
    if (!worker.killed) {
      worker.kill('SIGTERM');
    }
    console.log('P2P Test execution finished.');
  }
}

runP2PTest();
