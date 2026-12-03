import { message } from "../chat/openChat.js";
import {
    handleFriendRequestAction,
    sendFriendRequest
} from "./friendActions.js";

// adds an event listener when adding a friends in the add friends in friends tab
export function bindAddFriendButtons() {
    const resultsContainer = document.getElementById("search-results");

    if (!resultsContainer) {
        console.error("search-results not found");
        return;
    }

    resultsContainer.addEventListener("click", (event) => {
        // grabs the entire button html structure but filters it into the data-user-id for this type of function 
        const clickedButton = event.target.closest("button[data-user-id]");
        if (!clickedButton) {
            return;
        }
        
        const targetUserUuid = clickedButton.dataset.userId;

        sendFriendRequest(targetUserUuid);
    });
}

// adds the event listener to the friend request list eg add remove and etc
export function bindFriendRequestButtons() {
    const requestList = document.getElementById("friend-request-list");
    if (!requestList) {
        console.error("friend-request-list not found");
        return;
    }

    requestList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-request-id][data-action]");
        if (!clickedButton)  {
            return;
        }

        // gets the id from button value
        const requestId = clickedButton.dataset.requestId;

        // type of action button include
        const action = clickedButton.dataset.action;

        // the user id target and its current username
        const targetUserId = clickedButton.dataset.targetUserId || null;
        const targetUsername = clickedButton.dataset.targetUsername || "";

        // calls the main handle friend request action function
        await handleFriendRequestAction(action, requestId, targetUserId, targetUsername);
    });
}

// a function that sets event listener to the current friend list and
// passes a argument based on the current button which request is request like remove friend, chat
export function bindCurrentFriendButtons() {
    const currentFriendsList = document.getElementById("current-friends-list");

    if (!currentFriendsList) {
        console.error("current-friends-list not found");
        return;
    }

    currentFriendsList.addEventListener("click", async (event) => {

        const clickedButton = event.target.closest("button[data-request-id][data-action]");

        if (!clickedButton) {
            return;
        }

        const requestId = clickedButton.dataset.requestId;
        const action = clickedButton.dataset.action;

        const targetUserId = clickedButton.dataset.targetUserId || null;
        const targetUsername = clickedButton.dataset.targetUsername || "";

        await handleFriendRequestAction(action, requestId, targetUserId, targetUsername);
    });
}

// the main chat list of homepage
export function bindChatButtons() {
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

        // disables and disconenct talkie to friends button chat
        if (!clickedRow || clickedRow.id === "talkie-chat-item") {
            return;
        }

        // re enable the temporary hidden html after ai assistant chat
        let onlineStatusRemove = document.getElementById("friend-container");
        let btnMessageFile = document.getElementById("btn-message-files");
        let messageFile = document.getElementById("message-files");

        if (onlineStatusRemove && onlineStatusRemove.style.display === "none" &&
            btnMessageFile && btnMessageFile.style.display === "none" &&
            messageFile && messageFile.style.display === "none") {

            onlineStatusRemove.style.display = "";
            btnMessageFile.style.display = "";
            messageFile.style.display = "";
        }

        await message(clickedRow.dataset.targetUserId, clickedRow.dataset.targetUsername);
    });
}