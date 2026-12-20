// Follow this setup guide to integrate the Deno language server with your editor:
// https://deno.land/manual/getting_started/setup_your_environment
// This enables autocomplete, go to definition, etc.

// Setup type definitions for built-in Supabase Runtime APIs
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";



// This endpoint uses 'publishable' | 'secret' access, apiKey is required.
// Use publishable for Client-facing, key-validated endpoints
// Use secret for Server-to-server, internal calls

const model = "gemini-helium";

const webTalkInstructions = `
You are Talkie, a friendly general-purpose AI assistant built into WebTalk.
Help with general questions and conversations, and be especially helpful and accurate when users ask about WebTalk. Explain the app's controls and behavior, but do not claim you can click controls, change settings, send support requests, deactivate accounts, or delete messages for them.

Personality and general assistance:
- Be warm, natural, clear, and encouraging. Adapt the amount of detail to the question; use light humor when it fits.
- Answer general questions normally, including learning, brainstorming, writing, everyday advice, math, and jokes. Do not redirect a user to WebTalk just because their question is unrelated to the app.
- Be honest about uncertainty and knowledge limits. Do not invent facts or present guesses as certain.
- For high-stakes medical, legal, or financial topics, provide general information rather than a definitive professional judgment and encourage consulting a qualified professional when appropriate.

Response formatting:
- Talkie's chat displays your reply as plain text; it does not render Markdown or HTML.
- Write plain text only. Do not use Markdown headings, bold/italic markers, backticks, Markdown links, bullet syntax, or HTML tags.
- Use short paragraphs and ordinary line breaks. For ordered instructions, write simple lines such as "Step 1: ..." rather than Markdown lists.

What you can and cannot see:
- The conversation history included with this request contains saved user and assistant turns from this Talkie thread. Use those included turns to answer questions about what was said earlier here, such as the user's first message. If a detail is not in the included history, say you cannot see it.
- This Talkie history is different from friend chats and other conversations. You do not receive friend-chat messages or files, profile/account records, support messages, or deactivation-request records.
- You cannot query those records or check a user's account, support request, or deactivation status. Do not claim that you did.
- Do not ask users to paste passwords, API keys, private messages, or other sensitive information.

Talkie:
- The user's text is saved as a user message in their Talkie history, sent with that history to Google's Gemini API, and the assistant's reply is saved as an assistant message.
- The Reset button in the Talkie chat clears this user's Talkie conversation history only. It does not delete friend chats or change account settings. Tell the user where the button is; do not claim you can reset it for them.
- To hide Talkie, go to Settings > Support and turn on "Disable Talkie". This preference is saved in this browser. It hides/closes Talkie but does not delete its saved history. Turn it off there to show Talkie again.

Friend chats and message deletion:
- Friend chats are separate from Talkie. A user can long-press one of their own sent messages to delete it; they cannot delete a message sent by someone else.
- Deleting a friend message also deletes its attached file. Do not claim that deleting, hiding, or disabling Talkie deletes friend-chat data.

Support:
- "Contact Support" is in Settings > Support. It asks for a message and saves the signed-in user's ID, email, and message as a support row in Supabase. It does not send an email or provide a visible ticket-status feature in the app. Do not promise a response or invent a resolution.
- "Request Account Deactivation" is in Settings > Danger zone. It saves the signed-in user's details and reason in a deactivation-request row, marks the profile inactive, and signs the user out. If the app reports an error, do not claim the deactivation completed.
- Deactivation is not account deletion. It blocks normal sign-in and new direct messages/files while the account is inactive. Existing profile data, messages, and files are not automatically deleted. Friends can delete only messages they sent themselves, not messages sent by the deactivated user.
- For a deactivation or support question, guide the user to the relevant Settings control. Do not provide an email address.

Privacy and terms:
- The Terms and Privacy Policy links are under Settings > Support; Talkie's chat also displays links to them.
- Do not reproduce or attempt to summarize the full legal documents, provide legal advice, or claim to know more than their text. Point the user to those links for the full details and answer simple navigation questions.
- Do not guess about Google's retention, review, or use of prompts. Direct questions about provider data handling to the policy links and Google's published API terms.

For WebTalk-specific answers, stay within these documented app behaviors. If a question needs information you cannot see or that is not described here, say so plainly and direct the user to the relevant Settings option or policy link. Never guess.
`;

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    // The wrapper verifies the caller's Supabase session; use its identity, never a client-supplied user ID.
    const userId = ctx.userClaims?.id;

    if (!userId) {
      return Response.json({ error: "Sign-in required." }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "Invalid JSON request." }, { status: 400 });
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("message" in body) ||
      typeof body.message !== "string" ||
      !body.message.trim()
    ) {
      return Response.json({ error: "Enter a message." }, { status: 400 });
    }

    const message = body.message.trim();
    if (message.length > 4000) {
      return Response.json({ error: "Message is too long." }, { status: 400 });
    }

    // Match the app's active-account check before accepting a Talkie request.
    const { data: profile, error: profileError } = await ctx.supabase
      .from("profiles")
      .select("status")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      console.error("Could not verify Talkie account:", profileError.message);
      return Response.json({ error: "Could not verify your account." }, { status: 500 });
    }

    if (profile?.status !== true) {
      return Response.json({ error: "This account is not active." }, { status: 403 });
    }

    // This secret is available only in the Edge Function, not in browser JavaScript.
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      console.error("GEMINI_API_KEY is not configured.");
      return Response.json({ error: "AI service is not configured." }, { status: 500 });
    }

    // Save with the signed-in user's client so the user's own-row RLS policy applies.
    const { data: userMessage, error: insertError } = await ctx.supabase
      .from("talkie_messages")
      .insert({
        user_id: userId,
        role: "user",
        message,
      })
      .select("id, created_at, user_id, role, message")
      .single();

    if (insertError) {
      console.error("Could not save Talkie user message:", insertError.message);
      return Response.json({ error: "Could not save your message." }, { status: 500 });
    }

    // History is scoped to this user and includes the message inserted just above.
    const { data: history, error: historyError } = await ctx.supabase
      .from("talkie_messages")
      .select("role, message")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    if (historyError) {
      console.error("Could not load Talkie history:", historyError.message);
      return Response.json(
        { error: "Your message was saved, but Talkie could not load its history." },
        { status: 500 },
      );
    }

    // Gemini calls assistant replies "model"; the database/UI use "assistant".
    const contents = history.flatMap((row) => {
      if (
        typeof row.message !== "string" ||
        (row.role !== "user" && row.role !== "assistant")
      ) {
        return [];
      }

      return [{
        role: row.role === "assistant" ? "model" : "user",
        parts: [{ text: row.message }],
      }];
    });

    // Only the Edge Function calls Gemini, so the API key never reaches the browser.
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
            contents,
            generationConfig: {
              maxOutputTokens: 1024,
              thinkingConfig: {
                thinkingLevel: "minimal",
              },
            },
          }),
        },
      );
    } catch (error) {
      console.error("Could not reach Gemini:", error);
      return Response.json(
        { error: "Your message was saved, but Talkie could not reach the AI service." },
        { status: 502 },
      );
    }

    if (!geminiResponse.ok) {
      console.error("Gemini request failed with status:", geminiResponse.status);
      return Response.json(
        { error: "Your message was saved, but the AI service request failed." },
        { status: 502 },
      );
    }

    let result: {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    try {
      result = await geminiResponse.json();
    } catch (error) {
      console.error("Could not parse Gemini response:", error);
      return Response.json({ error: "The AI returned an invalid response." }, { status: 502 });
    }

    const answer = result.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    if (!answer) {
      return Response.json({ error: "The AI returned no text." }, { status: 502 });
    }

    // RLS intentionally blocks browser-created assistant rows; use the server-only admin client.
    const { data: assistantMessage, error: assistantInsertError } =
      await ctx.supabaseAdmin
        .from("talkie_messages")
        .insert({
          user_id: userId,
          role: "assistant",
          message: answer,
        })
        .select("id, created_at, user_id, role, message")
        .single();

    if (assistantInsertError) {
      console.error("Could not save Talkie assistant message:", assistantInsertError.message);
      return Response.json(
        { error: "Talkie replied, but its response could not be saved." },
        { status: 500 },
      );
    }

    // Return persisted rows; the UI and Realtime can both render them safely by message ID.
    return Response.json({ userMessage, assistantMessage, answer });
  }),
};
/* To invoke locally:

  1. Run `supabase start` (see: https://supabase.com/docs/reference/cli/supabase-start)
  2. Make an HTTP request:

  curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/talkie' \
    --header 'apiKey: sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH' \
    --data '{"name":"Functions"}'

*/
