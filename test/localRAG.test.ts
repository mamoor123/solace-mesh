import { RAGEngine } from '../src/ragEngine';

async function runTest() {
  const engine = new RAGEngine();
  
  try {
    // 1. Initialize the engine (this will download models if they are not cached)
    await engine.initialize();
    
    // 2. Ingest a test document
    const testDocId = 'solace_mesh_manifesto';
    const testContent = `
      Solace Mesh is a privacy-first, edge-compute AI assistant built for the QVAC Hackathon I in June 2026.
      It enables secure local-first RAG workflows on consumer laptops and mobile phones.
      Additionally, Solace Mesh integrates Tether WDK to pay peer worker nodes in USDT for executing delegated inference tasks.
      The project founder is a developer pair-programming with Antigravity AI.
    `;
    
    await engine.ingestDocument(testDocId, testContent);
    
    // 3. Test queries
    console.log('\n--- Running RAG Queries ---\n');
    
    const query1 = 'When was Solace Mesh built and for which hackathon?';
    console.log(`User Query: "${query1}"`);
    const answer1 = await engine.query(query1);
    console.log(`Answer:\n${answer1}\n`);
    
    const query2 = 'What token does it use to pay peer workers?';
    console.log(`User Query: "${query2}"`);
    const answer2 = await engine.query(query2);
    console.log(`Answer:\n${answer2}\n`);
    
    const query3 = 'What is the color of the Solace Mesh logo?';
    console.log(`User Query: "${query3}"`);
    const answer3 = await engine.query(query3);
    console.log(`Answer:\n${answer3}\n`);
    
  } catch (error) {
    console.error('Test execution failed:', error);
  } finally {
    // 4. Shutdown
    await engine.shutdown();
  }
}

runTest();
