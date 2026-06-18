import { P2PManager } from '../src/p2pManager';

async function runWorker() {
  const manager = new P2PManager();
  try {
    const key = await manager.startWorker();
    console.log(`🆔 Provider Public Key: ${key}`);
    
    // Keep process alive
    process.stdin.resume();
    
    process.on('SIGTERM', async () => {
      console.log('Worker received SIGTERM. Stopping...');
      await manager.stopWorker();
      process.exit(0);
    });
  } catch (error) {
    console.error('Worker failed to start:', error);
    process.exit(1);
  }
}

runWorker();
