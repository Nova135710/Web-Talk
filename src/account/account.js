import { supabaseClient } from "../config/supabaseClient.js";
import { loadCurrentUserProfile, logOut } from "../homePage.js";


let isUpdatingUsername = false;

function showPopUp(text) {
    const myDiv = document.getElementById("container-top");
    myDiv.textContent = "";


    const alertDiv = document.createElement("div");

    alertDiv.className = "alert alert-primary";
    alertDiv.setAttribute("role", "alert");

    alertDiv.textContent = text;

    myDiv.appendChild(alertDiv);

    setTimeout(() => {
        myDiv.textContent = "";
    }, 5000);
}


const contactBtn = document.getElementById("btn-contact-support");

if (contactBtn) {
    contactBtn.addEventListener("click", async (event) => {
        event.preventDefault();

        const { data: userData, error: userError } = await supabaseClient.auth.getUser();

        if (userError || !userData.user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        const message = prompt("What is your issue or feedback?");

        if (!message || !message.trim()) {
            showPopUp("Message cancelled.");
            return;
        }

        const { error } = await supabaseClient
            .from("support")
            .insert({
                user_id: userData.user.id,
                user_email: userData.user.email,
                message: message.trim()
            });

        if (error) {
            showPopUp("Error sending message.");
            console.error("Support insert error:", error.message);
            return;
        }

        showPopUp("Thank you for your message.");
    });
}

const deletetBtn = document.getElementById("btn-request-deletion");

if (deletetBtn) {
    deletetBtn.addEventListener("click", async (event) => {
        event.preventDefault();

        const { data: userData, error: userError } = await supabaseClient.auth.getUser();

        if (userError || !userData.user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        const message = prompt("Why are u deactivating ur account?");

            if (message === null) {
                showPopUp("Account Deletion Cancelled");
                return;
            }

            const trimmedMessage = message.trim();

            if (!trimmedMessage) {
                showPopUp("Message cannot be empty");
                return;
            }

            if (trimmedMessage.length < 3) {
                showPopUp("Please state at least 3 characters.");
                return;
            }

            if (message.length < 3) {
                showPopUp("Please state at least 3 or more character of why are deactivating your account");
                return;
            }

            const { error } = await supabaseClient
                .from("account deactivation requests")
                .insert({
                    user_id: userData.user.id,
                    user_email: userData.user.email,
                    message: trimmedMessage
                });

            if (error) {
                showPopUp("Error sending message.");
                console.error("Support insert error:", error.message);
                return;
            }

            const { error2 } = await supabaseClient
                .from('profiles')
                .update({ status: false })
                .eq("id", userData.user.id)
                .select();

            if(error2) {
                showPopUp("Error while deactivating account.");
                console.error("Error insert error:", error2.message);
                return;
            }


        logOut();
        alert("Submitted, Account is now Deactivated\n\nEmail: jobparado06@gmail.com with the subject Account Reactivation Webtalk for account to be active again");
    });
};

let btnChangeUsername = document.getElementById("btn-change-username");
let btnDiscardChanges = document.getElementById("btn-discard-changes");
let btnApplyChanges = document.getElementById("btn-apply-changes");
let inputUserField = document.getElementById("username");

let currentUsername;

function setCurrentUsername() {
    currentUsername = document.getElementById("username").value.trim();
}

if (btnChangeUsername) {
    btnChangeUsername.addEventListener("click", async (event) => {
        btnDiscardChanges.removeAttribute("disabled");
        btnApplyChanges.removeAttribute("disabled");
        inputUserField.readOnly = false;
        setCurrentUsername();
    });
};

if (btnDiscardChanges) {
    btnDiscardChanges.addEventListener("click", async (event) => {
        btnDiscardChanges.setAttribute("disabled", "");
        btnApplyChanges.setAttribute("disabled", "");
        inputUserField.readOnly = true;
        loadCurrentUserProfile();
        currentUsername = "";
    });
};

if (btnApplyChanges) {
    btnApplyChanges.addEventListener("click", async (event) => {
        // Prevent multiple simultaneous updates
        if (isUpdatingUsername) {
            showPopUp("Username update in progress...");
            return;
        }

        const { data: userData, error: userError } = await supabaseClient.auth.getUser();

        if (userError || !userData.user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        let usernameInput = document.getElementById("username").value.trim();

        if (!usernameInput || !usernameInput.trim()) {
            showPopUp("Username cannot be empty.");
            loadCurrentUserProfile();
            return;
        }

        if (usernameInput.length > 16) {
            showPopUp("Username must be 16 characters or less");
            loadCurrentUserProfile();
            return
        }

        if (usernameInput === currentUsername) {
            showPopUp("Old username cannot be the same as new one");
            loadCurrentUserProfile();
            return
        }

        // calls the default to be the new one success
        setCurrentUsername();

        // Set flag to prevent race conditions
        isUpdatingUsername = true;

        const { data, error } = await supabaseClient
            .from('profiles')
            .update({ username: usernameInput })
            .eq("id", userData.user.id)
            .select();

        if (error) {
            showPopUp("Error updating username: " + error.message);
            console.error("Update error:", error);
            isUpdatingUsername = false;
            return;
        }

        // Add small delay to ensure database fully commits
        await new Promise(resolve => setTimeout(resolve, 300));

        showPopUp("Username updated successfully!");

        // Reload profile after update is committed
        await loadCurrentUserProfile();

        // Clear the flag
        isUpdatingUsername = false;

        btnDiscardChanges.setAttribute("disabled", "");
        btnApplyChanges.setAttribute("disabled", "");
        inputUserField.readOnly = true;
    });
};