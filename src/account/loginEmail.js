import { supabaseClient } from "../config/supabaseClient.js";

const btnLoginEmail = document.getElementById("btn-login-email");

if(btnLoginEmail) {
  btnLoginEmail.addEventListener("click", async (event) => {

    // for button tag since its placed inside form tag just to double sure
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) {
      alert("Please enter email and password.");
      return;
    }

    // the supabase api that does the signin email
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
        alert(error.message);
        return;
      }

    if (data.session) {
      window.location.replace("/homePage.html");
    }
  });
};