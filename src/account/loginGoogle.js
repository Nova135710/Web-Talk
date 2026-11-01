import { supabaseClient } from "../config/supabaseClient.js";
import { showPopUp } from "../homepage/ui/popUp.js";

const btnLoginGoogle = document.getElementById("btn-login-google");

if (btnLoginGoogle) {
  btnLoginGoogle.addEventListener("click", async () => {
    
    // same declaration and uses provider google for login google
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: {

        redirectTo: `${window.location.origin}/index.html`,
        // required to login to provider google
        queryParams: {
          prompt: "select_account"
        }
      }
    });

    if (error) {
      showPopUp(error.message);
      console.error(error.message);
    }
  });
}

