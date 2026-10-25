const passwordInput = document.getElementById("password");
const toggleCheckbox = document.getElementById("toggleCheckbox");

toggleCheckbox.addEventListener("change", function() {
    //  refers if the checbox is triggered on the event via ternary operator
    passwordInput.type = this.checked ? "text" : "password";
});