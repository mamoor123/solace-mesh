import { 
  startQVACProvider, 
  stopQVACProvider, 
  loadModel, 
  unloadModel, 
  completion 
} from '@qvac/sdk';
import { resolve } from 'node:path';

export class P2PManager {
  private isProviderRunning = false;
  private providerPublicKey: string | null = null;
  private remoteLLMId: string | null = null;
  private remoteEmbedId: string | null = null;

  /**
   * Starts the QVAC Provider on this node, making it a Worker.
   */
  async startWorker(): Promise<string> {
    if (this.isProviderRunning) {
      return this.providerPublicKey!;
    }
    console.log('Starting QVAC Provider (P2P Worker node)...');
    const result = await startQVACProvider();
    if (!result.success || !result.publicKey) {
      throw new Error(`Failed to start QVAC Provider: ${result.error}`);
    }
    this.isProviderRunning = true;
    this.providerPublicKey = result.publicKey;
    console.log(`P2P Worker successfully started. Public Key: ${this.providerPublicKey}`);
    return this.providerPublicKey;
  }

  /**
   * Stops the QVAC Provider.
   */
  async stopWorker(): Promise<void> {
    if (!this.isProviderRunning) return;
    console.log('Stopping QVAC Provider...');
    await stopQVACProvider();
    this.isProviderRunning = false;
    this.providerPublicKey = null;
    console.log('QVAC Provider stopped.');
  }

  /**
   * Initializes the client side by loading models remotely on the worker.
   */
  async connectToWorker(workerPublicKey: string): Promise<void> {
    console.log(`Connecting to remote Worker: ${workerPublicKey}...`);
    
    console.log('1. Delegating load of Embedding model to Worker...');
    this.remoteEmbedId = await loadModel({
      modelSrc: resolve('./models/embeddinggemma-300m-Q4_0.gguf'),
      modelType: 'llamacpp-embedding',
      delegate: {
        providerPublicKey: workerPublicKey
      }
    });
    console.log(`Remote Embedding model loaded. ID: ${this.remoteEmbedId}`);

    console.log('2. Delegating load of LLM model to Worker...');
    this.remoteLLMId = await loadModel({
      modelSrc: resolve('./models/Llama-3.2-1B-Instruct-Q4_0.gguf'),
      modelType: 'llamacpp-completion',
      delegate: {
        providerPublicKey: workerPublicKey
      }
    });
    console.log(`Remote LLM model loaded. ID: ${this.remoteLLMId}`);
  }

  /**
   * Executes RAG query by delegating embedding search and text completion to the Worker.
   */
  async queryDelegated(userQuery: string, context: string): Promise<string> {
    if (!this.remoteLLMId) {
      throw new Error('Not connected to worker. Call connectToWorker() first.');
    }

    console.log(`Delegating query to Worker: "${userQuery}"`);
    
    // Build prompt with Design O structure
    const prompt = `Context:
${context || '(No context available)'}

Question: ${userQuery}
(Answer using the context above. If the context does not contain enough information to answer the question, write "Not mentioned")
Answer:`;

    // Call completion which routes to the remote provider automatically via the modelId
    const response = await completion({
      modelId: this.remoteLLMId,
      history: [
        { role: 'user', content: prompt }
      ],
      generationParams: {
        temp: 0
      },
      stream: false
    });

    return await response.text;
  }

  /**
   * Unloads remote models.
   */
  async disconnect(): Promise<void> {
    console.log('Unloading remote models from Worker...');
    if (this.remoteEmbedId) {
      await unloadModel({ modelId: this.remoteEmbedId });
      this.remoteEmbedId = null;
    }
    if (this.remoteLLMId) {
      await unloadModel({ modelId: this.remoteLLMId });
      this.remoteLLMId = null;
    }
    console.log('Disconnected from Worker.');
  }
}
