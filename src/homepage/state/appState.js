// variable objects for appState
export const appState = {
    loginPageUrl: "/index.html",      // url login page

    // ACTIVE USER & CHAT (Who is talking to whom?)
    currentUuid: null,              // Your own logged-in user ID ("Who am I?")
    myUsername: "",                 // Stores your own username

    currentChatUuid: null,          // Friend's user ID ("Who am I talking to right now?")
    currentChatUsername: "",        // Friend's name shown at the top of the chat panelFriend's name shown at the top of the chat panel
    currentConversationUuid: null,  // The shared chat room ID (e.g., "idA_idB")

    allChatFriends: [],    // List of your accepted friends (powers the sidebar chats)
    allUsers: [],          // List of strangers/non-friends (powers "Add Friends" search)

    // SAFETY LOCKS & SPEED GUARDS (Prevents glitches when clicking fast)
    navigationVersion: 0,                       // Stops slow messages from an old chat from leaking into a newly opened chat
    isRefreshingUsernameViews: false,           // Lock flag: stops multiple UI updates from running at the exact same second
    messageSubscriptionTask: Promise.resolve(), // Queue: makes sure switching chat rooms connects and disconnects one-by-one in

    realtimeCleanupStarted: false, // Shutdown flag: stops new connections from opening while logging out

    // REALTIME CHANNELS (Live WebSockets)
    profilesChannel: null, // Listens for username/profile edits
    friendsChannel: null,  // Listens for incoming, accepted, or canceled friend requests
    messageChannel: null,  // Listens for incoming messages in the currently open chat room
    presenceChannel: null, // Listens for online / offline status (dot indicator)
    talkieMessagesChannel: null, // listens to the realtime event in the db

    // RESPONSIVE / SCREEN SIZE
    mediaQuery: window.matchMedia("(max-width: 768px)"), // Browser watcher checking if screen is phone-sized (<= 768px)
    isMobile: false,   // True if on phone: tells UI to hide sidebar and show back button when chat opens

    // prevents sending multiple messages and files at the same time where the current request is not yet done
    isMessageSentDone: true,
    isFileSentDone: true,

    // User preference to disable AI to appear on main chat
    isTalkieDisabled: false,
}