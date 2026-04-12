/**
 * AI Chat Panel — Doc 04 §2.3, Doc 02 §7
 *
 * Collapsible side panel where users can chat with Claude.
 * Messages are sent to the MCP server's agent.chat tool; tool calls
 * and responses are displayed in the conversation thread.
 */

import { useRef, useState, useEffect } from 'react';
import { useChatStore } from '../stores/chatStore';
import { useUIStore } from '../stores/uiStore';
import { sendAgentChat } from '../services/mcpClient';

export function ChatPanel() {
  const aiPanelOpen = useUIStore((s) => s.aiPanelOpen);
  const toggleAIPanel = useUIStore((s) => s.toggleAIPanel);
  const { messages, isLoading, error, addMessage, setLoading, setError } =
    useChatStore();
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  if (!aiPanelOpen) return null;

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    setInput('');
    setError(null);
    addMessage({ role: 'user', content: text });
    setLoading(true);

    try {
      const response = await sendAgentChat(text);

      // Show tool calls in the thread
      for (const tc of response.toolCalls) {
        addMessage({
          role: 'tool_call',
          content: `Called ${tc.name}`,
          toolName: tc.name,
          toolResult: typeof tc.result === 'string' ? tc.result : JSON.stringify(tc.result),
        });
      }

      // Show assistant response
      addMessage({ role: 'assistant', content: response.text });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      addMessage({ role: 'error', content: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      style={{
        width: 340,
        minWidth: 280,
        background: '#252526',
        borderLeft: '1px solid #333',
        display: 'flex',
        flexDirection: 'column',
        color: '#ccc',
        fontSize: 13,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          borderBottom: '1px solid #333',
          fontWeight: 600,
          fontSize: 14,
        }}
      >
        <span>AI Assistant</span>
        <button
          onClick={toggleAIPanel}
          style={{
            background: 'none',
            border: 'none',
            color: '#888',
            cursor: 'pointer',
            fontSize: 16,
            padding: '0 4px',
          }}
          title="Close AI panel"
        >
          x
        </button>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {messages.length === 0 && (
          <div style={{ color: '#666', textAlign: 'center', marginTop: 40 }}>
            Ask Claude to help design, modify, or analyze your model.
          </div>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              maxWidth: '90%',
              alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
              background:
                msg.role === 'user'
                  ? '#0e639c'
                  : msg.role === 'error'
                    ? '#5a1d1d'
                    : msg.role === 'tool_call'
                      ? '#2d2d30'
                      : '#333',
              fontSize: msg.role === 'tool_call' ? 11 : 13,
              color: msg.role === 'tool_call' ? '#999' : '#ddd',
              wordBreak: 'break-word',
              whiteSpace: 'pre-wrap',
            }}
          >
            {msg.role === 'tool_call' && (
              <div style={{ fontWeight: 600, marginBottom: 2 }}>
                Tool: {msg.toolName}
              </div>
            )}
            {msg.content}
          </div>
        ))}
        {isLoading && (
          <div
            style={{
              color: '#888',
              fontStyle: 'italic',
              alignSelf: 'flex-start',
            }}
          >
            Claude is thinking...
          </div>
        )}
      </div>

      {/* Error banner */}
      {error && (
        <div
          style={{
            padding: '4px 12px',
            background: '#5a1d1d',
            color: '#f88',
            fontSize: 12,
          }}
        >
          {error}
        </div>
      )}

      {/* Input */}
      <div
        style={{
          display: 'flex',
          padding: 8,
          borderTop: '1px solid #333',
          gap: 6,
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Claude..."
          disabled={isLoading}
          rows={2}
          style={{
            flex: 1,
            background: '#1e1e1e',
            border: '1px solid #444',
            borderRadius: 4,
            color: '#ddd',
            padding: '6px 8px',
            fontSize: 13,
            resize: 'none',
            outline: 'none',
            fontFamily: 'inherit',
          }}
        />
        <button
          onClick={handleSend}
          disabled={isLoading || !input.trim()}
          style={{
            background: isLoading || !input.trim() ? '#555' : '#0e639c',
            border: 'none',
            borderRadius: 4,
            color: '#fff',
            padding: '6px 14px',
            cursor: isLoading || !input.trim() ? 'default' : 'pointer',
            fontSize: 13,
            alignSelf: 'flex-end',
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
