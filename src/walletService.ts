import WDK from '@tetherto/wdk';
import WalletManager, { 
  WalletAccountReadOnly, 
  IWalletAccount, 
  IWalletAccountReadOnly,
  Transaction,
  TransactionResult,
  TransferOptions,
  TransferResult,
  KeyPair
} from '@tetherto/wdk-wallet';

// A mock in-memory ledger representing the simulated blockchain state.
// Static so that different instances of MockWalletAccount share the same global state.
export class MockLedger {
  private static balances = new Map<string, { native: bigint; tokens: Map<string, bigint> }>();

  static ensureAccountExists(address: string) {
    if (!this.balances.has(address)) {
      this.balances.set(address, {
        native: 10_000_000_000n, // Default native balance (e.g. 10 ETH/TRX)
        tokens: new Map<string, bigint>([
          ['USDT_MOCK_ADDRESS', 100_000_000n] // Default 100 USDT (with 6 decimals = 100.000000)
        ])
      });
    }
  }

  static getNativeBalance(address: string): bigint {
    this.ensureAccountExists(address);
    return this.balances.get(address)!.native;
  }

  static setNativeBalance(address: string, amount: bigint) {
    this.ensureAccountExists(address);
    this.balances.get(address)!.native = amount;
  }

  static getTokenBalance(address: string, tokenAddress: string): bigint {
    this.ensureAccountExists(address);
    const tokens = this.balances.get(address)!.tokens;
    return tokens.get(tokenAddress) || 0n;
  }

  static setTokenBalance(address: string, tokenAddress: string, amount: bigint) {
    this.ensureAccountExists(address);
    this.balances.get(address)!.tokens.set(tokenAddress, amount);
  }

  static hasAccount(address: string): boolean {
    return this.balances.has(address);
  }
}

export class MockWalletAccount extends WalletAccountReadOnly implements IWalletAccount {
  private _addressStr: string;
  private _index: number;
  private _path: string;
  private _keyPair: KeyPair;
  private _disposed = false;

  constructor(index: number, path: string, address: string) {
    super(address);
    this._index = index;
    this._path = path;
    this._addressStr = address;
    this._keyPair = {
      publicKey: Buffer.from(address),
      privateKey: Buffer.from(`mock_private_key_for_${address}`)
    };
  }

  get index(): number {
    this.checkDisposed();
    return this._index;
  }

  get path(): string {
    this.checkDisposed();
    return this._path;
  }

  get keyPair(): KeyPair {
    this.checkDisposed();
    return this._keyPair;
  }

  async getAddress(): Promise<string> {
    this.checkDisposed();
    return this._addressStr;
  }

  async getBalance(): Promise<bigint> {
    this.checkDisposed();
    return MockLedger.getNativeBalance(this._addressStr);
  }

  async getTokenBalance(tokenAddress: string): Promise<bigint> {
    this.checkDisposed();
    return MockLedger.getTokenBalance(this._addressStr, tokenAddress);
  }

  async transfer(options: TransferOptions): Promise<TransferResult> {
    this.checkDisposed();
    const amount = BigInt(options.amount);
    const sender = this._addressStr;
    const recipient = options.recipient;
    const token = options.token;

    // Check balance
    const senderBalance = MockLedger.getTokenBalance(sender, token);
    if (senderBalance < amount) {
      throw new Error(`Insufficient token balance for transfer. Wallet: ${sender}, Available: ${senderBalance}, Required: ${amount}`);
    }

    // Deduct from sender and add to recipient
    MockLedger.setTokenBalance(sender, token, senderBalance - amount);
    const recipientBalance = MockLedger.getTokenBalance(recipient, token);
    MockLedger.setTokenBalance(recipient, token, recipientBalance + amount);

    const fee = 1_000n; // mock gas fee in base units
    const hash = 'mock_tx_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);

    return { hash, fee };
  }

  async sign(message: string): Promise<string> {
    this.checkDisposed();
    return `mock_sig_of_${message}_by_${this._addressStr}`;
  }

  async verify(message: string, signature: string): Promise<boolean> {
    this.checkDisposed();
    return signature === `mock_sig_of_${message}_by_${this._addressStr}`;
  }

  async signTransaction(tx: Transaction): Promise<unknown> {
    this.checkDisposed();
    return { signed: true, tx };
  }

  async sendTransaction(tx: Transaction): Promise<TransactionResult> {
    this.checkDisposed();
    return {
      hash: 'mock_tx_' + Math.random().toString(36).substring(2, 15),
      fee: 1000n
    };
  }

  async quoteSendTransaction(tx: Transaction): Promise<Omit<TransactionResult, 'hash'>> {
    this.checkDisposed();
    return { fee: 1000n };
  }

  async quoteTransfer(options: TransferOptions): Promise<Omit<TransferResult, 'hash'>> {
    this.checkDisposed();
    return { fee: 1000n };
  }

  async getTransactionReceipt(hash: string): Promise<unknown | null> {
    this.checkDisposed();
    return { status: 'success', hash };
  }

  async toReadOnlyAccount(): Promise<IWalletAccountReadOnly> {
    this.checkDisposed();
    return this;
  }

  dispose(): void {
    this._disposed = true;
    this._keyPair = {
      publicKey: this._keyPair.publicKey,
      privateKey: null
    };
  }

  private checkDisposed() {
    if (this._disposed) {
      throw new Error('Wallet account has been disposed.');
    }
  }
}

export class MockWalletManager extends WalletManager {
  private _seedPhrase: string;

  constructor(seedOrSigner: string | Uint8Array, config: any = {}) {
    // We cast the constructor call to WalletManager constructor to satisfy type overload check
    super(seedOrSigner as any, config);
    this._seedPhrase = typeof seedOrSigner === 'string' ? seedOrSigner : 'mock_binary_seed';
  }

  async getAccount(indexOrSignerName: number | string = 0, options: any = {}): Promise<IWalletAccount> {
    const index = typeof indexOrSignerName === 'number' ? indexOrSignerName : 0;
    const path = `m/44'/0'/${index}'/0/0`;
    const normalizedSeed = this._seedPhrase.replace(/\s+/g, '_');
    const address = `mock_addr_${normalizedSeed}_${index}`;

    if (!this._accounts[path]) {
      const account = new MockWalletAccount(index, path, address);
      this._accounts[path] = account;
      
      // Seed default balances
      if (!MockLedger.hasAccount(address)) {
        MockLedger.setNativeBalance(address, 10_000_000_000n);
        MockLedger.setTokenBalance(address, 'USDT_MOCK_ADDRESS', 100_000_000n);
      }
    }

    return this._accounts[path];
  }

  async getAccountByPath(path: string, options: any = {}): Promise<IWalletAccount> {
    // Derive index from BIP-44 path
    const match = path.match(/(\d+)'?\/0\/0$/);
    const index = match ? parseInt(match[1], 10) : 0;
    const normalizedSeed = this._seedPhrase.replace(/\s+/g, '_');
    const address = `mock_addr_${normalizedSeed}_${index}`;

    if (!this._accounts[path]) {
      const account = new MockWalletAccount(index, path, address);
      this._accounts[path] = account;

      // Seed default balances
      if (!MockLedger.hasAccount(address)) {
        MockLedger.setNativeBalance(address, 10_000_000_000n);
        MockLedger.setTokenBalance(address, 'USDT_MOCK_ADDRESS', 100_000_000n);
      }
    }

    return this._accounts[path];
  }

  async getFeeRates(): Promise<any> {
    return {
      normal: 1000n,
      fast: 2000n
    };
  }
}

export class WalletService {
  private wdk: WDK | null = null;
  private seedPhrase: string;

  constructor(seedPhrase: string) {
    this.seedPhrase = seedPhrase;
  }

  /**
   * Initializes the Tether WDK instance and registers the mock blockchain wallet manager.
   */
  async initialize(): Promise<void> {
    console.log('Initializing Tether WDK Wallet Service...');
    
    // Create WDK instance
    this.wdk = new WDK(this.seedPhrase);
    
    // Register our offline simulated WalletManager under the 'mock-blockchain' name
    this.wdk.registerWallet('mock-blockchain', MockWalletManager as any, {});
    
    console.log('Tether WDK Wallet Service initialized.');
  }

  /**
   * Derives and retrieves a wallet account by its BIP-44 index.
   */
  async getAccount(index: number): Promise<any> {
    if (!this.wdk) {
      throw new Error('WalletService is not initialized. Please call initialize() first.');
    }
    // WDK getAccount wraps the wallet account and handles middleware & policies
    return await this.wdk.getAccount('mock-blockchain', index);
  }

  /**
   * Helper to perform a simulated USDT payment from a sender account index to a recipient address.
   */
  async sendUSDT(fromIndex: number, toAddress: string, amount: bigint): Promise<TransferResult> {
    const senderAccount = await this.getAccount(fromIndex);
    console.log(`Sending ${amount} mock USDT from index ${fromIndex} (${await senderAccount.getAddress()}) to ${toAddress}...`);
    
    const result = await senderAccount.transfer({
      token: 'USDT_MOCK_ADDRESS',
      recipient: toAddress,
      amount
    });
    
    console.log(`Transfer successful. Tx Hash: ${result.hash}, Fee paid: ${result.fee}`);
    return result;
  }

  /**
   * Helper to retrieve the USDT balance of a given address.
   */
  async getUSDTBalance(address: string): Promise<bigint> {
    return MockLedger.getTokenBalance(address, 'USDT_MOCK_ADDRESS');
  }

  /**
   * Cleans up the WDK wallets.
   */
  shutdown(): void {
    if (this.wdk) {
      this.wdk.dispose();
      this.wdk = null;
    }
  }
}
