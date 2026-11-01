<img src="public/images/favicon_io/android-chrome-512x512.png" alt="WebTalk logo" width="96">

 [!WARNING]
> Readme is inaccurate right now to be updated later since the src folder is being modified


# WebTalk 💬

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Bootstrap](https://img.shields.io/badge/Bootstrap-5-7952B3?logo=bootstrap&logoColor=white)](https://getbootstrap.com)

> A real-time chat app built with vanilla JavaScript, Vite, and Supabase — no custom backend server required.

WebTalk handles authentication, friend management, live presence, and rich media messaging inside a responsive, installable multi-panel interface. The client talks to Supabase directly, with Row Level Security policies deciding who can see and change what.

> [!WARNING]
> New account creation is currently disabled in the Supabase project. The app is operating in **sign-in-only mode** for existing users. The registration page and code remain in the repository for later re-enablement.

## Features

- **Authentication** — email/password and Google sign-in for existing users via Supabase Auth
- **Friend system** — send, accept, decline, cancel, and remove friend requests, with database constraints that prevent duplicate or self-directed requests
- **Real-time messaging** — messages, friend requests, and profile changes sync instantly through Supabase Realtime
- **Live presence** — see when a friend is currently online
- **Rich media sharing** — images (compressed client-side before upload), video, audio, and documents
- **Chat navigation** — open a conversation directly and use browser back/forward navigation
- **Account controls** — change your username, contact support, or request account deletion
- **Installable PWA** — offline-friendly caching via a service worker, with safe-area handling for mobile devices


## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, vanilla JavaScript (ES modules) |
| Build tool | Vite 8 (multi-page setup) |
| Backend | Supabase — Auth, Postgres, Realtime, Storage |
| UI | Bootstrap 5, Bootstrap Icons |
| Utilities | browser-image-compression |

## Project structure (will change soon due to the src revamp and bug fixing and optmization)
new goal structure

```
src/homepage/
│
├── main.js                         // [EXISTING → RENAMED]
│                                    // Formerly appState.js (1,426 lines).
│                                    // Main entry point of the homepage.
│                                    // Initializes the homepage and its modules.
│                                    // Handles startup, top-level DOM events,
│                                    // browser navigation and cleanup.
│                                    // Contains the remaining application wiring
│                                    // after the other functions are extracted.
│
├── checkSessionHomePage.js          // [EXISTING]
│                                    // Checks whether the user has a valid
│                                    // Supabase login session.
│                                    // Checks whether the account is deactivated.
│                                    // Redirects unauthorized users to login.
│
├── settings.js                     // [EXISTING]
│                                    // Handles homepage settings:
│                                    // - Contact support messages
│                                    // - Account deactivation requests
│                                    // - Changing usernames
│                                    // - Discarding username changes
│                                    // - Logging out
│
│
├── state/                           // [NEW FOLDER]
│   │
│   └── appState.js                  // [NEW]
│                                    // Holds the shared application state.
│                                    // Stores current user information,
│                                    // friend lists, current chat information,
│                                    // conversation IDs and realtime channels.
│                                    // Contains the appState object only.
│                                    // Imports nothing from other app modules.
│
│
├── friends/                         // [EXISTING FOLDER]
│   │
│   ├── fetchAllUsers.js              // [EXISTING]
│   │                                // Fetches active users from Supabase.
│   │                                // Excludes the currently logged-in user.
│   │                                // Returns user data for other modules.
│   │
│   ├── fetchConnectedUsers.js        // [EXISTING]
│   │                                // Fetches existing friend relationships.
│   │                                // Returns connected user IDs.
│   │                                // Includes pending and accepted relationships.
│   │
│   ├── friendLoaders.js              // [NEW]
│   │                                // Loads and searches friend information.
│   │                                // - loadUsers()
│   │                                // - searchUsers()
│   │                                // - fetchFriendRequests() [private]
│   │                                // - loadFriendRequests()
│   │                                // - searchChatFriends()
│   │                                // Updates appState and refreshes friend lists.
│   │
│   ├── friendActions.js              // [NEW]
│   │                                // Handles operations that modify
│   │                                // friend relationships in Supabase.
│   │                                // - sendFriendRequest()
│   │                                // - handleFriendRequestAction()
│   │                                // Handles sending, accepting, cancelling,
│   │                                // declining and unfriending.
│   │
│   └── friendButtons.js              // [NEW]
│                                    // Handles friend-related button clicks.
│                                    // Connects DOM events to friend actions.
│                                    // - bindAddFriendButtons()
│                                    // - bindFriendRequestButtons()
│                                    // - bindCurrentFriendButtons()
│                                    // - bindChatButtons()
│
│
├── chat/                            // [NEW FOLDER]
│   │
│   ├── chatPanel.js                 // [NEW]
│   │                                // Controls the chat interface layout.
│   │                                // Shows and hides the chat panel.
│   │                                // Handles empty chat screens,
│   │                                // conversation headers and mobile layout.
│   │                                // - showChatPanel()
│   │                                // - showEmptyChatPanel()
│   │                                // - updateCurrentConversationHeader()
│   │                                // - showChatsMobile()
│   │                                // - backButtonMobile()
│   │                                // - handleDeviceChange()
│   │
│   ├── messages.js                  // [NEW]
│   │                                // Handles actual chat messages.
│   │                                // - isUserActive()
│   │                                // - sendMessage()
│   │                                // - loadMessage()
│   │                                // Also contains private message helpers:
│   │                                // - addLongPressListener()
│   │                                // - DeleteFileFromBucket()
│   │                                // - scrollMessageContainerToBottom()
│   │                                // Loads, sends, displays and deletes messages.
│   │
│   ├── openChat.js                  // [NEW]
│   │                                // Handles opening a conversation.
│   │                                // - message() [original function name]
│   │                                // Sets the current conversation.
│   │                                // Updates the URL and browser history.
│   │                                // Coordinates chatPanel, messages
│   │                                // and realtime channels.
│   │
│   └── fileUpload.js                // [NEW]
│                                    // Handles chat file uploads.
│                                    // - initFileUpload()
│                                    // - handleSingleFileUpload()
│                                    // - uploadFile()
│                                    // Validates file types and sizes.
│                                    // Compresses images.
│                                    // Uploads files to Supabase Storage.
│                                    // Inserts uploaded-file message records.
│
│
├── profile/                         // [EXISTING FOLDER]
│   │
│   ├── createProfile.js              // [EXISTING]
│   │                                // Creates a user's profile in Supabase
│   │                                // when a profile row does not exist.
│   │                                // Generates a default username from
│   │                                // the user's email address.
│   │
│   └── loadProfile.js                // [EXISTING]
│                                    // Retrieves the logged-in user's profile.
│                                    // Updates appState.myUsername.
│                                    // Displays the user's username and email
│                                    // in the settings form.
│
│
├── realtime/                        // [EXISTING FOLDER]
│   │
│   ├── realTimeClean.js               // [EXISTING]
│   │                                // Cleans up and removes Supabase
│   │                                // realtime channels.
│   │                                // Used during logout and page cleanup.
│   │
│   └── channels.js                   // [NEW]
│                                    // Manages Supabase realtime subscriptions.
│                                    // - subscribeToPresence()
│                                    // - subscribeToMessages()
│                                    // - refreshFriendPresence()
│                                    // - startLiveUpdates()
│                                    // Also handles:
│                                    // - Profile/username changes
│                                    // - Friend request changes
│                                    // - Online presence updates
│                                    // - Friend status checks
│
│
├── online_status/                   // [EXISTING FOLDER]
│   │
│   └── userStatus.js                // [EXISTING]
│                                    // Detects browser internet connectivity.
│                                    // Displays a popup when the user goes
│                                    // offline or comes back online.
│
│
└── ui/                              // [EXISTING FOLDER]
    │
    ├── friendLists.js                // [EXISTING]
    │                                  // Builds and displays the friend UI.
    │                                  // - Chat friends list
    │                                  // - Current friends list
    │                                  // - Add friends search results
    │                                  // - Pending friend requests
    │
    ├── popUp.js                      // [EXISTING]
    │                                  // Displays temporary popup messages.
    │                                  // Automatically clears popups
    │                                  // after five seconds.
    │
    └── tabs.js                       // [EXISTING]
                                       // Handles homepage tab navigation.
                                       // Switches between Chats, Friends
                                       // and Settings content.
```

## Getting started

### Prerequisites

- Node.js 20.19+ or 22.12+
- A [Supabase](https://supabase.com) project

### 1. Clone and install

```bash
git clone https://github.com/Nova135710/Web-Talk.git
cd Web-Talk
npm install
```

### 2. Configure environment variables

Create a `.env.local` file in the project root:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```


### 3. Run the app

```bash
npm run dev
```

Vite opens `index.html` by default. The app uses three entry pages: `index.html` (sign in), `create.html` (registration UI, currently unavailable while Supabase sign-ups are disabled), and `homePage.html` (the app itself, once signed in).

### 4. Build for production

```bash
npm run build
npm run preview
```


## gemeni google ai studio setup
```
npm install @google/genai
```

## commands to pull latest database scheme
```
npx supabase login                                    # one-time auth
npx supabase init                                      # one-time, creates supabase/ folder
npx supabase link --project-ref <your-project-ref>     # one-time, connects to your live project
npx supabase db pull --schema public,storage           # run again anytime you change RLS/schema
                                                        # via the dashboard and want it reflected git

npx supabase db dump --linked --schema public -f schema.sql

npx supabase db dump --linked --data-only --schema public -f data.sql

npx supabase db dump --linked --role-only -f roles.sql


```