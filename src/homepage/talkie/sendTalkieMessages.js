import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";
import { showPopUp } from "../ui/popUp.js";
import { appendTalkieMessage, toggleResetBtn } from "./talkieMessages.js";


export async function sendTalkieMessage() {

    // validations
    if (!appState.isMessageSentDone) {
        return;
    }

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

    if (!appState.currentConversationUuid) {
        showPopUp("No chat is selected");
        return;
    }

    appState.isMessageSentDone = false;
    sentButton.disabled = true;
    try {
        // roles are user and assistant
        const { data,error } = await supabaseClient
            .from('talkie_messages')
            .insert([
                {
                    user_id: appState.currentUuid,
                    role: "user",
                    message: actualMessage,
                },
            ])
            .select()

        if (error) {
            console.error("Failed to send talkie message: ", error.message);
            showPopUp("Message failed to send.");
            return;
        }

        if (data?.[0]) {
            appendTalkieMessage(data[0]);
            toggleResetBtn(false);
        }

        userMessage.value = "";
        userMessage.blur();
        userMessage.focus();
    } finally {
        appState.isMessageSentDone = true;
        sentButton.disabled = false;
    }
}