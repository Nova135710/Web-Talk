import { supabaseClient } from "../config/supabaseClient.js";
import { appState } from "./state/appState.js";
import { checkUserSession } from "./checkSessionHomePage.js";
import { createProfileRow } from "./profile/createProfile.js";
import { loadCurrentUserProfile } from "./profile/loadProfile.js";
import imageCompression from "browser-image-compression";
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
    showChatPanel,
    showChatsMobile,
    showEmptyChatPanel,
    updateCurrentConversationHeader
} from "./chat/chatPanel.js";
import { 
    isUserActive,
    loadMessage,
    sendMessage
} from "./chat/messages.js";
import {
    refreshFriendPresence,
    startLiveUpdates,
    subscribeToMessages,
    subscribeToPresence
} from "./realtime/channels.js";
import { showPopUp } from "./ui/popUp.js";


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

    const { error } = await supabaseClient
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
    if (!fileButton || !fileInput) {
        console.error("File upload controls not found");
        return;
    }

    fileButton.addEventListener("click", () => {
        fileInput.click();
    });

    fileInput.addEventListener("change", async function () {
        if (this.files.length === 0) return;

        if (!appState.isFileSentDone) {
            return;
        }

        // 1. Safety check active chat & deactivated user ONCE before starting
        if (!appState.currentChatUuid || !(await isUserActive(appState.currentChatUuid))) {
            showPopUp("This user account is currently deactivated. Cannot send files.");
            this.value = "";
            return;
        }

        // Convert FileList to a standard Array
        const files = Array.from(this.files);

        // Disable the button while uploading all files
        appState.isFileSentDone = false;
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
            appState.isFileSentDone = true;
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

