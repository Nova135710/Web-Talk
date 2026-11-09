import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";
import { showPopUp } from "../ui/popUp.js";

// check if the currently chatting user is active if not it acts as safety guard to disable chat or send file on the chat
export async function isUserActive(userId) {
    const { data: profile, error } = await supabaseClient
        .from("profiles")
        .select("status")
        .eq("id", userId)
        .maybeSingle();

    if (error || !profile) {
        return false;
    }

    return profile.status === true;
}

// when user clicks sends 
export async function sendMessage() {
    if (!appState.isMessageSentDone) {
        return;
    }

    if (!appState.currentChatUuid || !(await isUserActive(appState.currentChatUuid))) {
        showPopUp("This user account is currently deactivated, Cannot send message or files");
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

    if (!appState.currentChatUuid) {
        showPopUp("No chat is selected");
        return;
    }

    appState.isMessageSentDone = false;
    sentButton.disabled = true;
    try {
        const { error } = await supabaseClient
            .from('messages')
            .insert([
                {
                    sender_id: appState.currentUuid,
                    receiver_id: appState.currentChatUuid,
                    message: actualMessage,
                    conversation_id: appState.currentConversationUuid,
                    type: "text"
                },
            ])
            .select()

        if (error) {
            console.error("Failed to send message: ", error.message);
            showPopUp("Message failed to send.");
            return;
        }

        userMessage.value = "";
        userMessage.blur();
        userMessage.focus();
    } finally {
        appState.isMessageSentDone = true;
        sentButton.disabled = false;
    }
}


// delete long pressed selected users own message
function addLongPressListener(element) {
    let pressTimer;

    const startPress = (e) => {
        pressTimer = window.setTimeout(async () => {

            const messageId = element.dataset.messageId;
            const confirmDelete = confirm("Delete your selected message?");

            if (confirmDelete) {

                let { data: messages, error } = await supabaseClient
                    .from('messages')
                    .select('type,file_name,storage_path')
                    .eq('id', messageId)
                    .single()

                if (error || !messages) {
                    console.error("Error loading message:", error?.message || "Message not found");
                    return;
                }

                if (messages.type !== "text") {
                    await DeleteFileFromBucket(messages.storage_path, messages.file_name);
                }

                const { error: deleteError } = await supabaseClient
                    .from('messages')
                    .delete()
                    .eq('id', messageId)
                    .eq("sender_id", appState.currentUuid);

                if (deleteError) {
                    console.error("Error deleting message row:", deleteError.message);
                    return;
                } else {
                    showPopUp("Message Successfully deleted");
                    element.remove();
                }
            }
        }, 1500);
    };

    const cancelPress = () => clearTimeout(pressTimer);

    element.addEventListener('mousedown', startPress);
    element.addEventListener('mouseup', cancelPress);
    element.addEventListener('mouseleave', cancelPress);
    element.addEventListener('touchstart', startPress);
    element.addEventListener('touchend', cancelPress);
}

// delte files from the datbase itself
async function DeleteFileFromBucket(storagePath, fallbackFileName) {
    const pathToDelete = storagePath || (fallbackFileName ? `uploads/${fallbackFileName}` : null);

    if (!pathToDelete) {
        console.error("Error Deleting From Bucket: missing storage path");
        return;
    }

    const { error } = await supabaseClient
        .storage
        .from('chat_files')
        .remove([pathToDelete]);

    if (error) {
        console.error("Error Deleting From Bucket:", error.message);
    }
}

// scrolls the message to be at the bottom to view latest 
function scrollMessageContainerToBottom(messageContainer) {
    if (!messageContainer) {
        return;
    }

    requestAnimationFrame(() => {
        messageContainer.scrollTop = messageContainer.scrollHeight;

        requestAnimationFrame(() => {
            messageContainer.scrollTop = messageContainer.scrollHeight;
        });
    });
}

// the one that handles the entire loading of the actual message
export async function loadMessage(expectedConversationUuid = appState.currentConversationUuid, expectedNavigationVersion = appState.navigationVersion) {

    if (!expectedConversationUuid) {
        return;
    }

    let { data: messages, error } = await supabaseClient
        .from('messages')
        .select('id, created_at, sender_id, message, type, file_path, file_name, storage_path')
        .eq('conversation_id', expectedConversationUuid)
        .order('created_at', { ascending: true })

    if (error) {
        console.error("failed to load messages");
        return;
    } else {
        if (expectedConversationUuid !== appState.currentConversationUuid || expectedNavigationVersion !== appState.navigationVersion) {
            return;
        }

        let messageContainer = document.getElementById("message-container");
        const fragment = document.createDocumentFragment();

        const filePaths = messages
            .filter(msg => msg.type !== "text" && msg.storage_path)
            .map(msg => msg.storage_path);

        let signedUrlMap = {};

        if (filePaths.length > 0) {
            const { data: signedUrls, error: signedError } = await supabaseClient
                .storage
                .from('chat_files')
                .createSignedUrls(filePaths, 3600); // 1 hour expiration of temporary url of files

            if (signedError) {
                console.error("Failed to create signed URLs:", signedError.message);
            } else {
                signedUrls.forEach(item => {
                    if (item.signedUrl) {
                        signedUrlMap[item.path] = item.signedUrl;
                    }
                });
            }
        }

        messages.forEach((msg) => {

            const div = document.createElement("div");
            div.dataset.messageId = msg.id;

            if (msg.sender_id === appState.currentUuid) {
                addLongPressListener(div);
            }

            div.classList.add("d-flex", "flex-column", msg.sender_id === appState.currentUuid ? "align-items-end" : "align-items-start", "mb-3", "msg-container");

            const timeMessage = document.createElement("p");
            timeMessage.classList.add("mb-0", "text-nowrap", "time-hover");

            const userLocale = navigator.language || "en-PH";

            const localTime = new Intl.DateTimeFormat(userLocale, {
                dateStyle: "medium",
                timeStyle: "short",
            }).format(new Date(msg.created_at));

            timeMessage.textContent = localTime;
            timeMessage.style.color = "#a6abb1";
            timeMessage.style.fontSize = "13px";

            // added braces so the every element doenst conflict on my switch lol
            switch (msg.type) {
                case "text": {
                    const message = document.createElement("p");

                    message.classList.add("mb-0", msg.sender_id === appState.currentUuid ? "bg-primary" : "some-class", "p-2");
                    message.style.borderRadius = "5px";
                    if (msg.sender_id !== appState.currentUuid) {
                        message.style.backgroundColor = "#4d4d4d";
                    }
                    message.style.whiteSpace = "pre-wrap";
                    message.style.wordBreak = "break-word";
                    message.style.maxWidth = "90%";
                    message.textContent = msg.message;

                    div.append(timeMessage, message);
                    break;
                }
                case "image": {
                    const image = document.createElement("img");

                    const imageUrl = signedUrlMap[msg.storage_path] || ""

                    image.src = imageUrl;
                    image.style.borderRadius = "10px";
                    image.loading = "eager";
                    image.decoding = "async";
                    image.style.width = "250px";
                    image.addEventListener("load", () => {
                        scrollMessageContainerToBottom(messageContainer);
                    });

                    image.style.cursor = "pointer";
                    image.title = "Open image in a new tab";

                    image.addEventListener("click", () => {
                        if (imageUrl) {
                            window.open(imageUrl, "_blank", "noopener,noreferrer");
                        }
                    });

                    div.append(timeMessage, image);

                    break;
                }
                case "file": {
                    const link = document.createElement("p");

                    link.classList.add("mb-0", "bg-primary", "p-2");
                    link.style.borderRadius = "5px";
                    link.style.maxWidth = "90%";

                    const anchor = document.createElement("a");
                    anchor.style.color = "#DEE3E9";
                    anchor.href = signedUrlMap[msg.storage_path] || "#";
                    anchor.textContent = msg.file_name;
                    anchor.target = "_blank";
                    link.append(anchor);

                    div.append(timeMessage, link);
                    break;
                }
                case "video": {
                    const video = document.createElement("video");

                    video.style.borderRadius = "10px";
                    video.style.width = "300px";
                    video.controls = true;
                    video.preload = "metadata";
                    video.addEventListener("loadedmetadata", () => {
                        scrollMessageContainerToBottom(messageContainer);
                    });

                    const source = document.createElement("source");
                    source.src = signedUrlMap[msg.storage_path] || "";

                    // allows any videos to fetch such as .webm video  
                    source.type = msg.mime_type || "video/mp4";

                    video.append(source);
                    div.append(timeMessage, video);
                    break;
                }
                case "audio": {
                    const audio = document.createElement("audio");

                    audio.controls = true;
                    audio.preload = "metadata";
                    audio.addEventListener("loadedmetadata", () => {
                        scrollMessageContainerToBottom(messageContainer);
                    });

                    const source = document.createElement("source");
                    source.src = signedUrlMap[msg.storage_path] || "";

                    // allows any videos to fetch such as .ogg/.wav for audio
                    source.type = msg.mime_type || "audio/mpeg";

                    audio.append(source);
                    div.append(timeMessage, audio);
                    break;
                }
                default: {
                    const message = document.createElement("p");

                    message.classList.add("mb-0", "bg-primary", "p-1");
                    message.style.borderRadius = "5px";
                    message.style.whiteSpace = "pre-wrap";
                    message.style.wordBreak = "break-word";
                    message.style.maxWidth = "90%";
                    message.textContent = "Error Message";

                    div.append(timeMessage, message);
                }
            }

            fragment.appendChild(div);
        });
        if (expectedConversationUuid !== appState.currentConversationUuid || expectedNavigationVersion !== appState.navigationVersion) {
            return;
        }

        messageContainer.replaceChildren(fragment);
        scrollMessageContainerToBottom(messageContainer);
    }

}