import { create } from "zustand";
import { ConversationItem, conversationAPI, MessageItem } from "../api/conversation";

interface ChatState {
  conversations: ConversationItem[];
  currentConversationId: number | null;
  messages: MessageItem[];
  streaming: boolean;
  streamingContent: string;
  streamingCitations: any[];

  loadConversations: () => Promise<void>;
  setCurrentConversation: (id: number | null) => void;
  loadMessages: (convId: number) => Promise<void>;
  addMessage: (msg: MessageItem) => void;
  setStreaming: (v: boolean) => void;
  appendStreamToken: (token: string) => void;
  setStreamCitations: (citations: any[]) => void;
  clearStreaming: () => void;
  createConversation: () => Promise<number>;
  deleteConversation: (id: number) => Promise<void>;
  renameConversation: (id: number, title: string) => Promise<void>;
  reset: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  currentConversationId: null,
  messages: [],
  streaming: false,
  streamingContent: "",
  streamingCitations: [],

  loadConversations: async () => {
    try {
      const res = await conversationAPI.list();
      set({ conversations: res.data.conversations });
    } catch (error) {
      console.error("Failed to load conversations:", error);
    }
  },

  setCurrentConversation: (id: number | null) => {
    set({ currentConversationId: id, messages: [], streamingContent: "", streamingCitations: [] });
    if (id) {
      get().loadMessages(id);
    }
  },

  loadMessages: async (convId: number) => {
    try {
      const res = await conversationAPI.getMessages(convId);
      set({ messages: res.data.messages });
    } catch (error) {
      console.error("Failed to load messages:", error);
    }
  },

  addMessage: (msg: MessageItem) => {
    set((state) => ({ messages: [...state.messages, msg] }));
  },

  setStreaming: (v: boolean) => set({ streaming: v }),

  appendStreamToken: (token: string) => {
    set((state) => ({ streamingContent: state.streamingContent + token }));
  },

  setStreamCitations: (citations: any[]) => {
    set({ streamingCitations: citations });
  },

  clearStreaming: () => {
    set({ streamingContent: "", streamingCitations: [] });
  },

  createConversation: async () => {
    const res = await conversationAPI.create();
    const newConv = res.data;
    set((state) => ({
      conversations: [newConv, ...state.conversations],
      currentConversationId: newConv.id,
      messages: [],
    }));
    return newConv.id;
  },

  deleteConversation: async (id: number) => {
    await conversationAPI.delete(id);
    set((state) => {
      const conversations = state.conversations.filter((c) => c.id !== id);
      const currentConversationId =
        state.currentConversationId === id ? null : state.currentConversationId;
      return { conversations, currentConversationId, messages: currentConversationId === null ? [] : state.messages };
    });
  },

  renameConversation: async (id: number, title: string) => {
    await conversationAPI.update(id, title);
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === id ? { ...c, title } : c
      ),
    }));
  },

  reset: () => {
    set({
      conversations: [],
      currentConversationId: null,
      messages: [],
      streaming: false,
      streamingContent: "",
      streamingCitations: [],
    });
  },
}));
