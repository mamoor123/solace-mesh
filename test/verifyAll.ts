import { execSync } from 'node:child_process';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

async function verifyAll() {
  console.log('====================================================');
  console.log('      SOLACE MESH SYSTEM VERIFICATION REPORT        ');
  console.log('====================================================\n');

  console.log(`OS Platform: ${os.platform()} (${os.arch()})`);
  console.log(`CPU Cores: ${os.cpus().length}`);
  console.log(`Total Memory: ${(os.totalmem() / (1024 ** 3)).toFixed(2)} GB`);
  console.log(`Node.js Version: ${process.version}\n`);

  // Start with Wallet Service tests
  console.log('----------------------------------------------------');
  console.log('1. RUNNING TETHER WDK WALLET SERVICE TESTS...');
  console.log('----------------------------------------------------');
  
  const walletStartTime = Date.now();
  let walletPassed = false;
  try {
    execSync('npx ts-node test/walletService.test.ts', { stdio: 'inherit' });
    walletPassed = true;
  } catch (err: any) {
    console.error('Wallet Service tests failed:', err.message);
  }
  const walletLatency = Date.now() - walletStartTime;
  console.log(`Wallet Verification Time: ${walletLatency}ms`);
  console.log(`Wallet Verification Status: ${walletPassed ? 'PASSED ✅' : 'FAILED ❌'}\n`);

  // Check RAG Model Status
  console.log('----------------------------------------------------');
  console.log('2. CHECKING LOCAL GGUF MODEL CACHE STATUS...');
  console.log('----------------------------------------------------');
  
  const embedPath = path.resolve('./models/embeddinggemma-300m-Q4_0.gguf');
  const llmPath = path.resolve('./models/Llama-3.2-1B-Instruct-Q4_0.gguf');

  const embedExists = fs.existsSync(embedPath);
  const llmExists = fs.existsSync(llmPath);

  const embedSize = embedExists ? fs.statSync(embedPath).size : 0;
  const llmSize = llmExists ? fs.statSync(llmPath).size : 0;

  console.log(`Embedding Model File: ${embedExists ? 'Present ✅' : 'Missing ❌'} (${(embedSize / (1024 * 1024)).toFixed(2)} MB)`);
  console.log(`LLM Completion Model File: ${llmExists ? 'Present ✅' : 'Missing ❌'} (${(llmSize / (1024 * 1024)).toFixed(2)} MB)\n`);

  // Memory Usage Diagnostics
  console.log('----------------------------------------------------');
  console.log('3. MEMORY USAGE DIAGNOSTICS...');
  console.log('----------------------------------------------------');
  const memory = process.memoryUsage();
  console.log(`RSS Memory: ${(memory.rss / (1024 * 1024)).toFixed(2)} MB`);
  console.log(`Heap Total: ${(memory.heapTotal / (1024 * 1024)).toFixed(2)} MB`);
  console.log(`Heap Used: ${(memory.heapUsed / (1024 * 1024)).toFixed(2)} MB`);
  console.log(`External: ${(memory.external / (1024 * 1024)).toFixed(2)} MB\n`);

  console.log('====================================================');
  console.log('      VERIFICATION DIAGNOSTICS COMPLETE             ');
  console.log('====================================================');
}

verifyAll();
