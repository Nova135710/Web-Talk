import { appState } from "../state/appState.js";
import { showChatPanel } from "../chat/chatPanel.js";
import { showChatsMobile } from "../chat/chatPanel.js";


const chatList = document.getElementById("chat-list");

chatList.addEventListener("click", (event)=> {

    const talkieRow = event.target.closest("#talkie-chat-item");
    if (!talkieRow) {
        return;
    }

    openTalkieChat();
});

export function openTalkieChat(updateHistory = true) {
    appState.currentConversationUuid = "talkie-ai-assistant";

    // empty the last conversation texts
    let messageContainer = document.getElementById("message-container");
    messageContainer.textContent = "";


    // stores a local navigation version if different with current dont load new message
    const currentNavigationVersion = ++appState.navigationVersion;

    if (updateHistory) {
        const url = new URL(window.location.href);

        // changes the url formatting to ?chat=123
        url.searchParams.set("chat", "talkie-ai-assistant");

        history.pushState({ chatUserId: "talkie-ai-assistant" },"", url);
    }

    showChatPanel();
    updateConversationHeaderAndDisable();
    updateTalkieAvatar();

    if (appState.isMobile) {
        showChatsMobile();
    }

    // subcribe to realtime here

    // check if same if not same version do nothing
    if (currentNavigationVersion !== appState.navigationVersion) {
        return;
    }

    // load message function here

    // check again
    if (currentNavigationVersion !== appState.navigationVersion) {
        return;
    }

    // refresh friend presence here
}

function updateConversationHeaderAndDisable() {
    // custom name for talkie ai header
    const friendName = document.getElementById("friend-name");
    if (!friendName) {
        return;
    }
    friendName.textContent = "Talkie (AI Assistant)";


    let onlineStatusRemove = document.getElementById("online-icon");
    let onlineStatusText = document.getElementById("friend-online-status");
    // temporary disabled file sending for now needs rework similary to ai apps where u can send files and messages at the same time for the prompt to be processed
    let btnMessageFile = document.getElementById("btn-message-files");
    let messageFile = document.getElementById("message-files");

    if (onlineStatusRemove && btnMessageFile && messageFile && onlineStatusText) {
        onlineStatusRemove.style.display = "none";

        onlineStatusText.textContent = "Before chatting with it please read our ";

        const termsLink = document.createElement("a");
        termsLink.href = "/terms.html";
        termsLink.textContent = "terms";
        termsLink.target = "_blank";
        termsLink.rel = "noopener noreferrer";

        const privacyLink = document.createElement("a");
        privacyLink.href = "/privacy.html";
        privacyLink.textContent = "privacy policy";
        privacyLink.target = "_blank";
        privacyLink.rel = "noopener noreferrer";

        onlineStatusText.append(termsLink, " and ", privacyLink);


        btnMessageFile.style.display = "none";
        messageFile.style.display = "none";
    }

    setTalkieUi(true);
}

export function updateTalkieAvatar() {
    const avatar = document.getElementById("top-area-profile");
    if (!avatar) return;

    const robotIcon = document.createElement("i");
    robotIcon.className = "bi bi-robot text-white";
    robotIcon.setAttribute("aria-hidden", "true");

    avatar.replaceChildren(robotIcon);
}