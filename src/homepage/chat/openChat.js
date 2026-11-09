import {
    showChatPanel,
    showChatsMobile,
    updateCurrentConversationHeader
} from "./chatPanel.js";
import { loadMessage } from "./messages.js";
import {
    refreshFriendPresence,
    subscribeToMessages
} from "../realtime/channels.js";
import { appState } from "../state/appState.js";

export async function message(targetUserId, targetUsername, updateHistory = true) {
    const currentNavigationVersion = ++appState.navigationVersion;

    appState.currentChatUuid = targetUserId;
    appState.currentChatUsername = targetUsername;

    let messageId = [appState.currentUuid, appState.currentChatUuid].sort().join("_");
    appState.currentConversationUuid = messageId;

    if (updateHistory) {
        const url = new URL(window.location.href);
        url.searchParams.set("chat", targetUserId);
        history.pushState(
            { chatUserId: targetUserId },
            "",
            url
        );
    }

    showChatPanel();
    updateCurrentConversationHeader();

    await subscribeToMessages(appState.currentConversationUuid);

    if (currentNavigationVersion !== appState.navigationVersion) {
        return;
    }

    await loadMessage(appState.currentConversationUuid, currentNavigationVersion);

    if (currentNavigationVersion !== appState.navigationVersion) {
        return;
    }

    refreshFriendPresence();

    if (appState.isMobile) {
        showChatsMobile();
    }
    return;
}