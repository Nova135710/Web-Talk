import { supabaseClient } from "../config/supabaseClient.js";

const status = document.getElementById("reset-status");
const updateButton = document.getElementById("btn-update-password");

const { data } = await supabaseClient.auth.getSession();

if (!data.session) {
    status.textContent = "This reset link is invalid or has expired.";
    status.style.color = "red";
} else {
    status.textContent = "Enter your new password and confirm to update.";
    updateButton.disabled = false;
    status.style.color = "lime";
}

updateButton.addEventListener("click", async (event)=> {
    event.preventDefault();

    // do not .value.trim() for password 
    const passwordInput = document.getElementById("new-password").value;
    const confirmPasswordInput = document.getElementById("confirm-password").value;

    if (!passwordInput || !confirmPasswordInput) {
        alert("Password Input or Confirm Password must not be empty");
        return;
    }

    if (passwordInput !== confirmPasswordInput) {
        alert("New password must match with the confirm password");
        return;
    }

    updateButton.disabled = true;

    const { error } = await supabaseClient.auth.updateUser({
    password: passwordInput
    });

    if (error) {
        alert(error.message);
        console.error(error);
        updateButton.disabled = false;
        return;
    }

    alert("Password updated successfully.");
    console.log("user password had been sucessfully updated");
    await supabaseClient.auth.signOut();
    window.location.replace("/index.html");
});