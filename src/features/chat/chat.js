import { state } from "../../state/appState.js";
import { showChatsMobile, backButtonMobile } from "../../ui/responsive.js";
import { subscribeToMessages } from "../../api/realtime.js";
import { loadMessage } from "./messageList.js";
import { conversationIdForUsers } from "../../api/messages.js";
import { isUserOnline } from "../../api/presence.js";

export function updateCurrentConversationHeader() {
    const friendName = document.getElementById("friend-name");
    if (!friendName) return;
    const displayName = state.currentChatUsername
        ? state.currentChatUsername.charAt(0).toUpperCase() + state.currentChatUsername.slice(1)
        : "Friend Name";
    friendName.textContent = displayName;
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
                bottomArea.style.paddingBottom = "";
                void bottomArea.offsetHeight;
                bottomArea.style.paddingBottom = "calc(10px + env(safe-area-inset-bottom))";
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

export async function openChat(targetUserId, targetUsername, updateHistory = true) {
    const currentNavigationVersion = ++state.navigationVersion;
    state.currentChatUuid = targetUserId;
    state.currentChatUsername = targetUsername;
    state.currentConversationUuid = conversationIdForUsers(state.currentUuid, targetUserId);

    if (updateHistory) {
        const url = new URL(window.location.href);
        url.searchParams.set("chat", targetUserId);
        history.pushState({ chatUserId: targetUserId }, "", url);
    }

    showChatPanel();
    updateCurrentConversationHeader();
    refreshFriendPresence();

    await subscribeToMessages(state.currentConversationUuid, async () => {
        await loadMessage(state.currentConversationUuid, state.navigationVersion);
    });

    if (currentNavigationVersion !== state.navigationVersion) return;
    await loadMessage(state.currentConversationUuid, currentNavigationVersion);

    if (currentNavigationVersion !== state.navigationVersion) return;
    if (state.isMobile) showChatsMobile();
}

// Keep 'message' alias for backward compatibility with button dataset actions
export const message = openChat;

export function updateFriendStatus(isOnline) {
    const statusText = document.getElementById("friend-online-status");
    const onlineIcon = document.getElementById("online-icon");
    if (!statusText || !onlineIcon) return;

    onlineIcon.style.height = "10px";
    onlineIcon.style.width = "10px";
    onlineIcon.style.borderRadius = "50%";
    onlineIcon.style.marginRight = "3px";
    onlineIcon.style.marginTop = "5px";

    if (isOnline === null) {
        // presence not known yet (still connecting) - don't claim online or offline
        statusText.textContent = "Checking status...";
        onlineIcon.style.background = "lightgray";
        onlineIcon.style.border = "1px solid lightgray";
    } else if (isOnline) {
        statusText.textContent = "Currently Online";
        onlineIcon.style.background = "green";
        onlineIcon.style.border = "1px solid green";
    } else {
        statusText.textContent = "Currently Offline";
        onlineIcon.style.background = "lightgray";
        onlineIcon.style.border = "1px solid lightgray";
    }
}

// Reads the latest presence snapshot, so it works both when a presence "sync"
// fires and right when a chat is opened.
export function refreshFriendPresence() {
    if (!state.currentChatUuid) return;
    updateFriendStatus(isUserOnline(state.currentChatUuid));
}

export function initChat() {
    const closeChatBtn = document.getElementById("btn-close-chat");
    if (closeChatBtn) {
        closeChatBtn.addEventListener("click", () => {
            showEmptyChatPanel();
            state.navigationVersion++;

            const url = new URL(window.location.href);
            url.searchParams.delete("chat");
            history.pushState({}, "", url);

            if (state.isMobile) {
                backButtonMobile();
            }
        });
    }

    window.addEventListener("popstate", async () => {
        const url = new URL(window.location.href);
        const chatUserId = url.searchParams.get("chat");

        if (!chatUserId) {
            state.navigationVersion++;
            showEmptyChatPanel();
            if (state.isMobile) backButtonMobile();
            return;
        }

        const friend = state.allChatFriends.find((friendRow) => {
            const friendId = friendRow.user_id === state.currentUuid ? friendRow.friend_id : friendRow.user_id;
            return friendId === chatUserId;
        });

        if (!friend) {
            state.navigationVersion++;
            showEmptyChatPanel();
            if (state.isMobile) backButtonMobile();
            return;
        }

        await openChat(chatUserId, friend.other_username, false);
    });
}