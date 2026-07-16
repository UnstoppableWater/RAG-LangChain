import client from "./client";

export interface LoginParams {
  username: string;
  password: string;
}

export interface RegisterParams {
  username: string;
  password: string;
}

export interface ChangePasswordParams {
  old_password: string;
  new_password: string;
}

export interface UserInfo {
  id: number;
  username: string;
  nickname: string;
  role: string;
  created_at: string;
}

export const authAPI = {
  login: (params: LoginParams) =>
    client.post("/api/auth/login", params),

  register: (params: RegisterParams) =>
    client.post("/api/auth/register", params),

  refresh: (refresh_token: string) =>
    client.post("/api/auth/refresh", { refresh_token }),

  changePassword: (params: ChangePasswordParams) =>
    client.put("/api/auth/password", params),

  getMe: () =>
    client.get<UserInfo>("/api/auth/me"),
};
