import { supabaseClient } from "./core/supabaseClient.js";
import { registerSW } from "./core/registerServiceWorker.js";
registerSW();
import { state } from './state/appState.js';
import { showPopUp } from './ui/popup.js';
import { showChatsMobile, backButtonMobile, handleDeviceChange } from './ui/responsive.js';
import { 
    apiGetProfileStatus, 
    apiGetProfileDetails, 
    apiCheckProfileExists, 
    apiCreateProfile, 
    apiGetProfilesByIds 
} from './api/profiles.js';

import {
    apiGetConnectedUserIds,
    apiCheckExistingFriendRequest,
    apiCreateFriendRequest,
    apiGetFriendRequests,
    apiCancelFriendRequest,
    apiAcceptFriendRequest,
    apiDeclineFriendRequest,
    apiUnfriend,
    apiCheckFriendStatus
} from './api/friends.js';

import {
    apiSendMessage,
    apiGetMessageForDeletion,
    apiDeleteMessage,
    apiDeleteFileFromStorage,
    apiGetMessages,
    apiCreateSignedUrls,
    apiUploadFile,
    apiSendFileMessage
} from './api/messages.js';

import { 
    LOGIN_PAGE_URL, 
    checkUserSession, 
    createProfileRow, 
    loadCurrentUserProfile, 
    isUserActive 
} from './features/authProfile.js';

import {
    loadUsers,
    searchUsers,
    bindAddFriendButtons,
    loadFriendRequests,
    searchChatFriends,
    checkFriendStatus,
    bindFriendRequestButtons,
    bindCurrentFriendButtons,
    bindChatButtons
} from './features/friends.js';

import {
    showEmptyChatPanel,
    sendMessage,
    subscribeToPresence,
    cleanupRealtimeChannels,
    refreshUsernameDependentViews
} from './features/chat.js';



import { fetchUsers } from "./fetchData/fetchUsers.js";
import {
    displaySearchResults,
    displayFriendRequests,
    displayCurrentFriends,
    displayChatFriends
} from "./fetchData/friendLists.js";
import imageCompression from "browser-image-compression";

const mediaQuery = window.matchMedia("(max-width: 768px)");


export async function logOut() {
    cleanupRealtimeChannels(profilesChannel, friendsChannel);

    const { error } = await supabaseClient.auth.signOut({ scope: "local" });

    if (error) {
        console.log(error.message);
        return;
    }

    state.currentUuid = null;
    state.currentChatUuid = null;
    state.currentChatUsername = "";
    state.currentConversationUuid = null;
    state.allChatFriends = [];
    state.isRefreshingUsernameViews = false;


    window.location.replace(LOGIN_PAGE_URL);
}

const closeChatBtn = document.getElementById("btn-close-chat");

closeChatBtn.addEventListener("click", (event) => {
    showEmptyChatPanel();

    state.navigationVersion++;

    const url = new URL(window.location.href);
    url.searchParams.delete("chat");
    history.pushState({}, "", url)

    if (state.isMobile) {
        backButtonMobile();
    }
});




let userMessage = document.getElementById("user-message");
let btnSentMessage = document.getElementById("btn-send-message");


btnSentMessage.addEventListener("click", (event) => {
    event.preventDefault();
    sendMessage();
});





window.addEventListener("popstate", async () => {
    const url = new URL(window.location.href);
    const chatUserId = url.searchParams.get("chat");

    if (!chatUserId) {
        state.navigationVersion++;
        showEmptyChatPanel();

        if (state.isMobile) {
            backButtonMobile();
        }

        return;
    }

    const friend = state.allChatFriends.find((friendRow) => {
        const friendId = friendRow.user_id === state.currentUuid ? friendRow.friend_id : friendRow.user_id;

        return friendId === chatUserId;
    });

    if (!friend) {
        state.navigationVersion++;
        showEmptyChatPanel();

        if (state.isMobile) {
            backButtonMobile();
        }

        return;
    }

    await message(chatUserId, friend.other_username, false);
});


let profilesChannel = null;
let friendsChannel = null;

document.addEventListener("DOMContentLoaded", async () => {
    // safe-area timing bug — env() values aren't ready on cold launch
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            document.body.style.display = 'none';
            // eslint-disable-next-line no-unused-expressions
            document.body.offsetHeight; // force reflow
            document.body.style.display = '';
        });
    });

    const session = await checkUserSession();

    handleDeviceChange(mediaQuery);
    mediaQuery.addEventListener("change", handleDeviceChange);

    if (session && navigator.onLine) {
        await loadCurrentUserProfile();
        await loadUsers();
        await loadFriendRequests();

        const initialChatUserId = new URL(window.location.href)
            .searchParams
            .get("chat");

        if (initialChatUserId) {
            const friend = state.allChatFriends.find((friendRow) => {
                const friend_id = friendRow.user_id === state.currentUuid ? friendRow.friend_id : friendRow.user_id;

                return friend_id === initialChatUserId;
            });

        }


        bindAddFriendButtons();
        bindFriendRequestButtons();
        bindCurrentFriendButtons();
        bindChatButtons();
    }

    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    userMessage.addEventListener('keydown', function (event) {
        if (!isMobile) {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
            }
        }

    });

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

    const fileButton = document.getElementById("btn-message-files");
    const fileInput = document.getElementById("message-files");

    fileButton.addEventListener("click", () => {
        fileInput.click();
    });

    fileInput.addEventListener('change', async function () {
        if (this.files.length === 0) return;

        const file = this.files[0];

        const fileName = file.name.toLowerCase();
        const dangerousExtensions = ['.exe', '.bat', '.cmd', '.sh', '.msi', '.com', '.scr', '.vbs'];
        const isDangerous = dangerousExtensions.some(ext => fileName.endsWith(ext));

        if (isDangerous) {
            showPopUp("Executable and script files are not allowed");
            this.value = "";
            return;
        }

        let customType = "file";

        if (file.type.startsWith('image/')) {
            customType = "image";
        } else if (file.type.startsWith('video/')) {
            customType = "video";
        } else if (file.type.startsWith('audio/')) {
            customType = "audio";
        }

        if (customType === "image") {
            if (file.size > 20 * 1024 * 1024) {
                showPopUp("Image is too large! Maximum raw size allowed is 20MB.");
                this.value = "";
                return;
            }

            compressImage(file, customType);
            return;
        } else if (customType === "video") {
            if (file.size > 25 * 1024 * 1024) {
                showPopUp("Video must be less than 25MB.");
                this.value = "";
                return;
            }

        } else {
            if (file.size > 15 * 1024 * 1024) {
                showPopUp("File must be less than 15MB.");
                this.value = "";
                return;
            }
        }

        fileButton.disabled = true;
        await uploadFile(file, customType);
        fileButton.disabled = false;
        this.value = "";
    });

    async function compressImage(file, customType) {

        const options = {
            maxSizeMB: 1,
            useWebWorker: true,
            maxIteration: 2
        };

        try {
            const compressedFile = await imageCompression(file, options);
            await uploadFile(compressedFile, customType)
        } catch (error) {
            console.error("Image upload failed:", error);
            showPopUp("Image upload failed.");
        }
    }

    async function uploadFile(file, customType) {
        if (!state.currentChatUuid || !(await isUserActive(state.currentChatUuid))) {
            showPopUp("This user account is currently deactivated, Cannot send message or files");
            return;
        }

        const fileName = file.name.toLowerCase();
        const filePath = `uploads/${Date.now()}-${file.name}`;


        const { data: uploadData, error: uploadError } = await apiUploadFile(filePath, file);

        if (uploadError) {
            console.error("Upload Error:", uploadError.message);
            return;
        }

        const { data, error: insertError } = await apiSendFileMessage(state.currentUuid, state.currentChatUuid, state.currentConversationUuid, customType, fileName, uploadData.path);

        if (insertError) {
            console.error("Upload Error:", insertError.message);
            showPopUp("File message failed to save.");
            return;
        }


        showPopUp("File Has Been Sent.");
    }


    profilesChannel = supabaseClient
        .channel("profiles-live-updates")
        .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "profiles" },
            async (payload) => {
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
            }
        )
        .subscribe();

    friendsChannel = supabaseClient
        .channel("friends-live-updates")
        .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "friends" },
            async () => {
                await loadFriendRequests();
                await checkFriendStatus();
            }
        )
        .subscribe();

    const logoutButton = document.getElementById("btn-logout");

    if (logoutButton) {
        logoutButton.addEventListener("click", logOut);
    }

    supabaseClient.auth.onAuthStateChange((_event, session) => {
        if (!session) {
            window.location.replace(LOGIN_PAGE_URL);
        }
    });
});

window.addEventListener("beforeunload", () => {
    cleanupRealtimeChannels(profilesChannel, friendsChannel);
});