const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const userInput = document.getElementById('user-input');
const typingIndicator = document.getElementById('typing-indicator');
const workflowBtn = document.getElementById('workflow-btn');
const workflowModal = document.getElementById('workflow-modal');
const closeModal = document.getElementById('close-modal');
const refreshWorkflowBtn = document.getElementById('refresh-workflow');

// Settings Elements
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettings = document.getElementById('close-settings');
const settingsForm = document.getElementById('settings-form');
const apiKeyInput = document.getElementById('api-key');
const llmModelInput = document.getElementById('llm-model');

const WORKFLOW_STORAGE_KEY = 'hive_agent_workflow';
const WORKFLOW_TIMESTAMP_KEY = 'hive_agent_workflow_timestamp';
const SETTINGS_STORAGE_KEY = 'hive_agent_settings';
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

let reactFlowInstance = null;

function addMessage(text, role) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${role} animate-in`;

    const avatarChar = role === 'assistant' ? 'AI' : 'U';

    // Parse markdown if it's from the assistant
    let formattedText = text;
    if (role === 'assistant' && window.marked) {
        // Simple sanitization or configuration if needed
        formattedText = marked.parse(text);
    }

    msgDiv.innerHTML = `
        <div class="avatar">${avatarChar}</div>
        <div class="bubble">${formattedText}</div>
    `;

    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Settings Logic
function getStoredSettings() {
    try {
        const settings = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (settings) {
            return JSON.parse(settings);
        }
    } catch (error) {
        console.error('Failed to load settings:', error);
    }
    return { apiKey: '', model: '' };
}

function updateSettingsUI() {
    const { apiKey, model } = getStoredSettings();
    if (apiKeyInput) apiKeyInput.value = apiKey || '';
    if (llmModelInput) llmModelInput.value = model || '';
}

function saveSettings(apiKey, model) {
    try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ apiKey, model }));
        settingsModal.style.display = 'none';
        addMessage('Configuration saved successfully.', 'assistant');
    } catch (error) {
        console.error('Failed to save settings:', error);
    }
}

settingsBtn.addEventListener('click', () => {
    updateSettingsUI();
    settingsModal.style.display = 'flex';
});

closeSettings.addEventListener('click', () => {
    settingsModal.style.display = 'none';
});

settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const apiKey = apiKeyInput.value.trim();
    const model = llmModelInput.value.trim();
    saveSettings(apiKey, model);
});

// Settings Modal specific close on click outside
settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) {
        settingsModal.style.display = 'none';
    }
});

chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = userInput.value.trim();
    if (!message) return;

    // Load credentials from storage
    const { apiKey, model } = getStoredSettings();

    // Check if we need credentials
    // Note: We don't enforce it here aggressively to allow .env fallback on server,
    // but we can warn if API returns error.

    // Add user message to UI
    addMessage(message, 'user');
    userInput.value = '';

    // Show typing indicator
    typingIndicator.style.display = 'flex';
    chatMessages.scrollTop = chatMessages.scrollHeight;

    try {
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers['X-Api-Key'] = apiKey;
        if (model) headers['X-Llm-Model'] = model;

        const response = await fetch('/ask', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({ message })
        });

        const data = await response.json();

        // Hide typing indicator
        typingIndicator.style.display = 'none';

        if (data.status === 'success') {
            addMessage(data.message, 'assistant');
        } else {
            let errorMsg = 'Sorry, something went wrong: ' + data.message;
            const isAuthError = data.message.includes('missing required credentials') ||
                data.message.includes('authentication_error') ||
                data.message.includes('invalid x-api-key');

            if (isAuthError) {
                errorMsg += '<br><br><button onclick="document.getElementById(\'settings-btn\').click()" class="primary-btn" style="padding: 6px 12px; font-size: 13px;">Open Settings</button>';
            }
            addMessage(errorMsg, 'assistant');
        }
    } catch (error) {
        typingIndicator.style.display = 'none';
        addMessage('Error connecting to the agent: ' + error.message, 'assistant');
    }
});

// React Flow Workflow Visualization

// Workflow Modal Functionality
workflowBtn.addEventListener('click', async () => {
    workflowModal.style.display = 'flex';

    // Try to load from session storage first
    const cachedWorkflow = loadWorkflowFromStorage();

    if (cachedWorkflow) {
        // Show cached workflow immediately
        document.getElementById('workflow-details-panel').innerHTML =
            '<div class="cache-indicator">📦 Loaded from cache</div><div class="loading">Checking for updates...</div>';
        renderReactFlowWorkflow(cachedWorkflow);

        // Fetch fresh data in background
        fetchAndUpdateWorkflow(true);
    } else {
        // No cache, show loading and fetch
        document.getElementById('workflow-details-panel').innerHTML = '<div class="loading">Loading workflow...</div>';
        fetchAndUpdateWorkflow(false);
    }
});

if (refreshWorkflowBtn) {
    refreshWorkflowBtn.addEventListener('click', () => {
        document.getElementById('workflow-details-panel').innerHTML = '<div class="loading">Refreshing...</div>';
        fetchAndUpdateWorkflow(false);
    });
}

async function fetchAndUpdateWorkflow(isBackgroundUpdate = false) {
    try {
        const response = await fetch('/workflow');
        const workflow = await response.json();

        // Save to session storage
        saveWorkflowToStorage(workflow);

        // Update UI
        if (!isBackgroundUpdate) {
            renderReactFlowWorkflow(workflow);
        } else {
            // Check if workflow changed
            const cachedWorkflow = loadWorkflowFromStorage();
            if (JSON.stringify(workflow) !== JSON.stringify(cachedWorkflow)) {
                // Workflow changed, update display
                renderReactFlowWorkflow(workflow);
                showUpdateNotification();
            } else {
                // No changes, just remove the loading indicator
                const loadingEl = document.querySelector('.loading');
                if (loadingEl) loadingEl.remove();
            }
        }
    } catch (error) {
        if (!isBackgroundUpdate) {
            document.getElementById('workflow-details-panel').innerHTML =
                `<div class="error">Failed to load workflow: ${error.message}</div>`;
        } else {
            console.error('Background workflow update failed:', error);
        }
    }
}

function saveWorkflowToStorage(workflow) {
    try {
        sessionStorage.setItem(WORKFLOW_STORAGE_KEY, JSON.stringify(workflow));
        sessionStorage.setItem(WORKFLOW_TIMESTAMP_KEY, Date.now().toString());
    } catch (error) {
        console.error('Failed to save workflow to storage:', error);
    }
}

function loadWorkflowFromStorage() {
    try {
        const workflowData = sessionStorage.getItem(WORKFLOW_STORAGE_KEY);
        const timestamp = sessionStorage.getItem(WORKFLOW_TIMESTAMP_KEY);

        if (!workflowData || !timestamp) {
            return null;
        }

        // Check if cache is still valid
        const age = Date.now() - parseInt(timestamp);
        if (age > CACHE_DURATION) {
            // Cache expired
            clearWorkflowStorage();
            return null;
        }

        return JSON.parse(workflowData);
    } catch (error) {
        console.error('Failed to load workflow from storage:', error);
        return null;
    }
}

function clearWorkflowStorage() {
    try {
        sessionStorage.removeItem(WORKFLOW_STORAGE_KEY);
        sessionStorage.removeItem(WORKFLOW_TIMESTAMP_KEY);
    } catch (error) {
        console.error('Failed to clear workflow storage:', error);
    }
}

function showUpdateNotification() {
    const notification = document.createElement('div');
    notification.className = 'update-notification';
    notification.innerHTML = '✨ Workflow updated';
    document.body.appendChild(notification);

    setTimeout(() => {
        notification.classList.add('show');
    }, 10);

    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

closeModal.addEventListener('click', () => {
    workflowModal.style.display = 'none';
});

// Close modal when clicking outside
workflowModal.addEventListener('click', (e) => {
    if (e.target === workflowModal) {
        workflowModal.style.display = 'none';
    }
});

function renderReactFlowWorkflow(workflow) {
    if (!workflow || !workflow.nodes) {
        document.getElementById('workflow-details-panel').innerHTML =
            '<div class="error">Invalid workflow data received.</div>';
        return;
    }
    const { goal, nodes, entry_node, memory_keys } = workflow;

    // Convert workflow data to React Flow format
    const { nodes: flowNodes, edges: flowEdges } = convertToReactFlow(workflow);

    // Render workflow details panel
    renderWorkflowDetails(workflow);

    // Create React Flow component
    // Check if React Flow is loaded
    if (!window.ReactFlow) {
        document.getElementById('react-flow-wrapper').innerHTML =
            '<div class="error">React Flow library not loaded. Check internet connection.</div>';
        return;
    }

    const { ReactFlow, Background, Controls, MiniMap } = window.ReactFlow;
    const { createElement: h } = window.React;
    const { createRoot } = window.ReactDOMClient || window.ReactDOM;

    // Custom node styles
    const nodeTypes = {
        start: ({ data }) => h('div', { className: 'custom-node start-node' }, [
            h('div', { className: 'node-icon', key: 'icon' }, '▶'),
            h('div', { className: 'node-label', key: 'label' }, data.label)
        ]),
        entry: ({ data }) => h('div', { className: 'custom-node entry-node' }, [
            h('div', { className: 'node-icon', key: 'icon' }, '🚀'),
            h('div', { className: 'node-label', key: 'label' }, data.label),
            h('div', { className: 'node-type', key: 'type' }, data.type)
        ]),
        process: ({ data }) => h('div', { className: 'custom-node process-node' }, [
            h('div', { className: 'node-icon', key: 'icon' }, '⚙️'),
            h('div', { className: 'node-label', key: 'label' }, data.label),
            h('div', { className: 'node-type', key: 'type' }, data.type)
        ]),
        end: ({ data }) => h('div', { className: 'custom-node end-node' }, [
            h('div', { className: 'node-icon', key: 'icon' }, '✓'),
            h('div', { className: 'node-label', key: 'label' }, data.label)
        ])
    };

    // React Flow component
    const FlowComponent = () => {
        const [nodes, setNodes, onNodesChange] = window.ReactFlow.useNodesState(flowNodes);
        const [edges, setEdges, onEdgesChange] = window.ReactFlow.useEdgesState(flowEdges);

        const onInit = (instance) => {
            reactFlowInstance = instance;
            setTimeout(() => instance.fitView({ padding: 0.2 }), 100);
        };

        return h(ReactFlow, {
            nodes: nodes,
            edges: edges,
            onNodesChange: onNodesChange,
            onEdgesChange: onEdgesChange,
            nodeTypes: nodeTypes,
            onInit: onInit,
            fitView: true,
            attributionPosition: 'bottom-left',
            defaultEdgeOptions: {
                animated: true,
                style: { stroke: '#38bdf8', strokeWidth: 2 }
            }
        }, [
            h(Background, { key: 'bg', color: '#1e293b', gap: 16 }),
            h(Controls, { key: 'controls', showInteractive: false }),
            h(MiniMap, {
                key: 'minimap',
                nodeColor: (node) => {
                    switch (node.type) {
                        case 'start': return '#22c55e';
                        case 'entry': return '#06b6d4';
                        case 'end': return '#8b5cf6';
                        default: return '#64748b';
                    }
                },
                maskColor: 'rgba(0, 0, 0, 0.6)'
            })
        ]);
    };

    // Render React Flow
    const container = document.getElementById('react-flow-wrapper');
    const ReactFlowProvider = window.ReactFlow.ReactFlowProvider;

    // Wrap in Provider
    const App = () => h(ReactFlowProvider, null, h(FlowComponent));

    if (window.ReactDOM.createRoot) {
        // Use createRoot for React 18
        if (!container.root) {
            container.root = window.ReactDOM.createRoot(container);
        }
        container.root.render(h(App));
    } else {
        window.ReactDOM.render(h(App), container);
    }
}

function convertToReactFlow(workflow) {
    const { nodes, entry_node } = workflow;
    const flowNodes = [];
    const flowEdges = [];

    if (!nodes || !Array.isArray(nodes)) {
        return { nodes: flowNodes, edges: flowEdges };
    }

    let yPosition = 0;
    const nodeSpacing = 150;

    // Start node
    flowNodes.push({
        id: 'start',
        type: 'start',
        position: { x: 250, y: yPosition },
        data: { label: 'Start' }
    });

    yPosition += nodeSpacing;

    // Add workflow nodes
    nodes.forEach((node, index) => {
        const isEntry = node.id === entry_node;
        flowNodes.push({
            id: node.id,
            type: isEntry ? 'entry' : 'process',
            position: { x: 250, y: yPosition },
            data: {
                label: node.name,
                type: node.type,
                description: node.description
            }
        });

        // Add edge from previous node
        if (index === 0) {
            flowEdges.push({
                id: `start-${node.id}`,
                source: 'start',
                target: node.id,
                animated: true
            });
        } else {
            flowEdges.push({
                id: `${nodes[index - 1].id}-${node.id}`,
                source: nodes[index - 1].id,
                target: node.id,
                animated: true
            });
        }

        yPosition += nodeSpacing;
    });

    // End node
    flowNodes.push({
        id: 'end',
        type: 'end',
        position: { x: 250, y: yPosition },
        data: { label: 'Complete' }
    });

    // Add edge from last node to end
    if (nodes.length > 0) {
        flowEdges.push({
            id: `${nodes[nodes.length - 1].id}-end`,
            source: nodes[nodes.length - 1].id,
            target: 'end',
            animated: true
        });
    }

    return { nodes: flowNodes, edges: flowEdges };
}

function renderWorkflowDetails(workflow) {
    const { goal, nodes, memory_keys } = workflow;

    // Get cache info
    const timestamp = sessionStorage.getItem(WORKFLOW_TIMESTAMP_KEY);
    const cacheAge = timestamp ? Math.floor((Date.now() - parseInt(timestamp)) / 1000) : null;
    const cacheStatus = cacheAge !== null ? formatCacheAge(cacheAge) : 'Just loaded';

    let html = `
        <div class="workflow-stats">
            <div class="stat-item">
                <div class="stat-icon">📊</div>
                <div class="stat-info">
                    <div class="stat-label">Nodes</div>
                    <div class="stat-value">${nodes.length}</div>
                </div>
            </div>
            <div class="stat-item">
                <div class="stat-icon">💾</div>
                <div class="stat-info">
                    <div class="stat-label">Memory Keys</div>
                    <div class="stat-value">${memory_keys.length}</div>
                </div>
            </div>
            <div class="stat-item">
                <div class="stat-icon">🕐</div>
                <div class="stat-info">
                    <div class="stat-label">Updated</div>
                    <div class="stat-value">${cacheStatus}</div>
                </div>
            </div>
        </div>
        
        <div class="workflow-section">
            <h3>🎯 Goal</h3>
            <div class="workflow-card">
                <div class="card-title">${goal.name}</div>
                <div class="card-description">${goal.description}</div>
            </div>
        </div>
        
        <div class="workflow-section">
            <h3>📦 Nodes (${nodes.length})</h3>
    `;

    // Add detailed node information
    nodes.forEach(node => {
        html += `
            <div class="workflow-card node-card">
                <div class="card-title">${node.name}</div>
                <div class="node-meta">
                    <span class="badge">${node.type}</span>
                </div>
                <div class="card-description">${node.description}</div>
                <div class="node-io">
                    <div class="io-section">
                        <strong>Inputs:</strong> ${node.input_keys.join(', ') || 'None'}
                    </div>
                    <div class="io-section">
                        <strong>Outputs:</strong> ${node.output_keys.join(', ') || 'None'}
                    </div>
                </div>
            </div>
        `;
    });

    html += `
        </div>
        
        <div class="workflow-section">
            <h3>💾 Memory Keys</h3>
            <div class="workflow-card">
                <div class="memory-keys">
                    ${memory_keys.map(key => `<span class="memory-tag">${key}</span>`).join('')}
                </div>
            </div>
        </div>
    `;

    document.getElementById('workflow-details-panel').innerHTML = html;
}

function formatCacheAge(seconds) {
    if (seconds < 60) {
        return `${seconds}s ago`;
    } else if (seconds < 3600) {
        const minutes = Math.floor(seconds / 60);
        return `${minutes}m ago`;
    } else {
        const hours = Math.floor(seconds / 3600);
        return `${hours}h ago`;
    }
}
