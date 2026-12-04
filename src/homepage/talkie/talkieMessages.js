import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";
import { showPopUp } from "../ui/popUp.js";

export function appendTalkieMessage(msg) {
    const container = document.getElementById("message-container");

    if (!container || !msg) return;

    const id = String(msg.id);
    const alreadyRendered = [...container.querySelectorAll("[data-message-id]")].some((element) => element.dataset.messageId === id);

    if (alreadyRendered) return;

    const isUser = msg.role === "user";

    // the same rendering on the regular chat
    const row = document.createElement("div");
    row.dataset.messageId = id;
    row.classList.add(
        "d-flex",
        "flex-column",
        isUser ? "align-items-end" : "align-items-start",
        "mb-3",
        "msg-container"
    );

    const time = document.createElement("p");
    time.classList.add("mb-0", "text-nowrap", "time-hover");
    time.style.color = "#a6abb1";
    time.style.fontSize = "13px";
    time.textContent = new Intl.DateTimeFormat(navigator.language || "en-PH", {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(new Date(msg.created_at));

    const bubble = document.createElement("p");
    bubble.classList.add("mb-0", "p-2", isUser ? "bg-primary" : "some-class");
    bubble.style.borderRadius = "5px";
    bubble.style.whiteSpace = "pre-wrap";
    bubble.style.wordBreak = "break-word";
    bubble.style.maxWidth = "90%";
    bubble.textContent = msg.message ?? "";

    if (!isUser) bubble.style.backgroundColor = "#4d4d4d";

    row.append(time, bubble);
    container.append(row);
    container.scrollTop = container.scrollHeight;
}

export async function loadTalkieMessages(expectedNavigationVersion) {
    if (!appState.currentUuid) return;

    const { data: messages, error } = await supabaseClient
        .from("talkie_messages")
        .select("id, created_at, user_id, role, message")
        .eq("user_id", appState.currentUuid)
        .order("created_at", { ascending: true });

    if (error) {
        console.error("Failed to load Talkie history:", error.message);
        showPopUp("Failed to load Talkie history.");
        return;
    }

    if (
        appState.currentConversationUuid !== "talkie-ai-assistant" ||
        appState.navigationVersion !== expectedNavigationVersion
    ) {
        return;
    }

    // The button starts disabled in the HTML, so set its state for both empty and saved history.
    toggleResetBtn(messages.length === 0);

    const container = document.getElementById("message-container");
    if (!container) {
        return
    };

    // the actual for loop that starts loading each messages
    const fragment = document.createDocumentFragment();
    for (const msg of messages) {
        const temporaryContainer = document.createElement("div");
        appendTalkieMessageToContainer(temporaryContainer, msg);
        fragment.append(...temporaryContainer.childNodes);
    }

    container.replaceChildren(fragment);
    container.scrollTop = container.scrollHeight;
}

export function toggleResetBtn(bool) {
    const btnResetChat = document.getElementById("btn-reset-talkie-chat");
    if (btnResetChat) btnResetChat.disabled = bool;
}

function appendTalkieMessageToContainer(container, msg) {
    const isUser = msg.role === "user";

    const row = document.createElement("div");
    row.dataset.messageId = String(msg.id);
    row.classList.add(
        "d-flex",
        "flex-column",
        isUser ? "align-items-end" : "align-items-start",
        "mb-3",
        "msg-container"
    );

    const time = document.createElement("p");
    time.classList.add("mb-0", "text-nowrap", "time-hover");
    time.style.color = "#a6abb1";
    time.style.fontSize = "13px";
    time.textContent = new Intl.DateTimeFormat(navigator.language || "en-PH", {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(new Date(msg.created_at));

    const bubble = document.createElement("p");
    bubble.classList.add("mb-0", "p-2", isUser ? "bg-primary" : "some-class");
    bubble.style.borderRadius = "5px";
    bubble.style.whiteSpace = "pre-wrap";
    bubble.style.wordBreak = "break-word";
    bubble.style.maxWidth = "90%";
    bubble.textContent = msg.message ?? "";

    if (!isUser) bubble.style.backgroundColor = "#4d4d4d";

    row.append(time, bubble);
    container.append(row);
}

const resetBtn = document.getElementById("btn-reset-talkie-chat");

if (resetBtn) {
    resetBtn.addEventListener("click", async () => {
        if (appState.currentConversationUuid !== "talkie-ai-assistant") return;

        if (!appState.isMessageSentDone) {
            showPopUp("Wait for Talkie to finish responding before resetting.");
            return;
        }

        if (!appState.currentUuid) {
            showPopUp("Sign in again before resetting Talkie history.");
            return;
        }

        if (!confirm("Are you sure you want to reset your Talkie conversation?")) return;

        const requestNavigationVersion = appState.navigationVersion;
        resetBtn.disabled = true;

        try {
            const { error } = await supabaseClient
                .from("talkie_messages")
                .delete()
                .eq("user_id", appState.currentUuid);

            if (error) {
                console.error("Failed to reset Talkie history:", error.message);
                showPopUp("Failed to reset Talkie history. Please try again.");
                resetBtn.disabled = false;
                return;
            }

            if (
                appState.currentConversationUuid === "talkie-ai-assistant" &&
                appState.navigationVersion === requestNavigationVersion
            ) {
                const container = document.getElementById("message-container");
                if (container) container.replaceChildren();
                toggleResetBtn(true);
            }

            showPopUp("Talkie history reset.");
        } catch (error) {
            console.error("Could not reset Talkie history:", error);
            showPopUp("Could not reset Talkie history. Please try again.");
            resetBtn.disabled = false;
        }
    });
}