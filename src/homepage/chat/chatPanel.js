import { appState } from "../state/appState.js";

// gets friend current username and updates it via dom
export function updateCurrentConversationHeader() {
    const friendName = document.getElementById("friend-name");

    if (!friendName) {
        return;
    }

    // capitilize first letter and adds the rest
    const displayName = appState.currentChatUsername ? appState.currentChatUsername.charAt(0).toUpperCase() + appState.currentChatUsername.slice(1): "Friend Name";

    friendName.textContent = displayName;

    const avatar = document.getElementById("top-area-profile");
    if (avatar) {
        const letter = document.createElement("span");
        letter.className = "friend-first-letter";
        letter.textContent = appState.currentChatUsername?.[0]?.toUpperCase() || "?";
        avatar.replaceChildren(letter);
    }

    setTalkieUi(false);
}

export function setTalkieUi(isTalkie) {
    const notice = document.getElementById("talkie-privacy-note");
    const friendContainer = document.getElementById("friend-container");
    const fileButton = document.getElementById("btn-message-files");
    const resetButton = document.getElementById("btn-reset-talkie-chat");

    if (notice) notice.hidden = !isTalkie;
    if (friendContainer) friendContainer.hidden = isTalkie;
    if (fileButton) fileButton.hidden = isTalkie;
    if (resetButton) resetButton.hidden = !isTalkie;
}

// shows and updates the ui to open the chat ui
export function showChatPanel() {
    // the default content and tips
    const content1 = document.querySelector(".content-1");
    // the actual chat content where u can message see and interact
    const content2 = document.querySelector(".content-2");

    if (content1) {
        content1.style.display = "none";
    }

    if (content2) {
        content2.classList.add("is-visible");
    }

    // Force layout reflow so env(safe-area-inset-bottom) recalculates on PWA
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

// same thing as above but opposite
export function showEmptyChatPanel() {
    const content1 = document.querySelector(".content-1");
    const content2 = document.querySelector(".content-2");

    const messageContainer = document.getElementById("message-container");
    const friendName = document.getElementById("friend-name");

    if (content1) {
        content1.style.display = "flex";
    }

    if (content2) {
        content2.classList.remove("is-visible");
    }

    if (messageContainer) {
        messageContainer.textContent = "";
    }

    if (friendName) {
        friendName.textContent = "Friend Name";
    }

    const avatar = document.getElementById("top-area-profile");
    if (avatar) {
        const letter = document.createElement("span");
        letter.className = "friend-first-letter";
        letter.textContent = "?";
        avatar.replaceChildren(letter);
    }

    setTalkieUi(false);

    appState.currentChatUuid = null;
    appState.currentChatUsername = "";
    appState.currentConversationUuid = null;
}


// 2 function that will only be called if the detected user is on mobile
export function showChatsMobile() {
    const middleContent = document.querySelector(".middle");
    const sidebarLeft = document.querySelector(".sidebar-left");
    const sidebarRight = document.querySelector(".sidebar-right");

    if (middleContent) middleContent.style.display = "none";
    if (sidebarLeft) sidebarLeft.style.display = "none";
    if (sidebarRight) sidebarRight.style.display = "flex";
}
export function backButtonMobile() {
    const middleContent = document.querySelector(".middle");
    const sidebarLeft = document.querySelector(".sidebar-left");
    const sidebarRight = document.querySelector(".sidebar-right");

    if (middleContent) middleContent.style.display = "";
    if (sidebarLeft) sidebarLeft.style.display = "";
    if (sidebarRight) sidebarRight.style.display = "";

    const content2 = document.querySelector(".sidebar-right .content-2");
    if (content2) content2.classList.remove("is-visible");
}


// function that handles device change everytime eg mobile or desktop mode
export function handleDeviceChange(event) {
    if (event.matches) {
        // go mobile
        appState.isMobile = true;
    } else {
        // go back to desktop mode
        appState.isMobile = false;

        // restores layout visibility
        const els = document.querySelectorAll(".middle, .sidebar-left, .sidebar-right");
        els.forEach(el => {
            el.style.display = "";
        });

        // resets right sidebar content
        const content2 = document.querySelector(".sidebar-right .content-2");
        const content1 = document.querySelector(".sidebar-right .content-1");
        if (content2) content2.classList.remove("is-visible");
        if (content1) content1.style.display = "";
    }
}