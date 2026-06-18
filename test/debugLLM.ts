import { loadModel, unloadModel, completion } from '@qvac/sdk';
import { resolve } from 'node:path';

async function testPrompt() {
  console.log('Loading Llama-3.2-1B...');
  const llmModelId = await loadModel({
    modelSrc: resolve('./models/Llama-3.2-1B-Instruct-Q4_0.gguf'),
    modelType: 'llamacpp-completion'
  });
  console.log('LLM Loaded:', llmModelId);

  const context = `
      Solace Mesh is a privacy-first, edge-compute AI assistant built for the QVAC Hackathon I in June 2026.
      It enables secure local-first RAG workflows on consumer laptops and mobile phones.
      Additionally, Solace Mesh integrates Tether WDK to pay peer worker nodes in USDT for executing delegated inference tasks.
      The project founder is a developer pair-programming with Antigravity AI.
  `;

  const queries = [
    { q: 'When was Solace Mesh built and for which hackathon?' },
    { q: 'What token does it use to pay peer workers?' },
    { q: 'What is the capital of France?' },
    { q: 'What is the color of the Solace Mesh logo?' }
  ];

  // Design J at temp = 0.2
  console.log('\n--- Design J (temp = 0.2) ---');
  for (const { q } of queries) {
    console.log(`Query: "${q}"`);
    try {
      const prompt = `Context:
${context}

Question: ${q}
(Answer using the context above. If the context doesn't have it, write "Not mentioned")
Answer:`;

      const res = await completion({
        modelId: llmModelId,
        history: [
          { role: 'user', content: prompt }
        ],
        generationParams: {
          temp: 0.2
        },
        stream: false
      });
      console.log('Response:', await res.text);
    } catch (e) {
      console.error(e);
    }
  }

  // Design N: Simple instructions at the end, temp = 0.1
  console.log('\n--- Design N (temp = 0.1) ---');
  for (const { q } of queries) {
    console.log(`Query: "${q}"`);
    try {
      const prompt = `Context:
${context}

Question: ${q}
Answer the question based on the context above. If you don't know, say "I don't know".
Answer:`;

      const res = await completion({
        modelId: llmModelId,
        history: [
          { role: 'user', content: prompt }
        ],
        generationParams: {
          temp: 0.1
        },
        stream: false
      });
      console.log('Response:', await res.text);
    } catch (e) {
      console.error(e);
    }
  }

  // Design N: Simple instructions at the end, temp = 0.2
  console.log('\n--- Design N (temp = 0.2) ---');
  for (const { q } of queries) {
    console.log(`Query: "${q}"`);
    try {
      const prompt = `Context:
${context}

Question: ${q}
Answer the question based on the context above. If you don't know, say "I don't know".
Answer:`;

      const res = await completion({
        modelId: llmModelId,
        history: [
          { role: 'user', content: prompt }
        ],
        generationParams: {
          temp: 0.2
        },
        stream: false
      });
      console.log('Response:', await res.text);
    } catch (e) {
      console.error(e);
    }
  }

  await unloadModel({ modelId: llmModelId });
}

testPrompt();
