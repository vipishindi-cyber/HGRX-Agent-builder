export type ModelType = 'text' | 'image' | 'video';
export type KnowledgeSourceType = 'text' | 'url';

export interface KnowledgeSource {
  id: string;
  type: KnowledgeSourceType;
  content: string;
  enabled: boolean;
}

export interface Message {
  id: string;
  text: string;
  sender: 'user' | 'bot';
  imageUrl?: string;
  videoUri?: string;
}

export type AgentGender = 'male' | 'female';

export interface Agent {
  id:string;
  name: string;
  knowledge: KnowledgeSource[];
  systemPrompt: string;
  openingStatement: string;
  imageBase64?: string;
  imageMimeType?: string;
  useThinkingMode: boolean;
  maxTokens?: number;
  apiKey: string;
  temperature?: number;
  topP?: number;
  topK?: number;
  model: ModelType;
  gender: AgentGender;
  logoId: number;
}