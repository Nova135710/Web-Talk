export const appState = {
    currentUuid: null,
    currentChatUuid: null,
    currentChatUsername: "",
    currentConversationUuid: null,
    allUsers: [],
    allChatFriends: [],
    navigationVersion: 0,
    isRefreshingUsernameViews: false,
    isMobile: false,
    realtimeCleanupStarted: false,
    channels: {
        profiles: null,
        friends: null,
        messages: null,
        presence: null,
    },
};

export function resetChatState() {
    appState.currentChatUuid = null;
    appState.currentChatUsername = "";
    appState.currentConversationUuid = null;
}

export function resetSessionState() {
    appState.currentUuid = null;
    appState.allUsers = [];
    appState.allChatFriends = [];
    appState.navigationVersion = 0;
    appState.isRefreshingUsernameViews = false;
    resetChatState();
}
