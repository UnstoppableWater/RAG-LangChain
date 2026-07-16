import client from "./client";

export interface DocumentItem {
  id: number;
  filename: string;
  file_type: string;
  file_size: number;
  category: string | null;
  chunk_count: number;
  status: string;
  error_message: string | null;
  uploaded_by: number;
  uploader_name: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentListResponse {
  documents: DocumentItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface KnowledgeStats {
  total_documents: number;
  total_chunks: number;
  documents_by_status: Record<string, number>;
  documents_by_category: Record<string, number>;
  last_updated: string | null;
}

export const knowledgeAPI = {
  upload: (file: File, category?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    if (category) {
      formData.append("category", category);
    }
    return client.post("/api/knowledge/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  getDocuments: (params?: {
    page?: number;
    page_size?: number;
    category?: string;
    status?: string;
    keyword?: string;
    uploader?: string;
    date_from?: string;
    date_to?: string;
  }) => client.get<DocumentListResponse>("/api/knowledge/documents", { params }),

  deleteDocument: (id: number) =>
    client.delete(`/api/knowledge/documents/${id}`),

  updateDocument: (id: number, category: string) => {
    const formData = new FormData();
    formData.append("category", category);
    return client.put(`/api/knowledge/documents/${id}`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  getStats: () =>
    client.get<KnowledgeStats>("/api/knowledge/stats"),
};
