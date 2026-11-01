import { supabaseClient } from "../config/supabaseClient.js";
import { fetchUsers } from "./friends/fetchAllUsers.js";

import {
    displaySearchResults,
    displayFriendRequests,
    displayCurrentFriends,
    displayChatFriends
} from "./ui/friendLists.js";

import imageCompression from "browser-image-compression";

import { showPopUp } from "./ui/popUp.js";
import { checkUserSession } from "./checkSessionHomePage.js";
import { cleanupRealtimeChannels } from "./realtime/realTimeClean.js";
import { createProfileRow } from "./profile/createProfile.js";
import { loadCurrentUserProfile } from "./profile/loadProfile.js";
import { getConnectedUserIds } from "./friends/fetchConnectedUsers.js";

// variable objects for appState
export const appState = {
    loginPageUrl: "/index.html",      // url login page

    // ACTIVE USER & CHAT (Who is talking to whom?)
    currentUuid: null,              // Your own logged-in user ID ("Who am I?")
    myUsername: "",                 // Stores your own username

    currentChatUuid: null,          // Friend's user ID ("Who am I talking to right now?")
    currentChatUsername: "",        // Friend's name shown at the top of the chat panelFriend's name shown at the top of the chat panel
    currentConversationUuid: null,  // The shared chat room ID (e.g., "idA_idB")

    allChatFriends: [],    // List of your accepted friends (powers the sidebar chats)
    allUsers: [],          // List of strangers/non-friends (powers "Add Friends" search)

    // SAFETY LOCKS & SPEED GUARDS (Prevents glitches when clicking fast)
    navigationVersion: 0,                       // Stops slow messages from an old chat from leaking into a newly opened chat
    isRefreshingUsernameViews: false,           // Lock flag: stops multiple UI updates from running at the exact same second
    messageSubscriptionTask: Promise.resolve(), // Queue: makes sure switching chat rooms connects and disconnects one-by-one in

    realtimeCleanupStarted: false, // Shutdown flag: stops new connections from opening while logging out

    // REALTIME CHANNELS (Live WebSockets)
    profilesChannel: null, // Listens for username/profile edits
    friendsChannel: null,  // Listens for incoming, accepted, or canceled friend requests
    messageChannel: null,  // Listens for incoming messages in the currently open chat room
    presenceChannel: null, // Listens for online / offline status (dot indicator)

    // RESPONSIVE / SCREEN SIZE
    mediaQuery: window.matchMedia("(max-width: 768px)"), // Browser watcher checking if screen is phone-sized (<= 768px)
    isMobile: false,   // True if on phone: tells UI to hide sidebar and show back button when chat opens
}

// check if the currently chatting user is active if not it acts as safety guard to disable chat or send file on the chat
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

// a functions that refresh and load users and connected friends
async function loadUsers() {
    const users = await fetchUsers();
    const connectedIds = await getConnectedUserIds();

    // Filters out anyone you are already friends with or have pending requests wit
    appState.allUsers = (users || []).filter((user) => !connectedIds.has(user.id));

    // calls a function that displays the list of new available friends to add in the friends tab
    displaySearchResults(appState.allUsers, "No other users yet");
}

// a function that search specific user based on their username
function searchUsers(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();

    if (!normalized) {
        return appState.allUsers;
    }

    return appState.allUsers.filter((user) => user.username?.toLowerCase().includes(normalized));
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
    if (!targetUserUuid || targetUserUuid === appState.currentUuid) {
        showPopUp("Invalid friend target.");
        return;
    }

    const { data: existingRows, error: existingError } = await supabaseClient
        .from("friends")
        .select("id")
        .or(`and(user_id.eq.${appState.currentUuid},friend_id.eq.${targetUserUuid}),and(user_id.eq.${targetUserUuid},friend_id.eq.${appState.currentUuid})`)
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
            { user_id: appState.currentUuid, friend_id: targetUserUuid, status: "pending" },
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



async function fetchFriendRequests() {
    // No logged-in user means there is nothing to load.
    if (!appState.currentUuid) {
        return [];
    }

    // Get friend requests involving the current user.
    const { data: requests, error: requestsError } = await supabaseClient
        .from("friends")
        .select("id, user_id, friend_id, status, created_at")
        .or(`user_id.eq.${appState.currentUuid},friend_id.eq.${appState.currentUuid}`)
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
        return appState.allChatFriends;
    }

    return appState.allChatFriends.filter((friendRow) =>
        (friendRow.other_username || "").toLowerCase().includes(normalized)
    );
}

async function loadFriendRequests() {
    const requests = await fetchFriendRequests();
    const acceptedFriends = requests.filter((requestRow) => requestRow.status === "accepted");
    const pendingRequests = requests.filter((requestRow) => requestRow.status === "pending");

    appState.allChatFriends = acceptedFriends.map((requestRow) => ({
        ...requestRow,
        other_username: requestRow.user_id === appState.currentUuid
            ? requestRow.receiver_username
            : requestRow.sender_username,
    }));

    displayChatFriends(appState.allChatFriends, appState.currentUuid);
    displayCurrentFriends(acceptedFriends, appState.currentUuid);
    displayFriendRequests(pendingRequests, appState.currentUuid);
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

    const displayName = appState.currentChatUsername
        ? appState.currentChatUsername.charAt(0).toUpperCase() + appState.currentChatUsername.slice(1)
        : "Friend Name";

    friendName.textContent = displayName;
}

async function refreshUsernameDependentViews(changedProfileId = null, changedUsername = null) {
    if (appState.isRefreshingUsernameViews) {
        return;
    }

    appState.isRefreshingUsernameViews = true;

    try {
        const visibleTab = getVisibleTabName();

        if (visibleTab === "chats") {
            await loadFriendRequests();
        }

        if (visibleTab === "friends") {
            await loadUsers();
            await loadFriendRequests();
        }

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

    appState.currentChatUuid = null;
    appState.currentChatUsername = "";
    appState.currentConversationUuid = null;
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
            .eq("user_id", appState.currentUuid)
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
            .eq("friend_id", appState.currentUuid)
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
            .eq("friend_id", appState.currentUuid)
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
        if (!confirm("Remove this friend? You'll need to send a new request to add them again.")) {
            return;
        }

        const { data, error } = await supabaseClient
            .from("friends")
            .delete()
            .eq("id", requestId)
            .eq("status", "accepted")
            .or(`user_id.eq.${appState.currentUuid},friend_id.eq.${appState.currentUuid}`)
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
    }
}

async function message(targetUserId, targetUsername, updateHistory = true) {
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

        if (!clickedRow) {
            return;
        }

        await message(clickedRow.dataset.targetUserId, clickedRow.dataset.targetUsername);
    });
}

let userMessage = document.getElementById("user-message");

let btnSentMessage = document.getElementById("btn-send-message");


if (btnSentMessage) {
    btnSentMessage.addEventListener("click", () => {
    sendMessage();
});
}

async function sendMessage() {
    if (!appState.currentChatUuid || !(await isUserActive(appState.currentChatUuid))) {
        showPopUp("This user account is currently deactivated, Cannot send message or files");
        return;
    }

    if (userMessage.value && userMessage.value.trim().length > 0) {
        const actualMessage = userMessage.value;
        userMessage.value = "";
        userMessage.blur();
        userMessage.focus();

        const { error } = await supabaseClient
            .from('messages')
            .insert([
                {
                    sender_id: appState.currentUuid,
                    receiver_id: appState.currentChatUuid,
                    message: actualMessage,
                    conversation_id: appState.currentConversationUuid,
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
                    .eq("sender_id", appState.currentUuid);

                if (deleteError) {
                    console.error("Error deleting message row:", deleteError.message);
                } else {
                    showPopUp("Message Successfully deleted");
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

async function loadMessage(expectedConversationUuid = appState.currentConversationUuid, expectedNavigationVersion = appState.navigationVersion) {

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
        if (expectedConversationUuid !== appState.currentConversationUuid || expectedNavigationVersion !== appState.navigationVersion) {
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

            if (msg.sender_id === appState.currentUuid) {
                addLongPressListener(div);
            }

            div.classList.add("d-flex", "flex-column", msg.sender_id === appState.currentUuid ? "align-items-end" : "align-items-start", "mb-3", "msg-container");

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

                    message.classList.add("mb-0", msg.sender_id === appState.currentUuid ? "bg-primary" : "some-class", "p-2");
                    message.style.borderRadius = "5px";
                    if (msg.sender_id !== appState.currentUuid) {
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
                        if (imageUrl) {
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
        if (expectedConversationUuid !== appState.currentConversationUuid || expectedNavigationVersion !== appState.navigationVersion) {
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
        appState.isMobile = true;
    } else {
        appState.isMobile = false;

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





async function subscribeToMessages(conversationUuid) {
    appState.messageSubscriptionTask = appState.messageSubscriptionTask.then(async () => {
        const previousChannel = appState.messageChannel;
        appState.messageChannel = null;

        if (previousChannel) {
            await supabaseClient.removeChannel(previousChannel);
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
                async (payload) => {
                    console.log("Change detected:", payload.eventType);
                    const currentNavigationVersion = appState.navigationVersion;
                    await loadMessage(conversationUuid, currentNavigationVersion);
                }
            )
            .subscribe();

        appState.messageChannel = newChannel;
    });

    await appState.messageSubscriptionTask;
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
    if (!appState.presenceChannel || !appState.currentChatUuid) return;

    const state = appState.presenceChannel.presenceState();
    const activeUsers = Object.values(state).flat();

    const friendIsOnline = activeUsers.some((presence) => presence.user_id === appState.currentChatUuid);
    updateFriendStatus(friendIsOnline);
}

async function subscribeToPresence() {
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
        .channel("presence-lobby")
        .on("presence", { event: "sync" }, () => {
            refreshFriendPresence();
        })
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
}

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

    userMessage.addEventListener('keydown', function (event) {

        if (!isMobile) {
            if (event.key === 'Enter' && !event.shiftKey) {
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
            displayChatFriends(results, appState.currentUuid);
        });
    }

    const fileButton = document.getElementById("btn-message-files");
    const fileInput = document.getElementById("message-files");

    if (fileInput) {
        // Enable multiple file selection
        fileInput.multiple = true;
    }

    // safety guard if element is null it crashes
    if (!fileButton) {
        console.log("send file button element doenst exist");
        return;
    }

    fileButton.addEventListener("click", () => {
        fileInput.click();
    });

    fileInput.addEventListener("change", async function () {
        if (this.files.length === 0) return;

        // 1. Safety check active chat & deactivated user ONCE before starting
        if (!appState.currentChatUuid || !(await isUserActive(appState.currentChatUuid))) {
            showPopUp("This user account is currently deactivated. Cannot send files.");
            this.value = "";
            return;
        }

        // Convert FileList to a standard Array
        const files = Array.from(this.files);

        // Disable the button while uploading all files
        fileButton.disabled = true;

        try {
            // 2. Loop through each selected file sequentially
            for (const file of files) {
                await handleSingleFileUpload(file);
            }
        } catch (err) {
            console.error("Batch upload error:", err);
            showPopUp("An error occurred during file upload.");
        } finally {
            // 3. Always re-enable button and reset input (so the same file can be uploaded again)
            fileButton.disabled = false;
            this.value = "";
        }
    });

    // Helper: Validates, compresses (if image), and uploads a single file
    async function handleSingleFileUpload(file) {
        const fileName = file.name.toLowerCase();
        const dangerousExtensions = ['.exe', '.bat', '.cmd', '.sh', '.msi', '.com', '.scr', '.vbs'];
        const isDangerous = dangerousExtensions.some(ext => fileName.endsWith(ext));

        if (isDangerous) {
            showPopUp(`File skipped: "${file.name}" is an executable or script.`);
            return;
        }

        // Determine type
        let customType = "file";
        if (file.type.startsWith("image/")) customType = "image";
        else if (file.type.startsWith("video/")) customType = "video";
        else if (file.type.startsWith("audio/")) customType = "audio";

        // Size validation
        if (customType === "image" && file.size > 20 * 1024 * 1024) {
            showPopUp(`Image "${file.name}" exceeds 20MB limit.`);
            return;
        }
        if (customType === "video" && file.size > 25 * 1024 * 1024) {
            showPopUp(`Video "${file.name}" exceeds 25MB limit.`);
            return;
        }
        if (customType === "file" && file.size > 15 * 1024 * 1024) {
            showPopUp(`File "${file.name}" exceeds 15MB limit.`);
            return;
        }

        // Process image compression if it's an image
        let fileToUpload = file;
        if (customType === "image") {
            try {
                const options = { maxSizeMB: 1, useWebWorker: true, maxIteration: 2 };
                fileToUpload = await imageCompression(file, options);
            } catch (compressionError) {
                console.warn(`Compression failed for "${file.name}", uploading original.`, compressionError);
                fileToUpload = file;
            }
        }

        // Upload to Supabase Storage and Insert into Messages Table
        await uploadFile(fileToUpload, customType, file.name);
    }

    async function uploadFile(file, customType, originalFileName) {
        // Generate a unique path to prevent filename collisions
        const sanitizedName = originalFileName.toLowerCase().replace(/[^a-z0-9.]/g, "_");
        const filePath = `uploads/${Date.now()}-${Math.random().toString(36).substring(2, 7)}-${sanitizedName}`;

        // Upload to storage bucket
        const { data: uploadData, error: uploadError } = await supabaseClient.storage
            .from("chat_files")
            .upload(filePath, file);

        if (uploadError) {
            console.error("Upload Error:", uploadError.message);
            showPopUp(`Failed to upload ${originalFileName}`);
            return;
        }

        // Save message record in the database
        const { error: insertError } = await supabaseClient
            .from("messages")
            .insert([
                {
                    sender_id: appState.currentUuid,
                    receiver_id: appState.currentChatUuid,
                    conversation_id: appState.currentConversationUuid,
                    type: customType,
                    file_name: originalFileName,
                    storage_path: uploadData.path,
                },
            ]);

        if (insertError) {
            console.error("Database insert Error:", insertError.message);
            showPopUp("File sent, but failed to record message.");
            return;
        }

        showPopUp(`Sent: ${originalFileName}`);
    }


    appState.profilesChannel = supabaseClient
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
                await checkFriendStatus();
            }
        )
        .subscribe();



    supabaseClient.auth.onAuthStateChange((_event, session) => {
        if (!session) {
            window.location.replace(appState.loginPageUrl);
        }
    });
});

window.addEventListener("beforeunload", () => {
    cleanupRealtimeChannels();
});

