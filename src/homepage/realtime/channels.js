import { supabaseClient } from "../../config/supabaseClient.js";
import {
    backButtonMobile,
    showEmptyChatPanel,
    updateCurrentConversationHeader
} from "../chat/chatPanel.js";
import { appendMessage } from "../chat/messages.js";
import {
    loadFriendRequests,
    loadUsers,
    searchUsers
} from "../friends/friendLoaders.js";
import { loadCurrentUserProfile } from "../profile/loadProfile.js";
import { appState } from "../state/appState.js";
import { displaySearchResults } from "../ui/friendLists.js";
import { showPopUp } from "../ui/popUp.js";
import { appendTalkieMessage, toggleResetBtn } from "../talkie/talkieMessages.js";


// starts the live updates in both profile live updates and friends last updates
export function startLiveUpdates(searchInput) {

    appState.profilesChannel = supabaseClient
        .channel("profiles-live-updates")
        .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "profiles" },
            async (payload) => {
                const changedProfileId = payload?.new?.id || payload?.old?.id || null;
                const changedUsername = payload?.new?.username || payload?.old?.username || null;

                await refreshUsernameDependentViews(changedProfileId, changedUsername);

                // the current active search handle real updated profile of friends
                const activeSearch = searchInput?.value ?? "";
                if (getVisibleTabName() === "friends") {
                    const filteredUsers = searchUsers(activeSearch);

                    if (activeSearch.trim()) {
                        displaySearchResults(filteredUsers, "No users match your search");
                    } else {
                        displaySearchResults(appState.allUsers, "No other users yet");
                    }
                }
            }
        )
        .subscribe();


    appState.friendsChannel = supabaseClient
        .channel("friends-live-updates")
        .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "friends" },
            async () => {
                await loadFriendRequests();
                await loadUsers();
                await checkFriendStatus();
            }
        )
        .subscribe();

    console.log("start live updates is called");
}

export async function subscribeToMessages(conversationUuid) {
    appState.messageSubscriptionTask = appState.messageSubscriptionTask.then(async () => {
        const previousChannel = appState.messageChannel;
        const previousTalkieChannel = appState.talkieMessagesChannel;
        appState.messageChannel = null;
        appState.talkieMessagesChannel = null;

        if (previousChannel) {
            await supabaseClient.removeChannel(previousChannel);
        }

        if (previousTalkieChannel) {
            await supabaseClient.removeChannel(previousTalkieChannel);
        }

        if (appState.realtimeCleanupStarted || conversationUuid !== appState.currentConversationUuid) {
            return;
        }

        const newChannel = supabaseClient
            .channel(`chat-${conversationUuid}`)
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "messages",
                    filter: `conversation_id=eq.${conversationUuid}`
                },
                // changes
                async (payload) => {
                    console.log("Change detected:", payload.eventType);

                    // safety
                    if (conversationUuid !== appState.currentConversationUuid) {
                        return;
                    }

                    if (payload.eventType === "INSERT") {
                        await appendMessage(payload.new);
                    }

                    if (payload.eventType === "DELETE") {
                        const deletedElement = document.querySelector(`[data-message-id="${payload.old.id}"]`);
                        deletedElement?.remove();
                    }
                }
            )
            .subscribe();

        appState.messageChannel = newChannel;
    });

    await appState.messageSubscriptionTask;
}

export async function subscribeToTalkieRealtime(conversationUuid) {
    appState.messageSubscriptionTask = appState.messageSubscriptionTask.then(async () => {

        const previousMessageChannel = appState.messageChannel;
        const previousTalkieChannel = appState.talkieMessagesChannel;

        appState.messageChannel = null;
        appState.talkieMessagesChannel = null;

        if (previousMessageChannel) {
            await supabaseClient.removeChannel(previousMessageChannel);
        }

        if (previousTalkieChannel) {
            await supabaseClient.removeChannel(previousTalkieChannel);
        }


        if (
            appState.realtimeCleanupStarted ||
            !appState.currentUuid ||
            conversationUuid !== appState.currentConversationUuid
        ) {
            return;
        }

        const newChannel = supabaseClient
            .channel(`chat-${conversationUuid}`)
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "talkie_messages",
                    filter: `user_id=eq.${appState.currentUuid}`
                },
                // changes
                async (payload) => {
                    console.log("Change detected:", payload.eventType);

                    // safety
                    if (conversationUuid !== appState.currentConversationUuid) {
                        return;
                    }

                    if (payload.eventType === "INSERT") {
                        appendTalkieMessage(payload.new);
                        toggleResetBtn(false);

                        if (payload.new.role === "user") {
                            const messageInput = document.getElementById("user-message");

                            // Clear the submitted draft after the database confirms it was saved.
                            if (messageInput?.value.trim() === payload.new.message) {
                                messageInput.value = "";
                            }
                        }
                    }

                }
            )
            .subscribe();

        appState.talkieMessagesChannel = newChannel;
    });

    await appState.messageSubscriptionTask;
}

export function refreshFriendPresence() {
    if (!appState.presenceChannel || !appState.currentChatUuid) return;

    const state = appState.presenceChannel.presenceState();
    const activeUsers = Object.values(state).flat();

    const friendIsOnline = activeUsers.some((presence) => presence.user_id === appState.currentChatUuid);
    updateFriendStatus(friendIsOnline);
}

export async function subscribeToPresence() {
    if (appState.realtimeCleanupStarted) {
        return;
    }

    const previousChannel = appState.presenceChannel;
    appState.presenceChannel = null;

    if (previousChannel) {
        await supabaseClient.removeChannel(previousChannel);
    }

    if (appState.realtimeCleanupStarted) {
        return;
    }

    const newChannel = supabaseClient
        // listening to the friend precense
        .channel("presence-lobby")
        .on("presence", { event: "sync" }, () => {
            refreshFriendPresence();
        })
        // brodcastng my own status
        .subscribe(async (status) => {
            if (status === "SUBSCRIBED") {
                await appState.presenceChannel.track({
                    user_id: appState.currentUuid,

                    // changed so its now dependent on the session user rather than chat itslef
                    username: appState.myUsername || "User",
                    online_at: new Date().toISOString()
                });
            }
        });

    appState.presenceChannel = newChannel;
    console.log("subscribe to presence is called");
}



// grabs the current visible tab
function getVisibleTabName() {
    const visibleTab = document.querySelector(".tab-content.is-visible");
    return visibleTab?.dataset.tabContent || "chats";
}
async function refreshUsernameDependentViews(changedProfileId = null, changedUsername = null) {

    // same safety handguard like spamming chat
    if (appState.isRefreshingUsernameViews) {
        return;
    }
    appState.isRefreshingUsernameViews = true;

    try {
        const visibleTab = getVisibleTabName();


        // load only the specific visble tabs to save 
        if (visibleTab === "chats") {
            await loadFriendRequests();
        }

        if (visibleTab === "friends") {
            await loadUsers();
            await loadFriendRequests();
        }

        // if friend changed Username change it realtime
        if (changedProfileId && changedProfileId === appState.currentChatUuid && changedUsername) {
            appState.currentChatUsername = changedUsername;
            updateCurrentConversationHeader();
        }

        if (changedProfileId && changedProfileId === appState.currentUuid) {
            await loadCurrentUserProfile();
        }
    } finally {
        appState.isRefreshingUsernameViews = false;
    }
}

async function checkFriendStatus() {

    if (!appState.currentUuid || !appState.currentChatUuid) return;

    let { data: friends, error } = await supabaseClient
        .from('friends')
        .select('id, status')

        .or(`and(user_id.eq.${appState.currentUuid},friend_id.eq.${appState.currentChatUuid}),and(user_id.eq.${appState.currentChatUuid},friend_id.eq.${appState.currentUuid})`)
        .maybeSingle();

    if (error) {
        console.error("Error checking friendship status:", error.message);
        return;
    }

    if (!friends || friends.status !== "accepted") {
        showPopUp("This chat is no longer available.");
        showEmptyChatPanel();

        if (appState.isMobile) {
            backButtonMobile();
        }
    }
}

function updateFriendStatus(isOnline) {
    const statusText = document.getElementById("friend-online-status");
    const onlineIcon = document.getElementById("online-icon");

    if (!statusText) {
        return;
    }
    if (!onlineIcon) {
        return;
    }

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
