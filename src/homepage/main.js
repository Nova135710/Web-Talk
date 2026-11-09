import { supabaseClient } from "../config/supabaseClient.js";
import { appState } from "./state/appState.js";
import { checkUserSession } from "./auth/checkSessionHomePage.js";
import { createProfileRow } from "./profile/createProfile.js";
import { loadCurrentUserProfile } from "./profile/loadProfile.js";
import { cleanupRealtimeChannels } from "./realtime/realTimeClean.js";
import {
    loadFriendRequests,
    loadUsers,
    searchChatFriends,
    searchUsers
} from "./friends/friendLoaders.js";
import {
    backButtonMobile,
    handleDeviceChange,
    showEmptyChatPanel,
} from "./chat/chatPanel.js";
import { 
    sendMessage
} from "./chat/messages.js";
import {
    startLiveUpdates,
    subscribeToPresence
} from "./realtime/channels.js";
import { message } from "./chat/openChat.js";
import { 
bindAddFriendButtons,
bindFriendRequestButtons,
bindCurrentFriendButtons,
bindChatButtons
} from "./friends/friendButtons.js";
import { initializeFileUpload } from "./chat/fileUpload.js";
import {
    displayChatFriends,
    displaySearchResults
} from "./ui/friendLists.js";

const closeChatBtn = document.getElementById("btn-close-chat");

if (closeChatBtn) {
    closeChatBtn.addEventListener("click", () => {
    
    showEmptyChatPanel();

    appState.navigationVersion++;

    const url = new URL(window.location.href);
    url.searchParams.delete("chat");
    history.pushState({}, "", url)

    if (appState.isMobile) {
        backButtonMobile();
    }
});
}

// if users clicks the button then send the message
let btnSentMessage = document.getElementById("btn-send-message");

if (btnSentMessage) {
    btnSentMessage.addEventListener("click", () => {
    sendMessage();
});
}

window.addEventListener("popstate", async () => {
    const url = new URL(window.location.href);
    const chatUserId = url.searchParams.get("chat");

    if (!chatUserId) {
        appState.navigationVersion++;
        showEmptyChatPanel();

        if (appState.isMobile) {
            backButtonMobile();
        }

        return;
    }

    const friend = appState.allChatFriends.find((friendRow) => {
        const friendId = friendRow.user_id === appState.currentUuid ? friendRow.friend_id : friendRow.user_id;

        return friendId === chatUserId;
    });

    if (!friend) {
        appState.navigationVersion++;
        showEmptyChatPanel();

        if (appState.isMobile) {
            backButtonMobile();
        }

        return;
    }

    await message(chatUserId, friend.other_username, false);
});

document.addEventListener("DOMContentLoaded", async () => {

    // wait tiny bit so browser can finish current chores
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            // hides everything
            document.body.style.display = 'none';
            // forces browser to stop and think about hidden screen and clres any invisible visual glitches
            document.body.offsetHeight;
            // show everything again at speed of light
            document.body.style.display = '';
        });
    });

    const session = await checkUserSession(appState, appState.loginPageUrl);

    handleDeviceChange(appState.mediaQuery);
    appState.mediaQuery.addEventListener("change", handleDeviceChange);

    if (session && navigator.onLine) {
        await createProfileRow(session);

        await loadCurrentUserProfile();

        subscribeToPresence();

        await loadUsers();

        await loadFriendRequests();


        const initialChatUserId = new URL(window.location.href)
            .searchParams
            .get("chat");

        if (initialChatUserId) {
            const friend = appState.allChatFriends.find((friendRow) => {
                const friend_id = friendRow.user_id === appState.currentUuid ? friendRow.friend_id : friendRow.user_id;

                return friend_id === initialChatUserId;
            });

            if (friend) {
                await message(initialChatUserId, friend.other_username, false);
            };
        }


        bindAddFriendButtons();
        bindFriendRequestButtons();
        bindCurrentFriendButtons();
        bindChatButtons();
    }

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    const userMessage = document.getElementById("user-message");

    // to create a new line when sending message
    if (userMessage) {
        userMessage.addEventListener('keydown', function (event) {
            if (!isMobile) {
                if (event.key === 'Enter' && !event.shiftKey) {
                    sendMessage();
                }
            }
        });
    }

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
            displayChatFriends(results, appState.currentUuid);
        });
    }

    initializeFileUpload();

    startLiveUpdates(searchInput);

    supabaseClient.auth.onAuthStateChange((_event, session) => {
        if (!session) {
            window.location.replace(appState.loginPageUrl);
        }
    });
});

window.addEventListener("beforeunload", () => {
    cleanupRealtimeChannels();
});