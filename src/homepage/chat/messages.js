import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";
import { showPopUp } from "../ui/popUp.js";
import { sendTalkieMessage } from "../talkie/sendTalkieMessages.js";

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

    if (appState.currentConversationUuid === "talkie-ai-assistant") {
        sendTalkieMessage();
        return;
    }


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

            // check FIRST so the user is not asked to confirm something that is not allowed
            // isUserActive is async so it needs await, and it wants the friend's user id (not the conversation id)
            if (!(await isUserActive(appState.currentChatUuid))) {
                showPopUp("Currently message Cannot be deleted, As this user account is inactive");
                return;
            }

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

// This function waits until all images inside the message container have either loaded or failed to load.
async function waitForImagesToSettle(messageContainer) {

    // finds all the img elements inside the message container
    const images = [...messageContainer.querySelectorAll("img")];

    // waits until every promise in the array has resolved
    await Promise.all(images.map((image) => {
        if (image.complete) {
            // return already solved promise because theres is nothing left to wait for
            return Promise.resolve();
        }

        // if iimage is not finished loading, create a promise
        return new Promise((resolve) => {
            // listen to image load event,
            // resolve means promise is finished when image load done
            // once true means its only running once
            image.addEventListener("load", resolve, { once: true });
            // same as above but also handles error
            image.addEventListener("error", resolve, { once: true });
        });
    }));
}

// true = user is reading the latest messages so keep following the bottom
// false = user scrolled up to read old messages so leave them alone
let stickToBottom = true;
let lastScrollTop = 0;

// images, videos and audio change height AFTER they load (a video is ~150px tall until its metadata arrives
// and then becomes its real size) so the real bottom moves further away after we already scrolled.
// this keeps the container glued to the bottom while that happens
function bindStickToBottom(messageContainer) {
    // only bind once per container
    if (messageContainer.dataset.stickBound) {
        return;
    }
    messageContainer.dataset.stickBound = "true";

    messageContainer.addEventListener("scroll", () => {
        const top = messageContainer.scrollTop;
        const distanceFromBottom = messageContainer.scrollHeight - messageContainer.clientHeight - top;

        if (distanceFromBottom < 100) {
            // at the bottom again, follow new content
            stickToBottom = true;
        } else if (top < lastScrollTop) {
            // scrollTop went UP so the user scrolled away on purpose, stop following
            // (content growing below us only makes the distance bigger, scrollTop never goes up so it never lands here)
            stickToBottom = false;
        }

        lastScrollTop = top;
    }, { passive: true });

    const followBottom = () => {
        if (stickToBottom) {
            messageContainer.scrollTop = messageContainer.scrollHeight;
        }
    };

    // media load events do not bubble but the capture phase (the true) still sees them
    // so ONE listener covers every image, video and audio, even ones appended later
    messageContainer.addEventListener("load", followBottom, true);
    messageContainer.addEventListener("loadedmetadata", followBottom, true);
}

// scrolls the message to be at the bottom to view latest
async function scrollMessageContainerToBottom(messageContainer) {
    if (!messageContainer) {
        return;
    }

    bindStickToBottom(messageContainer);
    stickToBottom = true;

    // wait until all images is loaded
    await waitForImagesToSettle(messageContainer);

    // create promise so we can wait for scroll to finish
    await new Promise((resolve) => {
        // schedules a callback before the browser's next screen repaint
        // gives browser chance to calculate layout changes
        requestAnimationFrame(() => {
            // setting them equal moves the container to bottom
            messageContainer.scrollTop = messageContainer.scrollHeight;

            // gives another chance to apply layout change
            requestAnimationFrame(() => {
                messageContainer.scrollTop = messageContainer.scrollHeight;
                // resolve the promise to onte that scroll attempt is done
                resolve();
            });
        });
    });
}

// the function that creates the actual message ui via dom
async function createMessageElement(msg, signedUrlMap = {}) {

    let signedUrl = signedUrlMap[msg.storage_path] || "";

    // message div
    const div = document.createElement("div");
    div.dataset.messageId = msg.id;

    if (msg.sender_id === appState.currentUuid) {
        addLongPressListener(div);
    }

    div.classList.add(
        "d-flex",
        "flex-column",
        msg.sender_id === appState.currentUuid
            ? "align-items-end"
            : "align-items-start",
        "mb-3",
        "msg-container"
    );

    const timeMessage = document.createElement("p");
    timeMessage.classList.add("mb-0", "text-nowrap", "time-hover");
    timeMessage.style.color = "#a6abb1";
    timeMessage.style.fontSize = "13px";
    timeMessage.textContent = new Intl.DateTimeFormat(
        navigator.language || "en-PH",
        {
            dateStyle: "medium",
            timeStyle: "short"
        }
    ).format(new Date(msg.created_at));

    switch (msg.type) {
        case "text": {
            const message = document.createElement("p");

            message.classList.add(
                "mb-0",
                msg.sender_id === appState.currentUuid
                    ? "bg-primary"
                    : "some-class",
                "p-2"
            );

            message.style.borderRadius = "5px";
            message.style.whiteSpace = "pre-wrap";
            message.style.wordBreak = "break-word";
            message.style.maxWidth = "90%";
            message.textContent = msg.message;

            if (msg.sender_id !== appState.currentUuid) {
                message.style.backgroundColor = "#4d4d4d";
            }

            div.append(timeMessage, message);
            break;
        }

        case "image": {
            const image = document.createElement("img");

            image.src = signedUrl;
            image.style.width = "250px";
            image.style.borderRadius = "10px";
            image.style.cursor = "pointer";
            image.alt = msg.file_name || "Image";

            image.addEventListener("click", () => {
                if (signedUrl) {
                    window.open(signedUrl, "_blank", "noopener,noreferrer");
                }
            });

            div.append(timeMessage, image);
            break;
        }

        case "file": {
            const link = document.createElement("p");
            link.classList.add("mb-0", "bg-primary", "p-2");
            link.style.borderRadius = "5px";

            const anchor = document.createElement("a");
            anchor.href = signedUrl || "#";
            anchor.target = "_blank";
            anchor.rel = "noopener noreferrer";
            anchor.style.color = "#DEE3E9";
            anchor.textContent = msg.file_name || "Download file";

            link.appendChild(anchor);
            div.append(timeMessage, link);
            break;
        }

        case "video": {
            const video = document.createElement("video");
            video.controls = true;
            video.preload = "metadata";
            video.style.width = "300px";
            video.style.borderRadius = "10px";

            const source = document.createElement("source");
            source.src = signedUrl;
            source.type = msg.mime_type || "video/mp4";

            video.appendChild(source);
            div.append(timeMessage, video);
            break;
        }

        case "audio": {
            const audio = document.createElement("audio");
            audio.controls = true;
            audio.preload = "metadata";

            const source = document.createElement("source");
            source.src = signedUrl;
            source.type = msg.mime_type || "audio/mpeg";

            audio.appendChild(source);
            div.append(timeMessage, audio);
            break;
        }

        default: {
            const message = document.createElement("p");
            message.textContent = "Error or Unsupported message type";
            message.style.color = "red";
            div.append(timeMessage, message);
        }
    }

    return div;
}

// appender of message to actual main container
export async function appendMessage(msg) {
    const messageContainer = document.getElementById("message-container");

    if (!messageContainer || !msg) {
        return;
    }

    // Prevent duplicate realtime messages
    if (messageContainer.querySelector(`[data-message-id="${msg.id}"]`)) {
        return;
    }

    const messageFiles = ["image", "file", "video", "audio"];

    if (!messageFiles.includes(msg.type)) {

        const messageElement = await createMessageElement(msg);
        messageContainer.appendChild(messageElement);

        await scrollMessageContainerToBottom(messageContainer);
    } else {
        
        const { data, error } = await supabaseClient
            .storage
            .from('chat_files')
            .createSignedUrl(msg.storage_path, 3600);

        if (error) {
            console.error(error.message);
            return;
        }

        // the file message
        const fileMessageElement = await createMessageElement(msg, { [msg.storage_path]: data.signedUrl });
        // appending an new value to the existing container
        messageContainer.appendChild(fileMessageElement);
        // scroll to bottom again
        await scrollMessageContainerToBottom(messageContainer);
    }

}

// the one that handles the entire loading of the actual message processes
export async function loadMessage(expectedConversationUuid = appState.currentConversationUuid, expectedNavigationVersion = appState.navigationVersion) {

    if (!expectedConversationUuid) {
        return;
    }

    let { data: messages, error } = await supabaseClient
        .from('messages')
        .select('id, created_at, sender_id, message, type, file_name, storage_path')
        .eq('conversation_id', expectedConversationUuid)
        .order('created_at', { ascending: true })

    if (error) {
        console.error("failed to load messages");
        return;
    } else {
        if (expectedConversationUuid !== appState.currentConversationUuid || expectedNavigationVersion !== appState.navigationVersion) {
            return;
        }

        const filePaths = messages
            .filter(msg => msg.type !== "text" && msg.storage_path)
            .map(msg => msg.storage_path);

        let signedUrlMap = {};

        if (filePaths.length > 0) {
            // signed url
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

        // the messages container
        let messageContainer = document.getElementById("message-container");
        // valuable tool when handling high frequency UI updates
        const fragment = document.createDocumentFragment();

        // changed from foreach to this because createMessageElement is asynchronous for signed url
        // this must use for of - and - for each
        for (const msg of messages) {
            const messageElement = await createMessageElement(msg, signedUrlMap);

            fragment.appendChild(messageElement);
        }

        
        if (expectedConversationUuid !== appState.currentConversationUuid || expectedNavigationVersion !== appState.navigationVersion) {
            return;
        }

        messageContainer.replaceChildren(fragment);
        await scrollMessageContainerToBottom(messageContainer);
    }

}