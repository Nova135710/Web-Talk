import { supabaseClient } from "../config/supabaseClient.js";

// check if user had existing session then login directly
const { data } = await supabaseClient.auth.getSession();

if (data.session) {
  window.location.replace("/homePage.html");
}