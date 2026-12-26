import { authClient } from "./authClient";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://apnimotionstudiobackend.onrender.com/api"
).replace(/\/+$/, "");

export type TicketCategory = "general" | "technical" | "billing" | "bug_report" | "feature_request";
export type SupportTicket = {
  id: string;
  subject: string;
  category: TicketCategory;
  message: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  createdAt: string;
  updatedAt: string;
};

type ApiResponse<T> = { success: boolean; message?: string } & T;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;
  if (!token) throw new Error("Your session has expired. Please log in again.");
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
    credentials: "include",
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || `Request failed with status ${response.status}`);
  }
  return result as T;
}

export const supportApi = {
  async listTickets(): Promise<SupportTicket[]> {
    const result = await request<ApiResponse<{ tickets: SupportTicket[] }>>("/support/tickets");
    return result.tickets;
  },
  async createTicket(payload: Pick<SupportTicket, "subject" | "category" | "message">): Promise<SupportTicket> {
    const result = await request<ApiResponse<{ ticket: SupportTicket }>>("/support/tickets", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return result.ticket;
  },
};
