'use client';
import { useState, useRef, useEffect } from 'react';
import {
  ArrowUp,
  Brain,
  Sparkles,
  Heart,
  Pill,
  Apple,
  HelpCircle,
  Key,
  X,
  Check,
  RotateCcw,
} from 'lucide-react';
import { renderFormattedText } from '@/utils/renderFormattedText';

type Message = {
  sender: 'AI' | 'User';
  text: string;
  time: string;
};

const quickQuestions = [
  { icon: <Heart size={14} />, text: 'When is my next transfusion due?' },
  { icon: <Pill size={14} />, text: 'Chelation therapy side effects?' },
  { icon: <Apple size={14} />, text: 'Diet tips for thalassemia?' },
  { icon: <HelpCircle size={14} />, text: 'How to manage fatigue?' },
];

function getTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export default function AIAssistantPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      sender: 'AI',
      text: "Hello! 👋 I'm your ThalAI Health Assistant. I'm trained to help with thalassemia-related questions, transfusion reminders, medication guidance, and emotional support.\n\nFeel free to ask me anything, or use the quick questions below to get started!",
      time: '',
    },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [customApiKey, setCustomApiKey] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [keySavedMessage, setKeySavedMessage] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  // Load custom API key from localStorage
  useEffect(() => {
    try {
      const savedKey = localStorage.getItem('thalai_custom_api_key') || '';
      setCustomApiKey(savedKey);
      setKeyInput(savedKey);
    } catch {}
  }, []);

  // Set the timestamp and greet the signed-in user by name after hydration.
  useEffect(() => {
    let firstName = '';
    try {
      const stored = JSON.parse(localStorage.getItem('user') || '{}');
      firstName = String(stored.name || '').trim().split(' ')[0];
    } catch {}
    setMessages((prev) =>
      prev.map((m) =>
        m.time === ''
          ? {
              ...m,
              time: getTime(),
              text: firstName ? m.text.replace('Hello!', `Hello ${firstName}!`) : m.text,
            }
          : m
      )
    );
  }, []);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages, typing]);

  const handleSaveApiKey = () => {
    const trimmed = keyInput.trim();
    setCustomApiKey(trimmed);
    try {
      if (trimmed) {
        localStorage.setItem('thalai_custom_api_key', trimmed);
      } else {
        localStorage.removeItem('thalai_custom_api_key');
      }
    } catch {}
    setKeySavedMessage(true);
    setTimeout(() => {
      setKeySavedMessage(false);
      setShowKeyModal(false);
    }, 1200);
  };

  const handleResetApiKey = () => {
    setKeyInput('');
    setCustomApiKey('');
    try {
      localStorage.removeItem('thalai_custom_api_key');
    } catch {}
    setKeySavedMessage(true);
    setTimeout(() => {
      setKeySavedMessage(false);
      setShowKeyModal(false);
    }, 1000);
  };

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;
    const now = getTime();
    setMessages((prev) => [...prev, { sender: 'User', text, time: now }]);
    setInput('');
    setTyping(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          message: text,
          apiKey: customApiKey.trim() || undefined,
        }),
      });

      const data = await res.json();
      const responseTime = getTime();

      if (!res.ok && data?.error) {
        setMessages((prev) => [
          ...prev,
          {
            sender: 'AI',
            text: `⚠️ **Notice**: ${data.error}`,
            time: responseTime,
          },
        ]);
        return;
      }

      const reply =
        data.reply ||
        data.message ||
        data.response ||
        'I received your question. For tailored hematology guidelines, please consult your medical care team.';

      setMessages((prev) => [...prev, { sender: 'AI', text: reply, time: responseTime }]);
    } catch {
      const responseTime = getTime();
      setMessages((prev) => [
        ...prev,
        {
          sender: 'AI',
          text: 'The AI assistant encountered a network disruption. Please check your connection and try again.',
          time: responseTime,
        },
      ]);
    } finally {
      setTyping(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] relative">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-red-glow rounded-xl flex items-center justify-center text-red">
            <Brain size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-800">AI Health Assistant</h1>
            <div className="flex items-center gap-1.5 text-xs text-green font-medium">
              <span className="w-2 h-2 rounded-full bg-green animate-pulse"></span> Online ·
              Powered by ThalAI
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {customApiKey ? (
            <button
              onClick={() => setShowKeyModal(true)}
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium hover:bg-emerald-100 transition-colors"
            >
              <Key size={12} /> Custom API Key Active
            </button>
          ) : (
            <button
              onClick={() => setShowKeyModal(true)}
              className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-gray-50 text-gray-600 border border-gray-200 font-medium hover:bg-gray-100 transition-colors"
            >
              <Key size={12} /> Set API Key
            </button>
          )}
          <span className="chip chip-blue">
            <Sparkles size={12} /> AI Powered
          </span>
        </div>
      </div>

      {/* Chat Area */}
      <div
        ref={chatRef}
        className="flex-1 overflow-y-auto bg-white border border-gray-100 rounded-2xl p-5 flex flex-col gap-4 shadow-xs"
      >
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex gap-3 max-w-[85%] ${
              msg.sender === 'User' ? 'ml-auto flex-row-reverse' : ''
            }`}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 mt-1 ${
                msg.sender === 'User' ? 'bg-blue-bg text-blue' : 'bg-red-glow text-red'
              }`}
            >
              {msg.sender === 'User' ? 'R' : 'AI'}
            </div>
            <div className="flex flex-col gap-1">
              <div
                className={`p-4 rounded-2xl text-[13px] leading-relaxed whitespace-pre-wrap ${
                  msg.sender === 'User'
                    ? 'bg-red text-white rounded-br-sm'
                    : 'bg-gray-50 text-gray-800 border border-gray-100 rounded-bl-sm'
                }`}
              >
                {renderFormattedText(msg.text)}
              </div>
              <span
                className={`text-[10px] font-medium ${
                  msg.sender === 'User' ? 'text-right' : ''
                } text-gray-400`}
              >
                {msg.time}
              </span>
            </div>
          </div>
        ))}
        {typing && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-red-glow text-red flex items-center justify-center text-[11px] font-bold shrink-0">
              AI
            </div>
            <div className="bg-gray-50 border border-gray-100 p-4 rounded-2xl rounded-bl-sm">
              <div className="typing">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Questions */}
      <div className="flex gap-2 mt-3 flex-wrap">
        {quickQuestions.map((q, i) => (
          <button
            key={i}
            onClick={() => sendMessage(q.text)}
            className="flex items-center gap-1.5 bg-white border border-gray-200 hover:border-red/30 hover:bg-red-glow/20 px-3 py-2 rounded-xl text-[12px] text-gray-600 font-medium transition-colors"
          >
            {q.icon} {q.text}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <div className="mt-3 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && sendMessage(input)}
          placeholder="Ask about thalassemia, diet, medications, transfusion schedules..."
          className="flex-1 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-red transition-colors bg-white text-gray-800"
        />
        <button
          onClick={() => sendMessage(input)}
          disabled={!input.trim()}
          className="w-11 h-11 bg-red text-white flex items-center justify-center rounded-xl hover:bg-red-dark transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          aria-label="Send message"
        >
          <ArrowUp size={18} />
        </button>
      </div>

      {/* API Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-gray-100 relative">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-red-glow text-red flex items-center justify-center">
                  <Key size={16} />
                </div>
                <h3 className="font-bold text-gray-900 text-base">AI Chatbot API Key</h3>
              </div>
              <button
                onClick={() => setShowKeyModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              You can supply your own Groq API key (starts with <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-800">gsk_</code>) or OpenAI key (starts with <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-800">sk-</code>). If left empty, ThalAI Connect automatically uses the server-configured Groq AI model.
            </p>

            <div className="mb-4">
              <label className="text-xs font-semibold text-gray-700 block mb-1.5">
                API Key
              </label>
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="gsk_... or sk-..."
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-red transition-colors text-gray-800"
              />
            </div>

            {keySavedMessage && (
              <div className="mb-3 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg flex items-center gap-1.5 font-medium">
                <Check size={14} /> Settings updated successfully!
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleResetApiKey}
                className="px-3.5 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl transition-colors flex items-center gap-1"
              >
                <RotateCcw size={12} /> Use Default Key
              </button>
              <button
                type="button"
                onClick={handleSaveApiKey}
                className="px-4 py-2 text-xs font-semibold text-white bg-red hover:bg-red-dark rounded-xl transition-colors shadow-sm"
              >
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
