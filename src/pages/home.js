import "../core/analytics.js";
import { registerServiceWorker } from "../core/registerServiceWorker.js";
import { state } from "../state/appState.js";
import { initTabs, getVisibleTabName } from "../ui/tabs.js";
import { applySafeAreaFix, handleDeviceChange, mediaQuery } from "../ui/responsive.js";
import { checkUserSession, createProfileRow, logOut, watchAuthChanges } from "../features/auth/session.js";
import { loadCurrentUserProfile, initSettings } from "../features/settings/settings.js";
import { 
    loadUsers, 
    searchUsers, 
    loadFriendRequests, 
    searchChatFriends, 
    checkFriendStatus,
    bindAddFriendButtons,
    bindFriendRequestButtons,
    bindCurrentFriendButtons,
    bindChatButtons
} from "../features/friends/friends.js";
import { displaySearchResults } from "../features/friends/friends.view.js";
import { displayChatFriends } from "../features/chat/chatList.view.js";
import { 
    initChat, 
    openChat, 
    updateCurrentConversationHeader, 
    refreshFriendPresence 
} from "../features/chat/chat.js";
import { initComposer } from "../features/chat/composer.js";
import { initUploads } from "../features/chat/uploads.js";
import { 
    subscribeToProfiles, 
    subscribeToFriends, 
    cleanupRealtimeChannels 
} from "../api/realtime.js";
import { subscribeToPresence, removePresenceChannel } from "../api/presence.js";

registerServiceWorker();

let profilesChannel = null;
let friendsChannel = null;
let presenceChannel = null;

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

async function initHomePage() {
    applySafeAreaFix();
    initTabs();

    const session = await checkUserSession();

    handleDeviceChange(mediaQuery);
    mediaQuery.addEventListener("change", handleDeviceChange);

    if (session && navigator.onLine) {
        await createProfileRow(session);
        await loadCurrentUserProfile();
        await loadUsers();
        await loadFriendRequests();

        presenceChannel = await subscribeToPresence(
            (activeUsers) => refreshFriendPresence(activeUsers),
            { userId: state.currentUuid, username: state.currentChatUsername }
        );

        const initialChatUserId = new URL(window.location.href).searchParams.get("chat");
        if (initialChatUserId) {
            const friend = state.allChatFriends.find((friendRow) => {
                const friendId = friendRow.user_id === state.currentUuid ? friendRow.friend_id : friendRow.user_id;
                return friendId === initialChatUserId;
            });
            if (friend) {
                await openChat(initialChatUserId, friend.other_username, false);
            }
        }

        bindAddFriendButtons();
        bindFriendRequestButtons();
        bindCurrentFriendButtons();
        bindChatButtons();
    }

    initChat();
    initComposer();
    initUploads();
    initSettings();

    const searchInput = document.getElementById("friends-search-input");
    if (searchInput) {
        searchInput.addEventListener("input", (event) => {
            const searchTerm = event.target.value;
            const results = searchUsers(searchTerm);
            displaySearchResults(results, "No users match your search");
        });
    }

    const chatSearchInput = document.getElementById("chat-search-input");
    if (chatSearchInput) {
        chatSearchInput.addEventListener("input", (event) => {
            const searchTerm = event.target.value;
            const results = searchChatFriends(searchTerm);
            displayChatFriends(results, state.currentUuid);
        });
    }

    profilesChannel = subscribeToProfiles(async (payload) => {
        const changedProfileId = payload?.new?.id || payload?.old?.id || null;
        const changedUsername = payload?.new?.username || payload?.old?.username || null;
        await refreshUsernameDependentViews(changedProfileId, changedUsername);

        const activeSearch = searchInput?.value ?? "";
        if (getVisibleTabName() === "friends") {
            const filteredUsers = searchUsers(activeSearch);
            if (activeSearch.trim()) {
                displaySearchResults(filteredUsers, "No users match your search");
            } else {
                displaySearchResults(state.allUsers, "No other users yet");
            }
        }
    });

    friendsChannel = subscribeToFriends(async () => {
        await loadFriendRequests();
        await checkFriendStatus();
    });

    const logoutButton = document.getElementById("btn-logout");
    if (logoutButton) {
        logoutButton.addEventListener("click", () => {
            logOut(async () => {
                await cleanupRealtimeChannels(profilesChannel, friendsChannel, presenceChannel);
                await removePresenceChannel();
            });
        });
    }

    watchAuthChanges();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHomePage, { once: true });
} else {
    initHomePage();
}

window.addEventListener("beforeunload", () => {
    cleanupRealtimeChannels(profilesChannel, friendsChannel, presenceChannel);
    removePresenceChannel();
});
