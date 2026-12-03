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


// a functions that takes user target id and target username and call other functions to work together
export async function message(
    targetUserId,
    targetUsername, 
    // just default if not provided
    updateHistory = true)
{
    // redisplay the temporary hidden html tags to the regular chats
    for (const id of ["friend-container", "btn-message-files", "message-files"]) {
        const element = document.getElementById(id);
        if (element) element.style.display = "";
    }

    // stores a local navigation version if different with current dont load new message
    const currentNavigationVersion = ++appState.navigationVersion;

    // sets appState current chatUuid and current chat username of friend
    appState.currentChatUuid = targetUserId;
    appState.currentChatUsername = targetUsername;

    // the usual formula on message uuid
    let messageId = [appState.currentUuid, appState.currentChatUuid].sort().join("_");
    appState.currentConversationUuid = messageId;

    // runs everytime since update history is true and change it into new url 
    if (updateHistory) {
        const url = new URL(window.location.href);

        // changes the url formatting to ?chat=123
        url.searchParams.set("chat", targetUserId);

        history.pushState({ chatUserId: targetUserId },"", url);
    }

    // shows the chatpanel function in pc and update conversation header of user im chatting with
    showChatPanel();
    updateCurrentConversationHeader();

    // mobile: reveal the chat panel NOW, before the messages load.
    // while .sidebar-right is display:none the message container has no layout (scrollHeight is 0)
    // so scrolling to the bottom silently does nothing, and the panel then opens at the top
    if (appState.isMobile) {
        showChatsMobile();
    }

    // subcribes to the realtime of the messages table
    await subscribeToMessages(appState.currentConversationUuid);

    // check if same if not same version do nothing
    if (currentNavigationVersion !== appState.navigationVersion) {
        return;
    }

    // handles the entire load of dynamic messages in function
    await loadMessage(appState.currentConversationUuid, currentNavigationVersion);

    // check again
    if (currentNavigationVersion !== appState.navigationVersion) {
        return;
    }

    // refreshes if friend precense is online
    refreshFriendPresence();

    return;
}