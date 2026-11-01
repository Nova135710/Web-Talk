import { showPopUp } from "../ui/popUp";

// real time listener if user went online or offline
window.addEventListener('offline', () => {
    showPopUp("You Are Currently Offline.");
});

window.addEventListener('online', () => {
    showPopUp("You're back Online");
});

