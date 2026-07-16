import client from "./client";

export interface ConversationItem {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface ConversationListResponse {
  conversations: ConversationItem[];
  total: number;
}

export interface Citation {
  doc_name: string;
  chunk_text: string;
  page: number | null;
  score: number;
}

export interface MessageItem {
  id: number;
  conversation_id: number;
  role: string;
  content: string;
  citations: Citation[] | null;
  feedback: string | null;
  created_at: string;
}

export interface MessageListResponse {
  messages: MessageItem[];
  total: number;
}

export const conversationAPI = {
  list: () =>
    client.get<ConversationListResponse>("/api/conversations"),

  create: (title?: string) =>
    client.post("/api/conversations", title ? { title } : {}),

  update: (id: number, title: string) =>
    client.put(`/api/conversations/${id}`, { title }),

  delete: (id: number) =>
    client.delete(`/api/conversations/${id}`),

  getMessages: (id: number) =>
    client.get<MessageListResponse>(`/api/conversations/${id}/messages`),
};
