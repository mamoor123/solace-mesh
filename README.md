# Solace Mesh

A local-first, privacy-preserving multi-agent RAG application for the **QVAC Hackathon I – Unleash Edge AI**, incorporating `@qvac/sdk` for edge AI and `@tetherto/wdk` for peer-to-peer USDT micro-payments.

## Key Features
1. **Offline Local RAG Inference**: Loads GGUF models (`Gemma-300M Embedding` and `Llama-3.2-1B Instruct`) directly and executes private similarity document searches and completions.
2. **P2P Swarm Delegation**: Registers nodes on the Hyperswarm DHT using QVAC primitives, establishing secure tunnels to delegate heavy inference computations to worker peers.
3. **Tether WDK Smart Wallet**: Automatically settles compute debts between Client (index 0) and Worker (index 1) in mock USDT using Tether WDK.
4. **Rich Glassmorphism Dashboard**: Sleek dark mode visual interface displaying system metrics, wallets, active peers, logs stream, and RAG chats.

## Prerequisites
* Node.js >= 18
* Windows (non-admin) / macOS / Linux

## Setup & Installation

1. Install dependencies:
   ```bash
   npm install
   ```

2. Download local GGUF models:
   *(Downloads in the background when starting the server or can be downloaded manually into `models/` directory)*
   * [embeddinggemma-300m-Q4_0.gguf](https://huggingface.co/unsloth/embeddinggemma-300m-GGUF/resolve/main/embeddinggemma-300m-Q4_0.gguf)
   * [Llama-3.2-1B-Instruct-Q4_0.gguf](https://huggingface.co/unsloth/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_0.gguf)

## Running the Application

1. Start the main dashboard server:
   ```bash
   npm start
   ```

2. Open the UI console in your web browser:
   [http://localhost:3000](http://localhost:3000)

## Running Tests & Diagnostics

* Run the system verification report (metrics, model check, and WDK tests):
  ```bash
  npm run verify
  ```

* Run Tether WDK Wallet unit tests:
  ```bash
  npm run test:wallet
  ```

* Run local RAG tests:
  ```bash
  npm run test:local
  ```

* Run P2P connection simulation tests:
  ```bash
  npm run test:p2p
  ```

## License
Apache-2.0 open-source license.
