import { createClient } from "@/lib/supabase/client";

export type RivalMapCitation = {
  citation: string;
  title: string | null;
  source_table: string | null;
  source_record_id: string | null;
  competitor_id: string | null;
  source_name: string | null;
  url: string | null;
  published_at: string | null;
  pillar_slugs: string[];
  score: number;
  excerpt: string;
  metadata: Record<string, unknown>;
};

export type RivalMapChatResponse = {
  conversation_id: string;
  message_id: string;
  answer: string;
  answer_mode: "evidence" | "general" | "mixed";
  citations: RivalMapCitation[];
  usage?: {
    input_tokens?: number | null;
    output_tokens?: number | null;
  };
};

type ChatRequest = {
  message: string;
  conversation_id?: string | null;
  competitor_ids?: string[];
  pillar_slugs?: string[];
};

function getApiBaseUrl(): string {
  const value = process.env.NEXT_PUBLIC_RIVALMAP_AI_API_URL?.trim();
  if (!value) {
    throw new Error("RivalMap AI is not connected yet. Set NEXT_PUBLIC_RIVALMAP_AI_API_URL in the frontend environment.");
  }
  return value.replace(/\/+$/, "");
}

export async function sendRivalMapChat(
  body: ChatRequest,
): Promise<RivalMapChatResponse> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error("Your RivalMap session could not be checked. Please sign in again.");
  }
  const token = data.session?.access_token;
  if (!token) {
    throw new Error("Please sign in to RivalMap before using Executive Copilot.");
  }

  let response: Response;
  try {
    response = await fetch(\`\${getApiBaseUrl()}/ai/chat\`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: \`Bearer \${token}\`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("RivalMap AI could not be reached. Check the backend URL and network connection.");
  }

  const payload = await response.json().catch(() => ({})) as {
    detail?: unknown;
    answer?: string;
  };
  if (!response.ok) {
    const detail = typeof payload.detail === "string"
      ? payload.detail
      : response.status === 401
        ? "Your session has expired. Please sign in again."
        : \`RivalMap AI returned an error (\${response.status}).\`;
    throw new Error(detail);
  }
  if (!payload.answer || typeof payload.answer !== "string") {
    throw new Error("RivalMap AI returned an invalid response.");
  }
  return payload as RivalMapChatResponse;
}
