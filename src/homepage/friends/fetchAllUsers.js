import { supabaseClient } from "../../config/supabaseClient.js";

// checks session and if valid grabs every existing user
// need a change later to only migrate code only add friends
async function fetchUsers() {
	try {
		const { data: authData, error: authError } = await supabaseClient.auth.getUser();

		if (authError || !authData.user) {
			console.error("Not logged in:", authError);
			return [];
		}

		const currentUserId = authData.user.id;

		// grabs every existing user on the platform
		const { data: users, error } = await supabaseClient
			.from("profiles")
			.select("id, username")
			.neq("id", currentUserId)
			.eq("status", true)
			.order("username", { ascending: true });

		if (error) {
			console.error("Error fetching users:", error.message);
			return [];
		}

		return users || [];
	} catch (error) {
		console.error("Unexpected error:", error);
		return [];
	}
}

export { fetchUsers };
