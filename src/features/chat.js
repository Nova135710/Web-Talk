import { supabaseClient } from '../core/supabaseClient.js';
import { state } from '../state/appState.js';
import { showPopUp } from '../ui/popup.js';
import { showChatsMobile } from '../ui/responsive.js';
import { isUserActive, loadCurrentUserProfile } from './authProfile.js';
import { loadFriendRequests, loadUsers } from './friends.js';
import {
    apiSendMessage,
    apiGetMessageForDeletion,
    apiDeleteMessage,
    apiDeleteFileFromStorage,
    apiGetMessages,
    apiCreateSignedUrls
} from '../api/messages.js';

let messageChannel = null;
let messageSubscriptionTask = Promise.resolve();
let realtimeCleanupStarted = false;
let presenceChannel = null;

export function getVisibleTabName() {
    const visibleTab = document.querySelector(".tab-content.is-visible");
    return visibleTab?.dataset.tabContent || "chats";
}

export function updateCurrentConversationHeader() {
    const friendName = document.getElementById("friend-name");
    if (!friendName) return;
    const displayName = state.currentChatUsername
        ? state.currentChatUsername.charAt(0).toUpperCase() + state.currentChatUsername.slice(1)
        : "Friend Name";
    friendName.textContent = displayName;
}

export async function refreshUsernameDependentViews(changedProfileId = null, changedUsername = null) {
    if (state.isRefreshingUsernameViews) return;
    state.isRefreshingUsernameViews = true;
    try {
        const visibleTab = getVisibleTabName();
        if (visibleTab === "chats") await loadFriendRequests();
        if (visibleTab === "friends") {
            await loadUsers();
            await loadFriendRequests();
        }
        if (changedProfileId && changedProfileId === state.currentChatUuid && changedUsername) {
            state.currentChatUsername = changedUsername;
            updateCurrentConversationHeader();
        }
        if (changedProfileId && changedProfileId === state.currentUuid) {
            await loadCurrentUserProfile();
        }
    } finally {
        state.isRefreshingUsernameViews = false;
    }
}

export function showChatPanel() {
    const content1 = document.querySelector(".content-1");
    const content2 = document.querySelector(".content-2");
    if (content1) content1.style.display = "none";
    if (content2) content2.classList.add("is-visible");
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            const bottomArea = document.querySelector(".bottom-area");
            if (bottomArea) {
                bottomArea.style.paddingBottom = '';
                void bottomArea.offsetHeight;
                bottomArea.style.paddingBottom = 'calc(10px + env(safe-area-inset-bottom))';
            }
        });
    });
}

export function showEmptyChatPanel() {
    const content1 = document.querySelector(".content-1");
    const content2 = document.querySelector(".content-2");
    const messageContainer = document.getElementById("message-container");
    const friendName = document.getElementById("friend-name");
    if (content1) content1.style.display = "flex";
    if (content2) content2.classList.remove("is-visible");
    if (messageContainer) messageContainer.textContent = "";
    if (friendName) friendName.textContent = "Friend Name";
    state.currentChatUuid = null;
    state.currentChatUsername = "";
    state.currentConversationUuid = null;
}

export async function message(targetUserId, targetUsername, updateHistory = true) {
    const currentNavigationVersion = ++state.navigationVersion;
    state.currentChatUuid = targetUserId;
    state.currentChatUsername = targetUsername;
    let messageId = [state.currentUuid, state.currentChatUuid].sort().join("_");
    state.currentConversationUuid = messageId;

    if (updateHistory) {
        const url = new URL(window.location.href);
        url.searchParams.set("chat", targetUserId);
        history.pushState({ chatUserId: targetUserId }, "", url);
    }

    showChatPanel();
    updateCurrentConversationHeader();
    await subscribeToMessages(state.currentConversationUuid);

    if (currentNavigationVersion !== state.navigationVersion) return;
    await loadMessage(state.currentConversationUuid, currentNavigationVersion);

    if (currentNavigationVersion !== state.navigationVersion) return;
    refreshFriendPresence();

    if (state.isMobile) showChatsMobile();
}

export async function sendMessage() {
    const userMessage = document.getElementById("user-message");
    if (!state.currentChatUuid || !(await isUserActive(state.currentChatUuid))) {
        showPopUp("This user account is currently deactivated, Cannot send message or files");
        return;
    }
    if (userMessage.value && userMessage.value.trim().length > 0) {
        const actualMessage = userMessage.value;
        userMessage.value = "";
        userMessage.blur();
        userMessage.focus();
        const { error } = await apiSendMessage(state.currentUuid, state.currentChatUuid, state.currentConversationUuid, actualMessage);
        if (error) {
            console.error("Failed to send message: ", error.message);
            showPopUp("Message failed to send.");
        }
    } else {
        showPopUp("Please Enter a message");
    }
}

export function addLongPressListener(element) {
    let pressTimer;
    const startPress = (e) => {
        pressTimer = window.setTimeout(async () => {
            const messageId = element.dataset.messageId;
            const confirmDelete = confirm("Delete your selected message?");
            if (confirmDelete) {
                let { data: messages, error } = await apiGetMessageForDeletion(messageId);
                showPopUp("Message Successfully deleted");
                if (error || !messages) {
                    console.error("Error loading message:", error?.message || "Message not found");
                    return;
                }
                if (messages.type !== "text") {
                    await DeleteFileFromBucket(messages.storage_path, messages.file_name);
                }
                const { error: deleteError } = await apiDeleteMessage(messageId, state.currentUuid);
                if (deleteError) {
                    console.error("Error deleting message row:", deleteError.message);
                } else {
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

export async function DeleteFileFromBucket(storagePath, fallbackFileName) {
    const pathToDelete = storagePath || (fallbackFileName ? `uploads/${fallbackFileName}` : null);
    if (!pathToDelete) {
        console.error("Error Deleting From Bucket: missing storage path");
        return;
    }
    const { error } = await apiDeleteFileFromStorage(pathToDelete);
    if (error) console.error("Error Deleting From Bucket:", error.message);
}

export function scrollMessageContainerToBottom(messageContainer) {
    if (!messageContainer) return;
    requestAnimationFrame(() => {
        messageContainer.scrollTop = messageContainer.scrollHeight;
        requestAnimationFrame(() => {
            messageContainer.scrollTop = messageContainer.scrollHeight;
        });
    });
}

export async function loadMessage(expectedConversationUuid = state.currentConversationUuid, expectedNavigationVersion = state.navigationVersion) {
    if (!expectedConversationUuid) return;
    let { data: messages, error } = await apiGetMessages(expectedConversationUuid);
    if (error) {
        console.error("failed to load messages");
        return;
    }
    if (expectedConversationUuid !== state.currentConversationUuid || expectedNavigationVersion !== state.navigationVersion) return;

    let messageContainer = document.getElementById("message-container");
    const fragment = document.createDocumentFragment();
    const filePaths = messages.filter(msg => msg.type !== "text" && msg.storage_path).map(msg => msg.storage_path);
    let signedUrlMap = {};

    if (filePaths.length > 0) {
        const { data: signedUrls, error: signedError } = await apiCreateSignedUrls(filePaths);
        if (signedError) {
            console.error("Failed to create signed URLs:", signedError.message);
        } else {
            signedUrls.forEach(item => {
                if (item.signedUrl) signedUrlMap[item.path] = item.signedUrl;
            });
        }
    }

    messages.forEach((msg) => {
        const div = document.createElement("div");
        div.dataset.messageId = msg.id;
        if (msg.sender_id === state.currentUuid) addLongPressListener(div);
        div.classList.add("d-flex", "flex-column", msg.sender_id === state.currentUuid ? "align-items-end" : "align-items-start", "mb-3", "msg-container");

        const timeMessage = document.createElement("p");
        timeMessage.classList.add("mb-0", "text-nowrap", "time-hover");
        const userLocale = navigator.language || "en-PH";
        const localTime = new Intl.DateTimeFormat(userLocale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(msg.created_at));
        timeMessage.textContent = localTime;
        timeMessage.style.color = "#a6abb1";
        timeMessage.style.fontSize = "13px";

        switch (msg.type) {
            case "text": {
                const messageEl = document.createElement("p");
                messageEl.classList.add("mb-0", msg.sender_id === state.currentUuid ? "bg-primary" : "some-class", "p-2");
                messageEl.style.borderRadius = "5px";
                if (msg.sender_id !== state.currentUuid) messageEl.style.backgroundColor = "#4d4d4d";
                messageEl.style.whiteSpace = "pre-wrap";
                messageEl.style.wordBreak = "break-word";
                messageEl.style.maxWidth = "90%";
                messageEl.textContent = msg.message;
                div.append(timeMessage, messageEl);
                break;
            }
            case "image": {
                const image = document.createElement("img");
                const imageUrl = signedUrlMap[msg.storage_path] || "";
                image.src = imageUrl;
                image.style.borderRadius = "10px";
                image.loading = "eager";
                image.decoding = "async";
                image.style.width = "250px";
                image.addEventListener("load", () => scrollMessageContainerToBottom(messageContainer));
                image.style.cursor = "pointer";
                image.title = "Open image in a new tab";
                image.addEventListener("click", () => {
                    if (imageUrl) window.open(imageUrl, "_blank", "noopener,noreferrer");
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
                video.addEventListener("loadedmetadata", () => scrollMessageContainerToBottom(messageContainer));
                const source = document.createElement("source");
                source.src = signedUrlMap[msg.storage_path] || "";
                source.type = msg.mime_type || "video/mp4";
                video.append(source);
                div.append(timeMessage, video);
                break;
            }
            case "audio": {
                const audio = document.createElement("audio");
                audio.controls = true;
                audio.preload = "metadata";
                audio.addEventListener("loadedmetadata", () => scrollMessageContainerToBottom(messageContainer));
                const source = document.createElement("source");
                source.src = signedUrlMap[msg.storage_path] || "";
                source.type = msg.mime_type || "audio/mpeg";
                audio.append(source);
                div.append(timeMessage, audio);
                break;
            }
            default: {
                const messageEl = document.createElement("p");
                messageEl.classList.add("mb-0", "bg-primary", "p-1");
                messageEl.style.borderRadius = "5px";
                messageEl.style.whiteSpace = "pre-wrap";
                messageEl.style.wordBreak = "break-word";
                messageEl.style.maxWidth = "90%";
                messageEl.textContent = "Error Message";
                div.append(timeMessage, messageEl);
            }
        }
        fragment.appendChild(div);
    });
    if (expectedConversationUuid !== state.currentConversationUuid || expectedNavigationVersion !== state.navigationVersion) return;
    messageContainer.replaceChildren(fragment);
    scrollMessageContainerToBottom(messageContainer);
}

export async function subscribeToMessages(conversationUuid) {
    messageSubscriptionTask = messageSubscriptionTask.then(async () => {
        const previousChannel = messageChannel;
        messageChannel = null;
        if (previousChannel) await supabaseClient.removeChannel(previousChannel);
        if (realtimeCleanupStarted || conversationUuid !== state.currentConversationUuid) return;

        const newChannel = supabaseClient.channel(`chat-${conversationUuid}`)
            .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationUuid}` },
                async (payload) => {
                    console.log("Change detected:", payload.eventType);
                    const currentNavigationVersion = state.navigationVersion;
                    await loadMessage(conversationUuid, currentNavigationVersion);
                }
            ).subscribe();
        messageChannel = newChannel;
    });
    await messageSubscriptionTask;
}

export async function cleanupRealtimeChannels(extProfilesChannel, extFriendsChannel) {
    realtimeCleanupStarted = true;
    const channelEntries = [
        ["profiles", extProfilesChannel],
        ["friends", extFriendsChannel],
        ["message", messageChannel],
        ["presence", presenceChannel],
    ];
    await Promise.all(channelEntries.filter(([, channel]) => channel).map(([, channel]) => supabaseClient.removeChannel(channel)));
    if (messageChannel === channelEntries[2][1]) messageChannel = null;
    if (presenceChannel === channelEntries[3][1]) presenceChannel = null;
}

export function updateFriendStatus(isOnline) {
    const statusText = document.getElementById("friend-online-status");
    const onlineIcon = document.getElementById("online-icon");
    if (!statusText || !onlineIcon) return;

    onlineIcon.style.height = "10px";
    onlineIcon.style.width = "10px";
    onlineIcon.style.borderRadius = '50%';
    onlineIcon.style.marginRight = "3px";
    onlineIcon.style.marginTop = "5px";

    if (isOnline) {
        statusText.textContent = "Currently Online";
        onlineIcon.style.background = "green";
        onlineIcon.style.border = "1px solid green";
    } else {
        statusText.textContent = "Currently Offline";
        onlineIcon.style.background = "lightgray";
        onlineIcon.style.border = "1px solid lightgray";
    }
}

export function refreshFriendPresence() {
    if (!presenceChannel || !state.currentChatUuid) return;
    const channelState = presenceChannel.presenceState();
    const activeUsers = Object.values(channelState).flat();
    const friendIsOnline = activeUsers.some((presence) => presence.user_id === state.currentChatUuid);
    updateFriendStatus(friendIsOnline);
}

export async function subscribeToPresence() {
    if (realtimeCleanupStarted) return;
    const previousChannel = presenceChannel;
    presenceChannel = null;
    if (previousChannel) await supabaseClient.removeChannel(previousChannel);
    if (realtimeCleanupStarted) return;

    const newChannel = supabaseClient.channel("presence-lobby")
        .on("presence", { event: "sync" }, () => refreshFriendPresence())
        .subscribe(async (status) => {
            if (status === "SUBSCRIBED") {
                await presenceChannel.track({
                    user_id: state.currentUuid,
                    username: state.currentChatUsername,
                    online_at: new Date().toISOString()
                });
            }
        });
    presenceChannel = newChannel;
}