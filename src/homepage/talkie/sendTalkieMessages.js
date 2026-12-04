import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";
import { showPopUp } from "../ui/popUp.js";
import { appendTalkieMessage, toggleResetBtn } from "./talkieMessages.js";


export async function sendTalkieMessage() {
    // Sending is shared with friend-chat sends, so keep the app-wide lock.
    if (!appState.isMessageSentDone) return;

    const userMessage = document.getElementById("user-message");
    const sentButton = document.getElementById("btn-send-message");

    if (!userMessage || !sentButton) {
        console.error("Message input or send button not found.");
        return;
    }

    const actualMessage = userMessage.value.trim();

    if (!actualMessage) {
        showPopUp("Please enter a message");
        return;
    }

    if (appState.currentConversationUuid !== "talkie-ai-assistant") {
        showPopUp("Open Talkie before sending a message.");
        return;
    }

    // A slow AI reply must not be rendered into a chat opened after this request began.
    const requestNavigationVersion = appState.navigationVersion;

    appState.isMessageSentDone = false;
    sentButton.disabled = true;

    try {
        // The Supabase client attaches the signed-in user's session to this Edge Function call.
        const { data, error } = await supabaseClient.functions.invoke("talkie", {
            body: { message: actualMessage },
        });

        if (error) {
            console.error("Talkie function failed:", error);
            showPopUp("Talkie could not finish replying. Your message may be saved; check the chat before retrying.");
            return;
        }

        if (!data?.userMessage || !data?.assistantMessage) {
            console.error("Talkie returned an incomplete response:", data);
            showPopUp("Talkie returned an incomplete response. Check the chat history.");
            return;
        }

        const stillOnTalkie =
            appState.currentConversationUuid === "talkie-ai-assistant" &&
            appState.navigationVersion === requestNavigationVersion;

        if (stillOnTalkie) {
            // These are the saved database rows; ID-based rendering deduplicates Realtime events.
            appendTalkieMessage(data.userMessage);
            appendTalkieMessage(data.assistantMessage);
            toggleResetBtn(false);

            // Don't erase text the user may have typed while the request was in flight.
            if (userMessage.value.trim() === actualMessage) {
                userMessage.value = "";
                userMessage.blur();
                userMessage.focus();
            }
        }
    } catch (error) {
        console.error("Unexpected Talkie send failure:", error);
        showPopUp("Could not send your message to Talkie.");
    } finally {
        // Always release the lock, including on function or network errors.
        appState.isMessageSentDone = true;
        sentButton.disabled = false;
    }
}