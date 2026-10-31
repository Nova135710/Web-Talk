import { supabaseClient } from "../config/supabaseClient.js";

const HOME_PAGE_URL = "/homePage.html";

// check if user had existing session then login directly
async function redirectIfAlreadyLoggedIn() {
  const { data } = await supabaseClient.auth.getSession();

  if (data.session) {
    window.location.replace(HOME_PAGE_URL);
  }
}

redirectIfAlreadyLoggedIn();