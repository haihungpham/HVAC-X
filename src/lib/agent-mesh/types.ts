export type AgentId = 
  | 'orchestrator' 
  | 'domain_setup' 
  | 'candidate_gen' 
  | 'prediction_engine' 
  | 'ranking_agent' 
  | 'report_agent'
  | 'eox_agent';

export interface MessagePacket {
  id: string;
  timestamp: string; // ISO String
  sender: AgentId;
  receiver: AgentId;
  type: string;
  payload: unknown; // Must be JSON-serializable
}

export type AgentStatus = 'idle' | 'processing' | 'completed' | 'error';

export interface AgentState {
  id: AgentId;
  name: string;
  description: string;
  status: AgentStatus;
  currentTask?: string;
}

export interface MeshState {
  agents: Record<AgentId, AgentState>;
  messages: MessagePacket[];
  isOptimizing: boolean;
  activeMessageId: string | null;
  elapsedTime?: number;
  agentDurations?: Record<string, number>;
  eoxResult?: unknown; // To store EOXReasoningResult
}
