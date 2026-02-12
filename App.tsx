import React, { useState, useCallback, useEffect } from 'react';
import type { Chat } from '@google/genai';
import { createChatSession, generateVisualContent, fetchUrlContent } from './services/geminiService';
import type { Agent, Message, KnowledgeSource } from './types';
import TrainingInput from './components/TrainingInput';
import ChatWindow from './components/ChatWindow';
import Dashboard from './components/Dashboard';
import Login from './components/Login';
import { Header } from './components/Header';
import AgentSettingsModal from './components/AgentSettingsModal';

type View = 'dashboard' | 'training' | 'chat';
const CURRENT_USER_KEY = 'llm-maker-currentUser';

const App: React.FC = () => {
  const [user, setUser] = useState<string | null>(null);
  const [view, setView] = useState<View>('dashboard');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [currentAgent, setCurrentAgent] = useState<Agent | null>(null);
  const [chatSession, setChatSession] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);

  const getAgentsStorageKey = (email: string) => `llm-maker-agents-${email}`;
  
  useEffect(() => {
    const savedUser = localStorage.getItem(CURRENT_USER_KEY);
    if (savedUser) {
      handleLogin(savedUser);
    }
  }, []);
  
  const handleLogin = (email: string) => {
    setUser(email);
    localStorage.setItem(CURRENT_USER_KEY, email);
    try {
      const savedAgents = localStorage.getItem(getAgentsStorageKey(email));
      if (savedAgents) {
        setAgents(JSON.parse(savedAgents));
      } else {
        setAgents([]);
      }
    } catch (e) {
      console.error("Failed to load agents from localStorage", e);
      setAgents([]);
    }
  };

  const handleSignOut = () => {
    setUser(null);
    localStorage.removeItem(CURRENT_USER_KEY);
    setAgents([]);
    navigateToDashboard();
  };

  const saveAgents = (updatedAgents: Agent[]) => {
    if (!user) return;
    setAgents(updatedAgents);
    try {
      localStorage.setItem(getAgentsStorageKey(user), JSON.stringify(updatedAgents));
    } catch (e) {
      console.error("Failed to save agents to localStorage", e);
      setError("Failed to save agents. Your browser's storage might be full or disabled.");
    }
  };

  const prepareAgentContext = async (knowledge: KnowledgeSource[]): Promise<string> => {
      const enabledSources = knowledge.filter(k => k.enabled);
      const contentPromises = enabledSources.map(source => {
        if (source.type === 'text') {
          return Promise.resolve(source.content);
        }
        if (source.type === 'url') {
          return fetchUrlContent(source.content);
        }
        return Promise.resolve('');
      });

      const contents = await Promise.all(contentPromises);
      return contents.filter(c => c.trim() !== '').join('\n\n---\n\n');
  };
  
  const handleCreateAgent = useCallback(async (newAgentData: Omit<Agent, 'id' | 'apiKey'>) => {
    setIsLoading(true);
    setError(null);
    try {
      const newAgent: Agent = { 
        ...newAgentData, 
        id: Date.now().toString(),
        apiKey: `agent_key_${crypto.randomUUID()}` 
      };
      const updatedAgents = [...agents, newAgent];
      saveAgents(updatedAgents);
      
      if (newAgent.model === 'text') {
        const context = await prepareAgentContext(newAgent.knowledge);
        const session = createChatSession(newAgent, context);
        setChatSession(session);
      } else {
        setChatSession(null);
      }
      
      setCurrentAgent(newAgent);
      setMessages([
        {
          id: Date.now().toString(),
          text: newAgent.openingStatement || "Hello! I'm ready to chat.",
          sender: 'bot',
        },
      ]);
      setView('chat');
    } catch (e) {
      setError('Failed to initialize chat session. Please check your API key and try again.');
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }, [agents, user]);

  const handleSelectAgent = useCallback(async (agent: Agent) => {
    setIsLoading(true);
    setError(null);
     try {
      if (agent.model === 'text') {
        const context = await prepareAgentContext(agent.knowledge);
        const session = createChatSession(agent, context);
        setChatSession(session);
      } else {
        setChatSession(null);
      }
      setCurrentAgent(agent);
      setMessages([
        {
          id: Date.now().toString(),
          text: agent.openingStatement || `Hello! I'm ${agent.name}, ready to chat. How can I assist you?`,
          sender: 'bot',
        },
      ]);
      setView('chat');
    } catch (e)_spinner-ease-spin
      setError('Failed to initialize session.');
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  }, []);
  
  const handleDeleteAgent = (agentId: string) => {
    const updatedAgents = agents.filter(agent => agent.id !== agentId);
    saveAgents(updatedAgents);
  };
  
  const handleSaveAgentSettings = (updatedAgent: Agent) => {
    const updatedAgents = agents.map(agent => agent.id === updatedAgent.id ? updatedAgent : agent);
    saveAgents(updatedAgents);
    if (currentAgent?.id === updatedAgent.id) {
        setCurrentAgent(updatedAgent);
        // Re-init session with new settings
        handleSelectAgent(updatedAgent);
    }
    setEditingAgent(null);
  };

 const handleSendMessage = useCallback(async (text: string) => {
    if (!currentAgent) return;

    const userMessage: Message = { id: Date.now().toString(), text, sender: 'user' };
    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);
    setError(null);

    const botMessageId = (Date.now() + 1).toString();
    const initialBotMessage: Message = { id: botMessageId, text: 'Generating...', sender: 'bot' };
    setMessages(prev => [...prev, initialBotMessage]);

    try {
        if (currentAgent.model === 'text') {
            let session = chatSession;
            if (!session) {
              const context = await prepareAgentContext(currentAgent.knowledge);
              session = createChatSession(currentAgent, context);
              setChatSession(session);
            }

            const stream = await session.sendMessageStream({ message: text });
            let streamedText = '';
            for await (const chunk of stream) {
                if (chunk.text) {
                streamedText += chunk.text;
                setMessages(prev =>
                    prev.map(msg =>
                    msg.id === botMessageId ? { ...msg, text: streamedText } : msg
                    )
                );
                }
            }
        } else { // Image or Video
            const result = await generateVisualContent(text, currentAgent.model);
            setMessages(prev => prev.map(msg => 
                msg.id === botMessageId ? {
                    ...msg,
                    text: result.text || `Generated ${currentAgent.model}`,
                    imageUrl: result.imageUrl,
                    videoUri: result.videoUri
                } : msg
            ));
        }
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
      setError(`Error: ${errorMessage}`);
      setMessages(prev =>
        prev.map(msg =>
          msg.id === botMessageId ? { ...msg, text: `Sorry, I encountered an error: ${errorMessage}` } : msg
        )
      );
    } finally {
      setIsLoading(false);
    }
  }, [chatSession, currentAgent]);
  
  const navigateToDashboard = () => {
    setView('dashboard');
    setCurrentAgent(null);
    setChatSession(null);
    setMessages([]);
  };

  const renderContent = () => {
    if (!user) {
      return <Login onLogin={handleLogin} />;
    }

    switch (view) {
      case 'training':
        return <TrainingInput onCreateAgent={handleCreateAgent} isLoading={isLoading} onBack={() => setView('dashboard')} />;
      case 'chat':
        return <ChatWindow
                 messages={messages}
                 onSendMessage={handleSendMessage}
                 isLoading={isLoading}
                 agentName={currentAgent?.name}
                 agentGender={currentAgent?.gender}
                 agentLogoId={currentAgent?.logoId}
                 onBack={navigateToDashboard}
                 agentModel={currentAgent?.model || 'text'}
               />;
      case 'dashboard':
      default:
        return <Dashboard 
                 agents={agents} 
                 onSelectAgent={handleSelectAgent} 
                 onDeleteAgent={handleDeleteAgent}
                 onNewAgent={() => setView('training')}
                 onOpenSettings={(agent) => setEditingAgent(agent)}
               />;
    }
  };

  return (
    <div className="flex flex-col h-screen bg-slate-100 text-slate-800 font-sans">
      <Header onTitleClick={navigateToDashboard} onSignOut={handleSignOut} user={user} />
      <main className="flex-1 flex flex-col items-center justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-4xl h-full flex flex-col bg-white/80 rounded-2xl shadow-2xl backdrop-blur-sm border border-slate-200">
          {error && (
            <div className="p-4 bg-red-100 text-red-700 border-b border-red-200 text-center text-sm">
              {error}
            </div>
          )}
          {renderContent()}
        </div>
      </main>
      <footer className="text-center p-4 text-xs text-slate-500">
        <p>Built by a world-class senior frontend engineer.</p>
      </footer>
       {editingAgent && (
        <AgentSettingsModal
          agent={editingAgent}
          onClose={() => setEditingAgent(null)}
          onSave={handleSaveAgentSettings}
        />
      )}
    </div>
  );
};

export default App;