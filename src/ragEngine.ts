import { resolve } from 'node:path';
import { 
  loadModel, 
  unloadModel, 
  completion, 
  ragIngest, 
  ragSearch 
} from '@qvac/sdk';

export class RAGEngine {
  private llmModelId: string | null = null;
  private embedModelId: string | null = null;
  private isInitialized = false;
  private workspaceName = 'default';

  /**
   * Initializes both the LLM and Embedding models.
   * QVAC loads the local model files directly.
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    console.log('Initializing local AI models via QVAC SDK...');
    console.log('1. Loading local Embedding model (embeddinggemma-300m-Q4_0.gguf)...');
    
    // Load Embedding Model from local path
    this.embedModelId = await loadModel({
      modelSrc: resolve('./models/embeddinggemma-300m-Q4_0.gguf'),
      modelType: 'llamacpp-embedding'
    });
    console.log(`Embedding model loaded successfully. ID: ${this.embedModelId}`);

    console.log('2. Loading local LLM Completion model (Llama-3.2-1B-Instruct-Q4_0.gguf)...');
    
    // Load LLM Completion Model from local path
    this.llmModelId = await loadModel({
      modelSrc: resolve('./models/Llama-3.2-1B-Instruct-Q4_0.gguf'),
      modelType: 'llamacpp-completion'
    });
    console.log(`LLM model loaded successfully. ID: ${this.llmModelId}`);

    this.isInitialized = true;
    console.log('QVAC local AI engine successfully initialized.');
  }

  /**
   * Ingests a text document into the QVAC local vector store.
   * This automatically handles chunking, embedding, and saving.
   */
  async ingestDocument(docId: string, content: string): Promise<void> {
    this.ensureInitialized();
    
    console.log(`Ingesting document: ${docId} (${content.length} chars)...`);
    
    // Use the QVAC SDK integrated pipeline (ragIngest)
    await ragIngest({
      modelId: this.embedModelId!,
      documents: [content],
      workspace: this.workspaceName,
      chunk: true,
      chunkOpts: {
        chunkSize: 400,
        chunkOverlap: 100
      }
    });
    
    console.log(`Successfully ingested and indexed ${docId}.`);
  }

  /**
   * Queries the local vector store for relevant context and answers the user query using the local LLM.
   */
  async query(userQuery: string): Promise<string> {
    this.ensureInitialized();

    console.log(`Querying: "${userQuery}"`);
    console.log('Searching local vector store for relevant context...');
    
    // Step 1: Perform vector search using QVAC SDK
    const searchResults = await ragSearch({
      modelId: this.embedModelId!,
      query: userQuery,
      topK: 3,
      workspace: this.workspaceName
    });

    console.log(`Found ${searchResults.length} matching context chunks.`);
    
    // Step 2: Construct context string using the 'content' property
    const context = searchResults.map((res: any) => res.content).join('\n---\n');
    console.log('Context retrieved:\n', context ? context : '(No relevant context found)');

    // Step 3: Build Prompt
    const userPrompt = `Context:
${context || '(No context available)'}

Question: ${userQuery}
(Answer using the context above. If the context does not contain enough information to answer the question, write "Not mentioned")
Answer:`;

    // Step 4: Generate LLM Completion
    console.log('Generating response from local LLM...');
    const response = await completion({
      modelId: this.llmModelId!,
      history: [
        { role: 'user', content: userPrompt }
      ],
      generationParams: {
        temp: 0
      },
      stream: false
    });

    return await response.text;
  }

  /**
   * Unloads models from memory.
   */
  async shutdown(): Promise<void> {
    console.log('Shutting down QVAC local AI models...');
    if (this.embedModelId) {
      await unloadModel({ modelId: this.embedModelId });
      this.embedModelId = null;
    }
    if (this.llmModelId) {
      await unloadModel({ modelId: this.llmModelId });
      this.llmModelId = null;
    }
    this.isInitialized = false;
    console.log('Models unloaded successfully.');
  }

  private ensureInitialized() {
    if (!this.isInitialized) {
      throw new Error('RAGEngine is not initialized. Please call initialize() first.');
    }
  }
}
