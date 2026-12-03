import { appState } from "../state/appState.js";
import {
    setTalkieUi,
    showChatPanel,
    showChatsMobile
} from "../chat/chatPanel.js";
import { subscribeToTalkieRealtime } from "../realtime/channels.js";
import { loadTalkieMessages } from "./talkieMessages.js";


const chatList = document.getElementById("chat-list");

chatList.addEventListener("click", (event)=> {

    const talkieRow = event.target.closest("#talkie-chat-item");
    if (!talkieRow) {
        return;
    }

    openTalkieChat();
});

export async function openTalkieChat(updateHistory = true) {
    appState.currentChatUuid = null;
    appState.currentChatUsername = "Talkie (AI Assistant)";
    appState.currentConversationUuid = "talkie-ai-assistant";

    // empty the last conversation texts
    const messageContainer = document.getElementById("message-container");
    if (messageContainer) {
        messageContainer.textContent = "";
    }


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
    await subscribeToTalkieRealtime(appState.currentConversationUuid);

    // check if same if not same version do nothing
    if (currentNavigationVersion !== appState.navigationVersion) {
        return;
    }

    await loadTalkieMessages(currentNavigationVersion);

    // check again
    if (currentNavigationVersion !== appState.navigationVersion) {
        return;
    }

}

function updateConversationHeaderAndDisable() {
    // custom name for talkie ai header
    const friendName = document.getElementById("friend-name");
    if (friendName) {
        friendName.textContent = "Talkie (AI Assistant)";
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