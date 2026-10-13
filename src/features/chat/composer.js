import { state } from "../../state/appState.js";
import { showPopUp } from "../../ui/popup.js";
import { isUserActive } from "../../api/profiles.js";
import { createTextMessage } from "../../api/messages.js";

export async function sendMessage() {
    const userMessage = document.getElementById("user-message");
    if (!userMessage) return;

    if (!state.currentChatUuid || !(await isUserActive(state.currentChatUuid))) {
        showPopUp("This user account is currently deactivated, Cannot send message or files");
        return;
    }

    const text = userMessage.value.trim();
    if (text.length > 0) {
        userMessage.value = "";
        userMessage.blur();
        userMessage.focus();

        const { error } = await createTextMessage({
            sender_id: state.currentUuid,
            receiver_id: state.currentChatUuid,
            conversation_id: state.currentConversationUuid,
            message: text,
            type: "text",
        });

        if (error) {
            console.error("Failed to send message: ", error.message);
            showPopUp("Message failed to send.");
        }
    } else {
        showPopUp("Please Enter a message");
    }
}

export function initComposer() {
    const btnSend = document.getElementById("btn-send-message");
    const userMessage = document.getElementById("user-message");
    const isMobileDevice = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    if (btnSend) {
        btnSend.addEventListener("click", (event) => {
            event.preventDefault();
            sendMessage();
        });
    }

    if (userMessage) {
        userMessage.addEventListener("keydown", (event) => {
            if (!isMobileDevice && event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
            }
        });
    }
}
