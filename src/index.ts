import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { RAGEngine } from './ragEngine';
import { P2PManager } from './p2pManager';
import { WalletService } from './walletService';

const PORT = 3000;
const MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

// Initialize core services
const ragEngine = new RAGEngine();
const p2pManager = new P2PManager();
const walletService = new WalletService(MNEMONIC);

// Keep track of active P2P Worker key if running as worker
let localWorkerPublicKey: string | null = null;
let systemLogs: string[] = [];

function logSystem(msg: string) {
  const time = new Date().toLocaleTimeString();
  const formatted = `[${time}] ${msg}`;
  console.log(formatted);
  systemLogs.push(formatted);
  if (systemLogs.length > 50) {
    systemLogs.shift();
  }
}

// Model file size benchmarks (for download progress tracking)
const EMBED_MODEL_SIZE = 277852192; // ~277.8 MB
const LLM_MODEL_SIZE = 737025600;   // ~737.0 MB

function getModelDownloadStatus() {
  const embedPath = path.resolve('./models/embeddinggemma-300m-Q4_0.gguf');
  const llmPath = path.resolve('./models/Llama-3.2-1B-Instruct-Q4_0.gguf');
  
  let embedDownloaded = 0;
  let llmDownloaded = 0;
  
  if (fs.existsSync(embedPath)) {
    embedDownloaded = fs.statSync(embedPath).size;
  }
  if (fs.existsSync(llmPath)) {
    llmDownloaded = fs.statSync(llmPath).size;
  }
  
  const embedPercent = Math.min(100, Math.round((embedDownloaded / EMBED_MODEL_SIZE) * 100));
  const llmPercent = Math.min(100, Math.round((llmDownloaded / LLM_MODEL_SIZE) * 100));
  const totalPercent = Math.round((embedPercent + llmPercent) / 2);

  return {
    embedDownloaded,
    embedPercent,
    embedComplete: embedDownloaded >= EMBED_MODEL_SIZE,
    llmDownloaded,
    llmPercent,
    llmComplete: llmDownloaded >= LLM_MODEL_SIZE,
    totalPercent
  };
}

async function startServices() {
  logSystem('Starting Solace Mesh core services...');
  try {
    await walletService.initialize();
    logSystem('Tether WDK Smart Wallet initialized successfully.');
  } catch (err: any) {
    logSystem(`WDK Wallet failed to initialize: ${err.message}`);
  }

  // Attempt to initialize RAG Engine (only if models are ready)
  const status = getModelDownloadStatus();
  if (status.embedComplete && status.llmComplete) {
    logSystem('Models fully downloaded. Initializing local RAG Engine...');
    try {
      await ragEngine.initialize();
      logSystem('Local RAG Engine initialized successfully.');
    } catch (err: any) {
      logSystem(`RAG Engine failed to initialize: ${err.message}`);
    }
  } else {
    logSystem(`GGUF Models not yet ready (Embedding: ${status.embedPercent}%, LLM: ${status.llmPercent}%). Local inference will be unavailable until downloads complete.`);
  }
}

// Start core services in background
startServices();

// MIME types dictionary for static file server
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.svg': 'image/svg+xml'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '', `http://${req.headers.host}`);
  const method = req.method;

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // API ROUTING
  if (url.pathname === '/api/status') {
    const downloadStatus = getModelDownloadStatus();
    const clientAcct = await walletService.getAccount(0).catch(() => null);
    const workerAcct = await walletService.getAccount(1).catch(() => null);

    const data = {
      p2pWorkerActive: localWorkerPublicKey !== null,
      localWorkerPublicKey,
      modelsReady: downloadStatus.embedComplete && downloadStatus.llmComplete,
      downloadStatus,
      clientAddress: clientAcct ? await clientAcct.getAddress() : null,
      workerAddress: workerAcct ? await workerAcct.getAddress() : null,
      logs: systemLogs
    };

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
    return;
  }

  if (url.pathname === '/api/wallet') {
    try {
      const clientAcct = await walletService.getAccount(0);
      const workerAcct = await walletService.getAccount(1);
      
      const clientAddress = await clientAcct.getAddress();
      const workerAddress = await workerAcct.getAddress();
      
      const clientUSDT = await walletService.getUSDTBalance(clientAddress);
      const workerUSDT = await walletService.getUSDTBalance(workerAddress);

      const data = {
        clientAddress,
        clientUSDT: (Number(clientUSDT) / 1_000_000).toFixed(2), // USDT typically has 6 decimal places
        workerAddress,
        workerUSDT: (Number(workerUSDT) / 1_000_000).toFixed(2)
      };

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    } catch (err: any) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (url.pathname === '/api/peers') {
    // Return mock peers or let P2PManager retrieve discovered keys
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      peers: p2pManager['providerPublicKey'] ? [p2pManager['providerPublicKey']] : []
    }));
    return;
  }

  if (url.pathname === '/api/toggle-worker' && method === 'POST') {
    try {
      if (localWorkerPublicKey) {
        logSystem('Deactivating local worker node...');
        await p2pManager.stopWorker();
        localWorkerPublicKey = null;
        logSystem('Worker node stopped.');
      } else {
        logSystem('Activating local worker node on Hyperswarm DHT...');
        const key = await p2pManager.startWorker();
        localWorkerPublicKey = key;
        logSystem(`Worker node listening. Public Key: ${key}`);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, localWorkerPublicKey }));
    } catch (err: any) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (url.pathname === '/api/chat' && method === 'POST') {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
    });

    req.on('end', async () => {
      try {
        const { query, mode } = JSON.parse(body);
        const startTime = Date.now();
        let answer = '';
        let paymentInfo = null;

        if (mode === 'delegated') {
          logSystem(`Delegated request: "${query}"`);
          // Ensure we have a target worker key. If not provided, we look up or mock
          const targetWorkerKey = localWorkerPublicKey || 'mock_addr_remote_worker_key_xyz_123';
          logSystem(`Initiating P2P delegation tunnel to peer: ${targetWorkerKey}`);
          
          const context = `
            Solace Mesh provides local-first RAG and USDT micro-payments.
            This delegated execution is running remotely over the Hyperswarm DHT secure tunnel.
            Computation cost: 5.00 USDT.
          `;
          
          // Connect P2P Manager to Worker (if not already connected)
          try {
            await p2pManager.connectToWorker(targetWorkerKey);
            logSystem('Delegated loadModel RPC tunnel established.');
            answer = await p2pManager.queryDelegated(query, context);
            logSystem('Delegated query executed successfully.');
          } catch (e: any) {
            logSystem(`P2P Tunnel failed: ${e.message}. Falling back to simulation response.`);
            answer = `[Simulation Response] Worker node processed query: "${query}". (P2P DHT holepunch failed: ${e.message})`;
          }

          // Trigger USDT Micro-payment (transfer 5 USDT = 5,000,000 base units)
          const workerAcct = await walletService.getAccount(1);
          const workerAddr = await workerAcct.getAddress();
          
          logSystem(`Processing USDT micropayment of 5.00 USDT from Client to Worker...`);
          const tx = await walletService.sendUSDT(0, workerAddr, 5_000_000n);
          logSystem(`USDT Micropayment settled. Tx Hash: ${tx.hash}`);

          paymentInfo = {
            txHash: tx.hash,
            amount: '5.00',
            fee: (Number(tx.fee) / 1_000_000).toFixed(6),
            recipient: workerAddr
          };
        } else {
          logSystem(`Local RAG request: "${query}"`);
          // Try to initialize local engine if not already done
          const downloadStatus = getModelDownloadStatus();
          if (downloadStatus.embedComplete && downloadStatus.llmComplete) {
            await ragEngine.initialize();
            answer = await ragEngine.query(query);
          } else {
            // Mock response if models are not fully downloaded
            logSystem('Local GGUF models not fully downloaded. Simulating local RAG inference...');
            answer = `[Simulated Local RAG Engine] This is a simulated response because the GGUF models are still downloading. (Your query: "${query}").`;
          }
        }

        const latency = Date.now() - startTime;
        logSystem(`Query completed in ${latency}ms.`);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          answer,
          mode,
          latency,
          payment: paymentInfo
        }));
      } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // STATIC FILE SERVER
  let filePath = path.join(__dirname, '../public', url.pathname === '/' ? 'index.html' : url.pathname);
  
  // Fallback to absolute path check if public is outside src
  if (!fs.existsSync(filePath)) {
    filePath = path.join(process.cwd(), 'public', url.pathname === '/' ? 'index.html' : url.pathname);
  }

  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
});

server.listen(PORT, () => {
  logSystem(`Solace Mesh dashboard server running locally at http://localhost:${PORT}`);
});
