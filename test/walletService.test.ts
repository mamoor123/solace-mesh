import { WalletService } from '../src/walletService';

async function runTest() {
  console.log('--- Running Tether WDK Wallet Service Test ---');
  
  // Use a valid BIP-39 mnemonic (12 words) to satisfy WDK validation
  const testMnemonic = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
  
  // Initialize the wallet service
  const walletService = new WalletService(testMnemonic);
  
  try {
    await walletService.initialize();
    
    // 1. Derive Client (Index 0) and Worker (Index 1) accounts
    console.log('\nDeriving client and worker accounts...');
    const clientAccount = await walletService.getAccount(0);
    const workerAccount = await walletService.getAccount(1);
    
    const clientAddress = await clientAccount.getAddress();
    const workerAddress = await workerAccount.getAddress();
    
    console.log(`Client Address: ${clientAddress}`);
    console.log(`Worker Address: ${workerAddress}`);
    
    // 2. Log initial USDT Balances (USDT typically has 6 decimal places)
    const initialClientBalance = await walletService.getUSDTBalance(clientAddress);
    const initialWorkerBalance = await walletService.getUSDTBalance(workerAddress);
    
    console.log(`\nInitial client USDT balance: ${initialClientBalance / 1_000_000n} USDT (${initialClientBalance} base units)`);
    console.log(`Initial worker USDT balance: ${initialWorkerBalance / 1_000_000n} USDT (${initialWorkerBalance} base units)`);
    
    // 3. Test signatures and verification
    console.log('\nTesting cryptographic signatures and verification...');
    const testMessage = 'Verify Solace Mesh peer session 4f1a';
    const clientSig = await clientAccount.sign(testMessage);
    console.log(`Generated Client signature: "${clientSig}"`);
    
    const isClientSigValid = await clientAccount.verify(testMessage, clientSig);
    console.log(`Signature verification result: ${isClientSigValid}`);
    
    const isFakeSigValid = await clientAccount.verify(testMessage, 'fake_signature');
    console.log(`Fake signature verification result: ${isFakeSigValid}`);
    
    if (!isClientSigValid || isFakeSigValid) {
      throw new Error('Signature/verification mechanism failed.');
    }
    
    // 4. Send USDT micro-payment (e.g. 5 USDT = 5,000,000 base units)
    const paymentAmount = 5_000_000n;
    console.log(`\nInitiating micro-payment of 5 USDT...`);
    const tx = await walletService.sendUSDT(0, workerAddress, paymentAmount);
    
    // 5. Verify final USDT Balances
    const finalClientBalance = await walletService.getUSDTBalance(clientAddress);
    const finalWorkerBalance = await walletService.getUSDTBalance(workerAddress);
    
    console.log(`\nFinal client USDT balance: ${finalClientBalance / 1_000_000n} USDT (${finalClientBalance} base units)`);
    console.log(`Final worker USDT balance: ${finalWorkerBalance / 1_000_000n} USDT (${finalWorkerBalance} base units)`);
    
    // Validate assertions
    if (finalClientBalance !== initialClientBalance - paymentAmount) {
      throw new Error(`Client balance deduction failed. Expected: ${initialClientBalance - paymentAmount}, Got: ${finalClientBalance}`);
    }
    if (finalWorkerBalance !== initialWorkerBalance + paymentAmount) {
      throw new Error(`Worker balance addition failed. Expected: ${initialWorkerBalance + paymentAmount}, Got: ${finalWorkerBalance}`);
    }
    
    console.log('\n🎉 Micropayment balances updated correctly!');
    console.log('Tether WDK Smart Wallet simulation test PASSED.');
    
  } catch (error) {
    console.error('\n❌ Wallet Service Test failed:', error);
  } finally {
    // 6. Dispose/Shutdown WDK instance
    walletService.shutdown();
    console.log('\nWallet Service shut down.');
  }
}

runTest();
