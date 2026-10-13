import { state } from "../../state/appState.js";
import { showPopUp } from "../../ui/popup.js";
import { 
    listMessages, 
    createSignedUrls, 
    getMessageForDeletion, 
    deleteMessage, 
    deleteChatFile 
} from "../../api/messages.js";
import {
    renderText,
    renderImage,
    renderFile,
    renderVideo,
    renderAudio,
    renderFallback
} from "./messageRenderers.js";

export function scrollMessageContainerToBottom(messageContainer) {
    if (!messageContainer) return;
    requestAnimationFrame(() => {
        messageContainer.scrollTop = messageContainer.scrollHeight;
        requestAnimationFrame(() => {
            messageContainer.scrollTop = messageContainer.scrollHeight;
        });
    });
}

export async function deleteFileFromBucket(storagePath, fallbackFileName) {
    const pathToDelete = storagePath || (fallbackFileName ? `uploads/${fallbackFileName}` : null);
    if (!pathToDelete) {
        console.error("Error Deleting From Bucket: missing storage path");
        return;
    }
    const { error } = await deleteChatFile(pathToDelete);
    if (error) console.error("Error Deleting From Bucket:", error.message);
}

export function addLongPressListener(element) {
    let pressTimer;
    const startPress = () => {
        pressTimer = window.setTimeout(async () => {
            const messageId = element.dataset.messageId;
            const confirmDelete = confirm("Delete your selected message?");
            if (confirmDelete) {
                const { data: messageData, error } = await getMessageForDeletion(messageId);
                if (error || !messageData) {
                    console.error("Error loading message:", error?.message || "Message not found");
                    showPopUp("Failed to delete message.");
                    return;
                }
                if (messageData.type !== "text") {
                    await deleteFileFromBucket(messageData.storage_path, messageData.file_name);
                }
                const { error: deleteError } = await deleteMessage(messageId, state.currentUuid);
                if (deleteError) {
                    console.error("Error deleting message row:", deleteError.message);
                    showPopUp("Failed to delete message.");
                } else {
                    element.remove();
                    showPopUp("Message Successfully deleted");
                }
            }
        }, 1500);
    };

    const cancelPress = () => clearTimeout(pressTimer);
    element.addEventListener("mousedown", startPress);
    element.addEventListener("mouseup", cancelPress);
    element.addEventListener("mouseleave", cancelPress);
    element.addEventListener("touchstart", startPress);
    element.addEventListener("touchend", cancelPress);
}

export async function loadMessage(expectedConversationUuid = state.currentConversationUuid, expectedNavigationVersion = state.navigationVersion) {
    if (!expectedConversationUuid) return;
    const { data: messages, error } = await listMessages(expectedConversationUuid);
    if (error) {
        console.error("failed to load messages", error.message);
        return;
    }
    if (expectedConversationUuid !== state.currentConversationUuid || expectedNavigationVersion !== state.navigationVersion) {
        return;
    }

    const messageContainer = document.getElementById("message-container");
    if (!messageContainer) return;

    const fragment = document.createDocumentFragment();
    const filePaths = (messages || []).filter((msg) => msg.type !== "text" && msg.storage_path).map((msg) => msg.storage_path);
    const signedUrlMap = {};

    if (filePaths.length > 0) {
        const { data: signedUrls, error: signedError } = await createSignedUrls(filePaths);
        if (signedError) {
            console.error("Failed to create signed URLs:", signedError.message);
        } else if (signedUrls) {
            signedUrls.forEach((item) => {
                if (item.signedUrl) signedUrlMap[item.path] = item.signedUrl;
            });
        }
    }

    (messages || []).forEach((msg) => {
        const div = document.createElement("div");
        div.dataset.messageId = msg.id;
        const isMe = msg.sender_id === state.currentUuid;
        if (isMe) addLongPressListener(div);
        div.classList.add("d-flex", "flex-column", isMe ? "align-items-end" : "align-items-start", "mb-3", "msg-container");

        const timeMessage = document.createElement("p");
        timeMessage.classList.add("mb-0", "text-nowrap", "time-hover");
        const userLocale = navigator.language || "en-PH";
        timeMessage.textContent = new Intl.DateTimeFormat(userLocale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(msg.created_at));
        timeMessage.style.color = "#a6abb1";
        timeMessage.style.fontSize = "13px";

        let renderedContent;
        const signedUrl = signedUrlMap[msg.storage_path] || "";
        const onLoaded = () => scrollMessageContainerToBottom(messageContainer);

        switch (msg.type) {
            case "text":
                renderedContent = renderText(msg, isMe, timeMessage);
                break;
            case "image":
                renderedContent = renderImage(msg, signedUrl, timeMessage, onLoaded);
                break;
            case "file":
                renderedContent = renderFile(msg, signedUrl, timeMessage);
                break;
            case "video":
                renderedContent = renderVideo(msg, signedUrl, timeMessage, onLoaded);
                break;
            case "audio":
                renderedContent = renderAudio(msg, signedUrl, timeMessage, onLoaded);
                break;
            default:
                renderedContent = renderFallback(msg, timeMessage);
        }

        while (renderedContent.firstChild) {
            div.appendChild(renderedContent.firstChild);
        }
        fragment.appendChild(div);
    });

    if (expectedConversationUuid !== state.currentConversationUuid || expectedNavigationVersion !== state.navigationVersion) {
        return;
    }
    messageContainer.replaceChildren(fragment);
    scrollMessageContainerToBottom(messageContainer);
}
