import { create } from "zustand";
import { authAPI, UserInfo } from "../api/auth";
import { useChatStore } from "./chatStore";

interface AuthState {
  user: UserInfo | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  loading: boolean;

  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => void;
  fetchUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: !!localStorage.getItem("access_token"),
  isAdmin: false,
  loading: false,

  login: async (username: string, password: string) => {
    set({ loading: true });
    // Reset chat store to prevent cross-user data leak
    useChatStore.getState().reset();
    try {
      const res = await authAPI.login({ username, password });
      const { access_token, refresh_token } = res.data;
      localStorage.setItem("access_token", access_token);
      localStorage.setItem("refresh_token", refresh_token);

      const userRes = await authAPI.getMe();
      const user = userRes.data;
      localStorage.setItem("user", JSON.stringify(user));

      set({
        user,
        isAuthenticated: true,
        isAdmin: user.role === "admin",
        loading: false,
      });
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },

  register: async (username: string, password: string) => {
    set({ loading: true });
    try {
      await authAPI.register({ username, password });
      set({ loading: false });
    } catch (error) {
      set({ loading: false });
      throw error;
    }
  },

  logout: () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    // Reset chat store to prevent next user from seeing old data
    useChatStore.getState().reset();
    set({ user: null, isAuthenticated: false, isAdmin: false });
  },

  fetchUser: async () => {
    try {
      const res = await authAPI.getMe();
      const user = res.data;
      localStorage.setItem("user", JSON.stringify(user));
      set({
        user,
        isAuthenticated: true,
        isAdmin: user.role === "admin",
      });
    } catch {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("user");
      useChatStore.getState().reset();
      set({ user: null, isAuthenticated: false, isAdmin: false });
    }
  },
}));
