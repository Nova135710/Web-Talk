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
import { openTalkieChat } from "./talkie/openTalkieChat.js";

// close chat element id
const closeChatBtn = document.getElementById("btn-close-chat");

if (closeChatBtn) {
    closeChatBtn.addEventListener("click", () => {

        // empty chat panel pc version
        showEmptyChatPanel();

        // the html elements not used in the ai assistant chat
        let onlineStatusRemove = document.getElementById("online-icon");
        let btnMessageFile = document.getElementById("btn-message-files");
        let messageFile = document.getElementById("message-files");

        if (onlineStatusRemove && onlineStatusRemove.style.display === "none" &&
            btnMessageFile && btnMessageFile.style.display === "none" &&
            messageFile && messageFile.style.display === "none") {

            onlineStatusRemove.style.display = "";
            btnMessageFile.style.display = "";
            messageFile.style.display = "";
        }



        // increments the navigation version
        appState.navigationVersion++;

        // the new url defined as var const
        const url = new URL(window.location.href);

        // modify the url var deletes the entire chat url in window
        url.searchParams.delete("chat");

        // push the actual values as now empty
        history.pushState({}, "", url)

        if (appState.isMobile) {
            // empty chat panel mobile
            backButtonMobile();
        }
    });
}

// if users clicks the button then send the message
let btnSentMessage = document.getElementById("btn-send-message");

if (btnSentMessage) {
    btnSentMessage.addEventListener("click", () => {
        // the function that sends to the database the actual message
        sendMessage();
    });
}

window.addEventListener("popstate", async () => {
    // a const variable acessing the current window url
    const url = new URL(window.location.href);

    // reads the url like homePage.html?chat=abc123 so its chatUserID === abc123
    const chatUserId = url.searchParams.get("chat");

    // if user click back it must be something ?chat=123
    // if regular like example.com it stops the exectution and stop complety
    if (!chatUserId) {
        appState.navigationVersion++;
        showEmptyChatPanel();

        if (appState.isMobile) {
            backButtonMobile();
        }

        return;
    }

    if (chatUserId === "talkie-ai-assistant") {
        if (!appState.isTalkieDisabled) {
            openTalkieChat(false);
        } else {
            appState.navigationVersion++;
            showEmptyChatPanel();
            if (appState.isMobile) backButtonMobile();

            // Clear ?chat=talkie-ai-assistant from the URL bar
            url.searchParams.delete("chat");
            window.history.replaceState({}, "", url);
        }
        return;
    }

    // const friend object like {user_id: "", friend_id: ""} and finds
    // whose ID matches the chat user id from url
    const friend = appState.allChatFriends.find((friendRow) => {
        let friendId;

        // is basically a decision handler since my tables uses user_id and friend_id
        if (friendRow.user_id === appState.currentUuid) {
            // if im the user id, then friend must be friend id
            friendId = friendRow.friend_id;
        } else {
            // if im not user id then friend must be user id
            friendId = friendRow.user_id;
        }


        return friendId === chatUserId;
    });

    // if invalid again close and do nothing
    if (!friend) {
        appState.navigationVersion++;
        showEmptyChatPanel();

        if (appState.isMobile) {
            backButtonMobile();
        }

        return;
    }

    // reopen the chat from url forward and back without adding another browser history entry
    await message(chatUserId, friend.other_username, false);
});

// event listener and fires when content of html is completely loaded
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

    // a variable that store user session if valid
    const session = await checkUserSession(appState, appState.loginPageUrl);

    // run onces a function that handles device change everytime eg mobile or desktop mode
    handleDeviceChange(appState.mediaQuery);

    // acessing the value of appState and set up a watch for change
    appState.mediaQuery.addEventListener("change", handleDeviceChange);

    // if session is valid and then user is currently connected to the network start setup
    if (session && navigator.onLine) {

        // creates the profile row with the active session
        await createProfileRow(session);
        // load the current user profile with the currentUsername and email based on session
        await loadCurrentUserProfile();
        // subccribe to lobby to be online and whose online
        subscribeToPresence();

        // a functions that refresh and load all users and connected friends
        await loadUsers();

        // the friendrequest is loaded
        await loadFriendRequests();



        // first time check when user like bookmarked a specific chat or use forward and back and etc

        // a variable storing the id itself like 123 in test?chat=123
        const initialChatUserId = new URL(window.location.href).searchParams.get("chat");


        if (initialChatUserId) {
            if (initialChatUserId === "talkie-ai-assistant") {
                if (!appState.isTalkieDisabled) {
                    openTalkieChat(false);
                } else {
                    const cleanUrl = new URL(window.location.href);
                    cleanUrl.searchParams.delete("chat");
                    history.replaceState({}, "", cleanUrl);
                }
            } else if (initialChatUserId) {
                const friend = appState.allChatFriends.find((friendRow) => {
                    let friend_id;

                    // is basically a decision handler since my tables uses user_id and friend_id
                    if (friendRow.user_id === appState.currentUuid) {
                        // if im the user id, then friend must be friend id
                        friend_id = friendRow.friend_id;
                    } else {
                        // if im not user id then friend must be user id
                        friend_id = friendRow.user_id;
                    }

                    return friend_id === initialChatUserId;
                });

                if (friend) {
                    await message(initialChatUserId, friend.other_username, false);
                };
            }
        }


        // the event listener for add friends list 
        bindAddFriendButtons();
        // adds the event listener to the friend request list eg add remove and etc
        bindFriendRequestButtons();
        // a function that sets event listener to the current friend list and
        // passes a argument based on the current button which request is request like remove friend, chat
        bindCurrentFriendButtons();
        // the main chat list of homepage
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

    // add friend search friend
    const searchInput = document.getElementById("friends-search-input");

    if (searchInput) {
        searchInput.addEventListener("input", (event) => {
            const searchTerm = event.target.value;
            const results = searchUsers(searchTerm);
            displaySearchResults(results, "No users match your search");
        });
    }

    // main chat search friend
    const chatSearchInput = document.getElementById("chat-search-input");
    if (chatSearchInput) {
        chatSearchInput.addEventListener("input", (event) => {
            const searchTerm = event.target.value;
            const results = searchChatFriends(searchTerm);
            displayChatFriends(results, appState.currentUuid);
        });
    }

    // prepares file upload by adding event listener and safety guards
    initializeFileUpload();

    // starts the live update
    startLiveUpdates(searchInput);

    // throws user back to login page if session is invalid
    supabaseClient.auth.onAuthStateChange((_event, session) => {
        if (!session) {
            window.location.replace(appState.loginPageUrl);
        }
    });
});

// clean up realtime upon closing the browser, refresh, or navigation
window.addEventListener("beforeunload", () => {
    cleanupRealtimeChannels();
});