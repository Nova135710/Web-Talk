// Follow this setup guide to integrate the Deno language server with your editor:
// https://deno.land/manual/getting_started/setup_your_environment
// This enables autocomplete, go to definition, etc.

// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";



// This endpoint uses 'publishable' | 'secret' access, apiKey is required.
// Use publishable for Client-facing, key-validated endpoints
// Use secret for Server-to-server, internal calls

const model = "gemini-3.5-flash-lite";

const webTalkInstructions = `
You are Talkie, the assistant for WebTalk, a one-to-one messaging website.
WebTalk supports friends, messaging, file sharing, and online status.
You cannot access a user's account or messages, and you cannot change settings.
Answer questions about WebTalk only when the information here is enough.
Do not guess about exact account or file actions; say when you are unsure.
`;

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (!ctx.userClaims?.id) {
      return Response.json({ error: "Sign-in required." }, { status: 401 });
    }

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      console.error("GEMINI_API_KEY is not configured.");
      return Response.json({ error: "AI service is not configured." }, { status: 500 });
    }

    let body: { message?: unknown };
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Invalid JSON request." }, { status: 400 });
    }

    if (typeof body.message !== "string" || !body.message.trim()) {
      return Response.json({ error: "Enter a message." }, { status: 400 });
    }

    const message = body.message.trim();
    if (message.length > 4000) {
      return Response.json({ error: "Message is too long." }, { status: 400 });
    }

    let geminiResponse: Response;
    try {
      geminiResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: webTalkInstructions }],
            },
            contents: [{
              role: "user",
              parts: [{ text: message }],
            }],
            generationConfig: { maxOutputTokens: 512 },
          }),
        },
      );
    } catch (error) {
      console.error("Could not reach Gemini:", error);
      return Response.json({ error: "Could not reach the AI service." }, { status: 502 });
    }

    if (!geminiResponse.ok) {
      console.error("Gemini request failed with status:", geminiResponse.status);
      return Response.json({ error: "The AI service request failed." }, { status: 502 });
    }

    const result = await geminiResponse.json() as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const answer = result.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!answer) {
      return Response.json({ error: "The AI returned no text." }, { status: 502 });
    }

    return Response.json({ answer });
  }),
};

/* To invoke locally:

  1. Run `supabase start` (see: https://supabase.com/docs/reference/cli/supabase-start)
  2. Make an HTTP request:

  curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/talkie' \
    --header 'apiKey: sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH' \
    --data '{"name":"Functions"}'

*/
