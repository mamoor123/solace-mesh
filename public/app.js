// DOM Elements
const daemonStatus = document.getElementById('daemon-status');
const workerStatusBadge = document.getElementById('worker-status-badge');
const workerStatusText = document.getElementById('worker-status-text');
const toggleWorkerBtn = document.getElementById('toggle-worker-btn');
const modelReadyBadge = document.getElementById('model-ready-badge');

const embedPercent = document.getElementById('embed-percent');
const embedBar = document.getElementById('embed-bar');
const llmPercent = document.getElementById('llm-percent');
const llmBar = document.getElementById('llm-bar');

const clientBalance = document.getElementById('client-balance');
const clientAddr = document.getElementById('client-addr');
const workerBalance = document.getElementById('worker-balance');
const workerAddr = document.getElementById('worker-addr');
const activePeers = document.getElementById('active-peers');
const delegationCount = document.getElementById('delegation-count');

const logsConsole = document.getElementById('logs-console');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const routeMode = document.getElementById('route-mode');

let localLogsLength = 0;
let isChatPending = false;
let currentDelegationCount = 0;

// Poll backend status and wallet balances
async function pollStatus() {
  try {
    // 1. Fetch System Status
    const statusRes = await fetch('/api/status');
    if (statusRes.ok) {
      const data = await statusRes.json();
      
      // Update Worker mode elements
      if (data.p2pWorkerActive) {
        workerStatusBadge.textContent = 'ACTIVE';
        workerStatusBadge.style.background = 'rgba(20, 184, 166, 0.15)';
        workerStatusBadge.style.borderColor = 'rgba(20, 184, 166, 0.3)';
        workerStatusBadge.style.color = '#2dd4bf';
        workerStatusText.textContent = `Worker Key: ${data.localWorkerPublicKey.substring(0, 10)}...`;
        toggleWorkerBtn.textContent = 'Deactivate Worker Node';
      } else {
        workerStatusBadge.textContent = 'OFFLINE';
        workerStatusBadge.style.background = 'rgba(239, 68, 68, 0.15)';
        workerStatusBadge.style.borderColor = 'rgba(239, 68, 68, 0.3)';
        workerStatusBadge.style.color = '#f87171';
        workerStatusText.textContent = 'Inactive';
        toggleWorkerBtn.textContent = 'Activate Worker Node';
      }

      // Update Model download/initialization bars
      const download = data.downloadStatus;
      embedPercent.textContent = `${download.embedPercent}%`;
      embedBar.style.width = `${download.embedPercent}%`;
      
      llmPercent.textContent = `${download.llmPercent}%`;
      llmBar.style.width = `${download.llmPercent}%`;

      if (data.modelsReady) {
        modelReadyBadge.textContent = 'READY';
        modelReadyBadge.style.background = 'rgba(20, 184, 166, 0.15)';
        modelReadyBadge.style.borderColor = 'rgba(20, 184, 166, 0.3)';
        modelReadyBadge.style.color = '#2dd4bf';
      } else {
        modelReadyBadge.textContent = 'DOWNLOADING';
        modelReadyBadge.style.background = 'rgba(239, 68, 68, 0.15)';
        modelReadyBadge.style.borderColor = 'rgba(239, 68, 68, 0.3)';
        modelReadyBadge.style.color = '#f87171';
      }

      // Populate address stubs
      if (data.clientAddress) {
        clientAddr.textContent = data.clientAddress;
      }
      if (data.workerAddress) {
        workerAddr.textContent = data.workerAddress;
      }

      // Populate system logs console
      if (data.logs && data.logs.length !== localLogsLength) {
        localLogsLength = data.logs.length;
        logsConsole.innerHTML = data.logs.map(log => `<div>${log}</div>`).join('');
        logsConsole.scrollTop = logsConsole.scrollHeight;
      }
    }

    // 2. Fetch Wallet Balances
    const walletRes = await fetch('/api/wallet');
    if (walletRes.ok) {
      const wallet = await walletRes.json();
      clientBalance.textContent = wallet.clientUSDT;
      workerBalance.textContent = wallet.workerUSDT;
    }

    // 3. Fetch Swarm Peers
    const peersRes = await fetch('/api/peers');
    if (peersRes.ok) {
      const peersData = await peersRes.json();
      activePeers.textContent = peersData.peers ? peersData.peers.length : 0;
    }
  } catch (err) {
    console.error('Polling status failed:', err);
  }
}

// Toggle Worker activation state
async function toggleWorker() {
  try {
    toggleWorkerBtn.disabled = true;
    const res = await fetch('/api/toggle-worker', { method: 'POST' });
    if (res.ok) {
      await pollStatus();
    }
  } catch (err) {
    console.error('Toggling worker node failed:', err);
  } finally {
    toggleWorkerBtn.disabled = false;
  }
}

// Send chat message
async function sendMessage() {
  const query = chatInput.value.trim();
  if (!query || isChatPending) return;

  isChatPending = true;
  chatInput.value = '';
  chatInput.disabled = true;
  sendBtn.disabled = true;

  // Append User message bubble
  appendMessage(query, 'user');

  // Append Typing indicator bubble
  const typingId = appendMessage('Processing query through mesh...', 'bot', true);

  const mode = routeMode.value;

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, mode })
    });

    // Remove typing bubble
    removeMessage(typingId);

    if (res.ok) {
      const data = await res.json();
      appendMessage(data.answer, 'bot', false, {
        mode: data.mode,
        latency: data.latency,
        payment: data.payment
      });

      if (data.mode === 'delegated') {
        currentDelegationCount++;
        delegationCount.textContent = currentDelegationCount;
      }
      
      // Update balances immediately
      await pollStatus();
    } else {
      appendMessage(`Error: Failed to fetch query response from host node.`, 'bot');
    }
  } catch (err) {
    // Remove typing bubble
    removeMessage(typingId);
    appendMessage(`Network error connecting to local API server: ${err.message}`, 'bot');
  } finally {
    isChatPending = false;
    chatInput.disabled = false;
    sendBtn.disabled = false;
    chatInput.focus();
  }
}

// Helper to append message bubble to chat container
function appendMessage(text, sender, isPending = false, meta = null) {
  const id = 'msg_' + Math.random().toString(36).substring(2, 9);
  const msgDiv = document.createElement('div');
  msgDiv.className = `msg msg-${sender}`;
  msgDiv.id = id;
  
  if (isPending) {
    msgDiv.style.color = 'var(--text-muted)';
    msgDiv.style.fontStyle = 'italic';
  }
  
  msgDiv.textContent = text;

  // Add metadata tags (for completed bot responses)
  if (meta) {
    const metaDiv = document.createElement('div');
    metaDiv.className = 'msg-meta';
    
    // Latency tag
    const latencyTag = document.createElement('span');
    latencyTag.className = 'meta-tag';
    latencyTag.textContent = `⚡ ${meta.latency}ms`;
    metaDiv.appendChild(latencyTag);

    // Route tag
    const routeTag = document.createElement('span');
    routeTag.className = 'meta-tag';
    routeTag.textContent = meta.mode === 'delegated' ? '📡 Remote P2P' : '💻 Local CPU';
    metaDiv.appendChild(routeTag);

    // Micropayment tag (if delegated)
    if (meta.payment) {
      const payTag = document.createElement('span');
      payTag.className = 'meta-tag meta-tag-payment';
      payTag.textContent = `💸 Paid ${meta.payment.amount} USDT (Fee: ${meta.payment.fee} USDT)`;
      metaDiv.appendChild(payTag);

      const hashTag = document.createElement('span');
      hashTag.className = 'meta-tag';
      hashTag.style.fontFamily = 'monospace';
      hashTag.textContent = `Tx: ${meta.payment.txHash.substring(0, 15)}...`;
      metaDiv.appendChild(hashTag);
    }

    msgDiv.appendChild(metaDiv);
  }

  chatMessages.appendChild(msgDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return id;
}

// Remove message bubble by ID
function removeMessage(id) {
  const elem = document.getElementById(id);
  if (elem) {
    elem.remove();
  }
}

// Event Listeners
toggleWorkerBtn.addEventListener('click', toggleWorker);
sendBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    sendMessage();
  }
});

// Initialization
pollStatus();
setInterval(pollStatus, 3000);
console.log('Solace Mesh dashboard client script loaded.');
