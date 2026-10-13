import { supabaseClient } from "./core/supabaseClient.js";
import { registerSW } from "./core/registerServiceWorker.js";
registerSW();

import { state } from './state/appState.js';



import { fetchUsers } from "./fetchData/fetchUsers.js";
import {
    displaySearchResults,
    displayFriendRequests,
    displayCurrentFriends,
    displayChatFriends
} from "./fetchData/friendLists.js";
import imageCompression from "browser-image-compression";

const LOGIN_PAGE_URL = "/index.html";



const mediaQuery = window.matchMedia("(max-width: 768px)");

function getUsernameFromEmail(email) {
    if (!email) return "new_user";
    return email.split("@")[0];
}

async function checkUserSession() {
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError || !sessionData?.session) {
        window.location.replace(LOGIN_PAGE_URL);
        return null;
    }

    const userUUID = sessionData.session.user.id;
    state.currentUuid = userUUID;

    const { data: profile, error: profileError } = await supabaseClient
        .from('profiles')
        .select('status')
        .eq('id', userUUID)
        .maybeSingle();

    if (profileError) {
        console.error('Failed to load profile:', profileError?.message);

        // keep the local session when profile request fail
        // a temporary network or supabase error should not sign out the user
        return sessionData.session
    }


    if (!profile) {
        return sessionData.session;
    }

    if (profile?.status === false) {
        await supabaseClient.auth.signOut();
        alert("Account is currently Deactivated\n\nEmail: jobparado06@gmail.com with the subject Account Reactivation Webtalk for account to be active again");
        window.location.replace(LOGIN_PAGE_URL);
        return null;
    }


    return sessionData.session;
}

async function createProfileRow(session) {
    const user = session.user;
    const username = getUsernameFromEmail(user.email);

    const { data: existingProfile, error: checkError } = await supabaseClient
        .from("profiles")
        .select("id, username")
        .eq("id", user.id)
        .maybeSingle();

    if (existingProfile) {
        return;
    }

    const { error } = await supabaseClient
        .from("profiles")
        .insert(
            {
                id: user.id,
                email: user.email ?? null,
                username: username,
                status: true,
            }
        );

    if (error) {
        console.error("Profile creation failed", error.message);
    }
}

export async function logOut() {
    await cleanupRealtimeChannels();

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

export async function loadCurrentUserProfile() {
    const { data: userData, error: userError } = await supabaseClient.auth.getUser();

    if (userError || !userData.user) {
        window.location.replace(LOGIN_PAGE_URL);
        return;
    }

    const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("email, username, id")
        .eq("id", userData.user.id)
        .maybeSingle();

    if (profileError) {
        console.error("Failed to load profile:", profileError.message);
        return;
    }

    if (!profile) {
        return;
    }

    const usernameInput = document.getElementById("username");
    const emailInput = document.getElementById("email");

    if (usernameInput) {
        usernameInput.value = profile?.username ?? "";
    }

    if (emailInput) {
        emailInput.value = profile?.email ?? "";
    }

}


async function getConnectedUserIds() {
    if (!state.currentUuid) {
        return new Set();
    }

    const { data, error } = await supabaseClient
        .from("friends")
        .select("user_id, friend_id")
        .or(`user_id.eq.${state.currentUuid},friend_id.eq.${state.currentUuid}`);

    if (error) {
        console.error("Failed to load existing friend relationships:", error.message);
        return new Set();
    }

    const connectedIds = new Set();
    (data || []).forEach((row) => {
        if (row.user_id && row.user_id !== state.currentUuid) {
            connectedIds.add(row.user_id);
        }
        if (row.friend_id && row.friend_id !== state.currentUuid) {
            connectedIds.add(row.friend_id);
        }
    });

    return connectedIds;
}

async function isUserActive(userId) {
    const { data: profile, error } = await supabaseClient
        .from("profiles")
        .select("status")
        .eq("id", userId)
        .maybeSingle();

    if (error || !profile) {
        return false;
    }

    return profile.status === true;
}

async function loadUsers() {
    const users = await fetchUsers();
    const connectedIds = await getConnectedUserIds();

    state.allUsers = (users || []).filter((user) => !connectedIds.has(user.id));

    displaySearchResults(state.allUsers, "No other users yet");
}

function searchUsers(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();

    if (!normalized) {
        return state.allUsers;
    }

    return state.allUsers.filter((user) => user.username?.toLowerCase().includes(normalized));
}


function bindAddFriendButtons() {
    const resultsContainer = document.getElementById("search-results");

    if (!resultsContainer) {
        console.error("search-results not found");
        return;
    }

    resultsContainer.addEventListener("click", (event) => {
        const clickedButton = event.target.closest("button[data-user-id]");
        if (!clickedButton) return;

        const targetUserUuid = clickedButton.dataset.userId;


        sendFriendRequest(targetUserUuid);
    });
}

async function sendFriendRequest(targetUserUuid) {
    if (!targetUserUuid || targetUserUuid === state.currentUuid) {
        showPopUp("Invalid friend target.");
        return;
    }

    const { data: existingRows, error: existingError } = await supabaseClient
        .from("friends")
        .select("id")
        .or(`and(user_id.eq.${state.currentUuid},friend_id.eq.${targetUserUuid}),and(user_id.eq.${targetUserUuid},friend_id.eq.${state.currentUuid})`)
        .limit(1);

    if (existingError) {
        showPopUp(`Failed to validate existing request: ${existingError.message}`);
        return;
    }

    if (existingRows && existingRows.length > 0) {
        await loadUsers();
        showPopUp("This user is already in your friend flow.");
        return;
    }

    const { data, error } = await supabaseClient
        .from("friends")
        .insert([
            { user_id: state.currentUuid, friend_id: targetUserUuid, status: "pending" },
        ])
        .select()
        .single();

    if (error) {
        if (error.code === "23505") {
            showPopUp("Friend request already exists.");
            return;
        }

        showPopUp(`Failed to send friend request: ${error.message}`);
        return;
    }

    showPopUp(`Friend request created`);
    await loadFriendRequests();
    await loadUsers();
}

export function showPopUp(text) {
    const popupContainer = document.getElementById("container-top");

    if(!popupContainer) {
        return;
    }

    popupContainer.textContent = "";

    const alertDiv = document.createElement("div");
    alertDiv.className = "alert alert-primary";
    alertDiv.setAttribute("role", "alert");
    alertDiv.textContent = text;

    popupContainer.appendChild(alertDiv);

    // cancel the old timer so it cannot remove this new popup early.
    clearTimeout(window.webTalkPopupTimeout);

    // start a fresh five second timer for the newest popup.
    window.webTalkPopupTimeout = setTimeout(() => {
        popupContainer.textContent = "";
    }, 5000);
}

async function fetchFriendRequests() {
    // No logged-in user means there is nothing to load.
    if (!state.currentUuid) {
        return [];
    }

    // Get friend requests involving the current user.
    const { data: requests, error: requestsError } = await supabaseClient
        .from("friends")
        .select("id, user_id, friend_id, status, created_at")
        .or(`user_id.eq.${state.currentUuid},friend_id.eq.${state.currentUuid}`)
        .order("created_at", { ascending: false });

    // Stop if the request failed.
    if (requestsError) {
        console.error("Failed to fetch friend requests:", requestsError.message);
        showPopUp(`Failed to load friend requests: ${requestsError.message}`);
        return [];
    }

    // No friends or requests found.
    if (!requests || requests.length === 0) {
        return [];
    }

    // Collect the IDs of everyone in the friend relationships.
    const uniqueUserIds = [...new Set(
        requests.flatMap((requestRow) => [
            requestRow.user_id,
            requestRow.friend_id
        ])
    )];

    // Get usernames for those users.
    const { data: profileRows, error: profilesError } = await supabaseClient
        .from("profiles")
        .select("id, username")
        .in("id", uniqueUserIds);

    // Stop if the profile lookup failed.
    if (profilesError) {
        console.error("Failed to fetch usernames:", profilesError.message);
        showPopUp(`Failed to load usernames: ${profilesError.message}`);
        return [];
    }

    // Make a lookup table so we can find a username using a user ID.
    const usernameById = new Map(
        (profileRows || []).map((profile) => [
            profile.id,
            profile.username
        ])
    );

    // Add the sender and receiver usernames to each request.
    // Deactivated users are intentionally kept here so old chats remain visible.
    return requests.map((requestRow) => ({
        ...requestRow,
        sender_username:
            usernameById.get(requestRow.user_id) || "Unknown user",
        receiver_username:
            usernameById.get(requestRow.friend_id) || "Unknown user",
    }));
}

function searchChatFriends(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();

    if (!normalized) {
        return state.allChatFriends;
    }

    return state.allChatFriends.filter((friendRow) =>
        (friendRow.other_username || "").toLowerCase().includes(normalized)
    );
}

async function loadFriendRequests() {
    const requests = await fetchFriendRequests();
    const acceptedFriends = requests.filter((requestRow) => requestRow.status === "accepted");
    const pendingRequests = requests.filter((requestRow) => requestRow.status === "pending");

    state.allChatFriends = acceptedFriends.map((requestRow) => ({
        ...requestRow,
        other_username: requestRow.user_id === state.currentUuid
            ? requestRow.receiver_username
            : requestRow.sender_username,
    }));

    displayChatFriends(state.allChatFriends, state.currentUuid);
    displayCurrentFriends(acceptedFriends, state.currentUuid);
    displayFriendRequests(pendingRequests, state.currentUuid);
}

function getVisibleTabName() {
    const visibleTab = document.querySelector(".tab-content.is-visible");
    return visibleTab?.dataset.tabContent || "chats";
}

function updateCurrentConversationHeader() {
    const friendName = document.getElementById("friend-name");

    if (!friendName) {
        return;
    }

    const displayName = state.currentChatUsername
        ? state.currentChatUsername.charAt(0).toUpperCase() + state.currentChatUsername.slice(1)
        : "Friend Name";

    friendName.textContent = displayName;
}

async function refreshUsernameDependentViews(changedProfileId = null, changedUsername = null) {
    if (state.isRefreshingUsernameViews) {
        return;
    }

    state.isRefreshingUsernameViews = true;

    try {
        const visibleTab = getVisibleTabName();

        if (visibleTab === "chats") {
            await loadFriendRequests();
        }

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

function showChatPanel() {
    const content1 = document.querySelector(".content-1");
    const content2 = document.querySelector(".content-2");

    if (content1) {
        content1.style.display = "none";
    }

    if (content2) {
        content2.classList.add("is-visible");
    }

    // Force layout reflow so env(safe-area-inset-bottom) recalculates on PWA
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            const bottomArea = document.querySelector(".bottom-area");
            if (bottomArea) {
                bottomArea.style.paddingBottom = '';
                void bottomArea.offsetHeight;
                bottomArea.style.paddingBottom = 'calc(10px + env(safe-area-inset-bottom))';
            }
        });
    });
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

function showEmptyChatPanel() {
    const content1 = document.querySelector(".content-1");
    const content2 = document.querySelector(".content-2");
    const messageContainer = document.getElementById("message-container");
    const friendName = document.getElementById("friend-name");

    if (content1) {
        content1.style.display = "flex";
    }

    if (content2) {
        content2.classList.remove("is-visible");
    }

    if (messageContainer) {
        messageContainer.textContent = "";
    }

    if (friendName) {
        friendName.textContent = "Friend Name";
    }

    state.currentChatUuid = null;
    state.currentChatUsername = "";
    state.currentConversationUuid = null;
}

async function handleFriendRequestAction(action, requestId, targetUserId = null, targetUsername = "") {
    if (!requestId) {
        showPopUp("Missing request id.");
        return;
    }

    if (action === "cancel") {
        const { data, error } = await supabaseClient
            .from("friends")
            .delete()
            .eq("id", requestId)
            .eq("user_id", state.currentUuid)
            .eq("status", "pending")
            .select("id");

        if (error) {
            showPopUp(`Cancel failed: ${error.message}`);
            return;
        }

        if (!data || data.length === 0) {
            showPopUp("Cancel failed: no request was removed. Check RLS policy.");
            return;
        }

        showPopUp("Friend request canceled.");
        await loadFriendRequests();
        await loadUsers();
        return;
    }

    if (action === "accept") {
        const { data, error } = await supabaseClient
            .from("friends")
            .update({ status: "accepted" })
            .eq("id", requestId)
            .eq("friend_id", state.currentUuid)
            .eq("status", "pending")
            .select("id");

        if (error) {
            showPopUp(`Accept failed: ${error.message}`);
            return;
        }

        if (!data || data.length === 0) {
            showPopUp("Accept failed: no request was updated. Check RLS policy.");
            return;
        }

        showPopUp("Friend request accepted.");
        await loadFriendRequests();
        await loadUsers();
        return;
    }

    if (action === "decline") {
        const { data, error } = await supabaseClient
            .from("friends")
            .delete()
            .eq("id", requestId)
            .eq("friend_id", state.currentUuid)
            .eq("status", "pending")
            .select("id");

        if (error) {
            showPopUp(`Decline failed: ${error.message}`);
            return;
        }

        if (!data || data.length === 0) {
            showPopUp("Decline failed: no request was removed. Check RLS policy.");
            return;
        }

        showPopUp("Friend request declined.");
        await loadFriendRequests();
        await loadUsers();
        return;
    }

    if (action === "unfriend") {
        if(!confirm("Remove this friend? You'll need to send a new request to add them again.")) {
            return;
        }

        const { data, error } = await supabaseClient
            .from("friends")
            .delete()
            .eq("id", requestId)
            .eq("status", "accepted")
            .or(`user_id.eq.${state.currentUuid},friend_id.eq.${state.currentUuid}`)
            .select("id");

        if (error) {
            showPopUp(`Unfriend failed: ${error.message}`);
            return;
        }

        if (!data || data.length === 0) {
            showPopUp("Unfriend failed: no row was deleted.");
            return;
        }

        showEmptyChatPanel();
        showPopUp("Friend removed.");
        await loadFriendRequests();
        await loadUsers();
        return;
    }

    if (action === "message") {
        message(targetUserId, targetUsername);
    }
}

async function checkFriendStatus() {

    if(!state.currentUuid || !state.currentChatUuid) return;

    let { data: friends, error } = await supabaseClient
    .from('friends')
    .select('id, status')
    
    .or(`and(user_id.eq.${state.currentUuid},friend_id.eq.${state.currentChatUuid}),and(user_id.eq.${state.currentChatUuid},friend_id.eq.${state.currentUuid})`)
    .maybeSingle();

    if(error) {
        console.error("Error checking friendship status:", error.message);
        return;
    }

    if (!friends || friends.status !== "accepted") {
        showPopUp("This chat is no longer available.");
        showEmptyChatPanel();
    }
}

async function message(targetUserId, targetUsername, updateHistory = true) {
    const currentNavigationVersion = ++state.navigationVersion;

    state.currentChatUuid = targetUserId;
    state.currentChatUsername = targetUsername;

    let messageId = [state.currentUuid, state.currentChatUuid].sort().join("_");
    state.currentConversationUuid = messageId;

    if (updateHistory) {
        const url = new URL(window.location.href);
        url.searchParams.set("chat", targetUserId);
        history.pushState(
            { chatUserId: targetUserId},
            "",
            url
        );
    }

    showChatPanel();
    updateCurrentConversationHeader();

    await subscribeToMessages(state.currentConversationUuid);

    if(currentNavigationVersion !== state.navigationVersion) {
        return;
    }

    await loadMessage(state.currentConversationUuid, currentNavigationVersion);

    if(currentNavigationVersion !== state.navigationVersion) {
        return;
    }

    refreshFriendPresence();

    if (state.isMobile) {
        showChatsMobile();
    }
    return;
}

function bindFriendRequestButtons() {
    const requestList = document.getElementById("friend-request-list");

    if (!requestList) {
        console.error("friend-request-list not found");
        return;
    }

    requestList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-request-id][data-action]");
        if (!clickedButton) return;

        const requestId = clickedButton.dataset.requestId;
        const action = clickedButton.dataset.action;

        const targetUserId = clickedButton.dataset.targetUserId || null;
        const targetUsername = clickedButton.dataset.targetUsername || "";

        await handleFriendRequestAction(action, requestId, targetUserId, targetUsername);
    });
}

function bindCurrentFriendButtons() {
    const currentFriendsList = document.getElementById("current-friends-list");

    if (!currentFriendsList) {
        console.error("current-friends-list not found");
        return;
    }

    currentFriendsList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-request-id][data-action]");
        if (!clickedButton) return;

        const requestId = clickedButton.dataset.requestId;
        const action = clickedButton.dataset.action;

        const targetUserId = clickedButton.dataset.targetUserId || null;
        const targetUsername = clickedButton.dataset.targetUsername || "";

        await handleFriendRequestAction(action, requestId, targetUserId, targetUsername);
    });
}

function bindChatButtons() {
    const chatList = document.getElementById("chat-list");

    if (!chatList) {
        console.error("chat-list not found");
        return;
    }

    chatList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-request-id][data-action]");


        if (clickedButton) {
            const requestId = clickedButton.dataset.requestId;
            const action = clickedButton.dataset.action;
            const targetUserId = clickedButton.dataset.targetUserId || null;
            const targetUsername = clickedButton.dataset.targetUsername || "";

            await handleFriendRequestAction(action, requestId, targetUserId, targetUsername);

            return;
        }

        // open chat if the main button was not clicked so theres 2 way to open it
        const clickedRow = event.target.closest("li.current-chat");

        if(!clickedRow) {
            return;
        }

        await message(clickedRow.dataset.targetUserId, clickedRow.dataset.targetUsername);
    });
}

let userMessage = document.getElementById("user-message");
let btnSentMessage = document.getElementById("btn-send-message");


btnSentMessage.addEventListener("click", (event) => {
    event.preventDefault();
    sendMessage();
});

async function sendMessage() {
    if (!state.currentChatUuid || !(await isUserActive(state.currentChatUuid))) {
        showPopUp("This user account is currently deactivated, Cannot send message or files");
        return;
    }

    if (userMessage.value && userMessage.value.trim().length > 0) {
        const actualMessage = userMessage.value;
        userMessage.value = "";
        userMessage.blur();
        userMessage.focus();

        const { data, error } = await supabaseClient
            .from('messages')
            .insert([
                {
                    sender_id: state.currentUuid,
                    receiver_id: state.currentChatUuid,
                    message: actualMessage,
                    conversation_id: state.currentConversationUuid,
                    type: "text"
                },
            ])
            .select()

        if (error) {
            console.error("Failed to send message: ", error.message);
            showPopUp("Message failed to send.");
            return
        }
    } else {
        showPopUp("Please Enter a message");
    }

}

function addLongPressListener(element) {
    let pressTimer;

    const startPress = (e) => {
        pressTimer = window.setTimeout(async () => {
            const messageId = element.dataset.messageId;
            const confirmDelete = confirm("Delete your selected message?");
            if (confirmDelete) {


                let { data: messages, error } = await supabaseClient
                    .from('messages')
                    .select('type,file_name,storage_path')
                    .eq('id', messageId)
                    .single() 
                    
                showPopUp("Message Successfully deleted");

                if (error || !messages) {
                    console.error("Error loading message:", error?.message || "Message not found");
                    return;
                }

                if (messages.type !== "text") {
                    await DeleteFileFromBucket(messages.storage_path, messages.file_name);
                }

                const { error: deleteError } = await supabaseClient
                    .from('messages')
                    .delete()
                    .eq('id', messageId)
                    .eq("sender_id", state.currentUuid);

                if (deleteError) {
                    console.error("Error deleting message row:", deleteError.message);
                } else {
                    element.remove();
                }
            }
        }, 1500);
    };

    const cancelPress = () => clearTimeout(pressTimer);

    element.addEventListener('mousedown', startPress);
    element.addEventListener('mouseup', cancelPress);
    element.addEventListener('mouseleave', cancelPress);
    element.addEventListener('touchstart', startPress);
    element.addEventListener('touchend', cancelPress);
}



async function DeleteFileFromBucket(storagePath, fallbackFileName) {
    const pathToDelete = storagePath || (fallbackFileName ? `uploads/${fallbackFileName}` : null);

    if (!pathToDelete) {
        console.error("Error Deleting From Bucket: missing storage path");
        return;
    }

    const { error } = await supabaseClient
        .storage
        .from('chat_files')
        .remove([pathToDelete]);

    if (error) {
        console.error("Error Deleting From Bucket:", error.message);
    }
}

function scrollMessageContainerToBottom(messageContainer) {
    if (!messageContainer) {
        return;
    }

    requestAnimationFrame(() => {
        messageContainer.scrollTop = messageContainer.scrollHeight;

        requestAnimationFrame(() => {
            messageContainer.scrollTop = messageContainer.scrollHeight;
        });
    });
}

async function loadMessage(expectedConversationUuid = state.currentConversationUuid, expectedNavigationVersion = state.navigationVersion) {

    if (!expectedConversationUuid) {
        return;
    }

    let { data: messages, error } = await supabaseClient
        .from('messages')
        .select('id, created_at, sender_id, message, type, file_path, file_name, storage_path')
        .eq('conversation_id', expectedConversationUuid)
        .order('created_at', { ascending: true })

    if (error) {
        console.error("failed to load messages");
        return;
    } else {
        if (expectedConversationUuid !== state.currentConversationUuid || expectedNavigationVersion !== state.navigationVersion) {
            return;
        }

        let messageContainer = document.getElementById("message-container");
        const fragment = document.createDocumentFragment();

        const filePaths = messages
            .filter(msg => msg.type !== "text" && msg.storage_path)
            .map(msg => msg.storage_path);

        let signedUrlMap = {};

        if (filePaths.length > 0) {
            const { data: signedUrls, error: signedError } = await supabaseClient
                .storage
                .from('chat_files')
                .createSignedUrls(filePaths, 3600); // 1 hour expiration of temporary url of files

            if (signedError) {
                console.error("Failed to create signed URLs:", signedError.message);
            } else {
                signedUrls.forEach(item => {
                    if (item.signedUrl) {
                        signedUrlMap[item.path] = item.signedUrl;
                    }
                });
            }
        }

        messages.forEach((msg) => {

            const div = document.createElement("div");
            div.dataset.messageId = msg.id;

            if (msg.sender_id === state.currentUuid) {
                addLongPressListener(div);
            }

            div.classList.add("d-flex", "flex-column", msg.sender_id === state.currentUuid ? "align-items-end" : "align-items-start", "mb-3", "msg-container");

            const timeMessage = document.createElement("p");
            timeMessage.classList.add("mb-0", "text-nowrap", "time-hover");

            const userLocale = navigator.language || "en-PH";

            const localTime = new Intl.DateTimeFormat(userLocale, {
                dateStyle: "medium",
                timeStyle: "short",
            }).format(new Date(msg.created_at));

            timeMessage.textContent = localTime;
            timeMessage.style.color = "#a6abb1";
            timeMessage.style.fontSize = "13px";

            // added braces so the every element doenst conflict on my switch lol
            switch (msg.type) {
                case "text": {
                    const message = document.createElement("p");

                    message.classList.add("mb-0", msg.sender_id === state.currentUuid ? "bg-primary" : "some-class", "p-2");
                    message.style.borderRadius = "5px";
                    if (msg.sender_id !== state.currentUuid) {
                        message.style.backgroundColor = "#4d4d4d";
                    }
                    message.style.whiteSpace = "pre-wrap";
                    message.style.wordBreak = "break-word";
                    message.style.maxWidth = "90%";
                    message.textContent = msg.message;

                    div.append(timeMessage, message);
                    break;
                }
                case "image": {
                    const image = document.createElement("img");

                    const imageUrl = signedUrlMap[msg.storage_path] || ""

                    image.src = imageUrl;
                    image.style.borderRadius = "10px";
                    image.loading = "eager";
                    image.decoding = "async";
                    image.style.width = "250px";
                    image.addEventListener("load", () => {
                        scrollMessageContainerToBottom(messageContainer);
                    });

                    image.style.cursor = "pointer";
                    image.title = "Open image in a new tab";

                    image.addEventListener("click", () => {
                        if(imageUrl) {
                            window.open(imageUrl, "_blank", "noopener,noreferrer");
                        }
                    });

                    div.append(timeMessage, image);

                    break;
                }
                case "file": {
                    const link = document.createElement("p");

                    link.classList.add("mb-0", "bg-primary", "p-2");
                    link.style.borderRadius = "5px";
                    link.style.maxWidth = "90%";

                    const anchor = document.createElement("a");
                    anchor.style.color = "#DEE3E9";
                    anchor.href = signedUrlMap[msg.storage_path] || "#";
                    anchor.textContent = msg.file_name;
                    anchor.target = "_blank";
                    link.append(anchor);

                    div.append(timeMessage, link);
                    break;
                }
                case "video": {
                    const video = document.createElement("video");

                    video.style.borderRadius = "10px";
                    video.style.width = "300px";
                    video.controls = true;
                    video.preload = "metadata";
                    video.addEventListener("loadedmetadata", () => {
                        scrollMessageContainerToBottom(messageContainer);
                    });

                    const source = document.createElement("source");
                    source.src = signedUrlMap[msg.storage_path] || "";

                    // allows any videos to fetch such as .webm video  
                    source.type = msg.mime_type || "video/mp4";

                    video.append(source);
                    div.append(timeMessage, video);
                    break;
                }
                case "audio": {
                    const audio = document.createElement("audio");

                    audio.controls = true;
                    audio.preload = "metadata";
                    audio.addEventListener("loadedmetadata", () => {
                        scrollMessageContainerToBottom(messageContainer);
                    });

                    const source = document.createElement("source");
                    source.src = signedUrlMap[msg.storage_path] || "";

                    // allows any videos to fetch such as .ogg/.wav for audio
                    source.type = msg.mime_type || "audio/mpeg";

                    audio.append(source);
                    div.append(timeMessage, audio);
                    break;
                }
                default: {
                    const message = document.createElement("p");

                    message.classList.add("mb-0", "bg-primary", "p-1");
                    message.style.borderRadius = "5px";
                    message.style.whiteSpace = "pre-wrap";
                    message.style.wordBreak = "break-word";
                    message.style.maxWidth = "90%";
                    message.textContent = "Error Message";

                    div.append(timeMessage, message);
                }
            }

            fragment.appendChild(div);
        });
        if (expectedConversationUuid !== state.currentConversationUuid || expectedNavigationVersion !== state.navigationVersion) {
            return;
        }

        messageContainer.replaceChildren(fragment);
        scrollMessageContainerToBottom(messageContainer);
    }

}

function showChatsMobile() {
    const middleContent = document.querySelector(".middle");
    const sidebarLeft = document.querySelector(".sidebar-left");
    const sidebarRight = document.querySelector(".sidebar-right");

    if (middleContent) middleContent.style.display = "none";
    if (sidebarLeft) sidebarLeft.style.display = "none";
    if (sidebarRight) sidebarRight.style.display = "flex";
}

function backButtonMobile() {
    const middleContent = document.querySelector(".middle");
    const sidebarLeft = document.querySelector(".sidebar-left");
    const sidebarRight = document.querySelector(".sidebar-right");

    if (middleContent) middleContent.style.display = "";
    if (sidebarLeft) sidebarLeft.style.display = "";
    if (sidebarRight) sidebarRight.style.display = "";

    const content2 = document.querySelector(".sidebar-right .content-2");
    if (content2) content2.classList.remove("is-visible");
}

function handleDeviceChange(event) {
    if (event.matches) {
        state.isMobile = true;
    } else {
        state.isMobile = false;

        const els = document.querySelectorAll(".middle, .sidebar-left, .sidebar-right");
        els.forEach(el => {
            el.style.display = "";
        });

        const content2 = document.querySelector(".sidebar-right .content-2");
        const content1 = document.querySelector(".sidebar-right .content-1");
        if (content2) content2.classList.remove("is-visible");
        if (content1) content1.style.display = "";
    }
}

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
let messageChannel = null;
let messageSubscriptionTask = Promise.resolve();
let realtimeCleanupStarted = false;


async function subscribeToMessages(conversationUuid) {
    messageSubscriptionTask = messageSubscriptionTask.then(async () => {
        const previousChannel = messageChannel;
        messageChannel = null;

        if (previousChannel) {
            await supabaseClient.removeChannel(previousChannel);
        }

        if (realtimeCleanupStarted || conversationUuid !== state.currentConversationUuid) {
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
                async (payload) => {
                    console.log("Change detected:", payload.eventType);
                    const currentNavigationVersion = state.navigationVersion;
                    await loadMessage(conversationUuid, currentNavigationVersion);
                }
            )
            .subscribe();

        messageChannel = newChannel;
    });

    await messageSubscriptionTask;
}


let presenceChannel = null;

async function cleanupRealtimeChannels() {
    realtimeCleanupStarted = true;

    const channelEntries = [
        ["profiles", profilesChannel],
        ["friends", friendsChannel],
        ["message", messageChannel],
        ["presence", presenceChannel],
    ];

    await Promise.all(
        channelEntries
            .filter(([, channel]) => channel)
            .map(([, channel]) => supabaseClient.removeChannel(channel))
    );

    if (profilesChannel === channelEntries[0][1]) profilesChannel = null;
    if (friendsChannel === channelEntries[1][1]) friendsChannel = null;
    if (messageChannel === channelEntries[2][1]) messageChannel = null;
    if (presenceChannel === channelEntries[3][1]) presenceChannel = null;
}

function updateFriendStatus(isOnline) {
    const statusText = document.getElementById("friend-online-status");
    const onlineIcon = document.getElementById("online-icon");

    if (!statusText) {
        return;
    }
    if (!onlineIcon) {
        return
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

function refreshFriendPresence() {
    if (!presenceChannel || !state.currentChatUuid) return;

    const channelState = presenceChannel.presenceState();
    const activeUsers = Object.values(channelState).flat();

    const friendIsOnline = activeUsers.some((presence) => presence.user_id === state.currentChatUuid);
    updateFriendStatus(friendIsOnline);
}

async function subscribeToPresence() {
    if (realtimeCleanupStarted) {
        return;
    }

    const previousChannel = presenceChannel;
    presenceChannel = null;

    if (previousChannel) {
        await supabaseClient.removeChannel(previousChannel);
    }

    if (realtimeCleanupStarted) {
        return;
    }

    const newChannel = supabaseClient
        .channel("presence-lobby")
        .on("presence", { event: "sync" }, () => {
            refreshFriendPresence();
        })
        .subscribe(async (status) => {
            if (status === "SUBSCRIBED") {
                await presenceChannel.track({
                    user_id: state.currentUuid,
                    username: state.currentChatUsername,
                    online_at: new Date().toISOString()
                });
            }
        });

    presenceChannel = newChannel;
}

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
        await createProfileRow(session);
        subscribeToPresence();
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


        const { data: uploadData, error: uploadError } = await supabaseClient.storage
            .from('chat_files')
            .upload(filePath, file);

        if (uploadError) {
            console.error("Upload Error:", uploadError.message);
            return;
        }

        const { data, error: insertError } = await supabaseClient
            .from('messages')
            .insert([
                {
                    sender_id: state.currentUuid,
                    receiver_id: state.currentChatUuid,
                    conversation_id: state.currentConversationUuid,
                    type: customType,
                    file_name: fileName,
                    storage_path: uploadData.path
                },
            ])
            .select()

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
    cleanupRealtimeChannels();
});