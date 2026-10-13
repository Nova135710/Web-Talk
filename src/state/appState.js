export const state = {
    currentUuid: null,
    currentChatUuid: null,
    currentChatUsername: "",
    currentConversationUuid: null,
    allChatFriends: [],
    allUsers: [],
    isRefreshingUsernameViews: false,
    navigationVersion: 0,
    isMobile: false,
};

// Aliased export for compatibility
export const appState = state;

export function resetChatState() {
    state.currentChatUuid = null;
    state.currentChatUsername = "";
    state.currentConversationUuid = null;
}

export function resetSessionState() {
    state.currentUuid = null;
    state.allUsers = [];
    state.allChatFriends = [];
    state.navigationVersion = 0;
    state.isRefreshingUsernameViews = false;
    resetChatState();
}
